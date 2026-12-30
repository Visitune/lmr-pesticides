"""Contrôles en ligne. python tests/check_live.py lmr|links|quotes   (chacun tient en une minute environ)"""
import collections, html, json, random, re, sys, datetime
from pathlib import Path
R = Path(__file__).parent.parent; sys.path.insert(0, str(R / "pipeline"))
from net import EU, get, get_json, pmap
from collect_eu import val
L = lambda f: json.loads((R / f).read_text(encoding="utf-8")); mode = sys.argv[1]; bad = []
if mode == "lmr":  # accès officiel différent de celui de la collecte : LMR affichées produit par produit
    d = L("data/lmr.json"); T = L("data/textes.json")["clauses"]; day = datetime.date.today().isoformat(); rnd = random.Random(day)
    leaf = {p[0] for p in d["products"]} - {p[5] for p in d["products"]}; n = 0
    pick = rnd.sample(sorted(leaf), 12)
    live = pmap(lambda p: (p, get_json(f"{EU}/product/{p}/mrls?lang=FR", timeout=50, tries=2)), pick, 6)
    for p, rows in live:
        for m in rnd.sample(rows, min(20, len(rows))):
            r = d["residues"].get(str(m["pestResId"]))
            if not r: continue
            vec = next((k for k, v in r["x"].items() if p in v), r["d"]).split("|"); best, at, future = None, "", set()
            for v, x in zip(r["v"], vec):
                if v[1] and v[1] <= day and v[1] >= at: best, at = x, v[1]
                elif v[1] and v[1] > day: future.add(x)
            shown = val(m["displayMrl"]); n += 1
            if (best or None) != shown and shown not in future: bad.append((p, r["n"][:40], "nous", best, "base UE", shown))
    print(n, "couples comparés à la base UE en ligne")
elif mode == "links":
    urls = sorted({s["url"] for s in L("app/sources.json")})
    def one(u):
        m = re.search(r"CELEX:(\w+(?:-\d+)?)", u)
        if m: # EUR-Lex refuse les robots : on vérifie l'existence de l'acte à l'Office des publications
            c = m[1]
            for x in (c, "3" + c[1:].split("-")[0]):
                try: get(f"http://publications.europa.eu/resource/celex/{x}", headers={"Accept": "application/xhtml+xml, text/html, application/pdf", "Accept-Language": "fra"}, timeout=45); return u, "ok"
                except Exception as e: err = e
            return u, str(err)[:90]
        try: get(u, timeout=30); return u, "ok"
        except Exception as e: return u, str(e)[:90]
    for u, r in pmap(one, urls, 10):
        if r != "ok": print("  ", r, u)
        if r != "ok" and not re.search(r"\b(403|401|429|202)\b|HTTP Error 5\d\d", r): bad.append((u, r))  # 5xx : panne du site cité, signalée ci-dessus
    print(len(urls), "liens ; 403 : robots refusés ; 5xx : site en panne, à revoir")
elif mode == "quotes":
    S = [s for s in L("app/sources.json") if not s.get("para") and s["mode"] == "officiel"]; N = lambda s: re.sub(r"\W+", "", html.unescape(re.sub(r"<[^>]+>", " ", s))).lower()
    def one(c): return c, N(get(f"http://publications.europa.eu/resource/celex/{c}", headers={"Accept": "application/xhtml+xml", "Accept-Language": "fra"}, timeout=60).decode("utf-8", "replace"))
    T = dict(pmap(one, sorted({s["celex"] for s in S}), 8))
    for s in S:
        if N(s["q"]) not in T[s["celex"]]: bad.append((s["id"], s["celex"]))
    print(len(S), "extraits relus dans", len(T), "textes officiels")
for b in bad[:15]: print("ÉCHEC", b)
print(mode, ":", len(bad), "échec(s)"); sys.exit(bool(bad))
