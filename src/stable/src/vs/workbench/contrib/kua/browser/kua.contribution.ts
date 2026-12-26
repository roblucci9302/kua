/*---------------------------------------------------------------------------------------------
 *  Kua. Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// La coque de Kua (§ 3 du design system) au premier lancement, sans réglage de l'utilisateur :
// réglages par défaut (polices Geist comprises), agent ouvert à droite, hauteurs et polices
// CSS (media/kua.css). Les constantes sont dans workbench/common/kuaCoque.ts. Importé par
// workbench.desktop.main.ts. Dit aussi quand la page de l'agent est prête (_kua.attendreAgentPret).

import './media/kua.css';
import { mainWindow } from '../../../../base/browser/window.js';
import { Codicon } from '../../../../base/common/codicons.js';
import { onUnexpectedError } from '../../../../base/common/errors.js';
import { DeferredPromise } from '../../../../base/common/async.js';
import { Event } from '../../../../base/common/event.js';
import { FontMeasurements } from '../../../../editor/browser/config/fontMeasurements.js';
import { Disposable, DisposableStore, MutableDisposable } from '../../../../base/common/lifecycle.js';
import { Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../platform/configuration/common/configurationRegistry.js';
import { CommandsRegistry, ICommandService } from '../../../../platform/commands/common/commands.js';
import { IConfigurationService } from '../../../../platform/configuration/common/configuration.js';
import { IDialogService } from '../../../../platform/dialogs/common/dialogs.js';
import { ILabelService } from '../../../../platform/label/common/label.js';
import { Registry } from '../../../../platform/registry/common/platform.js';
import { IStorageService, StorageScope } from '../../../../platform/storage/common/storage.js';
import { IWorkspaceContextService, WorkbenchState } from '../../../../platform/workspace/common/workspace.js';
import { IWorkspaceTrustManagementService } from '../../../../platform/workspace/common/workspaceTrust.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../common/contributions.js';
import { KUA_COMMANDE_APPROUVER_DOSSIER, KUA_CONTENEUR_AGENT, KUA_CONTENEUR_DOSSIER, KUA_EN_FRANCAIS, KUA_VUE_AGENT } from '../../../common/kuaCoque.js';
import { IViewDescriptorService, ViewContainer, ViewContainerLocation } from '../../../common/views.js';
import { IExtensionService } from '../../../services/extensions/common/extensions.js';
import { IViewsService } from '../../../services/views/common/viewsService.js';
import { IWebviewService } from '../../webview/browser/webview.js';
import { IWorkbenchLayoutService, Parts } from '../../../services/layout/browser/layoutService.js';
import { IPaneCompositePartService } from '../../../services/panecomposite/browser/panecomposite.js';

/** Jeton --kua-police du design system, replis compris. */
const KUA_POLICE_INTERFACE = '"Geist", -apple-system, "Segoe UI", sans-serif';
/** Jeton --kua-police-code du design system, plus Menlo (repli de l'éditeur sur macOS). */
const KUA_POLICE_CODE = '"Geist Mono", ui-monospace, "SF Mono", Menlo, monospace';

Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration).registerDefaultConfigurations([{
	overrides: {
		// Pas de colonne d'icônes : les onglets texte Fichiers, Recherche, Versions en tête de la
		// barre latérale (paneCompositeBar.ts, option kuaOngletsTexte).
		'workbench.activityBar.location': 'top',
		// Une barre qui n'a qu'un conteneur (l'agent, à droite) n'affiche pas de rangée
		// d'onglets : son en-tête est le seul titre, à 40 px.
		'workbench.activityBar.autoHide': true,
		// L'agent est visible au premier lancement, dossier ouvert ou fenêtre vide.
		'workbench.secondarySideBar.defaultVisibility': 'visible',
		// Ni page de bienvenue, ni parcours guidé, ni annonces en ligne de la page d'accueil.
		'workbench.startupEditor': 'none',
		'workbench.welcomePage.walkthroughs.openOnInstall': false,
		'workbench.welcomePage.extraAnnouncements': false,
		// Polices de Kua (§ 2.2), déclarées dans media/kua.css. L'interface en Geist : valeur par
		// défaut du réglage de police de l'atelier (lu par workbench.ts, variable
		// --vscode-workbench-font-family de .monaco-workbench) ; l'utilisateur peut la changer.
		'workbench.experimental.fontFamily': KUA_POLICE_INTERFACE,
		// Le code en Geist Mono ; le terminal en hérite (terminal.integrated.fontFamily vide).
		'editor.fontFamily': KUA_POLICE_CODE,
	}
}]);

/**
 * L'éditeur mesure la largeur des caractères au démarrage (workbench.ts, restoreFontInfo) et
 * garde la mesure. Si Geist Mono n'est pas encore chargée à ce moment, la mesure est celle de
 * la police de repli : une fois Geist Mono chargée, on fait remesurer.
 */
mainWindow.document.fonts.load(`13px ${KUA_POLICE_CODE}`).then(polices => {
	if (polices.length > 0) {
		FontMeasurements.clearAllFontInfos();
	}
}, onUnexpectedError);

/**
 * Au démarrage, la barre secondaire restaure le conteneur par défaut de VS Code (le Chat), vide
 * quand ses fonctions sont coupées. Une fois les extensions enregistrées, ouvre à sa place le
 * conteneur de l'agent : sur un espace de travail neuf, ou si le conteneur actif est vide.
 * Dans un dossier non approuvé, l'agent n'est pas enregistré : ouvre l'explication à sa place, puis
 * l'agent quand l'approbation l'enregistre, sans relancer la fenêtre.
 * Ne fait rien si l'utilisateur a fermé la barre secondaire.
 */
class KuaAgentADroiteContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.kuaAgentADroite';

	constructor(
		@IWorkbenchLayoutService private readonly layoutService: IWorkbenchLayoutService,
		@IExtensionService private readonly extensionService: IExtensionService,
		@IPaneCompositePartService private readonly paneCompositeService: IPaneCompositePartService,
		@IViewDescriptorService private readonly viewDescriptorService: IViewDescriptorService,
		@IStorageService private readonly storageService: IStorageService,
		@IWorkspaceTrustManagementService private readonly trustService: IWorkspaceTrustManagementService,
	) {
		super();

		this.ouvrirAuDemarrage().then(undefined, onUnexpectedError);
	}

	private async ouvrirAuDemarrage(): Promise<void> {
		await this.layoutService.whenRestored;
		await this.extensionService.whenInstalledExtensionsRegistered();
		await this.trustService.workspaceTrustInitialized;
		if (this._store.isDisposed) {
			return;
		}

		this._register(this.viewDescriptorService.onDidChangeViewContainers(({ added }) => {
			if (added.some(({ container }) => container.id === KUA_CONTENEUR_AGENT)) {
				this.ouvrir(false).then(undefined, onUnexpectedError);
			}
		}));
		await this.ouvrir(this.storageService.isNew(StorageScope.WORKSPACE));
	}

	private async ouvrir(espaceNeuf: boolean): Promise<void> {
		if (!this.layoutService.isVisible(Parts.AUXILIARYBAR_PART)) {
			return;
		}

		const conteneur = this.conteneurVoulu();
		if (!conteneur || this.viewDescriptorService.getViewContainerLocation(conteneur) !== ViewContainerLocation.AuxiliaryBar) {
			return; // absent (éditeur public sans agent) ou déplacé ailleurs par l'utilisateur
		}

		const actif = this.paneCompositeService.getActivePaneComposite(ViewContainerLocation.AuxiliaryBar);
		if (actif?.getId() === conteneur.id) {
			return;
		}

		if (actif && !espaceNeuf && actif.getId() !== KUA_CONTENEUR_DOSSIER && !this.estVide(actif.getId())) {
			return; // l'utilisateur a choisi un autre conteneur dans cet espace de travail
		}

		await this.paneCompositeService.openPaneComposite(conteneur.id, ViewContainerLocation.AuxiliaryBar, false);
	}

	private conteneurVoulu(): ViewContainer | null {
		const agent = this.viewDescriptorService.getViewContainerById(KUA_CONTENEUR_AGENT);
		if (agent || this.trustService.isWorkspaceTrusted()) {
			return agent;
		}
		return this.viewDescriptorService.getViewContainerById(KUA_CONTENEUR_DOSSIER);
	}

	private estVide(idConteneur: string): boolean {
		return conteneurVide(this.viewDescriptorService, idConteneur);
	}
}

function conteneurVide(viewDescriptorService: IViewDescriptorService, idConteneur: string): boolean {
	const conteneur = viewDescriptorService.getViewContainerById(idConteneur);
	return !conteneur || viewDescriptorService.getViewContainerModel(conteneur).activeViewDescriptors.length === 0;
}

registerWorkbenchContribution2(KuaAgentADroiteContribution.ID, KuaAgentADroiteContribution, WorkbenchPhase.AfterRestored);

/** La page de l'agent a dit qu'elle est prête à recevoir (« webviewReady ») : son champ de saisie est à l'écran. */
const agentPret = new DeferredPromise<void>();

/**
 * Écoute la page de l'agent dès sa création. Créée avant la restauration de la fenêtre (BlockRestore) : au deuxième
 * lancement, la barre secondaire rouvre l'agent d'elle-même, et son « webviewReady » ne doit pas passer inaperçu.
 */
class KuaAgentPretContribution extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.kuaAgentPret';

	private readonly ecoute = this._register(new MutableDisposable());

	constructor(
		@IViewsService viewsService: IViewsService,
		@IWebviewService webviewService: IWebviewService,
	) {
		super();

		this._register(viewsService.onDidChangeViewVisibility(({ id, visible }) => {
			if (id !== KUA_VUE_AGENT || !visible) {
				return;
			}
			const page = [...webviewService.webviews].find(webview => webview.providedViewType === KUA_VUE_AGENT);
			this.ecoute.value = page?.onMessage(({ message }) => {
				if (message?.type === 'webviewReady') {
					agentPret.complete();
					this.dispose();
				}
			});
		}));
	}
}

registerWorkbenchContribution2(KuaAgentPretContribution.ID, KuaAgentPretContribution, WorkbenchPhase.BlockRestore);

/**
 * Attendue par les serveurs TypeScript au lancement (patches/user/kua-typescript-apres-agent.patch), pour laisser le
 * processeur à l'agent. Répond quand sa page est prête, et tout de suite quand il n'y a rien à attendre : dossier non
 * approuvé, barre secondaire fermée, pas d'agent (ou déplacé), autre conteneur choisi. L'appelant borne l'attente.
 */
CommandsRegistry.registerCommand('_kua.attendreAgentPret', async accessor => {
	const trustService = accessor.get(IWorkspaceTrustManagementService);
	const layoutService = accessor.get(IWorkbenchLayoutService);
	const viewDescriptorService = accessor.get(IViewDescriptorService);
	const paneCompositeService = accessor.get(IPaneCompositePartService);

	await trustService.workspaceTrustInitialized;
	const agent = viewDescriptorService.getViewContainerById(KUA_CONTENEUR_AGENT);
	if (!trustService.isWorkspaceTrusted() || !layoutService.isVisible(Parts.AUXILIARYBAR_PART)
		|| !agent || viewDescriptorService.getViewContainerLocation(agent) !== ViewContainerLocation.AuxiliaryBar) {
		return;
	}
	const actif = paneCompositeService.getActivePaneComposite(ViewContainerLocation.AuxiliaryBar)?.getId();
	if (actif && actif !== agent.id && !conteneurVide(viewDescriptorService, actif)) {
		return;
	}

	// Fermer la barre ou passer à autre chose met fin à l'attente.
	const attente = new DisposableStore();
	try {
		await Promise.race([
			agentPret.p,
			Event.toPromise(Event.filter(layoutService.onDidChangePartVisibility,
				() => !layoutService.isVisible(Parts.AUXILIARYBAR_PART), attente), attente),
			Event.toPromise(Event.filter(paneCompositeService.onDidPaneCompositeOpen,
				e => e.viewContainerLocation === ViewContainerLocation.AuxiliaryBar && e.composite.getId() !== agent.id, attente), attente),
		]);
	} finally {
		attente.dispose();
	}
});

/**
 * Le bouton de l'explication (extension intégrée kua.dossier) : demande une fois à la personne, puis approuve le
 * dossier. La page de confiance de VS Code (workbench.trust.manage) restait ouverte par-dessus l'agent. La question
 * n'est jamais sautée : une extension qui appelle cette commande n'obtient rien sans la réponse d'une personne.
 * Elle nomme le dossier approuvé. Un espace de travail (.code-workspace) approuve tous les dossiers qu'il liste : ce
 * cas garde la page de VS Code, faite pour lui.
 */
CommandsRegistry.registerCommand(KUA_COMMANDE_APPROUVER_DOSSIER, async accessor => {
	const trustService = accessor.get(IWorkspaceTrustManagementService);
	const dialogService = accessor.get(IDialogService);
	const contextService = accessor.get(IWorkspaceContextService);
	const labelService = accessor.get(ILabelService);
	const commandService = accessor.get(ICommandService);
	// La langue choisie pour l'agent ; vide (le défaut), celle de l'éditeur.
	const choix = accessor.get(IConfigurationService).getValue<string>('kilo-code.new.language');
	const francais = choix ? choix === 'fr' : KUA_EN_FRANCAIS;

	await trustService.workspaceTrustInitialized;
	if (trustService.isWorkspaceTrusted() || !trustService.canSetWorkspaceTrust()) {
		return;
	}
	if (contextService.getWorkbenchState() !== WorkbenchState.FOLDER) {
		await commandService.executeCommand('workbench.trust.manage');
		return;
	}

	// Sans caractère de contrôle ni de mise en forme : un nom de dossier ne peut pas ajouter de lignes à la question.
	const dossier = labelService.getUriLabel(contextService.getWorkspace().folders[0].uri).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ');
	const { result } = await dialogService.prompt<boolean>({
		message: francais ? 'Approuver ce dossier ?' : 'Trust this folder?',
		detail: francais
			? `${dossier}\n\nL'agent pourra y lire des fichiers et y lancer des commandes, sous-dossiers compris. N'approuve pas un dossier dont tu ne connais pas l'origine.`
			: `${dossier}\n\nThe agent will be able to read files and run commands in it and its subfolders. Don't trust a folder if you don't know where it comes from.`,
		custom: { icon: Codicon.shield },
		buttons: [{ label: francais ? 'Approuver' : 'Trust', run: () => true }],
		cancelButton: { label: francais ? 'Annuler' : 'Cancel', run: () => false },
	});
	if (result === true) {
		await trustService.setWorkspaceTrust(true);
	}
});
