// Le schede dei giochi. Una scheda dice COME si apparecchia il tavolo, non le
// regole: aggiungere un gioco vuol dire aggiungere una voce qui.
//
//   tavolo      'comune'  combinazioni di tutti, chiunque le tocca
//               'squadra' ogni squadra ha le sue
//               'terra'   carte sciolte in mezzo, come a scopa
//   scarti      'tutti'   si vedono tutti e si raccolgono tutti insieme
//               'cima'    si vede e si prende solo l'ultimo
//               null      il gioco non ha scarti
//   fineTurno   la mossa che passa la mano da sola: 'scarto', 'pesca', 'mano'
//               (qualunque carta che lascia la mano). Il pulsante c'e' comunque.
//   squadre     quante squadre, per numero di giocatori; se manca, ognuno per se'

export const GIOCHI = {
  burraco: {
    nome: 'Burraco',
    mazzo: { tipo: 'francese', copie: 2, jolly: 4 },
    giocatori: [2, 3, 4],
    mano: 11,
    pozzetti: [11, 11],
    scarti: 'tutti',
    scopri: 1,
    tavolo: 'squadra',
    squadre: { 4: 2 },
    fineTurno: 'scarto',
    combinazioni: { matte: 1, pinelle: true, semiRipetuti: true },
  },
  scala40: {
    nome: 'Scala 40',
    mazzo: { tipo: 'francese', copie: 2, jolly: 4 },
    giocatori: [2, 3, 4, 5, 6],
    mano: 13,
    scarti: 'cima',
    scopri: 1,
    tavolo: 'comune',
    fineTurno: 'scarto',
    combinazioni: { matte: 1 },
  },
  machiavelli: {
    nome: 'Machiavelli',
    mazzo: { tipo: 'francese', copie: 2 },
    giocatori: [2, 3, 4, 5, 6],
    mano: 13,
    scarti: null,
    tavolo: 'comune',
    fineTurno: 'pesca',
    combinazioni: { matte: 0 },
  },
  scopa: {
    nome: 'Scopa',
    mazzo: { tipo: 'italiano' },
    giocatori: [2, 3, 4, 6],
    mano: 3,
    aTerra: 4,
    ridai: 3,
    scarti: null,
    tavolo: 'terra',
    prese: true,
    squadre: { 4: 2, 6: 2 },
    fineTurno: 'mano',
  },
};

export const MASSIMO_GIOCATORI = 6;

export const numeroSquadre = (gioco, giocatori) =>
  GIOCHI[gioco].squadre?.[giocatori] ?? giocatori;
