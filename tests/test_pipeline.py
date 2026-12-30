"""Pannes de source : rien ne doit disparaître en silence. Sans réseau."""
import json, pathlib, sys, unittest
from datetime import date
from unittest import mock
sys.path.insert(0, str(pathlib.Path(__file__).parents[1] / "pipeline"))
import collect_agrinfo as ag, collect_texts as tx, collect_eu as eu

def page(ids, total, tree=True):
    rows = "".join(f'<tbody class="pesticide-group"><tr><td>S</td></tr><tr><td>1</td><td>2</td><td>3</td></tr><a href="?pest_res_id_list=7&product_id_list={i}"></a></tbody>' for i in ids)
    t = [{"label": "01 - Fat", "value": 901, "children": []}, {"label": "02 - Fat", "value": 902, "children": []}]
    j = f'<script id="product-tree-json">{json.dumps([{"label": "R", "value": 1, "children": t}])}</script>' if tree else ""
    return (j + rows + (f"of {total} products" if total else "")).encode()

class Agrinfo(unittest.TestCase):
    def run_(self, single):
        def get(url, **k):
            if "product_categories=" in url: return single(url.rsplit("=", 1)[1])
            return page([1], 2)
        with mock.patch.object(ag, "get", get): return ag.collect()
    def test_homonyme_masque_retrouve(self):
        self.assertEqual(self.run_(lambda v: page([int(v) - 900], 0))["products"], 2)
    def test_produit_manquant_echoue(self):
        with self.assertRaises(RuntimeError): self.run_(lambda v: page([1], 0))
    def test_filtre_ignore_echoue(self):
        with self.assertRaises(RuntimeError): self.run_(lambda v: page([1, 2], 2))
    def test_liste_absente_echoue(self):
        with mock.patch.object(ag, "get", lambda url, **k: page([1], 2, False)), self.assertRaises(RuntimeError): ag.collect()

class Lmr(unittest.TestCase):
    def test_reponse_vide_redemandee(self):
        plein = {"payload": {"headers": [{"regulation_number": "Reg. (EC) No 149/2008", "applicability_code": "CUR", "ANNEX_NAME": "II", "pest_res_id": 5, "pest_res_name": "X"}], "banner": [], "main": [{"product_id": 1, "data": {"mrls": [".01*"], "meta": [""], "footnotes": [None]}}]}}
        vus = []
        def get_json(url, **k):
            if "products" in url: return [{"id": 1, "productId": 1, "productCode": "0100000", "productName1": "P", "productName2": "", "parent": None, "synonyms": "No synonyms"}]
            if "searchPr" in url: return {"payload": []}
            vus.append(url)
            return {"payload": {"headers": [], "banner": [], "main": []}} if len(vus) == 1 else plein
        with mock.patch.object(eu, "get_json", get_json), mock.patch.object(eu.time, "sleep"): r = eu.collect_mrls({5: "X"})
        self.assertEqual((list(r["residues"]), r["dead"], len(vus)), (['5'], {}, 2))

class Fenetre(unittest.TestCase):
    def test_periode_appliquee(self):
        v = lambda d: ["S", ["1", "2008-09-01"], ["2", d], [None, None]]
        c = {"vieux": v("2024-12-05"), "recent": v("2025-02-10"), "a_venir": v("2027-01-29"), "sans_date": ["S", [None, None], [None, None], [None, None]]}
        self.assertEqual(set(ag.window(c, date(2026, 12, 30), 24)), {"recent", "a_venir", "sans_date"})

class Textes(unittest.TestCase):
    SOMMAIRE = (b'<li><a href="https://info.agriculture.gouv.fr/boagri/instruction-2026-2">DGAL/Z/2026-2</a> du 20-12-2026 <p>Abeilles</p></li>')
    def test_instruction_connue_jamais_perdue(self):
        old = {"hits": [{"ref": "DGAL/X/2026-1", "date": "2026-12-01", "hit": True, "title": "pesticides", "url": ""}]}
        with mock.patch.object(tx, "get", lambda *a, **k: b""), self.assertRaises(RuntimeError): tx.boagri(old)  # aucun sommaire : échec visible
        with mock.patch.object(tx, "get", lambda *a, **k: self.SOMMAIRE):
            self.assertIn("DGAL/X/2026-1", [h["ref"] for h in tx.boagri(old)["hits"]])
    def test_fiche_illisible_garde_le_statut_et_le_dit(self):
        r = tx.CITED[0]
        with mock.patch.object(tx, "get", lambda *a, **k: b"Une erreur est survenue"):
            s = tx.statuses({r: {"status": "EnVigueur", "by": None, "read": True}})[r]
        self.assertEqual((s["status"], s["read"]), ("EnVigueur", False))
    def test_abrogation_detectee(self):
        h = "<p>Statut : Abrogee</p><p>Abrogée par : DGAL/Y/2027-9</p>".encode()
        with mock.patch.object(tx, "get", lambda *a, **k: h): s = tx.statuses({})[tx.CITED[0]]
        self.assertEqual(s["status"], "Abrogee"); self.assertIn("2027-9", s["by"])

if __name__ == "__main__": unittest.main()
