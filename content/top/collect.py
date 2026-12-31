"""Refresh Top That. Run py -3.12 -B content/top/collect.py from the repo root.
Requests four serial read-only Wikidata batches plus two independent tables.
The dated pageviews come from the existing, checked Nobody snapshot.
"""
import html
import json
from pathlib import Path
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen

HERE=Path(__file__).resolve().parent
CACHE=HERE/'.cache'
SOURCE=HERE.parent/'nobody'
TABLES={p['id']:p['answers'] for p in json.loads((SOURCE/'prompts.json').read_text('utf8'))}
TRAFFIC=json.loads((SOURCE/'evidence.json').read_text('utf8'))
CIAAW='https://ciaaw.org/abridged-atomic-weights.htm'
DOB='https://www.presidentsusa.net/birth.html'
CENSUS='https://www.census.gov/geographies/reference-files/2010/geo/state-area.html'
# Census 2010, total land + water in km². Extracted from the table's third
# column on 31 Dec 2026. Match against Wikidata instead of mixing boundaries.
CENSUS_AREA={
  "Alabama": 135767,
  "Alaska": 1723337,
  "Arizona": 295234,
  "Arkansas": 137732,
  "California": 423967,
  "Colorado": 269601,
  "Connecticut": 14357,
  "Delaware": 6446,
  "Florida": 170312,
  "Georgia": 153910,
  "Hawaii": 28313,
  "Idaho": 216443,
  "Illinois": 149995,
  "Indiana": 94326,
  "Iowa": 145746,
  "Kansas": 213100,
  "Kentucky": 104656,
  "Louisiana": 135659,
  "Maine": 91633,
  "Maryland": 32131,
  "Massachusetts": 27336,
  "Michigan": 250487,
  "Minnesota": 225163,
  "Mississippi": 125438,
  "Missouri": 180540,
  "Montana": 380831,
  "Nebraska": 200330,
  "Nevada": 286380,
  "New Hampshire": 24214,
  "New Jersey": 22591,
  "New Mexico": 314917,
  "New York": 141297,
  "North Carolina": 139391,
  "North Dakota": 183108,
  "Ohio": 116098,
  "Oklahoma": 181037,
  "Oregon": 254799,
  "Pennsylvania": 119280,
  "Rhode Island": 4001,
  "South Carolina": 82933,
  "South Dakota": 199729,
  "Tennessee": 109153,
  "Texas": 695662,
  "Utah": 219882,
  "Vermont": 24906,
  "Virginia": 110787,
  "Washington": 184661,
  "West Virginia": 62756,
  "Wisconsin": 169635,
  "Wyoming": 253335
}
UA='WitlandsContent/1.0 (https://github.com/Kerim-Sabic/goty; offline game content)'


def get(name,url):
    target=CACHE/name
    if not target.is_file():
        with urlopen(Request(url,headers={'User-Agent':UA}),timeout=40) as r:
            raw=r.read()
        target.write_bytes(raw)
    return target.read_bytes().decode('utf8','replace')


def rows(name,url):
    table=[]
    for row in re.findall(r'<tr.*?>(.*?)</tr>',get(name,url),re.S|re.I):
        cells=re.findall(r'<t[hd].*?>(.*?)</t[hd]>',row,re.S|re.I)
        table.append([html.unescape(re.sub('<[^>]*>','',x)).strip() for x in cells])
    return table


def entities(name,fields):
    items=' '.join('wd:'+x['qid'] for x in TABLES[name])
    query='SELECT * WHERE { VALUES ?item { '+items+' } ?item schema:version ?rev . '+fields+' }'
    url='https://query.wikidata.org/sparql?'+urlencode(dict(format='json',query=query))
    data=json.loads(get(name+'.json',url))
    result={}
    for x in data['results']['bindings']:
        row={k:v['value'].split('/')[-1] for k,v in x.items()}
        result.setdefault(row['item'],[]).append(row)
    print(name,len(result),'of',len(TABLES[name]),flush=True)
    return result


def add(family,entry,v,sign,proof):
    record={k:entry[k] for k in ['qid','en','bs','hr','sr']}
    panels[family].append({**record,'value':v,'mark':sign})
    evidence[entry['qid']]=proof


def area():
    info=entities('states','?item wdt:P5086 ?code; p:P2046 ?s. ?s a wikibase:BestRank; psv:P2046 ?v. ?v wikibase:quantityAmount ?x; wikibase:quantityUnit wd:Q712226.')
    for entry in TABLES['states']:
        official=CENSUS_AREA.get(entry['en'])
        if not official:
            continue
        for r in info.get(entry['qid'],[]):
            value=float(r['x'])
            if abs(official-value)/official>.01 or len(r['code'])!=2:
                continue
            add('area',entry,official,r['code'],[int(r['rev']),value])
            break


def mass():
    abridged={}
    for row in rows('atomic.html',CIAAW):
        if len(row)<4 or not row[0].isdigit():
            continue
        m=re.match(r'([0-9.]+)',row[3])
        if m:
            abridged[row[1]]=float(m[1])
    info=entities('elements','?item wdt:P246 ?code; p:P2067 ?s. ?s a wikibase:BestRank; psv:P2067 ?v. ?v wikibase:quantityAmount ?x; wikibase:quantityUnit wd:Q483261.')
    for entry in TABLES['elements']:
        for r in info.get(entry['qid'],[]):
            value=float(r['x'])
            reference=abridged.get(r['code'])
            # Positive masses use half-up, matching the game's Math.round.
            if reference and abs(value-reference)<.08 and int(value+.5)==int(reference+.5):
                add('mass',entry,int(value+.5),r['code'],[int(r['rev']),value,reference])
                break


def birth():
    names=[]
    for row in rows('birth.html',DOB):
        if len(row)>=3 and re.search(r'[12]\d{3}',row[2]):
            names.append((row[0],int(re.search(r'[12]\d{3}',row[2])[0])))
    info=entities('presidents','?item wdt:P569 ?birth.')
    for entry in TABLES['presidents']:
        for r in info.get(entry['qid'],[]):
            year=int(r['birth'][:4])
            surname=entry['en'].split()[-1]
            if not any(surname in name and y==year for name,y in names):
                continue
            add('birth',entry,year,'',[int(r['rev']),r['birth'][:10]])
            break


def views():
    assert TRAFFIC['end']=='2026-12-28' and TRAFFIC['windowDays']==28
    info=entities('countries','?item wdt:P297 ?code.')
    for entry in TABLES['countries']:
        meta=TRAFFIC['items'][entry['qid']]
        props=info.get(entry['qid'],[])
        if not props or meta['days'][0]!=28 or len(props[0]['code'])!=2:
            continue
        add('views',entry,meta['sum'][0],props[0]['code'],[int(props[0]['rev']),meta['page'][0]])


if __name__=='__main__':
    CACHE.mkdir(exist_ok=True)
    panels={k:[] for k in ['area','birth','mass','views']}
    evidence={}
    area()
    mass()
    birth()
    views()
    for key,group in panels.items():
        print(key,len(group),'verified')
        assert len(group)>=32
    for name,data in [('panels',panels),('sources',evidence)]:
        file=HERE/(name+'.json')
        file.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
