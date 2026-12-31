"""Synthetic preflight checks. Optionally compare the real dependencies with GNU readelf."""
import argparse
from pathlib import Path
import runpy
import struct
import subprocess
import sys
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from android_alignment import inspect_archive, inspect_elf, PAGE

inputs = runpy.run_path(str(ROOT / "tools/android-inputs.py"))
ABI = "arm64-v8a"


def require(value):
    if not value:
        raise AssertionError("unexpected preflight result")


def rejects(fn, *args):
    try:
        fn(*args)
    except ValueError:
        return
    raise AssertionError(f"{fn.__name__} unexpectedly accepted a damaged input")


def elf(*, align=PAGE, va=0, end=PAGE, limit=PAGE+64, machine=183, mem=0):
    data = bytearray(256)
    data[:7] = b"\x7fELF\x02\x01\x01"
    struct.pack_into("<HH", data, 16, 3, machine)
    struct.pack_into("<Q", data, 32, 64)
    struct.pack_into("<HH", data, 54, 56, 2)
    struct.pack_into("<IIQQQQQQ", data, 64, 1, 6, 0, va, 0, mem, limit, align)
    struct.pack_into("<IIQQQQQQ", data, 120, 0x6474e552, 4, 0, 0, 0, 0, end, 1)
    return data


def fixture(archive, member, data, padded=False, compressed=False):
    with ZipFile(archive, "w") as z:
        item = ZipInfo(member)
        if padded:
            gap = PAGE - 30 - len(member)
            item.extra = struct.pack("<HH", 0xd935, gap-4) + bytes(gap-4)
        if compressed:
            item.compress_type = ZIP_DEFLATED
        z.writestr(item, data)
    return archive


def synthetic(directory):
    require(inspect_elf(elf(), ABI) == 1)
    require(inspect_elf(elf(end=5000, limit=5000), ABI) == 1)
    require(inspect_elf(elf(machine=62), "x86_64") == 1)
    for malformed in [b"", elf()[:88], elf(align=4096), elf(align=20000), elf(va=1),
                      elf(machine=62), elf(end=4096, limit=8192), elf(mem=300)]:
        rejects(inspect_elf, malformed, ABI)
    print("ELF tests passed. Eight malformed or misaligned inputs rejected.")
    member = "lib/arm64-v8a/libsample.so"
    apk = directory / "test.apk"
    require(len(inspect_archive(fixture(apk, member, elf(), True))[0]) == 1)
    require(inspect_archive(fixture(apk, member, elf(), compressed=True))[1] == [member])
    rejects(inspect_archive, fixture(apk, member, elf()))
    rejects(inspect_archive, fixture(apk, member, elf(align=4096), True))
    rejects(inspect_archive, fixture(apk, member.replace(ABI, "x86"), elf(), True))
    bundle = directory / "test.aab"
    require(len(inspect_archive(fixture(bundle, "base/"+member, elf()))[0]) == 1)
    rejects(inspect_archive, fixture(bundle, "feature/"+member, elf(end=4096)))
    print("Archive layout checks passed for synthetic APK, compressed APK and base and feature AAB paths.")
    xml = b"""<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="com.android.vending.BILLING"/>
    <application><meta-data android:name="com.google.android.play.billingclient.version"
    android:value="9.2.1"/></application></manifest>"""
    verify = inputs["billing_manifest"]
    verify(xml, "9.2.1")
    rejects(verify, xml, "9.1.0")
    rejects(verify, xml.replace(b"BILLING", b"MISSING"), "9.2.1")
    rejects(verify, xml.replace(b"billingclient.version", b"other"), "9.2.1")
    cache = directory / "fake.aar"
    cache.write_bytes(b"damaged")
    rejects(inputs["verified"], directory, "fake.aar", "0"*64, False)
    rejects(inputs["verified"], directory, "absent.aar", "0"*64, False)
    require(cache.read_bytes() == b"damaged")
    print("Permission, version, metadata and read-only cache checks passed.")


def compare(directory, cache):
    total, load_count, ranges = 0, 0, 0
    source = directory / "runtime.so"
    for name, path in inputs["modules"](cache, False).items():
        if not name.endswith(".aar") or name.startswith("billing-"):
            continue
        members, _, _ = inspect_archive(path)
        with ZipFile(path) as archive:
            for member in members:
                data = archive.read(member)
                source.write_bytes(data)
                lines = subprocess.check_output(["readelf", "-Wl", str(source)], text=True)
                rows = [line.split() for line in lines.splitlines() if line.strip()]
                loads = [parts for parts in rows if parts[0] == "LOAD"]
                require(len(loads) == inspect_elf(data, member.split("/")[1]))
                require(all(int(row[-1], 16) >= PAGE for row in loads))
                for row in rows:
                    if row[0] != "GNU_RELRO":
                        continue
                    ranges += 1
                    end = int(row[2], 16) + int(row[5], 16)
                    if end % PAGE:
                        for segment in loads:
                            if "W" in "".join(segment[6:-1]):
                                start = int(segment[2], 16)
                                if start < end:
                                    require(start + int(segment[5], 16) <= end)
                total += 1
                load_count += len(loads)
    require(total >= 14)
    print(f"GNU readelf verified {total} binaries, {load_count} LOAD and {ranges} RELRO segments.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--readelf", action="store_true")
    parser.add_argument("--cache", type=Path, default=ROOT / ".cache/android-inputs")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as scratch:
        synthetic(Path(scratch))
        if args.readelf:
            compare(Path(scratch), args.cache)
