#!/usr/bin/env python3
"""Optional JVM check of the native Moment module: compile expo-modules-core and witlands-clip for Java 17
against pinned Android 17 (API 37) classes, then run tests/native/SceneCheck.java under Robolectric.

Linux or WSL, x86_64, OpenJDK 21, Node 22.6+ (type stripping). Python 3 standard library only.
Offline by default: every input comes from --cache and must match tools/android-clip-deps.json.
--fetch downloads only missing pinned files, from Maven Central and Google Maven, into --cache.
No APK, no device, no emulator, no MediaCodec: Robolectric's graphics run on the JVM.

  python3 tools/android-clip-check.py --cache DIR [--out NEW_DIR] [--java JAVA] [--node NODE]
                                      [--fetch] [--compile-only] [--movie]
"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, time, urllib.request, zipfile
from pathlib import Path
from tempfile import NamedTemporaryFile

ROOT = Path(__file__).resolve().parents[1]
DEPS = json.loads((ROOT / 'tools/android-clip-deps.json').read_text())
REPOS = {'google': 'https://dl.google.com/dl/android/maven2/', 'central': 'https://repo.maven.apache.org/maven2/'}
KOTLIN = 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler'
CORE = ROOT / 'node_modules/expo-modules-core'
CLIP = ROOT / 'modules/witlands-clip/android/src/main/java/expo/modules/witlandsclip'
TESTS = ROOT / 'tests/native'


def fail(msg, code=1):
    print('FAIL ' + msg, file=sys.stderr)
    sys.exit(code)


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def url(a):
    repo = REPOS['google' if a['group'].startswith('androidx.') else 'central']
    # The large release AAR is also hosted on Google's Maven Central mirror.
    if a['group'] == 'com.facebook.react':
        repo = 'https://maven-central.storage-download.googleapis.com/maven2/'
    return f"{repo}{a['group'].replace('.', '/')}/{a['name']}/{a['version']}/{a['file']}"


def resolve(cache, out, fetch):
    """Verify every pin; extract classes.jar from each .aar into out/deps. Returns {use: [jar paths]}."""
    jars, missing = {}, []
    (out / 'deps').mkdir()
    for a in DEPS['artifacts']:
        path = cache / a['dir'] / a['file']
        if not path.is_file() and fetch:
            path.parent.mkdir(parents=True, exist_ok=True)
            try:
                with urllib.request.urlopen(url(a), timeout=120) as response, \
                        NamedTemporaryFile(dir=path.parent, prefix='.clip-') as tmp:
                    shutil.copyfileobj(response, tmp)
                    tmp.flush()
                    if sha(tmp.name) != a['sha256']:
                        fail('checksum mismatch after download: ' + a['file'])
                    try:
                        os.link(tmp.name, path)
                    except FileExistsError:
                        pass  # A concurrent fetch still has to pass the checksum below.
            except OSError as exc:
                fail('download failed for ' + a['file'] + ' (' + str(exc) + ')')
        if not path.is_file():
            missing.append(a['dir'] + '/' + a['file'])
            continue
        if sha(path) != a['sha256']:
            fail('checksum mismatch: ' + a['dir'] + '/' + a['file'])
        jar = path
        if a['file'].endswith('.aar'):
            with zipfile.ZipFile(path) as z:
                data = z.read('classes.jar')
            if hashlib.sha256(data).hexdigest() != a['classes']:
                fail('classes.jar mismatch: ' + a['file'])
            jar = out / 'deps' / (a['file'][:-4] + '.jar')
            jar.write_bytes(data)
        for use in a['use']:
            jars.setdefault(use, []).append(str(jar))
    if missing:
        fail(f'{len(missing)} pinned file(s) missing from --cache (offline; add --fetch to download):\n  ' + '\n  '.join(missing), 3)
    return jars


def version(cmd, pattern, need, label):
    try:
        text = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    except OSError:
        fail(f'{label} not found: {cmd[0]}')
    found = re.search(pattern, text.stdout + text.stderr)
    if not found or tuple(map(int, found.groups())) < need:
        fail(f'{label} {".".join(map(str, need))}+ needed, got: {(text.stdout + text.stderr).strip()[:120]}')
    return found.group(0)


def run(step, cmd, log, steps):
    started = time.time()
    with open(log, 'w') as f:
        code = subprocess.run(cmd, stdout=f, stderr=subprocess.STDOUT, cwd=ROOT).returncode
    steps.append({'step': step, 'exit': code, 'seconds': round(time.time() - started, 1), 'log': log.name})
    if code:
        print(log.read_text(errors='replace')[:3000], file=sys.stderr)
        fail(f'{step} exited {code}; see {log}', 4)


def classes(d):
    return sum(1 for _ in Path(d).rglob('*.class'))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--cache', required=True, type=Path, help='local artifact cache (read only unless --fetch)')
    p.add_argument('--out', type=Path, default=ROOT / '.cache/quality/android-clip' / (time.strftime('%Y%m%d-%H%M%S-') + str(os.getpid())))
    p.add_argument('--java', default=os.environ.get('JAVA', 'java'), help='OpenJDK 21 java (also runs javac via jdk.compiler)')
    p.add_argument('--node', default='node')
    p.add_argument('--fetch', action='store_true', help='download missing pinned files into --cache')
    p.add_argument('--compile-only', action='store_true')
    p.add_argument('--movie', action='store_true', help='pass -Dwit.movie=true to SceneCheck')
    a = p.parse_args()
    if a.compile_only and a.movie:
        p.error('--movie requires the graphics tests')
    out, cache = a.out.resolve(), a.cache.resolve()
    plans, check = TESTS / 'android-plans.mjs', TESTS / 'SceneCheck.java'
    if not a.compile_only and not (plans.is_file() and check.is_file()):
        fail('missing Android scene test file')
    if out.exists():
        fail(f'--out must be a new path: {out}')
    want = DEPS['versions']
    for pkg, v in [(CORE, want['expo-modules-core']), (ROOT / 'node_modules/react-native', want['react-native'])]:
        got = json.loads((pkg / 'package.json').read_text())['version']
        if got != v:
            fail(f'{pkg.name} {got} installed, pins are for {v}')
    java = version([a.java, '-version'], r'version "(\d+)[^"]*"', (21,), 'OpenJDK')
    if not java.startswith('version "21'):
        fail('OpenJDK 21 required, got ' + java)
    out.mkdir(parents=True)
    jars = resolve(cache, out, a.fetch)
    node = None if a.compile_only else version([a.node, '--version'], r'v(\d+)\.(\d+)', (22, 6), 'Node')
    sep, steps = os.pathsep, []
    javac = [a.java, '-Xmx1g', '-m', 'jdk.compiler/com.sun.tools.javac.Main', '--release', '17', '-proc:none', '-encoding', 'utf-8']
    kotlinc = [a.java, '-Xmx2800m', '-cp', sep.join(jars['kotlinc']), KOTLIN, '-no-reflect', '-no-stdlib', '-Xjdk-release=17']
    cp = sep.join(jars['compile'])
    core, clip, gen, logs = out / 'classes/core', out / 'classes/clip', out / 'gen', out / 'logs'
    for d in (core, clip, gen, logs):
        d.mkdir(parents=True)
    (gen / 'BuildConfig.java').write_text('package expo.modules;\npublic final class BuildConfig {\n'
        '  public static final boolean DEBUG = false, IS_NEW_ARCHITECTURE_ENABLED = true;\n'
        f'  public static final String EXPO_MODULES_CORE_VERSION = "{want["expo-modules-core"]}";\n}}\n')
    src = CORE / 'android/src'
    files = sorted(str(f) for d in (src / 'main/java', src / 'withoutCompose', gen) for f in d.rglob('*') if f.suffix in ('.kt', '.java'))
    # The compiler argument files split unquoted paths on whitespace.
    (out / 'core.lst').write_text('\n'.join(json.dumps(f, ensure_ascii=False) for f in files) + '\n')
    (out / 'core-java.lst').write_text('\n'.join(json.dumps(f, ensure_ascii=False) for f in files if f.endswith('.java')) + '\n')
    run('kotlinc expo-modules-core', kotlinc + ['-nowarn', '-module-name', 'expo_modules_core', '-classpath', cp, '-d', str(core), '@' + str(out / 'core.lst')], logs / 'core-kotlin.log', steps)
    run('javac expo-modules-core', javac + ['-cp', str(core) + sep + cp, '-d', str(core), '@' + str(out / 'core-java.lst')], logs / 'core-java.log', steps)
    run('kotlinc witlands-clip', kotlinc + ['-classpath', str(core) + sep + cp, '-d', str(clip)] + sorted(str(f) for f in CLIP.glob('*.kt')), logs / 'clip-kotlin.log', steps)
    summary = {'java': java, 'node': node, 'versions': want, 'artifactsVerified': len(DEPS['artifacts']),
               'classes': {'expo-modules-core': classes(core), 'witlands-clip': classes(clip)}, 'steps': steps, 'scenes': 'not run'}
    if not a.compile_only:
        scenes, test = out / 'scenes', out / 'classes/test'
        scenes.mkdir()
        test.mkdir(parents=True)
        run('node android-plans', [a.node, '--experimental-strip-types', '--no-warnings', str(plans), str(scenes)], logs / 'plans.log', steps)
        tcp = sep.join([str(clip), str(test)] + jars['test'])
        run('javac SceneCheck', javac + ['-cp', tcp, '-d', str(test), str(check)], logs / 'scene-javac.log', steps)
        sdk = Path(next(j for j in jars['sdk'])).parent
        props = ['-Duser.language=en', '-Dwit.output=' + str(scenes), '-Drobolectric.offline=true',
                 '-Drobolectric.dependency.dir=' + str(sdk), '-Drobolectric.usePreinstrumentedJars=false'] + (['-Dwit.movie=true'] if a.movie else [])
        run('junit SceneCheck', [a.java, '-Xmx1900m', '--add-opens=java.base/java.io=ALL-UNNAMED'] + props +
            ['-cp', tcp, 'org.junit.runner.JUnitCore', 'expo.modules.witlandsclip.SceneCheck'], logs / 'scene-junit.log', steps)
        summary['scenes'] = 'passed'
    (out / 'summary.json').write_text(json.dumps(summary, indent=1) + '\n')
    print(json.dumps(summary, indent=1))


if __name__ == '__main__':
    main()
