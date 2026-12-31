"""Offline compiler for Nobody Said That. Requires a cached harvest snapshot."""
import argparse
import csv
import gzip
import json
import re
import unicodedata
from fractions import Fraction

from catalog import AWARDS, LANGS, UN
from harvest import CACHE, DEFAULT, HERE, groups, read
from serbian import SR
from themes import rows as curated

LETTERS = dict(zip("абвгдђежзијклљмнњопрстћуфхцчџш",
                   "a b v g d đ e ž z i j k l lj m n nj o p r s t ć u f h c č dž š".split()))
CYRILLIC = {v: k for k, v in LETTERS.items()}
MIN_DAYS = 21


def latin(s):
    return "".join(LETTERS.get(c.lower(), c).capitalize() if c.isupper()
                   else LETTERS.get(c, c) for c in s)


def cyrillic(s):
    def convert(m):
        word = m[0]
        result = CYRILLIC[word.lower()]
        return result.upper() if word[0].isupper() else result
    return re.sub(r"dž|lj|nj|[abcčćdđefghijklmnoprsštuvzž]", convert, s, flags=re.I)


def norm(s):
    # Collision key for the data check. No in-game matching behavior is implied.
    s = latin(s).casefold().replace("đ", "dj").replace("ı", "i")
    return "".join(c for c in unicodedata.normalize("NFKD", s) if c.isalnum())


def strip_note(s):
    return re.sub(r"\s+\([^()]+\)$", "", s).strip()


def short_place(s):
    return re.sub(r"(?i)^(?:Canton of |Kanton |Prefektura |Префектура |Кантон )|"
                  r"(?: Prefecture| Province|, prefektura|, grad|, Kostarika|, Sejšeli|, Idaho)$", "", s)


# Ordinary local names and unambiguous names for use at phone size.
DISPLAY = {
    "Q148": dict(en="China", hr="Kina"),
    "Q27": dict(en="Ireland", sr="Ирска"),
    "Q55": dict(en="Netherlands", bs="Nizozemska", hr="Nizozemska", sr="Холандија"),
    "Q702": dict(en="Micronesia", bs="Mikronezija"),
    "Q31026": dict(en="Yaren"),
    "Q29445": dict(en="Juneau", bs="Juneau", hr="Juneau"),
    "Q3787": dict(bs="Abuja", hr="Abuja"),
    "Q232873": dict(sr="Рене Касен"),
    "Q238731": dict.fromkeys(("en", "bs", "hr"), "Paul d’Estournelles de Constant"),
    "Q273219": dict(hr="António Egas Moniz"),
    "Q76613": dict(sr="Ханс фон Ојлер-Хелпин"),
    "Q211856": dict.fromkeys(("en", "bs", "hr"), "Philip Noel-Baker"),
}
EXTRAS = {
    "Q30": "USA|United States of America|US|SAD|САД|America|Amerika",
    "Q145": "UK|United Kingdom|Ujedinjeno Kraljevstvo|Velika Britanija|Britain",
    "Q225": "BiH|Bosna|Bosnia|Bosna i Hercegovina|Bosnia-Herzegovina",
    "Q55": "Holandija|Holland|Nizozemska|The Netherlands|Kingdom of the Netherlands",
    "Q148": "China|PRC|Kina", "Q213": "Czechia|Czech Republic|Češka",
    "Q183": "Njemačka|Nemačka|Deutschland", "Q38": "Italija|Italia",
    "Q142": "France|Francuska", "Q159": "Russia|Russian Federation|Rusija",
    "Q974": "DR Congo|DRC|DR Kongo|Congo-Kinshasa",
    "Q971": "Congo-Brazzaville|Kongo Brazavil|Republic of Congo",
    "Q878": "UAE|Ujedinjeni Arapski Emirati", "Q1008": "Ivory Coast|Côte d’Ivoire",
    "Q43": "Turkey|Türkiye|Turska",
    "Q61": "Washington DC|Washington|DC", "Q64": "Berlin",
    "Q84": "London", "Q1741": "Vienna|Wien|Beč", "Q90": "Paris|Pariz",
    "Q778": "Bahamas", "Q1005": "Gambia", "Q1011": "Cabo Verde", "Q574": "East Timor",
    "Q1899": "Kiev|Kyiv|Kijev", "Q131233": "Tarawa", "Q37400": "Nay Pyi Taw",
    "Q36262": "Saint John's", "Q663": "Aluminum", "Q682": "Sulphur",
    "Q1108": "Cesium", "Q743": "Wolfram", "Q17293": "Dalai Lama|Dalaj Lama",
    "Q8027": "MLK|Martin Luther King",
}
# Never accept a bare ambiguous nationality, political title or surname.
BLOCK = {"congo", "kongo", "korea", "koreja", "president", "presidentofthestates",
         "thepresident", "potus", "bush", "roosevelt", "adams", "johnson"}


def cross_check(root, membership):
    official = read(root / "nobel.gz")["laureates"]
    # Two retired QIDs in Nobel's cross-reference table. Same people.
    redirect = {"Q122921025": "Q57020342", "Q136445350": "Q114564137"}
    for name, award in zip(AWARDS, ("Physics", "Chemistry", "Physiology or Medicine",
                                   "Literature", "Peace", "Economic Sciences")):
        ids = {v["wikidata"]["id"] for v in official if "gender" in v
               and any(p["category"]["en"] == award for p in v["nobelPrizes"])}
        delta = {redirect.get(q, q) for q in ids} ^ membership[name]
        if delta:
            raise ValueError(f"{name} differs from official roster: {sorted(delta)}")
    data = read(root / "lists.gz")
    mapping = {item["item"]: item["imdb"] for item in data["academy"]}
    mapping.setdefault("Q312364", "nm0628955")  # 57th ceremony, The Killing Fields
    with gzip.open(root / "oscar-source.tsv.gz", "rt", encoding="utf8") as f:
        wins = [v for v in csv.DictReader(f, delimiter="\t") if v["Winner"] == "True"]
    for key, kind in (("actor", "ACTOR IN A LEADING ROLE"),
                      ("actress", "ACTRESS IN A LEADING ROLE"),
                      ("support_actor", "ACTOR IN A SUPPORTING ROLE"),
                      ("support_actress", "ACTRESS IN A SUPPORTING ROLE"),
                      ("direction", "DIRECTING")):
        people = {x: v["Nominees"] for v in wins if v["CanonicalCategory"].startswith(kind)
                  for x in v["NomineeIds"].split("|")}
        found = {mapping.get(q): q for q in membership[key]}
        if found.keys() != people.keys():
            missing = [people[x] for x in people.keys() - found.keys()]
            extra = [found[x] for x in found.keys() - people.keys()]
            raise ValueError(f"{key} vs Academy record: add {missing}, remove {extra}")


def display(qid, item, selection, is_person):
    labels, links = item["labels"], item["pages"]
    result, fields = {}, {}
    for lang in LANGS:
        if qid in selection:
            article, translations, _ = selection[qid]
            chosen = strip_note(article) if lang == "en" else translations[lang]
        else:
            chosen = DISPLAY.get(qid, {}).get(lang)
        if lang == "sr" and qid in SR:
            chosen = SR[qid]
        if chosen:
            source = "editorial"
        elif lang in labels:
            chosen, source = labels[lang], "wd"
        elif lang in links:
            chosen, source = links[lang], "title"
        elif lang == "sr":
            raise ValueError(f"Serbian transcription needed for {qid}")
        else:
            # Only names of people or places are eligible for this fallback.
            candidates = ["en"] if is_person else (["hr", "en"] if lang == "bs" else ["bs", "en"])
            for key in candidates:
                if key in labels or key in links:
                    chosen, source = labels.get(key) or links[key], "name:" + key
                    break
        if chosen == labels.get(lang):
            source = "wd"
        elif chosen == links.get(lang):
            source = "title"
        raw = chosen
        chosen = strip_note(chosen)
        if not is_person and qid not in selection:
            chosen = short_place(chosen)
        if lang == "sr":
            chosen = cyrillic(chosen)
        if chosen != raw:
            source += ":adapted"
        result[lang] = chosen
        fields[lang] = source
    return result, fields


def variants(qid, item, names, selection, symbols, person):
    """Yield only intentional variants. Wikidata aliases can include noise or titles."""
    labels, links = item["labels"], item["pages"]
    direct = [a for lang in LANGS for a in item["aliases"].get(lang, [])]
    wd = {norm(a): a for a in direct}
    if qid in selection:
        forms = selection[qid][2]
    else:
        forms = EXTRAS.get(qid, "").split("|")
    for form in forms:
        if form:
            yield form, "w" if form in direct else "e"
    if qid in symbols:
        yield symbols[qid], "s"
    yield latin(names["sr"]), "t"
    if qid in selection:
        if qid == "Q193666":
            return  # One local label refers to another instrument.
        if any(names["en"] == links.get(l) for l in LANGS):
            for form in [labels.get("en", "")]:
                if len(form) > 3:
                    yield form, "l"
        return
    for lang in LANGS:
        for source, tag in ((labels, "l"), (links, "p")):
            form = strip_note(source.get(lang, ""))
            if not form:
                continue
            if re.search(", ", form) and not person and form != "Washington, D.C.":
                form = form.split(", ")[0]
            if len(form) < 52:
                yield form, tag
            if person:
                parts = [w for w in form.split() if not re.fullmatch(r"(?:Jr\.?|Sr\.?|III|II|[A-ZА-Я]\.?)", w)]
                if len(parts) > 1:
                    if len(parts) > 2:
                        yield parts[0] + " " + parts[-1].rstrip(","), "d"
                    surname = parts[-1].strip(",.")
                    if len(surname) >= 3 and surname[0].isupper():
                        yield surname, "d"
            else:
                short = re.sub(r"(?i) (county|županija|жупанија|vojvodstvo|војводство|voivodeship)$", "", form)
                if short != form:
                    yield short, "d"
    # Require a common name token, or the same surname with fuller given names.
    sources = [norm(n) for n in names.values()]
    family = {norm(n.split()[-1]) for n in names.values() if len(n.split()) >= 2}
    for n, form in sorted(wd.items()):
        if not 4 <= len(n) <= 38 or not re.fullmatch(r"[\w .'’–-]+", form) or any(c.isdigit() for c in form):
            continue
        if person:
            keep = norm(form.split()[-1]) in family and norm(form.split()[0]) in {
                norm(x.split()[0]) for x in names.values()}
        else:
            keep = any(len(v) >= 4 and len(n) > len(v) and n.endswith(v) for v in sources)
        if keep and n not in sources and n not in ("islamicrepublicofthegambia", "dcwashington"):
            yield form, "w"


def collect_aliases(ids, possible, names):
    owners = {}
    assigned = {}
    for qid in ids:
        for name in names[qid].values():
            key = norm(name)
            if key in assigned and assigned[key] != qid:
                raise ValueError(f"Ambiguous canonical form {name}: {qid}, {assigned[key]}")
            assigned[key] = qid
        for name, _ in possible[qid]:
            owners.setdefault(norm(name), set()).add(qid)
    result, tags = {}, {}
    for qid in ids:
        forms, why = {}, []
        canon = {s.casefold() for s in names[qid].values()}
        for name, tag in possible[qid]:
            key = norm(name)
            if (not key or key in forms or key in BLOCK or name.casefold() in canon
                    or assigned.get(key, qid) != qid or len(owners[key]) > 1):
                continue
            if key in assigned and tag not in ("t", "e"):
                continue
            forms[key] = name
            why.append(tag)
        result[qid] = list(forms.values())
        tags[qid] = "".join(why)
    return result, tags


def ranks(ids, traffic):
    """Tied midrank among same-language observations. Missing days are not zero."""
    values, codes = {}, {}
    for i, lang in enumerate(LANGS):
        # Fractions preserve exact ties for different observation counts.
        raw = {q: Fraction(traffic[q]["sum"][i], traffic[q]["days"][i])
               for q in ids if traffic[q]["days"][i] >= MIN_DAYS}
        order = sorted(raw.values())
        values[lang], codes[lang] = {}, {}
        for q in ids:
            if q in raw and len(raw) >= 2:
                a = raw[q]
                less = order.index(a)
                values[lang][q] = round((less + order.count(a) / 2) / len(order), 6)
                codes[lang][q] = "L" if traffic[q]["days"][i] == 28 else "P"
            else:
                values[lang][q], codes[lang][q] = 0.5, "N"
    for q in ids:
        for lang in LANGS:
            if codes[lang][q] == "N" and codes["en"][q] in ("P", "L"):
                values[lang][q], codes[lang][q] = values["en"][q], "E"
    return values, codes


def compile_data(root):
    membership, entities = groups(root), read(root / "entities.gz")
    cross_check(root, membership)
    if len(UN) != 193 or len(set(UN)) != 193:
        raise ValueError("Unexpected UN roster")
    index = read(root / "titles.gz")
    choices = {index[entry]: (entry, labels, accept) for _, entry, labels, accept in curated()}
    if len(choices) != len(list(curated())):
        raise ValueError("A curated title is missing or duplicated")
    people = set.union(*(membership[k] for k in (*AWARDS, "presidents")))
    symbols = {x["item"]: x["symbol"] for x in read(root / "lists.gz")["elements"]}
    views = {l: read(root / (l + ".gz")) for l in LANGS}
    everything = sorted(set.union(*membership.values()), key=lambda q: int(q[1:]))
    traffic, names, candidates = {}, {}, {}
    for qid in everything:
        item = entities[qid]
        names[qid], sources = display(qid, item, choices, qid in people)
        candidates[qid] = list(variants(qid, item, names[qid], choices, symbols, qid in people))
        part = dict(rev=item["rev"], field=list(sources.values()),
                    page=[item["pages"].get(l) for l in LANGS], sum=[], days=[])
        for lang in LANGS:
            if lang in item["pages"] and qid not in views[lang]:
                raise ValueError(f"Run harvest.py views for {lang} {qid}")
            data = views[lang].get(qid)
            days = [n for n in (data or []) if n is not None]
            part["days"].append(len(days))
            part["sum"].append(sum(days) if days else None)
        traffic[qid] = part
    prompts, reference = [], {}
    with (HERE / "questions.tsv").open(encoding="utf8") as f:
        for row in csv.DictReader(f, delimiter="\t"):
            key = row.pop("id")
            ids = sorted(membership[key], key=lambda q: norm(names[q]["en"]))
            extra, tags = collect_aliases(ids, candidates, names)
            values, codes = ranks(ids, traffic)
            answers, status = [], {}
            for qid in ids:
                answer = dict(qid=qid, **names[qid], prior={l: values[l][qid] for l in LANGS})
                if extra[qid]:
                    answer["aliases"] = extra[qid]
                answers.append(answer)
                status[qid] = ["".join(codes[l][qid] for l in LANGS), tags[qid]]
            reference[key] = status
            prompts.append(dict(id=key, question=row, answers=answers))
    if set(reference) != membership.keys():
        raise ValueError("Questions and membership differ")
    dates = sorted({read(p)["fetched"][:10] for p in (root / "requests").glob("*.gz")})
    return prompts, dict(languages=list(LANGS), retrievedUTC=dates, end=root.name,
                         windowDays=28, minimumDays=MIN_DAYS, items=traffic, lists=reference)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--end", default=DEFAULT)
    parser.add_argument("--check", action="store_true", help="Byte-compare the shipped data without writing")
    args = parser.parse_args()
    prompts, evidence = compile_data(CACHE / args.end)
    for name, data in (("prompts", prompts), ("evidence", evidence)):
        encoded = (json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
        path = HERE / (name + ".json")
        if args.check:
            if path.read_bytes() != encoded:
                raise ValueError(f"Rebuild differs from {path.name}")
        else:
            path.write_bytes(encoded)
        print(path.name, len(encoded), "bytes")
    print("Verified Nobel and Academy rosters. Compiled", len(prompts), "lists and",
          len(evidence["items"]), "unique QIDs.")


if __name__ == "__main__":
    main()
