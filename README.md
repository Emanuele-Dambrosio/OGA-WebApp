# Tavola Valori OGA

Tavola Valori OGA è una web app per creare e gestire esercizi sulla tavola valori, con sezioni Fonti e Impieghi, categorie personalizzabili e movimenti collegati alla tabella.

L'app funziona in locale sul tuo computer e si apre dal browser.

## Cosa Serve

Per usare l'app non devi installare ambienti di sviluppo o configurare database.

Ti serve solo:

- Docker Desktop
- i file di questo progetto

Scarica Docker Desktop da:

https://www.docker.com/products/docker-desktop/

## Come Avviare L'app

1. Scarica questo progetto da GitHub.
2. Apri Docker Desktop e lascialo avviato.
3. Apri il Terminale nella cartella del progetto.
4. Esegui questo comando:

```bash
docker compose up --build
```

5. Quando il comando ha finito l'avvio, apri il browser e vai su:

```text
http://localhost:3000
```

La prima apertura può richiedere qualche minuto, perché Docker deve preparare l'app.

## Come Fermare L'app

Per fermarla, torna nel Terminale dove è in esecuzione e premi:

```text
CTRL + C
```

In alternativa, puoi usare:

```bash
docker compose down
```

## Dove Vengono Salvati I Dati

I dati vengono salvati localmente sul tuo computer in un volume Docker.

Questo significa che:

- se chiudi l'app, i dati restano salvati;
- se riavvii Docker, i dati restano salvati;
- se elimini il volume Docker, i dati vengono cancellati.

Per cancellare completamente i dati locali dell'app:

```bash
docker compose down -v
```

Usa questo comando solo se vuoi davvero ripartire da zero.

## Aggiornare L'app

Se hai scaricato una nuova versione del progetto, entra nella nuova cartella ed esegui di nuovo:

```bash
docker compose up --build
```

I dati locali vengono mantenuti finché non elimini il volume Docker.

## Problemi Comuni

Se il comando `docker compose up --build` non parte, controlla che Docker Desktop sia aperto.

Se la pagina `http://localhost:3000` non si apre subito, aspetta qualche secondo e aggiorna la pagina.

Se la porta `3000` è già occupata da un'altra app, chiudi l'altra app oppure modifica la porta nel file `docker-compose.yml`.

Se vuoi cancellare tutto e ricominciare:

```bash
docker compose down -v
docker compose up --build
```

## Per Chi Vuole Sviluppare

Questa sezione serve solo a chi vuole modificare il codice.

Prerequisiti:

- Node.js 22 o superiore
- npm

Installa le dipendenze:

```bash
npm install
```

Crea il file `.env`:

```bash
cp .env.example .env
```

Prepara il database locale:

```bash
npm run setup
```

Avvia l'app in sviluppo:

```bash
npm run dev
```

Apri:

```text
http://localhost:3000
```

## Note Tecniche

L'app usa:

- Next.js
- React
- Prisma
- SQLite

Il database di sviluppo è configurato tramite:

```env
DATABASE_URL="file:./dev.db"
```

Il file `dev.db` non viene pubblicato su GitHub. I dati iniziali della tavola valori sono salvati nel seed Prisma in `prisma/seed.ts`.

Comandi utili:

```bash
npm run setup
npm run lint
npm run build
```
