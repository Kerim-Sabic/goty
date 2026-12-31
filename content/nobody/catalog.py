"""Witlands' original prompts and the Wikidata relations behind each list."""

LANGS = ("en", "bs", "hr", "sr")
# Explicit roster checked against https://www.un.org/en/about-us/member-states .
# P463 alone can miss members (e.g. Denmark). Resolve via P297 and guard the count.
UN = """
AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ
CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR
GA GB GD GE GH GM GN GQ GR GT GW GY HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI
KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MR MT MU MV
MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PT PW PY QA RO RS RU RW SA SB SC
SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TZ UA UG US UY UZ
VC VE VN VU WS YE ZA ZM ZW
""".split()
EU = "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split()
AFRICA = """DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY
MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW""".split()
SOUTH = "AR BO BR CL CO EC GY PY PE SR UY VE".split()

TYPES = {
    "states": "Q35657", "germany": "Q1221156", "italy": "Q16110",
    "switzerland": "Q23058", "japan": "Q50337", "brazil": "Q20617590",
    "spain": "Q10742", "netherlands": "Q134390", "poland": "Q150093",
    "croatia": "Q57053", "turkey": "Q48336",
}
AWARDS = {
    "physics": "Q38104", "chemistry": "Q44585", "medicine": "Q80061",
    "literature": "Q37922", "peace": "Q35637", "economics": "Q47170",
    "actor": "Q103916", "actress": "Q103618", "support_actor": "Q106291",
    "support_actress": "Q106301", "direction": "Q103360",
}


def queries():
    yield "countries", """SELECT DISTINCT ?item ?code ?cap WHERE {
        VALUES ?code { """ + " ".join(f'"{s}"' for s in UN) + """ }
        ?item wdt:P297 ?code.
        FILTER NOT EXISTS { ?item wdt:P576 ?end }
        OPTIONAL { ?item wdt:P36 ?cap }
    }"""
    yield "regions", """SELECT DISTINCT ?type ?item ?cap WHERE {
        VALUES ?type { """ + " ".join("wd:" + q for q in TYPES.values()) + """ }
        { ?item wdt:P31 ?type } UNION { ?item wdt:P31 wd:Q1710033. BIND(wd:Q16110 AS ?type) }
        UNION { ?item wdt:P31 wd:Q3297051. BIND(wd:Q10742 AS ?type) }
        FILTER NOT EXISTS { ?item wdt:P576 ?end }
        OPTIONAL { ?item wdt:P36 ?cap }
    }"""
    yield "elements", """SELECT DISTINCT ?item ?code ?symbol WHERE {
        ?item wdt:P31 wd:Q11344; wdt:P1086 ?code; wdt:P246 ?symbol.
        FILTER (?code >= 1 && ?code <= 118)
    }"""
    yield "constellations", """SELECT DISTINCT ?item ?code WHERE {
        ?item wdt:P31 wd:Q131403485; wdt:P1813 ?code.
        FILTER (LANG(?code) = "la" && STRLEN(STR(?code)) = 3)
    }"""
    yield "presidents", """SELECT DISTINCT ?item WHERE {
        ?item wdt:P39 wd:Q11696; wdt:P31 wd:Q5.
    }"""
    yield "prizes", """SELECT DISTINCT ?type ?item WHERE {
        VALUES ?type { """ + " ".join("wd:" + q for q in AWARDS.values()) + """ }
        ?item wdt:P166 ?type; wdt:P31 wd:Q5.
    }"""
    yield "academy", """SELECT DISTINCT ?item ?imdb WHERE {
        VALUES ?type { wd:Q103916 wd:Q103618 wd:Q106291 wd:Q106301 wd:Q103360 }
        ?item wdt:P166 ?type; wdt:P31 wd:Q5; wdt:P345 ?imdb.
    }"""
