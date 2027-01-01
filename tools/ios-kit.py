"""Generate the CocoaPods iOS input from a verified Witlands source kit, offline."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import zipfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('mobile_kit', HERE / 'mobile-kit.py')
mobile = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mobile)

PINS = json.loads((HERE / 'ios-kit.json').read_bytes())
ADAPTER = 'react-native-purchases'
HYBRID = '@revenuecat/purchases-js-hybrid-mappings'
TYPES = '@revenuecat/purchases-typescript-internal'
WEB = '@revenuecat/purchases-js'
NOTICE = 'licenses/in-app/notices.json'
CHANGES = ('package.json', 'package-lock.json', NOTICE)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def encoded(data):
    return (json.dumps(data, indent=2, ensure_ascii=False) + '\n').encode('utf8')


def replacements(source, pins=PINS):
    npm, pods = pins['npm'], pins['pods']
    require(set(npm) == {ADAPTER, HYBRID, TYPES, WEB}, 'Review the SDK change set')
    app, lock, catalogue = (json.loads(source[name]) for name in CHANGES)
    versions = {name: data['to']['version'] for name, data in npm.items()}
    require(versions[ADAPTER] == '11.1.1' and versions[HYBRID] == versions[TYPES]
            == pods['PurchasesHybridCommon']['version'] == '20.16.0', 'Unreviewed CocoaPods line')
    for manifest in (app, lock['packages']['']):
        require(manifest['dependencies'][ADAPTER] == npm[ADAPTER]['from'], 'Unexpected base adapter')
        manifest['dependencies'][ADAPTER] = versions[ADAPTER]
    for name, change in npm.items():
        key = 'node_modules/' + name
        require(lock['packages'][key]['version'] == change['from'], 'Base version changed for ' + name)
        entry = change['to']
        archive = name.split('/')[-1] + '-' + versions[name] + '.tgz'
        require(entry['resolved'] == 'https://registry.npmjs.org/' + name + '/-/' + archive
                and re.fullmatch(r'sha512-[A-Za-z0-9+/]{86}==', entry['integrity']),
                'Expected pinned npm package ' + name)
        expected = {ADAPTER: {HYBRID: versions[HYBRID], TYPES: versions[TYPES]},
                    HYBRID: {WEB: versions[WEB]}}.get(name, {})
        require(entry.get('dependencies', {}) == expected, 'Inconsistent SDK graph at ' + name)
        lock['packages'][key] = entry

    bodies, packages = catalogue['bodies'], catalogue['packages']
    for name in (ADAPTER, HYBRID, TYPES):
        old = name + ' ' + npm[name]['from']
        rows = [row for row in packages if row['title'] == old and 'ios' in row['platforms']]
        require(len(rows) == 1, 'Expected one iOS notice for ' + old)
        row = rows[0]
        expected = pins['adapterLicense'] if name == ADAPTER else pods['PurchasesHybridCommon']['license']
        require(sha((bodies[row['body']] + '\n').encode()) == expected, 'Changed SDK notice for ' + name)
        row.update(title=name + ' ' + versions[name], platforms=['ios'])
        if name != ADAPTER:
            row['note'] = licence_link(pods['PurchasesHybridCommon'])
    # Include the two native pod notices even before the final Podfile.lock review.
    for name, pin in pods.items():
        text = (HERE / 'notice-sources' / ('revenuecat-ios.txt' if name == 'RevenueCat'
                                        else 'revenuecat.txt')).read_text('utf8')
        require(sha(text.encode()) == pin['license'], 'Unexpected notice for ' + name)
        title = name + ' ' + pin['version']
        require(not any(p['title'].startswith(name + ' ') for p in packages), 'Duplicate SDK notice')
        if text.strip() not in bodies:
            bodies.append(text.strip())
        packages.append(dict(title=title, note=licence_link(pin),
                             body=bodies.index(text.strip()), platforms=['ios']))
    packages.sort(key=lambda p: p['title'].casefold())
    return dict(zip(CHANGES, map(encoded, (app, lock, catalogue))))


def licence_link(pin):
    return f"https://github.com/RevenueCat/{pin['repo']}/blob/{pin['commit']}/LICENSE"


def build(source, expected, output):
    require(source.suffix == output.suffix == '.zip' and digest(source) == expected,
            'Use a verified source ZIP and matching SHA-256')
    with zipfile.ZipFile(source) as base:
        names = base.namelist()
        require(len(names) == len(set(names)), 'Duplicate input path')
        mobile.validate(set(names))
        updates = replacements({name: base.read(name) for name in CHANGES})
        verified = {}
        with zipfile.ZipFile(output, 'x') as target:
            for name in sorted(names):
                data = updates[name] if name in updates else base.read(name)
                info = zipfile.ZipInfo(name, (2027, 1, 1, 0, 0, 0))
                info.create_system = 3
                info.external_attr = base.getinfo(name).external_attr
                target.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
                verified[name] = sha(data)
        with zipfile.ZipFile(output) as z:
            require(z.namelist() == sorted(names) and all(sha(z.read(n)) == verified[n] for n in names),
                    'iOS kit verification failed')
    print(f'iOS only | {len(names)} inputs | {len(names)-len(updates)} untouched | {output.stat().st_size} bytes')
    print(digest(output), output.name)


def inspect(root):
    """Read installed inputs. No package manager, project generation or network."""
    pkgs = root / 'node_modules'
    for name, change in PINS['npm'].items():
        data = json.loads((pkgs / name / 'package.json').read_bytes())
        require(data['version'] == change['to']['version'], 'Installed package changed for ' + name)
    podspec = (pkgs / ADAPTER / 'RNPurchases.podspec').read_text('utf8')
    deps = re.findall(r"""spec\.dependency\s+["']PurchasesHybridCommon["'],\s*["']([^"']+)""", podspec)
    require(deps == [PINS['pods']['PurchasesHybridCommon']['version']], 'Unexpected iOS dependency pin')
    require(digest(pkgs / ADAPTER / 'LICENSE') == PINS['adapterLicense'], 'Adapter license changed')
    notices = json.loads((root / NOTICE).read_bytes())
    for name, record in PINS['pods'].items():
        labels = [n for n in notices['packages'] if n['title'] == name+' '+record['version']
                  and n['platforms'] == ['ios']]
        require(len(labels) == 1 and labels[0]['note'] == licence_link(record)
                and sha((notices['bodies'][labels[0]['body']]+'\n').encode()) == record['license'],
                'Missing or stale native notice ' + name)
    print('Installed npm pins, adapter podspec and bundled notices match. Native linkage is unverified.')


def evidence(folder):
    """Check the two published specs and privacy files against the pinned sources."""
    for name, pod in PINS['pods'].items():
        prefix = name + '-' + pod['version']
        spec = (folder / (prefix + '.podspec.json')).read_bytes()
        manifest = folder / (prefix + '-PrivacyInfo.xcprivacy')
        require(sha(spec) == pod['spec'] and digest(manifest) == pod['privacy'],
                'Source text changed for ' + name)
        data = json.loads(spec)
        require(data['name'] == name and data['version'] == data['source']['tag'] == pod['version']
                and data['source']['git'].lower() == 'https://github.com/revenuecat/' + pod['repo'] + '.git',
                'Pod source mismatch')
        require(any(s.endswith('/PrivacyInfo.xcprivacy') for s in data['resource_bundles'][name]),
                'Privacy bundle not declared')
        if name == 'PurchasesHybridCommon':
            require(data['dependencies']['RevenueCat'] == [PINS['pods']['RevenueCat']['version']],
                    'Dependency mismatch')
        print(prefix, 'podspec and privacy digest match')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    modes = cli.add_mutually_exclusive_group(required=True)
    modes.add_argument('--inspect', type=Path, help='iOS-only source directory after npm ci.')
    modes.add_argument('--evidence', type=Path, help='Directory of published podspecs and privacy files.')
    modes.add_argument('--source', type=Path, help='Original source kit generated by mobile-kit.py.')
    cli.add_argument('--sha256')
    cli.add_argument('--out', type=Path)
    opts = cli.parse_args()
    if opts.inspect and not (opts.out or opts.sha256):
        inspect(opts.inspect)
    elif opts.evidence and not (opts.out or opts.sha256):
        evidence(opts.evidence)
    elif opts.source and opts.sha256 and opts.out:
        build(opts.source, opts.sha256, opts.out)
    else:
        cli.error('Use --inspect or --evidence alone, or provide --source, --sha256 and --out together.')
