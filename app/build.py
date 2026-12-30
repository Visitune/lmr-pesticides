"""Assemble l'application en un seul fichier HTML. Échoue si une disposition ou une objection cite une source inconnue."""
import json, re, subprocess, sys
from pathlib import Path
A = Path(__file__).parent; D = A.parent / "data"
def main(outs):
    chk = subprocess.run(["node", "-e", """const R=require('./rules.js'),V=require('./reviewer.js'),L=require('./learn.js'),S=new Set(require('./sources.json').map(x=>x.id)),b=[];
for(const x of [...L.STEPS.map(z=>({id:'étape '+z.t,...z})),...L.QUIZ.map(z=>({id:z.q,...z})),...R.D,...V.O,...Object.entries(R.FATES).map(([id,f])=>({id,...f}))]){if(!x.src||!x.src.length)b.push(x.id+' sans source');for(const s of x.src||[])if(!S.has(s))b.push(x.id+' cite '+s)}
for(const d of R.D)if(!d.lvl)b.push(d.id+' sans niveau');
if(b.length){console.error(b.join('\\n'));process.exit(1)}"""], cwd=A, capture_output=True, text=True, encoding="utf-8")
    if chk.returncode: sys.exit("Construction refusée :\n" + chk.stderr)
    for s in json.loads((A / "sources.json").read_text(encoding="utf-8")):
        if not (s["url"].startswith("https://") and s["q"] and s["checked"]): sys.exit("source incomplète : " + s["id"])
    files = {p: json.loads((D / p).read_text(encoding="utf-8")) for p in ("lmr.json", "substances.json", "agrinfo.json", "textes.json", "reviewed.json", "primo.json", "pf.json", "manifest.json")}
    files["sources.json"] = json.loads((A / "sources.json").read_text(encoding="utf-8"))
    tag = lambda n, o: f'<script type="application/json" id="d-{n[:-5]}">' + json.dumps(o, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c") + "</script>"
    js = "\n".join((A / f).read_text(encoding="utf-8") for f in ("engine.js", "rules.js", "reviewer.js", "update.js", "learn.js", "ui.js"))
    if "</script" in js.lower(): sys.exit("balise script dans le code")
    h = (A / "template.html").read_text(encoding="utf-8")
    h = h.replace("/*STYLE*/", (A / "style.css").read_text(encoding="utf-8")).replace("<!--DATA-->", "\n".join(tag(n, o) for n, o in files.items())).replace("/*SCRIPT*/", js)
    for o in outs: Path(o).parent.mkdir(parents=True, exist_ok=True); Path(o).write_text(h, encoding="utf-8", newline="\n")
    print(f"{len(h.encode()) / 1e6:.2f} Mo", *outs)
main(sys.argv[1:] or [A.parent / "index.html"])
