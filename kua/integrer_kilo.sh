#!/usr/bin/env bash
# Integre l'extension de Kilo Code comme extension d'office de l'application construite.
# PROVISOIRE : notre propre version de l'agent la remplacera (voir KUA.md).
#
# Usage : kua/integrer_kilo.sh <chemin de Kua.app>
# L'archive est prise sur Open VSX et refusee si son SHA-256 n'est pas celui attendu.

set -euo pipefail

KILO_VERSION="7.8.40"
KILO_CIBLE="darwin-x64"
KILO_SHA256="d12fba0686819332ae178e0b889930529caf4d6cfa92856732f37d962b001588"
KILO_ID="kilocode.kilo-code"
KILO_URL="https://open-vsx.org/api/kilocode/kilo-code/${KILO_CIBLE}/${KILO_VERSION}/file/${KILO_ID}-${KILO_VERSION}@${KILO_CIBLE}.vsix"

APP="${1:?chemin de Kua.app attendu}"
EXTENSIONS="${APP}/Contents/Resources/app/extensions"
DESTINATION="${EXTENSIONS}/${KILO_ID}"

if [[ ! -d "${EXTENSIONS}" ]]; then
  echo "Dossier des extensions d'office introuvable : ${EXTENSIONS}" >&2
  exit 1
fi

if [[ -e "${DESTINATION}" ]]; then
  echo "Extension deja presente : ${DESTINATION}" >&2
  exit 1
fi

TRAVAIL="$( mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/kilo.XXXXXX" )"
trap 'rm -rf "${TRAVAIL}"' EXIT

echo "Telechargement de ${KILO_URL}"
curl --fail --location --silent --show-error --retry 3 --output "${TRAVAIL}/kilo.vsix" "${KILO_URL}"

echo "${KILO_SHA256}  ${TRAVAIL}/kilo.vsix" | shasum -a 256 -c -

unzip -q "${TRAVAIL}/kilo.vsix" 'extension/*' -d "${TRAVAIL}/vsix"

IDENTITE=$( jq -r '.publisher + "." + .name + "@" + .version' "${TRAVAIL}/vsix/extension/package.json" )

if [[ "${IDENTITE}" != "${KILO_ID}@${KILO_VERSION}" ]]; then
  echo "Archive inattendue : ${IDENTITE} (attendu ${KILO_ID}@${KILO_VERSION})" >&2
  exit 1
fi

mv "${TRAVAIL}/vsix/extension" "${DESTINATION}"

echo "Extension integree : ${IDENTITE} dans ${DESTINATION}"
