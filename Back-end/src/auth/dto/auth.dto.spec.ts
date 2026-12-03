import {
    authResponseSchema,
    authUserSchema,
    signInSchema,
    signUpSchema,
} from './auth.dto';

const USER_ID = '11111111-1111-4111-8111-111111111111';

describe('auth DTO', () => {
    describe('signInSchema', () => {
        it('normalise l’email (espaces retirés, minuscules)', () => {
            const parsed = signInSchema.parse({
                email: '  Alice@Example.COM ',
                password: 'secret',
            });

            expect(parsed.email).toBe('alice@example.com');
        });

        it('refuse un email mal formé', () => {
            expect(
                signInSchema.safeParse({
                    email: 'pas-un-email',
                    password: 'x',
                }).success,
            ).toBe(false);
        });

        it('accepte un mot de passe non vide, sans règle de longueur', () => {
            expect(
                signInSchema.safeParse({
                    email: 'alice@example.com',
                    password: 'x',
                }).success,
            ).toBe(true);
            expect(
                signInSchema.safeParse({
                    email: 'alice@example.com',
                    password: '',
                }).success,
            ).toBe(false);
        });
    });

    describe('signUpSchema', () => {
        it('exige 8 caractères au moins', () => {
            expect(
                signUpSchema.safeParse({
                    email: 'alice@example.com',
                    password: '1234567',
                }).success,
            ).toBe(false);
            expect(
                signUpSchema.safeParse({
                    email: 'alice@example.com',
                    password: '12345678',
                }).success,
            ).toBe(true);
        });

        it('plafonne le mot de passe à 128 caractères', () => {
            expect(
                signUpSchema.safeParse({
                    email: 'alice@example.com',
                    password: 'x'.repeat(129),
                }).success,
            ).toBe(false);
        });
    });

    describe('authUserSchema', () => {
        it('accepte l’utilisateur exposé par l’API', () => {
            expect(
                authUserSchema.parse({ id: USER_ID, email: 'alice@example.com' }),
            ).toEqual({ id: USER_ID, email: 'alice@example.com' });
        });

        it('refuse un identifiant qui n’est pas un UUID', () => {
            expect(
                authUserSchema.safeParse({ id: 'u1', email: 'alice@example.com' })
                    .success,
            ).toBe(false);
        });

        it('refuse une adresse email invalide', () => {
            expect(
                authUserSchema.safeParse({ id: USER_ID, email: 'pas-un-email' })
                    .success,
            ).toBe(false);
        });
    });

    describe('authResponseSchema', () => {
        it('décrit la réponse de register et login', () => {
            expect(
                authResponseSchema.parse({
                    token: 'jwt-de-test',
                    user: { id: USER_ID, email: 'alice@example.com' },
                }),
            ).toEqual({
                token: 'jwt-de-test',
                user: { id: USER_ID, email: 'alice@example.com' },
            });
        });

        it('refuse un jeton vide', () => {
            expect(
                authResponseSchema.safeParse({
                    token: '',
                    user: { id: USER_ID, email: 'alice@example.com' },
                }).success,
            ).toBe(false);
        });
    });
});
