#!/usr/bin/env bash
# Compila o APK do Vellum (Android 11+, minSdk 30) sem Gradle.
#
# Pré-requisitos:
#   - JDK (javac) e python3
#   - Android SDK com platforms/android-34 e build-tools recentes
#     (variável ANDROID_SDK; padrão /opt/android-sdk)
#   - aapt2 executável na arquitetura da máquina. Em x86_64 use o do
#     build-tools; em ARM64 o binário do SDK é x86 e não roda — aponte
#     AAPT2=/caminho/do/aapt2-arm64 (no aparelho original: /opt/tools/aapt2).
#
# Uso: ./build-apk.sh [saida.apk]
set -euo pipefail
cd "$(dirname "$0")"

SDK="${ANDROID_SDK:-/opt/android-sdk}"
AJ="$SDK/platforms/android-34/android.jar"
BT="$(ls -d "$SDK"/build-tools/*/ | sort -V | tail -1)"
BT="${BT%/}"

AAPT2="${AAPT2:-}"
if [ -z "$AAPT2" ]; then
  if [ -x /opt/tools/aapt2 ]; then AAPT2=/opt/tools/aapt2;
  else AAPT2="$BT/aapt2"; fi
fi

VERSION="$(grep -o 'android:versionName="[^"]*"' AndroidManifest.xml | cut -d'"' -f2)"
OUT="${1:-../Vellum-${VERSION}-android11+.apk}"

# 1) sincroniza o web atual para dentro do APK
if [ -d ../bookstudio/web ]; then
  rm -rf assets/www
  cp -r ../bookstudio/web assets/www
fi

rm -rf build/classes build/dex build/compiled build/unsigned.apk build/aligned.apk
mkdir -p build/classes build/dex build/compiled

# 2) recursos + Java (bytecode 8 p/ o d8) + dex (min-api 30)
"$AAPT2" compile --dir res -o build/compiled/res.zip
# shellcheck disable=SC2046
javac -source 8 -target 8 -Xlint:-options -encoding UTF-8 -cp "$AJ" \
  -d build/classes $(find src -name '*.java')
# shellcheck disable=SC2046
"$BT/d8" --lib "$AJ" --min-api 30 --output build/dex $(find build/classes -name '*.class')

# 3) linka recursos/assets e injeta o dex
"$AAPT2" link -o build/unsigned.apk -I "$AJ" --manifest AndroidManifest.xml \
  -A assets --auto-add-overlay build/compiled/res.zip \
  --min-sdk-version 30 --target-sdk-version 34
python3 -c "import zipfile;z=zipfile.ZipFile('build/unsigned.apk','a',zipfile.ZIP_STORED);z.write('build/dex/classes.dex','classes.dex');z.close()"

# 4) zipalign (python, mantem resources.arsc STORED) e assina
python3 tools/zipalign.py build/unsigned.apk build/aligned.apk 4
: "${VELLUM_KS_PASS:?Defina VELLUM_KS_PASS=... (senha da chave de assinatura)}"
"$BT/apksigner" sign --ks build/vellum.keystore --ks-pass pass:$VELLUM_KS_PASS \
  --key-pass pass:$VELLUM_KS_PASS --ks-key-alias vellum --out "$OUT" build/aligned.apk
rm -f "${OUT}.idsig"

"$BT/apksigner" verify --verbose "$OUT" | head -4
"$AAPT2" dump badging "$OUT" | head -5
echo "OK: $OUT"
