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

/** Corps de `POST /auth/register`. */
export const signUpSchema = z.object({
    email: emailSchema,
    password: z
        .string()
        .min(8, 'Le mot de passe doit contenir au moins 8 caractères.')
        .max(128, 'Le mot de passe ne peut pas dépasser 128 caractères.'),
});

/**
 * Corps de `POST /auth/login`. Seule la présence du mot de passe est
 * vérifiée : la règle de longueur ne s'applique qu'à l'inscription, sinon un
 * ancien compte deviendrait invérifiable.
 */
export const signInSchema = z.object({
    email: emailSchema,
    password: z.string().min(1, 'Le mot de passe est requis.'),
});

/**
 * Utilisateur exposé par l'API. Doit rester aligné avec l'interface
 * `AuthUser` de `auth.types.ts`, que le guard injecte dans les contrôleurs
 * (celle-ci ne peut pas être remplacée : elle est déclarée dans
 * l'augmentation du module `@nestjs/authentication`).
 */
export const authUserSchema = z.object({
    id: z.uuid('Identifiant utilisateur invalide.'),
    email: z.email('Format d’email invalide.'),
});

/** Réponse de `POST /auth/register` et `POST /auth/login`. */
export const authResponseSchema = z.object({
    token: z.string().min(1),
    user: authUserSchema,
});

export type SignUpDto = z.infer<typeof signUpSchema>;
export type SignInDto = z.infer<typeof signInSchema>;
export type AuthUserDto = z.infer<typeof authUserSchema>;
export type AuthResponseDto = z.infer<typeof authResponseSchema>;
