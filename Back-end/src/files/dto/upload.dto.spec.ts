import {
    MAX_EXPIRY_DAYS,
    MAX_PASSWORD_LENGTH,
    MIN_PASSWORD_LENGTH,
} from '../upload-rules';
import { DEFAULT_EXPIRY_DAYS, uploadFieldsSchema } from './upload.dto';

describe('uploadFieldsSchema', () => {
    describe('expiresInDays', () => {
        it('applique 7 jours quand le champ est absent ou vide', () => {
            expect(uploadFieldsSchema.parse({}).expiresInDays).toBe(
                DEFAULT_EXPIRY_DAYS,
            );
            expect(
                uploadFieldsSchema.parse({ expiresInDays: '' }).expiresInDays,
            ).toBe(DEFAULT_EXPIRY_DAYS);
        });

        it('convertit la chaîne multipart en nombre', () => {
            expect(uploadFieldsSchema.parse({ expiresInDays: '3' })).toEqual({
                expiresInDays: 3,
            });
            // Un formulaire JSON enverrait directement un nombre.
            expect(
                uploadFieldsSchema.parse({ expiresInDays: 5 }).expiresInDays,
            ).toBe(5);
        });

        it('accepte les bornes 1 et MAX_EXPIRY_DAYS', () => {
            expect(
                uploadFieldsSchema.parse({ expiresInDays: '1' }).expiresInDays,
            ).toBe(1);
            expect(
                uploadFieldsSchema.parse({
                    expiresInDays: String(MAX_EXPIRY_DAYS),
                }).expiresInDays,
            ).toBe(MAX_EXPIRY_DAYS);
        });

        it.each(['0', '-1', '8', '3.5', 'abc', ' '])(
            'refuse la valeur %p',
            (value) => {
                const result = uploadFieldsSchema.safeParse({
                    expiresInDays: value,
                });

                expect(result.success).toBe(false);
                expect(result.error?.issues[0].path).toEqual([
                    'expiresInDays',
                ]);
            },
        );

        it('refuse un type inattendu (objet, booléen, tableau)', () => {
            expect(
                uploadFieldsSchema.safeParse({ expiresInDays: {} }).success,
            ).toBe(false);
            expect(
                uploadFieldsSchema.safeParse({ expiresInDays: true }).success,
            ).toBe(false);
            expect(
                uploadFieldsSchema.safeParse({ expiresInDays: ['3'] }).success,
            ).toBe(false);
        });
    });

    describe('password', () => {
        it('laisse le mot de passe absent ou vide à undefined', () => {
            expect(uploadFieldsSchema.parse({}).password).toBeUndefined();
            expect(
                uploadFieldsSchema.parse({ password: '' }).password,
            ).toBeUndefined();
        });

        it('accepte un mot de passe entre MIN et MAX caractères', () => {
            const password = 'a'.repeat(MIN_PASSWORD_LENGTH);
            expect(uploadFieldsSchema.parse({ password }).password).toBe(
                password,
            );

            const long = 'a'.repeat(MAX_PASSWORD_LENGTH);
            expect(uploadFieldsSchema.parse({ password: long }).password).toBe(
                long,
            );
        });

        it('refuse un mot de passe trop court', () => {
            expect(
                uploadFieldsSchema.safeParse({
                    password: 'a'.repeat(MIN_PASSWORD_LENGTH - 1),
                }).success,
            ).toBe(false);
        });

        it('refuse un mot de passe trop long', () => {
            expect(
                uploadFieldsSchema.safeParse({
                    password: 'a'.repeat(MAX_PASSWORD_LENGTH + 1),
                }).success,
            ).toBe(false);
        });

        it('refuse un mot de passe d’un autre type', () => {
            expect(
                uploadFieldsSchema.safeParse({ password: 1234 }).success,
            ).toBe(false);
        });
    });
});
