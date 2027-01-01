// Una carta e' una stringa corta: seme, valore a due cifre, copia del mazzo.
// 'C07a' e' il sette di cuori del primo mazzo, 'J00b' il secondo jolly.
// Stringhe e non oggetti perche' lo stato viaggia intero a ogni mossa.
//
// L'identita' sta nel nome, quindi una carta coperta non va MAI mandata a chi
// non la puo' vedere: ci pensa vista.js, che al suo posto manda un numero.

export const SEMI = {
  francese: ['C', 'Q', 'F', 'P'],
  italiano: ['D', 'K', 'S', 'B'],
};

const NOMI_SEMI = {
  C: 'cuori', Q: 'quadri', F: 'fiori', P: 'picche',
  D: 'denari', K: 'coppe', S: 'spade', B: 'bastoni',
};

export const seme = (carta) => carta[0];
export const valore = (carta) => Number(carta.slice(1, 3));
export const eJolly = (carta) => carta[0] === 'J';
export const eItaliana = (carta) => 'DKSB'.includes(carta[0]);

export function sigla(carta) {
  if (eJolly(carta)) return 'Jolly';
  const v = valore(carta);
  if (eItaliana(carta)) return String(v);
  return { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[v] ?? String(v);
}

export function nomeCarta(carta) {
  if (eJolly(carta)) return 'jolly';
  const v = valore(carta);
  const nomi = eItaliana(carta)
    ? { 1: 'asso', 8: 'fante', 9: 'cavallo', 10: 're' }
    : { 1: 'asso', 11: 'fante', 12: 'donna', 13: 're' };
  return `${nomi[v] ?? v} di ${NOMI_SEMI[seme(carta)]}`;
}

export function conArticolo(carta) {
  const nome = nomeCarta(carta);
  if (/^(asso|8)/.test(nome)) return `l'${nome}`;
  return (nome.startsWith('donna') ? 'la ' : 'il ') + nome;
}

export function creaMazzo({ tipo, copie = 1, jolly = 0 }) {
  const massimo = tipo === 'italiano' ? 10 : 13;
  const carte = [];
  for (let c = 0; c < copie; c++) {
    for (const s of SEMI[tipo]) {
      for (let v = 1; v <= massimo; v++) {
        carte.push(s + String(v).padStart(2, '0') + 'abcd'[c]);
      }
    }
  }
  for (let j = 0; j < jolly; j++) carte.push('J00' + 'abcdefgh'[j]);
  return carte;
}

// Intero uniforme fra 0 e n-1. I valori in cima vanno scartati: col solo resto
// della divisione le prime carte uscirebbero un filo piu' spesso delle altre.
export function casoVero(n) {
  const limite = Math.floor(0x100000000 / n) * n;
  const pozzo = new Uint32Array(1);
  do crypto.getRandomValues(pozzo); while (pozzo[0] >= limite);
  return pozzo[0] % n;
}

export function mescola(carte, caso = casoVero) {
  const m = [...carte];
  for (let i = m.length - 1; i > 0; i--) {
    const j = caso(i + 1);
    [m[i], m[j]] = [m[j], m[i]];
  }
  return m;
}
