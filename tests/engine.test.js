const { test } = require("node:test"), A = require("node:assert/strict"); const { E, R, V, pid, RES, mk, run } = require("./lib.js");
const near = (a, b) => A.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`), man = l => ({ lmrManual: l, lmrSource: "test" });
const one = c => E.evaluate(c).items[0];
test("exemple officiel du règlement 2026/765 : 2,2 pour une LMR de 1", () => { const i = one(mk("0110020", "glyphosate", 2.2, { context: "officiel", r: man(1) })); near(i.low, 1.1); A.equal(i.status, "non_conforme"); });
test("résultat − U égal à la LMR : pas de dépassement établi", () => A.equal(one(mk("0110020", "glyphosate", 2, { context: "officiel", r: man(1) })).status, "surveiller"));
test("résultat égal à la LMR : conforme", () => A.equal(one(mk("0110020", "glyphosate", 1, { origin: "TIERS", r: man(1) })).status, "conforme"));
test("virgule décimale", () => near(one(mk("0110020", "glyphosate", "2,2", { r: man(1) })).x, 2.2));
test("cuivre : 50 % en 2026, 20 % dès le 1er janvier 2027", () => { const c = d => one(mk("0110020", "cuivre", 1.3, { context: "officiel", dates: { sampling: d }, r: man(1) })); A.equal(c("2026-12-31").U.pct, 50); A.equal(c("2026-12-31").status, "surveiller"); A.equal(c("2027-01-01").U.pct, 20); A.equal(c("2027-01-01").status, "non_conforme"); });
test("carbendazime, orange : 0,2 puis 0,01 le 29 janvier 2027", () => { const l = d => E.lmr("38", pid("0110020"), d, "").val.n; near(l("2027-01-28"), .2); near(l("2027-01-29"), .01); });
test("clause transitoire et exceptions du règlement 2026/1546", () => { const l = (r, p, m) => E.lmr(r, pid(p), "2027-02-10", m); near(l("3310", "0110050", "2027-01-10").val.n, .7); near(l("3310", "0110050", "2027-02-01").val.n, .01); near(l("3310", "0110020", "2027-01-10").val.n, .01); near(l("3710", "0110050", "2027-01-10").val.n, .01); A.ok(l("3310", "0110020", "2027-01-10").exception); A.ok(l("3310", "0110050", "2027-01-10").transition); });
test("difénoconazole : le règlement (5 mai 2027) prime sur la base UE (6 mai)", () => { const k = Object.entries(require("./fixture.json").lmr.residues).find(([, r]) => r.v.some(v => v[2] === "32026R2299")); const x = E.versions(k[0], pid("0110020")).find(v => v.celex === "32026R2299"); A.equal(x.date, "2027-05-05"); A.equal(x.dateDb, "2027-05-06"); A.ok(x.fixed); });
test("exceptions du règlement 2024/1342 lues couple par couple", () => { const t = require("./fixture.json").textes.clauses["32024R1342"].except, x = (r, p) => E.excepted(t, r, pid(p)); A.ok(x("69", "0130020")); A.ok(x("69", "0211000")); A.ok(!x("69", "0130010")); A.ok(!x("69", "0163040")); A.ok(x("210", "0163040")); A.ok(!x("210", "0130020")); A.ok(!x("3390", "0130020")); });
test("arrêté français : couple visé, pays tiers, dates", () => { const c = o => one(mk("0110020", "carbendazime", .05, Object.assign({ origin: "TIERS" }, o))); A.equal(c().status, "non_conforme"); A.equal(c({ origin: "UE" }).ban, undefined); A.equal(c({ dates: { sampling: "2027-01-09" } }).ban, undefined); A.ok(c({ dates: { sampling: "2027-01-08" } }).ban); A.equal(one(mk("0110020", "carbendazime", .0005, { origin: "TIERS" })).status, "conforme"); });
test("facteur de transformation", () => { const i = one(mk("0110020", "glyphosate", 6, { state: "transforme", context: "officiel", r: { pf: "4", pfSource: "x" } })); near(i.limit, i.base * 4); });
test("transformé sans facteur : non satisfaisant", () => A.equal(one(mk("0110020", "chlorpyrifos", 5, { state: "transforme" })).status, "non_satisfaisant"));
test("infantile : 0,01 ; endrine 0,003", () => { near(one(mk("0110020", "glyphosate", .02, { audience: "bebe" })).limit, .01); near(one(mk("0110020", "endrine", .002, { audience: "lait" })).limit, .003); });
test("incertitude refusée en autocontrôle sans valeur toxicologique", () => { const a = c => one(mk("0110020", "chlorpyrifos", .015, { context: c })); A.equal(a("officiel").status, "surveiller"); A.equal(a("autocontrole").status, "non_conforme"); });
test("non quantifié : preuve seulement si LQ ≤ LMR", () => { const a = lq => one(mk("0110020", "chlorpyrifos", "", { r: { nd: true, lq } })).status; A.equal(a("0.01"), "conforme"); A.equal(a("0.05"), "indetermine"); A.equal(a(""), "indetermine"); });
test("jamais de LMR supposée", () => { const i = one(mk("0110000", "carbendazime", .5)); A.equal(i.limit ?? null, null); A.equal(i.status, "indetermine"); A.match(i.why, /groupe/); near(one(mk("0110000", "chlorpyrifos", .5)).limit, .01); });
test("additif et oxyde d'éthylène : 0,1 mg/kg", () => near(one(mk("0110020", "eto", .2, { state: "additif" })).limit, .1));
test("exposition aiguë : formule 2a vérifiée à la main", () => { const [lp, , bw, portion, ue, cs, vf] = require("./fixture.json").primo.children.raw["0110020"]; A.equal(cs, "2a"); near(E.iesti([lp, "", bw, portion, ue, cs, vf], 1), (ue * vf + portion - ue) / 1000 / bw); });
test("jours ouvrés : Noël, week-end, Pâques, Ascension", () => { A.equal(E.addWorkingDays("2026-12-24", 1), "2026-12-28"); A.equal(E.addWorkingDays("2026-12-31", 1), "2027-01-04"); A.equal(E.addWorkingDays("2027-03-26", 1), "2027-03-30"); A.equal(E.addWorkingDays("2027-05-05", 1), "2027-05-07"); });
test("bilan matière", () => { const c = E.blank(); c.mass = { in: "1000", stock: "400", shipped: "598", sample: "2" }; A.ok(E.mass(c).ok); c.mass.shipped = "500"; A.ok(!E.mass(c).ok); });

/* 20 cas types : statut, mesure, dispositions attendues et exclues */
const W = o => ({ where: Object.assign({ stock: true, pro: false, conso: false }, o) }), out = W({ pro: true }), conso = W({ pro: true, conso: true });
const CASES = [
  ["orange, chlorpyrifos, en stock", mk("0110020", "chlorpyrifos", .05), "non_conforme", "blocage", ["bloquer", "notifier", "devenir"], ["retrait", "rappel"]],
  ["même cas, chez des clients", mk("0110020", "chlorpyrifos", .05, out), "non_conforme", "retrait", ["retrait", "clients", "etat"], ["rappel", "rappelconso"]],
  ["même cas, chez le consommateur", mk("0110020", "chlorpyrifos", .05, conso), "non_conforme", "rappel", ["rappel", "rappelconso", "notifier"], []],
  ["pomme conforme", mk("0130010", "glyphosate", .01, { origin: "TIERS" }), "conforme", "aucune", ["rapport"], ["bloquer", "notifier"]],
  ["zone d'incertitude, contrôle officiel", mk("0110020", "glyphosate", .15, { context: "officiel", r: man(.1) }), "surveiller", "precaution", ["surv", "bloquer"], ["retrait", "notifier"]],
  ["dépassement, danger écarté par écrit, clients pro", mk("0110020", "glyphosate", 1, { ...out, r: man(.1), risk: { conclusion: "ecarte", author: "X", justification: "Exposition à 3 % de l'ARfD chez l'enfant, hypothèses EFSA PRIMo." } }), "non_conforme", "retrait", ["retrait", "notifier"], ["rappel"]],
  ["même dossier chez le consommateur : pas de rappel si danger écarté", mk("0110020", "glyphosate", 1, { ...conso, r: man(.1), risk: { conclusion: "ecarte", author: "X", justification: "Exposition à 3 % de l'ARfD chez l'enfant, hypothèses EFSA PRIMo." } }), "non_conforme", "retrait", ["retrait"], ["rappel"]],
  ["bio, sous la LMR", mk("0130010", "glyphosate", .05, { organic: true }), "suivre", "aucune", ["bio", "suivre"], ["retrait"]],
  ["bio, au-dessus de la LMR", mk("0130010", "glyphosate", 3, { organic: true, ...out }), "non_conforme", "retrait", ["bio", "retrait"], []],
  ["substance non approuvée sous la LMR, France", mk("0110020", "chlorpyrifos", .005), "suivre", "aucune", ["suivre"], ["bloquer"]],
  ["import, arrêté français", mk("0110020", "carbendazime", .05, { origin: "TIERS" }), "non_conforme", "blocage", ["arrete", "import"], []],
  ["lait infantile", mk("1020010", "glyphosate", .05, { audience: "lait", ...out }), "non_conforme", "retrait", ["infantile"], []],
  ["huile sans facteur", mk("0402010", "chlorpyrifos", .5, { state: "transforme" }), "non_satisfaisant", "blocage", ["facteur", "bloquer"], []],
  ["alimentation animale", mk("0500090", "chlorpyrifos", .5, { sector: "feed", ...out }), "non_conforme", "retrait", ["feed"], []],
  ["produit animal", mk("1020010", "chlorpyrifos", .5, { sector: "animal" }), "non_conforme", "blocage", ["animal"], ["feed"]],
  ["oxyde d'éthylène, sésame", mk("0401080", "eto", 2, conso), "non_conforme", "rappel", ["eto", "rappel"], []],
  ["chlorate", mk("0251020", "chlorate", 5), "non_conforme", "blocage", ["biocide"], ["eto"]],
  ["livré dans l'UE", mk("0110020", "chlorpyrifos", .05, W({ pro: true, eu: true })), "non_conforme", "retrait", ["ue"], []],
  ["non quantifié", mk("0110020", "chlorpyrifos", "", { r: { nd: true, lq: "0.01" } }), "conforme", "aucune", [], ["bloquer"]],
  ["donnée manquante", mk("0110020", "chlorpyrifos", ""), "indetermine", "aucune", [], ["retrait"]],
];
for (const [n, c, st, me, yes, no] of CASES) test("cas : " + n, () => { const r = run(c); A.equal(r.v.status, st); A.equal(r.v.measure, me); for (const d of yes) A.ok(r.disp.includes(d), "manque " + d); for (const d of no) A.ok(!r.disp.includes(d), "en trop " + d); });
test("20 cas, délais légaux", () => { A.equal(CASES.length, 20); const a = run(mk("0110020", "chlorpyrifos", .05, { ...conso, dates: { known: "2026-12-31" } })).v; A.equal(a.deadline, "2027-01-04"); const b = run(mk("0110020", "glyphosate", 1, { ...out, dates: { known: "2026-12-31" }, r: man(.1), risk: { conclusion: "ecarte", author: "X", justification: "Exposition à 3 % de l'ARfD chez l'enfant, hypothèses EFSA PRIMo." } })).v; A.equal(b.deadline, "2027-01-07"); });
test("chaque disposition du catalogue sort au moins une fois", () => { const seen = new Set(CASES.flatMap(x => run(x[1]).disp)); A.deepEqual(R.D.map(d => d.id).filter(d => !seen.has(d)), []); });
test("un danger établi ne s'écarte pas par écrit", () => { const v = run(mk("0110020", "chlorpyrifos", .05, { risk: { conclusion: "ecarte", author: "X", justification: "x".repeat(60) } })).v; A.equal(v.danger, "avere"); });
test("chaque produit transformé renvoie à un produit brut existant", () => { const codes = new Set(require("../data/lmr.json").products.map(p => p[1])), src = require("node:fs").readFileSync(require("node:path").join(__dirname, "../app/engine.js"), "utf8"), bloc = src.match(/const PROCESSED = \[(.*)\];/)[1], vus = [...bloc.matchAll(/"(\d{7})"/g)].map(m => m[1]); A.ok(vus.length >= 15); A.deepEqual(vus.filter(c => !codes.has(c)), []); });
test("facteurs de transformation : rapprochement strict des substances et données cohérentes", () => { const pf = require("../data/pf.json"), R = require("../data/lmr.json").residues; A.ok(pf.rows.length > 1000); A.deepEqual(pf.residues["10"], ["Acetamiprid"]); A.ok(pf.rows.every(r => r[3] >= 0 && /^\d{7}$/.test(r[1]))); for (const [id, subs] of Object.entries(pf.residues)) for (const x of subs) A.ok(R[id].e.toLowerCase().includes(x.split(/[, (]/)[0].toLowerCase()), id + " " + x); });
