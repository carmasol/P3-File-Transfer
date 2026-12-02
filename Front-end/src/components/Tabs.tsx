/**
 * Filtre de liste présenté comme un groupe de boutons à bascule.
 *
 * `aria-pressed` décrit l'état de chaque bouton (WCAG 4.1.2) sans imposer la
 * sémantique `tablist`/`tabpanel`, inadaptée à un simple filtre.
 */
import './tabs.css'

export type FileFilter = 'all' | 'active' | 'expired'

/** Choix proposés, dans l'ordre d'affichage. */
const options: { value: FileFilter; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'active', label: 'Actifs' },
  { value: 'expired', label: 'Expiré' },
]

type TabsProps = {
  value: FileFilter
  onChange: (value: FileFilter) => void
}

/**
 * Filtre de liste présenté comme un groupe de boutons à bascule.
 * `aria-pressed` décrit l'état de chaque bouton (WCAG 4.1.2) sans imposer
 * la sémantique `tablist`/`tabpanel` des « tabs » ARIA.
 */
/**
 * Groupe de boutons de filtrage contrôlé.
 *
 * Le composant est purement présentationnel : l'état vit dans la page.
 */
export function Tabs({ value, onChange }: TabsProps) {
  return (
    <div className="tabs" role="group" aria-label="Filtrer les fichiers">
      {options.map((option) => {
        const active = value === option.value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            className={`tabs__tab ${active ? 'tabs__tab--active' : ''}`}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
