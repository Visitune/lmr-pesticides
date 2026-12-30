"""Construit app/sources.json. Les extraits sont prélevés mot pour mot dans les textes officiels (dossier LAW) entre deux repères :
un repère introuvable fait échouer la construction. À relancer à la main après relecture humaine d'un texte modifié."""
import html, json, re, sys
from pathlib import Path
LAW = Path(sys.argv[1]); DAY = sys.argv[2]
EU = "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:"
def text(f):
    b = (LAW / f).read_bytes()
    try: s = b.decode("utf-8")
    except UnicodeDecodeError: s = b.decode("cp1252", "replace")
    if s.lstrip()[:1] == "<": s = html.unescape(re.sub(r"<(script|style).*?</\1>|<[^>]+>", " ", s, flags=re.S))
    return re.sub(r"\s+", " ", s)
cache = {}
def cut(f, a, z):
    t = cache.setdefault(f, text(f)); i = t.find(a)
    if i < 0: sys.exit(f"repère absent dans {f} : {a}")
    j = t.find(z, i)
    if j < 0 or j - i > 1400: sys.exit(f"fin absente dans {f} : {z}")
    return re.sub(r" ([,.;)])", r"\1", t[i:j + len(z)])
R = []
def eu(id, group, t, ref, celex, f, a, z, acts, **k): R.append(dict(id=id, group=group, t=t, ref=ref, url=EU + celex, q=cut(f, a, z), acts=acts, mode="officiel", celex=celex, **k))
def fr(id, t, ref, legi, f, a, z): R.append(dict(id=id, group="Droit français", t=t, ref=ref, url="https://www.legifrance.gouv.fr/codes/article_lc/" + legi, q=cut(f, a, z), acts=[], mode="confirmer"))
def lk(id, group, t, ref, url, q, mode="officiel", acts=(), **k): R.append(dict(id=id, group=group, t=t, ref=ref, url=url, q=q, acts=list(acts), mode=mode, para=True, **k))
L, G, O, I = "LMR et analyse", "Sécurité et alertes", "Filières particulières", "Import et contrôles"
A = ["32005R0396"]; c = "32005R0396"
t396 = "Règlement (CE) n° 396/2005"
eu("396-18", L, t396, "art. 18, § 1", c, c, "1. À compter de la date à laquelle les produits visés à l'annexe I sont mis", "énumérées à l'annexe V.", A)
eu("396-19", L, t396, "art. 19", c, c, "Il est interdit de transformer et/ou de mélanger", "comme aliments pour animaux.", A)
eu("396-20", L, t396, "art. 20", c, c, "1. Lorsque les LMR pour les denrées alimentaires ou aliments pour animaux, transformés", "transformation et/ou de mélange.", A)
eu("396-18-3", L, t396, "art. 18, § 3 (fumigation)", c, c, "3. Par dérogation au paragraphe 1, les États membres peuvent autoriser", "consommation immédiate;", A)
c = "32026R0765"; t = "Règlement d'exécution (UE) 2026/765"; B = [c]
eu("765-U", L, t, "annexe, point C.2.2 (incertitude)", c, c, "Afin de faire respecter les LMR, l’incertitude de mesure élargie est de 50 %", "valeurs par défaut susmentionnées.", B, since="2027-01-01")
eu("765-C24", L, t, "annexe, point C.2.4 (décision)", c, c, "Cela signifie que l’échantillon est conforme si la valeur mesurée", "(x – U ≤ LMR);", B, since="2027-01-01")
eu("765-NC", L, t, "annexe, point C.2.4 b", c, c, "Cela signifie que l’échantillon n’est pas conforme si la valeur mesurée", "l’incertitude élargie", B, since="2027-01-01")
eu("765-lot", L, t, "annexe, point C.2.5 (lot entier)", c, c, "Tout lot échantillonné conformément au présent règlement et dont le résultat", "dans son intégralité", B, since="2027-01-01")
eu("765-A5", L, t, "art. 5 et 6 (abrogation de la directive 2002/63/CE)", c, c, "La directive 2002/63/CE est abrogée.", "1 er janvier 2027.", B, since="2027-01-01")
eu("765-ech", L, t, "art. 3 (échantillonnage)", c, c, "Les échantillons de denrées alimentaires sont prélevés et préparés", "de l’annexe.", B, since="2027-01-01")
lk("63", L, "Directive 2002/63/CE", "échantillonnage, jusqu'au 31 décembre 2026", EU + "32002L0063", "Méthodes de prélèvement pour le contrôle officiel des résidus de pesticides. Abrogée au 1er janvier 2027 par le règlement (UE) 2026/765.", celex="32002L0063")
lk("sante", L, "Document SANTE/11312/2021 v2027", "validation et contrôle qualité des analyses", "https://food.ec.europa.eu/document/download/d4786faf-c574-4222-a5c6-45086b3920b8_en", "Lignes directrices européennes pour les laboratoires : validation, rendements, limite de quantification, incertitude élargie par défaut de 50 % (en anglais).")
lk("eudb", L, "EU Pesticides Database", "Commission européenne", "https://ec.europa.eu/food/plant/pesticides/eu-pesticides-database/start/screen/mrls", "Base officielle des LMR, substances actives, DJA et ARfD. La valeur légale reste celle du Journal officiel.")
lk("agrinfo", L, "AGRINFO, Pesticide MRL Tracker", "suivi des changements de LMR", "https://agrinfo.eu/pesticide-mrl-tracker/", "Source : AGRINFO, programme financé par l'Union européenne et mis en œuvre par le COLEAD. Utilisé pour le contrôle croisé des LMR en vigueur et à venir (en anglais).")
lk("primo", L, "EFSA PRIMo rév. 3.1", "consommations et poids corporels (CC BY 4.0)", "https://doi.org/10.5281/zenodo.4447293", "Modèle européen d'exposition aiguë (IESTI) et chronique aux résidus de pesticides. Les données de consommation de l'application en sont extraites.")
c = "02002R0178-20260101"; t = "Règlement (CE) n° 178/2002"; A = ["32002R0178"]
def e178(id, ref, a, z): eu(id, G, t, ref, c, c, a, z, A)
e178("178-7", "art. 7 (précaution)", "1. Dans des cas particuliers où une évaluation des informations", "plus complète du risque.")
e178("178-12", "art. 12 (réexportation)", "Dans les autres cas, sauf lorsque les denrées alimentaires sont préjudiciables", "sur le marché dans la Communauté.")
e178("178-14", "art. 14 (denrée dangereuse)", "1. Aucune denrée alimentaire n'est mise sur le marché si elle est dangereuse.", "impropre à la consommation humaine.")
e178("178-14-4", "art. 14, § 4", "4. Pour déterminer si une denrée alimentaire est préjudiciable à la santé", "lui est destinée.")
e178("178-14-6", "art. 14, § 6 (lot entier)", "6. Lorsqu'une denrée alimentaire dangereuse fait partie d'un lot", "soit dangereux.")
e178("178-17", "art. 17 (responsabilités)", "1. Les exploitants du secteur alimentaire et du secteur de l'alimentation animale veillent, à toutes", "respect de ces prescriptions.")
e178("178-18", "art. 18 (traçabilité)", "1. La traçabilité des denrées alimentaires, des aliments pour animaux", "de la distribution.")
e178("178-19", "art. 19, § 1 (retrait, information, rappel)", "1. Si un exploitant du secteur alimentaire considère ou a des raisons de penser", "protection de la santé.")
e178("178-19-3", "art. 19, § 3 (information immédiate)", "3. Tout exploitant du secteur alimentaire informe immédiatement", "santé humaine.")
e178("178-19-2", "art. 19, § 2 (distributeurs)", "2. Tout exploitant du secteur alimentaire responsable d'activités de commerce", "autorités compétentes.")
e178("178-20", "art. 20 (alimentation animale)", "1. Si un exploitant du secteur de l'alimentation animale considère", "nécessaire de le faire.")
e178("178-15", "art. 15 (aliment pour animaux dangereux)", "1. Aucun aliment pour animaux n'est mis sur le marché", "producteurs de denrées alimentaires.")
e178("178-50", "art. 50 (RASFF)", "1. Un système d'alerte rapide pour la notification", "gestion du réseau.")
eu("625-138", G, "Règlement (UE) 2017/625", "art. 138 (manquement établi)", "02017R0625-20250105", "02017R0625-20250105", "1. Lorsque le manquement est établi, les autorités compétentes prennent", "se répète.", ["32017R0625"])
eu("1793", I, "Règlement d'exécution (UE) 2019/1793", "art. 1er et annexes (contrôles renforcés à l'entrée)", "02019R1793-20260630", "02019R1793-20260630", "a) la liste, à l’annexe I, des denrées alimentaires", "dans ladite annexe,", ["32019R1793"])
lk("arr26", I, "Arrêté du 5 janvier 2026", "suspension d'importation, 5 substances", "https://aida.ineris.fr/node/45274", "Suspend en France l'importation et la mise sur le marché de denrées de pays tiers contenant des résidus quantifiables de carbendazime, bénomyl, glufosinate, thiophanate-méthyl ou mancozèbe, pour les couples listés. Prend fin à l'application de mesures de la Commission ou, à défaut, un an après son entrée en vigueur.")
eu("1546", I, "Règlement (UE) 2026/1546", "art. 2 (carbendazime, thiophanate-méthyl)", "32026R1546", "32026R1546", "Le règlement (CE) n o 396/2005, dans son libellé antérieur", "les papayes et les mangues.", ["32026R1546"], since="2027-01-29")
B = ["32018R0848"]; c = "02018R0848-20250325"
eu("848-28", O, "Règlement (UE) 2018/848 (bio)", "art. 28, § 2 (soupçon)", c, c, "2. Lorsqu’un opérateur soupçonne qu’un produit n’est pas conforme", "les éléments disponibles;", B)
eu("848-29", O, "Règlement (UE) 2018/848 (bio)", "art. 29 (enquête officielle)", c, c, "a) elle mène immédiatement une enquête officielle", "de l’article 28, paragraphe 1;", B)
c = "02016R0127-20260629"; B = ["32016R0127"]
eu("127-4", O, "Règlement délégué (UE) 2016/127 (laits infantiles)", "art. 4, § 2", c, c, "2. Les préparations pour nourrissons et les préparations de suite ne contiennent pas", "par substance active.", B)
eu("127-4-4", O, "Règlement délégué (UE) 2016/127 (laits infantiles)", "art. 4, § 4 et 5", c, c, "Aux fins des contrôles, les produits phytopharmaceutiques susmentionnés", "les instructions du fabricant.", B)
lk("125", O, "Directive 2006/125/CE (aliments pour bébés)", "art. 7 et annexes VI, VII", EU + "32006L0125", "Préparations à base de céréales et aliments pour bébés : 0,01 mg/kg par pesticide, limites plus basses en annexes VI et VII, sur le produit prêt à consommer.", celex="32006L0125")
eu("231-OE", O, "Règlement (UE) n° 231/2012 (additifs)", "annexe, disposition générale sur l'oxyde d'éthylène", "02012R0231-20261108", "02012R0231-20261108", "Aucun résidu d’oxyde d’éthylène", "les mélanges d’additifs alimentaires.", ["32012R0231"])
eu("915-3", O, "Règlement (UE) 2023/915 (contaminants)", "art. 3 (perchlorate, denrées transformées)", "32023R0915", "32023R0915", "1. Si aucune teneur maximale spécifique de l’Union", "à ces denrées alimentaires:", ["32023R0915"])
lk("528", O, "Règlement (UE) n° 528/2012 (biocides)", "produits désinfectants", EU + "32012R0528", "Un résidu issu d'un biocide (chlorate, ammoniums quaternaires, désinfection des locaux) reste soumis à la LMR du règlement 396/2005 lorsqu'elle existe. L'origine biocide change l'enquête, pas la limite.", celex="32012R0528")
lk("32", O, "Directive 2002/32/CE (alimentation animale)", "substances indésirables", EU + "32002L0032", "Fixe des teneurs maximales pour certains pesticides persistants dans les aliments pour animaux, en complément du règlement 396/2005.", celex="32002L0032")
lk("1165", O, "Règlement d'exécution (UE) 2021/1165 (bio)", "annexe I, substances autorisées", EU + "32021R1165", "Liste des substances actives autorisées en production biologique. À consulter avant de qualifier un résidu de « non autorisé en bio ».", celex="32021R1165")
r, k = "rural.txt", "conso.txt"
fr("L201-7", "Code rural et de la pêche maritime", "art. L. 201-7 (autocontrôles)", "LEGIARTI000044233198", r, "Tout propriétaire ou détenteur de denrées alimentaires ou d'aliments pour animaux soumis", "santé humaine ou animale.")
fr("D201-10", "Code rural et de la pêche maritime", "art. D. 201-10 (échantillon conservé)", "LEGIARTI000026117074", r, "Le détenteur d'une denrée ou d'un aliment pour animaux soumis", "laboratoire ultérieures.")
fr("D201-9", "Code rural et de la pêche maritime", "art. D. 201-9 (contenu de l'information)", "LEGIARTI000026117044", r, "Les communications prévues à l'article L. 201-7 doivent", "R. 202-21-2.")
fr("D201-7", "Code rural et de la pêche maritime", "art. D. 201-7 (préfet compétent)", "LEGIARTI000052420609", r, "L'autorité administrative destinataire des informations mentionnées aux premier", "de l'activité en cause")
fr("L205-7-1", "Code rural et de la pêche maritime", "art. L. 205-7-1 (état chiffré, RappelConso)", "LEGIARTI000037549942", r, "Lorsque des mesures de retrait ou de rappel sont mises en oeuvre, les exploitants", "l'article L. 205-1.")
fr("R231-1", "Code rural et de la pêche maritime", "art. R. 231-1 (qui informe)", "LEGIARTI000044909827", r, "En application des articles 19 et 20 du règlement 178/2002", "y compris les matières premières.")
fr("L423-3", "Code de la consommation", "art. L. 423-3 (déclaration des rappels)", "LEGIARTI000049464034", k, "Sans préjudice des mesures d'information des consommateurs", "par l'administration.")
fr("L521-7", "Code de la consommation", "art. L. 521-7 (mesures administratives)", "LEGIARTI000032224955", k, "S'il est établi que des produits ne sont pas conformes", "le rappel et la destruction.")
fr("L521-10", "Code de la consommation", "art. L. 521-10 (mise en conformité)", "LEGIARTI000032224949", k, "Lorsqu'il est constaté que tout ou partie des produits", "dans un délai qu'ils fixent.")
fr("L452-5", "Code de la consommation", "art. L. 452-5 (défaut de retrait ou de rappel)", "LEGIARTI000037556798", k, "Le fait, pour un exploitant, de ne pas mettre en oeuvre", "178/2002")
fr("R412-34", "Code de la consommation", "art. R. 412-34 (LMR sanctionnées)", "LEGIARTI000032807932", k, "les dispositions des articles 2 à 5 et 18 à 20 du règlement (CE) n° 396/2005", "pour animaux")
fr("R451-1", "Code de la consommation", "art. R. 451-1 (contravention de 5e classe)", "LEGIARTI000032808072", k, "Les infractions aux dispositions des décrets", "de la 5e classe.")
D = "Instructions DGAL"; bo = "https://info.agriculture.gouv.fr/boagri/instruction-"
lk("dgal118-U", D, "DGAL/SDSSA/2025-118", "§ 7 (incertitude en autocontrôle)", bo + "2025-118", "En autocontrôle, 50 % d'incertitude peuvent être déduits, sauf substance sans seuil de toxicité, substance sans valeur toxicologique de référence, ou teneur brute conduisant à dépasser cette valeur.", acts=["DGAL/SDSSA/2025-118"])
lk("dgal118-R", D, "DGAL/SDSSA/2025-118", "§ 7-2 et 8 (danger présumé)", bo + "2025-118", "En autocontrôle, tout dépassement de LMR est par défaut considéré comme dangereux et notifié en alerte si le produit n'est plus sous contrôle direct. Une analyse de risque peut le requalifier en simple non-conformité, avec retrait simple.", acts=["DGAL/SDSSA/2025-118"])
lk("dgal118-PF", D, "DGAL/SDSSA/2025-118", "§ 4 (transformé, composite)", bo + "2025-118", "Le facteur de transformation est établi et justifié par l'exploitant (analyses, littérature). Pour un produit composite, la limite est la somme des LMR pondérées par la part de chaque ingrédient, si chacun a une LMR.", acts=["DGAL/SDSSA/2025-118"])
lk("dgal780", D, "DGAL/SDEIGIR/2026-780", "campagne 2027, § 4 (statuts)", bo + "2026-780/telechargement", "Statuts : non conforme, non satisfaisant (transformé sans facteur), à surveiller (dépassement levé par l'incertitude, risque aigu à évaluer), à suivre (substance non autorisée sous la LMR).", acts=["DGAL/SDEIGIR/2026-780"])
lk("dgal14", D, "DGAL/SDSSA/2023-14", "délais de notification", bo + "2023-14", "Alerte : transmission dans le jour ouvré suivant la connaissance de la non-conformité. Hors alerte : quatre jours ouvrés au plus pour les premiers éléments. Informer ne suspend pas les mesures.", acts=["DGAL/SDSSA/2023-14"])
lk("demarche", "Démarches", "Déclarer une alerte ou une non-conformité sanitaire", "Cerfa n° 16243*01", "https://mesdemarches.agriculture.gouv.fr/alimentation/declarer-une-alerte-ou-une-non-conformite-sanitaire/", "Formulaire et adresses des DDPP et DDETSPP.")
lk("alertes", "Démarches", "Système d'alerte alimentaire", "ministère de l'Agriculture", "https://agriculture.gouv.fr/comment-fonctionne-le-systeme-dalerte-alimentaire", "Fonctionnement du dispositif et guide d'aide à la gestion des alertes d'origine alimentaire.")
lk("rappelconso", "Démarches", "RappelConso", "publication des rappels", "https://rappel.conso.gouv.fr/", "Site officiel des rappels. Les professionnels y déclarent leurs rappels.")
lk("rasff", "Démarches", "RASFF Window", "Commission européenne", "https://webgate.ec.europa.eu/rasff-window/screen/search", "Notifications européennes publiées. La notification RASFF est faite par l'autorité, pas par l'exploitant.")
lk("echa", "Démarches", "ECHA, classification et étiquetage", "substances CMR", "https://echa.europa.eu/fr/information-on-chemicals/cl-inventory-database", "Pour vérifier la classification cancérogène, mutagène ou reprotoxique d'une substance.")
lk("bfr", "Démarches", "BfR, base européenne des facteurs de transformation", "facteurs publiés", "https://zenodo.org/records/1488653", "Base de facteurs de transformation établie pour l'EFSA. À confronter à votre procédé réel (en anglais).")
P = "Référentiels privés"
lk("ifs-59", P, "IFS Food v8", "5.9 et 1.2.6 (rappel, information de l'organisme)", "https://www.ifs-certification.com/en/ifs-portfolio/standards/food-standard", "Procédure de retrait et rappel testée chaque année ; organisme de certification informé sous 3 jours ouvrés en cas de rappel ou de décision des autorités.", mode="prive")
lk("ifs-510", P, "IFS Food v8", "5.10 et 5.11 (produits non conformes, actions correctives)", "https://www.ifs-certification.com/en/ifs-portfolio/standards/food-standard", "Identification, isolement, décision par une personne habilitée, analyse des causes, actions correctives et preuve d'efficacité.", mode="prive")
lk("brc", P, "BRCGS Food Safety Issue 9", "3.7, 3.8 et 3.11", "https://www.brcgs.com/", "Actions correctives et cause racine, maîtrise du produit non conforme, incidents et rappels ; organisme de certification informé sous 3 jours ouvrés.", mode="prive")
for x in R: x["checked"] = DAY
ids = [x["id"] for x in R]; assert len(ids) == len(set(ids))
Path(__file__).with_name("sources.json").write_text(json.dumps(R, ensure_ascii=False, indent=1), encoding="utf-8")
print(len(R), "sources", sum("para" not in x for x in R), "extraits mot pour mot")
