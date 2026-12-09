# Kua

Kua est un éditeur de code de bureau construit avec les scripts de
[VSCodium](https://github.com/VSCodium/vscodium) (licence MIT), à partir du code libre de
VS Code. La branche `kua` suit la branche `master` de VSCodium et n'y ajoute que ce qui suit.

## Ce qui diffère de l'amont

Ajouté :

- `.github/workflows/kua-macos.yml` : la seule automatisation du dépôt (lancement à la main).
- `kua/product.json` : noms et identifiants de Kua, fusionnés par-dessus ceux de VSCodium.
- `KUA.md` : ce fichier.

Modifié (chaque endroit porte un commentaire `kua_change`) :

- `prepare_vscode.sh` : fusion de `kua/product.json`, adresses de licence et de signalement
  tirées de `GH_REPO_PATH`, mention de droits d'auteur tirée de `ORG_NAME` au lieu de
  « VSCodium » en dur. Sans `kua/product.json` et sans `ORG_NAME`, le comportement amont est
  inchangé.

Retiré, pour qu'aucune automatisation de VSCodium ne tourne ici :

- `.github/workflows/publish-*.yml` (8) : publient des versions, signent, notarisent et
  écrivent dans un dépôt de versions.
- `.github/workflows/ci-build-*.yml` (3) : se lancent à chaque push et à chaque demande de
  fusion.
- `.github/workflows/mod-*.yml` (2) : planifiés chaque nuit, ferment et verrouillent des tickets.
- `.github/workflows/lint-*.yml` (2) : se lancent à chaque push et à chaque demande de fusion.
- `.github/dependabot.yml` : ouvre des demandes de fusion chaque semaine.

Tout le reste est celui de l'amont : correctifs de `patches/`, magasin d'extensions Open VSX,
télémétrie coupée.

## Lancer la construction

Le workflow ne se lance qu'à la main, et GitHub ne le propose que s'il existe sur la branche
par défaut du dépôt : `kua` doit donc être la branche par défaut.

```bash
gh workflow run kua-macos.yml --ref kua
gh run watch "$(gh run list --workflow kua-macos.yml --limit 1 --json databaseId --jq '.[0].databaseId')"
```

Le run construit l'application macOS x64 (`Kua.app`), la signe ad hoc, la dépose en artefact
(`Kua-darwin-x64.zip`, gardé 7 jours), puis vérifie les noms et l'absence d'agent. La version de
VS Code construite est celle de `upstream/stable.json`. L'application publique est **sans
agent** : l'agent de Kua est ajouté par un assemblage privé, à partir de cet artefact.

Récupérer l'application : **jamais `gh run download`**, qui perd les liens symboliques et casse
l'application. Prendre l'archive brute par l'API et la décompresser avec `ditto` :

```bash
ID=$(gh api repos/{owner}/{repo}/actions/runs/<identifiant du run>/artifacts --jq '.artifacts[0].id')
gh api repos/{owner}/{repo}/actions/artifacts/$ID/zip > Kua-darwin-x64.zip
ditto -x -k Kua-darwin-x64.zip . && codesign --verify --deep Kua.app
```

Après un téléchargement par un navigateur, retirer aussi la quarantaine :
`xattr -dr com.apple.quarantine Kua.app`.

Kua doit écrire dans `~/Library/Application Support/Kua`, `~/.kua` et `~/.kua-shared` (à constater
au premier lancement).

## Reprendre une mise à jour de VSCodium

```bash
git remote add amont https://github.com/VSCodium/vscodium.git   # une fois
git fetch amont master
git checkout kua && git merge amont/master
```

Conflits attendus : un fichier retiré ici et modifié par l'amont (`git rm` de nouveau), et
`prepare_vscode.sh` près des blocs `kua_change`. Après la fusion, retirer tout nouveau fichier
de `.github/workflows/` autre que `kua-macos.yml`, vérifier dans `ci-build-macos.yml` de
l'amont si le runner, les actions épinglées ou les étapes ont changé, et relancer une
construction.

## Ce qui est provisoire

- **L'icône** est celle de VSCodium (`src/stable/resources/darwin/*.icns`) : à remplacer avant
  toute diffusion.
- **La signature ad hoc** : ni certificat ni notarisation, donc pas de diffusion publique.
- **L'identifiant `com.kua.Kua`** et le protocole `kua://` : à confirmer avant diffusion, les
  changer ensuite fait perdre les réglages des utilisateurs.
- **macOS x64 seulement.** Les identifiants Windows et Linux de `prepare_vscode.sh` sont encore
  ceux de VSCodium.
- **Mises à jour automatiques coupées** (`DISABLE_UPDATE`) : pas de canal de mise à jour de Kua.
- **Textes et adresses de VSCodium encore présents** : annonces de la page d'accueil
  (`announcements-*.json`), adresses des fichiers de symboles, liens d'aide de Microsoft.
