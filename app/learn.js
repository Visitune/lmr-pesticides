/* Espace « comprendre et s'entraîner » : accueil, parcours, simulateur 3D, quiz.
   Aucune règle propre : les verdicts et obligations viennent du moteur et de rules.js, les textes cités de sources.json. */
(function (root, make) { const m = make(); if (typeof module === "object" && module.exports) module.exports = m; else root.Learn = m; })(this, function () {
  const LEVELS = {
    loi: ["Exigé par un texte", "Règlement européen, loi ou arrêté français."],
    admin: ["Attendu par l'administration", "Instruction de la DGAL : ce que l'inspecteur regarde."],
    pratique: ["Bonne pratique ou référentiel", "Conseillé, ou exigé par IFS et BRCGS si vous êtes certifié."],
  };

  /* Le parcours d'un dépassement */
  const STEPS = [
    { t: "Le résultat tombe", time: "Heure 0", icon: "flask", lead: "Le laboratoire annonce une teneur au-dessus de la limite. Le compte à rebours des délais commence.",
      do: ["Noter la date et l'heure de la connaissance du résultat.", "Relire le rapport : substance, définition du résidu, matrice, incertitude, accréditation."], trap: "Attendre une confirmation avant de bouger. La contre-analyse ne suspend rien.", src: ["765-U", "dgal14"] },
    { t: "Bloquer", time: "Sous 4 h", icon: "lock", lead: "Le lot, et les lots qui partagent son histoire, ne bougent plus.",
      do: ["Bloquer physiquement et dans l'informatique.", "Chercher les lots frères : même parcelle, fournisseur, silo, journée.", "Garder un échantillon représentatif."], trap: "Bloquer le seul lot analysé. La non-conformité d'une partie fait présumer celle du tout.", src: ["178-14", "178-14-6", "D201-10"] },
    { t: "Vérifier la limite", time: "Sous 24 h", icon: "ruler", lead: "La bonne LMR est celle du produit, à la date du lot. Elle a pu changer depuis.",
      do: ["Retrouver la valeur, le règlement et sa date d'application.", "Vérifier une éventuelle clause transitoire.", "Pour un produit transformé, justifier le facteur de transformation."], trap: "Comparer à la LMR d'aujourd'hui un lot mis sur le marché sous l'ancienne.", src: ["396-18", "396-20"] },
    { t: "Comparer avec l'incertitude", time: "Sous 24 h", icon: "scale", lead: "On retire l'incertitude élargie (50 %, 20 % pour le cuivre en 2027) avant de dire « non conforme ».",
      do: ["Résultat moins incertitude au-dessus de la limite : non conforme.", "Résultat seul au-dessus : « à surveiller », risque à évaluer.", "En autocontrôle, certains cas interdisent de déduire l'incertitude."], trap: "Déduire l'incertitude alors que le résultat brut dépasse l'ARfD.", src: ["765-U", "dgal118-U", "dgal780"] },
    { t: "Évaluer le risque", time: "Sous 24 h", icon: "heart", lead: "Dépasser la LMR et être dangereux sont deux questions différentes. Il faut répondre aux deux.",
      do: ["Calculer l'exposition sur le résultat brut, enfant et adulte.", "La comparer à l'ARfD (un repas) et à la DJA (toute la vie).", "Écrire et signer la conclusion."], trap: "Croire qu'un petit dépassement est forcément sans risque.", src: ["178-14-4", "dgal118-R", "primo"] },
    { t: "Informer", time: "1 à 4 jours ouvrés", icon: "send", lead: "Si le risque est retenu ou si le lot est sorti de chez vous, l'autorité doit savoir.",
      do: ["Alerte : au plus tard le jour ouvré suivant.", "Hors alerte : quatre jours ouvrés au plus.", "Prévenir les clients, et les consommateurs en cas de rappel."], trap: "Attendre d'avoir le dossier complet pour informer.", src: ["L201-7", "178-19", "dgal14"] },
    { t: "Retirer ou rappeler", time: "Immédiat", icon: "truck", lead: "Retrait chez les professionnels ; rappel quand des consommateurs peuvent détenir le produit.",
      do: ["Tenir un état chiffré : livré, bloqué, récupéré.", "Déclarer le rappel sur RappelConso.", "Boucler le bilan matière."], trap: "Croire qu'un retrait se déclare sur RappelConso. Seul le rappel s'y déclare.", src: ["178-19", "L423-3", "L205-7-1"] },
    { t: "Solder et corriger", time: "Semaines", icon: "check", lead: "Décider du sort du lot, trouver la cause, prouver que cela ne recommencera pas.",
      do: ["Détruire, renvoyer, réexporter sous conditions ou valoriser hors alimentation.", "Chercher la cause racine.", "Fixer un critère d'efficacité et une date."], trap: "Diluer avec un lot conforme : c'est expressément interdit.", src: ["396-19", "178-12", "ifs-510"] },
  ];

  /* Cas à tester : produit et substance réels, résultat exprimé en multiple de la limite */
  const CASES = [
    { id: "tomate", t: "Tomates vendues en magasin", sub: "Insecticide approuvé, fort dépassement", product: "tomates", residue: "acetamipride", k: 3, where: "conso" },
    { id: "riz", t: "Riz en stock, léger dépassement", sub: "Le cas « à surveiller »", product: "riz", residue: "carbendazim", k: 1.5, where: "stock" },
    { id: "orange", t: "Oranges importées chez des grossistes", sub: "Substance non approuvée", product: "oranges", residue: "chlorpyriphos", k: 5, where: "pro", origin: "TIERS" },
    { id: "sesame", t: "Sésame et oxyde d'éthylène", sub: "Substance sans seuil de toxicité", product: "graines de sesame", residue: "oxyde d'ethylene", k: 10, where: "pro", origin: "TIERS" },
    { id: "bebe", t: "Purée de pommes pour bébé", sub: "Alimentation infantile", product: "pommes", residue: "glyphosate", k: 2.5, where: "conso", audience: "bebe" },
    { id: "pomme", t: "Pommes, dépassement au glyphosate", sub: "Danger écartable par écrit", product: "pommes", residue: "glyphosate", k: 3, where: "pro" },
    { id: "laitue", t: "Laitues encore à la ferme", sub: "Au-dessus de l'ARfD : l'incertitude ne se déduit plus", product: "laitues", residue: "deltamethrine", k: 1.5, where: "stock", role: "producteur" },
    { id: "haricot", t: "Haricots et chlorate", sub: "L'eau de lavage en cause ?", product: "haricots", residue: "chlorate", k: 3, where: "pro", state: "brut" },
  ];

  const QUIZ = [
    { q: "Un dépassement de LMR signifie que le produit est toxique.", a: ["Vrai", "Faux"], ok: 1, why: "La LMR est une limite légale. Le lot reste invendable, mais le danger s'évalue à part, avec l'ARfD et la DJA.", src: ["396-18", "178-14-4"] },
    { q: "LMR 0,01 mg/kg, résultat 0,015 mg/kg, incertitude 50 %. Le lot est-il « non conforme » ?", a: ["Oui, directement", "Non : « à surveiller », risque à évaluer"], ok: 1, why: "0,015 moins 50 % donne 0,0075, sous la limite. Le résultat reste à surveiller ; en autocontrôle, certains cas interdisent cette déduction.", src: ["765-U", "dgal780", "dgal118-U"] },
    { q: "Peut-on mélanger le lot avec un lot conforme pour repasser sous la limite ?", a: ["Oui, si le mélange est analysé", "Non, jamais"], ok: 1, why: "La dilution d'un produit non conforme est interdite.", src: ["396-19"] },
    { q: "Le dépassement est traité comme dangereux. Quand informer l'autorité ?", a: ["Le jour ouvré suivant au plus tard", "Sous un mois, avec le dossier complet"], ok: 0, why: "En alerte, la transmission se fait dans le jour ouvré suivant la connaissance.", src: ["dgal14", "L201-7"] },
    { q: "Un simple retrait chez des professionnels se déclare-t-il sur RappelConso ?", a: ["Oui", "Non, seulement les rappels"], ok: 1, why: "L'obligation de déclaration porte sur les rappels de produits.", src: ["L423-3"] },
    { q: "En autocontrôle, sans analyse de risque écrite, le dépassement est considéré comme…", a: ["Sans danger", "Dangereux par défaut"], ok: 1, why: "Seule une analyse de risque écrite peut le requalifier en simple non-conformité.", src: ["dgal118-R"] },
    { q: "Quelle limite pour une préparation pour nourrissons, en règle générale ?", a: ["La LMR du fruit d'origine", "0,01 mg/kg par substance"], ok: 1, why: "La limite générale est de 0,01 mg/kg par substance active, avec des limites plus basses pour quelques-unes.", src: ["127-4", "127-4-4"] },
    { q: "Informer l'autorité permet-il d'attendre sa réponse avant d'agir ?", a: ["Oui", "Non, les mesures continuent"], ok: 1, why: "L'information ne suspend pas les mesures : blocage, retrait ou rappel n'attendent pas.", src: ["dgal14", "178-19"] },
    { q: "Pour le cuivre, à partir de 2027, l'incertitude élargie harmonisée est de…", a: ["50 %", "20 %"], ok: 1, why: "50 % pour les pesticides en général, 20 % pour le cuivre.", src: ["765-U"] },
    { q: "Donner le lot à une association est-il une solution ?", a: ["Oui, ce n'est pas une vente", "Non, un don est une mise sur le marché"], ok: 1, why: "Le don met la denrée sur le marché : le lot reste interdit.", src: ["396-18", "178-14"] },
  ];

  function make(x) {
    const { E, Rules, esc, srcs, I } = x;
    const MEASURE = x.MEASURE, TONE = x.TONE;
    let step = 0, sim = null, quiz = { n: 0, score: 0, pick: null };

    /* ---------- Jauge 3D ---------- */
    const box = (cls, label) => `<div class="col ${cls}" data-col="${cls}"><div class="cub"><i class="f ft"></i><i class="f bk"></i><i class="f lf"></i><i class="f rt"></i><i class="f tp"></i></div><span class="cl">${label}</span></div>`;
    const gauge = (id, caption) => `<figure class="g3d" id="${id}"><div class="scene" data-3d tabindex="0" role="img" aria-label="${caption}. Flèches du clavier pour tourner."><div class="world"><div class="floor"></div>${box("g-res", "Résultat")}${box("g-low", "Moins l'incertitude")}${box("g-lim", "Limite")}<div class="plane"><span>Limite</span></div></div></div><figcaption class="small muted">Faites glisser pour tourner.</figcaption></figure>`;
    function setGauge(node, i) {
      if (!node || !i) return;
      const L = i.limit || 0, r = i.x || 0, low = i.low ?? r, max = Math.max(r, L, 1e-9) * 1.12, w = node.querySelector(".world");
      w.style.setProperty("--res", (r / max).toFixed(4)); w.style.setProperty("--low", (low / max).toFixed(4)); w.style.setProperty("--lim", (L / max).toFixed(4));
      node.classList.toggle("over", low > L); node.classList.toggle("near", r > L && low <= L);
    }

    /* ---------- Simulateur ---------- */
    const find = (kind, q) => E.search(kind, q)[0];
    function preset(id) {
      const s = CASES.find(k => k.id === id) || CASES[0], p = find("product", s.product), r = find("residue", s.residue);
      return { id: s.id, p, r, k: s.k, where: s.where, audience: s.audience || "general", origin: s.origin || "FR", role: s.role || (s.origin === "TIERS" ? "importateur" : "transformateur"), context: "autocontrole", risk: "" };
    }
    function simCase(s) {
      const c = E.blank(), d = E.today();
      Object.assign(c, { productId: s.p.id, productName: s.p.label, audience: s.audience, origin: s.origin, role: s.role, context: s.context });
      Object.assign(c.dates, { sampling: d, known: d, marketed: d });
      Object.assign(c.where, { stock: true, pro: s.where !== "stock", conso: s.where === "conso" });
      Object.assign(c.results[0], { residueId: s.r.id, name: s.r.label, value: "1", lq: "0.001" });
      const L = E.evaluate(c).items[0].limit || .01;
      c.results[0].value = String(Number((L * s.k).toPrecision(3))); c.results[0].lq = String(Number((L / 10).toPrecision(2)));
      if (s.risk === "ecarte") Object.assign(c.risk, { conclusion: "ecarte", author: "Évaluateur (simulation)", justification: "Simulation : exposition calculée inférieure aux valeurs de référence, hypothèses documentées." });
      return c;
    }
    const why = v => {
      const i = v.items[0];
      if (v.fixed.length) return "Le risque ne peut pas être écarté : " + v.fixed.join(" ; ") + ".";
      if (v.danger === "presume") return "En autocontrôle, le dépassement est dangereux par défaut tant qu'aucune analyse de risque écrite ne l'écarte.";
      if (v.danger === "ecarte") return "Le danger est écarté par écrit, mais le lot reste invendable.";
      if (i.status === "surveiller") return "La limite n'est dépassée qu'avant déduction de l'incertitude.";
      return i.status === "conforme" ? "La limite est respectée." : "";
    };
    function simOut() {
      const c = simCase(sim), v = E.evaluate(c), i = v.items[0], D = Rules.list(c, v, E);
      const pct = i.acute && i.acute.pct !== null ? i.acute.pct : null;
      const groups = Object.entries(LEVELS).map(([k, [t, d]]) => { const L = D.filter(a => a.lvl === k); return L.length ? `<div class="lvl ${k}"><h4>${t} <span class="count">${L.length}</span></h4><p class="small muted">${d}</p>${L.map(a => `<details><summary><span class="grow">${esc(a.t)}</span><span class="when">${a.delay}</span></summary><p>${esc(a.d)}</p><p class="small muted">Qui : ${esc(a.who)}. Preuve : ${esc(a.proof)}.</p>${srcs(a.src)}</details>`).join("")}</div>` : ""; }).join("");
      return { c, v, i, html: `<div class="verdict ${TONE[v.status]}"><div class="big">${E.LABEL[v.status]} · ${MEASURE[v.measure]}</div><p>${esc(why(v))}</p>${v.deadline ? `<strong>Autorité à informer au plus tard le ${E.frDate(v.deadline)}.</strong>` : "<strong>Pas d'information obligatoire de l'autorité dans cette situation.</strong>"}</div>
        <div class="stats"><div><span>Limite applicable</span><b>${E.fmt(i.limit)}</b><small>mg/kg</small></div><div><span>Résultat</span><b>${E.fmt(i.x)}</b><small>mg/kg</small></div><div><span>Après incertitude</span><b>${E.fmt(i.low)}</b><small>mg/kg</small></div><div class="${pct > 100 ? "bad" : ""}"><span>Exposition aiguë</span><b>${pct === null ? "–" : E.fmt(pct, 3) + " %"}</b><small>${pct === null ? "pas de valeur de référence" : "de " + (i.acute.basis === "ARfD" ? "l'ARfD" : "la DJA")}</small></div></div>
        ${i.origin ? `<p class="small muted">Limite : ${esc(i.origin)}.</p>` : ""}
        <h3>Ce que vous devez faire</h3>${D.length ? groups : "<p>Aucune action particulière : conservez le résultat et la LMR utilisée.</p>"}
        <h3>Le raisonnement</h3><ol class="steps">${i.steps.map(s => `<li>${esc(s)}</li>`).join("")}</ol>${srcs(i.src)}` };
    }
    const seg = (name, label, opts) => `<fieldset class="seg"><legend>${label}</legend><div>${opts.map(([k, t]) => `<label><input type="radio" name="sim-${name}" data-sim="${name}" value="${k}"${String(sim[name]) === k ? " checked" : ""}><span>${t}</span></label>`).join("")}</div></fieldset>`;
    const slider = () => Math.round(Math.log(sim.k / .3) / Math.log(10 / .3) * 100);
    function refresh() {
      const o = simOut(), z = document.getElementById("sim-out"); if (!z) return;
      const open = [...z.querySelectorAll("details[open] summary .grow")].map(e => e.textContent);
      z.innerHTML = o.html; z.querySelectorAll("details summary .grow").forEach(e => { if (open.includes(e.textContent)) e.closest("details").open = true; });
      setGauge(document.getElementById("sim-g"), o.i);
      document.getElementById("sim-k").textContent = `${E.fmt(o.i.x)} mg/kg, soit ${E.fmt(sim.k, 2)} fois la limite`;
    }

    const views = {
      accueil(c) {
        const busy = c.productId || c.lot;
        return `<section class="hero3d"><div class="hero-txt"><p class="eyebrow">Résidus de pesticides · Union européenne et France</p><h2 class="display">Un résultat dépasse la limite.<br>Que devez-vous faire ?</h2><p class="lead">Apprenez sur des cas réels, puis traitez le vôtre. Chaque réponse renvoie au texte officiel.</p></div>${gauge("hero-g", "Comparaison d'un résultat, de sa valeur corrigée et de la limite")}</section>
        <div class="paths">
          <article class="path learn"><span class="path-ic">${I("book")}</span><h3>Comprendre et s'entraîner</h3><p>Le parcours d'un dépassement, un simulateur, des cas à tester et un quiz.</p><div class="row"><button class="btn main" data-tab="simulateur">Tester un cas</button><button class="btn" data-tab="comprendre">Voir le parcours</button></div></article>
          <article class="path work"><span class="path-ic">${I("folder")}</span><h3>Traiter un dépassement</h3><p>Verdict, risque, dispositions datées, revue critique et dossier à imprimer.</p><div class="row"><button class="btn main" data-tab="cas">${busy ? "Reprendre mon dossier" : "Commencer mon dossier"}</button><button class="btn" data-do="example">Voir un exemple rempli</button></div></article>
        </div>
        <section class="sec urgent"><h3>Un résultat vient de tomber ? Les quatre premiers gestes</h3><ol class="quick"><li><b>Bloquer</b> le lot et ses lots frères.</li><li><b>Vérifier</b> la LMR à la date du lot.</li><li><b>Évaluer</b> le risque, par écrit.</li><li><b>Informer</b> : 1 jour ouvré en alerte, 4 au plus sinon.</li></ol>${srcs(["178-19", "dgal14", "dgal118-R"])}</section>`;
      },
      comprendre() {
        const s = STEPS[step];
        return `<header class="ph"><h2>Le parcours d'un dépassement</h2><p class="muted">Huit étapes. Choisissez-en une.</p></header>
        <div class="track" role="tablist" aria-label="Étapes du parcours">${STEPS.map((k, n) => `<button role="tab" aria-selected="${n === step}" data-learn="step" data-n="${n}" class="${n < step ? "past" : ""}"><span class="dot">${I(k.icon)}</span><span class="tn">${n + 1}. ${k.t}</span></button>`).join("")}</div>
        <div class="stage"><article class="card3d"><div class="card-top"><span class="dot big">${I(s.icon)}</span><div><h3>${step + 1}. ${s.t}</h3><span class="pill">${s.time}</span></div></div><p class="lead">${s.lead}</p><h4>À faire</h4><ul class="ticks">${s.do.map(d => `<li>${d}</li>`).join("")}</ul><div class="trap">${I("warn")}<p><strong>Le piège.</strong> ${s.trap}</p></div>${srcs(s.src)}
        <div class="row">${step ? `<button class="btn" data-learn="step" data-n="${step - 1}">Étape précédente</button>` : ""}${step < STEPS.length - 1 ? `<button class="btn main" data-learn="step" data-n="${step + 1}">Étape suivante</button>` : `<button class="btn main" data-tab="simulateur">Tester sur un cas</button>`}</div></article></div>`;
      },
      simulateur() {
        if (!sim) sim = preset("tomate");
        return `<header class="ph"><h2>Simulateur</h2><p class="muted">Choisissez un cas, changez les conditions, et voyez ce que la réglementation impose. Les limites sont celles d'aujourd'hui.</p></header>
        <div class="cases" role="group" aria-label="Cas types">${CASES.map(k => `<button class="case" data-learn="case" data-id="${k.id}" aria-pressed="${sim.id === k.id}"><b>${k.t}</b><span>${k.sub}</span></button>`).join("")}</div>
        <div class="lab"><div class="lab-ctl sec"><p class="what"><b>${esc(sim.p.label)}</b><br>${esc(sim.r.label)}</p>${gauge("sim-g", "Résultat simulé comparé à la limite")}
          <label for="sim-slide">Résultat du laboratoire : <output id="sim-k"></output></label><input id="sim-slide" type="range" min="0" max="100" value="${slider()}" data-sim="k">
          ${seg("where", "Où est le lot ?", [["stock", "Chez moi"], ["pro", "Chez des pros"], ["conso", "Chez des consommateurs"]])}
          ${seg("audience", "Pour qui ?", [["general", "Tout public"], ["bebe", "Bébés"]])}
          ${seg("context", "Qui a fait l'analyse ?", [["autocontrole", "Moi ou mon client"], ["officiel", "L'État"]])}
          ${seg("origin", "Origine", [["FR", "France"], ["TIERS", "Pays tiers"]])}
          ${seg("risk", "Analyse de risque écrite", [["", "Aucune"], ["ecarte", "Conclut : pas de danger"]])}
          <div class="row"><button class="btn" data-learn="adopt">Ouvrir ce cas comme dossier</button></div></div>
        <div id="sim-out" class="lab-out" aria-live="polite"></div></div>`;
      },
      quiz() {
        if (quiz.n >= QUIZ.length) return `<header class="ph"><h2>Votre résultat</h2></header><section class="sec score"><div class="big-score">${quiz.score}<small>/${QUIZ.length}</small></div><p>${quiz.score >= 8 ? "Solide. Passez au simulateur pour les cas limites." : "Reprenez le parcours, puis recommencez."}</p><div class="row"><button class="btn main" data-learn="again">Recommencer</button><button class="btn" data-tab="comprendre">Revoir le parcours</button></div></section>`;
        const q = QUIZ[quiz.n], done = quiz.pick !== null;
        return `<header class="ph"><h2>Quiz</h2><p class="muted">Question ${quiz.n + 1} sur ${QUIZ.length} · score ${quiz.score}</p><div class="bar"><i style="transform:scaleX(${(quiz.n + (done ? 1 : 0)) / QUIZ.length})"></i></div></header>
        <section class="sec qz"><h3>${q.q}</h3><div class="answers">${q.a.map((a, k) => `<button class="ans ${done ? (k === q.ok ? "good" : k === quiz.pick ? "wrong" : "") : ""}" data-learn="answer" data-n="${k}"${done ? " disabled" : ""}>${done && k === q.ok ? I("check") : done && k === quiz.pick ? I("x") : ""}${a}</button>`).join("")}</div>
        ${done ? `<div class="info ${quiz.pick === q.ok ? "ok" : "warn"}" role="status"><strong>${quiz.pick === q.ok ? "Bonne réponse." : "Pas tout à fait."}</strong> ${q.why}${srcs(q.src)}</div><div class="row"><button class="btn main" data-learn="next">${quiz.n + 1 < QUIZ.length ? "Question suivante" : "Voir mon score"}</button></div>` : ""}</section>`;
      },
    };

    function after(tab) {
      if (tab === "simulateur") refresh();
      if (tab === "accueil") { const n = document.getElementById("hero-g"); setTimeout(() => setGauge(n, { x: .018, low: .009, limit: .01 }), 60); }
    }
    function act(b, redraw) {
      const k = b.dataset.learn;
      if (k === "step") { step = +b.dataset.n; redraw(); const t = document.querySelector('.track [aria-selected="true"]'); if (t) { t.focus({ preventScroll: true }); t.scrollIntoView({ block: "nearest", inline: "center" }); } }
      else if (k === "case") { sim = preset(b.dataset.id); redraw(); }
      else if (k === "answer") { quiz.pick = +b.dataset.n; if (quiz.pick === QUIZ[quiz.n].ok) quiz.score++; redraw(); }
      else if (k === "next") { quiz.n++; quiz.pick = null; redraw(); }
      else if (k === "again") { quiz = { n: 0, score: 0, pick: null }; redraw(); }
      else if (k === "adopt") { const c = simCase(sim); c.ref = "SIMULATION"; x.adoptCase(c); }
    }
    function input(t) {
      if (!t.dataset.sim) return false;
      sim[t.dataset.sim] = t.dataset.sim === "k" ? .3 * Math.pow(10 / .3, t.value / 100) : t.value; refresh(); return true;
    }

    /* rotation des scènes : souris, doigt, clavier */
    let drag = null;
    const turn = (s, dx, dy) => { const w = s.querySelector(".world"), ry = Math.max(-70, Math.min(70, +(w.dataset.ry ?? -28) + dx)), rx = Math.max(-40, Math.min(2, +(w.dataset.rx ?? -16) + dy)); w.dataset.ry = ry; w.dataset.rx = rx; w.style.setProperty("--ry", ry + "deg"); w.style.setProperty("--rx", rx + "deg"); w.classList.add("held"); };
    function bind(doc) {
      doc.addEventListener("pointerdown", e => { const s = e.target.closest("[data-3d]"); if (s) drag = { s, x: e.clientX, y: e.clientY }; });
      doc.addEventListener("pointermove", e => { if (!drag) return; turn(drag.s, (e.clientX - drag.x) * .5, -(e.clientY - drag.y) * .3); drag.x = e.clientX; drag.y = e.clientY; });
      doc.addEventListener("pointerup", () => drag = null); doc.addEventListener("pointercancel", () => drag = null);
      doc.addEventListener("keydown", e => { const s = e.target.closest && e.target.closest("[data-3d]"); if (!s || !/^Arrow/.test(e.key)) return; e.preventDefault(); turn(s, e.key === "ArrowLeft" ? -10 : e.key === "ArrowRight" ? 10 : 0, e.key === "ArrowUp" ? -5 : e.key === "ArrowDown" ? 5 : 0); });
    }
    return { views, after, act, input, bind, preset, simCase, get sim() { return sim; } };
  }
  return { LEVELS, STEPS, CASES, QUIZ, make };
});
