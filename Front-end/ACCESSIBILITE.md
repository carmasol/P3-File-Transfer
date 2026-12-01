# Accessibilité — DataShare Front

Cible : **WCAG 2.2 niveau AA** et **RGAA 4.1**.

## Principes appliqués

| Sujet | Règle | Mise en œuvre |
|---|---|---|
| Focus visible | WCAG 2.4.7 / RGAA 10.7 | `:focus-visible` global : anneau 2 px `--color-focus` + offset ; variante claire sur boutons sombres |
| Évitement | WCAG 2.4.1 | Lien « Aller au contenu » (`.skip-link`) vers `<main id="contenu" tabIndex={-1}>` |
| Titre de page | WCAG 2.4.2 / RGAA 8.4 | `useDocumentTitle` + table `PAGE_TITLES` dans `App.tsx` |
| Contrastes texte | WCAG 1.4.3 / RGAA 3.2 | Tokens : `--color-primary-text`, `--color-muted`, `--color-danger`, `--color-info`, `--color-warning` |
| Contrastes UI | WCAG 1.4.11 | Bordures de contrôles `--color-border-input` (≥ 3:1) |
| Cibles tactiles | WCAG 2.5.8 | Boutons ≥ 30–32 px, actions de fichier 32 × 32 px |
| Animations | WCAG 2.3.3 | `prefers-reduced-motion` neutralise animations et transitions |
| Loupe / zoom | WCAG 1.4.4 | Tailles en `rem`, aucun texte en `px` fixe |
| Messages d'état | WCAG 4.1.3 | `Callout` (`role=alert` / `role=status`) + zones `aria-live` |
| Formulaires | WCAG 3.3.1 / 3.3.2 | `label` relié, `aria-invalid`, `aria-describedby` (aide + erreur), focus sur le 1ᵉʳ champ invalide |
| Navigation clavier | WCAG 2.1.1 / 2.1.2 | Tiroir mobile : `aria-expanded`, `aria-controls`, `Échap`, focus géré ; voile cliquable rendu en bouton |
| Sémantique | WCAG 1.3.1 / 4.1.2 | `Tabs` → `role="group"` + `aria-pressed` ; `aria-current="page"` ; noms complets en `.sr-only` |
| Nouvelle fenêtre | RGAA 13.2 | Lien de partage annoté « nouvel onglet » (visible en `sr-only`) |

## Palette accessible

| Token | Valeur | Ratio |
|---|---|---|
| `--color-ink` | `#1c1c1e` | 17:1 sur blanc |
| `--color-muted` | `#6f6f74` | 5:1 sur blanc |
| `--color-primary-text` | `#a34a12` | 5,9:1 sur blanc / 5,2:1 sur pêche |
| `--color-danger` | `#b52b2b` | 6,3:1 sur blanc |
| `--color-info` | `#2b5f96` | 6,6:1 sur blanc |
| `--color-warning` | `#8a5a00` | 5,9:1 sur blanc |
| Onglet actif | `#b8402f` + blanc | 5,5:1 |
| Copyright | `--color-ink` sur dégradé | 8,4:1 → 4,9:1 |

`--color-primary` (`#ec7d3c`) reste **décoratif** : fonds, halos, bordures non porteuses d'information.

## Vérifications

```bash
npm run lint   # inclut jsx-a11y (oxlint)
npm run build
npm run test:e2e   # Cypress + axe-core (mock, sans back-end)
```

Les tests automatisés couvrent l'authentification, le partage de fichiers,
la gestion des fichiers et l'accessibilité (`cypress/e2e/a11y.cy.ts`) :
axe-core échoue sur toute violation `serious` ou `critical`.

Test manuel recommandé :
1. Navigation **clavier seule** (Tab / Shift+Tab / Entrée / Espace / Échap).
2. Lecteur d'écran (NVDA) sur chaque écran.
3. Zoom navigateur **200 %** et `prefers-reduced-motion`.
4. Contrôle des contrastes via DevTools (onglet « Contrast »).
