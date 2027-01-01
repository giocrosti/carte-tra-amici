import { h, semino } from './dom.js';
import { seme, valore, sigla, nomeCarta, eJolly, eItaliana } from '../tavolo/carte.js';

const FIGURE_ITALIANE = { 8: 'Fante', 9: 'Cavallo', 10: 'Re' };

// Nell'angolo ci sono sempre numero e seme: in un ventaglio si vede solo quello.
export function carta(c, { scelta, nuova, onclick, classe = '' } = {}) {
  const s = seme(c);
  const figura = eItaliana(c) ? FIGURE_ITALIANE[valore(c)] : valore(c) > 10 && sigla(c);
  return h('button.carta', {
    type: 'button',
    classe: `seme-${s} ${scelta ? 'scelta' : ''} ${nuova ? 'nuova' : ''} ${classe}`,
    'data-carta': c,
    'aria-label': nomeCarta(c),
    'aria-pressed': onclick ? String(!!scelta) : null,
    onclick,
  },
  h('span.angolo', null, eJolly(c) ? null : h('b', null, sigla(c)), semino(s, 'semino')),
  figura
    ? h('span.figura', null, h('i', { classe: figura.length > 2 ? 'lunga' : '' }, figura), semino(s, 'semone'))
    : semino(s, 'semone solo'));
}

export const dorso = (classe = '') => h('span.carta.dorso', { classe });
