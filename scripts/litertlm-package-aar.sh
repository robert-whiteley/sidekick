#!/usr/bin/env bash
# Builds the patched litertlm-android AAR from Google's published one plus our own build of the
# JNI library and Kotlin classes (third_party/litertlm/README.md). Used by litertlm-aar.yml:
#
#   scripts/litertlm-package-aar.sh <dir with arm64-v8a/liblitertlm_jni.so, x86_64/liblitertlm_jni.so
#                                     and classes.jar> <maven repo dir>
#
# Everything in Google's AAR stays (manifest, proguard rules, resources, the dependency list in the
# POM) except the Kotlin classes and the JNI library of the two ABIs the app ships (arm64-v8a for
# phones, x86_64 for the emulator); the 32-bit ABIs are dropped, as the app builds neither.
set -euo pipefail
built=$(cd "$1" && pwd)
mkdir -p "$2"
repo=$(cd "$2" && pwd)
here=$(cd "$(dirname "$0")/.." && pwd)
# shellcheck disable=SC1091
. "$here/third_party/litertlm/VERSION"
work=$(mktemp -d)
base=com/google/ai/edge/litertlm/litertlm-android
stock="litertlm-android-$UPSTREAM_MAVEN"
for host in https://dl.google.com/dl/android/maven2 https://repo1.maven.org/maven2; do
  if curl -fsSL -o "$work/$stock.aar" "$host/$base/$UPSTREAM_MAVEN/$stock.aar" &&
    curl -fsSL -o "$work/$stock.pom" "$host/$base/$UPSTREAM_MAVEN/$stock.pom"; then
    break
  fi
done
[ -s "$work/$stock.aar" ] && [ -s "$work/$stock.pom" ] || { echo "cannot download $stock" >&2; exit 1; }
echo "stock AAR:"
unzip -l "$work/$stock.aar"
mkdir "$work/aar"
unzip -q "$work/$stock.aar" -d "$work/aar"
# Only the two ABIs we built.
find "$work/aar/jni" -mindepth 1 -maxdepth 1 -type d ! -name arm64-v8a ! -name x86_64 -exec rm -rf {} +
for abi in arm64-v8a x86_64; do
  mkdir -p "$work/aar/jni/$abi"
  [ -f "$work/aar/jni/$abi/liblitertlm_jni.so" ] || echo "note: stock AAR had no jni/$abi/liblitertlm_jni.so"
  cp "$built/$abi/liblitertlm_jni.so" "$work/aar/jni/$abi/liblitertlm_jni.so"
done
cp "$built/classes.jar" "$work/aar/classes.jar"
out="$repo/$base/$PATCHED_VERSION"
mkdir -p "$out"
rm -f "$out"/*
(cd "$work/aar" && zip -q -r -X "$out/litertlm-android-$PATCHED_VERSION.aar" .)
sed "s|<version>$UPSTREAM_MAVEN</version>|<version>$PATCHED_VERSION</version>|" "$work/$stock.pom" \
  >"$out/litertlm-android-$PATCHED_VERSION.pom"
grep -q "<version>$PATCHED_VERSION</version>" "$out/litertlm-android-$PATCHED_VERSION.pom" ||
  { echo "the POM's own version was not rewritten" >&2; exit 1; }
echo "patched AAR:"
unzip -l "$out/litertlm-android-$PATCHED_VERSION.aar"
ls -l "$out"
