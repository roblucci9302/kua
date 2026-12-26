// L'attente des serveurs TypeScript (kuaAttente.ts) : jamais sans fin, et pas plus longue que la réponse.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attendreAgentKua } from '../../src/stable/extensions/typescript-language-features/src/kuaAttente.ts';

const suivre = promesse => {
	const etat = { fini: false };
	promesse.then(() => { etat.fini = true; });
	return etat;
};
const tour = () => new Promise(fin => setImmediate(fin));

test('attend la réponse de l’atelier, puis part', async () => {
	let repondre;
	const etat = suivre(attendreAgentKua(() => new Promise(fin => { repondre = fin; })));
	await tour();
	assert.equal(etat.fini, false);
	repondre();
	await tour();
	assert.equal(etat.fini, true);
});

test('part tout de suite si la commande n’existe pas ou échoue', async () => {
	const rejetee = suivre(attendreAgentKua(() => Promise.reject(new Error('command not found'))));
	const lancee = suivre(attendreAgentKua(() => { throw new Error('pas de commandes'); }));
	await tour();
	assert.deepEqual([rejetee.fini, lancee.fini], [true, true]);
});

test('sans réponse, part au bout de 10 secondes, pas avant', async t => {
	t.mock.timers.enable({ apis: ['setTimeout'] });
	const etat = suivre(attendreAgentKua(() => new Promise(() => { })));
	t.mock.timers.tick(9_999);
	await tour();
	assert.equal(etat.fini, false);
	t.mock.timers.tick(1);
	await tour();
	assert.equal(etat.fini, true);
});
