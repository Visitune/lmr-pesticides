"""Mise à jour quotidienne. Collecte dans un dossier temporaire, contrôle, puis publie. Une source en panne ou suspecte
n'écrase jamais la dernière version saine : elle est signalée dans manifest.json."""
import hashlib, json, os, subprocess, sys, tempfile
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).parent; DATA = Path(os.environ.get("LMR_DATA", HERE.parent / "data"))
load = lambda p: json.loads(Path(p).read_text(encoding="utf-8"))
now = lambda: datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
norm = lambda s: s and f"{float(s.strip('*')):g}" + ("*" if "*" in s else "")

def core(p):
    """Contenu sans les compteurs qui bougent chaque jour, pour ne pas publier un faux changement."""
    d = load(p); d.pop("updated", None)
    if isinstance(d.get("fr"), dict): d["fr"].pop("read", None); [x.pop("read", None) for x in d["fr"].get("status", {}).values()]
    return d

def vector(r, pid): return next((k for k, v in r["x"].items() if pid in v), r["d"]).split("|")
def at(r, pid, day):
    best = None; bd = ""
    for v, x in zip(r["v"], vector(r, pid)):
        if v[1] and bd <= v[1] <= day: best, bd = x, v[1]
    return best or None

def check_lmr(new, old):
    e = []
    if len(new["products"]) < 370: e.append(f"seulement {len(new['products'])} produits")
    if len(new["residues"]) < 650: e.append(f"seulement {len(new['residues'])} définitions de résidus")
    if old:
        if len(new["residues"]) < 0.97 * len(old["residues"]): e.append("plus de 3 % des résidus ont disparu")
        ids = [p[0] for p in new["products"]]; day = now()[:10]; n = c = 0
        for k, r in new["residues"].items():
            o = old["residues"].get(k)
            if not o or (o["v"], o["d"], o["x"]) == (r["v"], r["d"], r["x"]): n += len(ids); continue
            for p in ids: n += 1; c += at(r, p, day) != at(o, p, day)
        if c > 0.05 * n: e.append(f"{c} LMR en vigueur changent d'un coup ({c / n:.0%})")
    return e

def check_as(new, old):
    a = sum("ARfD" in x["t"] for x in new.values()); e = []
    if len(new) < 1400: e.append(f"seulement {len(new)} substances")
    if a < 450: e.append(f"seulement {a} ARfD")
    return e
def check_ag(new, old): return [] if new["products"] > 50 and len(new["changes"]) > 100 else ["tracker AGRINFO presque vide"]
def check_tx(new, old): return [] if new["eu"] and new["fr"]["read"] > 10 else ["veille des textes vide"]

def cross(lmr, ag, tx, day):
    """Compare AGRINFO et la base UE, puis les dates de la base UE et celles des règlements."""
    gaps = []
    for k, (name, _, cur, up) in ag["changes"].items():
        p, r = k.split("|"); R = lmr["residues"].get(r)
        if not R: gaps.append([k, name[:80], "absent de la base UE", norm(cur[0])]); continue
        if at(R, int(p), day) != norm(cur[0]) and (cur[1] or "") <= day: gaps.append([k, name[:80], at(R, int(p), day), norm(cur[0])])
        if up[0] and at(R, int(p), up[1]) != norm(up[0]): gaps.append([k, name[:80] + " (à venir)", at(R, int(p), up[1]), norm(up[0])])
    dates = {(v[2], v[1], tx["clauses"][v[2]]["applies"]) for r in lmr["residues"].values() for v in r["v"]
             if v[2] in tx["clauses"] and tx["clauses"][v[2]].get("applies") and tx["clauses"][v[2]]["applies"] != v[1]}
    return {"compared": len(ag["changes"]), "gaps": len(gaps), "examples": gaps[:20], "dates": sorted(map(list, dates))}

def main():
    DATA.mkdir(exist_ok=True); mf = DATA / "manifest.json"; man = load(mf) if mf.exists() else {"files": {}}
    tmp = Path(tempfile.mkdtemp()); py = lambda *a: [sys.executable, str(HERE / a[0]), *map(str, a[1:])]
    pick = lambda n: tmp / n if n not in bad else DATA / n
    bad = {}
    def stage(jobs):  # les collectes d'une même étape sont indépendantes : elles tournent ensemble
        ps = {n: subprocess.Popen(c, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace") for n, c in jobs.items()}
        for n, p in ps.items():
            try: out = p.communicate(timeout=900)[0]
            except subprocess.TimeoutExpired: p.kill(); out = "délai dépassé"
            print(f"[{n}]", out.strip()[-400:])
            if p.returncode: bad[n] = ["collecte impossible : " + (out.strip().splitlines() or ["?"])[-1][:200]]
            else:
                chk = {"lmr.json": check_lmr, "substances.json": check_as, "agrinfo.json": check_ag, "textes.json": check_tx}[n]
                old = load(DATA / n) if (DATA / n).exists() else None
                try: e = chk(load(tmp / n), old)
                except Exception as x: e = [f"fichier illisible : {x}"]
                if e and not (os.environ.get("FORCE") == "1"): bad[n] = e
    stage({"agrinfo.json": py("collect_agrinfo.py", tmp / "agrinfo.json"), "substances.json": py("collect_eu.py", tmp / "substances.json", "as")})
    ag = [pick("agrinfo.json")] if pick("agrinfo.json").exists() else []
    stage({"lmr.json": py("collect_eu.py", tmp / "lmr.json", "mrl", *ag)})
    stage({"textes.json": py("collect_texts.py", tmp / "textes.json", pick("lmr.json"), DATA / "textes.json")})
    t = now()
    for n in ("lmr.json", "substances.json", "agrinfo.json", "textes.json"):
        f = man["files"].setdefault(n, {})
        if n in bad: f["error"] = "; ".join(bad[n]); f["errorAt"] = t; continue
        if f.get("sha256") and (DATA / n).exists() and f["sha256"] == hashlib.sha256((DATA / n).read_bytes()).hexdigest() and core(tmp / n) == core(DATA / n): f["checked"] = t; f.pop("error", None); f.pop("errorAt", None); continue
        b = (tmp / n).read_bytes(); h = hashlib.sha256(b).hexdigest()
        if h != f.get("sha256"): (DATA / n).write_bytes(b); f.update(sha256=h, bytes=len(b), changed=t)
        f["checked"] = t; f.pop("error", None); f.pop("errorAt", None)
    b = (DATA / "primo.json").read_bytes(); man["files"]["primo.json"] = {"sha256": hashlib.sha256(b).hexdigest(), "bytes": len(b), "static": True}
    b = (DATA / "reviewed.json").read_bytes(); man["files"]["reviewed.json"] = {"sha256": hashlib.sha256(b).hexdigest(), "bytes": len(b), "static": True}
    try: man["cross"] = cross(load(DATA / "lmr.json"), load(DATA / "agrinfo.json"), load(DATA / "textes.json"), t[:10])
    except Exception as x: man["cross"] = {"error": str(x)[:200]}
    man["run"] = t; man["schema"] = 1
    mf.write_text(json.dumps(man, ensure_ascii=False, indent=1), encoding="utf-8")
    alerts = [f"- **{n}** : {'; '.join(e)}" for n, e in bad.items()]
    c = man["cross"]
    rev = load(DATA / "reviewed.json"); new = [g for g in c.get("examples", []) if g[0] not in rev.get("gaps", {})]
    if new: alerts.append(f"- **AGRINFO / base UE** : {len(new)} écart(s) non expliqué(s) : " + "; ".join(f"{g[1]} ({g[0]}) base UE {g[2]}, AGRINFO {g[3]}" for g in new))
    tx = load(DATA / "textes.json")
    for x in tx["eu"]:
        if x["kind"] == "regle" and x["celex"] not in rev["acts"]: alerts.append(f"- **À relire** : [{x['celex']}](https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:{x['celex']}) modifie {x['label']}. Après lecture, l'ajouter à `data/reviewed.json`.")
    for ref, x in tx["fr"].get("status", {}).items():
        if x["by"] or x["status"] not in (None, "EnVigueur"): alerts.append(f"- **Instruction citée à contrôler** : {ref}, statut {x['status']} {x['by'] or ''}")
    lost = [c for c, x in tx["clauses"].items() if not x["ok"]]
    if lost: alerts.append("- **Clause transitoire non lue** : " + ", ".join(lost))
    for x in tx["fr"]["hits"]:
        if x["ref"] not in rev["acts"]: alerts.append(f"- **À relire** : [{x['ref']}]({x['url']}) {x['title']}")
    Path(os.environ.get("ALERTS", tmp / "alerts.md")).write_text("\n".join(alerts), encoding="utf-8")
    print("manifest", {k: v.get("error", "ok") for k, v in man["files"].items()}, {k: c.get(k) for k in ("compared", "gaps", "dates")})
    return 0

if __name__ == "__main__": sys.exit(main())
