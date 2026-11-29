#!/usr/bin/env bash
# The emulator test build without Gradle when only JavaScript changed
# (.github/workflows/android-emu.yml): an APK whose native side is the same (same native
# fingerprint, the app's runtime version) is kept in the cache, and its JavaScript bundle is
# swapped for this commit's. About three minutes instead of a Gradle build of about 25.
#
#   scripts/android-repack.sh fingerprint              this commit's native fingerprint
#   scripts/android-repack.sh bundle <dir>             the bundle as the Gradle build makes it
#                                                      (same commands and flags): Hermes bytecode
#                                                      in <dir>/index.android.bundle, the assets
#                                                      it needs in <dir>/res, their checksums in
#                                                      <dir>/assets.txt
#   scripts/android-repack.sh same <apk> <dir>         exit 0 when the APK holds exactly that
#                                                      bundle: run after a Gradle build, it shows
#                                                      that `bundle` makes what Gradle makes
#   scripts/android-repack.sh repack <apk> <dir> <out> the APK with <dir>'s bundle, aligned and
#                                                      signed with a throwaway debug key
#
# Only the bundle is swapped, so the caller must make sure nothing else would differ: the same
# fingerprint, the same assets.txt (pictures and fonts the bundle asks for are files in the APK),
# and a base APK for which `same` passed.
set -euo pipefail
cd "$(dirname "$0")/.."

cmd=${1:-}
case "$cmd" in
  fingerprint)
    # The runtime version under app.json's "fingerprint" policy, as scripts/ship-kind.mjs reads it.
    npx expo-updates runtimeversion:resolve --platform android |
      node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).runtimeVersion'
    ;;
  bundle)
    out=$2
    rm -rf "$out"
    mkdir -p "$out/res"
    # As android/app/build.gradle (Expo's template) and React Native's BundleHermesCTask run it.
    entry=$(node -e "require('expo/scripts/resolveAppEntry')" "$PWD" android absolute)
    cli=$(node --print "require.resolve('@expo/cli', { paths: [require.resolve('expo/package.json')] })")
    node "$cli" export:embed --platform android --dev false --reset-cache \
      --entry-file "$(realpath --relative-to="$PWD" "$entry")" \
      --bundle-output "$out/index.android.bundle" --assets-dest "$out/res" \
      --sourcemap-output "$out/index.android.bundle.packager.map" --minify false
    hermes=$(dirname "$(node --print "require.resolve('hermes-compiler/package.json', { paths: [require.resolve('react-native/package.json')] })")")
    case "$(uname -s)" in Darwin) os=osx-bin ;; *) os=linux64-bin ;; esac
    "$hermes/hermesc/$os/hermesc" -w -emit-binary -max-diagnostic-width=80 \
      -out "$out/index.android.bundle.hbc" "$out/index.android.bundle" -O -output-source-map
    mv "$out/index.android.bundle.hbc" "$out/index.android.bundle"
    rm -f "$out"/*.map
    (cd "$out/res" && find . -type f | LC_ALL=C sort | xargs -r sha256sum) >"$out/assets.txt"
    echo "bundle $(sha256sum <"$out/index.android.bundle" | cut -c1-16), $(wc -l <"$out/assets.txt") assets"
    ;;
  same)
    apk=$2 dir=$3
    in_apk=$(unzip -p "$apk" assets/index.android.bundle | sha256sum | cut -d' ' -f1)
    made=$(sha256sum <"$dir/index.android.bundle" | cut -d' ' -f1)
    echo "bundle in the APK $in_apk, made here $made"
    [ "$in_apk" = "$made" ]
    ;;
  repack)
    apk=$2 dir=$3 out=$4
    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT
    cp "$apk" "$tmp/app.apk"
    mkdir -p "$tmp/in/assets"
    cp "$dir/index.android.bundle" "$tmp/in/assets/"
    # The old signature goes; the bundle is stored uncompressed, as Gradle stores it.
    zip -q -d "$tmp/app.apk" 'META-INF/*.SF' 'META-INF/*.RSA' 'META-INF/*.DSA' 'META-INF/*.EC' \
      'META-INF/MANIFEST.MF' >/dev/null 2>&1 || true
    (cd "$tmp/in" && zip -q -0 -X "$tmp/app.apk" assets/index.android.bundle)
    tools=$(ls -d "${ANDROID_HOME:?ANDROID_HOME is not set}"/build-tools/* | sort -V | tail -1)
    "$tools/zipalign" -P 16 -f 4 "$tmp/app.apk" "$tmp/aligned.apk" 2>/dev/null ||
      "$tools/zipalign" -p -f 4 "$tmp/app.apk" "$tmp/aligned.apk"
    keytool -genkeypair -keystore "$tmp/debug.keystore" -storepass android -keypass android \
      -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 30 \
      -dname 'CN=Android Debug,O=Android,C=US' >/dev/null 2>&1
    mkdir -p "$(dirname "$out")"
    "$tools/apksigner" sign --ks "$tmp/debug.keystore" --ks-pass pass:android \
      --key-pass pass:android --out "$out" "$tmp/aligned.apk"
    "$tools/apksigner" verify "$out"
    rm -f "$out.idsig"
    scripts/android-repack.sh same "$out" "$dir"
    ;;
  *)
    sed -n '2,20p' "$0"
    exit 2
    ;;
esac
