/*---------------------------------------------------------------------------------------------
 *  Kua. Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Au lancement, les serveurs TypeScript prenaient le processeur à l'agent : ils attendent que sa page soit prête.
// L'atelier répond (contrib/kua, commande `_kua.attendreAgentPret`), tout de suite quand il n'y a rien à attendre :
// pas d'agent, dossier non approuvé, barre de droite fermée. Le délai ne sert qu'à la panne : les fonctions de
// TypeScript ne manquent jamais plus longtemps.

const DELAI_MAXIMAL_MS = 10_000;

export function attendreAgentKua(demander: () => PromiseLike<unknown>): Promise<void> {
	return new Promise(fin => {
		const minuterie = setTimeout(fin, DELAI_MAXIMAL_MS);
		const partir = () => {
			clearTimeout(minuterie);
			fin();
		};
		new Promise(reponse => reponse(demander())).then(partir, partir);
	});
}
