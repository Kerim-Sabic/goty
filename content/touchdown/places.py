"""Compile a reviewed CC0 city list, cross-checking each P625 against Natural Earth.
Run py -3.12 content/touchdown/places.py from the checkout. Cache under .cache only.
"""
import json
import math
import re
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

HERE = Path(__file__).resolve().parent
CACHE = HERE.parents[1]/'.cache'/'touchdown'
NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_populated_places.geojson'
API = 'https://www.wikidata.org/w/api.php?'
CITIES = {
    'easy': (
        'Paris|London|Rome|Madrid|New York|San Francisco|Los Angeles|Mexico City|Toronto|'
        'Cairo|Beijing|Tokyo|Sydney|Cape Town|Rio de Janeiro|Buenos Aires|Singapore|'
        'Istanbul|Berlin|Moscow|Athens|Dubai|Mumbai|Chicago|Lima|Stockholm|'
        'Seoul|Lisbon|Bangkok|Miami|Amsterdam|Auckland'
    ),
    'medium': (
        'Sarajevo|Zagreb|Belgrade|Budapest|Vienna|Prague|Havana|Dublin|Oslo|Helsinki|Warsaw|'
        'Johannesburg|Nairobi|Lagos|Dakar|Casablanca|Tunis|Shanghai|New Delhi|Jakarta|'
        'Hanoi|Manila|Hong Kong|Melbourne|Santiago|Bogota|Vancouver|Sao Paulo|'
        'Montevideo|Reykjavik|Kyoto|Taipei'
    ),
    'hard': (
        'Wellington|Quito|La Paz|Caracas|Rabat|Windhoek|Kigali|Antananarivo|Addis Ababa|'
        'Accra|Luanda|Maputo|Abuja|Ulaanbaatar|Kathmandu|Muscat|Colombo|'
        'Astana|Honiara|Suva|Tbilisi|Baku|Bishkek|Skopje|Ljubljana|'
        'Tallinn|Sofia|Valletta|Algiers|Osaka|Kampala|Canberra'
    ),
}
# Short local names for display or missing labels. Coordinates are never edited.
LOCAL = {
    'Q585': dict(bs='Oslo',hr='Oslo'),
    'Q3787': dict(bs='Abuja',hr='Abuja'),
    'Q60': dict(hr='New York'),
    'Q5465': dict(hr='Cape Town'),
}

def fetch(path, url):
    if not path.is_file():
        with urlopen(Request(url, headers={'User-Agent':'Witlands/1.0 (geographic dataset compiler)'}), timeout=35) as response:
            payload = response.read()
            data = json.loads(payload)
            if 'error' in data:
                raise RuntimeError(data['error'])
            path.write_bytes(payload)
    return json.loads(path.read_bytes())

def km(a, b):
    lat, lon, lat2, lon2 = map(math.radians, [*a,*b])
    h = math.sin((lat2-lat)/2)**2 + math.cos(lat)*math.cos(lat2)*math.sin((lon2-lon)/2)**2
    return 12742*math.asin(math.sqrt(h))

def build():
    CACHE.mkdir(exist_ok=True,parents=True)
    towns = {f['properties']['NAMEASCII']: f['properties']
             for f in fetch(CACHE/'places.geojson',NE)['features']}
    targets = [(level, towns[city]) for level,names in CITIES.items() for city in names.split('|')]
    ids = [town['WIKIDATAID'] for _,town in targets]
    assert len(ids)==len(set(ids))==96 and all(re.fullmatch(r'Q[1-9][0-9]*', q) for q in ids)
    entities = {}
    for i in range(0,len(ids),8):
        batch = ids[i:i+8]
        query = urlencode(dict(action='wbgetentities', ids='|'.join(batch), props='labels|claims',
                               languages='en|bs|hr|sr|sr-ec',format='json'))
        result = fetch(CACHE/('-'.join(batch)+'.json'),API+query)
        entities.update(result['entities'])
    output=[]
    for level, town in targets:
        qid=town['WIKIDATAID']
        entity=entities[qid]
        claims=[c for c in entity['claims'].get('P625',[]) if c['rank']!='deprecated'
                and c['mainsnak'].get('snaktype')=='value']
        claim=next((c for c in claims if c['rank']=='preferred'), claims[0] if claims else None)
        assert claim, qid
        pos=claim['mainsnak']['datavalue']['value']
        assert pos['globe'].endswith('/Q2')
        lat,lon=round(pos['latitude'],6),round(pos['longitude'],6)
        offset=km((lat,lon),(town['LATITUDE'],town['LONGITUDE']))
        names={code: label['value'] for code,label in entity['labels'].items()}
        names['sr']=names.get('sr-ec') or names.get('sr','')
        names.update(LOCAL.get(qid,{}))
        labels={l:names.get(l,'') for l in ('en','bs','hr','sr')}
        print(town['NAMEASCII'],qid,str(round(offset,1))+'km','|'.join(labels.values()))
        output.append(dict(qid=qid,level=level,lat=lat,lon=lon,names=labels,
                           source='https://www.wikidata.org/wiki/'+qid+'#P625', statement=claim['id'],
                           comparisonKm=round(offset,2)))
    assert all(x['comparisonKm']<30 for x in output)
    assert all(all(x['names'].values()) and not re.search('[a-zA-Z]',x['names']['sr']) for x in output)
    (HERE/'places.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('Verified', len(output),'places')

if __name__=='__main__':
    build()
