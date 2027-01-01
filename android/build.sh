#!/bin/bash
set -eu
umask 077
cd "$(dirname "$0")"
sdk="${SDK:?Set SDK to the Android tools directory}"
bt="$sdk/android-14"
jar="$sdk/android-34/android.jar"
out="build/Growth-V2.3.apk"
key="$HOME/.local/share/personal-growth-workspace/android-signing"
mkdir -p "$key" classes build
if [ ! -f "$key/growth.jks" ]; then
 openssl rand -hex 24 > "$key/pass"
 keytool -genkeypair -keystore "$key/growth.jks" -storepass:file "$key/pass" -alias growth -keyalg RSA -keysize 3072 -validity 10000 -dname CN=Growth
fi
javac -encoding UTF-8 -source 8 -target 8 -classpath "$jar" -d classes Main.java Daily.java Reports.java Online.java LocalSync.java
"$bt/d8" --min-api 26 --lib "$jar" --output . classes/local/lin/growth/*.class
"$bt/aapt" package -f -M AndroidManifest.xml -S res -A assets -I "$jar" -F base.apk
"$bt/aapt" add base.apk classes.dex
"$bt/zipalign" -f 4 base.apk aligned.apk
"$bt/apksigner" sign --ks "$key/growth.jks" --ks-pass file:"$key/pass" --v4-signing-enabled false --out "$out" aligned.apk
"$bt/apksigner" verify --verbose "$out"
"$bt/aapt" dump badging "$out"|head -7
