// Il tavolo di gioco. Disegna la vista che arriva dal server e traduce i tocchi
// in mosse; che una mossa si possa fare o no lo decide il server.
//
// Due modi di muovere le carte, che fanno le stesse mosse: sceglierle toccandole
// e poi toccare la destinazione, oppure trascinarle dalla mano.

import { h } from './dom.js';
import { carta, dorso } from './carta.js';
import { invitoQr } from './sale.js';
import { GIOCHI } from '../tavolo/giochi.js';
import { seme, valore, eJolly } from '../tavolo/carte.js';

// Quattordici: la mano di scala 40 appena si e' pescato sta su una fila sola.
const PER_FILA = 14; // oltre, le fette di carta diventano piu' strette del dito

export function creaTavolo({ codice, gioca, avviso }) {
  let v = null;
  let scheda = null;
  let scelte = new Set();
  let nuove = new Set();
  let ordinePerSeme = true;
  let trascino = false;
  let conferma = null;

  const avversari = h('header.avversari');
  const centro = h('section.centro', { 'aria-label': 'Carte in tavola' });
  const banco = h('section.banco', { 'aria-label': 'Mazzo e scarti' });
  const barra = h('.barra');
  const mano = h('section.mano', { 'aria-label': 'Le tue carte', 'data-zona': 'mano' });
  const nodo = h('main.tavolo', null, avversari, centro, banco, barra, mano);
  const finestra = document.querySelector('#finestra');

  // --- mosse ---------------------------------------------------------------

  const inMano = (c) => v.mano.includes(c);
  const inOrdine = () => [...v.mano, ...v.gruppi.flatMap((g) => g.carte)].filter((c) => scelte.has(c));
  const mioTurno = () => v.turno === v.io;

  function manda(azione) {
    scelte.clear();
    nuove.clear();
    gioca(azione);
    disegna();
  }

  // Fuori turno non si vieta, si chiede: il secondo tocco entro tre secondi vale.
  function alTurno(chiave, fai) {
    if (mioTurno() || (conferma?.chiave === chiave && Date.now() - conferma.quando < 3000)) {
      conferma = null;
      fai();
      return;
    }
    conferma = { chiave, quando: Date.now() };
    const chi = v.giocatori.find((g) => g.id === v.turno)?.nome;
    avviso(`Tocca a ${chi}. Ripeti se vuoi farlo lo stesso.`);
  }

  function metti(carte, a) {
    if (!carte.length) return;
    const prese = carte.filter((c) => !inMano(c));
    if (scheda.tavolo === 'terra' && a.zona === 'terra') {
      const dallaMano = carte.length - prese.length;
      if (!dallaMano) { avviso('Scegli anche la carta con cui prendi'); return; }
      alTurno('cala', () => manda(prese.length
        ? { tipo: 'prendi', carte }
        : { tipo: 'sposta', carte, a }));
    } else if (a.zona === 'scarti') {
      if (carte.length !== 1 || prese.length) { avviso('Si scarta una carta sola, dalla mano'); return; }
      alTurno('scarta', () => manda({ tipo: 'sposta', carte, a }));
    } else {
      manda({ tipo: 'sposta', carte, a });
    }
  }

  function scegli(c) {
    if (v.fase !== 'gioco') return;
    if (scelte.has(c)) scelte.delete(c);
    else {
      // A scopa dalla mano se ne gioca una: toccarne un'altra cambia idea.
      if (scheda.tavolo === 'terra' && inMano(c)) v.mano.forEach((x) => scelte.delete(x));
      scelte.add(c);
    }
    disegna();
  }

  function riordina() {
    const chiave = ordinePerSeme
      ? (c) => [eJolly(c) ? 'Z' : seme(c), valore(c)]
      : (c) => [eJolly(c) ? 99 : valore(c), seme(c)];
    const ordine = [...v.mano].sort((a, b) => {
      const [a1, a2] = chiave(a);
      const [b1, b2] = chiave(b);
      return a1 < b1 ? -1 : a1 > b1 ? 1 : a2 < b2 ? -1 : a2 > b2 ? 1 : 0;
    });
    ordinePerSeme = !ordinePerSeme;
    nuove.clear();
    gioca({ tipo: 'ordinaMano', ordine });
  }

  // --- disegno -------------------------------------------------------------

  function aggiorna(vista) {
    const avevo = new Set(v?.mano ?? vista.mano);
    const stessaMano = v && v.fase === 'gioco';
    const arrivate = stessaMano ? vista.mano.filter((c) => !avevo.has(c)) : [];
    // Dopo una distribuzione sono nuove tutte: segnarle non direbbe niente.
    if (arrivate.length && arrivate.length < vista.mano.length) nuove = new Set(arrivate);
    v = vista;
    scheda = GIOCHI[v.gioco];
    const visibili = new Set([...v.mano, ...v.gruppi.flatMap((g) => g.carte)]);
    scelte = new Set([...scelte].filter((c) => visibili.has(c)));
    if (!trascino) disegna();
  }

  function disegna() {
    const prima = posizioni();
    avversari.replaceChildren(...altri().map(giocatore), h('button.piccolo.menu', { onclick: apriMenu }, 'Menu'));
    centro.replaceChildren(...(v.fase === 'fine' ? contenutoFine() : contenutoCentro()));
    centro.dataset.tavolo = scheda.tavolo;
    if (v.fase === 'gioco') centro.dataset.zona = scheda.tavolo === 'terra' ? 'terra' : 'nuovo';
    else delete centro.dataset.zona;
    banco.replaceChildren(...contenutoBanco());
    banco.hidden = v.fase === 'fine';
    barra.replaceChildren(...contenutoBarra());
    disegnaMano();
    anima(prima);
  }

  const mioPosto = () => v.giocatori.findIndex((g) => g.id === v.io);
  // In giro dal giocatore dopo di me, cosi' il turno scorre da sinistra a destra.
  const altri = () => {
    const i = mioPosto();
    return [...v.giocatori.slice(i + 1), ...v.giocatori.slice(0, i)];
  };
  const aSquadre = () => v.prese.length < v.giocatori.length;
  const miaSquadra = () => v.giocatori[mioPosto()].squadra;

  function nomeSquadra(s) {
    if (aSquadre()) return s === miaSquadra() ? 'Noi' : 'Loro';
    const g = v.giocatori.find((x) => x.squadra === s);
    return g.id === v.io ? 'Tu' : g.nome;
  }

  const giocatore = (g) => h('.giocatore', {
    classe: `${g.id === v.turno ? 'turno' : ''} ${g.presente ? '' : 'assente'} ${aSquadre() && g.squadra === miaSquadra() ? 'compagno' : ''}`,
  },
  h('b', null, g.nome),
  h('span', { 'aria-label': `${g.carte} carte in mano` }, h('i.cartina'), ` ${g.carte}`, !g.presente && ' assente'),
  g.pozzetto && h('span', null, 'pozzetto'));

  function gruppo(g) {
    const n = g.carte.length;
    const mio = g.squadra === null || g.squadra === miaSquadra();
    const libere = scelte.size > 0 && mio && ![...scelte].every((c) => g.carte.includes(c));
    const burraco = scheda.combinazioni.pinelle && g.tipo && n >= 7;
    const nota = burraco ? (g.matte ? 'Burraco sporco' : 'Burraco pulito') : !g.tipo ? 'Da sistemare' : null;
    return h('.gruppo', {
      'data-zona': mio ? 'gruppo' : null, 'data-id': g.id,
      classe: `${burraco ? 'burraco' : ''} ${g.tipo ? '' : 'incerto'}`,
    },
    h('.fila', null, g.carte.map((c) => carta(c, {
      scelta: scelte.has(c), onclick: mio && v.fase === 'gioco' ? () => scegli(c) : null,
    })),
    libere && h('button.qui', {
      'aria-label': 'Aggiungi qui le carte scelte',
      onclick: () => metti(inOrdine(), { zona: 'gruppo', id: g.id }),
    }, 'Qui')),
    nota && h('small', null, nota));
  }

  function contenutoCentro() {
    if (scheda.tavolo === 'terra') {
      const { carte } = v.gruppi[0];
      return [h('.terra', null, carte.length
        ? carte.map((c) => carta(c, { scelta: scelte.has(c), onclick: () => scegli(c) }))
        : h('p.vuoto', null, 'Niente a terra'))];
    }
    const nuovo = scelte.size > 0 && h('button.qui.nuovo', {
      onclick: () => metti(inOrdine(), { zona: 'nuovo' }),
    }, 'Nuova combinazione');
    if (scheda.tavolo === 'comune') {
      return [h('.gruppi', null, v.gruppi.map(gruppo), nuovo),
        !v.gruppi.length && !nuovo && h('p.vuoto', null, 'Scegli le carte da calare, o trascinale qui')].filter(Boolean);
    }
    // Le mie combinazioni in fondo, vicino alla mano: sono quelle che si toccano.
    const squadre = v.prese.map((_, i) => i).sort((a, b) => (a === miaSquadra()) - (b === miaSquadra()));
    return squadre.map((s) => h('.campo', { classe: s === miaSquadra() ? 'mio' : '' },
      h('h3', null, nomeSquadra(s)),
      h('.gruppi', null, v.gruppi.filter((g) => g.squadra === s).map(gruppo), s === miaSquadra() && nuovo)));
  }

  function contenutoBanco() {
    const pezzi = [h('button.pila', {
      'data-posto': 'mazzo',
      disabled: !v.mazzo && !(v.scarti.quanti > 1),
      onclick: () => {
        if (!v.mazzo) gioca({ tipo: 'rimescola' });
        else if (scheda.ridai) avviso('A scopa le carte si danno quando tutti le hanno finite');
        else alTurno('pesca', () => manda({ tipo: 'pesca' }));
      },
    }, v.mazzo ? dorso() : h('span.carta.posto'),
    h('small', null, v.mazzo ? `Mazzo ${v.mazzo}` : v.scarti.quanti > 1 ? 'Rimescola' : 'Mazzo finito'))];

    if (scheda.scarti) {
      const mostrate = v.scarti.carte.slice(-7);
      pezzi.push(h('button.pila.scarti', { 'data-zona': 'scarti', 'data-posto': 'scarti', onclick: toccaScarti },
        h('.fila', null, mostrate.length ? mostrate.map(finta) : h('span.carta.posto')),
        h('small', null, `Scarti ${v.scarti.quanti || ''}`)));
    }
    if (v.pozzetti.length) {
      pezzi.push(h('.pila', { 'data-posto': 'pozzetto' },
        h('.mazzetti', null, v.pozzetti.map(() => dorso())),
        h('small', null, v.pozzetti.length === 1 ? 'Un pozzetto' : `${v.pozzetti.length} pozzetti`)));
    }
    if (scheda.prese) {
      v.prese.forEach((p, s) => pezzi.push(h('.pila', { 'data-posto': `prese-${s}` },
        p.quante ? dorso() : h('span.carta.posto'),
        h('small', null, `${nomeSquadra(s)} ${p.quante}`),
        p.scope > 0 && h('em', null, p.scope === 1 ? '1 scopa' : `${p.scope} scope`))));
    }
    return pezzi;
  }

  // Una carta da guardare e basta. Dentro un pulsante non ce ne puo' stare un altro.
  function finta(c) {
    const vera = carta(c);
    const span = h('span', { classe: vera.className, 'data-carta': c });
    span.append(...vera.childNodes);
    return span;
  }

  function toccaScarti() {
    const daMano = inOrdine();
    if (daMano.length) { metti(daMano, { zona: 'scarti' }); return; }
    if (!v.scarti.quanti) { avviso('Non ci sono scarti'); return; }
    const raccogli = () => alTurno('raccogli', () => { finestra.close(); manda({ tipo: 'raccogli' }); });
    if (scheda.scarti === 'cima') { raccogli(); return; }
    apri('Scarti', [
      h('.stesa', null, v.scarti.carte.map(finta)),
      h('button.pieno', { onclick: raccogli },
        v.scarti.quanti === 1 ? 'Raccogli la carta' : `Raccogli ${v.scarti.quanti} carte`),
    ]);
  }

  // Quando si puo' ragionevolmente chiudere: qualcuno e' rimasto senza carte e
  // non ne puo' piu' ricevere.
  function finita() {
    const senza = v.giocatori.filter((g) => !g.carte);
    if (scheda.ridai) return senza.length === v.giocatori.length && !v.mazzo;
    return senza.some((g) => !scheda.pozzetti || prendeva(g));
  }
  // Il pozzetto e' uno per squadra: se l'ha preso il compagno, e' gia' andato.
  const prendeva = (g) => v.giocatori.some((x) => x.squadra === g.squadra && x.pozzetto);

  function contenutoBarra() {
    const io = v.giocatori[mioPosto()];
    if (v.fase === 'fine') {
      return [h('p', null, 'Mano finita'),
        v.annullabile && h('button', { onclick: () => manda({ tipo: 'annulla' }) }, 'Annulla'),
        h('button.pieno', { onclick: () => manda({ tipo: 'inizia' }) }, 'Nuova mano')].filter(Boolean);
    }
    if (scelte.size) {
      const tutte = inOrdine();
      const daMano = tutte.filter(inMano);
      const terra = scheda.tavolo === 'terra';
      return [
        h('p', null, tutte.length === 1 ? '1 scelta' : `${tutte.length} scelte`),
        h('button', { onclick: () => { scelte.clear(); disegna(); } }, 'Lascia'),
        !terra && !daMano.length && h('button', { onclick: () => metti(tutte, { zona: 'mano' }) }, 'Riprendi'),
        scheda.scarti && tutte.length === 1 && daMano.length === 1
          && h('button', { onclick: () => metti(tutte, { zona: 'scarti' }) }, 'Scarta'),
        !terra && h('button.pieno', { onclick: () => metti(tutte, { zona: 'nuovo' }) }, daMano.length ? 'Cala' : 'Separa'),
        terra && daMano.length > 0 && h('button.pieno', { onclick: () => metti(tutte, { zona: 'terra' }) },
          tutte.length > 1 ? 'Prendi' : 'Cala'),
      ].filter(Boolean);
    }
    const chi = v.giocatori.find((g) => g.id === v.turno);
    const pozzetto = !io.carte && v.pozzetti.length > 0 && !prendeva(io);
    const ridai = scheda.ridai && v.mazzo > 0 && v.giocatori.every((g) => !g.carte);
    return [
      h('p', { classe: mioTurno() ? 'tocca' : '' }, mioTurno() ? 'Tocca a te' : `Tocca a ${chi.nome}`),
      v.annullabile && h('button', { onclick: () => manda({ tipo: 'annulla' }) }, 'Annulla'),
      v.mano.length > 3 && h('button', { onclick: riordina }, ordinePerSeme ? 'Per seme' : 'Per valore'),
      pozzetto && h('button.pieno', { onclick: () => manda({ tipo: 'pozzetto' }) }, 'Prendi il pozzetto'),
      ridai && h('button.pieno', { onclick: () => manda({ tipo: 'ridai' }) }, `Dai altre ${scheda.ridai}`),
      finita() && h('button.pieno', { onclick: () => manda({ tipo: 'chiudi' }) }, 'Scopri le carte'),
      mioTurno() && !pozzetto && !ridai && !finita()
        && h('button', { onclick: () => manda({ tipo: 'passa' }) }, 'Passa'),
    ].filter(Boolean);
  }

  function disegnaMano() {
    const n = v.mano.length;
    const file = Math.max(1, Math.ceil(n / PER_FILA));
    const perFila = Math.ceil(n / file);
    mano.style.setProperty('--file', file);
    mano.hidden = v.fase === 'fine';
    const larghezza = mano.clientWidth - 24;
    const larga = parseFloat(getComputedStyle(mano).getPropertyValue('--larga'));
    mano.replaceChildren(...v.mano.map((c, i) => {
      const fila = Math.floor(i / perFila);
      const inFila = Math.min(perFila, n - fila * perFila);
      const passo = Math.min(larga + 6, (larghezza - larga) / Math.max(1, perFila - 1));
      const inizio = (larghezza - (passo * (inFila - 1) + larga)) / 2;
      const k = carta(c, { scelta: scelte.has(c), nuova: nuove.has(c), onclick: () => scegli(c) });
      k.style.left = `${12 + inizio + passo * (i - fila * perFila)}px`;
      k.style.setProperty('--fila', fila);
      return k;
    }));
  }

  function contenutoFine() {
    const pezzi = [];
    if (scheda.prese) {
      v.prese.forEach((p, s) => pezzi.push(h('.campo', null,
        h('h3', null, `${nomeSquadra(s)}: ${p.quante} carte${p.scope ? `, ${p.scope} ${p.scope === 1 ? 'scopa' : 'scope'}` : ''}`),
        h('.stesa', null, p.carte.map(finta)))));
      return pezzi;
    }
    for (const g of v.giocatori) {
      pezzi.push(h('.campo', null,
        h('h3', null, g.carte ? `In mano a ${g.nome}` : `${g.nome} ha chiuso`),
        h('.stesa', null, g.mano.map(finta))));
    }
    pezzi.push(...contenutoCentro());
    return pezzi;
  }

  // --- finestre ------------------------------------------------------------

  function apri(titolo, contenuto) {
    finestra.replaceChildren(
      h('.testa', null, h('h2', null, titolo), h('button.piccolo', { onclick: () => finestra.close() }, 'Chiudi')),
      ...contenuto,
    );
    finestra.onclick = (e) => { if (e.target === finestra) finestra.close(); };
    if (!finestra.open) finestra.showModal();
  }

  function apriMenu() {
    const fai = (azione) => () => { finestra.close(); manda(azione); };
    const cambia = h('button', {
      onclick: () => {
        if (cambia.dataset.sicuro || v.fase === 'fine') { fai({ tipo: 'cambiaGioco' })(); return; }
        cambia.dataset.sicuro = 'si';
        cambia.textContent = 'La mano va persa: tocca ancora';
      },
    }, 'Cambia gioco');
    apri(scheda.nome, [
      invitoQr(codice),
      h('.azioni', null,
        v.fase === 'gioco' && h('button', { onclick: fai({ tipo: 'chiudi' }) }, 'Scopri le carte'),
        cambia),
      h('h3', null, 'Ultime mosse'),
      h('ol.registro', null, [...v.registro].reverse().map((r) => h('li', null, r.testo))),
    ]);
  }

  // --- animazioni ----------------------------------------------------------

  function posizioni() {
    const dove = new Map();
    for (const k of nodo.querySelectorAll('[data-carta]')) dove.set(k.dataset.carta, k.getBoundingClientRect());
    for (const k of nodo.querySelectorAll('[data-posto]')) {
      dove.set(k.dataset.posto, k.firstElementChild.getBoundingClientRect());
    }
    return dove;
  }

  // Ogni carta parte da dov'era un attimo fa; quelle appena pescate, dal mazzo.
  function anima(prima) {
    if (!prima.size || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const k of nodo.querySelectorAll('[data-carta]')) {
      const da = prima.get(k.dataset.carta) ?? (k.parentNode === mano ? prima.get('mazzo') : null);
      if (!da) {
        k.animate([{ opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1 }], { duration: 220, easing: 'ease-out' });
        continue;
      }
      const a = k.getBoundingClientRect();
      const dx = da.left - a.left;
      const dy = da.top - a.top;
      if (!a.width || Math.abs(dx) + Math.abs(dy) < 1) continue;
      k.animate(
        [{ translate: `${dx}px ${dy}px`, scale: da.width / a.width, transformOrigin: '0 0' },
          { translate: '0 0', scale: 1, transformOrigin: '0 0' }],
        { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' },
      );
    }
  }

  // --- trascinare dalla mano -----------------------------------------------

  mano.addEventListener('pointerdown', (e) => {
    const presa = e.target.closest('[data-carta]')?.dataset.carta;
    if (!presa || v.fase !== 'gioco' || trascino) return;
    const { clientX: x0, clientY: y0, pointerId } = e;
    let ombra = null;
    let carte = null;
    let sopra = null;

    const bersaglio = (ev) => {
      const sotto = document.elementFromPoint(ev.clientX, ev.clientY);
      return sotto?.closest('[data-zona]') ?? null;
    };

    const muovi = (ev) => {
      if (ev.pointerId !== pointerId) return;
      if (!ombra) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
        trascino = true;
        // Trascinare una carta scelta porta con se' le altre scelte in mano.
        carte = scelte.has(presa) ? v.mano.filter((c) => scelte.has(c)) : [presa];
        ombra = h('.ombra', null, carte.map(finta));
        document.body.append(ombra);
        for (const k of mano.children) if (carte.includes(k.dataset.carta)) k.classList.add('via');
      }
      ombra.style.translate = `${ev.clientX}px ${ev.clientY}px`;
      const ora = bersaglio(ev);
      if (ora !== sopra) {
        sopra?.classList.remove('sopra');
        ora?.classList.add('sopra');
        sopra = ora;
      }
    };

    const fine = (ev) => {
      if (ev.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', muovi);
      window.removeEventListener('pointerup', fine);
      window.removeEventListener('pointercancel', fine);
      if (!ombra) return;
      // Il click che segue il rilascio non deve anche scegliere la carta.
      window.addEventListener('click', ferma, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', ferma, { capture: true }), 50);
      ombra.remove();
      sopra?.classList.remove('sopra');
      trascino = false;
      // Nel frattempo puo' essere arrivata una mossa che ha cambiato la mano.
      carte = carte.filter(inMano);
      if (ev.type === 'pointerup' && sopra && carte.length) posa(carte, sopra, ev);
      else disegna();
    };
    window.addEventListener('pointermove', muovi);
    window.addEventListener('pointerup', fine);
    window.addEventListener('pointercancel', fine);
  });

  const ferma = (e) => { e.stopPropagation(); e.preventDefault(); };

  function posa(carte, sopra, ev) {
    const { zona, id } = sopra.dataset;
    if (zona === 'mano') {
      const resto = v.mano.filter((c) => !carte.includes(c));
      const prima = postoInMano(ev, resto);
      const ordine = [...resto.slice(0, prima), ...carte, ...resto.slice(prima)];
      v = { ...v, mano: ordine }; // subito, senza aspettare il server
      disegna();
      gioca({ tipo: 'ordinaMano', ordine });
      return;
    }
    // A scopa si possono scegliere le carte da terra e trascinarci sopra la propria.
    const daTerra = zona === 'terra' ? inOrdine().filter((c) => !inMano(c)) : [];
    metti([...carte, ...daTerra], zona === 'gruppo' ? { zona, id: Number(id) } : { zona });
    disegna();
  }

  // Quante delle carte rimaste stanno prima del dito, fila per fila.
  function postoInMano(ev, resto) {
    const nodi = resto.map((c) => mano.querySelector(`[data-carta="${c}"]`).getBoundingClientRect());
    const alte = [...new Set(nodi.map((r) => Math.round(r.top)))].sort((a, b) => a - b);
    const fila = alte.filter((t) => t <= ev.clientY).at(-1) ?? alte[0];
    const i = nodi.findIndex((r) => Math.round(r.top) > fila
      || (Math.round(r.top) === fila && r.left + 14 > ev.clientX));
    return i < 0 ? resto.length : i;
  }

  new ResizeObserver(() => { if (v && !trascino) disegnaMano(); }).observe(nodo);

  return { nodo, aggiorna };
}
