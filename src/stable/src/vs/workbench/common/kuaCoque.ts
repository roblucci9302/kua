/*---------------------------------------------------------------------------------------------
 *  Kua. Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// La coque de Kua (§ 3 du design system) : conteneurs montrés en onglets, largeurs et
// hauteurs par défaut. Les fichiers de VS Code n'appellent que ce module ; les hauteurs
// CSS correspondantes sont dans contrib/kua/browser/media/kua.css (les garder égales).
// La barre de titre (40 px) est fixée dans platform/window/common/window.ts, qui ne peut
// pas importer ce module (couche plateforme).

import { FONT } from '../../base/common/font.js';
import { language } from '../../base/common/platform.js';

/** La coque parle la langue de l'éditeur : français, sinon anglais. */
export const KUA_EN_FRANCAIS = language === 'fr' || language.startsWith('fr-');

/** Conteneurs de la barre latérale gauche montrés en onglets texte, avec leur libellé. */
export const KUA_ONGLETS_LATERAUX: ReadonlyMap<string, string> = new Map([
	['workbench.view.explorer', KUA_EN_FRANCAIS ? 'Fichiers' : 'Files'],
	['workbench.view.search', KUA_EN_FRANCAIS ? 'Recherche' : 'Search'],
	['workbench.view.scm', 'Versions'],
]);

/** Libellé d'un onglet de la barre latérale, `undefined` si le conteneur n'y a pas d'onglet. */
export function kuaLibelleOngletLateral(idConteneur: string): string | undefined {
	return KUA_ONGLETS_LATERAUX.get(idConteneur);
}

/** Conteneur de l'agent (`viewsContainers.secondarySidebar` de l'extension intégrée). */
export const KUA_CONTENEUR_AGENT = 'workbench.view.extension.kilo-code-ActivityBar';

/** La page de l'agent, dans ce conteneur. */
export const KUA_VUE_AGENT = 'kilo-code.SidebarProvider';

/** Conteneur qui dit, dans un dossier non approuvé, pourquoi l'agent est éteint (extension intégrée kua.dossier). */
export const KUA_CONTENEUR_DOSSIER = 'workbench.view.extension.kua-dossier';

/** Commande du bouton de cette explication : la question d'approbation de Kua (kua.contribution.ts). */
export const KUA_COMMANDE_APPROUVER_DOSSIER = 'kua.approuverDossier';

export const KUA_LARGEUR_LATERALE = 232;
export const KUA_LARGEUR_AGENT = 372;
/** Largeur laissée au moins à l'éditeur quand la fenêtre est trop étroite pour les deux barres. */
export const KUA_LARGEUR_EDITEUR_MIN = 400;

export interface IKuaLargeurs {
	readonly laterale: number;
	readonly agent: number;
}

/**
 * Largeurs par défaut de la barre latérale et de la barre de l'agent. Si la fenêtre ne laisse
 * pas `KUA_LARGEUR_EDITEUR_MIN` à l'éditeur, les deux barres sont réduites dans la même
 * proportion (les largeurs minimales des parties restent tenues par la grille).
 */
export function kuaLargeursParDefaut(largeurFenetre: number): IKuaLargeurs {
	const voulu = KUA_LARGEUR_LATERALE + KUA_LARGEUR_AGENT;
	const disponible = largeurFenetre - KUA_LARGEUR_EDITEUR_MIN;
	if (disponible >= voulu) {
		return { laterale: KUA_LARGEUR_LATERALE, agent: KUA_LARGEUR_AGENT };
	}

	const proportion = Math.max(0, disponible) / voulu;
	return {
		laterale: Math.floor(KUA_LARGEUR_LATERALE * proportion),
		agent: Math.floor(KUA_LARGEUR_AGENT * proportion),
	};
}

// Hauteurs, en px : la valeur du design system à la taille de police par défaut, puis
// proportionnelle à la taille réglée, comme les coefficients de VSCodium (base/common/font.ts).

const POLICE_LATERALE_DEFAUT = 13;
const POLICE_ONGLETS_DEFAUT = 13;
const POLICE_PANNEAU_DEFAUT = 13;
const POLICE_BARRE_ETAT_DEFAUT = 12;

const HAUTEUR_ONGLETS_LATERAUX = 36;
const HAUTEUR_ONGLETS_FICHIERS = 36;
const HAUTEUR_EN_TETE_PANNEAU = 32;
const HAUTEUR_EN_TETE_AGENT = 40;
const HAUTEUR_BARRE_ETAT = 24;

/** En-tête de la barre latérale qui porte les onglets (barre d'activité en haut). */
export function kuaHauteurOngletsLateraux(): number {
	return FONT.sidebarSize * HAUTEUR_ONGLETS_LATERAUX / POLICE_LATERALE_DEFAUT;
}

/** Onglets de fichiers (hauteur « normal » des onglets de l'éditeur). */
export function kuaHauteurOngletsFichiers(): number {
	return FONT.tabsSize * HAUTEUR_ONGLETS_FICHIERS / POLICE_ONGLETS_DEFAUT;
}

/** Titre du panneau du bas (terminal). */
export function kuaHauteurEnTetePanneau(): number {
	return FONT.bottomPaneSize * HAUTEUR_EN_TETE_PANNEAU / POLICE_PANNEAU_DEFAUT;
}

/** Titre de la barre secondaire (l'agent) ; elle suit la police de la barre latérale. */
export function kuaHauteurEnTeteAgent(): number {
	return FONT.sidebarSize * HAUTEUR_EN_TETE_AGENT / POLICE_LATERALE_DEFAUT;
}

/** Barre d'état. */
export function kuaHauteurBarreEtat(): number {
	return FONT.statusBarSize * HAUTEUR_BARRE_ETAT / POLICE_BARRE_ETAT_DEFAUT;
}
