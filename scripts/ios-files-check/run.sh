#!/usr/bin/env bash
# The iPhone side's export, backup and restore with 5,500 made-up files, on a Mac (CI, ios-build): how
# long they take, that nothing is left after a stop or a full storage, and that the zip opens in other
# tools (unzip and Python) with the same files in it, also a zip of more than 4 GB.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
work=$(mktemp -d)
ios=modules/sidekick-native/ios
xcrun swiftc -swift-version 5 -O -o "$work/check" "$ios/ExportZip.swift" "$ios/Backup.swift" "$ios/Files.swift" scripts/ios-files-check/main.swift
"$work/check" "$work"
unzip -tqq "$work/out put/Export.zip"
python3 - "$work" <<'PY'
import os, sys, zipfile
work = sys.argv[1]
z = zipfile.ZipFile(f'{work}/out put/Export.zip')
assert z.testzip() is None
names = z.namelist()
assert len(names) == len(set(names)) == 5502, len(names)
assert z.read('memory.json').decode() == '{"note":"h\u00e9ron"}'
assert 'photos/h\u00e9ron.jpg' in names
for n in (0, 1234, 5499):
    name = f'h{n // 100}/{n}.jpg'
    assert z.read(f'thumbs/{name}') == open(f'{work}/thumbs/{name}', 'rb').read()
big = zipfile.ZipFile(f'{work}/Big.zip')
assert big.testzip() is None
assert big.getinfo('video/big.mov').file_size == 5 << 30
assert big.read('memory.json') == z.read('memory.json')
print('ok: unzip and Python read the exports')
PY
