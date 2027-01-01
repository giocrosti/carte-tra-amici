# Carte tra amici

Un tavolo di carte condiviso fra iPhone: Burraco, Scala 40, Machiavelli, Scopa.
Uno apre il tavolo, gli altri inquadrano il QR.

## Pubblicarlo

Gira su Cloudflare Workers, compatibile col piano gratuito. Non servono Mac ne' programmi da installare:

1. crea un account su Cloudflare;
2. Workers & Pages, crea un'applicazione importando questa repository da GitHub;
3. come comando di pubblicazione lascia `npx wrangler deploy`.

Da li' in poi ogni modifica al ramo principale si pubblica da sola.
