/* Navigateur réel (Edge ou Chrome), sans dépendance : node tests/browser.mjs <url ou fichier> <dossier de captures> */
import { spawn } from "node:child_process"; import { mkdtempSync, writeFileSync, existsSync, mkdirSync } from "node:fs"; import { tmpdir } from "node:os"; import path from "node:path"; import { pathToFileURL } from "node:url";
const [target, shots, only] = process.argv.slice(2), url = /^http/.test(target) ? target : pathToFileURL(path.resolve(target)).href; mkdirSync(shots, { recursive: true });
const exe = [process.env.BROWSER, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(p => p && existsSync(p));
const proc = spawn(exe, ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--disable-gpu", "--user-data-dir=" + mkdtempSync(path.join(tmpdir(), "lmr-")), "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const ws = await new Promise((ok, ko) => { let b = ""; proc.stderr.on("data", d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); setTimeout(() => ko(new Error("navigateur muet")), 15000); });
const sock = new WebSocket(ws); await new Promise(r => sock.onopen = r); setTimeout(() => { console.log('ÉCHEC délai de 75 s dépassé'); proc.kill(); process.exit(2); }, 75000).unref(); let n = 0; const wait = new Map(), errors = [];
sock.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); } else if (m.method === "Runtime.exceptionThrown") errors.push("exception : " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)); else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console : " + m.params.args.map(a => a.value).join(" ")); else if (m.method === "Page.javascriptDialogOpening") send("Page.handleJavaScriptDialog", { accept: true }, m.sessionId).catch(() => {}); else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push("journal : " + m.params.entry.text + " " + (m.params.entry.url || "")); };
const send = (method, params = {}, sessionId) => new Promise((ok, ko) => { const id = ++n; wait.set(id, [ok, ko]); sock.send(JSON.stringify({ id, method, params, sessionId })); });
const bad = []; const check = (ok, t) => { console.log((ok ? "ok   " : "ÉCHEC ") + t); if (!ok) bad.push(t); };
async function page(w, h, dark, name) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" }), { sessionId: s } = await send("Target.attachToTarget", { targetId, flatten: true });
  const S = (m, p) => send(m, p, s), J = async x => { const r = await S("Runtime.evaluate", { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  await S("Runtime.enable"); await S("Log.enable"); await S("Page.enable"); await S("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 }); await S("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
  await S("Page.navigate", { url }); for (let i = 0; i < 150; i++) { await new Promise(r => setTimeout(r, 200)); if (await J("return !!(window.LMRApp&&LMRApp.upd)").catch(() => false)) break; }
  const shot = async (t, full) => { const m = full ? await J("return document.documentElement.scrollHeight") : h; const r = await S("Page.captureScreenshot", { format: "png", captureBeyondViewport: !!full, clip: { x: 0, y: 0, width: w, height: Math.min(m, 2600), scale: 1 } }); writeFileSync(path.join(shots, `${name}-${t}.png`), Buffer.from(r.data, "base64")); };
  return { J, shot, S, close: () => send("Target.closeTarget", { targetId }) };
}
const tabs = ["accueil", "verifier", "comprendre", "simulateur", "quiz", "cas", "verdict", "risque", "dispositions", "devenir", "revue", "dossier", "guide", "sources"];
async function tour(w, h, dark, name) {
  const p = await page(w, h, dark, name);
  console.log(name, "bandeau :", await p.J("return document.querySelector('#banner').innerText.replace(/\\s+/g,' ').slice(0,260)"));
  check(await p.J("return document.documentElement.dataset.theme==='light'&&getComputedStyle(document.body).backgroundColor==='rgb(243, 245, 242)'"), name + " mode clair par défaut, même si l'appareil est en sombre");
  if (dark) await p.J("[...document.querySelectorAll('[data-do=theme]')][0].click()");
  /* vrais clics et vraies frappes : un champ rempli par programme ne prouve pas qu'on peut le saisir */
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const click = async (sel, hold = 0) => { const a = await p.J(`const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}`); if (!a) return false; for (const type of ["mousePressed", "mouseReleased"]) { await p.S("Input.dispatchMouseEvent", { type, ...a, button: "left", clickCount: 1 }); await wait(hold); } await wait(250); return true; };
  const type = async t => { for (const ch of t) { await p.S("Input.dispatchKeyEvent", { type: "keyDown", text: ch, key: ch }); await p.S("Input.dispatchKeyEvent", { type: "keyUp", key: ch }); await wait(20); } await wait(250); };
  await p.J("LMRApp.go('verifier')"); await click('[id="c-q.product"]'); await type("datt"); await click('[id="o-q.product-0"]', 400); await click('[id="c-q.residue"]'); await type("chlorpy"); await click('[id="o-q.residue-0"]', 400); await click("#q-value"); await type("0,05");
  check(await p.J("return (document.querySelector('#q-out .verdict .big')||{}).textContent==='Hors des clous'&&document.activeElement.id==='q-value'"), name + " vérification saisie à la souris et au clavier");
  await p.J("LMRApp.go('verifier')"); await click('[id="c-q.product"]'); await p.J("const i=document.getElementById('c-q.product');i.value=''"); await type("huile d'oli");
  check(await p.J("return document.querySelector('[id=\\'o-q.product\\']').textContent.includes('Huile d')"), name + " l'huile est proposée");
  await click('[id="o-q.product-0"]'); await click("#q-pfv"); await p.J("document.getElementById('q-value').value=''"); await click("#q-value"); await type("0,05");
  check(await p.J("return document.querySelector('#q-out .verdict .big').textContent==='Facteur de transformation nécessaire'"), name + " huile : pas de conclusion sans facteur");
  await click("#q-pfv"); await type("5"); check(await p.J("return /clous|incertitude/.test(document.querySelector('#q-out .verdict .big').textContent)"), name + " huile : verdict avec facteur");
  await p.J("LMRApp.go('verifier');const i=document.getElementById('c-q.product');i.value=''"); await click('[id="c-q.product"]'); await type("huile d'oli"); await click('[id="o-q.product-0"]');
  await p.J("document.getElementById('c-q.residue').value=''"); await click('[id="c-q.residue"]'); await type("lambda"); await click('[id="o-q.residue-0"]');
  await click('[data-do="usepf"]'); check(await p.J("return document.getElementById('q-pfv').value!==''&&/Base européenne/.test(document.getElementById('q-pfs').value)&&/clous|incertitude/.test(document.querySelector('#q-out .verdict .big').textContent)"), name + " facteur de la base repris pour l'huile d'olive");
  check(await p.J("return document.documentElement.scrollWidth<=innerWidth"), name + " tableau des facteurs sans débordement"); await p.shot("huile", true);
  await p.J("LMRApp.adopt({schema:1,results:[]});LMRApp.go('cas')"); await click("#f-company"); await type("Essai");
  check(await p.J("return LMRApp.c.company==='Essai'&&document.activeElement.id==='f-company'"), name + " dossier saisissable");
  check(await p.J("return LMRApp.c.where.pro===false"), name + " case décochée au départ"); await click('input[data-p="where.pro"]'); check(await p.J("return LMRApp.c.where.pro===true"), name + " case à cocher au clic");
  await p.J("LMRApp.adopt({schema:1,results:[]});LMRApp.go('accueil')");
  check(await p.J("return document.body.dataset.view==='accueil'&&document.querySelectorAll('.path').length===2"), name + " accueil : deux parcours");
  check(await p.J("const v=e=>getComputedStyle(document.querySelector(e)).display!=='none';return innerWidth>=1000?v('#side')&&!v('#bottom'):!v('#side')&&v('#bottom')"), name + " menu adapté à l'écran");
  if (w >= 1000) check(await p.J("return document.querySelector('.hero').getBoundingClientRect().width >= (document.documentElement.clientWidth-264)*.9"), name + " le contenu occupe la largeur");
  await p.J("LMRApp.go('verifier')");
  const pick = (id, txt) => p.J(`const i=document.getElementById('${id}');i.focus();i.value=${JSON.stringify(txt)};i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await new Promise(r=>setTimeout(r,250))`);
  const val = x => p.J(`const i=document.getElementById('q-value');i.value='${x}';i.dispatchEvent(new Event('input',{bubbles:true}));return (document.querySelector('#q-out .verdict .big')||{}).textContent||''`);
  for (const produit of ["dattes", "haricots"]) { await pick("c-q.product", produit); await pick("c-q.residue", "chlorpyrifos");
    const [vide, bas, haut] = [await val(""), await val("0,005"), await val("0,05")]; check(vide.startsWith("Limite") && bas === "Dans les clous" && haut === "Hors des clous", `${name} vérification rapide ${produit} : ${vide} / ${bas} / ${haut}`); }
  await p.shot("verifier-rempli", true);
  await p.J("LMRApp.go('simulateur')");
  const cases = await p.J("const o=[];for(const b of [...document.querySelectorAll('.case')].map(b=>b.dataset.id)){document.querySelector('.case[data-id='+b+']').click();const s=LMRApp.learn.sim,c=LMRApp.learn.simCase(s),v=Engine.evaluate(c),i=v.items[0];o.push([b,s.r.label.slice(0,20),s.p.label.slice(0,20),i.limit,i.x,v.status,v.measure,v.danger,document.querySelectorAll('.lvl').length])}return o");
  if (name === "bureau") cases.forEach(c => console.log("   cas", c.join(" | ")));
  check(cases.length === 8 && cases.every(c => c[3] > 0 && c[5] !== "indetermine" && c[8] > 0), name + " simulateur : les 8 cas donnent un verdict et des actions");
  check(await p.J("document.querySelector('.case[data-id=tomate]').click();const r=document.getElementById('sim-slide'),set=x=>{r.value=x;r.dispatchEvent(new Event('input',{bubbles:true}));return document.querySelector('#sim-out .verdict .big').textContent};const a=set(5),b=set(100);return a.startsWith('Conforme')&&b.startsWith('Non conforme')"), name + " curseur : le verdict suit le résultat");
  await p.J("LMRApp.go('quiz');for(let i=0;i<10;i++){document.querySelector('[data-learn=answer]').click();document.querySelector('[data-learn=next]').click()}"); check(await p.J("return !!document.querySelector('.big-score')"), name + " quiz terminé avec un score");
  await p.J("LMRApp.go('comprendre');document.querySelector('[data-learn=step][data-n=\\'4\\']').click()"); check(await p.J("return document.querySelector('.card3d h3').textContent.startsWith('5.')"), name + " parcours : changement d'étape");
  await p.J("LMRApp.go('accueil');await new Promise(r=>setTimeout(r,700))"); await p.shot("accueil-ecran");
  await p.J("LMRApp.adopt({schema:1,results:[]});LMRApp.go('cas')"); check(await p.J("return LMRApp.v.status==='indetermine'"), name + " dossier vide sans conclusion"); await p.shot("vide");
  await p.J("document.querySelector('[data-do=example]').click()"); check(await p.J("return LMRApp.v.status==='non_conforme'&&LMRApp.v.measure==='rappel'"), name + " exemple : non conforme et rappel");
  for (const t of tabs) { await p.J(`LMRApp.go('${t}');await new Promise(r=>setTimeout(r,650))`); const o = await p.J("return document.documentElement.scrollWidth-innerWidth"); check(o <= 0, `${name} ${t} : pas de débordement (${o})`); await p.shot(t, true); }
  if (name === "bureau") {
    await p.J("LMRApp.adopt({schema:1,results:[]});LMRApp.go('cas');const i=document.getElementById('c-product');i.focus();i.value='pomme';i.dispatchEvent(new Event('input',{bubbles:true}));");
    await p.shot("liste"); await p.J("document.getElementById('c-product').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))");
    check(await p.J("return LMRApp.c.productName==='Pommes'"), "choix du produit au clavier");
    await p.J("const i=document.getElementById('c-results.0');i.value='glyphos';i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))");
    await p.J("const i=document.querySelector('[data-p=\"results.0.value\"]');i.value='0,45';i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>setTimeout(r,300))");
    check(await p.J("return LMRApp.v.items[0].x===0.45&&LMRApp.v.items[0].limit>0"), "saisie avec virgule, LMR trouvée");
    check(await p.J("LMRApp.adopt({schema:1,lot:'<img src=x onerror=window.pwn=1>',results:[{name:'<b>x</b>',value:'1'}]});for(const t of " + JSON.stringify(tabs) + ")LMRApp.go(t);document.getElementById('report').innerHTML=LMRApp.report();await new Promise(r=>setTimeout(r,300));return !window.pwn&&!document.querySelector('#main b x')"), "dossier piégé : aucun code exécuté");
    await p.J("window.confirm=()=>true;document.querySelector('[data-do=example]').click();LMRApp.go('revue');const w=document.getElementById('who');w.value='Test';w.dispatchEvent(new Event('input',{bubbles:true}));w.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>setTimeout(r,200));document.querySelector('[data-do=review]').click()");
    check(await p.J("return LMRApp.c.history.length===1"), "revue enregistrée");
    const copy = await p.J("let t;const o=URL.createObjectURL;URL.createObjectURL=b=>{t=b;return o(b)};document.querySelector('[data-do=page]').click();URL.createObjectURL=o;return await t.text()"); writeFileSync(path.join(shots, "copie.html"), copy); check(copy.length > 1.5e6 && !copy.includes("EXEMPLE</") && copy.includes("<main id=\"main\"></main>"), "copie téléchargée propre");
    await p.J("LMRApp.go('sources');document.querySelector('[data-do=feeds]').click();await new Promise(r=>setTimeout(r,5000))"); check(await p.J("return document.querySelectorAll('#feeds li').length>8"), "actualités et rappels chargés");
    await p.J("document.getElementById('report').innerHTML=LMRApp.report()"); const pdf = await p.S("Page.printToPDF", { printBackground: true }); writeFileSync(path.join(shots, "dossier.pdf"), Buffer.from(pdf.data, "base64"));
  }
  await p.close();
}
try { await Promise.all([[1280, 900, false, "bureau"], [1280, 900, true, "sombre"], [390, 844, false, "mobile"], [1920, 1080, false, "large"]].filter(x => !only || only === x[3]).map(x => tour(...x))); } catch (e) { bad.push(e.message); console.log(e); }
const known = errors.filter(e => !/lmr-pesticides\/main\/data\/manifest\.json/.test(e) || process.env.STRICT); known.forEach(e => check(false, e)); if (errors.length !== known.length) console.log("(dépôt pas encore publié : manifeste absent)");
sock.close(); proc.kill(); console.log(bad.length ? bad.length + " échec(s)" : "tout est bon"); process.exit(bad.length ? 1 : 0);
