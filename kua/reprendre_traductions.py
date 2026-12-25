#!/usr/bin/env python3
"""Reprend les traductions françaises de microsoft/vscode-loc (MIT) dans l'extension intégrée
kua-langue-fr, au commit épinglé ci-dessous. Ne sert qu'à la main, pour changer de commit ; la
construction lit les fichiers déjà repris. Demande `gh` connecté.

Usage : python3 -I kua/reprendre_traductions.py
        python3 -I kua/reprendre_traductions.py --controler <dossier de l'extension>

Dans les valeurs seulement (jamais les clés, les en-têtes ni la licence), le nom du produit de
Microsoft devient « Kua », les textes de liens de CORRECTIONS sont traduits et les phrases de PHRASES,
que « Kua » rendrait fausses, sont rétablies. Rien n'est écrit tant qu'une correction ne trouve plus
son texte. `--controler` juge une extension déjà écrite ou empaquetée : fichiers annoncés par son
manifeste présents et non vides, les mêmes traductions que dans le dépôt, et dans les valeurs ni ce nom
(hors PHRASES) ni un texte de lien à corriger.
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
# Toute casse dès qu'il y a une espace ; sans espace, « VSCode » seul (« .vscode » et « vscode.git » sont des noms).
NOM_AMONT = re.compile(r"\b(?:Visual\s+Studio\s+Code|VS\s+Code|(?-i:VSCode))\b", re.IGNORECASE)
# « VS Code Speech » est le nom d'une extension de Microsoft, pas celui du produit.
EXTENSION_PAROLE = re.compile(r"\bVS\s*Code\s+(?=Speech\b)")

# Textes de liens laissés en anglais par l'amont (l'éditeur en montre en boutons) ou devenus faux, comparés
# après le remplacement du nom. Seul le texte exact entre crochets change, jamais la commande ni l'adresse. Une entrée qui ne trouve plus rien fait échouer la reprise.
CORRECTIONS = {
    "Initialize Repository": "Initialiser un dépôt",
    "Open Repository": "Ouvrir le dépôt",
    "Clone Repository": "Cloner un dépôt",
    "Open Folder": "Ouvrir un dossier",
    "Manage Unsafe Repositories": "Gérer les dépôts non sûrs",
    "Reopen Closed Repositories": "Rouvrir les dépôts fermés",
    "Start Debugging": "Démarrer le débogage",
    "Learn More": "En savoir plus",
    "Upgrade": "Changer d'offre",
    "Git guides": "Guides Git",
    "API documentation": "Documentation de l'API",
    "Agents window": "fenêtre Agents",
    "Download Git for Windows": "Télécharger Git pour Windows",
    "Download Git for macOS": "Télécharger Git pour macOS",
    "Download Git for Linux": "Télécharger Git pour Linux",
    # Vue Versions quand Git n'est pas installé. Les extensions viennent d'Open VSX, pas du Marketplace.
    "reload": "rechargez la fenêtre",
    "troubleshoot": "cherchez la cause",
    "from the Marketplace": "depuis le magasin d’extensions",
    # Ces liens mènent à code.visualstudio.com : ce n'est pas la documentation de Kua.
    "lisez notre documentation": "lisez la documentation en ligne",
    "Pour plus d'informations, lisez la documentation de Kua": "Pour plus d'informations, lisez la documentation en ligne",
}

# Phrases rendues fausses par « Kua » : (fichier, section, clé, texte après remplacement, texte vrai). Le texte
# vrai peut nommer VS Code. Une entrée qui ne trouve plus rien fait échouer la reprise.
PRINCIPAL = "translations/main.i18n.json"
REGISTRE = "vs/workbench/services/extensions/common/extensionsRegistry"
DISCUSSION = "vs/workbench/contrib/chat/browser/chat.shared.contribution"
ACCUEIL = "vs/workbench/contrib/welcomeGettingStarted/common/gettingStartedContent"
PHRASES = [
    # Publier une extension qui emploie une API proposée se demande à Microsoft.
    ("translations/extensions/vscode.extension-editing.i18n.json", "bundle",
     "This proposal cannot be used because for this extension the product defines a fixed set of API proposals. "
     "You can test your extension but before publishing you MUST reach out to the VS Code team.",
     "l’équipe Kua", "l’équipe de VS Code, chez Microsoft"),
    # La galerie de Kua est Open VSX.
    (PRINCIPAL, REGISTRE, "vscode.extension.categories", "la galerie Kua", "la galerie Open VSX"),
    (PRINCIPAL, REGISTRE, "vscode.extension.displayName", "la galerie Kua", "la galerie Open VSX"),
    (PRINCIPAL, REGISTRE, "vscode.extension.galleryBanner", "le marketplace Kua", "la galerie Open VSX"),
    (PRINCIPAL, REGISTRE, "vscode.extension.galleryBanner.color", "du marketplace Kua", "de la galerie Open VSX"),
    # Kua n'embarque pas la commande `copilot`.
    (PRINCIPAL, DISCUSSION, "chat.copilotCliCommand.enabled", "fournie avec Kua", "de VS Code (Kua ne l’embarque pas)"),
    (PRINCIPAL, DISCUSSION, "chat.copilotCliCommand.enabled.policy", "si Kua fournit", "si VS Code fournit"),
    # Il n'existe pas de Kua pour le web.
    (PRINCIPAL, ACCUEIL, "gettingStarted.setupWeb.title", "Kua pour le web", "VS Code pour le web"),
    (PRINCIPAL, ACCUEIL, "gettingStarted.setupWeb.walkthroughPageTitle", "Kua Web", "VS Code pour le web"),
    (PRINCIPAL, "vs/workbench/contrib/chat/browser/aiCustomization/customizationMarketplaceInstallService",
     "customizationMarketplace.pluginWebUnsupported", "Kua pour le Web", "VS Code pour le Web"),
]
# Texte entre crochets d'un lien « [texte](command:…) » ou « [texte](https…) ».
TEXTE_DE_LIEN = re.compile(r"(?<=\[)[^\[\]]+(?=\]\((?:command:|https?:))")


def lire(chemin):
    """Fichier brut du dépôt amont au commit épinglé."""
    return subprocess.run(
        ["gh", "api", "-H", "Accept: application/vnd.github.raw", f"repos/{DEPOT}/contents/{chemin}?ref={COMMIT}"],
        check=True, capture_output=True, timeout=120,
    ).stdout


def a_corriger(valeur):
    """Textes de liens d'une valeur que la table remplace encore."""
    return [texte for texte in TEXTE_DE_LIEN.findall(valeur) if texte in CORRECTIONS]


def reecrire(valeur, corriges):
    """Valeurs seulement : nom du produit et textes de liens ; `corriges` reçoit les entrées servies."""
    if isinstance(valeur, str):
        valeur = NOM_AMONT.sub("Kua", EXTENSION_PAROLE.sub("", valeur))
        corriges.update(a_corriger(valeur))
        return TEXTE_DE_LIEN.sub(lambda m: CORRECTIONS.get(m.group(0), m.group(0)), valeur)
    if isinstance(valeur, list):
        return [reecrire(v, corriges) for v in valeur]
    if isinstance(valeur, dict):
        return {cle: reecrire(v, corriges) for cle, v in valeur.items()}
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


def retablir(chemin, contenus):
    """Rétablit les phrases de PHRASES de ce fichier ; rend celles dont le texte ne se trouve plus."""
    perimees = []
    for fichier, section, cle, faux, vrai in PHRASES:
        if fichier != chemin:
            continue
        valeur = contenus.get(section, {}).get(cle)
        if isinstance(valeur, str) and faux in valeur:
            contenus[section][cle] = valeur.replace(faux, vrai)
        else:
            perimees.append(f"{chemin} {cle}")
    return perimees


def ecrire_json(chemin, objet):
    chemin.parent.mkdir(parents=True, exist_ok=True)
    chemin.write_text(json.dumps(objet, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")


def traductions(manifeste):
    (francais,) = manifeste["contributes"]["localizations"]
    return francais, [(t["id"], t["path"].removeprefix("./")) for t in francais["translations"]]


def lire_json(chemin):
    return json.loads(chemin.read_text(encoding="utf-8"))


def controler(dossier):
    manifeste = lire_json(dossier / "package.json")
    francais, fichiers = traductions(manifeste)
    ecarts = []
    if (manifeste.get("publisher"), manifeste.get("name"), francais["languageId"]) != ("kua", "kua-langue-fr", "fr"):
        ecarts.append("identité inattendue dans package.json")
    if not (dossier / "LICENSE.md").is_file():
        ecarts.append("LICENSE.md absent")
    if "vscode" not in [identifiant for identifiant, _ in fichiers]:
        ecarts.append("pas de traduction « vscode »")
    # Une extension empaquetée doit porter ce que le dépôt porte.
    depot = None if dossier.resolve() == SORTIE else lire_json(SORTIE / "package.json")
    if depot and manifeste.get("contributes") != depot["contributes"]:
        ecarts.append("package.json : traductions annoncées différentes de celles du dépôt")
    for _, chemin in fichiers:
        fichier = dossier / chemin
        if not fichier.is_file():
            ecarts.append(f"{chemin} absent")
            continue
        lu = lire_json(fichier)
        if depot and (not (SORTIE / chemin).is_file() or lu != lire_json(SORTIE / chemin)):
            ecarts.append(f"{chemin} : différent du dépôt")
        contenus = lu.get("contents")
        if not contenus or not any(valeurs(contenus)):
            ecarts.append(f"{chemin} : « contents » absent ou vide")
            continue
        # Les textes vrais de PHRASES peuvent nommer VS Code : retirés avant de chercher le nom.
        for nom, section, cle, _, vrai in PHRASES:
            if nom != chemin:
                continue
            valeur = contenus.get(section, {}).get(cle)
            if isinstance(valeur, str) and vrai in valeur:
                contenus[section][cle] = valeur.replace(vrai, "")
            else:
                ecarts.append(f"{chemin} : phrase « {cle} » non rétablie")
        lues = list(valeurs(contenus))
        restes = sum(1 for v in lues if NOM_AMONT.search(v))
        if restes:
            ecarts.append(f"{chemin} : {restes} valeur(s) avec le nom de l'amont")
        for texte in sorted({t for v in lues for t in a_corriger(v)}):
            ecarts.append(f"{chemin} : lien « {texte} » non corrigé")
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

    # Tout est préparé et jugé avant de toucher au dossier.
    ecrits = {"package.json": {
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
    }}
    corriges, perimees = set(), []
    for _, chemin in fichiers:
        contenu = json.loads(bruts[chemin])
        if not contenu.get("contents"):
            print(f"{chemin} : « contents » absent ou vide chez l'amont", file=sys.stderr)
            return 1
        contenu["contents"] = reecrire(contenu["contents"], corriges)
        perimees += retablir(chemin, contenu["contents"])
        ecrits[chemin] = contenu
    presents = {chemin for _, chemin in fichiers}
    perimees += sorted({f"{f} {cle}" for f, _, cle, _, _ in PHRASES if f not in presents})
    perimees += sorted(set(CORRECTIONS) - corriges)
    if perimees:
        print(f"corrections qui ne trouvent plus rien : {', '.join(perimees)}", file=sys.stderr)
        return 1

    shutil.rmtree(SORTIE, ignore_errors=True)
    SORTIE.mkdir(parents=True)
    (SORTIE / "LICENSE.md").write_bytes(bruts["LICENSE.md"])
    for chemin, objet in ecrits.items():
        ecrire_json(SORTIE / chemin, objet)
    return controler(SORTIE)


if __name__ == "__main__":
    if sys.argv[1:2] == ["--controler"] and len(sys.argv) == 3:
        sys.exit(controler(Path(sys.argv[2])))
    if len(sys.argv) != 1:
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    sys.exit(reprendre())
