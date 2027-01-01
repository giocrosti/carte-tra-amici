// Il collante: quale schermata, il collegamento, gli avvisi.

import { h } from './dom.js';
import { collega, gettone } from './rete.js';
import { schermataIngresso, schermataPosti, schermataSala } from './sale.js';
import { creaTavolo } from './tavolo.js';

const app = document.querySelector('#app');
const avvisoNodo = document.querySelector('#avviso');
// Senza vocali non escono parole, e mancano le lettere che a voce si confondono.
const LETTERE = 'BCDFGLMNPRSTVZ';

let filo = null;
let codice = null;
let creando = false;
let ultimaVista = null;
let tavolo = null;

// --- avvisi ---
let spegni;
export function avviso(testo) {
  avvisoNodo.textContent = testo;
  // Come popover sta sopra anche alle finestre aperte; riaprirlo lo rimette in
  // cima. Appena sopra il mazzo, dove non copre le carte in tavola.
  avvisoNodo.hidePopover?.();
  avvisoNodo.showPopover?.();
  const banco = document.querySelector('.banco:not([hidden])')?.getBoundingClientRect().top;
  avvisoNodo.style.bottom = `${banco ? innerHeight - banco + 10 : 90}px`;
  avvisoNodo.classList.add('acceso');
  clearTimeout(spegni);
  spegni = setTimeout(() => avvisoNodo.classList.remove('acceso'), 2600);
}

// --- entrare e uscire ---
const codiceNuovo = () => [...crypto.getRandomValues(new Uint8Array(4))]
  .map((b) => LETTERE[b % LETTERE.length]).join('');

function entra(quale, crea = false) {
  filo?.chiudi();
  codice = quale;
  creando = crea;
  mostra(h('main.ingresso', null, h('p.attesa', null, `Mi siedo al tavolo ${codice}...`)));
  filo = collega({
    codice,
    saluto: () => ({ nome: localStorage.getItem('nome'), crea: creando }),
    suMessaggio,
    suFilo: (c) => document.body.classList.toggle('scollegato', !c),
  });
}

function esci(testo) {
  filo?.chiudi();
  filo = codice = ultimaVista = tavolo = null;
  document.body.classList.remove('scollegato');
  localStorage.removeItem('tavolo');
  history.replaceState(null, '', '/');
  ingresso();
  if (testo) avviso(testo);
}

function suMessaggio(m) {
  if (m.t === 'stato') {
    if (!ultimaVista) {
      creando = false;
      localStorage.setItem('tavolo', codice);
      history.replaceState(null, '', `/?tavolo=${codice}`);
      tieniAcceso();
    }
    const prima = ultimaVista;
    ultimaVista = m.vista;
    disegna(prima);
  } else if (m.t === 'errore') {
    avviso(m.testo);
    if (!ultimaVista) esci(m.testo);
  } else if (m.t === 'occupato') {
    entra(codiceNuovo(), true);
  } else if (m.t === 'inesistente') {
    esci(`Il tavolo ${codice} non c'è. Controlla il codice.`);
  } else if (m.t === 'posti') {
    mostra(schermataPosti({
      posti: m.posti,
      prendi: (id) => filo.manda({ t: 'prendiPosto', gettone: gettone(), id }),
      riprova: () => entra(codice),
      esci: () => esci(),
    }));
  } else if (m.t === 'alzato') {
    esci();
  }
}

const mandaMessaggio = (m) => filo.manda(m) || avviso('Sto ricollegando il telefono, un attimo');
const gioca = (azione) => mandaMessaggio({ t: 'azione', azione });

// --- schermate ---
const mostra = (nodo) => app.replaceChildren(nodo);

function ingresso() {
  document.body.dataset.gioco = '';
  const invito = new URLSearchParams(location.search).get('tavolo');
  mostra(schermataIngresso({
    invito,
    ultimo: localStorage.getItem('tavolo'),
    crea: () => entra(codiceNuovo(), true),
    entra,
    avviso,
  }));
}

function disegna(prima) {
  const v = ultimaVista;
  document.body.dataset.gioco = v.gioco;
  if (v.fase === 'attesa') {
    tavolo = null;
    mostra(schermataSala({ v, codice, gioca, manda: mandaMessaggio }));
    return;
  }
  if (!tavolo) {
    tavolo = creaTavolo({ codice, gioca, avviso });
    mostra(tavolo.nodo);
  }
  tavolo.aggiorna(v);
  // Le mosse degli altri si dicono a parole: su uno schermo piccolo una carta
  // che si sposta in un angolo sfugge.
  const nuove = prima && v.registro.filter((r) => r.n > prima.registro.at(-1)?.n);
  const mioNome = v.giocatori.find((g) => g.id === v.io).nome;
  const ultima = nuove?.at(-1)?.testo;
  if (ultima && !ultima.startsWith(`${mioNome} `)) avviso(ultima);
}

// Lo schermo che si spegne mentre tocca agli altri fa cadere il collegamento.
async function tieniAcceso() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* batteria scarica: pazienza */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ultimaVista) tieniAcceso();
});

const invito = new URLSearchParams(location.search).get('tavolo');
if (invito && invito === localStorage.getItem('tavolo') && localStorage.getItem('nome')) entra(invito);
else ingresso();
