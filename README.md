# Tavola Valori OGA

Web app per costruire e gestire esercizi sulla tavola valori, con sezioni Fonti e Impieghi, categorie personalizzabili e movimenti collegati alle voci della tabella.

L'applicazione usa Next.js, React, Prisma e SQLite. Non richiede servizi esterni: il database viene creato in locale.

## Avvio Rapido Con Docker

È il modo più semplice per usare l'app senza installare Node.js o compilatori sul proprio computer.

Prerequisito: Docker installato.

```bash
docker compose up --build
```

Poi apri:

```text
http://localhost:3000
```

Il database SQLite viene salvato in un volume Docker chiamato `tavola-valori-data`, quindi i dati restano disponibili anche dopo il riavvio del container.

Per fermare l'app:

```bash
docker compose down
```

Per eliminare anche i dati locali creati da Docker:

```bash
docker compose down -v
```

## Sviluppo Locale

Prerequisiti:

- Node.js 22 o superiore
- npm

Installa le dipendenze:

```bash
npm install
```

Crea il file `.env` partendo dall'esempio:

```bash
cp .env.example .env
```

Prepara Prisma e inizializza il database SQLite:

```bash
npm run setup
```

Avvia il server di sviluppo:

```bash
npm run dev
```

Apri:

```text
http://localhost:3000
```

## Database E Dati Iniziali

Il database locale usa SQLite. Di default, `.env.example` configura:

```env
DATABASE_URL="file:./dev.db"
```

Il file `dev.db` non va pubblicato su GitHub. I dati base della tavola valori sono versionati nel seed Prisma, dentro `prisma/seed.ts`.

Quando esegui:

```bash
npm run setup
```

vengono eseguiti:

```bash
prisma generate
prisma db push
prisma db seed
```

Il seed è idempotente: può essere rilanciato più volte senza duplicare le categorie modello.

## Script Disponibili

```bash
npm run dev
```

Avvia l'app in sviluppo.

```bash
npm run build
```

Compila l'app per produzione.

```bash
npm start
```

Avvia la build di produzione già compilata.

```bash
npm run lint
```

Esegue ESLint.

```bash
npm run setup
```

Genera Prisma, applica lo schema SQLite e carica i dati iniziali.

```bash
npm run db:push
```

Applica lo schema Prisma al database configurato.

```bash
npm run db:seed
```

Carica o sincronizza i dati iniziali.

## Pubblicazione Su GitHub

Prima di pubblicare:

```bash
npm run lint
npm run build
```

Non committare file `.env` o database SQLite locali. Sono già ignorati da `.gitignore`.

File utili da includere nel repository:

- `.env.example`
- `Dockerfile`
- `docker-compose.yml`
- `.dockerignore`
- `prisma/schema.prisma`
- `prisma/seed.ts`

## Risoluzione Problemi

Se compare l'errore `DATABASE_URL non configurato.`, controlla di avere creato `.env` oppure di aver impostato la variabile `DATABASE_URL`.

Se `npm install` fallisce su `better-sqlite3`, usa Docker oppure verifica di avere una toolchain di compilazione installata. Su macOS può essere necessario installare gli strumenti da riga di comando di Xcode.

Se vuoi ripartire da zero in locale, elimina `dev.db` e rilancia:

```bash
npm run setup
```
