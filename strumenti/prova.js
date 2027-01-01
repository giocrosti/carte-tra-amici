// Fa sedere dei telefoni finti a un tavolo vero e ci gioca, toccando lo schermo
// come farebbe una persona. Serve il server acceso (npm run dev) e Playwright.
//
//   node strumenti/prova.js            tutte le prove, foto in schermate/
//   node strumenti/prova.js burraco    una sola

import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE ?? 'http://localhost:5173';
const NOMI = ['Giorgio', 'Anna', 'Luca', 'Marta', 'Pietro', 'Sofia'];
mkdirSync('schermate', { recursive: true });

const browser = await chromium.launch();
const errori = [];

async function telefono(nome) {
  const ctx = await browser.newContext({ ...devices['iPhone 15 Pro'], defaultBrowserType: undefined });
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  p.on('pageerror', (e) => errori.push(`${nome}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errori.push(`${nome}: ${m.text()}`));
  p.nome = nome;
  return p;
}
const tocca = (p, testo) => p.getByRole('button', { name: testo, exact: true }).tap();
const foto = async (p, nome) => { await p.waitForTimeout(350); await p.screenshot({ path: `schermate/${nome}.png` }); };
const carte = (p) => p.locator('.mano .carta');
const quante = async (p, n) => p.waitForFunction((x) => document.querySelectorAll('.mano .carta').length === x, n);
// Si tocca la fetta che sporge: il resto e' coperto dalla carta accanto.
const scegli = (p, i) => carte(p).nth(i).tap({ position: { x: 9, y: 20 } });
const turno = async (tutti) => {
  for (let i = 0; i < 40; i++) {
    for (const p of tutti) if (await p.locator('.tocca').count()) return p;
    await tutti[0].waitForTimeout(50);
  }
  throw new Error('non tocca a nessuno');
};

async function siedi(quanti) {
  const tutti = await Promise.all(NOMI.slice(0, quanti).map(telefono));
  const [primo, ...altri] = tutti;
  await primo.goto(BASE);
  await primo.fill('#nome', primo.nome);
  await tocca(primo, 'Apri un tavolo');
  const codice = await primo.locator('.invito strong').innerText();
  for (const p of altri) {
    await p.goto(`${BASE}/?tavolo=${codice}`);
    await p.fill('#nome', p.nome);
    await tocca(p, 'Entra');
    await p.locator('.posti').waitFor();
  }
  await primo.waitForFunction((n) => document.querySelectorAll('.posti li').length === n, quanti);
  return { tutti, codice };
}
async function comincia(tutti, gioco, mano) {
  await tutti[0].locator(`[data-gioco=${gioco}]`).last().tap();
  await tocca(tutti[0], 'Dai le carte');
  await Promise.all(tutti.map((p) => quante(p, mano)));
}
async function trascina(p, daX, daY, aX, aY) {
  await p.mouse.move(daX, daY);
  await p.mouse.down();
  await p.mouse.move((daX + aX) / 2, (daY + aY) / 2, { steps: 4 });
  await p.mouse.move(aX, aY, { steps: 4 });
  await p.mouse.up();
}
const centroDi = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

const PROVE = {
  async burraco() {
    const { tutti } = await siedi(4);
    await foto(tutti[0], 'sala');
    await comincia(tutti, 'burraco', 11);
    const io = await turno(tutti);
    await foto(io, 'burraco-inizio');
    await io.locator('[data-posto=mazzo]').tap();
    await quante(io, 12);
    for (const i of [0, 1, 2]) await scegli(io, i);
    await foto(io, 'burraco-scelte');
    await tocca(io, 'Cala');
    await quante(io, 9);
    await scegli(io, 0);
    await io.locator('.gruppo .qui').tap();
    await quante(io, 8);
    // trascinata negli scarti
    const [x, y] = await centroDi(carte(io).last());
    await trascina(io, x, y, ...await centroDi(io.locator('.pila.scarti')));
    await quante(io, 7);
    const dopo = await turno(tutti.filter((p) => p !== io));
    assert.notEqual(dopo, io);
    await dopo.locator('.pila.scarti').tap();
    await foto(dopo, 'burraco-scarti');
    await dopo.getByRole('button', { name: /^Raccogli/ }).tap();
    await quante(dopo, 13);
    await foto(dopo, 'burraco-dopo');
    // fra le carte di un gruppo altrui non deve spuntare altro testo
    assert.equal(await dopo.locator('.gruppo .fila').first().evaluate((f) => [...f.childNodes].every((n) => n.nodeType === 1)), true);
    await dopo.getByRole('button', { name: 'Menu', exact: true }).tap();
    await foto(dopo, 'menu');
  },

  async scala40() {
    const { tutti, codice } = await siedi(6);
    await comincia(tutti, 'scala40', 13);
    const io = await turno(tutti);
    await io.locator('[data-posto=mazzo]').tap();
    await quante(io, 14);
    await foto(io, 'scala40-sei');
    await tocca(io, 'Annulla');
    await quante(io, 13);

    // chi non e' di turno viene avvisato, e al secondo tocco passa
    const altro = tutti.find((p) => p !== io);
    await altro.locator('[data-posto=mazzo]').tap();
    await altro.locator('#avviso.acceso').getByText('Tocca a').waitFor();
    assert.equal(await carte(altro).count(), 13);
    await altro.locator('[data-posto=mazzo]').tap();
    await quante(altro, 14);

    // riordino trascinando: la prima carta in fondo
    await altro.waitForTimeout(350); // la carta pescata deve finire di volare
    const prima = await carte(altro).first().getAttribute('data-carta');
    const a = await carte(altro).first().boundingBox();
    const b = await carte(altro).last().boundingBox();
    await trascina(altro, a.x + 9, a.y + 20, b.x + b.width - 4, b.y + 40);
    await altro.waitForTimeout(300);
    assert.equal(await carte(altro).last().getAttribute('data-carta'), prima);

    // ricaricare la pagina: stesso posto, stesse carte, stesso ordine
    const mie = await carte(altro).evaluateAll((l) => l.map((k) => k.dataset.carta));
    await altro.reload();
    await quante(altro, 14);
    assert.deepEqual(await carte(altro).evaluateAll((l) => l.map((k) => k.dataset.carta)), mie);

    // telefono perso: da un altro apparecchio si riprende il posto dell'assente
    await altro.context().close();
    const nuovo = await telefono('Nuovo');
    await nuovo.goto(`${BASE}/?tavolo=${codice}`);
    await nuovo.fill('#nome', 'Nuovo');
    await tocca(nuovo, 'Entra');
    await nuovo.getByRole('button', { name: `Sono ${altro.nome}` }).waitFor();
    assert.equal(await nuovo.getByRole('button', { name: /^Sono/ }).count(), 1);
    await foto(nuovo, 'posti');
    await tocca(nuovo, `Sono ${altro.nome}`);
    await quante(nuovo, 14);
  },

  async machiavelli() {
    const { tutti } = await siedi(3);
    await comincia(tutti, 'machiavelli', 13);
    const io = await turno(tutti);
    for (let g = 0; g < 3; g++) {
      for (const i of [0, 1, 2]) await scegli(io, i);
      await tocca(io, 'Cala');
      await quante(io, 13 - 3 * (g + 1));
    }
    // una da un gruppo e una dalla mano: nuova combinazione
    await io.locator('.gruppo').first().locator('.carta').first().tap({ position: { x: 6, y: 20 } });
    await scegli(io, 0);
    await foto(io, 'machiavelli');
    await io.locator('.qui.nuovo').tap();
    await io.waitForFunction(() => document.querySelectorAll('.gruppo').length === 4);
    await io.locator('[data-posto=mazzo]').tap();
    assert.notEqual(await turno(tutti.filter((p) => p !== io)), io);
  },

  async scopa() {
    const { tutti } = await siedi(2);
    await comincia(tutti, 'scopa', 3);
    let io = await turno(tutti);
    await scegli(io, 1);
    await io.locator('.terra .carta').first().tap();
    await foto(io, 'scopa');
    await tocca(io, 'Prendi');
    await quante(io, 2);
    for (let giro = 0; giro < 200; giro++) {
      if (await tutti[0].getByRole('button', { name: 'Scopri le carte' }).count()) break;
      const dai = tutti[0].getByRole('button', { name: 'Dai altre 3' });
      if (await dai.count()) { await dai.tap(); await quante(tutti[0], 3); continue; }
      io = await turno(tutti);
      const n = await carte(io).count();
      if (!n) { await io.waitForTimeout(60); continue; }
      await scegli(io, 0);
      await tocca(io, 'Cala');
      await quante(io, n - 1);
      await io.waitForTimeout(60);
    }
    await foto(tutti[0], 'scopa-ultime');
    await tocca(tutti[0], 'Scopri le carte');
    await foto(tutti[1], 'scopa-fine');
    await tocca(tutti[1], 'Nuova mano');
    await quante(tutti[0], 3);
  },
};

const scelte = process.argv.slice(2);
const esiti = await Promise.all(Object.entries(PROVE)
  .filter(([n]) => !scelte.length || scelte.includes(n))
  .map(([n, fai]) => fai().then(() => `ok   ${n}`, (e) => `ROTTO ${n}: ${e.stack.split('\n').slice(0, 9).join('\n  ')}`)));
console.log(esiti.join('\n'));
if (errori.length) console.log('errori in pagina:\n' + errori.join('\n'));
await browser.close();
process.exit(esiti.every((e) => e.startsWith('ok')) && !errori.length ? 0 : 1);
