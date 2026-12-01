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
| `npm run test:e2e` | Lance l'app sur `:4173` puis toute la suite Cypress |

## Tests end-to-end

La suite tourne avec `--mode test` : le fichier `.env.test` force le mock,
donc **aucun back-end n'est nécessaire**.

```
cypress/
├── e2e/
│   ├── auth.cy.ts    # inscription, connexion, doublons, focus
│   ├── share.cy.ts   # lien public, mot de passe, fichier expiré
│   ├── files.cy.ts   # filtres, suppression, tiroir mobile
│   └── a11y.cy.ts    # axe-core : WCAG 2.0/2.1/2.2 A et AA
└── support/
    ├── commands.ts   # signup, login, signOut, visitSpa, checkA11y
    └── e2e.ts
```

Remarques :

- Le mock est **en mémoire** : les commandes évitent les rechargements
  (`visitSpa` utilise `history.pushState` + `popstate`).
- `checkA11y` échoue uniquement sur les violations d'impact
  `serious` ou `critical`.
- Les captures d'échec vont dans `cypress/screenshots` (ignoré par Git).

Tests manuels complémentaires : voir [`ACCESSIBILITE.md`](./ACCESSIBILITE.md).
