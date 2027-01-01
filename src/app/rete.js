// Il filo col server. Si riattacca da solo: su iPhone basta bloccare lo schermo
// perche' il collegamento muoia, spesso senza che nessuno lo dica alla pagina.

const PING_OGNI = 15_000;
const RISPOSTA_ENTRO = 5_000;

export function gettone() {
  let g = localStorage.getItem('gettone');
  if (!g) {
    // getRandomValues e non randomUUID: quest'ultima manca fuori da https, cioe'
    // proprio quando si prova dal telefono sulla rete di casa.
    g = [...crypto.getRandomValues(new Uint8Array(16))]
      .map((b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('gettone', g);
  }
  return g;
}

export function collega({ codice, saluto, suMessaggio, suFilo }) {
  let ws;
  let chiuso = false;
  let attesa = 500;
  let riprova;
  let scadenza;

  function apri() {
    clearTimeout(riprova);
    const mio = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${codice}`);
    ws = mio;
    mio.onopen = () => {
      attesa = 500;
      mio.send(JSON.stringify({ t: 'entra', gettone: gettone(), ...saluto() }));
    };
    mio.onmessage = ({ data }) => {
      clearTimeout(scadenza);
      if (data === 'pong') return;
      suFilo(true);
      suMessaggio(JSON.parse(data));
    };
    mio.onclose = () => { if (ws === mio) caduto(); };
  }

  function caduto() {
    clearTimeout(scadenza);
    clearTimeout(riprova);
    if (chiuso) return;
    suFilo(false);
    riprova = setTimeout(apri, attesa);
    attesa = Math.min(attesa * 2, 8_000);
  }

  // Un filo morto accetta i messaggi e non risponde mai: l'unica prova che e'
  // vivo e' il pong.
  function controlla() {
    if (ws.readyState !== WebSocket.OPEN) return;
    ws.send('ping');
    clearTimeout(scadenza);
    scadenza = setTimeout(() => {
      const morto = ws;
      ws = null;
      morto.close();
      caduto();
    }, RISPOSTA_ENTRO);
  }

  const battito = setInterval(() => ws && controlla(), PING_OGNI);
  const sveglia = () => {
    if (document.visibilityState !== 'visible' || chiuso) return;
    if (ws?.readyState === WebSocket.OPEN) controlla();
    else if (ws?.readyState !== WebSocket.CONNECTING) { attesa = 500; apri(); }
  };
  document.addEventListener('visibilitychange', sveglia);
  window.addEventListener('online', sveglia);
  apri();

  return {
    manda(messaggio) {
      if (ws?.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify(messaggio));
      return true;
    },
    chiudi() {
      chiuso = true;
      clearInterval(battito);
      clearTimeout(riprova);
      clearTimeout(scadenza);
      document.removeEventListener('visibilitychange', sveglia);
      window.removeEventListener('online', sveglia);
      ws?.close();
    },
  };
}
