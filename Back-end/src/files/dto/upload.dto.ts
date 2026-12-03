import { z } from 'zod';

import {
    MAX_EXPIRY_DAYS,
    MAX_PASSWORD_LENGTH,
    MIN_PASSWORD_LENGTH,
} from '../upload-rules';

/** Conservation par défaut d'un partage, en jours. */
export const DEFAULT_EXPIRY_DAYS = 7;

/**
 * Champs texte qui accompagnent le fichier dans le corps multipart.
 *
 * Multipart oblige, `expiresInDays` arrive en chaîne : le schéma le convertit
 * en nombre et applique la durée par défaut. Le résultat est ce que voit
 * `FilesService` (`{ expiresInDays: number; password?: string }`).
 */
export const uploadFieldsSchema = z.object({
    expiresInDays: z
        .union([z.string(), z.number()], {
            error: 'Durée de conservation invalide.',
        })
        .optional()
        .transform((raw, ctx) => {
            if (raw === undefined || raw === '') {
                return DEFAULT_EXPIRY_DAYS;
            }

            const days = Number(raw);
            if (
                !Number.isInteger(days) ||
                days < 1 ||
                days > MAX_EXPIRY_DAYS
            ) {
                ctx.addIssue({
                    code: 'custom',
                    message: `La durée de conservation doit être comprise entre 1 et ${MAX_EXPIRY_DAYS} jours.`,
                });
                return z.NEVER;
            }

            return days;
        }),
    // Un champ multipart vide vaut « pas de mot de passe », pas une erreur.
    password: z.preprocess(
        (raw) => (raw === '' ? undefined : raw),
        z
            .string()
            .min(
                MIN_PASSWORD_LENGTH,
                `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`,
            )
            .max(
                MAX_PASSWORD_LENGTH,
                `Le mot de passe ne peut pas dépasser ${MAX_PASSWORD_LENGTH} caractères.`,
            )
            .optional(),
    ),
});

export type UploadFieldsDto = z.infer<typeof uploadFieldsSchema>;
