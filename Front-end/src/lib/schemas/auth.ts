/**
 * Règles de validation de l'authentification (Zod).
 *
 * Ces schémas sont la source de vérité côté front : ils reflètent exactement
 * les contraintes imposées par le back-end (voir Back-end/src/auth/auth.schema.ts).
 *   - Email : format valide, normalisé (trim + minuscules) pour que
 *     l'unicité en base soit fiable.
 *   - Mot de passe : minimum 8 caractères.
 */
import { z } from 'zod'

/** Email normalisé (trim + minuscules) et validé. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'L’email est requis.')
  .pipe(z.email('Format d’email invalide.'))

/** Mot de passe : 8 caractères minimum (même règle que le back-end). */
export const passwordSchema = z
  .string()
  .min(8, 'Le mot de passe doit contenir au moins 8 caractères.')

/** Inscription : email, mot de passe et confirmation identique. */
export const signupSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((data) => data.password === data.confirm, {
    message: 'Les mots de passe ne correspondent pas.',
    path: ['confirm'],
  })

/** Connexion : email valide, mot de passe non vide (pas de règle de longueur). */
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Le mot de passe est requis.'),
})

export type SignupValues = z.infer<typeof signupSchema>
export type LoginValues = z.infer<typeof loginSchema>
export type FieldErrors = Partial<Record<'email' | 'password' | 'confirm', string>>

/** Convertit une erreur Zod en dictionnaire `champ -> premier message`. */
export function toFieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {}
  for (const issue of error.issues) {
    const field = issue.path[0]
    if (field === 'email' || field === 'password' || field === 'confirm') {
      errors[field] ??= issue.message
    }
  }
  return errors
}

/**
 * Rattache au mieux des messages de validation serveur (tableau NestJS) aux
 * champs du formulaire. Les messages non identifiables restent au niveau global.
 */
export function mapServerFieldErrors(messages: unknown): FieldErrors {
  const errors: FieldErrors = {}
  const list = Array.isArray(messages)
    ? messages
    : typeof messages === 'string'
      ? [messages]
      : []

  for (const raw of list) {
    if (typeof raw !== 'string') continue
    const value = raw.toLowerCase()

    if (value.includes('correspond') || value.includes('confirmation')) {
      errors.confirm ??= raw
    } else if (value.includes('email') || value.includes('courriel')) {
      errors.email ??= raw
    } else if (value.includes('mot de passe') || value.includes('password')) {
      errors.password ??= raw
    }
  }

  return errors
}
