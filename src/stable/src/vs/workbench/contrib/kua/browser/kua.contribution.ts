/*---------------------------------------------------------------------------------------------
 *  Kua. Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// La coque de Kua (§ 3 du design system) au premier lancement, sans réglage de l'utilisateur :
// réglages par défaut, agent ouvert à droite, hauteurs CSS (media/kua.css). Les constantes
// sont dans workbench/common/kuaCoque.ts. Importé par workbench.desktop.main.ts.

import './media/kua.css';
import { onUnexpectedError } from '../../../../base/common/errors.js';
import { Disposable } from '../../../../base/common/lifecycle.js';
import { Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../platform/configuration/common/configurationRegistry.js';
import { Registry } from '../../../../platform/registry/common/platform.js';
import { IStorageService, StorageScope } from '../../../../platform/storage/common/storage.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../common/contributions.js';
import { KUA_CONTENEUR_AGENT } from '../../../common/kuaCoque.js';
import { IViewDescriptorService, ViewContainerLocation } from '../../../common/views.js';
import { IExtensionService } from '../../../services/extensions/common/extensions.js';
import { IWorkbenchLayoutService, Parts } from '../../../services/layout/browser/layoutService.js';
import { IPaneCompositePartService } from '../../../services/panecomposite/browser/panecomposite.js';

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
	}
}]);

/**
 * Au démarrage, la barre secondaire restaure le conteneur par défaut de VS Code (le Chat), vide
 * quand ses fonctions sont coupées. Une fois les extensions enregistrées, ouvre à sa place le
 * conteneur de l'agent : sur un espace de travail neuf, ou si le conteneur actif est vide.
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
	) {
		super();

		this.ouvrirAgent().then(undefined, onUnexpectedError);
	}

	private async ouvrirAgent(): Promise<void> {
		await this.layoutService.whenRestored;
		await this.extensionService.whenInstalledExtensionsRegistered();
		if (this._store.isDisposed) {
			return;
		}

		if (!this.layoutService.isVisible(Parts.AUXILIARYBAR_PART)) {
			return;
		}

		const agent = this.viewDescriptorService.getViewContainerById(KUA_CONTENEUR_AGENT);
		if (!agent || this.viewDescriptorService.getViewContainerLocation(agent) !== ViewContainerLocation.AuxiliaryBar) {
			return; // agent absent (éditeur public sans agent) ou déplacé ailleurs par l'utilisateur
		}

		const actif = this.paneCompositeService.getActivePaneComposite(ViewContainerLocation.AuxiliaryBar);
		if (actif?.getId() === agent.id) {
			return;
		}

		if (actif && !this.storageService.isNew(StorageScope.WORKSPACE) && !this.estVide(actif.getId())) {
			return; // l'utilisateur a choisi un autre conteneur dans cet espace de travail
		}

		await this.paneCompositeService.openPaneComposite(agent.id, ViewContainerLocation.AuxiliaryBar, false);
	}

	private estVide(idConteneur: string): boolean {
		const conteneur = this.viewDescriptorService.getViewContainerById(idConteneur);
		return !conteneur || this.viewDescriptorService.getViewContainerModel(conteneur).activeViewDescriptors.length === 0;
	}
}

registerWorkbenchContribution2(KuaAgentADroiteContribution.ID, KuaAgentADroiteContribution, WorkbenchPhase.AfterRestored);
