"""Mutation checks on the generated project. Each mutation runs on its own copy."""
import importlib.util
import plistlib
import shutil
import sys
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('project', root / 'tools/ios-project.py')
project = importlib.util.module_from_spec(spec)
spec.loader.exec_module(project)
source = Path(sys.argv[1]).resolve()
assert project.inspect(source)['entitlements'] == []
work = root / '.cache/native-review'
work.mkdir(exist_ok=True, parents=True)
scratch = Path(tempfile.mkdtemp(prefix='ios-mutations-', dir=work))
print('Testing private copies under', scratch.relative_to(root))


def plist_change(name, field, value):
    def change(ios):
        path = ios / 'Witlands' / name
        data = plistlib.loads(path.read_bytes())
        data[field] = value
        path.write_bytes(plistlib.dumps(data))
    return change


def plist_drop(name, field):
    def change(ios):
        path = ios / 'Witlands' / name
        data = plistlib.loads(path.read_bytes())
        assert field in data
        del data[field]
        path.write_bytes(plistlib.dumps(data))
    return change


def text_change(name, prior, after):
    def change(ios):
        path = ios / name
        data = project.read(path)
        assert prior in data
        path.write_text(data.replace(prior, after, 1), encoding='utf-8')
    return change


settings = 'Witlands.xcodeproj/project.pbxproj'
cases = [
    ('APNs', plist_change('Witlands.entitlements', 'aps-environment', 'development')),
    ('background', plist_change('Info.plist', 'UIBackgroundModes', ['remote-notification'])),
    ('permission', plist_change('Info.plist', 'NSMicrophoneUsageDescription', 'Fixture')),
    ('arbitrary HTTP', plist_change('Info.plist', 'NSAppTransportSecurity', {'NSAllowsArbitraryLoads':True})),
    ('URL schemes', plist_change('Info.plist', 'CFBundleURLTypes', [])),
    ('bundle_identifier', text_change(settings, 'game.witlands.app', 'com.example.test')),
    ('deployment', text_change(settings, 'IPHONEOS_DEPLOYMENT_TARGET = 16.4', 'IPHONEOS_DEPLOYMENT_TARGET = 15.0')),
    ('centered', text_change('Witlands/SplashScreen.storyboard','firstAttribute="centerX"','firstAttribute="leading"')),
    ('aspect', text_change('Witlands/SplashScreen.storyboard','scaleAspectFit','scaleAspectFill')),
    ('localizations', plist_drop('Info.plist', 'CFBundleLocalizations')),
    ('localizations', plist_change('Info.plist', 'CFBundleLocalizations', ['en', 'bs', 'hr'])),
    ('localizations', plist_change('Info.plist', 'CFBundleLocalizations', ['en', 'bs', 'hr', 'sr', 'de'])),
    ('localizations', plist_change('Info.plist', 'CFBundleLocalizations', ['en', 'bs', 'hr', 'hr'])),
    ('localizations', plist_change('Info.plist', 'CFBundleLocalizations', 'en')),
]
for i,(expected,mutate) in enumerate(cases):
    clone = scratch / str(i)
    shutil.copytree(source, clone)
    mutate(clone)
    try:
        project.inspect(clone)
    except ValueError as exc:
        assert expected.lower() in str(exc).lower(), str(exc)
    else:
        raise AssertionError('accepted '+expected)
assert project.inspect(source)['entitlements'] == []
print(f'PASS original and {len(cases)} rejected changes')
