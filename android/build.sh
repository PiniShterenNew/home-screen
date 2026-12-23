#!/bin/bash
# Builds home.apk without Gradle. Needs JDK 11+, and SDK= an Android SDK with build-tools 36.0.0 and platform android-31.
set -e
cd "$(dirname "$0")"
BT=$SDK/build-tools/36.0.0; JAR=$SDK/platforms/android-31/android.jar
rm -rf out; mkdir -p out/classes
$BT/aapt2 compile --dir res -o out/res.zip
$BT/aapt2 link -o out/base.apk -I $JAR --manifest AndroidManifest.xml -A assets \
  --min-sdk-version 28 --target-sdk-version 31 --version-code ${VERSION:-1} --version-name 1.${VERSION:-1} out/res.zip
javac -nowarn --release 8 -classpath $JAR -d out/classes $(find src -name '*.java')
$BT/d8 --release --min-api 28 --lib $JAR --output out $(find out/classes -name '*.class')
(cd out && python3 -c "import zipfile; zipfile.ZipFile('base.apk','a').write('classes.dex')")
$BT/zipalign -f 4 out/base.apk out/aligned.apk
[ -f home.jks ] || keytool -genkeypair -keystore home.jks -storepass android -alias home -keyalg RSA -validity 10000 -dname CN=home
$BT/apksigner sign --ks home.jks --ks-pass pass:android --out home.apk out/aligned.apk
rm -rf out; ls -la home.apk
