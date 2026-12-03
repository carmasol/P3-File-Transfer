import {
  FileStatus,
  type File as FileRow,
} from '../../src/generated/prisma/client';
import { USER_ID } from './user.factory';

export const FILE_ID = '3f1c0d6e-74b4-427a-8239-0ab3dc3a31d2';

/**
 * Ligne `File` telle que Prisma la renvoie.
 *
 * `expiresAt` est volontairement loin dans le futur : les tests d'expiration
 * le remplacent explicitement. `sizeBytes` est un `BigInt`, comme en base.
 */
export function fileRow(overrides: Partial<FileRow> = {}): FileRow {
  return {
    id: FILE_ID,
    userId: USER_ID,
    originalName: 'rapport annuel.pdf',
    storageKey: `files/${FILE_ID}.pdf`,
    mimeType: 'application/pdf',
    sizeBytes: 1024n,
    shareTokenHash: 'a'.repeat(64),
    accessPasswordHash: null,
    expiresAt: new Date('2099-01-01T00:00:00.000Z'),
    uploadedAt: new Date('2026-01-01T00:00:00.000Z'),
    status: FileStatus.ACTIVE,
    ...overrides,
  };
}
