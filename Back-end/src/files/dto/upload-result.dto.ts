import { z } from 'zod';

/** Réponse d'un dépôt réussi : le lien à partager et sa date d'expiration. */
export const uploadResultSchema = z.object({
    shareToken: z.string().min(1),
    shareUrl: z.url(),
    expiresAt: z.iso.datetime(),
});

export type UploadResultDto = z.infer<typeof uploadResultSchema>;
