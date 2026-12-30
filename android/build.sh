#!/bin/sh
# Necesita: aapt, dalvik-exchange, zipalign, apksigner y android.jar
set -e
cd "$(dirname "$0")"
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
rm -rf out && mkdir -p out/classes out/assets
cp ../dist/Candil.html out/assets/index.html
javac -nowarn --release 8 -cp "$JAR" -d out/stubs stubs/android/webkit/*.java
javac -nowarn --release 8 -cp "$JAR:out/stubs" -d out/classes src/com/candil/escritura/*.java
dalvik-exchange --dex --output=out/classes.dex out/classes
aapt package -f -M AndroidManifest.xml -S res -A out/assets -I "$JAR" -F out/base.apk
(cd out && zip -q base.apk classes.dex)
zipalign -f 4 out/base.apk out/aligned.apk
# la clave de firma y su contraseña son privadas: nunca se suben a un repositorio
PASS=${CANDIL_PASS:-$(cat candil.pass 2>/dev/null || true)}
[ -n "$PASS" ] || { echo "Define CANDIL_PASS o crea android/candil.pass"; exit 1; }
[ -f candil.keystore ] || keytool -genkeypair -keystore candil.keystore -storepass "$PASS" -keypass "$PASS" -alias candil -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Candil"
CANDIL_PASS="$PASS" apksigner sign --ks candil.keystore --ks-pass env:CANDIL_PASS --key-pass env:CANDIL_PASS --out ../dist/Candil.apk out/aligned.apk
apksigner verify --min-sdk-version 24 ../dist/Candil.apk && echo APK OK
