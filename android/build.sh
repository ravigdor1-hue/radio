#!/bin/sh
# Builds the signed APK without Gradle or the full Android SDK.
# Needs (Ubuntu): apt install aapt zipalign apksigner dalvik-exchange openjdk-21-jdk
# and android-all jars from Maven Central (Robolectric) for the framework:
#   API29_JAR: org/robolectric/android-all/10-robolectric-5803371  (resource linking)
#   API35_JAR: org/robolectric/android-all/15-robolectric-14663667-2 (compiling Java)
# Usage: KS=radio-release.keystore KS_PASS=... API29_JAR=... API35_JAR=... ./build.sh
# Before each Galaxy Store update, raise versionCode/versionName in AndroidManifest.xml.
set -e
cd "$(dirname "$0")"
VC=$(sed -n 's/.*versionCode="\([0-9]*\)".*/\1/p' AndroidManifest.xml)
VN=$(sed -n 's/.*versionName="\([^"]*\)".*/\1/p' AndroidManifest.xml)
rm -rf build && mkdir -p build/gen build/classes
aapt2 compile --dir res -o build/res.zip
aapt2 link -o build/unsigned.apk -I "$API29_JAR" --manifest AndroidManifest.xml --java build/gen build/res.zip \
  --min-sdk-version 24 --target-sdk-version 35 --version-code "$VC" --version-name "$VN"
javac --release 8 -classpath "$API35_JAR" -d build/classes $(find src build/gen -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output=build/classes.dex build/classes
(cd build && zip -q -j unsigned.apk classes.dex)
zipalign -f -p 4 build/unsigned.apk build/aligned.apk
apksigner sign --ks "$KS" --ks-key-alias radio --ks-pass "pass:$KS_PASS" --min-sdk-version 24 --out "build/radio-$VN.apk" build/aligned.apk
apksigner verify "build/radio-$VN.apk" && echo "Built build/radio-$VN.apk"
