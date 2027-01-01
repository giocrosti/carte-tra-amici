// Cio' che UN giocatore puo' vedere del tavolo. E' l'unica porta da cui lo
// stato esce dal server: le carte coperte diventano numeri qui, quindi non
// arrivano proprio al telefono degli altri.

import { GIOCHI } from './giochi.js';
import { riconosci } from './combinazioni.js';
import { squadraDi } from './partita.js';

export function vista(partita, id, presenti = new Set()) {
  const { stato: s, storia } = partita;
  const scheda = GIOCHI[s.gioco];
  const scoperte = s.fase === 'fine';
  const io = s.giocatori.find((g) => g.id === id);

  return {
    fase: s.fase,
    gioco: s.gioco,
    io: id,
    turno: s.fase === 'gioco' ? s.giocatori[s.turno].id : null,
    mazziere: s.giocatori[s.mazziere]?.id ?? null,
    giocatori: s.giocatori.map((g, posto) => ({
      id: g.id,
      nome: g.nome,
      squadra: squadraDi(s, posto),
      presente: presenti.has(g.id),
      pozzetto: g.pozzetto,
      carte: g.mano.length,
      ...(scoperte && { mano: g.mano }),
    })),
    mano: io?.mano ?? [],
    mazzo: s.mazzo.length,
    scarti: {
      quanti: s.scarti.length,
      carte: scheda.scarti === 'tutti' ? s.scarti : s.scarti.slice(-1),
    },
    gruppi: s.gruppi.map((g) => {
      const esito = riconosci(g.carte, scheda.combinazioni);
      return { ...g, tipo: esito?.tipo ?? null, matte: esito?.matte ?? 0 };
    }),
    pozzetti: s.pozzetti.map((p) => p.length),
    prese: s.prese.map((p, i) => ({
      quante: p.length,
      scope: s.scope[i],
      ...(scoperte && { carte: [...p].sort() }),
    })),
    registro: s.registro,
    annullabile: storia.at(-1)?.autore === id,
  };
}
