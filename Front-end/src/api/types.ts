/**
 * Types partagés entre l'API et les pages.
 *
 * Ils décrivent le contrat du back-end NestJS (`Back-end/src`). Toute
 * évolution côté serveur doit être répercutée ici.
 */

/** Utilisateur authentifié (renvoyé par /auth/login, /auth/register, /auth/me). */
export type User = {
  id: string
  email: string
  name?: string
}

/** Fichier visible dans « Mon espace ». */
export type ShareFile = {
  id: string
  name: string
  mimeType: string
  sizeBytes: number
  uploadedAt: string
  expiresAt: string
  status: 'active' | 'expired'
  hasPassword: boolean
  /** Token opaque du lien de partage (sert à construire `/share/:token`). */
  shareToken: string
}

/** Métadonnées publiques d'un fichier partagé (page de téléchargement). */
export type ShareInfo = {
  name: string
  mimeType: string
  sizeBytes: number
  expiresAt: string
  /** Vrai si la date d'expiration est dépassée. */
  expired: boolean
  /** Vrai si un mot de passe est nécessaire pour télécharger. */
  requiresPassword: boolean
}

/** Réponse de `POST /files` après un téléversement réussi. */
export type UploadResult = {
  shareToken: string
  /** URL absolue du lien de partage, calculée côté client. */
  shareUrl: string
  expiresAt: string
}
