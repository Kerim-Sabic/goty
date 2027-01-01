"""Packaging checks on private fixtures. Run the verifier on both real exports as well."""
import json
import runpy
import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile

tool = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'tools/mobile-archive.py'))
package = tool['package']
asset = 'assets/' + 'b' * 32


def example(root, systems=('android', 'ios'), content=b'sample'):
    root.mkdir()
    media = root / asset
    media.parent.mkdir()
    media.write_bytes(content)
    metadata = {}
    for name in systems:
        exe = '_expo/static/js/' + name + '/index-' + 'a' * 32 + '.hbc'
        (root / exe).parent.mkdir(parents=True)
        (root / exe).write_bytes(tool['HERMES'] + name.encode())
        metadata[name] = {'bundle': exe, 'assets': [{'path': asset.replace('/', '\\'), 'ext': 'webp'}]}
    (root / 'metadata.json').write_text(json.dumps({'fileMetadata': metadata}))
    rows = [dict(file=p.relative_to(root).as_posix(), bytes=p.stat().st_size, sha256=tool['sha'](p.read_bytes()))
            for p in root.rglob('*') if p.is_file()]
    rows.sort(key=lambda row: row['file'])
    report = dict(tempLeftovers=0, scan=[], editedDuringRun=[],
                  payload=dict(all=tool['summary'](rows),
                               assets=tool['summary']([r for r in rows if r['file'] == asset])),
                  files=[r for r in rows if r['file'] != asset])
    root.with_suffix('.json').write_text(json.dumps(report))


class Archive(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.a, self.b, self.target = (self.root / n for n in ['first', 'repeat', 'kit.zip'])
        example(self.a)
        example(self.b)

    def test_reproduce_and_verify_without_overwriting(self):
        result = package(self.a, self.b, self.target)
        self.assertEqual(result[0], 4)
        self.assertEqual(result, package(self.b, self.a, self.target, True))
        self.assertEqual(result, package(self.b, self.a, self.root / 'again.zip'))
        with self.assertRaisesRegex(ValueError, 'exists'):
            package(self.a, self.b, self.target)

    def test_ios_kit(self):
        a, b = (self.root / n for n in ['ios1', 'ios2'])
        for folder in (a, b):
            example(folder, ('ios',))
        self.assertEqual(package(a, b, self.target)[0], 3)
        self.assertEqual(package(a, b, self.target, True)[0], 3)

    def test_bad_scan_or_comparison(self):
        path = self.b.with_suffix('.json')
        clean = json.loads(path.read_bytes())
        for field, value in [('tempLeftovers', 1), ('scan', ['marker']), ('editedDuringRun', ['source']),
                             ('sameAssets', False), ('samePayload', False)]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                path.write_text(json.dumps({**clean, field: value}))
                package(self.a, self.b, self.target)
        self.assertFalse(self.target.exists())

    def test_changed_media(self):
        (self.b / asset).write_bytes(b'different')
        with self.assertRaisesRegex(ValueError, 'digest'):
            package(self.a, self.b, self.target)

    def test_equally_valid_but_different(self):
        other = self.root / 'other'
        example(other, content=b'different')
        with self.assertRaisesRegex(ValueError, 'trees differ'):
            package(self.a, other, self.target)

    def test_same_directory(self):
        with self.assertRaisesRegex(ValueError, 'different export'):
            package(self.a, self.a, self.target)

    def test_no_private_maps(self):
        (self.a / 'bundle.map').write_bytes(b'example')
        with self.assertRaisesRegex(ValueError, 'unexpected file'):
            package(self.a, self.b, self.target)

    def test_changed_archive(self):
        package(self.a, self.b, self.target)
        with ZipFile(self.target, 'a') as archive:
            archive.writestr('extra', 'fixture')
        with self.assertRaisesRegex(ValueError, 'entries'):
            package(self.a, self.b, self.target, True)

    def test_wrong_receipt(self):
        package(self.a, self.b, self.target)
        self.target.with_suffix('.sha256').write_text('wrong')
        with self.assertRaisesRegex(ValueError, 'checksum'):
            package(self.a, self.b, self.target, True)


if __name__ == '__main__':
    unittest.main()
