/**
 * Endpoints de gestion des fichiers.
 *
 * En mode mock, les opérations sont simulées en mémoire (`./mock`). En mode
 * réel, les téléversements passent en `multipart/form-data` et les
 * téléchargements sont reçus sous forme de blob.
 */
import { getConfig } from '../config'
import { invalidResponseError } from './errors'
import { request, requestBlob } from './client'
import {
  MOCK,
  mockDeleteFile,
  mockDownload,
  mockListFiles,
  mockShareInfo,
  mockUpload,
} from './mock'
import type { ShareFile, ShareInfo, UploadResult } from './types'

/**
 * Téléverse un fichier et renvoie son lien de partage.
 *
 * @param userId Utilisateur courant (ou `null` pour un envoi anonyme).
 * @param options Mot de passe optionnel et durée de conservation en jours.
 */
export async function uploadFile(
  userId: string | null,
  file: File,
  options: { password?: string; expiresInDays: number },
): Promise<UploadResult> {
  if (MOCK) {
    return mockUpload(userId, file, options)
  }

  // FormData : le navigateur fixe lui-même le boundary multipart.
  const form = new FormData()
  form.append('file', file)
  if (options.password) {
    form.append('password', options.password)
  }
  form.append('expiresInDays', String(options.expiresInDays))

  const data = await request<UploadResult>('/files', {
    method: 'POST',
    body: form,
    // Les fichiers volumineux méritent un délai plus large que les GET.
    timeoutMs: getConfig().apiUploadTimeoutMs,
  })
  if (!data || typeof data.shareToken !== 'string') {
    throw invalidResponseError()
  }
  // L'API ne connaît pas l'origine publique : on construit l'URL côté client.
  return { ...data, shareUrl: `${window.location.origin}/share/${data.shareToken}` }
}

/** Liste les fichiers de l'utilisateur connecté. */
export async function listFiles(userId: string | null): Promise<ShareFile[]> {
  if (MOCK) {
    return mockListFiles(userId)
  }
  const data = await request<ShareFile[]>('/files/mine')
  // Contrat : toujours un tableau (une réponse malformée ne doit pas crasher l'UI).
  if (!Array.isArray(data)) {
    throw invalidResponseError()
  }
  return data
}

/** Supprime définitivement un fichier (stockage + base). */
export async function deleteFile(userId: string | null, fileId: string): Promise<void> {
  if (MOCK) {
    return mockDeleteFile(userId, fileId)
  }
  await request<void>(`/files/${fileId}`, { method: 'DELETE' })
}

/** Récupère les métadonnées publiques d'un lien de partage. */
export async function getShareInfo(shareToken: string): Promise<ShareInfo> {
  if (MOCK) {
    return mockShareInfo(shareToken)
  }
  const data = await request<ShareInfo>(`/files/share/${shareToken}`, {
    // Route publique : un 401 éventuel ne signifie pas « session expirée ».
    skipAuthExpiry: true,
  })
  if (
    !data ||
    typeof data !== 'object' ||
    typeof data.name !== 'string' ||
    typeof data.expiresAt !== 'string'
  ) {
    throw invalidResponseError()
  }
  return data
}

/**
 * Télécharge le fichier partagé.
 *
 * Le mot de passe éventuel voyage dans l'en-tête `X-File-Password` : il ne
 * doit pas apparaître dans l'URL (journaux, historique).
 */
export async function downloadSharedFile(
  shareToken: string,
  password?: string,
): Promise<Blob> {
  if (MOCK) {
    return mockDownload(shareToken, password)
  }
  return requestBlob(`/files/share/${shareToken}/download`, {
    method: 'POST',
    // Le 401 de cette route publique correspond au mot de passe du partage.
    skipAuthExpiry: true,
    ...(password ? { headers: { 'X-File-Password': password } } : {}),
  })
}
