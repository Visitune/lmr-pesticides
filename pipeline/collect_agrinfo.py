"""LMR précédentes / en vigueur / à venir. Source : AGRINFO MRL Tracker (COLEAD), extraits réutilisables avec mention de la source :
https://agrinfo.eu/legal-disclaimer/"""
import html, json, re, sys
from collections import Counter
from datetime import date, datetime
from net import get, pmap

URL = "https://agrinfo.eu/pesticide-mrl-tracker/"
txt = lambda s: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()

def cell(td):
    t = txt(td); d = re.search(r"(\d{2} [A-Z][a-z]{2} \d{4})", t)
    v = re.match(r"([\d.]+\*?)", t)
    return [v.group(1) if v else None, datetime.strptime(d.group(1), "%d %b %Y").date().isoformat() if d else None]

def parse(page):
    out = {}
    for tb in re.findall(r'<tbody class="pesticide-group">(.*?)</tbody>', page, re.S):
        ids = re.search(r"pest_res_id_list=([\d.]+)&(?:amp;)?product_id_list=(\d+)", tb)
        trs = re.findall(r"<tr[^>]*>(.*?)</tr>", tb, re.S)
        if not ids or len(trs) < 2: continue
        tds = re.findall(r"<td[^>]*>(.*?)</td>", trs[1], re.S)
        if len(tds) < 3: continue
        out[f"{ids.group(2)}|{int(float(ids.group(1)))}"] = [txt(trs[0])] + [cell(t) for t in tds[:3]]
    total = re.search(r"of\s*(?:<[^>]+>)?\s*(\d+)\s*(?:</span>)?\s*products", page)
    upd = re.search(r"Last data update from EU database:\s*([^<]+)", re.sub(r"</?(?:strong|span|b)[^>]*>", "", page))
    return out, int(total.group(1)) if total else 0, txt(upd.group(1)) if upd else ""

def homonyms(page):
    """Produits à relire un par un : AGRINFO trie par nom, et deux produits de même nom (« Fat », « Kidney ») se masquent en limite de page."""
    m = re.search(r'id="product-tree-json"[^>]*>(.*?)</script>', page, re.S)
    if not m: raise RuntimeError("liste des produits AGRINFO introuvable")
    leaves = []
    def walk(nodes, depth):
        for n in nodes:
            if n.get("children"): walk(n["children"], depth + 1)
            else: leaves.append((n["label"].split(" - ", 1)[-1].strip().lower(), n["value"], depth))
    walk(json.loads(m[1]), 0)
    names = Counter(x[0] for x in leaves)
    return [v for name, v, depth in leaves if names[name] > 1 or depth == 0]

def window(changes, today, months):
    """AGRINFO sert ou non, selon le moment, des lignes plus anciennes que la période demandée : on applique la période nous-mêmes."""
    y, m = divmod(today.year * 12 + today.month - 1 - months, 12)
    since = f"{y:04d}-{m + 1:02d}-{min(today.day, 28):02d}"
    return {k: v for k, v in changes.items() if max((c[1] for c in v[1:] if c[1]), default="9999") >= since}

def collect(period="24"):
    q = lambda n: get(f"{URL}?period={period}&page={n}", timeout=60).decode("utf-8")
    page1 = q(1); first, total, upd = parse(page1)
    if not total or not first: raise RuntimeError("structure de page AGRINFO inattendue")
    allv = dict(first); empty = 0
    for d, _, _ in pmap(lambda n: parse(q(n)), range(2, -(-total // 10) + 1), 6): allv.update(d)
    for d, t, _ in pmap(lambda v: parse(get(f"{URL}?period={period}&product_categories={v}", timeout=60).decode("utf-8")), homonyms(page1), 6):
        if t > 1: raise RuntimeError("le filtre par produit d'AGRINFO ne répond plus")
        allv.update(d); empty += not d  # catégorie comptée par AGRINFO mais sans aucune LMR (poissons, alimentation animale, produits transformés)
    seen = len({k.split("|")[0] for k in allv})
    if seen + empty < total: raise RuntimeError(f"{seen + empty} produits lus sur {total}")
    allv = window(allv, date.today(), int(period))
    return {"source": URL, "updated": upd, "products": seen, "announced": total, "period": period, "changes": dict(sorted(allv.items()))}

if __name__ == "__main__":
    r = collect(); json.dump(r, open(sys.argv[1], "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("agrinfo", r["products"], "produits", len(r["changes"]), "changements", r["updated"])
