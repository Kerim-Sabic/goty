"""Prebuild an offline, unsigned iOS project in scratch space and check the generated files."""
import argparse
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import struct
import subprocess
import tempfile
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]


def check(ok, message):
    if not ok:
        raise ValueError(message)


def read(path):
    return path.read_text(encoding='utf-8')


def game_locales():
    """The game's languages, from the shared Locale type used by saves and the word tables."""
    found = re.search(r"export type Locale=((?:'[a-z]+'\|?)+)", read(ROOT / 'packages/game-core/common.ts'))
    check(found, 'Locale type not found in packages/game-core/common.ts')
    locales = re.findall(r"'([a-z]+)'", found[1])
    check(len(set(locales)) == len(locales), 'Duplicate game locale')
    return locales


def same_set(found, expected):
    return isinstance(found, list) and len(found) == len(set(found)) == len(expected) and set(found) == set(expected)


def build():
    check(os.name == 'posix', 'Run the prebuild on Linux, WSL or macOS. Windows can use --inspect.')
    template = ROOT / 'node_modules/expo/template.tgz'
    cli = ROOT / 'node_modules/expo/bin/cli'
    check(template.is_file() and cli.is_file(), 'Install the pinned application dependencies first.')
    base = ROOT / '.cache/native-review'
    base.mkdir(parents=True, exist_ok=True)
    scratch = Path(tempfile.mkdtemp(prefix='ios-', dir=base))
    print('Project', scratch.relative_to(ROOT), flush=True)
    (scratch / 'tools').mkdir()
    shutil.copyfile(ROOT / 'tools/withBillingReturn.js', scratch / 'tools/withBillingReturn.js')
    for name in ['app.json', 'package.json', 'package-lock.json', 'App.tsx', 'index.ts']:
        shutil.copyfile(ROOT / name, scratch / name)
    for name in ['assets/identity', 'modules/witlands-clip']:
        shutil.copytree(ROOT / name, scratch / name, ignore=shutil.ignore_patterns('build', '.gradle', 'Pods'))
    env = dict(os.environ, CI='1', EXPO_NO_TELEMETRY='1', EXPO_NO_DOTENV='1', EXPO_OFFLINE='1')
    subprocess.run(['node', str(cli), 'prebuild', '--platform', 'ios', '--no-install',
                    '--template', str(template)], cwd=scratch, env=env, check=True, timeout=180)
    return scratch / 'ios'


def png_header(path, pixels, color):
    with path.open('rb') as image:
        header = image.read(26)
    check(header[:8] == b'\x89PNG\r\n\x1a\n' and header[12:16] == b'IHDR' and
          header[16:] == struct.pack('>IIBB', pixels, pixels, 8, color),
          f'{path.name} needs {pixels} square pixels and PNG color type {color}')


def inspect(ios):
    config = json.loads(read(ROOT / 'app.json'))['expo']
    name, target = config['name'], config['ios']
    app = ios / name
    plist = plistlib.loads((app / 'Info.plist').read_bytes())
    entitlements = plistlib.loads((app / f'{name}.entitlements').read_bytes())
    # Current reminders are entirely local. Examine actual generated keys, including false values.
    check('aps-environment' not in entitlements, 'Unexpected APNs entitlement')
    check(not entitlements, 'Review new iOS capabilities before delivery')
    check(not plist.get('UIBackgroundModes'), 'Background capabilities changed')
    prompts = [k for k in plist if k.endswith('UsageDescription')]
    check(not prompts, f'Review unexpected permission prompts {prompts}')
    check(plist['NSAppTransportSecurity'].get('NSAllowsArbitraryLoads') is False, 'Unexpected arbitrary HTTP access')
    check(plist['CFBundleIdentifier'] == '$(PRODUCT_BUNDLE_IDENTIFIER)', 'Bundle identifier no longer follows target')
    check(plist['CFBundleDisplayName'] == name, 'Display name')
    locales = game_locales()
    options = [p[1] if isinstance(p, list) else {} for p in config['plugins']
               if (p[0] if isinstance(p, list) else p) == 'expo-localization']
    check(len(options) == 1 and same_set(options[0].get('supportedLocales'), locales),
          f'app.json supportedLocales must list the game localizations {locales}')
    check(same_set(plist.get('CFBundleLocalizations'), locales),
          f"CFBundleLocalizations {plist.get('CFBundleLocalizations')} differ from the game localizations {locales}")
    check(plist['CFBundleVersion'] == target['buildNumber'], 'Native build number')
    check(plist['CFBundleShortVersionString'] == config['version'], 'Native app version')
    schemes = {s for e in plist['CFBundleURLTypes'] for s in e['CFBundleURLSchemes']}
    check({config['scheme'], target['bundleIdentifier']} <= schemes, 'Invitation and login URL schemes')
    orientations = set(plist['UISupportedInterfaceOrientations'])
    check('UIInterfaceOrientationPortrait' in orientations and not any('Landscape' in d for d in orientations),
          'Phone orientations')
    check(len(set(plist['UISupportedInterfaceOrientations~ipad'])) == 4, 'Tablet rotation support')
    check('arm64' in plist['UIRequiredDeviceCapabilities'], 'Missing architecture')
    project = read(ios / f'{name}.xcodeproj/project.pbxproj')
    pod = read(ios / 'Podfile')
    properties = json.loads(read(ios / 'Podfile.properties.json'))
    version = properties.get('ios.deploymentTarget') or re.search(r"platform :ios,.*\|\|\s*'([0-9.]+)'", pod)[1]
    configs = re.findall(r'IPHONEOS_DEPLOYMENT_TARGET = ([\d.]+);', project)
    check(configs == [version]*4, 'Podfile and Xcode deployment versions disagree')
    check('use_expo_modules!' in pod and 'use_react_native!' in pod, 'Module discovery')
    check(properties['expo.jsEngine'] == 'hermes', 'Runtime engine')
    for key, expected in [('PRODUCT_BUNDLE_IDENTIFIER', target['bundleIdentifier']),
                          ('CODE_SIGN_ENTITLEMENTS', f'{name}/{name}.entitlements'),
                          ('TARGETED_DEVICE_FAMILY', '1,2'), ('INFOPLIST_FILE', f'{name}/Info.plist')]:
        found = [v.strip('"') for v in re.findall(r'\b'+key+r' = ([^;]+);', project)]
        check(found == [expected, expected], f'{key} mismatch between app configuration and build settings')
    for source in ['AppDelegate.swift', 'SceneDelegate.swift']:
        check((app / source).is_file() and source+' in Sources' in project, 'Missing '+source)
    check('SplashScreen.storyboard in Resources' in project and plist['UILaunchStoryboardName'] == 'SplashScreen',
          'Launch screen is missing')
    launch = ElementTree.parse(app / 'SplashScreen.storyboard')
    view = launch.find(".//imageView[@image='SplashScreenLogo']")
    check(view is not None and view.get('contentMode') == 'scaleAspectFit', 'Logo aspect')
    anchors = {n.get('firstAttribute') for n in launch.iter('constraint') if
               n.get('firstItem') == view.get('id') and n.get('firstAttribute') == n.get('secondAttribute')}
    check({'centerX', 'centerY'} <= anchors, 'Launch logo not centered')
    asset = app / 'Images.xcassets'
    icon = asset / 'AppIcon.appiconset'
    icons = json.loads(read(icon / 'Contents.json'))['images']
    check(len(icons)==1 and icons[0]['size']=='1024x1024', 'Universal icon')
    png_header(icon / icons[0]['filename'], 1024, 2)
    bg = json.loads(read(asset / 'SplashScreenBackground.colorset/Contents.json'))['colors'][0]['color']['components']
    rgba = bytes(round(float(bg[c])*255) for c in ['red','green','blue','alpha'])
    check(rgba.hex() == config['backgroundColor'][1:].lower()+'ff', 'Launch background color')
    plugins = {p[0]:p[1] for p in config['plugins'] if isinstance(p, list)}
    length = plugins['expo-splash-screen']['imageWidth']
    logo = launch.find(".//image[@name='SplashScreenLogo']")
    check(logo is not None and int(logo.get('width')) == int(logo.get('height')) == length, 'Logo points')
    folder = asset / 'SplashScreenLogo.imageset'
    images = json.loads(read(folder / 'Contents.json'))['images']
    check(sorted(i['scale'] for i in images)==['1x','2x','3x'], 'Launch scales')
    for image in images:
        png_header(folder / image['filename'], length*int(image['scale'][0]), 6)
    return dict(app=name, version=config['version'], build=target['buildNumber'], minimum=version,
                schemes=sorted(schemes), icon=1024, splash=[length*n for n in (1,2,3)],
                entitlements=sorted(entitlements), prompts=prompts, configurations=len(configs),
                localizations=plist['CFBundleLocalizations'],
                verified='Generated project only. No pods, build, signing, device, or archive.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inspect', type=Path, help='Inspect a generated ios directory without writing files.')
    args = parser.parse_args()
    print(json.dumps(inspect(args.inspect or build()), indent=2))
