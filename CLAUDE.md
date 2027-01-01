# Carte tra amici - istruzioni per Claude Code

Un tavolo di carte condiviso: ognuno col suo iPhone, nella stessa stanza. App web
aperta in Safari da link o QR, niente App Store. Serve internet.

E' un **tavolo libero con le schede dei giochi**: l'app apparecchia, nasconde
quel che va nascosto e dice a chi tocca, ma non fa da arbitro. Vieta solo cio' che
con le carte vere sarebbe barare o impossibile.

| cartella | cosa c'e' | cosa non deve mai esserci |
|---|---|---|
| `src/tavolo/` | carte, schede, mosse, viste | DOM, rete, `cloudflare:` |
| `src/server/` | la stanza: chi c'e', salvataggio, invio | regole dei giochi |
| `src/app/` | disegno e gesti | decidere se una mossa e' valida |

Regole che reggono tutto:

- **Lo stato esce dal server solo passando da `vista()`**. Le carte coperte li'
  diventano numeri. Il nome di una carta e' la sua identita': una sola in piu' nella
  vista e si puo' barare. C'e' un test apposta.
- **Un gioco nuovo e' una voce in `src/tavolo/giochi.js`.** I campi sono spiegati
  in cima al file.
- Le mosse lavorano su una copia: se falliscono non lasciano tracce.
- I nomi dei giocatori finiscono a schermo solo come testo (`h()` in `dom.js`),
  mai come HTML.

## Comandi

```bash
npm install
npm run dev      # http://localhost:5173, ricompila da solo; anche da rete locale
npm test         # la logica, in Node
npm run prova    # telefoni finti che giocano, foto in schermate/ (serve dev acceso e Playwright)
npm run pubblica # su Cloudflare
```

## Convenzioni

Italiano per codice, nomi e commenti. Nei sorgenti `e'` e `piu'`; nei testi a
schermo accenti veri. I commenti dicono perche', non cosa. Niente emoji.

## Da fare

1. Punteggi: scopa (carte, denari, settebello, primiera, scope), burraco, scala 40.
2. Burraco in tre con le regole proprie: oggi ognuno per se' e due pozzetti da 11.
3. Controlli facoltativi: apertura a 40, scarto dopo la pesca.
4. Funzionare senza internet.
