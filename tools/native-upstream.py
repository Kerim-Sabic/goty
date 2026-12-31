"""Trace native notices to pinned upstream releases and verify their text.

    python3 -B tools/native-upstream.py --fetch     # read-only HTTPS into the cache, then verify
    python3 -B tools/native-upstream.py             # offline: verify local inputs and cached text
    python3 -B tools/native-upstream.py --json report.json

The manifest (tools/native-upstream.json) separates "linked" notices, whose
exact revision follows from pinned local inputs, from "candidate" notices,
whose revision is plausible but unproven. Every cached text is pinned by
SHA-256, and so are its copyright and attribution lines. A changed text, a
moved tag or branch, or a local version change fails the check. --record writes
the current hashes into the manifest; review the texts before recording.
Fetching accepts only small text files from the listed hosts.
"""
from argparse import ArgumentParser
from base64 import b64decode
from hashlib import sha1, sha256
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import Request, urlopen
from zipfile import ZipFile
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "tools/native-upstream.json"
CACHE = ROOT / ".cache/native-upstream"
HOSTS = {"raw.githubusercontent.com", "api.github.com", "repo1.maven.org", "android.googlesource.com",
         "skia.googlesource.com", "chromium.googlesource.com"}
LIMIT = 1 << 20
ATTRIBUTION = re.compile(r"(?i)\bcopyright\b|\(c\)|©|\ball rights reserved\b")
ANDROID = {
    "double-conversion-license": "double-conversion (Android)",
    "fbjni-license": "fbjni (Android)",
    "folly-license": "Folly (Android)",
    "glog-copying": "glog (Android)",
    "hermes-license": "Hermes (Android)",
    "libcxx-license": "LLVM libc++ (Android)",
    "libcxxabi-license": "LLVM libc++abi (Android)",
}


def h256(data):
    return sha256(data).hexdigest()


def rel(path, root):
    try:
        return Path(path).resolve().relative_to(root.resolve()).as_posix()
    except ValueError:
        return Path(path).name


def fetch(url):
    """Read-only HTTPS GET of a small text file from an allowed host."""
    parts = urlparse(url)
    if parts.scheme != "https" or parts.hostname not in HOSTS:
        raise ValueError(f"host not allowed: {parts.hostname}")
    request = Request(url, headers={"User-Agent": "native-upstream-check", "Accept": "*/*"})
    with urlopen(request, timeout=60) as response:
        final = urlparse(response.geturl())
        if final.scheme != "https" or final.hostname not in HOSTS:
            raise ValueError(f"redirect to a host that is not allowed: {final.hostname}")
        data = response.read(LIMIT + 1)
    if len(data) > LIMIT:
        raise ValueError("response larger than 1 MB")
    if "format=TEXT" in url:
        data = b64decode(data)
    elif "format=JSON" in url and data.startswith(b")]}'"):
        data = data[4:].lstrip(b"\n")
    if b"\0" in data:
        raise ValueError("response is not text")
    return data


def passage(text):
    lines = [line.strip() for line in text.decode("utf8", "replace").splitlines() if ATTRIBUTION.search(line)]
    return lines, h256("\n".join(lines).encode())


def pointer(data, path):
    value = json.loads(data)
    for key in path.split("."):
        value = value[key]
    return value


def git_blob(path):
    data = path.read_bytes()
    return sha1(b"blob %d\0" % len(data) + data).hexdigest()


def toml_value(text, key):
    found = re.findall(rf'^{re.escape(key)}\s*=\s*"([^"]*)"', text, re.MULTILINE)
    return found[0] if len(found) == 1 else None


def check_local(item, root, cache, errors):
    file = root / item.get("file", item.get("dir", ""))
    kind = item["check"]
    label = f"{kind} {item.get('file', item.get('dir'))}" + (f" {item['key']}" if "key" in item else "")
    if not file.exists():
        errors.append(f"missing local input: {label}")
        return
    if kind == "sha1":
        h = sha1()
        with file.open("rb") as f:
            for part in iter(lambda: f.read(1 << 20), b""):
                h.update(part)
        ok = h.hexdigest() == item["expect"]
    elif kind == "text":
        ok = item["expect"] in file.read_text("utf8", "replace")
    elif kind == "toml":
        ok = toml_value(file.read_text("utf8"), item["key"]) == item["expect"]
    elif kind == "json":
        ok = json.loads(file.read_text("utf8")).get(item["key"]) == item["expect"]
    elif kind == "zip":
        with ZipFile(file) as archive:
            ok = item["member"] in archive.namelist() and item["expect"].encode() in archive.read(item["member"])
    elif kind == "blobs":
        listing = cache / item["listing"]
        if not listing.is_file():
            errors.append(f"missing cached listing {item['listing']}")
            return
        upstream = {e["name"]: e["id"] for e in json.loads(listing.read_bytes())["entries"] if e["type"] == "blob"}
        local = {p.name: git_blob(p) for p in file.iterdir() if p.is_file()}
        ok = bool(local) and all(upstream.get(n) == b for n, b in local.items())
        item["_matched"] = sum(upstream.get(n) == b for n, b in local.items())
    else:
        raise ValueError(f"unknown check {kind}")
    if not ok:
        errors.append(f"local input differs: {label}")


def check_meta(meta, cache, errors):
    path = cache / meta["id"]
    if not path.is_file():
        errors.append(f"missing cached metadata {meta['id']}")
        return
    data = path.read_bytes()
    if meta.get("sha256") and h256(data) != meta["sha256"]:
        errors.append(f"changed metadata {meta['id']}")
    if "json" in meta and "expect" in meta and pointer(data, meta["json"]) != meta["expect"]:
        errors.append(f"upstream moved: {meta['id']} no longer resolves to {meta['expect'][:12]}")
    if "prefix" in meta and not data.decode("ascii", "replace").strip().startswith(meta["prefix"]):
        errors.append(f"published checksum differs: {meta['id']}")
    for needle in meta.get("contains", []):
        if needle.encode() not in data:
            errors.append(f"{meta['id']} no longer pins {needle}")


def verify(manifest, root=ROOT, cache=CACHE):
    report = []
    for comp in manifest["components"]:
        errors = []
        for item in comp["local"]:
            check_local(item, root, cache, errors)
        for meta in comp["meta"]:
            check_meta(meta, cache, errors)
        notices = []
        for n in comp["notices"]:
            path = cache / n["id"]
            entry = dict(id=n["id"], status=n["status"], url=n["url"], cache=rel(path, root))
            if not path.is_file():
                errors.append(f"missing cached text {n['id']}")
            else:
                data = path.read_bytes()
                lines, digest = passage(data)
                entry.update(sha256=h256(data), attribution=lines)
                if not n.get("sha256"):
                    errors.append(f"unrecorded text {n['id']}")
                elif h256(data) != n["sha256"]:
                    errors.append(f"changed text {n['id']}")
                if n.get("passage_sha256") and digest != n["passage_sha256"]:
                    errors.append(f"changed attribution {n['id']}")
                if not lines and n.get("attribution", True):
                    errors.append(f"no attribution line in {n['id']}")
            if n.get("why"):
                entry["why"] = n["why"]
            notices.append(entry)
        blobs = [i["_matched"] for i in comp["local"] if "_matched" in i]
        report.append(dict(id=comp["id"], name=comp["name"], basis=comp["basis"], ok=not errors, errors=errors,
                           header_files_matched=blobs[0] if blobs else None, notices=notices))
    return report


def android_texts(report, cache):
    """Use only reviewed linked ids with unchanged original attribution and text."""
    if any(not c["ok"] for c in report):
        raise ValueError("unverified upstream inputs")
    linked = [n for c in report for n in c["notices"] if n["status"] == "linked"]
    if sorted(n["id"] for n in linked) != sorted(ANDROID):
        raise ValueError("linked notice inventory changed")
    entries = []
    for n in sorted(linked, key=lambda item: ANDROID[item["id"]].lower()):
        key = n["id"]
        data = (cache / key).read_bytes()
        if h256(data) != n["sha256"]:
            raise ValueError("notice changed after verification: " + key)
        entries.append(dict(id=key, title=ANDROID[key], body=data.decode("utf8")))
    return entries


def download(manifest, cache):
    cache.mkdir(parents=True, exist_ok=True)
    problems = []
    for comp in manifest["components"]:
        for item in comp["meta"] + comp["notices"]:
            try:
                (cache / item["id"]).write_bytes(fetch(item["url"]))
            except Exception as error:  # report every failure, keep going
                problems.append(f"fetch failed {item['id']}: {error}")
    return problems


def record(manifest, cache):
    for comp in manifest["components"]:
        for meta in comp["meta"]:
            path = cache / meta["id"]
            if path.is_file() and urlparse(meta["url"]).hostname != "api.github.com":
                meta["sha256"] = h256(path.read_bytes())
        for n in comp["notices"]:
            path = cache / n["id"]
            if path.is_file():
                data = path.read_bytes()
                n["sha256"] = h256(data)
                n["passage_sha256"] = passage(data)[1]


def main(argv=None):
    parser = ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--manifest", type=Path, default=MANIFEST)
    parser.add_argument("--cache", type=Path, default=CACHE)
    parser.add_argument("--fetch", action="store_true", help="download metadata and texts first (read-only HTTPS)")
    parser.add_argument("--record", action="store_true", help="write current cached hashes into the manifest")
    generate = parser.add_mutually_exclusive_group()
    generate.add_argument("--write-android", action="store_true", help="refresh the seven reviewed Android library notices")
    generate.add_argument("--check-android", action="store_true", help="compare the in-app notices to verified original texts")
    parser.add_argument("--json", type=Path)
    args = parser.parse_args(argv)
    if (args.write_android or args.check_android) and (args.record or args.manifest != MANIFEST):
        parser.error("use the reviewed manifest without --record for app credits")
    root = args.root.resolve()
    manifest = json.loads(args.manifest.read_text("utf8"))
    problems = download(manifest, args.cache) if args.fetch else []
    if args.record:
        record(manifest, args.cache)
        args.manifest.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
    report = verify(manifest, root, args.cache)
    for comp in report:
        print(f"[{'ok' if comp['ok'] else 'FAIL'}] {comp['name']}")
        for n in comp["notices"]:
            print(f"   {n['status']:9} {n['id']}: {len(n.get('attribution', []))} attribution lines")
        for e in comp["errors"]:
            print("   error:", e)
    for p in problems:
        print("error:", p)
    linked = sum(n["status"] == "linked" for c in report for n in c["notices"])
    print(f"{linked} linked and {sum(len(c['notices']) for c in report) - linked} candidate texts, "
          f"{sum(len(c['errors']) for c in report) + len(problems)} errors")
    if args.json:
        args.json.write_text(json.dumps(dict(components=report, fetch_errors=problems), indent=2,
                                        ensure_ascii=False) + "\n", encoding="utf8")
    if problems or any(not c["ok"] for c in report):
        return 1
    if args.write_android or args.check_android:
        out = root / "licenses/in-app/android.json"
        data = android_texts(report, args.cache)
        if args.write_android:
            out.write_bytes((json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode())
        if not out.is_file() or json.loads(out.read_text("utf8")) != data:
            print("error: Android library notices do not match the verified texts")
            return 1
        print(f"Verified {len(data)} in-app Android library notices")
    return 0


if __name__ == "__main__":
    sys.exit(main())
