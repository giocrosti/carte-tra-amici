// Riconosce scale e tris, e li mette in ordine. Non vieta niente: serve a
// sistemare le carte calate alla rinfusa e a dire se la combinazione torna.

import { seme, valore, eJolly } from './carte.js';

// Mette le carte nelle caselle di una scala che comincia da `inizio` (1-14: il
// 14 e' l'asso sopra il re). Ridice l'ordine e quante matte ha speso, o null.
function provaScala(carte, inizio, regole) {
  const caselle = new Array(carte.length).fill(null);
  const fine = inizio + carte.length - 1;
  const matte = [];
  const ilSeme = regole.semeScala;

  for (const c of carte) {
    if (eJolly(c)) { matte.push(c); continue; }
    const posti = valore(c) === 1 ? [1, 14] : [valore(c)];
    const posto = seme(c) === ilSeme
      && posti.find((p) => p >= inizio && p <= fine && !caselle[p - inizio]);
    if (posto) caselle[posto - inizio] = c;
    else if (regole.pinelle && valore(c) === 2) matte.push(c);
    else return null;
  }
  if (matte.length > regole.matte) return null;
  const spese = matte.length;
  return { ordine: caselle.map((c) => c ?? matte.shift()), matte: spese };
}

function trovaScala(carte, regole) {
  let migliore = null;
  const semi = new Set(carte.filter((c) => !eJolly(c)).map(seme));
  for (const semeScala of semi) {
    for (let inizio = 1; inizio + carte.length - 1 <= 14; inizio++) {
      const prova = provaScala(carte, inizio, { ...regole, semeScala });
      if (!prova) continue;
      // Se le carte sono gia' in fila cosi' come stanno, l'ordine e' una scelta
      // di chi le ha calate (il jolly davanti e non in coda): si rispetta.
      const giaInFila = prova.ordine.every((c, i) => c === carte[i]);
      const punti = -prova.matte * 100 + (giaInFila ? 50 : 0) + inizio;
      if (!migliore || punti > migliore.punti) migliore = { ...prova, punti };
    }
  }
  return migliore;
}

function trovaTris(carte, regole) {
  const valori = new Set(carte.filter((c) => !eJolly(c)).map(valore));
  for (const v of valori) {
    const naturali = carte.filter((c) => !eJolly(c) && valore(c) === v);
    const altre = carte.filter((c) => !naturali.includes(c));
    if (!altre.every((c) => eJolly(c) || (regole.pinelle && valore(c) === 2))) continue;
    if (altre.length > regole.matte || naturali.length < 2) continue;
    if (!regole.semiRipetuti) {
      if (new Set(naturali.map(seme)).size < naturali.length) continue;
      if (carte.length > 4) continue;
    }
    return { ordine: [...naturali, ...altre], matte: altre.length };
  }
  return null;
}

export function riconosci(carte, regole) {
  if (!regole || carte.length < 3) return null;
  const tris = trovaTris(carte, regole);
  if (tris) return { tipo: 'tris', ordine: tris.ordine, matte: tris.matte };
  const scala = trovaScala(carte, regole);
  if (scala) return { tipo: 'scala', ordine: scala.ordine, matte: scala.matte };
  return null;
}
