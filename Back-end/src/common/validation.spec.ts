import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

import { parseDto } from './validation';

/** Corps d'erreur renvoyé par `BadRequestException`. */
type ErrorBody = { message: string[]; error: string; statusCode: number };

function errorBody(schema: z.ZodType, value: unknown): ErrorBody {
    try {
        parseDto(schema, value);
    } catch (error) {
        if (error instanceof BadRequestException) {
            return error.getResponse() as ErrorBody;
        }
        throw error;
    }
    throw new Error('parseDto aurait dû échouer');
}

describe('parseDto', () => {
    it('renvoie la valeur produite par le schéma (coercion comprise)', () => {
        const schema = z.object({ expiresInDays: z.coerce.number() });

        expect(parseDto(schema, { expiresInDays: '3' })).toEqual({
            expiresInDays: 3,
        });
    });

    it('lève un 400 au format du pipe, avec le chemin en préfixe', () => {
        const schema = z.object({
            expiresInDays: z.number().min(1, 'Durée trop courte.'),
        });

        expect(errorBody(schema, { expiresInDays: 0 })).toEqual({
            statusCode: 400,
            message: ['expiresInDays: Durée trop courte.'],
            error: 'Bad Request',
        });
    });

    it('préfixe aussi un chemin imbriqué', () => {
        const schema = z.object({
            partage: z.object({ jours: z.number().min(1, 'Durée trop courte.') }),
        });

        expect(errorBody(schema, { partage: { jours: 0 } }).message).toEqual([
            'partage.jours: Durée trop courte.',
        ]);
    });

    it('laisse le message sans préfixe quand l’erreur ne vise aucun champ', () => {
        const schema = z
            .object({})
            .refine(() => false, { message: 'Objet invalide.' });

        expect(errorBody(schema, {}).message).toEqual(['Objet invalide.']);
    });

    it('refuse une valeur qui n’est pas du tout un objet', () => {
        const schema = z.object({ expiresInDays: z.number() });

        expect(
            errorBody(schema, undefined).message[0],
        ).toEqual(expect.any(String));
    });
});
