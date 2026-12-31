"""Validate the committed JSON, offline, independently of the request cache."""
import argparse
import json
import re
from fractions import Fraction

from build import HERE, LANGS, norm

SIZES = dict(countries=193, eu=27, eu_capitals=27, africa=54, south_america=12,
             states=50, state_capitals=50, germany=16, italy=20, spain=17, switzerland=26,
             japan=47, brazil=26, netherlands=12, poland=16, turkey=81, croatia=20,
             elements=118, constellations=88, months=12, zodiac_animals=12)

# These are validation fixtures, not additional accepted aliases.
SPELLING = [
    ("countries", "Frnace", "transpose", "Q142"),
    ("countries", "Hrvtska", "delete", "Q224"),
    ("capitals", "Сарајевоо", "insert", "Q11194"),
    ("kitchen", "Žlisa", "substitute", "Q81895"),
    ("countries", "Španjolska", "exact", "Q29"),
    ("countries", "Spanjolska", "fold", "Q29"),
    ("countries", "Nemačka", "fold", "Q183"),
    ("countries", "Iran", "exact", "Q794"),
    ("countries", "Iraq", "exact", "Q796"),
    ("countries", "Ira", "ambiguous", None),
    ("presidents", "Bush", "ambiguous", None),
    ("countries", "Congo", "ambiguous", None),
    ("flightless", "Kakapo", "fold", "Q179959"),
    ("flightless", "Noj", "exact", "Q17592"),
    ("flightless", "Ostrich", "exact", "Q17592"),
    ("flightless", "Somalijski noj", "exact", "Q1988064"),
    ("flightless", "царски пингвин", "fold", "Q9147"),
    ("instruments", "Guitar", "exact", "Q6607"),
    ("elements", "O", "exact", "Q629"),
    ("kitchen", "Kasika", "fold", "Q81895"),
]


def require(test, clue):
    if not test:
        raise ValueError(clue)


def read_json(name):
    return json.loads((HERE / name).read_text(encoding="utf8"))


def words(answer):
    return [answer[l] for l in LANGS] + answer.get("aliases", [])


def check_spelling(lookups):
    fixtures = []
    for group, text, mode, qid in SPELLING:
        lower = norm(text)
        lookup = lookups[group]
        if mode in ("exact", "fold", "ambiguous"):
            require(lookup.get(lower) == qid, (group, text, mode))
        else:
            # Confirm the sample error is one edit from the stated QID only.
            near = set()
            for term, owner in lookup.items():
                a, b = sorted((lower, term), key=len)
                if len(a) + 1 == len(b) and any(a == b[:i] + b[i+1:] for i in range(len(b))):
                    near.add(owner)
                if len(a) == len(b) and (sum(x != y for x, y in zip(a, b)) == 1 or
                        any(b == a[:i] + a[i+1] + a[i] + a[i+2:] for i in range(len(a) - 1))):
                    near.add(owner)
            require(near == {qid} and lower not in lookup, (group, text, near))
        fixtures.append(dict(id=group, text=text, kind=mode, qid=qid))
    return fixtures


def check():
    prompts = read_json("prompts.json")
    audit = read_json("evidence.json")
    records = audit["items"]
    require(len(prompts) >= 18 and len(records) >= 2000, "bank size")
    require(tuple(audit["languages"]) == LANGS, "language order")
    require(audit["windowDays"] == 28 and audit["minimumDays"] == 21, "window")
    used, index, sources, aliases = set(), {}, {}, 0
    for q, item in records.items():
        require(re.fullmatch("Q[1-9][0-9]*", q) and item["rev"] > 0, q)
        require(all(len(item[k]) == 4 for k in ("field", "page", "sum", "days")), q)
        for f, page, total, days in zip(item["field"], item["page"], item["sum"], item["days"]):
            require(f and 0 <= days <= 28, q)
            require((days == 0 and total is None) or
                    (days > 0 and page and type(total) is int and total >= 0), q)
    for prompt in prompts:
        key, answers = prompt["id"], prompt["answers"]
        require(set(prompt) == {"id", "question", "answers"} and key not in index, key)
        require(set(prompt["question"]) == set(LANGS) and all(prompt["question"].values()), key)
        require(not re.search("[a-zA-Z]", prompt["question"]["sr"]), key)
        require(len(answers) >= 12 and SIZES.get(key, len(answers)) == len(answers), key)
        members = {a["qid"] for a in answers}
        require(len(members) == len(answers) and members == audit["lists"][key].keys(), key)
        used |= members
        lookup = index[key] = {}
        for a in answers:
            q = a["qid"]
            status, tags = audit["lists"][key][q]
            expected = {"qid", "prior", *LANGS}
            require(set(a) in (expected, expected | {"aliases"}), q)
            require(set(a["prior"]) == set(LANGS) and len(status) == 4, q)
            require(len(tags) == len(a.get("aliases", [])) and not set(tags) - set("welpdst"), q)
            aliases += len(tags)
            require(re.search("[А-Яа-яЉЊЏЈЂЋљњџјђћ]", a["sr"]) and
                    all(not c.isalpha() or 0x400 <= ord(c) <= 0x4ff for c in a["sr"]), (q, a["sr"]))
            for term in words(a):
                form = norm(term)
                require(form and term == term.strip() and "\ufffd" not in term, (q, term))
                require(lookup.setdefault(form, q) == q, (key, q, term, lookup[form]))
        for i, lang in enumerate(LANGS):
            daily = {q: Fraction(records[q]["sum"][i], records[q]["days"][i])
                     for q in members if records[q]["days"][i] >= 21}
            for a in answers:
                q, value = a["qid"], a["prior"][lang]
                status = audit["lists"][key][q][0][i]
                require(type(value) in (int, float) and 0 <= value <= 1, (key, q, value))
                if q in daily and len(daily) > 1:
                    # Pairwise ties have half weight. Recompute independently from sums.
                    s = sum((v < daily[q]) + (v == daily[q]) * .5 for v in daily.values())
                    expected = round(s / len(daily), 6)
                    code = "L" if records[q]["days"][i] == 28 else "P"
                elif audit["lists"][key][q][0][0] in "LP":
                    expected, code = a["prior"]["en"], "E"
                else:
                    expected, code = .5, "N"
                require(value == expected and status == code, (key, q, lang, value, expected))
                bucket = sources.setdefault(lang, dict.fromkeys("LPEN", 0))
                bucket[code] += 1
    require(used == records.keys() and index.keys() == audit["lists"].keys(), "orphan records")
    require(set(SIZES) <= index.keys(), "missing list")
    # Show five low-ranked picks from different lists. Require local measurements
    # in all four languages. No survey, guesses, rarity odds or universal claims.
    picks = []
    for key in ("countries", "capitals", "states", "elements", "constellations",
                "eu", "presidents", "instruments", "state_capitals"):
        entries = next(p for p in prompts if p["id"] == key)["answers"]
        valid = [a for a in entries if audit["lists"][key][a["qid"]][0] == "LLLL"
                 and a["qid"] not in {p["qid"] for p in picks} and max(a["prior"].values()) <= .25]
        if valid:
            winner = min(valid, key=lambda a: (max(a["prior"].values()), a["qid"]))
            q = winner["qid"]
            picks.append(dict(id=key, qid=q, names={l: winner[l] for l in LANGS},
                              prior=winner["prior"], views=dict(zip(LANGS, records[q]["sum"]))))
        if len(picks) == 5:
            break
    require(len(picks) == 5, ("Insufficient complete rare examples", picks))
    examples = dict(end=audit["end"], days=28, picks=picks, spelling=check_spelling(index))
    print(f"{len(prompts)} lists, {sum(len(p['answers']) for p in prompts)} memberships, "
          f"{len(used)} distinct QIDs, {aliases} aliases, 0 ambiguous keys.")
    print("Priors checked by pairwise rank:", sources)
    print("Five low-view examples:", ", ".join(p["names"]["en"] for p in picks))
    print(len(examples["spelling"]), "spelling fixtures passed.")
    return examples


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--examples", action="store_true")
    args = parser.parse_args()
    data = check()
    if args.examples:
        (HERE / "examples.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                                            encoding="utf8", newline="\n")
    else:
        require(data == read_json("examples.json"), "Regenerate examples with --examples")
