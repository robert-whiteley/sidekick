#!/usr/bin/env bash
# Selects the Xcode every iOS build uses (ci.yml ios-build, release.yml ios, ios-sim.yml), on
# GitHub's xcode-27 runner image (macOS 27; Xcode 27.0-27.3 installed, see actions/runner-images
# images/macos/xcode-27-arm64-Readme.md). Apple refuses uploads built with an SDK older than iOS 27
# from April 2027 (ITMS-90725), so this fails unless the selected iOS SDK is 27 or later.
# Usage: scripts/use-xcode.sh [version]   (default: the newest stable Xcode 27, not a beta or RC)
set -euo pipefail
version=${1:-27.2}
app=/Applications/Xcode_$version.app
test -d "$app" || { echo "::error::$app is not on this runner"; ls -d /Applications/Xcode*.app; exit 1; }
sudo xcode-select -s "$app"
xcodebuild -version
sdk=$(xcrun --sdk iphoneos --show-sdk-version)
echo "iOS SDK $sdk"
[ "${sdk%%.*}" -ge 27 ] || { echo "::error::iOS SDK $sdk; App Store uploads need iOS 27 or later"; exit 1; }
