# DataShare — Front-end

Application React + TypeScript (Vite) de partage de fichiers.

## Stack

- React 19, React Router 7, TypeScript, Vite
- Validation des formulaires : **Zod** (`src/lib/schemas/auth.ts`)
- Styles : CSS pur avec tokens (`src/index.css`)
- Lint : **oxlint** + plugin `jsx-a11y`
- Tests end-to-end : **Cypress 16** + **axe-core**

## Démarrage

```bash
npm install
npm run dev        # http://localhost:5173
```

Par défaut, l'API est simulée en mémoire (`src/api/mock.ts`).
Pour utiliser le back-end NestJS, définir dans `.env` :

```env
VITE_USE_MOCK=false
```

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` | Vérification TypeScript + build de production |
| `npm run preview` | Prévisualisation du build |
| `npm run lint` | oxlint (dont règles `jsx-a11y`) |
| `npm run cy:open` | Cypress en mode interactif |
| `npm run cy:run` | Cypress en mode headless |
| `npm run test:e2e` | Démarre Vite et lance les deux suites, comme `npm run test:e2e:ci` |
| `npm run test:e2e:api` | Lance les scénarios avec interception HTTP sur le port 5173 |
| `npm run test:e2e:mock` | Lance les parcours avec les données en mémoire sur le port 4173 |
| `npm run test:e2e:a11y` | Lance les contrôles de navigation et d’accessibilité du scénario 06 |
| `npm run test:e2e:coverage` | Mesure la couverture Istanbul des scénarios avec interception HTTP |

## Tests end-to-end

Les deux suites fonctionnent sans serveur NestJS. Les scripts fixent le mode de Vite
pour chaque suite, quelle que soit la configuration locale.

- Les fichiers numérotés de 01 à 10 utilisent `cy.intercept` avec `VITE_USE_MOCK=false`.
- Les fichiers `auth.cy.ts`, `files.cy.ts`, `share.cy.ts` et `a11y.cy.ts` utilisent le mock en mémoire.
  La commande `cy.signup` crée le compte puis se connecte sans recharger la page.
- Pour ouvrir Cypress en mode interactif, lancer `npm run dev:e2e` puis `npm run cy:open`
  dans un second terminal. Pour le mode simulé, utiliser `npm run dev:test` puis
  `npx cross-env DATASHARE_E2E=mock cypress open`.
- Les captures d’échec sont dans `cypress/screenshots` et le rapport de couverture dans `coverage/`.

Tests manuels complémentaires : voir [`ACCESSIBILITE.md`](./ACCESSIBILITE.md).
