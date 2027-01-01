#!/bin/bash
# Crée UNE FOIS la clé de signature de l'APK (à lancer dans la console Bash de PythonAnywhere : bash ~/mysite/server/make-android-key.sh).
# La clé reste dans ~/omnimath-key/ : ne la mets jamais sur GitHub, garde une copie en lieu sûr (sans elle, plus de mise à jour de l'APK).
set -eu
umask 077
D="$HOME/omnimath-key"
ENVF="$(cd "$(dirname "$0")/.." && pwd)/.env"
if [ -e "$D/omnimath.p12" ]; then
  echo "La clé existe déjà dans $D : je ne la remplace pas."
else
  mkdir -p "$D"
  openssl rand -hex 16 > "$D/motdepasse.txt"
  openssl req -x509 -newkey rsa:3072 -sha256 -days 10000 -nodes -subj "/CN=OmniMath" -keyout "$D/k.pem" -out "$D/cert.pem" 2>/dev/null
  openssl pkcs12 -export -name omnimath -inkey "$D/k.pem" -in "$D/cert.pem" -out "$D/omnimath.p12" -passout "file:$D/motdepasse.txt"
  rm "$D/k.pem"
  base64 -w0 "$D/omnimath.p12" > "$D/cle-base64.txt"
fi
FP=$(openssl x509 -in "$D/cert.pem" -noout -fingerprint -sha256 | cut -d= -f2)
touch "$ENVF"
sed -i '/^ANDROID_CERT_SHA256=/d' "$ENVF"
printf '\nANDROID_CERT_SHA256=%s\n' "$FP" >> "$ENVF"
echo
echo "Empreinte ajoutée à $ENVF. Maintenant :"
echo " 1) GitHub > Settings > Secrets and variables > Actions > New repository secret"
echo "      ANDROID_KEYSTORE_B64  = contenu de $D/cle-base64.txt"
echo "      ANDROID_KEYSTORE_PASS = contenu de $D/motdepasse.txt"
echo " 2) PythonAnywhere > Web > Recharger"
echo " 3) GitHub > Actions > Run workflow (nouvel APK signé)"
