"""LMR précédentes / en vigueur / à venir. Source : AGRINFO MRL Tracker (COLEAD), extraits réutilisables avec mention de la source :
https://agrinfo.eu/legal-disclaimer/"""
import html, json, re, sys
from datetime import datetime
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

def collect(period="24"):
    q = lambda n: get(f"{URL}?period={period}&page={n}", timeout=60).decode("utf-8")
    first, total, upd = parse(q(1))
    if not total or not first: raise RuntimeError("structure de page AGRINFO inattendue")
    pages = -(-total // 10); allv = dict(first)
    for d, _, _ in pmap(lambda n: parse(q(n)), range(2, pages + 1), 5): allv.update(d)
    return {"source": URL, "updated": upd, "products": total, "period": period, "changes": dict(sorted(allv.items()))}

if __name__ == "__main__":
    r = collect(); json.dump(r, open(sys.argv[1], "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("agrinfo", r["products"], "produits", len(r["changes"]), "changements", r["updated"])
