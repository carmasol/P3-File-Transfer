import { z } from 'zod';

/** Métadonnées publiques d'un fichier partagé (page de téléchargement). */
export const shareInfoSchema = z.object({
    name: z.string(),
    mimeType: z.string(),
    sizeBytes: z.number().int().nonnegative(),
    expiresAt: z.iso.datetime(),
    expired: z.boolean(),
    requiresPassword: z.boolean(),
});

export type ShareInfoDto = z.infer<typeof shareInfoSchema>;
