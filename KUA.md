# Kua

Kua est un éditeur de code de bureau construit avec les scripts de
[VSCodium](https://github.com/VSCodium/vscodium) (licence MIT), à partir du code libre de
VS Code. La branche `kua` suit la branche `master` de VSCodium et n'y ajoute que ce qui suit.

## Ce qui diffère de l'amont

Ajouté :

- `.github/workflows/kua-macos.yml` : la seule automatisation du dépôt (lancement à la main).
- `kua/product.json` : noms et identifiants de Kua, fusionnés par-dessus ceux de VSCodium. Il
  coupe aussi les services de Microsoft et de GitHub nommés dans `product.json` : les adresses
  de `defaultChatAgent` (`*Url`, Copilot) vont vers l'adresse morte `http://127.0.0.1:9`, la
  structure restant (sans elle l'éditeur plante) ; `voiceWsUrl` vers `wss://127.0.0.1:9` ;
  `extensionAllowedBadgeProviders` est la liste de VS Code sans les domaines de Microsoft
  (`cla.opensource.microsoft.com`, `dev.azure.com`, `marketplace.visualstudio.com`,
  `visualstudio.com`). La fusion `jq '.[0] * .[1]'` remplace les tableaux et fusionne les
  objets : reprendre la liste de badges de l'amont à chaque mise à jour.
  `trustedExtensionProtocolHandlers` : `kua.agent` seul reçoit les adresses `kua://kua.agent/…`
  sans la question de VS Code ; c'est le lien de connexion reçu par e-mail. L'agent ne doit donc
  y répondre à rien d'autre qu'à la connexion.
- `patches/user/kua-recherche-sans-bing.patch` : le réglage `workbench.browser.searchEngine`
  (navigateur intégré) vaut `none` par défaut au lieu de `bing`
  (`src/vs/workbench/contrib/browserView/electron-browser/features/browserSearchFeatures.ts`).
- `patches/user/kua-serveur-distant-mort.patch` : `serverDownloadUrlTemplate` vers
  `http://127.0.0.1:9`. La valeur est écrite à l'empaquetage par `patches/00-remote-add-url.patch`
  de VSCodium (`build/gulpfile.vscode.ts`), après `product.json` : ce correctif s'applique par-dessus
  et doit être repris si celui de VSCodium change.
- `src/stable/extensions/theme-kua/` : extension intégrée qui livre les thèmes « Kua clair » et
  « Kua sombre ». `src/stable/*` est copié par-dessus les sources de VS Code par
  `prepare_vscode.sh` de l'amont, et la construction empaquette toute extension
  `extensions/*/package.json`. Les fichiers `themes/*.json` sont produits par
  `design/tokens/generer.mjs` du projet Kua depuis ses jetons : ne pas les modifier ici.
- `src/stable/src/vs/workbench/browser/parts/editor/media/letterpress-{light,dark,hcDark,hcLight}.svg` :
  le dessin de fond de l'éditeur vide est le signe de Kua (celui de `kua-{light,dark}.svg` de l'agent) en
  aplat, part commune évidée, dans les tons et le cadre du corail de VSCodium qu'il remplace.
- `src/stable/extensions/kua-langue-fr/` : extension intégrée « Français pour Kua », les
  traductions françaises de `microsoft/vscode-loc` (MIT, `LICENSE.md` conservée) au commit
  `08d3d9bcc308ad3acbc578ddbf13a5e0e25567ce` ; dans les valeurs, « Visual Studio Code » et
  « VS Code » (toute casse) deviennent « Kua », la table `CORRECTIONS` du script traduit les textes de
  liens que l'amont laisse en anglais (boutons des vues vides, liens de la vue Versions sans Git) et
  ceux devenus faux, et la table `PHRASES` rétablit les phrases que « Kua » rendrait fausses (équipe de
  VS Code, galerie Open VSX, commande `copilot`, version web), sans toucher aux liens. La construction
  refuse une extension dont un fichier manque, est vide ou diffère de celui du dépôt. Fichiers produits par `kua/reprendre_traductions.py` (commit et
  empreinte SHA-256 épinglés) : ne pas les modifier à la main. `kua-macos.yml` contrôle
  l'extension dans l'application construite. À chaque mise à jour de VS Code, choisir le commit
  des traductions, changer `COMMIT` puis `EMPREINTE` et relancer le script.
  La règle `VSCode*` du `.gitignore` de l'amont écarte aussi les `vscode.*.i18n.json` sur macOS :
  les ajouter par `git add -f src/stable/extensions/kua-langue-fr`.
- `patches/user/kua-langue.patch` : le français dès le premier lancement
  (`src/vs/base/node/nls.ts`). VS Code n'applique une langue que si
  `<userData>/languagepacks.json` la nomme, ce qui n'arrive qu'après un premier lancement, avec
  des chemins absolus. Quand la langue demandée est le français, l'entrée de l'extension intégrée
  est écrite avec les chemins actuels et la même empreinte que `NativeLanguagePackService` (id puis
  version) dans deux cas : aucun paquet utilisable (fichier absent, chemin disparu) ; ou une entrée
  qui ne vient que de `kua.kua-langue-fr` et désigne une autre application que celle en cours
  (application copiée, l'ancienne place existant encore). Un autre paquet français installé reste
  respecté. `tcf.json`, que VS Code ne réécrit pas quand les messages sont en cache (les textes des
  extensions en viennent), est réécrit dès qu'il diffère. Autre langue : rien n'est changé ; tout
  échec de lecture ou d'écriture laisse Kua s'ouvrir, en anglais au pire. La coque (`kuaCoque.ts`,
  question d'approbation) suit la langue de l'éditeur.
- `patches/user/kua-themes.patch` : les thèmes par défaut (`ThemeSettingDefaults`) deviennent
  « Kua clair » et « Kua sombre », `workbench.colorTheme` vaut « Kua clair » sur le bureau aussi
  (VS Code y met le sombre), et le premier affichage avant le chargement du thème est clair
  (`workbenchThemeService.ts`, import de `isWeb` retiré). Les thèmes de VS Code restent
  installés. Le tout premier affichage utilise encore les couleurs initiales du clair de VS Code
  (`COLOR_THEME_LIGHT_INITIAL_COLORS`), le temps de charger le thème.
- `src/stable/src/vs/workbench/common/kuaCoque.ts` : les constantes de la coque de Kua (§ 3 du
  design system), seul module que les fichiers de VS Code appellent : les trois onglets de la
  barre latérale et leurs libellés dans la langue de l'éditeur (`workbench.view.explorer`
  « Fichiers » ou « Files », `workbench.view.search` « Recherche » ou « Search »,
  `workbench.view.scm` « Versions »), l'identifiant du
  conteneur de l'agent (`workbench.view.extension.kilo-code-ActivityBar`) et de celui qui explique,
  dans un dossier non approuvé, pourquoi il est éteint (`workbench.view.extension.kua-dossier`), les largeurs par
  défaut (barre latérale 232 px, agent 372 px, réduites dans la même proportion si la fenêtre
  ne laisse pas 400 px à l'éditeur) et les hauteurs (onglets latéraux 36, onglets de fichiers
  36, en-tête du panneau 32, en-tête de l'agent 40, barre d'état 24), proportionnelles à la
  taille de police réglée comme les coefficients de VSCodium (`src/vs/base/common/font.ts`).
- `src/stable/src/vs/workbench/contrib/kua/browser/kua.contribution.ts` : réglages par défaut
  (`registerDefaultConfigurations`) : `workbench.activityBar.location` `top`,
  `workbench.activityBar.autoHide` `true` (la barre de l'agent, seul conteneur, n'a pas de
  rangée d'onglets), `workbench.secondarySideBar.defaultVisibility` `visible`,
  `workbench.startupEditor` `none`, `workbench.welcomePage.walkthroughs.openOnInstall` et
  `workbench.welcomePage.extraAnnouncements` `false`. Une fois les extensions enregistrées, ouvre
  le conteneur de l'agent dans la barre secondaire si l'espace de travail est neuf ou si le
  conteneur actif est vide (le Chat de VS Code, coupé), sauf si l'utilisateur a fermé cette
  barre. Dans un dossier non approuvé, où l'agent n'est pas enregistré, ouvre l'explication à sa
  place, puis l'agent quand l'approbation l'enregistre. Commande `kua.approuverDossier` : une question
  courte qui nomme le dossier, puis son approbation ; rien sans réponse d'une personne. Un espace de travail à
  plusieurs dossiers garde la page de VS Code. `media/kua.css` : les hauteurs CSS correspondantes (mêmes valeurs que `kuaCoque.ts`).
  Polices : `media/polices/` porte Geist et Geist Mono (TTF variables du paquet npm `geist`
  1.9.2, licence SIL OFL 1.1 dans `LICENSE.txt`), déclarées par `@font-face` dans `kua.css`
  (familles « Geist » et « Geist Mono », graisses 100 à 900) ; la construction (esbuild,
  chargeur `file` des `.ttf`) les copie dans `out/media/`, comme `codicon.ttf`. Valeurs par
  défaut : `workbench.experimental.fontFamily` (réglage de police de l'atelier ajouté par
  `00-ui-custom-font.patch` de VSCodium) `"Geist", -apple-system, "Segoe UI", sans-serif`, et
  `editor.fontFamily` `"Geist Mono", ui-monospace, "SF Mono", Menlo, monospace` (le terminal en
  hérite) ; tailles inchangées. Une fois Geist Mono chargée, l'éditeur remesure ses caractères
  (`FontMeasurements.clearAllFontInfos`), au cas où la mesure du démarrage aurait été faite
  avec la police de repli.
- `src/stable/licenses/Geist-OFL.txt` : copie conforme de `media/polices/LICENSE.txt`.
  L'empaquetage de VS Code (`packageTask`, `build/gulpfile.vscode.ts`) copie `licenses/**` dans
  l'application (`Contents/Resources/app/licenses/`) ; un fichier `.txt` du module, lui, n'est
  copié ni par esbuild (seuls les fichiers lus par `url()` ou `import`) ni par la liste
  `build/next/resources.ts`. Changer les polices : changer les deux copies.
- `patches/user/kua-coque.patch` : la coque dans les fichiers de VS Code, après les correctifs
  de VSCodium (`00-ui-custom-font.patch` notamment) : barre de titre à 40 px
  (`DEFAULT_CUSTOM_TITLEBAR_HEIGHT`, `platform/window/common/window.ts` ; les pastilles de macOS
  se recentrent d'elles-mêmes, `setSheetOffset` inchangé) ; option `headerHeight` des parties
  (`browser/part.ts`), utilisée par la barre latérale ; `titleHeight` de la barre secondaire et
  du panneau ; `StatusbarPart.HEIGHT` et la hauteur `normal` des onglets de fichiers pris dans
  `kuaCoque.ts` ; barre latérale en onglets texte (`icon: false`) et option `kuaOngletsTexte`
  de `paneCompositeBar.ts`, qui ne montre que les trois conteneurs de Kua sous leur libellé (les
  autres restent ouvrables par leurs commandes, sans onglet) ; largeurs par défaut dans
  `browser/layout.ts` ; import du module `contrib/kua` à la fin de
  `workbench.desktop.main.ts`. Les essais de `font.test.ts` de VSCodium ne changent pas :
  `font.ts` n'est pas touché.
- `patches/user/kua-typescript-apres-agent.patch` : au lancement, les serveurs TypeScript prenaient
  le processeur à l'agent. L'extension intégrée de TypeScript attend pour les lancer que la page de
  l'agent soit prête (`extensions/typescript-language-features/src/extension.ts`, argument
  `onActivate` de `lazilyActivateClient`). L'attente est dans
  `src/stable/extensions/typescript-language-features/src/kuaAttente.ts` (10 secondes au plus,
  aucune si la commande manque ou échoue). L'atelier répond (`kua.contribution.ts`, commande
  `_kua.attendreAgentPret`) au « webviewReady » de la vue `kilo-code.SidebarProvider`, et tout de
  suite quand il n'y a rien à attendre : éditeur sans agent, dossier non approuvé, barre secondaire
  fermée, agent déplacé, autre conteneur choisi.
- `kua/essais/` : essais joués par `kua-macos.yml` avant la construction (`node --test`).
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

Les correctifs de `patches/user/` sont appliqués par `prepare_vscode.sh` de l'amont, après les
siens ; chacun porte `kua_change` dans le code de VS Code qu'il modifie.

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
(`Kua-darwin-x64.zip`, gardé 7 jours), dépose un petit artefact de contrôle `controle-editeur`
(gardé 30 jours : `product.json` final et `out/vs/workbench/workbench.desktop.main.js`), puis
vérifie les noms et l'absence d'agent, sous ses deux identifiants (`kua.agent`, et
`kilocode.kilo-code` d'avant). La version de
VS Code construite est celle de `upstream/stable.json`. L'application publique est **sans
agent** : l'agent de Kua est ajouté par un assemblage privé, à partir de cet artefact.

Récupérer l'application : **jamais `gh run download`**, qui perd les liens symboliques et casse
l'application. Prendre l'archive brute par l'API et la décompresser avec `ditto` :

```bash
# le run dépose aussi `controle-editeur` : choisir l'artefact par son nom
ID=$(gh api repos/{owner}/{repo}/actions/runs/<identifiant du run>/artifacts --jq '.artifacts[] | select(.name | startswith("Kua-darwin-x64")) | .id')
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
