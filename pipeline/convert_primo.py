"""Consommations EFSA PRIMo rév. 3.1 (CC-BY 4.0, https://doi.org/10.5281/zenodo.4447293) -> data/primo.json. À lancer à la main."""
import json, sys, warnings
import openpyxl
warnings.simplefilter("ignore")
wb = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
num = lambda x: x if isinstance(x, (int, float)) and not isinstance(x, bool) else None
sig = lambda x: None if x is None else float(f"{x:.5g}")
def acute(name):
    raw, proc = {}, []
    for i, r in enumerate(wb[name].iter_rows(values_only=True)):
        if i < 12 or not num(r[1]): continue
        code = f"{int(r[1]):07d}"; lp, bw, case = num(r[14]), num(r[17]), r[23]
        if not lp or case is None: continue
        # [g/kg pc, régime, poids corporel, portion g, masse unitaire comestible g, cas, facteur de variabilité]
        rec = [sig(lp), str(r[16] or "").strip(), sig(bw), sig(num(r[18])), sig(num(r[19])), str(case), num(r[24]) or 1]
        if r[0] in (3, 4, "3", "4") and code not in raw: raw[code] = rec
        elif " / " in str(r[2]): proc.append([code, str(r[2]).strip(), num(r[12]), *rec])
    return {"raw": raw, "processed": proc}
rows = list(wb["chronic_consumption"].iter_rows(values_only=True))
diets = [str(x).strip() for x in rows[10][4:41]]
chron = {}
for r in rows[11:]:
    if r[0] in (4, "4", 3, "3") and num(r[1] if not isinstance(r[1], str) else (int(r[1]) if r[1].isdigit() else None)):
        v = [(num(x) or 0, d) for x, d in zip(r[4:41], diets) if not d.startswith("Column")]
        m = max(v)
        if m[0] > 0: chron.setdefault(f"{int(r[1]):07d}", [sig(m[0]), m[1]])
out = {"source": "EFSA PRIMo rev. 3.1", "doi": "10.5281/zenodo.4447293", "licence": "CC-BY-4.0",
       "children": acute("acute_overview_children"), "adults": acute("acute_overview_adults"), "chronic": chron}
json.dump(out, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print({k: (len(out[k]["raw"]), len(out[k]["processed"])) for k in ("children", "adults")}, "chronique", len(chron))
