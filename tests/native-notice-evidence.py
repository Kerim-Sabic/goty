"""Checks for tools/native-notice-evidence.py on synthetic fixtures, deliberate
scratch mismatches and, when present, the pinned Android inputs.

    python3 -B tests/native-notice-evidence.py
"""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import json
import shutil
import struct
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = spec_from_file_location("evidence", ROOT / "tools/native-notice-evidence.py")
E = module_from_spec(spec)
spec.loader.exec_module(E)
CACHE = ROOT / ".cache/android-inputs"
SCRATCH = ROOT / ".cache/quality/claude/native-notice-tests"


def member(name, body):
    head = f"{name:<16}{0:<12}{0:<6}{0:<6}{644:<8}{len(body):<10}`\n".encode()
    return head + body + (b"\n" if len(body) & 1 else b"")


def gnu_ar(names):
    strings = b"".join(n.encode() + b"\0" for n in names)
    index = struct.pack(">I", len(names)) + b"\0\0\0\0" * len(names) + strings
    return b"!<arch>\n" + member("/", index) + member("a.o/", b"x")


def bsd_ar(names):
    strtab = b"".join(b"_" + n.encode() + b"\0" for n in names)
    offsets, pos = [], 0
    for n in names:
        offsets.append(pos)
        pos += len(n) + 2
    ranlib = b"".join(struct.pack("<II", o, 0) for o in offsets)
    body = b"__.SYMDEF SORTED\0\0\0\0" + struct.pack("<I", len(ranlib)) + ranlib + struct.pack("<I", len(strtab)) + strtab
    return b"!<arch>\n" + member("#1/20", body)


def fat(slice_):
    head = bytes.fromhex("cafebabe") + struct.pack(">I", 1) + struct.pack(">IIIII", 0x0100000C, 0, 64, len(slice_), 14)
    return head.ljust(64, b"\0") + slice_


def elf(defined, undefined):
    names = [""] + defined + undefined
    dynstr = b"\0".join(n.encode() for n in names) + b"\0"
    offsets, pos = [], 0
    for n in names:
        offsets.append(pos)
        pos += len(n) + 1
    syms = b"".join(struct.pack("<IBBHQQ", offsets[i], 0x12, 0, 0 if i == 0 or i > len(defined) else 1, 0, 0)
                    for i in range(len(names)))
    data_off = 64
    dynsym_off, dynstr_off = data_off, data_off + len(syms)
    shoff = dynstr_off + len(dynstr)
    header = b"\x7fELF" + bytes([2, 1, 1]) + b"\0" * 9 + struct.pack("<HHIQQQIHHHHHH", 3, 183, 1, 0, 0, shoff, 0, 64, 0, 0, 64, 3, 0)
    null = b"\0" * 64
    sym_sh = struct.pack("<IIQQQQIIQQ", 0, 11, 0, 0, dynsym_off, len(syms), 2, 1, 8, 24)
    str_sh = struct.pack("<IIQQQQIIQQ", 0, 3, 0, 0, dynstr_off, len(dynstr), 0, 0, 1, 0)
    return header + syms + dynstr + null + sym_sh + str_sh


class Readers(unittest.TestCase):
    def test_gnu_index(self):
        self.assertEqual(E.ar_defined(gnu_ar(["FT_Init_FreeType", "helper"])), {"FT_Init_FreeType", "helper"})

    def test_bsd_index_inside_universal_file(self):
        names = E.ar_defined(fat(bsd_ar(["png_create_read_struct", "grapheme_next_character_break"])))
        self.assertEqual(E.found_code(names), ["libgrapheme", "libpng"])

    def test_elf_counts_defined_names_only(self):
        names = E.elf_defined(elf(["hb_buffer_create"], ["XML_ParserCreate"]))
        self.assertEqual(names, {"hb_buffer_create"})
        self.assertEqual(E.found_code(names), ["HarfBuzz"])

    def test_rejects_other_formats(self):
        with self.assertRaises(ValueError):
            E.ar_defined(b"not an archive")
        with self.assertRaises(ValueError):
            E.elf_defined(b"\x7fELF\x01\x01" + b"\0" * 64)


class Fixtures(unittest.TestCase):
    def setUp(self):
        SCRATCH.mkdir(parents=True, exist_ok=True)
        self.dir = Path(tempfile.mkdtemp(dir=SCRATCH))

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def put(self, rel, data):
        path = self.dir / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data if isinstance(data, bytes) else data.encode())
        return path

    def test_unclaimed_binary_fails_and_claimed_one_passes(self):
        self.put("node_modules/new-native/lib/libnew.so", b"\x7fELF")
        self.put("node_modules/react-native-skia-android/libs/arm64-v8a/libskia.a", b"!<arch>\n")
        rep = E.Report()
        E.unclaimed(self.dir, rep)
        self.assertEqual(rep.integrity, ["unclaimed prebuilt binary: new-native/lib/libnew.so"])

    def test_test_prefix_in_release_path_does_not_hide_native_code(self):
        self.put("tests-root/node_modules/test-app/lib/test-code.so", b"\x7fELF")
        self.put("tests-root/node_modules/test-app/tests/fixture.so", b"\x7fELF")
        rep = E.Report()
        E.unclaimed(self.dir / "tests-root", rep)
        self.assertEqual(rep.integrity, ["unclaimed prebuilt binary: test-app/lib/test-code.so"])

    def test_changed_skia_archive_is_reported_with_its_bundled_code(self):
        self.put("node_modules/react-native-skia-android/package.json", json.dumps({"version": "154.0.0"}))
        self.put("node_modules/react-native-skia-android/libs/arm64-v8a/libskia.a", gnu_ar(["FT_Init_FreeType", "WebPDecode"]))
        rep = E.Report()
        E.skia(self.dir, rep)
        self.assertIn("changed Skia android libraries", rep.integrity)
        self.assertIn("missing Skia ios libraries", rep.integrity)
        row = rep.rows[0]
        self.assertEqual((row["component"], row["status"]), ("Skia m154", "missing"))
        self.assertEqual(row["bundled_code"], {"libskia.a": ["FreeType", "libwebp"]})

    def test_case_sensitive_signature_order_on_every_host(self):
        parts = ["Info.plist", "_CodeSignature/CodeResources", "vec"]
        for part in parts:
            self.put(part, "content")
        expected = E.digest("".join(
            f"{name} {E.file_digest(self.dir / name)}\n" for name in parts
        ).encode())
        self.assertEqual(E.set_digest(self.dir, (self.dir / p for p in reversed(parts))), expected)

    def test_vector_extension_becomes_open_when_enabled(self):
        self.put("app.json", '{"expo":{"plugins":[["expo-sqlite",{"withSQLiteVecExtension":true}]]}}')
        rep = E.Report()
        E.conditional(self.dir, rep)
        self.assertEqual(rep.rows[0]["status"], "missing")
        self.assertIn("changed SQLite vector extension binaries", rep.integrity)

    def test_vector_platform_flags_override_the_common_setting(self):
        for android, ios, status in [(False, False, "not shipped"), (False, True, "missing")]:
            options = {"withSQLiteVecExtension": True,
                       "android": {"withSQLiteVecExtension": android}, "ios": {"withSQLiteVecExtension": ios}}
            self.put("app.json", json.dumps({"expo": {"plugins": [["expo-sqlite", options]]}}))
            rep = E.Report()
            E.conditional(self.dir, rep)
            self.assertEqual(rep.rows[0]["status"], status)
            if ios:
                self.assertIn("app.json enables it on ios", rep.rows[0]["evidence"])

    def test_missing_android_sqlite_never_reports_ios_as_android_proof(self):
        self.put("node_modules/expo-sqlite/package.json", '{"version":"1.0"}')
        self.put("node_modules/expo-sqlite/LICENSE", "fixture")
        self.put("node_modules/expo-sqlite/vendor/sqlite3/sqlite3.c", "The author disclaims copyright to this source code")
        self.put("node_modules/expo-sqlite/vendor/sqlite3/sqlite3.h", '#define SQLITE_VERSION "3.53.3"')
        rep = E.Report()
        E.sqlite_component(self.dir, {}, rep)
        android = next(r for r in rep.rows if r["platform"] == "android")
        self.assertEqual(android["status"], "partial")
        self.assertIn("Android expo-sqlite input archive", android["missing"])
        self.assertFalse(any("iOS" in s for s in android["evidence"]))

    @unittest.skipUnless((CACHE / "billing-9.2.1.aar").is_file(), "pinned Android inputs not present")
    def test_changed_and_missing_pinned_inputs(self):
        cache = self.dir / "cache"
        cache.mkdir()
        for name in ("billing-9.2.1.pom", "purchases-11.11.1.pom", "purchases-hybrid-common-22.4.0.pom"):
            shutil.copy(CACHE / name, cache / name)
        data = bytearray((CACHE / "billing-9.2.1.aar").read_bytes())
        data[len(data) // 2] ^= 1
        (cache / "billing-9.2.1.aar").write_bytes(bytes(data))
        rep = E.Report()
        inputs = E.locked_inputs(ROOT, cache, rep)
        self.assertIn("changed pinned input billing-9.2.1.aar", rep.integrity)
        self.assertIn("missing pinned input react-android-0.88.2-release.aar", rep.integrity)
        self.assertIn("missing pinned input hermes-android-260318099.0.5-release.aar", rep.integrity)
        self.assertNotIn("billing-9.2.1.aar", inputs)
        self.assertIn("billing-9.2.1.pom", inputs)
        self.assertFalse(any(str(self.dir) in line or str(ROOT) in line for line in rep.integrity))


@unittest.skipUnless((CACHE / "react-android-0.88.2-release.aar").is_file(), "pinned Android inputs not present")
class PinnedInputs(unittest.TestCase):
    def test_android_rows(self):
        rep = E.Report()
        inputs = E.locked_inputs(ROOT, CACHE, rep)
        self.assertEqual(rep.integrity, [])
        E.android_prebuilts(ROOT, inputs, rep)
        E.sqlite_component(ROOT, inputs, rep)
        rows = {(r["component"], r["platform"]): r for r in rep.rows}
        rn = rows[("React Native Android release", "android")]
        self.assertEqual(rn["status"], "partial")
        self.assertTrue(rn["own_notice"][0].startswith("react-native/LICENSE"))
        self.assertTrue({"Folly", "glog", "double-conversion"} <= set(rn["bundled_code"]["libreactnative.so"]))
        self.assertEqual(rows[("fbjni", "android")]["status"], "missing")
        self.assertEqual(rows[("Hermes Android", "android")]["status"], "missing")
        self.assertEqual(rows[("Expo SQLite and SQLite", "android")]["status"], "evidenced")
        self.assertEqual(rep.integrity, [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
