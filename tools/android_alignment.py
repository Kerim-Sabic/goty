"""Check 64-bit native inputs or an Android archive without extracting or running code."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from struct import unpack_from
from zipfile import ZIP_STORED, ZipFile

PAGE = 16 * 1024
MACHINE = {"arm64-v8a": 183, "x86_64": 62}
LEGACY = {"armeabi-v7a", "x86"}
LOAD, RELRO, WRITE = 1, 0x6474E552, 2


def require(condition, message):
    if not condition:
        raise ValueError(message)


def inspect_elf(data, abi):
    """Check load mappings and the last page protected by GNU_RELRO."""
    require(len(data) >= 64 and data[:7] == b"\x7fELF\x02\x01\x01", "expected little-endian ELF64")
    kind, machine = unpack_from("<HH", data, 16)
    require(kind == 3 and machine == MACHINE[abi], "ABI or shared object type mismatch")
    table = unpack_from("<Q", data, 32)[0]
    size, count = unpack_from("<HH", data, 54)
    require(size == 56 and 0 < count < 65535 and 64 <= table <= len(data) - count * size,
            "invalid program header table")
    loads, ends = [], []
    for i in range(count):
        tag, flags, off, va, _, disk, mem, align = unpack_from("<IIQQQQQQ", data, table + size * i)
        if tag == LOAD:
            require(disk <= mem and off + disk <= len(data), "invalid LOAD data range")
            require(align >= PAGE and (align & (align - 1)) == 0, "LOAD alignment below 16 KB or invalid")
            require(va % align == off % align, "LOAD offset and address disagree")
            loads.append((va, va + mem, flags))
        elif tag == RELRO and mem:
            ends.append((va, va + mem))
    require(loads, "missing LOAD segments")
    for start, end in ends:
        # The linker may pad the last protected page beyond the segment.
        require(any(lo <= start < hi for lo, hi, _ in loads), "unmapped RELRO start")
        if end % PAGE:
            rounded = end + PAGE - end % PAGE
            for lo, hi, flags in loads:
                require(not (flags & WRITE and lo < rounded and hi > end),
                        "writable data shares final 16 KB RELRO page")
    return len(loads)


def payload_offset(handle, item):
    # The local extra field used for zip alignment can differ from the central one.
    handle.seek(item.header_offset)
    header = handle.read(30)
    require(len(header) == 30 and header[:4] == b"PK\x03\x04", "bad local header")
    name, extra = unpack_from("<HH", header, 26)
    return item.header_offset + 30 + name + extra


def inspect_archive(path):
    """Return a map from physical entries to SHA-256, including duplicate library names."""
    path = Path(path)
    kind = path.suffix.lower()
    require(kind in (".apk", ".aar", ".aab"), "expected an APK, AAB or AAR")
    result, compressed, legacy = {}, [], 0
    with ZipFile(path) as archive, path.open("rb") as stream:
        for item in archive.infolist():
            name = item.filename
            if not name.endswith(".so"):
                continue
            pieces = name.split("/")
            if kind == ".aab":
                if len(pieces) < 2 or pieces[1] != "lib":
                    continue
                pieces = pieces[1:]
            if pieces[0] != ("jni" if kind == ".aar" else "lib"):
                continue
            require(len(pieces) == 3, f"{name} has an unexpected path")
            abi = pieces[1]
            if abi in LEGACY:
                legacy += 1
                continue
            require(abi in MACHINE, f"unreviewed architecture {abi}")
            require(name not in result, f"duplicate {name}")
            require(0 < item.file_size <= 512 * 1024 * 1024, f"review size of {name}")
            data = archive.read(item)
            try:
                inspect_elf(data, abi)
            except ValueError as error:
                raise ValueError(f"{path.name} / {name} / {error}") from error
            if kind == ".apk":
                if item.compress_type == ZIP_STORED:
                    require(payload_offset(stream, item) % PAGE == 0, f"unaligned APK payload {name}")
                else:
                    compressed.append(name)
            result[name] = sha256(data).hexdigest()
    require(result, f"{path.name} has no packaged 64-bit libraries to check")
    return result, compressed, legacy


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("archives", type=Path, nargs="+")
    args = parser.parse_args()
    for filename in args.archives:
        native, packed, skipped = inspect_archive(filename)
        for lib, digest in sorted(native.items()):
            print(lib, digest)
        print(f"{filename.name} passed ELF inspection for {len(native)} 64-bit entries. "
              f"Skipped {skipped} 32-bit entries.")
        if filename.suffix.lower() != ".apk":
            print("APK ZIP alignment remains unchecked. Inspect generated APKs separately.")
        else:
            print(f"{len(native)-len(packed)} uncompressed native payloads aligned. "
                  f"{len(packed)} compressed payloads require extraction on install.")
