"""Archive two matching, scanned Hermes exports. No native builds or signing."""
import argparse
import hashlib
import json
import re
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

HERMES = bytes.fromhex('c61fbc03c103191f')


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def summary(rows):
    # Same sorted path table and JSON representation as tools/mobile-export.mjs.
    data = json.dumps(rows, separators=(',', ':'), ensure_ascii=False).encode()
    return dict(files=len(rows), bytes=sum(x['bytes'] for x in rows), sha256=sha(data))


def inventory(root):
    report = json.loads(root.with_suffix('.json').read_bytes())
    require(report.get('scan') == [] and report.get('editedDuringRun') == []
            and report.get('tempLeftovers') == 0, 'unfinished or flagged export')
    require(report.get('samePayload', True) and report.get('sameAssets', True),
            'export disagreed with its reference')
    metadata = root / 'metadata.json'
    require(metadata.is_file() and not metadata.is_symlink(), 'missing metadata')
    platforms = json.loads(metadata.read_bytes())['fileMetadata']
    require(set(platforms) in ({'ios'}, {'android', 'ios'}), 'expected both platforms or iOS kit')
    expected = {'metadata.json'}
    for platform, entry in platforms.items():
        name = entry['bundle'].replace('\\', '/')
        require(re.fullmatch(r'_expo/static/js/'+platform+r'/index-[a-f0-9]{32}\.hbc', name),
                'unexpected executable path')
        expected.add(name)
        assets = [a['path'].replace('\\', '/') for a in entry['assets']]
        require(assets and len(set(assets)) == len(assets), 'missing or duplicate media')
        require(all(re.fullmatch(r'assets/[a-f0-9]{32}', k) for k in assets), 'unexpected media path')
        expected.update(assets)

    files = {}
    for path in root.rglob('*'):
        require(not path.is_symlink() and not path.is_junction(), 'linked export entry')
        if path.is_dir():
            continue
        key = path.relative_to(root).as_posix()
        require(key in expected and path.is_file(), 'unexpected file in export')
        data = path.read_bytes()
        require(data and (not key.endswith('.hbc') or data.startswith(HERMES)), 'empty or invalid file')
        files[key] = dict(file=key, bytes=len(data), sha256=sha(data))
    require(files.keys() == expected, 'missing export member')
    rows = [files[k] for k in sorted(files)]
    media = [r for r in rows if r['file'].startswith('assets/')]
    require(report['payload'] == dict(all=summary(rows), assets=summary(media)), 'export digest mismatch')
    require(sorted(report['files'], key=lambda r: r['file']) ==
            [r for r in rows if not r['file'].startswith('assets/')], 'program digest mismatch')
    return files


def verify(path, files):
    with ZipFile(path) as archive:
        require(archive.namelist() == sorted(files), 'unexpected archive entries')
        for info in archive.infolist():
            row = files[info.filename]
            require(info.file_size == row['bytes'] and sha(archive.read(info)) == row['sha256'],
                    'archive content changed')


def package(first, second, target, check=False):
    require(first.resolve() != second.resolve(), 'supply two different export directories')
    require(target.suffix == '.zip', 'expected a ZIP path')
    if not check:
        require(not target.exists() and not target.with_suffix('.sha256').exists(), 'output exists')
        for source in (first, second):
            require(not target.resolve().is_relative_to(source.resolve()), 'output inside export')
    files = inventory(first)
    require(files == inventory(second), 'export trees differ')
    if not check:
        with ZipFile(target, 'x') as archive:
            for name in sorted(files):
                data = (first / name).read_bytes()
                require(sha(data) == files[name]['sha256'], 'input changed while packaging')
                info = ZipInfo(name, (2027, 1, 1, 0, 0, 0))
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                archive.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    verify(target, files)
    digest = sha(target.read_bytes())
    line = digest + '  ' + target.name + '\n'
    if check:
        require(target.with_suffix('.sha256').read_text(encoding='ascii') == line, 'checksum mismatch')
    else:
        with target.with_suffix('.sha256').open('x', encoding='ascii') as receipt:
            receipt.write(line)
    return len(files), digest


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('first', type=Path, help='export folder with adjacent <folder>.json report')
    cli.add_argument('second', type=Path)
    cli.add_argument('target', type=Path)
    cli.add_argument('--check', action='store_true', help='only verify a ZIP and its receipt')
    options = cli.parse_args()
    count, digest = package(options.first, options.second, options.target, options.check)
    print(count, 'verified files', options.target.stat().st_size, 'bytes', digest)
