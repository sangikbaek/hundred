#!/usr/bin/env bash
# Builds BrickRacer.apk with the Ubuntu/Debian Android packages:
#   apt-get install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
# usage: ./build.sh <game.html> <keystore.jks> <keystore-password> [out.apk]
set -euo pipefail
GAME=$(realpath "$1") KS=$(realpath "$2") PASS=$3 OUT=$(realpath -m "${4:-BrickRacer.apk}")
cd "$(dirname "$0")"
SDK=/usr/lib/android-sdk/platforms/android-23/android.jar
rm -rf build && mkdir -p build/classes assets
cp "$GAME" assets/index.html
javac --release 8 -Xlint:-options -classpath "$SDK" -d build/classes src/kr/hundred/brickracer/MainActivity.java
dalvik-exchange --dex --min-sdk-version=21 --output=build/classes.dex build/classes
aapt package -f -M AndroidManifest.xml -S res -A assets -I "$SDK" -F build/app.unsigned.apk
(cd build && aapt add -v app.unsigned.apk classes.dex)
zipalign -f -p 4 build/app.unsigned.apk build/app.aligned.apk
apksigner sign --ks "$KS" --ks-pass "pass:$PASS" --key-pass "pass:$PASS" --out "$OUT" build/app.aligned.apk
apksigner verify --verbose "$OUT"
