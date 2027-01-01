"""Offline checks of native source admission and complete stored inputs."""
import importlib.util
import json
from pathlib import Path
import subprocess
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('mobile_kit', ROOT / 'tools/mobile-kit.py')
kit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kit)

class NativeKit(unittest.TestCase):
    def test_two_ignore_readers(self):
        # Compare the installed npm ignore parser to Git, including the native module exceptions.
        tracked = kit.names('ls-files', '--cached')
        expected = tracked - kit.names('ls-files', '--cached', '--ignored', '--exclude-from=.easignore')
        expected.add('.easignore')
        kit.validate(expected)
        private = {'android/local.properties', 'ios/Podfile', 'node_modules/expo/index.ts', '.env.test',
                   '.git/HEAD', '.cache/private.ts', 'docs/private.json', 'art/master.blend', 'design-log/proof.png',
                   'server/host.ts', 'public/canvaskit.wasm', 'assets/secrets/.env',
                   'src/credentials.json', 'packages/game-core/node_modules/a.ts', 'assets/a.pem',
                   'content/top/panels-draft.json', 'modules/witlands-clip/android/build/upload.apk',
                   'modules/witlands-clip/android/upload.jks', 'modules/witlands-clip/ios/Pods/obj.swift',
                   'modules/witlands-clip/ios/Auth.p8', 'src/index.map', 'tools/private.py'}
        source = """const fs = require('node:fs')
        const policy = require('ignore')().add(fs.readFileSync('.easignore', 'utf8'))
        console.log(JSON.stringify(policy.filter(JSON.parse(fs.readFileSync(0, 'utf8')))))"""
        filtered = subprocess.check_output(['node', '-e', source], cwd=ROOT,
                                           input=json.dumps(sorted(tracked | private | {'.easignore'})).encode())
        self.assertEqual(set(json.loads(filtered)), expected)
        self.assertFalse(expected & private)
        self.assertTrue(any(kit.MEDIA.fullmatch(n) for n in expected))
        self.assertTrue(any(kit.SOURCE.fullmatch(n) for n in expected))

    def test_relative_imports_resolve_inside_kit(self):
        selected = kit.names('ls-files', '--cached') - kit.names(
            'ls-files', '--cached', '--ignored', '--exclude-from=.easignore')

        def inspect(paths):
            return json.loads(subprocess.check_output(['node', 'tests/kit-imports.cjs'],
                              input=json.dumps(sorted(paths)).encode(), cwd=ROOT))

        actual = inspect(selected)
        self.assertGreater(actual['references'], 0)
        self.assertEqual(actual['missing'], [])
        # A case-only mismatch fails even if a Windows checkout would resolve it.
        target = 'art/benchmarks/discovery/sizes.json'
        broken = inspect((selected - {target}) | {target.upper()})
        self.assertIn(['src/discoveryShelf.ts', '../' + target], broken['missing'])

    def test_missing_inputs(self):
        for required in kit.REQUIRED:
            with self.subTest(required=required), self.assertRaisesRegex(ValueError, 'Missing native'):
                kit.validate(kit.REQUIRED - {required})

    def test_unexpected_inputs(self):
        for name in ('assets/credentials.json', 'assets/extras/upload.jks', 'src/.env.ts',
                     'assets/node_modules/private.json', 'assets/../escape.png', '../leak', '/index.ts',
                     'assets/.cache/script.json', 'src/index.map', 'assets/recordings.mp4', 'store/art/feature.png'):
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, 'Unexpected native'):
                kit.validate(kit.REQUIRED | {name})

    def test_duplicate_case(self):
        with self.assertRaisesRegex(ValueError, 'Ambiguous'):
            kit.validate(kit.REQUIRED | {'assets/A.png', 'assets/a.png'})

    def test_zip_uses_blobs(self):
        # Exercise the real Git object stream on a small cross-section without disk output.
        import io
        selection = ['App.tsx', 'assets/identity/pip/ios.png', kit.MODULE + 'ios/Scene.swift']
        original = {n: kit.git('show', 'HEAD:' + n) for n in selection}
        entries = {n: (kit.git('rev-parse', 'HEAD:' + n).decode().strip(), 0o100644, len(original[n]))
                   for n in selection}
        a, b = io.BytesIO(), io.BytesIO()
        kit.build(a, entries)
        kit.build(b, dict(reversed(entries.items())))
        self.assertEqual(a.getvalue(), b.getvalue())
        with zipfile.ZipFile(a) as z:
            self.assertEqual(z.namelist(), sorted(selection))
            for name in selection:
                self.assertEqual(z.read(name), original[name])

if __name__ == '__main__':
    unittest.main()
