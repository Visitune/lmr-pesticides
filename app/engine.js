/* Moteur de décision : LMR à la date utile, statut, risque. Aucune valeur n'est supposée : une donnée absente donne « à vérifier ». */
(function (root, make) { const m = make(); if (typeof module === "object" && module.exports) module.exports = m; else root.Engine = m; })(this, function () {
  const EPS = 1e-9;
  const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’´`′]/g, "'").replace(/\s+/g, " ").trim();
  let fixed = null;
  const today = () => { if (fixed) return fixed; const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const num = v => { if (v === null || v === undefined || String(v).trim() === "") return null; const n = Number(String(v).replace(",", ".").replace(/\s/g, "")); return Number.isFinite(n) ? n : null; };
  const fmt = (n, d = 4) => n === null || n === undefined ? "–" : new Intl.NumberFormat("fr-FR", { maximumSignificantDigits: d }).format(n);
  const frDate = s => s ? s.slice(0, 10).split("-").reverse().join("/") : "–";

  let db = null, P, R, codeToId;
  function init(d) {
    db = d; R = d.lmr.residues; P = new Map(d.lmr.products.map(p => [p[0], { id: p[0], code: p[1], name: p[2], sci: p[3], en: p[4], parent: p[5], syn: p[6] || "" }]));
    codeToId = new Map(d.lmr.products.map(p => [p[1], p[0]]));
    d.byRes = {};
    for (const [id, s] of Object.entries(d.substances)) for (const r of s.r) (d.byRes[r] = d.byRes[r] || []).push(s);
    for (const p of P.values()) { const q = P.get(p.parent); if (q) q.group = true; }
  }
  const product = id => P.get(Number(id)), residue = id => R[id];
  const clean = s => String(s || "").replace(/\s*(\(\d+\)|\([RLFA]\),?)+\s*$/g, "").replace(/^[a-z]\)\s*/, "").trim();

  /* ---------- LMR ---------- */
  const parseVal = v => !v ? null : v === "NR" ? { nr: true } : { n: Number(v.replace("*", "")), loq: v.includes("*"), txt: v };
  function vec(r, pid) { for (const [k, ids] of Object.entries(r.x)) if (ids.includes(pid)) return k.split("|"); return r.d.split("|"); }
  function versions(rid, pid) {
    const r = R[rid]; if (!r) return [];
    const v = pid ? vec(r, Number(pid)) : [];
    return r.v.map((x, i) => {
      const cl = (db.textes.clauses || {})[x[2]] || {};
      const date = cl.applies || x[1];
      return { reg: x[0], date, dateDb: x[1], fixed: !!(cl.applies && cl.applies !== x[1]), celex: x[2], code: x[3], annex: x[4], def: x[5], cl, val: parseVal(v[i]) };
    }).filter(x => x.date).map((x, i) => [x, i]).sort((a, b) => a[0].date < b[0].date ? -1 : a[0].date > b[0].date ? 1 : a[1] - b[1]).map(x => x[0]);
  }
  /* L'exception d'une clause transitoire vise-t-elle ce couple ? Dans le doute, oui (lecture la plus stricte). */
  function excepted(text, rid, pid) {
    if (!text) return false;
    const t = norm(text), p = product(pid), r = R[rid];
    const names = clean(p.name).split("/").map(x => norm(x.replace(/\(.*?\)/g, ""))).filter(Boolean);
    const inSeg = s => names.some(n => new RegExp("(^|[^a-z])" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![a-z])(?! de terre)").test(s));
    const words = norm(r.n + " " + (r.e || "")).split(/[^a-z0-9-]+/).filter(w => w.length > 5).slice(0, 12).map(w => w.slice(0, 7));
    const segs = t.split(/,?\s+et (?=(?:pour |a |au |du |de )?(?:l'|la |le |les |[a-z]))(?=(?:(?! et )[^,])*present)/);
    const named = segs.filter(s => /present|dans ou sur/.test(s));
    if (!named.length) return inSeg(t);
    return named.some(s => words.some(w => s.includes(w)) && inSeg(s));
  }
  /* LMR applicable le jour J à un lot mis sur le marché le `marketed` (vide = pas encore). */
  function lmr(rid, pid, day, marketed) {
    const r = R[rid], p = product(pid);
    if (!r || !p) return null;
    const vs = versions(rid, pid), past = vs.filter(v => v.date <= day), next = vs.filter(v => v.date > day);
    let k = past.length - 1, skipped = null;
    while (k > 0 && marketed && past[k].cl.before && marketed < past[k].cl.before) {
      if (excepted(past[k].cl.except, rid, pid)) break;
      skipped = past[k]; k--;
    }
    let cur = past[k] || null;
    if (p.group && cur) { /* un groupe n'a de LMR que si tous ses produits ont la même */
      const at = q => { const w = versions(rid, q).filter(v => v.date <= cur.date).pop(); return w && w.val ? JSON.stringify(w.val) : ""; };
      const leaves = [...P.values()].filter(q => { if (q.group) return false; let a = P.get(q.parent); while (a) { if (a.id === p.id) return true; a = P.get(a.parent); } return false; });
      if (new Set(leaves.map(q => at(q.id))).size !== 1) cur = { ...cur, val: null };
      else cur = { ...cur, val: at(leaves[0].id) ? JSON.parse(at(leaves[0].id)) : null };
    }
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const up = next.find(v => !same(v.val, cur && cur.val)) || null;
    const defs = [...new Set(vs.map(v => v.def))];
    return { val: cur && cur.val, cur, next: up, skipped, transition: skipped ? skipped.cl.clause : null,
      exception: cur && cur.cl.except && excepted(cur.cl.except, rid, pid) ? cur.cl.except : null,
      group: !!p.group, footnote: /\((10|11)\)/.test(p.name), newDef: cur && String(cur.def) !== String(rid) && R[cur.def] ? String(cur.def) : null, defs,
      url: `https://ec.europa.eu/food/plant/pesticides/eu-pesticides-database/start/screen/mrls/details?lg_code=FR&pest_res_id_list=${rid}&product_id_list=${pid}`,
      actUrl: cur && cur.celex ? "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:" + cur.celex : null };
  }

  /* ---------- Toxicologie ---------- */
  function vtr(rid) {
    const subs = (db.byRes[rid] || []), pick = k => {
      const c = subs.map(s => ({ s, v: s.t[k] })).filter(x => x.v && x.v[0] > 0);
      c.sort((a, b) => a.v[0] - b.v[0]); return c[0] ? { n: c[0].v[0], src: [c[0].v[2], c[0].v[3]].filter(Boolean).join(" · "), sub: c[0].s.n } : null;
    };
    const rem = subs.map(s => ["ARfD", "ADI"].map(k => s.t[k] && !(s.t[k][0] > 0) ? s.t[k][3] : "").join(" ")).join(" ");
    const arfd = pick("ARfD"), adi = pick("ADI");
    const status = [...new Set(subs.map(s => s.s))];
    return { arfd, adi, none: !arfd && !adi, unset: /insufficient|concern|could not/i.test(rem) && !arfd && !adi, notNeeded: !arfd && /not (required|necessary|considered nec)|necessary/i.test(rem),
      subs, status, approved: status.includes("Approved"), known: subs.length > 0 };
  }

  /* ---------- Règles particulières ---------- */
  const INF4 = [[/cadusafos/, .006], [/demeton/, .006], [/ethoprophos/, .008], [/fipronil/, .004], [/propinebe/, .006]];
  const INF5 = [/aldrin|dieldrin/, /disulfoton/, /^endrin/, /fensulfothion/, /^fentine/, /haloxyfop/, /^heptachl/, /hexachlorobenz/, /^nitrofene/, /^omethoate/, /terbufos/];
  function infantLimit(rid) {
    const n = norm(R[rid] && R[rid].n);
    for (const [re, v] of INF4) if (re.test(n)) return { n: v, why: "limite spécifique de l'annexe IV du règlement (UE) 2016/127 (ou annexe VI de la directive 2006/125/CE)" };
    for (const re of INF5) if (re.test(n)) return { n: .003, why: "substance dont l'emploi est exclu (annexe V) : limite de contrôle 0,003 mg/kg" + (/^endrin|haloxyfop/.test(n) ? " (abaissement proposé par la Commission, pas encore adopté)" : "") };
    return { n: .01, why: "limite générale de l'alimentation infantile, par substance" };
  }
  const isCopper = rid => /cuivre|copper/.test(norm(R[rid] && R[rid].n)), isEtO = rid => /oxyde d'ethylene|ethylene oxide/.test(norm(R[rid] && R[rid].n));
  const FR26 = (() => {
    const base = "0110010 0110020 0110030 0110040 0110050 0130010 0130020 0130030 0130040 0130050 0130990 0140010 0140020 0140030 0140040".split(" ");
    const carb = [...base, ..."0151010 0151020 0163030 0163040 0231010 0231030 0231040 0242010 0260010 0260030 0280010 0401070 0500010 0500050 0500070 0500090".split(" ")];
    const thio = [...base, ..."0151020 0163030 0163040 0231010 0231030 0231040 0233010 0233020 0233030 0242010 0290000 0401070 0500010 0500050 0500070 0500090".split(" ")];
    return [[/carbendazim|benomyl/, carb], [/thiophanate/, thio], [/glufosinate/, ["0211000"]], [/dithiocarbamate|mancozeb/, "0163010 0151010 0163030 0163040 0154030 0152000 0211000 0231020 0233010 0251020".split(" ")]];
  })();
  function frBan(rid, pid, c, day) {
    if (c.origin !== "TIERS" || c.sector === "feed") return null;
    const p = product(pid), n = norm(R[rid] && R[rid].n + " " + (R[rid] && R[rid].e || "")); if (!p) return null;
    const hit = FR26.find(([re, codes]) => re.test(n) && codes.some(x => p.code === x || (x.endsWith("000") && p.code.startsWith(x.slice(0, 4)))));
    const d = c.dates.marketed || day;
    if (!hit || d < "2026-01-08" || d > "2027-01-08") return null;
    return { indirect: /dithiocarbamate/.test(n) };
  }

  /* ---------- Statut d'un résultat ---------- */
  const refDay = c => c.dates.sampling || today();
  function uncertainty(r, c) {
    const sampling = refDay(c), def = isCopper(r.residueId) && sampling >= "2027-01-01" ? 20 : 50, own = num(r.u);
    if (r.uType === "own" && own !== null && own >= 0) return { pct: own, def, own: true };
    return { pct: def, def, own: false };
  }
  function assess(r, c) {
    const o = { r, steps: [], flags: [], src: ["396-18"], status: "indetermine" }, day = refDay(c), pid = r.productId || c.productId;
    const res = residue(r.residueId), prod = product(pid);
    o.name = res ? clean(res.n) : r.name || "Substance non choisie"; o.vtr = res ? vtr(r.residueId) : { none: false, known: false, status: [], subs: [] };
    o.product = prod;
    const x = num(r.value), lq = num(r.lq); o.x = x; o.lq = lq;
    o.lmr = res && prod ? lmr(r.residueId, pid, day, c.dates.marketed) : null;
    let L = null, origin = "";
    const manual = num(r.lmrManual);
    if (c.audience !== "general") { const i = res ? infantLimit(r.residueId) : { n: .01, why: "limite générale de l'alimentation infantile" }; L = i.n; origin = i.why; o.src.push(c.audience === "lait" ? "127-4" : "125"); }
    else if (manual !== null) { L = manual; origin = "saisie par l'utilisateur : " + (r.lmrSource || "source non précisée"); o.manual = true; }
    else if (o.lmr && o.lmr.val && o.lmr.val.nr) { o.status = "sans_lmr"; o.steps.push("Aucune LMR n'est requise pour cette substance (annexe IV du règlement 396/2005)."); return risk(o, c); }
    else if (o.lmr && o.lmr.val) { L = o.lmr.val.n; origin = `${o.lmr.cur.reg}, applicable depuis le ${frDate(o.lmr.cur.date)}`; }
    if (isEtO(r.residueId) && c.state === "additif") { L = .1; origin = "additifs alimentaires : 0,1 mg/kg, règlement (UE) n° 231/2012"; o.src.push("231-OE"); }
    o.base = L; o.origin = origin;
    if (L === null) {
      o.why = !res || !prod ? "Choisissez le produit et la substance dans les listes." : o.lmr.footnote ? "L'annexe I renvoie cette épice à la LMR de la racine correspondante, corrigée du séchage (art. 20) : saisissez-la avec sa source."
        : o.lmr.group ? "Vous avez choisi un groupe : choisissez le produit précis." : "La base officielle ne donne pas de valeur pour ce couple à cette date. Vérifiez l'annexe V et la limite par défaut de 0,01 mg/kg (art. 18, § 1 b), puis saisissez la valeur avec sa source.";
      if (x === null) return o; return risk(o, c);
    }
    /* produit transformé : la limite suit le facteur de transformation */
    const transformed = c.state === "transforme" || c.state === "composite", pf = num(r.pf); let lim = L;
    if (transformed && c.audience === "general") {
      o.src.push("396-20", "dgal118-PF");
      if (pf !== null && pf > 0 && !o.manual) { lim = L * pf; o.pf = pf; o.steps.push(c.state === "composite" ? `Part ou facteur global ${fmt(pf)} : limite ${fmt(L)} × ${fmt(pf)} = ${fmt(lim)} mg/kg.` : `Facteur de transformation ${fmt(pf)} : limite ${fmt(L)} × ${fmt(pf)} = ${fmt(lim)} mg/kg.`); }
      else if (!o.manual) { o.noPf = true; o.steps.push("Aucun facteur de transformation : la comparaison à la LMR du produit brut est provisoire."); }
    }
    o.limit = lim;
    const ban = res && prod ? frBan(r.residueId, pid, c, day) : null; if (ban) { o.ban = ban; o.src.push("arr26"); }
    if (r.nd || x === null) {
      if (!r.nd) { o.why = "Saisissez le résultat, ou cochez « non quantifié »."; return o; }
      if (lq === null) { o.why = "Non quantifié, mais la limite de quantification manque : la conformité n'est pas démontrée."; return o; }
      if (lq > lim + EPS) { o.why = `La limite de quantification (${fmt(lq)}) dépasse la limite applicable (${fmt(lim)}) : ce résultat ne prouve rien.`; return o; }
      o.status = "conforme"; o.steps.push(`Non quantifié, limite de quantification ${fmt(lq)} ≤ ${fmt(lim)} mg/kg.`); return o;
    }
    const U = uncertainty(r, c); o.U = U; o.src.push(day >= "2027-01-01" ? "765-U" : "sante", day >= "2027-01-01" ? "765-C24" : "dgal780");
    const low = x * (1 - U.pct / 100); o.low = low; risk(o, c);
    o.steps.push(`Résultat ${fmt(x)} mg/kg ; incertitude élargie ${fmt(U.pct)} % ; valeur corrigée ${fmt(low)} mg/kg ; limite ${fmt(lim)} mg/kg.`);
    const over = x > lim + EPS, overLow = low > lim + EPS;
    /* DGAL 2025-118, § 7 : trois cas où l'incertitude ne se déduit pas en autocontrôle */
    const deny = [];
    if (r.cmr === "oui" || isEtO(r.residueId)) deny.push("substance sans seuil de toxicité");
    if (o.vtr.known && o.vtr.none) deny.push("aucune valeur toxicologique de référence");
    if (o.acute && o.acute.pct > 100) deny.push(`la teneur brute dépasse ${o.acute.basis === "ARfD" ? "l'ARfD" : "la DJA, prise par précaution"}`);
    o.deny = deny;
    if (over && !overLow && c.context !== "officiel" && deny.length) { o.src.push("dgal118-U"); o.steps.push("Incertitude non déductible en autocontrôle : " + deny.join(" ; ") + "."); }
    if (!over) o.status = "conforme";
    else if (overLow || (c.context !== "officiel" && deny.length)) o.status = o.noPf ? "non_satisfaisant" : "non_conforme";
    else o.status = "surveiller";
    if (ban && (lq === null ? x > 0 : x >= lq)) { if (o.status !== "non_conforme") o.byBan = true; if (!ban.indirect) o.status = "non_conforme"; o.steps.push(ban.indirect ? "Arrêté du 5 janvier 2026 : vérifiez si le résultat en dithiocarbamates provient du mancozèbe, dont tout résidu quantifiable est interdit pour ce produit importé." : "Arrêté du 5 janvier 2026 : tout résidu quantifiable suspend l'importation et la mise sur le marché de ce produit de pays tiers."); }
    if (o.status === "conforme") {
      if (c.organic) { o.status = "suivre"; o.steps.push("Produit bio : un résidu quantifié impose de vérifier si la substance est autorisée en production biologique."); o.src.push("848-28", "1165"); }
      else if (o.vtr.known && !o.vtr.approved && c.origin !== "TIERS") { o.status = "suivre"; o.steps.push("Substance non approuvée dans l'UE, retrouvée dans un produit d'origine UE."); }
    }
    if (o.status !== "conforme") o.src.push("dgal780");
    if (Math.abs(x - lim) < EPS) o.steps.push("Résultat égal à la limite : la LMR n'est pas dépassée.");
    return o;
  }

  /* ---------- Exposition (EFSA PRIMo 3.1) ---------- */
  function climb(map, p) { let q = p; while (q) { if (map[q.code]) return { rec: map[q.code], p: q }; q = P.get(q.parent); } return null; }
  function iesti(rec, x) { const [lp, , bw, portion, ue, cs, vf] = rec; return cs === "2a" ? (ue * x * (vf || 1) + Math.max(portion - ue, 0) * x) / 1000 / bw : cs === "2b" ? lp * x * (vf || 1) / 1000 : lp * x / 1000; }
  function risk(o, c) {
    const x = o.x, p = o.product, v = o.vtr; if (x === null || !p) return o;
    const arfd = num(o.r.arfdManual) || (v.arfd && v.arfd.n) || null, adi = num(o.r.adiManual) || (v.adi && v.adi.n) || null;
    o.arfd = arfd; o.adi = adi;
    const portion = num(c.risk.portion), bw = num(c.risk.bw), groups = [];
    if (portion && bw) groups.push({ who: "Portion saisie", exp: portion / 1000 * x / bw, info: `${fmt(portion)} g, ${fmt(bw)} kg` });
    else for (const [k, who] of [["children", "Enfant"], ["adults", "Adulte"]]) {
      const h = climb(db.primo[k].raw, p); if (h) groups.push({ who, exp: iesti(h.rec, x), info: `${h.rec[1]}, ${fmt(h.rec[3], 3)} g pour ${fmt(h.rec[2], 3)} kg, cas ${h.rec[5]}` + (h.p !== p ? ` (consommation de « ${clean(h.p.name)} »)` : "") });
    }
    if (groups.length) {
      const basis = arfd ? "ARfD" : adi && !v.notNeeded ? "DJA" : null, ref = basis === "ARfD" ? arfd : basis ? adi : null;
      groups.forEach(g => g.pct = ref ? g.exp / ref * 100 : null);
      o.acute = { groups, basis, ref, pct: ref ? Math.max(...groups.map(g => g.pct)) : null };
    }
    const ch = climb(db.primo.chronic, p);
    if (ch) { const e = ch.rec[0] * x / 1000; o.chronic = { exp: e, diet: ch.rec[1], pct: adi ? e / adi * 100 : null }; }
    return o;
  }

  /* ---------- Synthèse du dossier ---------- */
  const RANK = ["sans_lmr", "conforme", "suivre", "indetermine", "surveiller", "non_satisfaisant", "non_conforme"];
  const LABEL = { conforme: "Conforme", sans_lmr: "Aucune LMR requise", suivre: "À suivre", indetermine: "À compléter", surveiller: "À surveiller", non_satisfaisant: "Non satisfaisant", non_conforme: "Non conforme" };
  function evaluate(c) {
    const items = c.results.map(r => assess(r, c)), worst = items.reduce((a, i) => RANK.indexOf(i.status) > RANK.indexOf(a) ? i.status : a, "sans_lmr");
    const v = { items, status: items.length ? worst : "indetermine" };
    v.exceed = items.filter(i => i.status === "non_conforme" || i.status === "non_satisfaisant");
    v.watch = items.filter(i => i.status === "surveiller"); v.follow = items.filter(i => i.status === "suivre");
    const acute = items.filter(i => i.acute && i.acute.pct > 100 && (i.status !== "conforme" && i.status !== "suivre")), chron = items.filter(i => i.chronic && i.chronic.pct > 100);
    v.acute = acute;
    const fixed = [];
    const bad = [...v.exceed, ...v.watch.filter(i => acute.includes(i))];
    if (acute.some(i => i.acute.basis === "ARfD")) fixed.push("exposition aiguë supérieure à l'ARfD");
    if (v.exceed.some(i => i.vtr.known && i.vtr.none && !i.arfd && !i.adi)) fixed.push("aucune valeur toxicologique de référence");
    if (v.exceed.some(i => i.r.cmr === "oui" || isEtO(i.r.residueId))) fixed.push("substance sans seuil de toxicité");
    if (v.exceed.some(i => chron.includes(i))) fixed.push("exposition chronique supérieure à la DJA");
    if (v.exceed.length && c.audience !== "general") fixed.push("aliment pour nourrissons ou jeunes enfants");
    v.fixed = fixed;
    const written = c.risk.conclusion === "ecarte" && (c.risk.justification || "").trim().length >= 40 && (c.risk.author || "").trim();
    v.danger = !bad.length ? "aucun" : fixed.length ? "avere" : written ? "ecarte" : "presume";
    v.dangerous = v.danger === "avere" || v.danger === "presume";
    v.nc = v.exceed.length > 0; v.act = bad.length > 0;
    v.out = c.where.pro || c.where.conso; v.multi = items.filter(i => i.x > 0 && !i.r.nd).length;
    const hi = items.filter(i => i.acute && i.acute.pct); v.sumAcute = hi.length > 1 ? hi.reduce((s, i) => s + i.acute.pct, 0) : null;
    v.measure = !v.act ? (v.watch.length ? "precaution" : "aucune") : !v.out ? "blocage" : c.where.conso && v.dangerous ? "rappel" : "retrait";
    v.mustNotify = v.act && (v.dangerous || v.out);
    v.alert = v.dangerous && v.out;
    const know = c.dates.known || today();
    v.deadline = v.mustNotify ? addWorkingDays(know, v.dangerous ? 1 : 4) : null;
    v.mass = mass(c); return v;
  }

  /* ---------- Bilan matière ---------- */
  const MASS = [["stock", "Bloqué en stock"], ["shipped", "Expédié, non récupéré"], ["recovered", "Récupéré chez les clients"], ["used", "Incorporé dans d'autres lots"], ["destroyed", "Détruit"], ["returned", "Rendu au fournisseur ou réexporté"], ["sample", "Échantillons et pertes justifiées"]];
  function mass(c) {
    const m = c.mass, inn = num(m.in), parts = MASS.map(([k]) => num(m[k])), sum = parts.reduce((a, b) => a + (b || 0), 0);
    if (inn === null) return { ok: false, empty: true, sum };
    const gap = inn - sum, pct = inn ? gap / inn * 100 : 0; return { ok: Math.abs(pct) <= .5, gap, pct, sum, in: inn };
  }

  /* ---------- Jours ouvrés (France) ---------- */
  function holidays(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
    const E = Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1), off = x => new Date(E + x * 864e5).toISOString().slice(0, 10);
    return new Set([off(1), off(39), off(50), ...["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"].map(x => y + "-" + x)]);
  }
  function addWorkingDays(day, n) {
    let t = Date.parse(day + "T00:00:00Z"); if (Number.isNaN(t)) return null;
    while (n > 0) { t += 864e5; const d = new Date(t), s = d.toISOString().slice(0, 10); if (d.getUTCDay() % 6 && !holidays(d.getUTCFullYear()).has(s)) n--; }
    return new Date(t).toISOString().slice(0, 10);
  }

  /* ---------- Recherche ---------- */
  /* produits transformés courants et leur produit brut de l'annexe I ; aucun facteur n'est présumé */
  const PROCESSED = [["Huile d'olive", "0402010"], ["Huile de colza", "0401060"], ["Huile de tournesol", "0401050"], ["Huile de soja", "0401070"], ["Huile d'arachide", "0401020"], ["Huile de sésame", "0401040"], ["Huile de maïs", "0500030"], ["Huile de lin", "0401010"], ["Huile de palme", "0402030"], ["Huile de coco", "0120050"], ["Vin", "0151020"], ["Jus de raisin", "0151020"], ["Raisins secs", "0151010"], ["Jus de pomme", "0130010"], ["Jus d'orange", "0110020"], ["Farine de blé", "0500090"], ["Concentré ou purée de tomate", "0231010"]];
  function search(kind, q, limit = 40) {
    const t = norm(q).split(" ").filter(Boolean), out = [];
    if (!t.length) return out;
    const rank = (label, extra) => { const a = norm(label), all = a + " " + norm(extra); if (!t.every(w => all.includes(w))) return -1; return a.startsWith(t[0]) ? 0 : new RegExp("(^|[^a-z])" + t[0].replace(/[^a-z0-9]/g, ".")).test(a) ? 1 : 2; };
    if (kind === "product") for (const p of P.values()) { const label = clean(p.name), s = rank(label, [p.en, p.sci, p.syn, p.code].join(" ")); if (s >= 0) out.push([s + (p.group ? .5 : 0), label.length, p.id, label, p.code + (p.group ? " · groupe" : "")]); }
    else for (const [id, r] of Object.entries(R)) { const label = clean(r.n), s = rank(label, (r.e || "") + " " + (db.byRes[id] || []).map(x => x.n).join(" ")); const last = r.v[r.v.length - 1]; if (s >= 0) out.push([s, label.length, id, label, last && String(last[5]) !== id && R[last[5]] ? "ancienne définition" : (vtr(id).status[0] ? { Approved: "approuvée UE", "Not approved": "non approuvée UE", Pending: "en évaluation" }[vtr(id).status[0]] : "")]); }
    if (kind === "product") for (const [label, code] of PROCESSED) { const s = rank(label, ""), p = s >= 0 && [...P.values()].find(z => z.code === code); if (p) out.push([s + .25, label.length, p.id, label, "transformé · " + clean(p.name), true]); }
    return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, limit).map(x => ({ id: x[2], label: x[3], hint: x[4], processed: !!x[5] }));
  }
  const blank = () => ({ schema: 1, ref: "", company: "", siret: "", role: "transformateur", context: "autocontrole", sector: "vegetal", state: "brut", audience: "general", organic: false, origin: "FR", country: "", productId: null, productName: "", lot: "", ddm: "", unit: "kg",
    dates: { sampling: "", known: "", marketed: "", blocked: "", notified: "", recalled: "" }, lab: { name: "", iso: "", report: "", scope: "", sampling: "" },
    results: [{ residueId: null, name: "", value: "", lq: "", nd: false, u: "", uType: "default", uReason: "", pf: "", pfSource: "", lmrManual: "", lmrSource: "", cmr: "", arfdManual: "", adiManual: "", vtrSource: "" }],
    where: { stock: true, pro: false, conso: false, eu: false, third: false }, mass: { in: "", stock: "", shipped: "", recovered: "", used: "", destroyed: "", returned: "", sample: "" },
    risk: { conclusion: "", justification: "", author: "", portion: "", bw: "" }, siblings: { checked: "", detail: "" }, supplier: "", clients: "", counter: { asked: "", result: "" },
    fate: { choice: "", detail: "", agreed: "" }, cause: { family: "", why: ["", "", "", "", ""], corrective: "", preventive: "", check: "", due: "" }, actions: {}, waivers: {}, history: [], stamp: {}, author: "" });
  return { init, product, residue, clean, lmr, versions, excepted, vtr, assess, evaluate, mass, MASS, LABEL, RANK, addWorkingDays, holidays, search, blank, num, fmt, frDate, today, refDay, isCopper, isEtO, infantLimit, frBan, norm, iesti, setToday: d => { fixed = d; } };
});
