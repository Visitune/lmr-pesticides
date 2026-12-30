"""Veille des textes : actes UE qui modifient les règlements de référence (Cellar) et instructions DGAL (BO-Agri)."""
import html, json, re, sys, urllib.parse
from datetime import date, timedelta
from net import get, get_json, pmap

WATCH = {"32005R0396": "Règl. 396/2005 (LMR)", "32002R0178": "Règl. 178/2002 (sécurité des denrées)", "32017R0625": "Règl. 2017/625 (contrôles officiels)",
         "32019R1793": "Règl. 2019/1793 (contrôles renforcés à l'import)", "32019R1715": "Règl. 2019/1715 (IMSOC / RASFF)",
         "32026R0765": "Règl. 2026/765 (échantillonnage, incertitude)", "32018R0848": "Règl. 2018/848 (bio)", "32016R0127": "Règl. 2016/127 (infantile)",
         "32009R1107": "Règl. 1107/2009 (produits phytopharmaceutiques)"}
SPARQL = "https://publications.europa.eu/webapi/rdf/sparql"

def amending(act, since):
    q = f"""PREFIX cdm: <http://publications.europa.eu/ontology/cdm#> PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
SELECT DISTINCT ?c ?d ?t WHERE {{ ?b cdm:resource_legal_id_celex "{act}"^^xsd:string . ?w cdm:resource_legal_amends_resource_legal ?b ;
 cdm:resource_legal_id_celex ?c ; cdm:work_date_document ?d . FILTER(?d >= "{since}"^^xsd:date)
 OPTIONAL {{ ?e cdm:expression_belongs_to_work ?w ; cdm:expression_uses_language <http://publications.europa.eu/resource/authority/language/FRA> ; cdm:expression_title ?t }} }} ORDER BY DESC(?d)"""
    r = get_json(SPARQL + "?" + urllib.parse.urlencode({"query": q, "format": "application/sparql-results+json"}), timeout=60)
    out = {}
    for b in r["results"]["bindings"]:
        c = b["c"]["value"]
        if not re.fullmatch(r"3\d{4}[A-Z]\d{4}", c): continue
        title = re.sub(r"\s+", " ", b.get("t", {}).get("value", "")).strip()[:420]
        # Les actes ne touchant que les annexes de LMR sont absorbés par la collecte des LMR ; les autres exigent une relecture.
        mrl_only = act == "32005R0396" and bool(re.search(r"limites maximales applicables aux résidus|annexes? (?:II|III|IV|V)\b", title))
        out[c] = {"celex": c, "date": b["d"]["value"][:10], "title": title, "act": act, "label": WATCH[act], "kind": "lmr" if mrl_only else "regle"}
    return list(out.values())

KEY = re.compile(r"pesticide|phytopharmaceut|r[ée]sidus|LMR|alertes? (?:d.origine )?alimentaire|autocontr[ôo]le|L\.? ?201-7|retrait|rappel|oxyde d.[ée]thyl", re.I)
CITED = ["DGAL/SDSSA/2025-118", "DGAL/SDEIGIR/2026-780", "DGAL/SDSSA/2023-14"]  # instructions citées par l'application

def statuses(old):
    """Statut affiché par le BO-Agri. Une fiche illisible garde le dernier statut connu, avec sa date."""
    def one(ref):
        try:
            t = html.unescape(re.sub(r"<[^>]+>", " ", get(f"https://info.agriculture.gouv.fr/boagri/instruction-{ref.split('/')[-1]}", tries=2).decode("utf-8", "replace")))
            m = re.search(r"Statut\s*:\s*(\w+)", t); t = re.sub(r"\s+", " ", t)
            if not m: raise RuntimeError("fiche illisible")
            rep = re.search(r"(Abrogée par|Est abrogée par|Est modifiée par)\s*:\s*([^ ]+)", t)
            return ref, {"status": m[1], "by": rep[0] if rep else None, "read": True}
        except Exception: return ref, {**old.get(ref, {"status": None, "by": None}), "read": False}
    return dict(pmap(one, CITED, 3))

def boagri(old, weeks=6):
    out = {}
    def one(n):
        d = date.today() - timedelta(days=7 * n)
        return get(f"https://info.agriculture.gouv.fr/boagri/historique/{d:%d-%m-%Y}").decode("utf-8", "replace")
    for page in pmap(one, range(weeks), 2):
        page = re.sub(r"\s+", " ", page)
        for m in re.finditer(r'<a href="(https://info\.agriculture\.gouv\.fr/boagri/instruction-\d{4}-\d+)"[^>]*>([^<]+)</a>\s*du\s*(\d{2})-(\d{2})-(\d{4})(.*?)</li>', page):
            t = re.search(r"<p>(.*?)</p>", m[6]); t = re.sub(r"<[^>]+>", "", t[1]).strip() if t else ""
            out[m[2].strip()] = {"ref": m[2].strip(), "url": m[1], "date": f"{m[5]}-{m[4]}-{m[3]}", "title": t, "hit": bool(KEY.search(t))}
    if not out: raise RuntimeError("BO-Agri : aucun sommaire lisible")
    # un sommaire incomplet ne doit pas faire oublier une instruction déjà repérée
    for x in old.get("hits", []): out.setdefault(x["ref"], x)
    return {"read": len(out), "status": statuses(old.get("status", {})), "hits": sorted((x for x in out.values() if x["hit"]), key=lambda x: x["date"], reverse=True)}

MONTHS = {m: i + 1 for i, m in enumerate("janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split())}
DATE = r"(\d{1,2}|1 ?er)\s+(" + "|".join(MONTHS) + r")\s+(\d{4})"
def fr_date(m): return f"{m[2]}-{MONTHS[m[1]]:02d}-{int(re.sub(r'[^0-9]', '', m[0])):02d}"

def parse_clause(text):
    """Date d'application et clause transitoire du dispositif d'un règlement LMR."""
    a = text.find("Article premier"); b = text.find("Fait à", a); body = text[a:b] if a >= 0 and b > a else ""
    app = re.search(r"applicable à (?:partir|compter) du " + DATE, body)
    tr = re.search(r"[^.]*?dans (?:son libellé|sa rédaction|sa version|leur)[^.]*?continue[^.]*?s’appliquer[^.]*?avant le " + DATE + r".*?(?= Article \d)", body)
    exc = re.search(r"(?:sauf|à l’exception)\s.*", tr[0]) if tr else None
    dates = {fr_date(m) for m in re.findall(DATE, body[:body.find("entre en vigueur")] + (app[0] if app else ""))}
    return {"ok": bool(body), "applies": fr_date(app.groups()) if app and len(dates) == 1 else None, "before": fr_date(tr.groups()) if tr else None,
            "clause": tr[0].strip()[:900] if tr else None, "except": exc[0].strip()[:700] if exc else None}

def clauses(celexes):
    def one(c):
        try:
            x = get(f"http://publications.europa.eu/resource/celex/{c}", headers={"Accept": "application/xhtml+xml", "Accept-Language": "fra"}, timeout=60).decode("utf-8", "replace")
            t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", x))).replace("'", "’")
            return c, parse_clause(t)
        except Exception as e: return c, {"ok": False, "error": str(e)[:120]}
    return dict(pmap(one, celexes, 5))

if __name__ == "__main__":
    try: old = json.load(open(sys.argv[3], encoding="utf-8"))
    except (IndexError, OSError, ValueError): old = {}
    acts = [a for l in pmap(lambda a: amending(a, "2026-01-01"), WATCH, 4) for a in l]
    r = {"eu": sorted(acts, key=lambda a: (a["date"], a["celex"]), reverse=True), "watch": WATCH, "fr": boagri(old.get("fr", {}))}
    lmr = json.load(open(sys.argv[2], encoding="utf-8"))["residues"]; limit = (date.today() - timedelta(days=900)).isoformat()
    r["clauses"] = clauses(sorted({v[2] for x in lmr.values() for v in x["v"] if v[2] and v[1] and v[1] >= limit}))
    for c, x in r["clauses"].items():  # une clause illisible aujourd'hui garde sa dernière lecture ; jamais lue : la collecte échoue
        if not x["ok"]:
            if old.get("clauses", {}).get(c, {}).get("ok"): r["clauses"][c] = old["clauses"][c]
            else: x["unread"] = True
    lost = [c for c, x in r["clauses"].items() if x.get("unread")]
    if len(lost) > 3: sys.exit("dispositif illisible : " + ", ".join(lost))
    json.dump(r, open(sys.argv[1], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("textes", len(acts), "actes UE ; BO-Agri", r["fr"]["read"], "lus,", len(r["fr"]["hits"]), "retenus")
