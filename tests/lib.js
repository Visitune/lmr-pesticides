const E = require("../app/engine.js"), R = require("../app/rules.js"), V = require("../app/reviewer.js");
E.init(require("./fixture.json")); E.setToday("2027-01-04");
const pid = code => require("./fixture.json").lmr.products.find(p => p[1] === code)[0];
const RES = { chlorpyrifos: "56", carbendazime: "38", carbN: "3310", thioN: "3710", cuivre: "4050", eto: "91", glyphosate: "120", chlorate: "2378", dithio: "83", endrine: "86", delta: "69" };
const mk = (code, sub, value, o = {}) => {
  const c = E.blank(); c.productId = pid(code); c.productName = E.clean(E.product(c.productId).name); c.dates.sampling = "2026-12-30";
  Object.assign(c.results[0], { residueId: RES[sub] || sub, name: sub, value: String(value), lq: "0.001" }, o.r); delete o.r;
  for (const k of Object.keys(o)) c[k] && typeof c[k] === "object" ? Object.assign(c[k], o[k]) : c[k] = o[k]; return c;
};
const run = (c, state) => { const v = E.evaluate(c), d = R.list(c, v, E), r = V.review(c, v, d, E, state); return { v, d, r, ids: r.list.map(x => x.id), disp: d.map(x => x.id) }; };
module.exports = { E, R, V, pid, RES, mk, run };
