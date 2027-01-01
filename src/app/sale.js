// Le schermate prima del gioco: l'ingresso, il posto da riprendere, la sala.

import qrcode from 'qrcode-generator';
import { h } from './dom.js';
import { GIOCHI, numeroSquadre } from '../tavolo/giochi.js';
import { carta } from './carta.js';

export function schermataIngresso({ invito, ultimo, crea, entra, avviso }) {
  const nome = h('input', {
    id: 'nome', maxlength: 14, autocomplete: 'given-name', enterkeyhint: 'done',
    value: localStorage.getItem('nome') ?? '',
  });
  const codice = h('input.codice', {
    id: 'codice', maxlength: 4, autocomplete: 'off', autocapitalize: 'characters',
    autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', value: invito ?? '',
  });
  const conNome = (fai) => () => {
    const n = nome.value.trim();
    if (!n) { nome.focus(); avviso('Scrivi il tuo nome, così gli altri sanno chi sei'); return; }
    localStorage.setItem('nome', n);
    fai();
  };
  const vai = conNome(() => {
    const c = codice.value.trim().toUpperCase();
    if (/^[A-Z]{4}$/.test(c)) entra(c);
    else { codice.focus(); avviso('Il codice del tavolo è di quattro lettere'); }
  });
  const pulsanteEntra = h('button', { type: 'submit', classe: invito ? 'pieno' : '' }, 'Entra');

  return h('main.ingresso', null,
    h('.ventaglio', { 'aria-hidden': 'true' },
      ['D07a', 'C01a', 'P12a', 'J00a'].map((c) => carta(c))),
    h('h1', null, 'Carte tra amici'),
    h('label', { for: 'nome' }, 'Il tuo nome'),
    nome,
    !invito && h('button.pieno', { onclick: conNome(crea) }, 'Apri un tavolo'),
    !invito && ultimo && h('button', { onclick: conNome(() => entra(ultimo)) }, `Torna al tavolo ${ultimo}`),
    h('form.entra', { onsubmit: (e) => { e.preventDefault(); vai(); } },
      h('label', { for: 'codice' }, invito ? 'Ti hanno invitato al tavolo' : 'Oppure entra col codice'),
      h('.riga', null, codice, pulsanteEntra)));
}

export function schermataPosti({ posti, prendi, riprova, esci }) {
  return h('main.ingresso', null,
    h('h1', null, 'Partita in corso'),
    posti.length
      ? h('p', null, 'Se giocavi già a questo tavolo, riprendi il tuo posto.')
      : h('p', null, 'Tutti i posti sono occupati. Se giocavi già, chiudi la pagina sull\'altro telefono e riprova fra un minuto.'),
    posti.map((p) => h('button.pieno', { onclick: () => prendi(p.id) }, `Sono ${p.nome}`)),
    h('button', { onclick: riprova }, 'Riprova'),
    h('button', { onclick: esci }, 'Torna all\'inizio'));
}

export function invitoQr(codice) {
  const indirizzo = `${location.origin}/?tavolo=${codice}`;
  const qr = qrcode(0, 'M');
  qr.addData(indirizzo);
  qr.make();
  const img = h('img.qr', { src: qr.createDataURL(6, 12), alt: `Codice QR per entrare al tavolo ${codice}` });
  return h('.invito', null, img,
    h('div', null, h('span', null, 'Tavolo'), h('strong', null, codice),
      navigator.share && h('button', {
        onclick: () => navigator.share({ title: 'Carte tra amici', url: indirizzo }).catch(() => {}),
      }, 'Manda il link')));
}

const quanti = (numeri) => (numeri.length > 2 && numeri.at(-1) - numeri[0] === numeri.length - 1
  ? `da ${numeri[0]} a ${numeri.at(-1)}`
  : `in ${numeri.slice(0, -1).join(', ')} o ${numeri.at(-1)}`);

export function schermataSala({ v, codice, gioca, manda }) {
  const n = v.giocatori.length;
  const squadre = numeroSquadre(v.gioco, n);
  const aSquadre = squadre < n;
  const scheda = GIOCHI[v.gioco];
  const siPuo = scheda.giocatori.includes(n);

  return h('main.sala', null,
    invitoQr(codice),
    h('h2', null, aSquadre ? 'Al tavolo, a squadre' : 'Al tavolo'),
    h('ol.posti', null, v.giocatori.map((g, i) => h('li', {
      classe: `${g.presente ? '' : 'assente'} ${aSquadre ? `squadra-${g.squadra}` : ''}`,
    },
    h('span.nome', null, g.nome, g.id === v.io && h('small', null, 'tu'), !g.presente && h('small', null, 'scollegato')),
    !g.presente && h('button.piccolo', { onclick: () => manda({ t: 'alzati', id: g.id }) }, 'Togli'),
    i > 0 && h('button.piccolo', {
      'aria-label': `Sposta ${g.nome} un posto prima`,
      onclick: () => gioca({ tipo: 'cambiaPosto', id: g.id, verso: -1 }),
    }, 'Su')))),
    h('h2', null, 'A cosa si gioca'),
    h('.giochi', null, Object.entries(GIOCHI).map(([id, g]) => h('button.gioco', {
      'data-gioco': id,
      'aria-pressed': String(id === v.gioco),
      onclick: () => gioca({ tipo: 'scegliGioco', gioco: id }),
    }, h('b', null, g.nome), h('span', null, quanti(g.giocatori))))),
    h('.fondo', null,
      h('button', { onclick: () => manda({ t: 'alzati' }) }, 'Esci'),
      h('button.pieno', { disabled: !siPuo, onclick: () => gioca({ tipo: 'inizia' }) },
        siPuo ? 'Dai le carte' : n < 2 ? 'Aspetta gli altri' : `Si gioca ${quanti(scheda.giocatori)}`)));
}
