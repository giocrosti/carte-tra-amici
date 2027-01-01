// Il server fa una cosa sola: smista ogni collegamento alla stanza giusta. Le
// pagine le serve Cloudflare da se', senza passare di qui.

export { Stanza } from './stanza.js';

export default {
  fetch(richiesta, env) {
    const codice = new URL(richiesta.url).pathname.match(/^\/ws\/([A-Z]{4})$/)?.[1];
    if (!codice) return new Response('Non trovato', { status: 404 });
    if (richiesta.headers.get('Upgrade') !== 'websocket') {
      return new Response('Serve un WebSocket', { status: 426 });
    }
    return env.STANZE.get(env.STANZE.idFromName(codice)).fetch(richiesta);
  },
};
