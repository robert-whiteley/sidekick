#!/usr/bin/env python3
"""Hardlink identical files across several node_modules folders to give the disk back.

    python3 scripts/dedupe-node-modules.py [--min-size BYTES] [--dry-run] DIR...

The first DIR holding a file at a relative path keeps it; the same path in a later DIR becomes a
hardlink to it when the bytes, the size and the permissions are identical. Symlinks, small files
and files already linked are left alone; a file that cannot be linked (another volume, a race
with an install) is skipped. Each swap is a link under a temporary name and an atomic rename, so
a reader never sees a missing file. Prints one line: how many files and bytes were saved.
"""
import argparse
import filecmp
import os
import sys


def dedupe(roots, min_size=1024, dry_run=False):
    """Returns (files_linked, bytes_saved)."""
    first = {}  # relative path -> (path, size, mode, inode, device)
    linked = saved = 0
    for root in roots:
        if not os.path.isdir(root):
            continue
        for dirpath, _dirs, names in os.walk(root):
            for name in names:
                path = os.path.join(dirpath, name)
                try:
                    st = os.lstat(path)
                except OSError:
                    continue
                if not os.path.isfile(path) or os.path.islink(path) or st.st_size < min_size:
                    continue
                rel = os.path.relpath(path, root)
                seen = first.get(rel)
                if seen is None:
                    first[rel] = (path, st.st_size, st.st_mode, st.st_ino, st.st_dev)
                    continue
                keep, size, mode, ino, dev = seen
                if (ino, dev) == (st.st_ino, st.st_dev) or size != st.st_size or mode != st.st_mode:
                    continue
                if dev != st.st_dev:
                    continue
                try:
                    if not filecmp.cmp(keep, path, shallow=False):
                        continue
                    if not dry_run:
                        tmp = path + '.dedupe-tmp'
                        os.link(keep, tmp)
                        os.replace(tmp, path)
                    linked += 1
                    saved += st.st_size
                except OSError:
                    continue
    return linked, saved


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('dirs', nargs='+')
    ap.add_argument('--min-size', type=int, default=1024)
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args(argv)
    linked, saved = dedupe(a.dirs, a.min_size, a.dry_run)
    print(f'{"would link" if a.dry_run else "linked"} {linked} files, saved {saved} bytes')
    return 0


if __name__ == '__main__':
    sys.exit(main())
