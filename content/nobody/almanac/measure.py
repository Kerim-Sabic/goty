"""Audit the candidate roster against a retained aggregate snapshot, offline by default."""
import argparse
from collections import Counter
from datetime import date
from pathlib import Path
import json
import re
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from build import ranks
from harvest import CACHE, LANGS, Fetch, read

END = '2026-12-28'
def roster_of(folder):
    roster = json.loads((folder/'roster.json').read_text(encoding='utf8'))
    ids = {a['qid'] for card in roster for a in card['answers']}
    if not ids or not all(re.fullmatch('Q[1-9][0-9]*', q) for q in ids):
        raise ValueError('roster item ids')
    return roster, ids


def observations(root, ids):
    """Read only the specific articles used by this edition, in en/bs/hr/sr order."""
    items = read(root/'entities.gz')
    pages = {l: read(root/(l+'.gz')) for l in LANGS}
    totals = {}
    for q in sorted(ids, key=lambda x: int(x[1:])):
        row = totals[q] = dict(revision=items[q]['rev'], titles=[], days=[], sum=[])
        for l in LANGS:
            title = items[q]['pages'].get(l)
            if title and q not in pages[l]:
                raise ValueError('unfetched page '+q+' '+l)
            data = pages[l].get(q)
            if data is not None and len(data) != 28:
                raise ValueError('incomplete series')
            actual = [n for n in (data or []) if n is not None]
            row['titles'].append(title)
            row['days'].append(len(actual))
            row['sum'].append(sum(actual) if actual else None)
    return dict(end=END, windowDays=28, languages=list(LANGS), items=totals)


def compile_cards(evidence, roster, ids):
    if (evidence['end'] != END or evidence['windowDays'] != 28 or
            evidence['languages'] != list(LANGS) or set(evidence['items']) != ids):
        raise ValueError('wrong observation snapshot')
    totals = evidence['items']
    for q, row in totals.items():
        if any(len(row[key]) != len(LANGS) for key in ('sum','days','titles')):
            raise ValueError('locale coverage '+q)
        for n, days, title in zip(row['sum'], row['days'], row['titles'], strict=True):
            if type(days) is not int or not 0 <= days <= 28 or (days and
                    (not title or type(n) is not int or n < 0)) or (not days and n is not None):
                raise ValueError('invalid total '+q)
    output = []
    coverage = {lang: Counter() for lang in LANGS}
    for prompt in roster:
        qids = [a['qid'] for a in prompt['answers']]
        values, codes = ranks(qids, totals)
        if any(codes['en'][q] != 'L' for q in qids):
            raise ValueError('incomplete English observation window for '+prompt['id'])
        card = {k:v for k,v in prompt.items() if k not in ('sources','answers')}
        card['answers'] = []
        for a in prompt['answers']:
            q = a['qid']
            for lang in LANGS:
                coverage[lang][codes[lang][q]] += 1
            card['answers'].append({**a, 'prior':{l: values[l][q] for l in LANGS}})
        output.append(card)
    print(len(output),'prompts,',len(ids),'distinct items,',dict(coverage))
    return output


def compare(path, data, create):
    if create and not path.exists():
        with path.open('x', encoding='utf8', newline='\n') as f:
            json.dump(data, f, ensure_ascii=False, separators=(',',':'))
            f.write('\n')
    if json.loads(path.read_text(encoding='utf8')) != data:
        raise ValueError('edition differs: '+path.name)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--cache', type=Path, help='Check against a retained 28-day source directory')
    parser.add_argument('--fetch', action='store_true', help='Allow the existing serial Wikimedia collector')
    parser.add_argument('--create', action='store_true', help='Write missing files only')
    parser.add_argument('--next', action='store_true', help='Audit the separate, unpublished expansion')
    opts = parser.parse_args()
    folder = HERE/'next' if opts.next else HERE
    roster, ids = roster_of(folder)
    if opts.fetch:
        f = Fetch(date.fromisoformat(END))
        f.root = opts.cache or CACHE/('almanac-next' if opts.next else 'almanac')/END
        opts.cache = f.root
        f.views(ids, f.entities(ids))
    evidence = folder/'observations.json'
    snapshot = observations(opts.cache, ids) if opts.cache else json.loads(evidence.read_text(encoding='utf8'))
    cards = compile_cards(snapshot, roster, ids)
    compare(evidence, snapshot, opts.create)
    compare(folder/'cards.json', cards, opts.create)
