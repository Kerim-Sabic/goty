"""Exercise the iOS purchase adapter against committed inputs, without installing anything."""
import copy
import importlib.util
import json
import os
from pathlib import Path
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('ios_kit', ROOT / 'tools/ios-kit.py')
kit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kit)
SOURCE = {name: (ROOT / name).read_bytes() for name in kit.CHANGES}
BASE, APPLE = os.getenv('KIT_BASE'), os.getenv('KIT_APPLE')


class AppleSource(unittest.TestCase):
    def test_exact_delta(self):
        one = kit.replacements(SOURCE)
        self.assertEqual(one, kit.replacements(SOURCE))
        pkg, lock, credits = (json.loads(one[n]) for n in kit.CHANGES)
        original = json.loads(SOURCE['package-lock.json'])
        self.assertEqual(pkg['dependencies'], lock['packages']['']['dependencies'])
        self.assertEqual(pkg['dependencies'][kit.ADAPTER], '11.1.1')
        pkg['dependencies'][kit.ADAPTER] = '12.5.2'
        self.assertEqual(pkg, json.loads(SOURCE['package.json']))
        self.assertEqual(set(original['packages']), set(lock['packages']))
        delta = {k for k, v in original['packages'].items() if lock['packages'][k] != v}
        self.assertEqual(delta, {''} | {'node_modules/' + k for k in kit.PINS['npm']})
        items = {p['title']: p for p in credits['packages'] if 'ios' in p['platforms']}
        for title in ('RevenueCat 5.105.0', 'PurchasesHybridCommon 20.16.0',
                      'react-native-purchases 11.1.1', kit.TYPES+' 20.16.0', kit.HYBRID+' 20.16.0'):
            self.assertIn(title, items)
            self.assertIn('MIT License', credits['bodies'][items[title]['body']])
        self.assertNotIn('react-native-purchases 12.5.2', items)
        with self.assertRaisesRegex(ValueError, 'Unexpected base'):
            kit.replacements(one)

    def test_base_drift(self):
        for name in kit.PINS['npm']:
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, 'Base version'):
                lock = json.loads(SOURCE['package-lock.json'])
                lock['packages']['node_modules/' + name]['version'] = '0.0.0'
                kit.replacements({**SOURCE, 'package-lock.json': kit.encoded(lock)})

    def test_unreviewed_source_or_dependency(self):
        for field, value in [('resolved', 'file:other'), ('integrity', ''), ('dependencies', {})]:
            pins = copy.deepcopy(kit.PINS)
            pins['npm'][kit.ADAPTER]['to'][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                kit.replacements(SOURCE, pins)

    def test_wrong_notice(self):
        body = json.loads(SOURCE[kit.NOTICE])
        entry = next(p for p in body['packages'] if p['title'].startswith(kit.ADAPTER+' '))
        entry['body'] = 0
        with self.assertRaisesRegex(ValueError, 'Changed SDK notice'):
            kit.replacements({**SOURCE, kit.NOTICE: kit.encoded(body)})

    def test_reject_changed_native_license(self):
        pins = copy.deepcopy(kit.PINS)
        pins['pods']['RevenueCat']['license'] = '0' * 64
        with self.assertRaisesRegex(ValueError, 'Unexpected notice'):
            kit.replacements(SOURCE, pins)

    def test_reject_unverified_zip_before_output(self):
        with self.assertRaisesRegex(ValueError, 'verified source'):
            kit.build(ROOT / 'package.json', '', ROOT / 'unused.zip')

    @unittest.skipUnless(BASE and APPLE, 'Set KIT_BASE and KIT_APPLE for byte comparison')
    def test_archives(self):
        with zipfile.ZipFile(BASE) as a, zipfile.ZipFile(APPLE) as b:
            self.assertEqual(a.namelist(), b.namelist())
            kit.mobile.validate(set(a.namelist()))
            self.assertEqual(len(a.namelist()), len(set(a.namelist())))
            delta = {name for name in a.namelist() if a.read(name) != b.read(name)}
            self.assertEqual(delta, set(kit.CHANGES))
            reference = kit.replacements({name:a.read(name) for name in kit.CHANGES})
            self.assertEqual(reference, {name:b.read(name) for name in kit.CHANGES})
            with self.assertRaisesRegex(ValueError, 'verified source'):
                kit.build(Path(BASE), '0'*64, Path(APPLE))


if __name__ == '__main__':
    unittest.main()
