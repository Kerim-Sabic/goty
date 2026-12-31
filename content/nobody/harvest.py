"""Read-only, serial Wikimedia batch collector. Never part of the game runtime."""
import argparse
from datetime import date, datetime, timedelta, timezone
import gzip
from hashlib import sha256
import json
from pathlib import Path
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from catalog import AFRICA, AWARDS, EU, LANGS, SOUTH, TYPES, UN, queries
from themes import DIRECT, rows as curated

HERE = Path(__file__).resolve().parent
CACHE = HERE.parents[1] / ".cache" / "nobody"
DEFAULT = "2026-12-28"  # Last included UTC date. PageViewInfo has a rolling window.
UA = "WitlandsContent/1.0 (https://github.com/Kerim-Sabic/goty; offline game content)"


def read(path):
    with gzip.open(path, "rt", encoding="utf8") as f:
        return json.load(f)


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    encoded = gzip.compress(blob, mtime=0)
    if path.is_file() and path.read_bytes() == encoded:
        return
    pending = path.with_suffix(path.suffix + ".next")
    pending.write_bytes(encoded)
    pending.replace(path)


class Fetch:
    def __init__(self, end):
        self.root = CACHE / end.isoformat()
        self.days = [(end - timedelta(days=i)).isoformat() for i in reversed(range(28))]
        self.clock = 0
        self.calls = 0

    def get(self, host, **params):
        if host == "sparql":
            base = "https://query.wikidata.org/sparql?"
        else:
            base = "https://" + host + "/w/api.php?"
            params.update(formatversion=2, maxlag=5)
        url = base + urlencode(dict(format="json", **params))
        cache = self.root / "requests" / (sha256(url.encode()).hexdigest() + ".gz")
        if cache.exists():
            return read(cache)["response"]
        for attempt in range(4):
            # At most one request in flight. Pace bursts, honour server backpressure.
            delay = self.clock - time.monotonic()
            if delay > 0:
                time.sleep(delay)
            self.clock = time.monotonic() + 0.55
            try:
                req = Request(url, headers={"User-Agent": UA, "Accept-Encoding": "gzip"})
                with urlopen(req, timeout=75) as f:
                    raw = f.read()
                    if f.headers.get("Content-Encoding") == "gzip":
                        raw = gzip.decompress(raw)
                data = json.loads(raw)
                if not data.get("error"):
                    save(cache, dict(url=url, fetched=datetime.now(timezone.utc).isoformat(), response=data))
                    self.calls += 1
                    return data
                if data["error"]["code"] != "maxlag":
                    raise ValueError(data["error"])
                delay = 6 * (2 ** attempt)
            except HTTPError as e:
                if e.code not in (429, 500, 502, 503, 504) or attempt == 3:
                    raise
                delay = max(5 * (2 ** attempt), int(e.headers.get("Retry-After", "0")))
            except (URLError, TimeoutError) as e:
                if attempt == 3:
                    raise
                delay = 4 * (2 ** attempt)
            print("Pacing retries for", host, delay, flush=True)
            self.clock = time.monotonic() + delay
        raise RuntimeError("Persistent maxlag, retry later")

    def lists(self):
        out = {}
        for name, query in queries():
            rows = self.get("sparql", query=query)["results"]["bindings"]
            records = [{k: v["value"].removeprefix("http://www.wikidata.org/entity/")
                        for k, v in row.items()} for row in rows]
            out[name] = records
            if name in ("regions", "prizes"):
                for title, key in (TYPES if name == "regions" else AWARDS).items():
                    print(title, len({r["item"] for r in records if r["type"] == key}), flush=True)
            else:
                print(name, len({r["item"] for r in records}), len(records), flush=True)
        save(self.root / "lists.gz", out)

    def resolve(self):
        titles = [title for _, title, _, _ in curated()]
        index = {}
        for i in range(0, len(titles), 50):
            chunk = titles[i:i+50]
            data = self.get("en.wikipedia.org", action="query", prop="pageprops",
                            ppprop="wikibase_item|disambiguation", redirects=1,
                            titles="|".join(chunk))["query"]
            redirects = {p["from"]: p["to"] for group in ("normalized", "redirects")
                         for p in data.get(group, [])}
            items = {p["title"]: p.get("pageprops", {}) for p in data["pages"]}
            for title in chunk:
                name = title
                for _ in range(8):
                    if name not in redirects:
                        break
                    name = redirects[name]
                info = items.get(name, {})
                if "disambiguation" in info or "wikibase_item" not in info:
                    print("Unresolved", title, name, flush=True)
                else:
                    index[title] = info["wikibase_item"]
        index.update(DIRECT)
        save(self.root / "titles.gz", index)

    def nobel(self):
        path = self.root / "nobel.gz"
        if not path.exists():
            url = "https://api.nobelprize.org/2.1/laureates?limit=1100"
            with urlopen(Request(url, headers={"User-Agent": UA}), timeout=60) as f:
                save(path, json.load(f))
        data = read(path)
        if len(data["laureates"]) != data["meta"]["count"]:
            raise ValueError("Nobel API pagination changed. Check the official list.")

    def academy(self):
        path = self.root / "oscar-source.tsv.gz"
        if not path.exists():
            url = "https://raw.githubusercontent.com/DLu/oscar_data/main/oscars.csv"
            with urlopen(Request(url, headers={"User-Agent": UA}), timeout=60) as f:
                path.write_bytes(gzip.compress(f.read(), mtime=0))

    def entities(self, ids):
        path = self.root / "entities.gz"
        entities = read(path) if path.exists() else {}
        todo = sorted(ids - entities.keys(), key=lambda q: int(q[1:]))
        for i in range(0, len(todo), 50):
            group = todo[i:i+50]
            data = self.get("www.wikidata.org", action="wbgetentities", ids="|".join(group),
                            props="info|labels|aliases|sitelinks", languages="en|bs|hr|sr|sr-ec",
                            sitefilter="enwiki|bswiki|hrwiki|srwiki")["entities"]
            if set(group) != set(data):
                raise ValueError("Missing ID in batch")
            for q, e in data.items():
                label = {k: v["value"] for k, v in e["labels"].items()} if e["labels"] else {}
                aliases = {k: [x["value"] for x in v] for k, v in e["aliases"].items()} if e["aliases"] else {}
                links = {k[:-4]: v["title"] for k, v in e["sitelinks"].items()} if e["sitelinks"] else {}
                entities[q] = dict(rev=e["lastrevid"], labels=label, aliases=aliases, pages=links)
            if i % 500 == 0:
                print("entities", i+len(group), "/", len(todo), flush=True)
                save(path, entities)
        save(path, entities)
        for lang in LANGS:
            print(lang, "labels", sum(lang in entities[q]["labels"] for q in ids),
                  "pages", sum(lang in entities[q]["pages"] for q in ids), "/", len(ids), flush=True)
        return entities


    def views(self, ids, entities, langs=LANGS):
        for lang in langs:
            dest = self.root / (lang + ".gz")
            done = {}
            # Continuation pages can omit pageprops even when delivering views.
            # Recombine by page ID before testing QIDs, also on offline rebuild.
            page_to_qid, series = {}, {}
            for path in (self.root / "requests").glob("*.gz"):
                req = read(path)
                if not req["url"].startswith(f"https://{lang}.wikipedia.org/") or "pageviews" not in req["url"]:
                    continue
                for page in req["response"]["query"]["pages"]:
                    if "pageid" not in page:
                        continue
                    if "wikibase_item" in page.get("pageprops", {}):
                        page_to_qid[page["pageid"]] = page["pageprops"]["wikibase_item"]
                    if "pageviews" in page and set(self.days) <= page["pageviews"].keys():
                        series[page["pageid"]] = [page["pageviews"][d] for d in self.days]
            for key in page_to_qid.keys() & series.keys():
                done[page_to_qid[key]] = series[key]
            pages = {q: entities[q]["pages"][lang] for q in ids if lang in entities[q]["pages"]}
            todo = sorted(pages.keys() - done.keys(), key=lambda q: int(q[1:]))
            for i in range(0, len(todo), 50):
                chunk = todo[i:i+50]
                titles = "|".join(pages[q] for q in chunk)
                options = {}
                results = {}
                while True:
                    batch = self.get(lang + ".wikipedia.org", action="query", prop="pageviews|pageprops",
                                     ppprop="wikibase_item", pvipdays=60, titles=titles, **options)
                    for page in batch["query"]["pages"]:
                        if "wikibase_item" in page.get("pageprops", {}):
                            page_to_qid[page["pageid"]] = page["pageprops"]["wikibase_item"]
                        q = page_to_qid.get(page.get("pageid"))
                        if q not in chunk or "pageviews" not in page:
                            continue
                        pv = page["pageviews"]
                        if not set(self.days) <= pv.keys():
                            raise ValueError("Use a recent --end or rebuild from a complete cached snapshot")
                        results[q] = [pv[d] for d in self.days]
                    if "continue" not in batch:
                        break
                    options = batch["continue"]
                done.update({q: results.get(q) for q in chunk})
                if i % 500 == 0:
                    print(lang, "pages", i + len(chunk), "/", len(todo), flush=True)
                    save(dest, done)
            save(dest, done)
            print(lang, "28 complete days", sum(done.get(q) is not None and None not in done[q] for q in pages),
                  "/", len(pages), flush=True)


def groups(root):
    rows = read(root / "lists.gz")
    result = {"countries": set(), "capitals": set(), "eu": set(), "africa": set(),
              "south_america": set(), "state_capitals": set(), "eu_capitals": set()}
    for r in rows["countries"]:
        if r["item"] == "Q644636":  # Cyprus, same code as the UN member.
            continue
        result["countries"].add(r["item"])
        if "cap" in r:
            result["capitals"].add(r["cap"])
        for codes, key in ((EU, "eu"), (SOUTH, "south_america"), (AFRICA, "africa")):
            if r["code"] in codes:
                result[key].add(r["item"])
                if key == "eu":
                    result["eu_capitals"].add(r["cap"])
    for name, key in {**TYPES, **AWARDS}.items():
        bag = rows["regions" if name in TYPES else "prizes"]
        result[name] = {r["item"] for r in bag if r["type"] == key}
    for r in rows["regions"]:
        if r["type"] == TYPES["states"] and "cap" in r:
            result["state_capitals"].add(r["cap"])
    for name in ("elements", "presidents", "constellations"):
        result[name] = {r["item"] for r in rows[name]}
    # Manual scope corrections. These keep verified entities in play even if a
    # Wikidata category or article is attached to a second item. See README.
    for key, old, new in (("countries", "Q29999", "Q55"), ("eu", "Q29999", "Q55"),
                          ("spain", "Q107356467", "Q5765"),
                          ("capitals", "Q131546626", "Q3274")):
        result[key].discard(old)
        result[key].add(new)
    result["constellations"].add("Q10584")
    result["literature"].add("Q44107")
    result["support_actor"].add("Q312364")
    result["actress"].discard("Q116730545")
    result["direction"].discard("Q136309992")
    titles = read(root / "titles.gz")
    for name, title, _, _ in curated():
        if title in titles:
            result.setdefault(name, set()).add(titles[title])
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--end", default=DEFAULT, type=date.fromisoformat)
    parser.add_argument("phase", choices=("lists", "entities", "views", "all"))
    args = parser.parse_args()
    fetch = Fetch(args.end)
    if args.phase in ("lists", "all"):
        fetch.lists()
        fetch.nobel()
        fetch.academy()
        fetch.resolve()
    if args.phase in ("entities", "views", "all"):
        wanted = set.union(*groups(fetch.root).values())
        entities = fetch.entities(wanted)
        if args.phase != "entities":
            fetch.views(wanted, entities)
    print("New batched requests:", fetch.calls)
