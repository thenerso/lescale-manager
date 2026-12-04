# L'ESCALE Manager

Logiciel de gestion du food truck **L'ESCALE** — *À chaque escale, sa saveur.*

Stocks FEFO, fiches techniques et sous-recettes, food cost, planification de production, fournisseurs, import des anciennes données. PostgreSQL comme source unique de vérité.

```
npm install
cp .env.example .env.local     # DATABASE_URL, AUTH_SECRET
npm run db:migrate && npm run db:seed
npm run dev
npm test
```
Documentation : dossier [`Docs/`](Docs/).
