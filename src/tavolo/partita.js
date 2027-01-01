// Lo stato del tavolo e le mosse. Niente rete e niente DOM: gira uguale nel
// server e nei test.
//
// Il tavolo e' libero: qui si vieta solo cio' che con le carte vere sarebbe
// barare (toccare la mano di un altro, guardare nel mazzo) o impossibile. Chi
// gioca fuori turno o cala una scala sbagliata lo fermano gli amici.

import { creaMazzo, mescola, conArticolo, valore, casoVero } from './carte.js';
import { GIOCHI, MASSIMO_GIOCATORI, numeroSquadre } from './giochi.js';
import { riconosci } from './combinazioni.js';

export class MossaNonValida extends Error {}
const no = (testo) => { throw new MossaNonValida(testo); };

const MOSSE_ANNULLABILI = 30;
const RIGHE_REGISTRO = 40;

export function creaPartita() {
  return {
    stato: {
      fase: 'attesa', // 'attesa' | 'gioco' | 'fine'
      gioco: 'burraco',
      giocatori: [],
      mazziere: -1,
      turno: 0,
      registro: [],
      riga: 0,
      ...tavoloVuoto(0),
    },
    storia: [],
  };
}

function tavoloVuoto(squadre) {
  return {
    mazzo: [],
    scarti: [],
    gruppi: [],
    prossimoGruppo: 1,
    pozzetti: [],
    prese: Array.from({ length: squadre }, () => []),
    scope: new Array(squadre).fill(0),
    ultimaPresa: null,
  };
}

export const squadraDi = (stato, posto) =>
  posto % numeroSquadre(stato.gioco, stato.giocatori.length);

function annota(stato, testo) {
  stato.registro.push({ n: ++stato.riga, testo });
  stato.registro = stato.registro.slice(-RIGHE_REGISTRO);
}

// --- chi siede al tavolo -------------------------------------------------

export function siedi(partita, id, nome) {
  const nuova = structuredClone(partita);
  const { stato } = nuova;
  const mio = stato.giocatori.find((g) => g.id === id);
  if (mio) { mio.nome = nome; return nuova; }
  if (stato.fase !== 'attesa') no('La partita è già cominciata');
  if (stato.giocatori.length >= MASSIMO_GIOCATORI) no('Il tavolo è pieno');
  stato.giocatori.push({ id, nome, mano: [], pozzetto: false });
  annota(stato, `${nome} si siede`);
  return nuova;
}

export function alzati(partita, id) {
  const nuova = structuredClone(partita);
  const { stato } = nuova;
  if (stato.fase !== 'attesa') no('Ci si alza solo a partita finita');
  const mio = stato.giocatori.find((g) => g.id === id);
  if (!mio) return partita;
  stato.giocatori = stato.giocatori.filter((g) => g !== mio);
  stato.mazziere = -1;
  annota(stato, `${mio.nome} si alza`);
  return nuova;
}

// --- apparecchiare -------------------------------------------------------

function distribuisci(stato, caso) {
  const scheda = GIOCHI[stato.gioco];
  const quanti = stato.giocatori.length;
  if (!scheda.giocatori.includes(quanti)) {
    no(`A ${scheda.nome} si gioca in ${elenco(scheda.giocatori)}`);
  }
  // A scopa con tre o quattro re a terra nessuno li potrebbe prendere tutti: si
  // rimescola, come al tavolo vero.
  do {
    Object.assign(stato, tavoloVuoto(numeroSquadre(stato.gioco, quanti)));
    stato.mazzo = mescola(creaMazzo(scheda.mazzo), caso);
    for (const g of stato.giocatori) {
      g.mano = ordina(stato.mazzo.splice(-scheda.mano));
      g.pozzetto = false;
    }
    stato.pozzetti = (scheda.pozzetti ?? []).map((n) => stato.mazzo.splice(-n));
    if (scheda.scopri) stato.scarti = stato.mazzo.splice(-scheda.scopri);
    if (scheda.tavolo === 'terra') {
      stato.gruppi = [{ id: 0, squadra: null, carte: stato.mazzo.splice(-scheda.aTerra) }];
    }
  } while (scheda.tavolo === 'terra'
    && stato.gruppi[0].carte.filter((c) => valore(c) === 10).length > 2);

  stato.mazziere = (stato.mazziere + 1) % quanti;
  stato.turno = (stato.mazziere + 1) % quanti;
  stato.fase = 'gioco';
  annota(stato, `${stato.giocatori[stato.mazziere].nome} dà le carte`);
}

const elenco = (numeri) =>
  `${numeri.slice(0, -1).join(', ')} o ${numeri.at(-1)}`;

// Per seme e poi per valore: le stringhe delle carte sono gia' fatte cosi'.
const ordina = (carte) => [...carte].sort();

// --- le mosse ------------------------------------------------------------

const MOSSE = {
  scegliGioco(s, io, { gioco }) {
    if (s.fase !== 'attesa') no('Prima finite la partita');
    if (!Object.hasOwn(GIOCHI, gioco)) no('Gioco sconosciuto');
    s.gioco = gioco;
  },

  cambiaPosto(s, io, { id, verso }) {
    if (s.fase !== 'attesa') no('I posti si cambiano prima di iniziare');
    const da = s.giocatori.findIndex((g) => g.id === id);
    const a = da + (verso < 0 ? -1 : 1);
    if (da < 0 || !s.giocatori[a]) no('Non c\'è posto da quella parte');
    [s.giocatori[da], s.giocatori[a]] = [s.giocatori[a], s.giocatori[da]];
  },

  inizia(s, io, _, caso) {
    if (s.fase === 'gioco') no('La mano è già in corso');
    distribuisci(s, caso);
  },

  chiudi(s, io) {
    inGioco(s);
    s.fase = 'fine';
    // A scopa cio' che resta a terra va a chi ha preso per ultimo, ma solo se
    // la mano e' finita davvero e non se la si interrompe a meta'.
    const finita = !s.mazzo.length && s.giocatori.every((g) => !g.mano.length);
    if (GIOCHI[s.gioco].prese && finita && s.ultimaPresa !== null) {
      s.prese[s.ultimaPresa].push(...s.gruppi[0].carte.splice(0));
    }
    annota(s, `${io.nome} scopre le carte`);
  },

  cambiaGioco(s) {
    s.fase = 'attesa';
    s.mazziere = -1;
    for (const g of s.giocatori) Object.assign(g, { mano: [], pozzetto: false });
    Object.assign(s, tavoloVuoto(0));
  },

  pesca(s, io) {
    inGioco(s);
    if (!s.mazzo.length) no('Il mazzo è finito');
    io.mano.push(s.mazzo.pop());
    annota(s, `${io.nome} pesca`);
    return 'pesca';
  },

  raccogli(s, io) {
    inGioco(s);
    const come = GIOCHI[s.gioco].scarti;
    if (!come || !s.scarti.length) no('Non ci sono scarti');
    const prese = come === 'tutti' ? s.scarti.splice(0) : [s.scarti.pop()];
    io.mano.push(...prese);
    annota(s, `${io.nome} raccoglie ${quali(prese)} dagli scarti`);
  },

  pozzetto(s, io) {
    inGioco(s);
    if (!s.pozzetti.length) no('Non ci sono pozzetti');
    const preso = s.pozzetti.shift();
    io.mano.push(...preso);
    io.pozzetto = true;
    annota(s, `${io.nome} prende il pozzetto`);
  },

  rimescola(s, io, _, caso) {
    inGioco(s);
    if (s.mazzo.length) no('Nel mazzo ci sono ancora carte');
    if (s.scarti.length < 2) no('Non ci sono scarti da rimescolare');
    const ultimo = s.scarti.pop();
    s.mazzo = mescola(s.scarti, caso);
    s.scarti = [ultimo];
    annota(s, `${io.nome} rimescola gli scarti`);
  },

  ridai(s, io) {
    inGioco(s);
    const quante = GIOCHI[s.gioco].ridai;
    if (!quante) no('In questo gioco si danno le carte una volta sola');
    if (s.giocatori.some((g) => g.mano.length)) no('Qualcuno ha ancora carte in mano');
    if (s.mazzo.length < quante * s.giocatori.length) no('Il mazzo è finito');
    for (const g of s.giocatori) g.mano = ordina(s.mazzo.splice(-quante));
    annota(s, `${io.nome} dà altre ${quante} carte`);
  },

  // Dalla mano o dalle combinazioni in tavola, verso: una combinazione che c'e'
  // gia', una nuova, gli scarti, la propria mano, o la terra della scopa.
  sposta(s, io, { carte, a }) {
    inGioco(s);
    const scheda = GIOCHI[s.gioco];
    const squadra = squadraDi(s, s.giocatori.indexOf(io));
    const daMano = carte.filter((c) => io.mano.includes(c));

    if (a.zona === 'scarti') {
      if (!scheda.scarti) no('In questo gioco non si scarta');
      if (carte.length !== 1 || !daMano.length) no('Si scarta una carta sola, dalla mano');
    }
    if (a.zona === 'mano' && daMano.length) no('Quella carta è già in mano');
    if (scheda.tavolo === 'terra' && a.zona !== 'terra') no('A scopa si cala a terra');
    if (scheda.tavolo === 'terra' && daMano.length !== 1) no('Si cala una carta alla volta');

    togli(s, io, carte, squadra);

    if (a.zona === 'scarti') {
      s.scarti.push(...carte);
      annota(s, `${io.nome} scarta ${quali(carte)}`);
      return 'scarto';
    }
    if (a.zona === 'mano') {
      io.mano.push(...carte);
      annota(s, `${io.nome} riprende ${quali(carte)}`);
      return null;
    }

    let gruppo;
    if (a.zona === 'terra') {
      gruppo = s.gruppi[0];
    } else if (a.zona === 'nuovo') {
      gruppo = {
        id: s.prossimoGruppo++,
        squadra: scheda.tavolo === 'squadra' ? squadra : null,
        carte: [],
      };
      s.gruppi.push(gruppo);
    } else if (a.zona === 'gruppo') {
      gruppo = s.gruppi.find((g) => g.id === a.id) ?? no('Quella combinazione non c\'è più');
      vietaAltrui(gruppo, squadra);
    } else {
      no('Non so dove metterle');
    }
    gruppo.carte.push(...carte);
    sistema(s);
    annota(s, daMano.length
      ? `${io.nome} cala ${quali(carte)}`
      : `${io.nome} sposta ${quali(carte)}`);
    return daMano.length ? 'mano' : null;
  },

  // Scopa: una carta dalla mano piu' quelle che prende da terra.
  prendi(s, io, { carte }) {
    inGioco(s);
    if (!GIOCHI[s.gioco].prese) no('In questo gioco non si fanno prese');
    const squadra = squadraDi(s, s.giocatori.indexOf(io));
    const daMano = carte.filter((c) => io.mano.includes(c));
    if (daMano.length !== 1) no('Si prende con una carta sola della mano');
    if (carte.length < 2) no('Scegli anche le carte da prendere');
    togli(s, io, carte, squadra);
    s.prese[squadra].push(...carte);
    s.ultimaPresa = squadra;
    annota(s, `${io.nome} prende ${quali(carte)}`);

    // Svuotare la terra con l'ultimissima carta della mano non vale scopa.
    const ultima = !s.mazzo.length && s.giocatori.every((g) => !g.mano.length);
    if (!s.gruppi[0].carte.length && !ultima) {
      s.scope[squadra]++;
      annota(s, `Scopa di ${io.nome}!`);
    }
    return 'mano';
  },

  passa(s, io) {
    inGioco(s);
    if (s.giocatori[s.turno] !== io) no('Non è il tuo turno');
    avanza(s);
  },

  ordinaMano(s, io, { ordine }) {
    const stesse = ordine.length === io.mano.length
      && new Set(ordine).size === ordine.length
      && ordine.every((c) => io.mano.includes(c));
    // Capita per davvero: si riordina mentre arriva la carta pescata. Non e' un
    // errore da mostrare, e' un ordine vecchio da lasciar cadere.
    if (stesse) io.mano = ordine;
  },
};

const inGioco = (s) => { if (s.fase !== 'gioco') no('La mano non è in corso'); };
const avanza = (s) => { s.turno = (s.turno + 1) % s.giocatori.length; };

const quali = (carte) =>
  (carte.length === 1 ? conArticolo(carte[0]) : `${carte.length} carte`);

function vietaAltrui(gruppo, squadra) {
  if (gruppo.squadra !== null && gruppo.squadra !== squadra) {
    no('Quella combinazione è degli avversari');
  }
}

function togli(s, io, carte, squadra) {
  if (!carte.length || new Set(carte).size !== carte.length) no('Scegli qualche carta');
  for (const c of carte) {
    const gruppo = s.gruppi.find((g) => g.carte.includes(c));
    if (io.mano.includes(c)) {
      io.mano = io.mano.filter((x) => x !== c);
    } else if (gruppo) {
      vietaAltrui(gruppo, squadra);
      gruppo.carte = gruppo.carte.filter((x) => x !== c);
    } else {
      no('Quella carta non c\'è più');
    }
  }
  sistema(s);
}

// Butta i gruppi rimasti vuoti e rimette in fila scale e tris.
function sistema(s) {
  const scheda = GIOCHI[s.gioco];
  if (scheda.tavolo === 'terra') return;
  s.gruppi = s.gruppi.filter((g) => g.carte.length);
  for (const g of s.gruppi) {
    g.carte = riconosci(g.carte, scheda.combinazioni)?.ordine ?? g.carte;
  }
}

const SENZA_STORIA = new Set(['ordinaMano', 'scegliGioco', 'cambiaPosto']);
const STORIA_DA_CAPO = new Set(['inizia', 'cambiaGioco']);

export function applica(partita, id, azione, caso = casoVero) {
  if (azione.tipo === 'annulla') return annulla(partita, id);
  if (!Object.hasOwn(MOSSE, azione.tipo)) no('Mossa sconosciuta');

  // Si lavora su una copia: una mossa che fallisce a meta' non lascia tracce.
  const stato = structuredClone(partita.stato);
  const posto = stato.giocatori.findIndex((g) => g.id === id);
  if (posto < 0) no('Non sei seduto a questo tavolo');

  const esito = MOSSE[azione.tipo](stato, stato.giocatori[posto], azione, caso);
  if (esito && stato.turno === posto && esito === GIOCHI[stato.gioco].fineTurno) {
    avanza(stato);
  }

  if (SENZA_STORIA.has(azione.tipo)) return { stato, storia: partita.storia };
  if (STORIA_DA_CAPO.has(azione.tipo)) return { stato, storia: [] };
  return {
    stato,
    storia: [...partita.storia, { autore: id, prima: partita.stato }].slice(-MOSSE_ANNULLABILI),
  };
}

// Annulla solo chi ha fatto l'ultima mossa: se no basterebbe un dito distratto
// per disfare il turno di un altro.
function annulla(partita, id) {
  const ultima = partita.storia.at(-1);
  if (!ultima) no('Non c\'è niente da annullare');
  if (ultima.autore !== id) no('Puoi annullare solo una mossa tua');
  const stato = structuredClone(ultima.prima);
  const adesso = partita.stato;

  for (const g of stato.giocatori) {
    const ora = adesso.giocatori.find((x) => x.id === g.id);
    g.nome = ora.nome;
    // Chi nel frattempo si e' riordinato la mano non deve trovarla disfatta.
    if (ora.mano.length === g.mano.length && ora.mano.every((c) => g.mano.includes(c))) {
      g.mano = ora.mano;
    }
  }
  // Il registro non torna indietro: un annullamento si deve vedere.
  stato.registro = [...adesso.registro];
  stato.riga = adesso.riga;
  annota(stato, `${stato.giocatori.find((g) => g.id === id).nome} annulla la mossa`);
  return { stato, storia: partita.storia.slice(0, -1) };
}
