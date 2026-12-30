"""LMR, base légale, substances actives et valeurs toxicologiques : base officielle « EU Pesticides Database »."""
import collections, html, json, os, re, sys, time
from datetime import datetime
from net import EU, get_json, pmap

def iso(s):
    try: return datetime.strptime(s, "%d/%m/%Y").date().isoformat()
    except (TypeError, ValueError): return None

def celex(url):
    m = re.search(r"CELEX(?::|%3A)(\d{5}[A-Z]\d{4})", url or "", re.I)
    return m.group(1) if m else None

def val(s):
    """'.01' -> '0.01' ; '0.01*' inchangé ; None = aucune LMR spécifique affichée."""
    if s in (None, ""): return None
    if "no mrl" in s.lower(): return "NR"  # annexe IV ou assimilé : aucune LMR requise
    star = "*" if "*" in s else ""
    return f"{float(s.replace('*', '')):g}{star}"

def clean(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()

def reg_celex(name):
    """'Reg. (EU) 2026/1546' -> 32026R1546 ; 'Reg. (EC) No 149/2008' -> 32008R0149 ; projet -> None."""
    m = re.search(r"(\d{1,4})/(\d{1,4})", name or "")
    if not m or "PLAN" in name.upper() or "SANTE" in name.upper(): return None
    a, b = int(m.group(1)), int(m.group(2))
    y, n = (a, b) if 2015 <= a <= 2100 else (b, a)
    return f"3{y}R{n:04d}" if 1990 <= y <= 2100 else None

def vector(r, pid):
    return next((k for k, v in r["x"].items() if pid in v), r["d"]).split("|")

def fill_history(residues, prods):
    """L'historique d'une nouvelle définition laisse parfois vide la LMR de l'ancienne : on la reprend chez celle-ci."""
    for rid, r in residues.items():
        olds = {i: residues[str(v[5])] for i, v in enumerate(r["v"]) if str(v[5]) != rid and str(v[5]) in residues}
        if not olds: continue
        new = {}
        for p in (x["productId"] for x in prods):
            vec = vector(r, p)
            for i, o in olds.items():
                if vec[i]: continue
                j = next((j for j, w in enumerate(o["v"]) if w[0] == r["v"][i][0]), None)
                if j is not None: vec[i] = vector(o, p)[j]
            new[p] = "|".join(vec)
        common = collections.Counter(new.values()).most_common(1)[0][0]; exc = collections.defaultdict(list)
        for p, v in new.items():
            if v != common: exc[v].append(p)
        r["d"], r["x"] = common, {k: sorted(v) for k, v in sorted(exc.items())}

def collect_mrls(extra=()):
    """Historique complet et daté de chaque définition de résidu (LMR passées, en vigueur, à venir, projets).
    Accès « pr/get_full_details… » : le seul complet ; « product/{id}/mrls » omet environ 200 résidus (dont chlorpyrifos)."""
    prods = get_json(EU + "/products?lang=FR")
    en = {p["productId"]: p["productName1"] for p in get_json(EU + "/products?lang=EN")}
    lst = get_json(EU + "/pr/searchPr?lg_code=EN")["payload"]
    # Définitions adoptées mais pas encore listées par la recherche (ex. carbendazime seule, applicable au 29/01/2027)
    known = {p["pest_res_id"] for p in lst}
    lst += [{"pest_res_id": i, "pest_res_name": n} for i, n in sorted(dict(extra).items()) if i not in known]
    residues, dead, warn = {}, {}, []
    cache = os.environ.get("LMR_CACHE")  # mise au point : évite de réinterroger la Commission
    def one(p):
        f = cache and os.path.join(cache, f"{p['pest_res_id']}.json")
        if f and os.path.exists(f): return p, json.load(open(f, encoding="utf-8"))
        d = fetch(p)
        if f: json.dump(d, open(f, "w", encoding="utf-8"))
        return p, d
    def fetch(p):
        # sous charge, la base répond parfois 200 avec un contenu vide : on redemande avant de conclure à une disparition
        for n in range(4):
            d = get_json(f"{EU}/pr/get_full_details_single_or_multiple_pr?lg_code=FR&pest_res_id_list={p['pest_res_id']}", timeout=60)["payload"]
            if any(isinstance(h, dict) for h in d["headers"]): break
            time.sleep(2 * (n + 1))
        return d
    for p, d in pmap(one, lst, 8):
        rid = p["pest_res_id"]; H = d["headers"]; banner = [clean(b) for b in d["banner"]]
        ok = [i for i, h in enumerate(H) if isinstance(h, dict)]
        if not ok:
            m = re.search(r'data-pest-res-id="(\d+)"', " ".join(d["banner"]))
            dead[str(rid)] = [clean(p["pest_res_name"]), int(m.group(1)) if m else None, " ".join(banner)[:300]]
            continue
        dates = {}
        for row in d["main"]:
            for i, m in enumerate(row["data"]["meta"]):
                k = re.search(r"from (\d\d/\d\d/\d{4})", m or "")
                if k: dates[i] = iso(k.group(1))
        vers = [[H[i]["regulation_number"].strip(), dates.get(i), reg_celex(H[i]["regulation_number"]), H[i]["applicability_code"],
                 H[i]["ANNEX_NAME"], H[i]["pest_res_id"]] for i in ok]
        vec, notes = {}, {}
        for row in d["main"]:
            L = row["data"]["mrls"]
            if len(L) != len(H): warn.append([rid, row["product_id"]])
            vec[row["product_id"]] = "|".join("" if L[i] is None else val(str(L[i])) for i in ok)
            f = [clean(x) for i, x in enumerate(row["data"]["footnotes"]) if x and i in ok and H[i]["applicability_code"] == "CUR"]
            if f: notes.setdefault(f[0][:400], []).append(row["product_id"])
        common = collections.Counter(vec.values()).most_common(1)[0][0]
        exc = collections.defaultdict(list)
        for pid, v in vec.items():
            if v != common: exc[v].append(pid)
        names = {}
        for i in ok: names[str(H[i]["pest_res_id"])] = clean(H[i]["pest_res_name"])
        last = str(H[ok[-1]]["pest_res_id"])
        residues[str(rid)] = {"n": names.get(str(rid), names[last]), "e": clean(p["pest_res_name"]), "v": vers, "d": common,
            "x": {k: sorted(v) for k, v in sorted(exc.items())},
            **({"h": {k: v for k, v in names.items() if k != str(rid)}} if len(names) > 1 else {}),
            **({"b": banner} if banner else {}), **({"f": notes} if notes else {})}
    fill_history(residues, prods)
    byid = {p["id"]: p["productId"] for p in prods}
    products = [[p["productId"], p["productCode"], clean(p["productName1"]), clean(p["productName2"]), en.get(p["productId"], ""),
                 byid.get(p["parent"]), "" if p["synonyms"] == "No synonyms" else p["synonyms"].replace("|", ", ")[:400]] for p in prods]
    # une définition reprise dans l'historique d'une autre, plus récente, est masquée au profit de celle-ci
    over = {}
    for rid, r in residues.items():
        for old in r.get("h", {}): over[old] = int(rid)
    return {"products": products, "residues": dict(sorted(residues.items(), key=lambda k: int(k[0]))), "superseded": over, "dead": dead, "warnings": warn}

def collect_substances():
    body = json.dumps({k: [] for k in ("type status legislation authorisedIn hazardClass classification approvalFrom approvalTo "
        "expiryFrom expiryTo cfs adi_from adi_to arfd_from arfd_to aoel_from aoel_to aaoel_from aaoel_to").split()}).encode()
    lst = get_json(EU + "/active_substance/search", data=body, headers={"Content-Type": "application/json"})["payload"]
    def one(a):
        p = get_json(f"{EU}/active_substance/details/{a['AS_ID']}")["payload"]
        tox = {}
        for t in p["toxicology"]:
            if t["as_toxic_name"] in ("ADI", "ARfD") and (t["as_toxic_value"] not in ("", None) or t["as_toxic_remark"]):
                v = t["as_toxic_value"]
                tox[t["as_toxic_name"]] = [v if v != "" else None, clean(t["unit_code"]), clean(t["as_toxic_source"]), clean(t["as_toxic_remark"])]
        return a["AS_ID"], {"n": a["AS_NAME"], "s": a["AS_STATUS"], "x": (a.get("EXPIRY_OF_APPROVAL_DT") or a.get("EXPIRY_DT") or "")[:10],
                            "t": tox, "r": sorted({int(m["PEST_RES_ID"]) for m in p["mrl"] if m.get("PEST_RES_ID")})}
    return dict(sorted(pmap(one, lst, 10), key=lambda k: int(k[0])))

if __name__ == "__main__":
    out = sys.argv[1]
    if sys.argv[2] == "mrl":
        try: old = json.load(open(sys.argv[3], encoding="utf-8"))["residues"]
        except (IndexError, OSError, ValueError): old = {}
        ag = json.load(open(sys.argv[4], encoding="utf-8"))["changes"] if len(sys.argv) > 4 else {}
        # les définitions déjà publiées sont toujours redemandées, même si la liste officielle les oublie un jour
        r = collect_mrls({**{int(i): x["e"] for i, x in old.items()}, **{int(k.split("|")[1]): v[0] for k, v in ag.items()}})
    else: r = collect_substances()
    json.dump(r, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(sys.argv[2], "ok", len(r.get("residues", r)), *(["définitions,", len(r["dead"]), "sans historique"] if "dead" in r else []))
