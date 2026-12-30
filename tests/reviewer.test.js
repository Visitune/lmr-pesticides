/* Pour chaque objection : le dossier de référence ne la déclenche pas, une seule altération la déclenche. */
const { test } = require("node:test"), A = require("node:assert/strict"); const { E, V, R, mk, run, pid, RES } = require("./lib.js");
const T = "2027-01-04", J = "Exposition à 3 % de l'ARfD chez l'enfant et 1 % de la DJA, hypothèses EFSA PRIMo.";
/* Référence : dépassement de glyphosate, retrait chez des professionnels, danger écarté par écrit, tout est fait et prouvé */
function base() {
  const c = mk("0110020", "glyphosate", 1.2, { role: "transformateur", context: "autocontrole", lot: "L1", company: "S", supplier: "F", clients: "Client A, 100 kg, France", author: "Relecteur",
    dates: { sampling: "2026-12-30", known: "2026-12-31", marketed: "2026-12-20", blocked: "2026-12-31", notified: "2026-12-31" }, lab: { name: "Labo", iso: "oui", report: "R1", sampling: "Dix unités prises sur la palette" },
    where: { stock: true, pro: true }, mass: { in: "1000", stock: "400", shipped: "598", sample: "2" }, risk: { conclusion: "ecarte", justification: J, author: "Dr X" },
    siblings: { checked: "oui", detail: "L2 et L3 examinés, bloqués" }, fate: { choice: "destruction", detail: "Prestataire Z, certificat attendu" },
    cause: { family: "usage", why: ["a", "b", "c", "", ""], corrective: "Nouveau contrat avec registre de traitements exigé", check: "5 lots suivants sous 50 % de la LMR", due: "2027-03-01" } });
  Object.assign(c.results[0], { cmr: "non", lq: "0.01", lmrManual: "" });
  c.actions = Object.fromEntries(R.D.map(d => [d.id, { date: "2026-12-31", proof: "doc" }])); return c;
}
const M = { // altération par objection : [fonction, état]
  R01: c => c.results[0].value = "", R02: c => c.results[0].lmrManual = "0.4", R03: c => { c.results[0].lmrManual = "0.4"; c.results[0].lmrSource = "x"; }, R04: c => { c.results[0].nd = true; c.results[0].value = ""; c.results[0].lq = "9"; },
  R05: c => c.results[0].lq = "", R06: c => { c.context = "officiel"; c.results[0].uType = "own"; c.results[0].u = "20"; }, R07: c => { c.results[0].uType = "own"; c.results[0].u = "60"; }, R08: c => { c.results[0].uType = "own"; c.results[0].u = "30"; },
  R09: c => { c.results[0].residueId = RES.chlorpyrifos; c.results[0].value = "0.015"; }, R10: c => c.results[0].value = "0.45", R11: c => c.state = "transforme", R12: c => { c.state = "transforme"; c.results[0].pf = "2"; }, R13: c => { c.state = "transforme"; c.results[0].pf = "20"; },
  R14: c => { c.results[0].residueId = RES.carbendazime; c.dates.sampling = "2027-02-10"; }, R15: c => { c.productId = pid("0110050"); c.results[0].residueId = RES.carbN; c.dates.sampling = "2027-02-10"; }, R16: c => { c.results[0].residueId = RES.carbendazime; c.results[0].value = "0.05"; },
  R17: c => c.dates.sampling = "", R18: c => c.dates.known = "2026-12-01", R19: c => c.dates.marketed = "", R20: c => c.lab.iso = "", R21: c => c.lab.sampling = "", R22: c => c.lot = "",
  T01: c => c.results[0].cmr = "oui", T02: c => c.risk.justification = "ok", T03: c => { c.sector = "feed"; c.productId = pid("0110990") || c.productId; c.noPrimo = true; }, T04: c => c.results[0].residueId = RES.chlorpyrifos, T05: c => { c.results[0].residueId = RES.cuivre; c.results[0].value = "200"; },
  T06: c => { c.risk.portion = "500"; c.risk.bw = "10"; c.results[0].value = "18"; c.results.push({ ...E.blank().results[0], residueId: RES.glyphosate, value: "18", lq: "0.01", cmr: "non" }); }, T07: c => c.results[0].cmr = "", T08: c => c.results[0].arfdManual = "1", T09: c => c.productId = pid("0110020"), T10: c => { c.state = "transforme"; c.results[0].pf = "1"; c.results[0].pfSource = "x"; },
  M01: c => { c.dates.blocked = ""; delete c.actions.bloquer; }, M02: c => c.siblings.checked = "", M03: c => c.dates.notified = "2027-01-20", M04: c => delete c.actions.retrait, M05: c => { c.where.conso = true; c.risk.conclusion = ""; delete c.actions.rappel; }, M06: c => { c.where.conso = true; c.risk.conclusion = ""; delete c.actions.rappelconso; },
  M07: c => c.where = { stock: false, pro: false, conso: false }, M08: c => c.where = { stock: true, pro: false, conso: true }, M09: c => c.clients = "", M10: c => { c.organic = true; delete c.actions.bio; }, M11: c => c.counter = { result: "favorable", asked: "" }, M12: c => { c.dates.known = "2026-12-30"; delete c.actions.trace; }, M13: c => c.actions.trace.proof = "", M14: c => c.actions.trace = { na: true }, M15: c => c.actions.retrait = { na: true, why: "x" },
  B01: c => c.mass.shipped = "500", B02: c => c.mass.in = "", B03: c => { c.mass.shipped = ""; c.mass.used = "598"; }, B04: c => c.fate.detail = "mélanger avec le lot 4", B05: c => c.fate.choice = "don", B06: c => c.fate.choice = "reexport", B07: c => c.fate.choice = "", B08: c => { c.fate.choice = "transformation"; c.fate.detail = ""; }, B09: c => { c.sector = "feed"; c.fate.choice = "retour"; },
  C01: c => c.cause.why = ["a", "", "", "", ""], C02: c => c.cause.corrective = "Blocage du lot concerné", C03: c => c.cause.check = "à suivre", C04: c => c.cause.why = ["a", "b", "erreur humaine", "", ""], C05: c => c.supplier = "",
  S01: [() => 0, { age: 9 }], S02: [() => 0, { toReview: [{ label: "x" }] }], S03: [() => 0, { changed: ["x"] }], S04: [() => 0, { gaps: ["x"] }], S05: c => { c.results[0].residueId = "276"; c.productId = E.product && require("./fixture.json").lmr.products.find(p => { const l = E.lmr("276", p[0], "2026-12-30", ""); return l.next && l.next.fixed; })[0]; },
};
const REF = run(base());
test("dossier de référence : aucune objection", () => A.deepEqual(REF.r.list.map(o => o.id + " " + o.detail), []));
test("chaque objection a son essai", () => A.deepEqual(V.O.map(o => o.id).filter(i => !M[i]), []));
for (const o of V.O) test("objection " + o.id + " : " + o.t, () => {
  if (o.id === "T03" || o.id === "T09") { const f = require("./fixture.json").primo, k = JSON.stringify(f); const c = base(); f.children.raw = {}; f.adults.raw = {}; f.chronic = {}; E.init(require("./fixture.json")); try { A.ok(run(c).ids.includes(o.id)); } finally { Object.assign(f, JSON.parse(k)); E.init(require("./fixture.json")); } return; }
  const c = base(), m = M[o.id], [f, st] = Array.isArray(m) ? m : [m]; f(c); const r = run(c, st); A.ok(r.ids.includes(o.id), "non déclenchée ; obtenu : " + r.ids.join(" "));
});
test("une levée écrite retombe si le constat change", () => { const c = base(); c.lab.iso = ""; const o = run(c).r.list.find(x => x.id === "R20"); c.waivers.R20 = { text: "Accréditation vérifiée au téléphone, attestation à suivre", author: "X", sig: o.sig }; A.ok(run(c).r.list.find(x => x.id === "R20").waived);
  const d = base(); d.lot = ""; const p = run(d).r.list.find(x => x.id === "R22"); d.waivers.R22 = { text: "Numéro demandé au fournisseur ce matin", author: "X", sig: p.sig }; d.lab.report = ""; const q = run(d).r.list.find(x => x.id === "R22"); A.ok(!q.waived && q.stale); });
test("une interdiction ne se lève pas par écrit", () => { const c = base(); c.fate.choice = "dilution"; const o = run(c).r.list.find(x => x.id === "B04"); c.waivers.B04 = { text: "Accord oral de la direction du site", author: "X", sig: o.sig }; A.ok(!run(c).r.ready); });
test("« sans mélange » n'est pas une dilution", () => { const c = base(); c.fate.detail = "Destruction sans mélange avec un autre lot"; A.ok(!run(c).ids.includes("B04")); });
