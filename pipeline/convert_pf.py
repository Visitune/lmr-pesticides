"""Facteurs de transformation médians de la base européenne (BfR, BPI, RIVM pour l'EFSA, 2018, CC BY 4.0).
https://zenodo.org/records/1488653 : études prises en compte jusqu'au 30/06/2016. Conversion ponctuelle :
python pipeline/convert_pf.py EU_Processing_Factors_db_P.xlsx"""
import json, re, sys
from pathlib import Path
import openpyxl

D = Path(__file__).parent.parent / "data"

def norm(s):
    s = re.sub(r"\s+", " ", (s or "").lower()).strip()
    m = re.match(r"^([^,(]+), ([a-z-]+-)$", s)  # « cyhalothrin, lambda- » -> « lambda-cyhalothrin »
    return (m.group(2) + m.group(1)) if m else s

def matches(substance, residue_name):
    """Correspondance stricte : le nom de la définition commence par la substance, jamais par un isomère différent."""
    e = re.sub(r"^sum of ", "", norm(residue_name))
    return e == substance or bool(re.match(re.escape(substance) + r"(?![a-z0-9-])(?! [a-z]{4,}(yl|ide|ate)\b)", e))

def convert(path):
    R = list(openpyxl.load_workbook(path, read_only=True)["List Median PF"].iter_rows(values_only=True))
    h = next(i for i, r in enumerate(R) if r and r[0] == "ParamCode Active Substance")
    col = {n: i for i, n in enumerate(R[h]) if n}
    residues = json.load(open(D / "lmr.json", encoding="utf-8"))["residues"]
    rows, by, lost = [], {}, set()
    for r in R[h + 1:]:
        if not r or not r[0]: continue
        g = lambda n: r[col[n]]
        code = re.match(r"P(\d{7})", str(g("Matrix Code")))
        if not code or g("Median PF") is None: continue
        sub = str(g("ParamName Active Substance")).strip()
        ids = [i for i, x in residues.items() if matches(norm(sub), x["e"])]
        if not ids: lost.add(sub); continue
        rows.append([sub, code[1], str(g("Processed Commodity")).strip(), round(float(g("Median PF")), 4), 1 if str(g("Median PF <?")).strip() == "<" else 0,
                     str(g("Median PF reliable?")).strip(), int(g("Number Individual PF Included In Median") or 0)])
        for i in ids: by.setdefault(i, set()).add(sub)
    return {"source": "https://zenodo.org/records/1488653", "until": "2016-06-30", "rows": rows, "residues": {k: sorted(v) for k, v in by.items()}}, lost

if __name__ == "__main__":
    out, lost = convert(sys.argv[1])
    (D / "pf.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(out["rows"]), "facteurs,", len(out["residues"]), "définitions de résidus ;", len(lost), "substances non rapprochées :", sorted(lost))
