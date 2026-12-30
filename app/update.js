/* Vérification au lancement. Aucune donnée du dossier n'est envoyée : seules des données publiques sont téléchargées. */
(function (root, make) { const m = make(); if (typeof module === "object" && module.exports) module.exports = m; else root.Updater = m; })(this, function () {
  const REPO = "Visitune/lmr-pesticides", BASE = `https://raw.githubusercontent.com/${REPO}/main/data/`, FILES = ["lmr.json", "substances.json", "agrinfo.json", "textes.json", "reviewed.json", "primo.json"];
  const ACTS = ["32005R0396", "32002R0178", "32017R0625", "32019R1793", "32019R1715", "32026R0765", "32018R0848", "32016R0127"];
  /* SHA-256 en JavaScript : crypto.subtle manque dans certains contextes locaux. */
  const K = (() => { const k = []; for (let n = 2; k.length < 64; n++) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { const r = Math.cbrt(n); k.push(((r - Math.floor(r)) * 4294967296) | 0); } } return k; })();
  function sha256(b) {
    const n = b.length, len = ((n + 8 >> 6) + 1) * 64, m = new Uint8Array(len); m.set(b); m[n] = 128;
    const dv = new DataView(m.buffer); dv.setUint32(len - 8, Math.floor(n / 536870912)); dv.setUint32(len - 4, (n << 3) >>> 0);
    const h = new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), w = new Int32Array(64);
    for (let o = 0; o < len; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getInt32(o + i * 4);
      for (let i = 16; i < 64; i++) { const x = w[i - 15], y = w[i - 2]; w[i] = (w[i - 16] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + w[i - 7] + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10)) | 0; }
      let [a, c, d, e, f, g, i2, j] = h;
      for (let i = 0; i < 64; i++) {
        const t1 = (j + ((f >>> 6 | f << 26) ^ (f >>> 11 | f << 21) ^ (f >>> 25 | f << 7)) + ((f & g) ^ (~f & i2)) + K[i] + w[i]) | 0, t2 = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + ((a & c) ^ (a & d) ^ (c & d))) | 0;
        j = i2; i2 = g; g = f; f = (e + t1) | 0; e = d; d = c; c = a; a = (t1 + t2) | 0;
      }
      [a, c, d, e, f, g, i2, j].forEach((v, i) => h[i] = (h[i] + v) | 0);
    }
    return [...h].map(v => (v >>> 0).toString(16).padStart(8, "0")).join("");
  }
  const days = (iso, now = Date.now()) => iso ? Math.max(0, Math.floor((now - Date.parse(iso)) / 864e5)) : 999;
  async function grab(f, url, ms = 20000, opt = {}) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try { const r = await f(url, { cache: "no-store", signal: ac.signal, credentials: "omit", referrerPolicy: "no-referrer", ...opt }); if (!r.ok) throw new Error("HTTP " + r.status); return new Uint8Array(await r.arrayBuffer()); } finally { clearTimeout(t); }
  }
  const json = b => JSON.parse(new TextDecoder().decode(b));
  const store = {
    open: () => new Promise((ok, ko) => { const r = indexedDB.open("lmr-pesticides", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }),
    async get(k) { try { const d = await this.open(); return await new Promise(ok => { const q = d.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); }); } catch { return null; } },
    async set(k, v) { try { const d = await this.open(); await new Promise(ok => { const t = d.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = t.onerror = t.onabort = ok; }); } catch { /* mémoire du navigateur indisponible : les données embarquées servent */ } },
  };
  const VALID = { "lmr.json": d => d.products.length > 300 && Object.keys(d.residues).length > 500, "substances.json": d => Object.keys(d).length > 1000, "agrinfo.json": d => !!d.changes, "textes.json": d => Array.isArray(d.eu), "reviewed.json": d => !!d.acts, "primo.json": d => !!d.children };
  /* cur = {manifest, files}. Renvoie l'état et les données à utiliser. */
  async function check(cur, f, now = Date.now()) {
    const out = { data: { ...cur.files }, manifest: cur.manifest, changed: [], errors: [], online: false, newActs: [], direct: false };
    let man;
    try { man = json(await grab(f, BASE + "manifest.json")); if (!man.files || man.schema !== 1) throw new Error("manifeste illisible"); out.online = true; }
    catch (e) { out.errors.push("GitHub injoignable (" + (e.name === "AbortError" ? "délai dépassé" : e.message) + ")"); }
    if (man && Date.parse(man.run) >= Date.parse(cur.manifest.run)) {
      const use = JSON.parse(JSON.stringify(man));
      await Promise.all(FILES.map(async n => {
        const a = man.files[n], b = cur.manifest.files[n]; if (!a || (b && a.sha256 === b.sha256)) return;
        try { const buf = await grab(f, BASE + n, 60000); if (sha256(buf) !== a.sha256) throw new Error("empreinte incorrecte"); const d = json(buf); if (!VALID[n](d)) throw new Error("contenu incomplet"); out.data[n] = d; out.changed.push(n); }
        catch (e) { out.errors.push(`${n} : ${e.message}, copie précédente conservée`); use.files[n] = { ...b, error: e.message }; }
      }));
      out.manifest = use;
    }
    /* Le serveur de l'UE n'accepte cette requête que depuis le fichier local ; en ligne, le relevé quotidien fait foi. */
    if (cur.direct === false) out.skipped = true;
    else try {
      const known = new Set((out.data["textes.json"].eu || []).map(x => x.celex)), since = (cur.since || out.manifest.run || "").slice(0, 4) + "-01-01";
      const q = `PREFIX cdm: <http://publications.europa.eu/ontology/cdm#> PREFIX xsd: <http://www.w3.org/2001/XMLSchema#> SELECT DISTINCT ?a ?c ?d WHERE { VALUES ?a { ${ACTS.map(a => `"${a}"^^xsd:string`).join(" ")} } ?b cdm:resource_legal_id_celex ?a . ?w cdm:resource_legal_amends_resource_legal ?b ; cdm:resource_legal_id_celex ?c ; cdm:work_date_document ?d . FILTER(?d >= "${since}"^^xsd:date) }`;
      const r = json(await grab(f, "https://publications.europa.eu/webapi/rdf/sparql?format=application%2Fsparql-results%2Bjson&query=" + encodeURIComponent(q), 25000));
      out.direct = true;
      for (const b of r.results.bindings) if (/^3\d{4}[A-Z]\d{4}$/.test(b.c.value) && !known.has(b.c.value)) out.newActs.push({ celex: b.c.value, act: b.a.value, date: b.d.value });
    } catch (e) { out.errors.push("Office des publications de l'UE injoignable"); }
    const m = out.manifest.files, c = n => m[n] && m[n].checked;
    out.lmrDate = c("lmr.json"); out.txtDate = c("textes.json"); out.age = Math.max(days(c("lmr.json"), now), days(c("textes.json"), now));
    out.feedErrors = Object.entries(m).filter(([, x]) => x.error).map(([n, x]) => `${n} : ${x.error}`);
    out.level = out.age > 7 ? "bad" : !out.online || out.feedErrors.length || out.errors.some(e => /copie/.test(e)) ? "warn" : out.newActs.length ? "warn" : "ok";
    return out;
  }
  /* Textes nouveaux non relus par une personne */
  function pending(data, newActs) {
    const ok = data["reviewed.json"].acts || {}, out = [];
    for (const x of data["textes.json"].eu) if (x.kind === "regle" && !ok[x.celex]) out.push({ id: x.celex, act: x.act, label: `${x.celex} modifie ${x.label}`, title: x.title, url: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:" + x.celex });
    for (const x of data["textes.json"].fr.hits) if (!ok[x.ref]) out.push({ id: x.ref, act: "DGAL", label: x.ref, title: x.title, url: x.url });
    for (const [ref, x] of Object.entries(data["textes.json"].fr.status || {})) if (x.by || (x.status && x.status !== "EnVigueur")) out.push({ id: ref, act: "DGAL", label: `${ref} : statut « ${x.status} » ${x.by || ""}`, title: "", url: "https://info.agriculture.gouv.fr/boagri/instruction-" + ref.split("/").pop() });
    for (const x of newActs || []) if (!ok[x.celex] && !out.some(o => o.id === x.celex)) out.push({ id: x.celex, act: x.act, label: `${x.celex}, publié après le dernier relevé`, title: "", url: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:" + x.celex });
    return out;
  }
  return { check, pending, sha256, store, days, BASE, REPO, FILES };
});
