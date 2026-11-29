import { z } from 'zod';

/**
 * Mêmes règles que le front-end (Front-end/src/lib/schemas/auth.ts) :
 * email normalisé (trim + minuscules), mot de passe de 8 caractères minimum.
 */
export const emailSchema = z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'L’email est requis.')
    .pipe(z.email('Format d’email invalide.'));

export const signUpSchema = z.object({
    email: emailSchema,
    password: z
        .string()
        .min(8, 'Le mot de passe doit contenir au moins 8 caractères.')
        .max(128, 'Le mot de passe ne peut pas dépasser 128 caractères.'),
});

export const signInSchema = z.object({
    email: emailSchema,
    password: z.string().min(1, 'Le mot de passe est requis.'),
});

export type SignUpDto = z.infer<typeof signUpSchema>;
export type SignInDto = z.infer<typeof signInSchema>;
