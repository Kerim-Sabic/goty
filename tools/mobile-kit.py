"""Build a small native source ZIP from a checked commit, without local build products."""
import argparse
import hashlib
import re
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODULE = 'modules/witlands-clip/'
REQUIRED = set("""
.easignore app.json eas.json index.ts App.tsx package.json package-lock.json tsconfig.json
art/benchmarks/sizes.json art/benchmarks/discovery/sizes.json art/scale/anchors.json
licenses/in-app/notices.json licenses/in-app/android.json licenses/in-app/billing.json
licenses/in-app/android-services.json
content/lockpick/words.json content/lasso/groups.json content/events/schedule.json
content/touchdown/places.json content/nobody/prompts.json content/nobody/rulings.json content/top/panels.json
content/nobody/almanac/cards.json
server/contract.ts server/rooms.ts server/looks.ts server/registry.ts server/store.ts server/supabase.ts
tools/mobile-assets.mjs tools/mobile-export.mjs tools/native-check.mjs tools/native-links.mjs tools/ios-project.py
tools/withBillingReturn.js
""".split())
REQUIRED.update(MODULE + f for f in """
expo-module.config.json ios/WitlandsClip.podspec ios/PrivacyInfo.xcprivacy
ios/Scene.swift ios/ClipFiles.swift ios/WitlandsClipModule.swift
android/build.gradle android/src/main/AndroidManifest.xml android/src/main/res/xml/witlands_clip_paths.xml
""".split())
REQUIRED.update(MODULE + 'android/src/main/java/expo/modules/witlandsclip/' + name + '.kt'
                for name in ('Scene', 'Movie', 'ClipFiles', 'WitlandsClipModule'))
SOURCE = re.compile(r'(?:src|packages/game-core|design)/(?:[\w.-]+/)*[\w.-]+\.tsx?$')
MEDIA = re.compile(r'assets/(?:[\w.-]+/)*[\w.-]+\.(?:ttf|mp3|wav|png|webp|json)$')


def validate(paths):
    if not REQUIRED.issubset(paths):
        raise ValueError('Missing native inputs: ' + ', '.join(sorted(REQUIRED - paths)))
    if len(paths) != len({name.casefold() for name in paths}):
        raise ValueError('Ambiguous case in native source paths')
    for name in paths:
        parts = name.split('/')
        if (any(not part or part in ('.', '..') or part.endswith('.') for part in parts)
                or (name != '.easignore' and any(part.startswith('.') or part.lower() in
                    ('node_modules', 'build', 'pods', 'dist') for part in parts))
                or parts[-1].lower() in ('credentials.json', 'google-services.json')
                or not (name in REQUIRED or name == 'packages/game-core/package.json'
                        or SOURCE.fullmatch(name) or MEDIA.fullmatch(name))):
            raise ValueError('Unexpected native input. Review the ignore rules and source list.')


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def names(*args):
    return set(git(*args, '-z').decode().split('\0')) - {''}


def inputs():
    head = git('rev-parse', 'HEAD').decode().strip()
    ignored = names('ls-files', '--cached', '--ignored', '--exclude-from=.easignore')
    if any(SOURCE.fullmatch(p) or MEDIA.fullmatch(p) for p in ignored):
        raise ValueError('Native source or media unexpectedly excluded')
    selected = names('ls-files', '--cached') - ignored
    validate(selected)
    if names('ls-files', '--others', '--exclude-from=.easignore'):
        raise ValueError('Untracked native inputs. Review before packaging.')
    if selected & names('diff', '--name-only', '--no-renames', head):
        raise ValueError('Uncommitted native inputs')
    committed = {}
    total = 0
    # Use the immutable tree rather than platform-specific working tree line endings.
    for line in git('ls-tree', '-r', '-l', '-z', head).decode().split('\0'):
        if not line:
            continue
        meta, name = line.split('\t', 1)
        mode, kind, oid, size = meta.split()
        if kind == 'blob':
            total += int(size)
        if name not in ignored:
            if mode not in ('100644', '100755') or kind != 'blob':
                raise ValueError('Native input must be a regular file')
            committed[name] = (oid, int(mode, 8), int(size))
    if selected != committed.keys():
        raise ValueError('Index differs from native source in HEAD')
    return head, total, committed


def build(destination, entries):
    ordered = sorted(entries)
    digests = {}
    with zipfile.ZipFile(destination, 'x', zipfile.ZIP_DEFLATED) as output:
        with subprocess.Popen(['git', 'cat-file', '--batch'], stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, cwd=ROOT) as blobs:
            try:
                for name in ordered:
                    oid, mode, size = entries[name]
                    blobs.stdin.write((oid + '\n').encode())
                    blobs.stdin.flush()
                    if blobs.stdout.readline() != f'{oid} blob {size}\n'.encode():
                        raise ValueError('Invalid Git input')
                    data = blobs.stdout.read(size)
                    if len(data) != size or blobs.stdout.read(1) != b'\n':
                        raise ValueError('Short Git input')
                    digests[name] = hashlib.sha256(data).digest()
                    info = zipfile.ZipInfo(name, (2027, 1, 1, 0, 0, 0))
                    info.create_system = 3
                    info.external_attr = mode << 16
                    output.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
            finally:
                blobs.stdin.close()
            if blobs.wait():
                raise ValueError('Cannot read native source')
    with zipfile.ZipFile(destination) as check:
        if check.namelist() != ordered or any(hashlib.sha256(check.read(n)).digest() != digests[n] for n in ordered):
            raise ValueError('ZIP verification failed')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, help='New destination .zip. Without it, check inputs only.')
    args = parser.parse_args()
    head, total, entries = inputs()
    size = sum(v[2] for v in entries.values())
    print(f'{head} | source {total} bytes | native {len(entries)} files {size} bytes | omitted {total - size} bytes')
    if args.out:
        if args.out.suffix != '.zip':
            raise ValueError('Choose a new .zip destination')
        args.out.parent.mkdir(parents=True, exist_ok=True)
        build(args.out, entries)
        with args.out.open('rb') as stream:
            print(f'{args.out.stat().st_size} verified bytes | sha256 {hashlib.file_digest(stream, "sha256").hexdigest()}')


if __name__ == '__main__':
    main()
