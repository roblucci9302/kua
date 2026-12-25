#!/usr/bin/env python3
"""Reprend les traductions françaises de microsoft/vscode-loc (MIT) dans l'extension intégrée
kua-langue-fr, au commit épinglé ci-dessous. Ne sert qu'à la main, pour changer de commit ; la
construction lit les fichiers déjà repris. Demande `gh` connecté.

Usage : python3 -I kua/reprendre_traductions.py
        python3 -I kua/reprendre_traductions.py --controler <dossier de l'extension>

Dans les valeurs seulement (jamais les clés, les en-têtes ni la licence), le nom du produit de
Microsoft devient « Kua ». `--controler` juge une extension déjà écrite ou empaquetée : présence des
fichiers annoncés par son manifeste et absence de ce nom dans les valeurs.
"""
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

DEPOT = "microsoft/vscode-loc"
COMMIT = "08d3d9bcc308ad3acbc578ddbf13a5e0e25567ce"
DOSSIER = "i18n/vscode-language-pack-fr"
# sha256 des fichiers lus chez l'amont (chemin, taille, contenu, dans l'ordre des chemins).
EMPREINTE = "f3d060280d67227ea3638e40972e7e9b34c07e6d345fcf29c328721bef09a4af"
SORTIE = Path(__file__).resolve().parent.parent / "src" / "stable" / "extensions" / "kua-langue-fr"

# « \s » couvre l'espace insécable des textes français.
NOM_AMONT = re.compile(r"\b(?:Visual\s+Studio\s+Code|VS\s*Code)\b")
# « VS Code Speech » est le nom d'une extension de Microsoft, pas celui du produit.
EXTENSION_PAROLE = re.compile(r"\bVS\s*Code\s+(?=Speech\b)")


def lire(chemin):
    """Fichier brut du dépôt amont au commit épinglé."""
    return subprocess.run(
        ["gh", "api", "-H", "Accept: application/vnd.github.raw", f"repos/{DEPOT}/contents/{chemin}?ref={COMMIT}"],
        check=True, capture_output=True, timeout=120,
    ).stdout


def renommer(valeur):
    if isinstance(valeur, str):
        return NOM_AMONT.sub("Kua", EXTENSION_PAROLE.sub("", valeur))
    if isinstance(valeur, list):
        return [renommer(v) for v in valeur]
    if isinstance(valeur, dict):
        return {cle: renommer(v) for cle, v in valeur.items()}
    return valeur


def valeurs(objet):
    if isinstance(objet, str):
        yield objet
    elif isinstance(objet, dict):
        for v in objet.values():
            yield from valeurs(v)
    elif isinstance(objet, list):
        for v in objet:
            yield from valeurs(v)


def ecrire_json(chemin, objet):
    chemin.parent.mkdir(parents=True, exist_ok=True)
    chemin.write_text(json.dumps(objet, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")


def traductions(manifeste):
    (francais,) = manifeste["contributes"]["localizations"]
    return francais, [(t["id"], t["path"].removeprefix("./")) for t in francais["translations"]]


def controler(dossier):
    manifeste = json.loads((dossier / "package.json").read_text(encoding="utf-8"))
    francais, fichiers = traductions(manifeste)
    ecarts = []
    if (manifeste.get("publisher"), manifeste.get("name"), francais["languageId"]) != ("kua", "kua-langue-fr", "fr"):
        ecarts.append("identité inattendue dans package.json")
    if not (dossier / "LICENSE.md").is_file():
        ecarts.append("LICENSE.md absent")
    if "vscode" not in [identifiant for identifiant, _ in fichiers]:
        ecarts.append("pas de traduction « vscode »")
    for _, chemin in fichiers:
        fichier = dossier / chemin
        if not fichier.is_file():
            ecarts.append(f"{chemin} absent")
            continue
        restes = sum(1 for v in valeurs(json.loads(fichier.read_text(encoding="utf-8")).get("contents")) if NOM_AMONT.search(v))
        if restes:
            ecarts.append(f"{chemin} : {restes} valeur(s) avec le nom de l'amont")
    if any(NOM_AMONT.search(v) for v in valeurs({k: manifeste.get(k) for k in ("displayName", "description")})):
        ecarts.append("package.json : nom de l'amont affiché")
    for ecart in ecarts:
        print(f"ÉCART {ecart}")
    print(f"{len(fichiers)} fichiers de traduction, {len(ecarts)} écart(s)")
    return 1 if ecarts else 0


def reprendre():
    manifeste_brut = lire(f"{DOSSIER}/package.json")
    amont = json.loads(manifeste_brut)
    francais, fichiers = traductions(amont)
    bruts = {"LICENSE.md": lire("LICENSE.md"), "package.json": manifeste_brut}
    for _, chemin in fichiers:
        bruts[chemin] = lire(f"{DOSSIER}/{chemin}")
    empreinte = hashlib.sha256()
    for chemin in sorted(bruts):
        empreinte.update(f"{chemin}\0{len(bruts[chemin])}\0".encode())
        empreinte.update(bruts[chemin])
    if empreinte.hexdigest() != EMPREINTE:
        print(f"empreinte inattendue : {empreinte.hexdigest()} (attendue : {EMPREINTE})", file=sys.stderr)
        return 1

    shutil.rmtree(SORTIE, ignore_errors=True)
    SORTIE.mkdir(parents=True)
    (SORTIE / "LICENSE.md").write_bytes(bruts["LICENSE.md"])
    ecrire_json(SORTIE / "package.json", {
        "name": "kua-langue-fr",
        "displayName": "Français pour Kua",
        "description": "Textes français de Kua, repris des traductions de microsoft/vscode-loc",
        "version": amont["version"],
        "publisher": "kua",
        "license": amont["license"],
        "repository": {"type": "git", "url": f"https://github.com/{DEPOT}"},
        "engines": {"vscode": "*"},
        "categories": ["Language Packs"],
        "contributes": {"localizations": [francais]},
    })
    for _, chemin in fichiers:
        contenu = json.loads(bruts[chemin])
        contenu["contents"] = renommer(contenu["contents"])
        ecrire_json(SORTIE / chemin, contenu)
    return controler(SORTIE)


if __name__ == "__main__":
    if sys.argv[1:2] == ["--controler"] and len(sys.argv) == 3:
        sys.exit(controler(Path(sys.argv[2])))
    if len(sys.argv) != 1:
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    sys.exit(reprendre())
