// Una stanza = un tavolo = un Durable Object. Tiene lo stato vero e manda a
// ciascuno la SUA vista. Di regole non sa niente: le chiede a src/tavolo/.
//
// Cloudflare puo' addormentare l'oggetto fra una mossa e l'altra tenendo aperti
// i collegamenti: percio' tutto cio' che conta sta in storage, e chi c'e'
// dall'altra parte di un socket sta scritto nel socket stesso.

import { DurableObject } from 'cloudflare:workers';
import { creaPartita, siedi, alzati, applica, MossaNonValida } from '../tavolo/partita.js';
import { vista } from '../tavolo/vista.js';

const GIORNI_DI_VITA = 7;
// Il telefono manda un ping ogni 15 secondi. Un iPhone bloccato non chiude il
// collegamento, smette e basta: dopo tre ping mancati lo si da' per assente.
const SILENZIO_MASSIMO = 45_000;
const MESSAGGIO_MASSIMO = 8_000;

export class Stanza extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.partita = (await ctx.storage.get('partita')) ?? creaPartita();
      this.gettoni = (await ctx.storage.get('gettoni')) ?? {};
    });
  }

  fetch() {
    const { 0: fuori, 1: dentro } = new WebSocketPair();
    this.ctx.acceptWebSocket(dentro);
    dentro.serializeAttachment({ id: null, da: Date.now() });
    return new Response(null, { status: 101, webSocket: fuori });
  }

  async webSocketMessage(ws, testo) {
    if (typeof testo !== 'string' || testo.length > MESSAGGIO_MASSIMO) return;
    try {
      const m = JSON.parse(testo);
      if (m.t === 'entra') await this.entra(ws, m);
      else if (m.t === 'prendiPosto') await this.prendiPosto(ws, m);
      else await this.gioca(ws, m);
    } catch (e) {
      if (!(e instanceof MossaNonValida)) console.error(e);
      manda(ws, {
        t: 'errore',
        testo: e instanceof MossaNonValida ? e.message : 'Mossa non valida',
      });
    }
  }

  webSocketClose(ws) { this.trasmetti(ws); }
  webSocketError(ws) { this.trasmetti(ws); }

  // Il gettone e' il segreto che il telefono conserva: chi lo ripresenta
  // ritrova il suo posto e le sue carte.
  async entra(ws, { gettone, nome, crea }) {
    gettoneValido(gettone);
    const { stato } = this.partita;
    const mio = this.gettoni[gettone];
    const seduto = mio && stato.giocatori.some((g) => g.id === mio);

    if (!seduto) {
      if (crea && stato.giocatori.length) return manda(ws, { t: 'occupato' });
      if (!crea && !stato.giocatori.length) return manda(ws, { t: 'inesistente' });
      if (stato.fase !== 'attesa') return this.offriPosti(ws);
    }
    const id = seduto ? mio : idNuovo();
    this.partita = siedi(this.partita, id, nomePulito(nome));
    this.gettoni[gettone] = id;
    await this.accogli(ws, id);
  }

  // Telefono scarico, pagina aperta in un altro browser: il gettone non c'e'
  // piu' ma la persona si'. Puo' riprendere il posto di chi risulta assente.
  offriPosti(ws) {
    const presenti = this.presenti();
    manda(ws, {
      t: 'posti',
      posti: this.partita.stato.giocatori
        .filter((g) => !presenti.has(g.id))
        .map(({ id, nome }) => ({ id, nome })),
    });
  }

  async prendiPosto(ws, { gettone, id }) {
    gettoneValido(gettone);
    const esiste = this.partita.stato.giocatori.some((g) => g.id === id);
    if (!esiste || this.presenti().has(id)) return this.offriPosti(ws);
    for (const [g, di] of Object.entries(this.gettoni)) if (di === id) delete this.gettoni[g];
    this.gettoni[gettone] = id;
    await this.accogli(ws, id);
  }

  async accogli(ws, id) {
    ws.serializeAttachment({ id, da: Date.now() });
    await this.ctx.storage.put('gettoni', this.gettoni);
    await this.ctx.storage.setAlarm(Date.now() + GIORNI_DI_VITA * 86_400_000);
    await this.salva();
  }

  async gioca(ws, m) {
    const { id } = ws.deserializeAttachment();
    if (!id) throw new MossaNonValida('Prima siediti al tavolo');
    if (m.t === 'azione') {
      this.partita = applica(this.partita, id, m.azione);
    } else if (m.t === 'alzati') {
      // Ci si alza da soli, o si libera il posto di chi se n'e' andato.
      const chi = m.id ?? id;
      if (chi !== id && this.presenti().has(chi)) throw new MossaNonValida('È ancora al tavolo');
      this.partita = alzati(this.partita, chi);
      for (const s of this.ctx.getWebSockets()) {
        const a = s.deserializeAttachment();
        if (a.id === chi) s.serializeAttachment({ ...a, id: null });
      }
      if (chi === id) manda(ws, { t: 'alzato' });
    } else {
      throw new MossaNonValida('Messaggio sconosciuto');
    }
    await this.salva();
  }

  async salva() {
    await this.ctx.storage.put('partita', this.partita);
    this.trasmetti();
  }

  presenti(tranne) {
    const adesso = Date.now();
    const vivi = this.ctx.getWebSockets().filter((ws) => {
      if (ws === tranne || ws.readyState !== WebSocket.OPEN) return false;
      const ping = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0;
      return adesso - Math.max(ping, ws.deserializeAttachment().da) < SILENZIO_MASSIMO;
    });
    return new Set(vivi.map((ws) => ws.deserializeAttachment().id).filter(Boolean));
  }

  trasmetti(tranne) {
    const presenti = this.presenti(tranne);
    for (const ws of this.ctx.getWebSockets()) {
      const { id } = ws.deserializeAttachment();
      if (ws !== tranne && id) manda(ws, { t: 'stato', vista: vista(this.partita, id, presenti) });
    }
  }

  async alarm() {
    for (const ws of this.ctx.getWebSockets()) ws.close(1000, 'tavolo scaduto');
    await this.ctx.storage.deleteAll();
    this.partita = creaPartita();
    this.gettoni = {};
  }
}

function manda(ws, messaggio) {
  // Un telefono sparito a meta' invio non deve fermare l'invio agli altri.
  try { ws.send(JSON.stringify(messaggio)); } catch { /* se n'e' andato */ }
}

function gettoneValido(g) {
  if (typeof g !== 'string' || !/^[0-9a-f]{32}$/.test(g)) throw new MossaNonValida('Accesso non valido');
}

function nomePulito(nome) {
  const n = String(nome ?? '').replace(/\s+/g, ' ').trim().slice(0, 14);
  if (!n) throw new MossaNonValida('Scrivi il tuo nome');
  return n;
}

const idNuovo = () => crypto.randomUUID().slice(0, 8);
