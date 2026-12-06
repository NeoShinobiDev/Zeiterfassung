#!/usr/bin/env bash
set -euo pipefail

# Erzeugt ein selbstsigniertes Zertifikat für den lokalen WLAN-Helfer.
# Aufruf: ./make-cert.sh [LAN-IP]
# Beispiel: ./make-cert.sh 192.168.1.20

IP="${1:-}"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CERT="$DIR/cert.pem"
KEY="$DIR/key.pem"

if ! command -v openssl >/dev/null 2>&1; then
  echo "openssl ist nicht installiert. Bitte zuerst installieren." >&2
  exit 1
fi

SAN="DNS:localhost,IP:127.0.0.1"
if [ -n "$IP" ]; then
  if ! printf '%s' "$IP" | grep -Eq '^[0-9]{1,3}(\.[0-9]{1,3}){3}$'; then
    echo "Bitte eine IPv4-Adresse angeben, z. B. ./make-cert.sh 192.168.1.20" >&2
    exit 1
  fi
  SAN="$SAN,IP:$IP"
fi

if [ -e "$CERT" ] || [ -e "$KEY" ]; then
  echo "cert.pem oder key.pem existiert bereits. Bitte zuerst sichern oder löschen." >&2
  exit 1
fi

openssl req -x509 -newkey rsa:2048 -sha256 -nodes \
  -keyout "$KEY" -out "$CERT" -days 397 \
  -subj "/CN=stunden-sync-helper" \
  -addext "subjectAltName=$SAN" \
  -addext "keyUsage=digitalSignature,keyEncipherment" \
  -addext "extendedKeyUsage=serverAuth"

chmod 600 "$KEY"
chmod 644 "$CERT"

echo
echo "Zertifikat erzeugt:"
echo "  $CERT"
echo "  $KEY"
echo
echo "Start:"
echo "  node \"$DIR/server.js\" --cert \"$CERT\" --key \"$KEY\""
echo
echo "Wichtig: Auf iPhone/iPad muss das Zertifikat als Profil installiert und"
echo "unter Einstellungen -> Allgemein -> Info -> Zertifikatsvertrauen"
echo "vollständig vertraut werden. Sonst lehnt Safari die Verbindung ab."
