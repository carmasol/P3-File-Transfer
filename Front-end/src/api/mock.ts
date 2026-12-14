/**
 * Mode mock : simule le back-end NestJS tant que les endpoints réels ne
 * sont pas disponibles. Les données vivent en mémoire (perdues au
 * rechargement), ce qui permet de développer et tester le front.
 *
 * Désactivable avec VITE_USE_MOCK=false dans .env local.
 */
import { emailSchema, passwordSchema } from '../lib/schemas/auth'
import { fromResponse } from './errors'
import type { ShareFile, ShareInfo, UploadResult, User } from './types'

export const MOCK = import.meta.env.VITE_USE_MOCK !== 'false'

type MockFile = ShareFile & {
  password?: string
  content: string
}

// État en mémoire (perdu au rechargement, sauf l'identifiant de session).
const users = new Map<string, { id: string; email: string; password: string; name: string }>()
const tokens = new Map<string, string>() // token de session -> userId
const files = new Map<string, MockFile>() // shareToken -> fichier
const userFiles = new Map<string, Set<string>>() // userId -> shareTokens

const delay = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms))

const uuid = () => crypto.randomUUID()

const SESSION_KEY = 'datashare_mock_session'

function saveSession(userId: string | null) {
  if (userId) {
    localStorage.setItem(SESSION_KEY, userId)
  } else {
    localStorage.removeItem(SESSION_KEY)
  }
}

function restoreSession(): string | null {
  return localStorage.getItem(SESSION_KEY)
}

function newToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function addDays(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
}

function isExpired(file: MockFile): boolean {
  return new Date(file.expiresAt).getTime() < Date.now()
}

/**
 * Jetons fixes des fichiers de démonstration : ils permettent aux tests
 * end-to-end de cibler un fichier précis dans la session mock en cours.
 */
export const DEMO_TOKENS = {
  activeJpg: 'demo-active-jpg',
  activeMp3: 'demo-active-mp3',
  expiredMp4: 'demo-expired-mp4',
} as const

/** Crée quelques fichiers de démonstration pour un nouvel utilisateur. */
function seedFiles(userId: string): void {
  const samples: Array<
    Pick<MockFile, 'shareToken' | 'name' | 'mimeType' | 'sizeBytes' | 'expiresAt'>
  > = [
    {
      shareToken: DEMO_TOKENS.activeJpg,
      name: 'IMG_9210_123123123123123221.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 2.6 * 1024 * 1024,
      expiresAt: addDays(3),
    },
    {
      shareToken: DEMO_TOKENS.activeMp3,
      name: 'tempus.mp3',
      mimeType: 'audio/mpeg',
      sizeBytes: 3.1 * 1024 * 1024,
      expiresAt: addDays(7),
    },
    {
      shareToken: DEMO_TOKENS.expiredMp4,
      name: 'vacances_amsterdam.mp4',
      mimeType: 'video/mp4',
      sizeBytes: 84.2 * 1024 * 1024,
      expiresAt: addDays(-3), // déjà expiré
    },
  ]

  for (const sample of samples) {
    const { shareToken } = sample
    files.set(shareToken, {
      id: uuid(),
      ...sample,
      uploadedAt: new Date().toISOString(),
      status: 'active',
      hasPassword: false,
      content: SAMPLE_CONTENT,
    })
    userFiles.get(userId)?.add(shareToken)
  }
}

function toShareFile(file: MockFile): ShareFile {
  const { password: _password, content: _content, ...rest } = file
  return rest
}

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

/** Simule une connexion (identifiants stockés en mémoire uniquement). */
export async function mockLogin(email: string, password: string): Promise<{ token: string; user: User }> {
  await delay()
  const normalizedEmail = emailSchema.safeParse(email)
  if (!normalizedEmail.success) {
    throw fromResponse(401, 'Email ou mot de passe incorrect.')
  }
  const user = [...users.values()].find((u) => u.email === normalizedEmail.data)
  if (!user || user.password !== password) {
    throw fromResponse(401, 'Email ou mot de passe incorrect.')
  }
  const token = newToken()
  tokens.set(token, user.id)
  saveSession(user.id)
  return { token, user: { id: user.id, email: user.email, name: user.name } }
}

/**
 * Simule une inscription et pré-remplit « Mon espace » avec quelques
 * fichiers de démonstration (dont un expiré).
 */
export async function mockRegister(email: string, password: string): Promise<{ token: string; user: User }> {
  await delay()
  const parsedEmail = emailSchema.safeParse(email)
  if (!parsedEmail.success) {
    throw fromResponse(400, parsedEmail.error.issues[0]?.message ?? 'Format d’email invalide.')
  }
  const parsedPassword = passwordSchema.safeParse(password)
  if (!parsedPassword.success) {
    throw fromResponse(400, parsedPassword.error.issues[0]?.message ?? 'Mot de passe invalide.')
  }
  const normalizedEmail = parsedEmail.data
  if ([...users.values()].some((u) => u.email === normalizedEmail)) {
    throw fromResponse(409, 'Un compte existe déjà avec cet email.')
  }
  const id = uuid()
  const name = normalizedEmail.split('@')[0]
  const user = { id, email: normalizedEmail, password, name }
  users.set(id, user)
  userFiles.set(id, new Set())
  seedFiles(id)
  // Pas d'ouverture de session : la connexion se fait ensuite sur /login.
  const token = newToken()
  tokens.set(token, id)
  return { token, user: { id, email: normalizedEmail, name } }
}

/** Restaure l'utilisateur mock à partir de la session locale. */
export async function mockCurrentUser(): Promise<User | null> {
  await delay(150)
  const userId = restoreSession()
  if (!userId) return null
  const user = users.get(userId)
  if (!user) return null
  return { id: user.id, email: user.email, name: user.name }
}

/** Supprime la session mock (le jeton JWT réel n'existe pas en mock). */
export function mockLogout(): void {
  saveSession(null)
}

/* ------------------------------------------------------------------ */
/* Fichiers                                                            */
/* ------------------------------------------------------------------ */

const SAMPLE_CONTENT = 'Contenu de démonstration — DataShare (mode mock).'

/**
 * Simule un téléversement : applique la même limite de 1 Go que le back-end
 * et enregistre le fichier en mémoire.
 */
export async function mockUpload(
  userId: string | null,
  file: File,
  options: { password?: string; expiresInDays: number },
): Promise<UploadResult> {
  await delay(700)
  if (file.size > 1024 * 1024 * 1024) {
    throw fromResponse(413)
  }

  const shareToken = newToken()
  const expiresAt = addDays(options.expiresInDays)
  const mockFile: MockFile = {
    id: uuid(),
    shareToken,
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    uploadedAt: new Date().toISOString(),
    expiresAt,
    status: 'active',
    hasPassword: Boolean(options.password),
    password: options.password,
    content: SAMPLE_CONTENT,
  }
  files.set(shareToken, mockFile)
  if (userId) {
    userFiles.get(userId)?.add(shareToken)
  }
  return { shareToken, shareUrl: `${window.location.origin}/share/${shareToken}`, expiresAt }
}

/**
 * Simule la liste des fichiers d'un utilisateur, triée du plus récent au
 * plus ancien et avec un statut recalculé à la volée.
 */
export async function mockListFiles(userId: string | null): Promise<ShareFile[]> {
  await delay(300)
  if (!userId) return []
  const tokensForUser = userFiles.get(userId) ?? new Set<string>()
  return [...tokensForUser]
    .map((token) => files.get(token))
    .filter((file): file is MockFile => Boolean(file))
    .map((file): ShareFile => ({ ...toShareFile(file), status: isExpired(file) ? 'expired' : 'active' }))
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
}

/** Simule la suppression d'un fichier appartenant à l'utilisateur. */
export async function mockDeleteFile(userId: string | null, fileId: string): Promise<void> {
  await delay(300)
  if (!userId) return
  const tokensForUser = userFiles.get(userId)
  if (!tokensForUser) return
  for (const token of tokensForUser) {
    const file = files.get(token)
    if (file && file.id === fileId) {
      files.delete(token)
      tokensForUser.delete(token)
    }
  }
}

/** Simule les métadonnées publiques d'un partage (ou une 404 déguisée). */
export async function mockShareInfo(token: string): Promise<ShareInfo> {
  await delay(300)
  const file = files.get(token)
  if (!file) {
    throw fromResponse(404)
  }
  return {
    name: file.name,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    expiresAt: file.expiresAt,
    expired: isExpired(file),
    requiresPassword: Boolean(file.password),
  }
}

/**
 * Simule un téléchargement : vérifie l'expiration puis le mot de passe avant
 * de renvoyer un blob texte.
 */
export async function mockDownload(token: string, password?: string): Promise<Blob> {
  await delay(500)
  const file = files.get(token)
  if (!file || isExpired(file)) {
    throw fromResponse(file ? 410 : 404)
  }
  if (file.password && file.password !== password) {
    throw fromResponse(401, 'Mot de passe incorrect.')
  }
  return new Blob([file.content], { type: file.mimeType })
}
