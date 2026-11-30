import { useEffect } from 'react'

const APP_NAME = 'DataShare'

/** Met à jour le titre du document à chaque page — WCAG 2.4.2 / RGAA 8.4. */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title ? `${title} — ${APP_NAME}` : APP_NAME
  }, [title])
}
