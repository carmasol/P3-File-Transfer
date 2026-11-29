import type { ConfigService } from '@nestjs/config';

import { ShareTokenService } from './share-token.service';

const FILE_ID = '3f1c0d6e-74b4-427a-8239-0ab3dc3a31d2';
const SECRET = 'test-share-secret-at-least-32-characters';

function buildService(): ShareTokenService {
    return new ShareTokenService({
        getOrThrow: (key: string) => {
            if (key !== 'SHARE_SECRET') {
                throw new Error(`clé inattendue: ${key}`);
            }
            return SECRET;
        },
    } as unknown as ConfigService);
}

describe('ShareTokenService', () => {
    const service = buildService();

    it('génère un jeton déterministe vérifiable', () => {
        const token = service.create(FILE_ID);

        expect(token.startsWith(`${FILE_ID}.`)).toBe(true);
        expect(service.create(FILE_ID)).toBe(token);
        expect(service.verify(token)).toBe(FILE_ID);
    });

    it('rejette un jeton forgé ou mal formé', () => {
        const token = service.create(FILE_ID);

        expect(service.verify(`${token}x`)).toBeNull();
        expect(service.verify(token.replace(FILE_ID, 'not-a-uuid'))).toBeNull();
        expect(service.verify(FILE_ID)).toBeNull();
        expect(service.verify('')).toBeNull();
    });

    it('stocke un hash différent du jeton', () => {
        const token = service.create(FILE_ID);
        const hash = service.hash(token);

        expect(hash).not.toBe(token);
        expect(hash).toMatch(/^[0-9a-f]{64}$/);
    });
});
