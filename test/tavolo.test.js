import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaMazzo, mescola } from '../src/tavolo/carte.js';
import { GIOCHI } from '../src/tavolo/giochi.js';
import { riconosci } from '../src/tavolo/combinazioni.js';
import { creaPartita, siedi, alzati, applica, MossaNonValida } from '../src/tavolo/partita.js';
import { vista } from '../src/tavolo/vista.js';

// Un caso ripetibile: i test devono dare sempre le stesse carte.
function casoFinto(seme = 1) {
  let x = seme;
  return (n) => { x = (x * 48271) % 2147483647; return x % n; };
}
const ID = ['a', 'b', 'c', 'd', 'e', 'f'];
function tavolo(gioco, quanti, seme = 1) {
  let p = creaPartita();
  for (const id of ID.slice(0, quanti)) p = siedi(p, id, id.toUpperCase());
  p = applica(p, 'a', { tipo: 'scegliGioco', gioco });
  return applica(p, 'a', { tipo: 'inizia' }, casoFinto(seme));
}
const tutte = ({ stato: s }) => [
  ...s.mazzo, ...s.scarti, ...s.pozzetti.flat(), ...s.prese.flat(),
  ...s.gruppi.flatMap((g) => g.carte), ...s.giocatori.flatMap((g) => g.mano),
].sort();
const chiHaIlTurno = (p) => p.stato.giocatori[p.stato.turno].id;
const mano = (p, id) => p.stato.giocatori.find((g) => g.id === id).mano;

test('i mazzi hanno il numero giusto di carte, tutte diverse', () => {
  for (const [gioco, quante] of [['burraco', 108], ['scala40', 108], ['machiavelli', 104], ['scopa', 40]]) {
    const m = creaMazzo(GIOCHI[gioco].mazzo);
    assert.equal(m.length, quante);
    assert.equal(new Set(m).size, quante);
  }
});

test('mescolare non perde e non inventa carte', () => {
  const m = creaMazzo(GIOCHI.burraco.mazzo);
  assert.deepEqual(mescola(m).sort(), [...m].sort());
  assert.notDeepEqual(mescola(m), m);
});

test('ogni gioco si apparecchia per ogni numero di giocatori ammesso', () => {
  for (const [nome, g] of Object.entries(GIOCHI)) {
    for (const n of g.giocatori) {
      const p = tavolo(nome, n);
      assert.deepEqual(tutte(p), creaMazzo(g.mazzo).sort(), `${nome} in ${n}`);
      assert.ok(p.stato.giocatori.every((x) => x.mano.length === g.mano));
    }
  }
});

test('in cinque a burraco non si comincia', () => {
  assert.throws(() => tavolo('burraco', 5), MossaNonValida);
});

test('nessuna carta coperta esce dalla vista', () => {
  for (const nome of Object.keys(GIOCHI)) {
    const p = tavolo(nome, 4);
    const testo = JSON.stringify(vista(p, 'a'));
    const s = p.stato;
    const coperte = [...s.mazzo, ...s.pozzetti.flat(), ...mano(p, 'b'), ...mano(p, 'c'), ...mano(p, 'd')];
    for (const c of coperte) assert.ok(!testo.includes(c), `${nome}: ${c} si vede`);
    for (const c of mano(p, 'a')) assert.ok(testo.includes(c));
  }
});

test('a scala 40 degli scarti si vede solo la cima', () => {
  let p = tavolo('scala40', 2);
  const sotto = p.stato.scarti[0];
  p = applica(p, chiHaIlTurno(p), { tipo: 'pesca' });
  const chi = chiHaIlTurno(p);
  p = applica(p, chi, { tipo: 'sposta', carte: [mano(p, chi)[0]], a: { zona: 'scarti' } });
  const v = vista(p, 'a');
  assert.equal(v.scarti.quanti, 2);
  assert.equal(v.scarti.carte.length, 1);
  assert.notEqual(v.scarti.carte[0], sotto);
});

test('le prese si scoprono solo a mano finita', () => {
  let p = tavolo('scopa', 2);
  const chi = chiHaIlTurno(p);
  p = applica(p, chi, { tipo: 'prendi', carte: [mano(p, chi)[0], p.stato.gruppi[0].carte[0]] });
  assert.ok(vista(p, 'a').prese.every((x) => !x.carte));
  p = applica(p, 'a', { tipo: 'chiudi' });
  assert.equal(vista(p, 'a').prese.flatMap((x) => x.carte).length, 2);
});

test('non si toccano le carte in mano a un altro', () => {
  const p = tavolo('scala40', 2);
  assert.throws(() => applica(p, 'a', { tipo: 'sposta', carte: [mano(p, 'b')[0]], a: { zona: 'nuovo' } }), MossaNonValida);
  assert.throws(() => applica(p, 'a', { tipo: 'sposta', carte: [p.stato.mazzo[0]], a: { zona: 'mano' } }), MossaNonValida);
});

test('lo scarto passa il turno, ma solo se a scartare e\' chi e\' di mano', () => {
  let p = tavolo('burraco', 2);
  const chi = chiHaIlTurno(p);
  const altro = chi === 'a' ? 'b' : 'a';
  p = applica(p, altro, { tipo: 'sposta', carte: [mano(p, altro)[0]], a: { zona: 'scarti' } });
  assert.equal(chiHaIlTurno(p), chi);
  p = applica(p, chi, { tipo: 'sposta', carte: [mano(p, chi)[0]], a: { zona: 'scarti' } });
  assert.equal(chiHaIlTurno(p), altro);
});

test('a burraco gli scarti si prendono tutti, a scala 40 uno', () => {
  for (const [gioco, restano] of [['burraco', 0], ['scala40', 1]]) {
    let p = tavolo(gioco, 2);
    const chi = chiHaIlTurno(p);
    p = applica(p, chi, { tipo: 'sposta', carte: [mano(p, chi)[0]], a: { zona: 'scarti' } });
    p = applica(p, chi, { tipo: 'raccogli' });
    assert.equal(p.stato.scarti.length, restano, gioco);
  }
});

test('le combinazioni degli avversari a burraco non si toccano', () => {
  let p = tavolo('burraco', 4);
  p = applica(p, 'a', { tipo: 'sposta', carte: mano(p, 'a').slice(0, 3), a: { zona: 'nuovo' } });
  const id = p.stato.gruppi[0].id;
  const aggiungi = (chi) => applica(p, chi, { tipo: 'sposta', carte: [mano(p, chi)[0]], a: { zona: 'gruppo', id } });
  assert.throws(() => aggiungi('b'), MossaNonValida);
  assert.equal(aggiungi('c').stato.gruppi[0].carte.length, 4); // il compagno si'
});

test('a machiavelli si rompe una combinazione e se ne fa un\'altra', () => {
  let p = tavolo('machiavelli', 2);
  p = applica(p, 'a', { tipo: 'sposta', carte: mano(p, 'a').slice(0, 4), a: { zona: 'nuovo' } });
  const [prima, ...resto] = p.stato.gruppi[0].carte;
  p = applica(p, 'b', { tipo: 'sposta', carte: [prima, mano(p, 'b')[0]], a: { zona: 'nuovo' } });
  assert.deepEqual(p.stato.gruppi.map((g) => g.carte.length), [3, 2]);
  p = applica(p, 'b', { tipo: 'sposta', carte: resto, a: { zona: 'gruppo', id: p.stato.gruppi[1].id } });
  assert.equal(p.stato.gruppi.length, 1); // quello svuotato sparisce
  assert.deepEqual(tutte(p), creaMazzo(GIOCHI.machiavelli.mazzo).sort());
});

test('svuotare la terra e\' scopa, e si ridanno tre carte quando finiscono', () => {
  let p = tavolo('scopa', 2);
  const chi = chiHaIlTurno(p);
  assert.throws(() => applica(p, 'a', { tipo: 'ridai' }), MossaNonValida);
  p = applica(p, chi, { tipo: 'prendi', carte: [mano(p, chi)[0], ...p.stato.gruppi[0].carte] });
  assert.equal(p.stato.scope.reduce((a, b) => a + b), 1);
  while (p.stato.giocatori.some((g) => g.mano.length)) {
    const t = chiHaIlTurno(p);
    p = applica(p, t, { tipo: 'sposta', carte: [mano(p, t)[0]], a: { zona: 'terra' } });
  }
  p = applica(p, 'a', { tipo: 'ridai' });
  assert.ok(p.stato.giocatori.every((g) => g.mano.length === 3));
});

test('a fine scopa la terra va a chi ha preso per ultimo', () => {
  let p = tavolo('scopa', 2);
  const chi = chiHaIlTurno(p);
  p = applica(p, chi, { tipo: 'prendi', carte: [mano(p, chi)[0], p.stato.gruppi[0].carte[0]] });
  assert.equal(applica(p, 'a', { tipo: 'chiudi' }).stato.gruppi[0].carte.length, 3); // a meta' no
  while (p.stato.mazzo.length || p.stato.giocatori.some((g) => g.mano.length)) {
    const t = chiHaIlTurno(p);
    p = mano(p, t).length
      ? applica(p, t, { tipo: 'sposta', carte: [mano(p, t)[0]], a: { zona: 'terra' } })
      : applica(p, t, { tipo: 'ridai' });
  }
  p = applica(p, 'a', { tipo: 'chiudi' });
  assert.equal(p.stato.prese[p.stato.giocatori.findIndex((g) => g.id === chi)].length, 40);
});

test('si annulla solo la propria ultima mossa, e tutto torna com\'era', () => {
  const prima = tavolo('burraco', 2);
  let p = applica(prima, 'a', { tipo: 'pesca' });
  assert.throws(() => applica(p, 'b', { tipo: 'annulla' }), MossaNonValida);
  const girata = [...mano(p, 'b')].reverse();
  p = applica(p, 'b', { tipo: 'ordinaMano', ordine: girata });
  p = applica(p, 'a', { tipo: 'annulla' });
  assert.deepEqual(p.stato.mazzo, prima.stato.mazzo);
  assert.deepEqual(mano(p, 'a'), mano(prima, 'a'));
  assert.deepEqual(mano(p, 'b'), girata); // l'ordine scelto dall'altro resta
});

test('una mossa rifiutata non cambia niente', () => {
  const p = tavolo('burraco', 2);
  const foto = structuredClone(p);
  assert.throws(() => applica(p, 'a', { tipo: 'sposta', carte: [mano(p, 'a')[0], 'P13z'], a: { zona: 'nuovo' } }));
  assert.throws(() => applica(p, 'a', { tipo: 'constructor' }), MossaNonValida);
  assert.deepEqual(p, foto);
});

test('a partita iniziata non ci si siede e non ci si alza', () => {
  const p = tavolo('scopa', 2);
  assert.throws(() => siedi(p, 'z', 'Z'), MossaNonValida);
  assert.throws(() => alzati(p, 'a'), MossaNonValida);
  assert.equal(siedi(p, 'a', 'Nuovo').stato.giocatori[0].nome, 'Nuovo');
});

test('finito il mazzo si rimescolano gli scarti tranne l\'ultimo', () => {
  let p = structuredClone(tavolo('scala40', 2));
  p.stato.scarti.push(...p.stato.mazzo.splice(0));
  const cima = p.stato.scarti.at(-1);
  p = applica(p, 'a', { tipo: 'rimescola' }, casoFinto());
  assert.deepEqual(p.stato.scarti, [cima]);
  assert.deepEqual(tutte(p), creaMazzo(GIOCHI.scala40.mazzo).sort());
});

// --- combinazioni ---
const B = GIOCHI.burraco.combinazioni;
const S = GIOCHI.scala40.combinazioni;
const M = GIOCHI.machiavelli.combinazioni;
const c = (s) => s.split(' ').map((x) => (x.length === 3 ? x + 'a' : x));

test('le scale si riordinano, con l\'asso sotto o sopra', () => {
  assert.deepEqual(riconosci(c('C07 C05 C06'), S).ordine, c('C05 C06 C07'));
  assert.deepEqual(riconosci(c('P01 P13 P12'), M).ordine, c('P12 P13 P01'));
  assert.deepEqual(riconosci(c('P03 P01 P02'), M).ordine, c('P01 P02 P03'));
  assert.equal(riconosci(c('P13 P01 P02'), M), null);
  assert.equal(riconosci(c('P04 P05 C06'), M), null);
});

test('il jolly riempie il buco, e resta dove lo si mette se va bene', () => {
  assert.deepEqual(riconosci(c('C07 J00 C05'), S).ordine, c('C05 J00 C07'));
  assert.deepEqual(riconosci(c('J00 C05 C06'), S).ordine, c('J00 C05 C06'));
  assert.equal(riconosci(c('C05 J00 J00b'), S), null);
  assert.equal(riconosci(c('C05 C06 J00'), M), null);
});

test('la pinella vale due o matta', () => {
  assert.equal(riconosci(c('C01 C02 C03'), B).matte, 0);
  const r = riconosci(c('C05 P02 C07'), B);
  assert.deepEqual([r.ordine, r.matte], [c('C05 P02 C07'), 1]);
  assert.equal(riconosci(c('C05 P02 C07'), S), null);
  // il due di cuori al suo posto piu' una pinella che chiude il buco
  assert.equal(riconosci(c('C01 C02 P02 C04'), B).matte, 1);
});

test('i tris: semi diversi a scala 40, ripetuti a burraco', () => {
  assert.equal(riconosci(c('C08 P08 F08'), S).tipo, 'tris');
  assert.equal(riconosci(c('C08 C08b F08'), S), null);
  assert.equal(riconosci(c('C08 C08b F08 P08 Q08 P08b J00'), B).tipo, 'tris');
  assert.equal(riconosci(c('C08 P08'), S), null);
});
