import { z } from 'zod';

/**
 * Fichier visible dans « Mon espace ».
 *
 * `sizeBytes` est un nombre (BigInt converti) et les dates sont des chaînes
 * ISO : c'est exactement ce que consomme le front-end.
 */
export const shareFileSchema = z.object({
    id: z.uuid(),
    name: z.string(),
    mimeType: z.string(),
    sizeBytes: z.number().int().nonnegative(),
    uploadedAt: z.iso.datetime(),
    expiresAt: z.iso.datetime(),
    status: z.enum(['active', 'expired']),
    hasPassword: z.boolean(),
    shareToken: z.string(),
});

export type ShareFileDto = z.infer<typeof shareFileSchema>;
