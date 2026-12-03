import { anonymizeIp } from './ip.util';

const SECRET = 'test-share-secret-at-least-32-characters';

describe('anonymizeIp', () => {
    it('renvoie null sans adresse', () => {
        expect(anonymizeIp(undefined, SECRET)).toBeNull();
        expect(anonymizeIp(null, SECRET)).toBeNull();
        expect(anonymizeIp('', SECRET)).toBeNull();
    });

    it('est déterministe pour une même IP et un même secret', () => {
        const first = anonymizeIp('203.0.113.7', SECRET);

        expect(first).toBe(anonymizeIp('203.0.113.7', SECRET));
        expect(first).not.toBe(anonymizeIp('203.0.113.8', SECRET));
    });

    it('produit un HMAC-SHA256 tronqué à 32 caractères hexadécimaux', () => {
        expect(anonymizeIp('203.0.113.7', SECRET)).toMatch(/^[0-9a-f]{32}$/);
    });

    it('ne permet pas de recalculer l’IP sans le secret', () => {
        expect(anonymizeIp('203.0.113.7', `${SECRET}-autre`)).not.toBe(
            anonymizeIp('203.0.113.7', SECRET),
        );
    });

    it('ne laisse jamais l’IP en clair', () => {
        expect(anonymizeIp('203.0.113.7', SECRET)).not.toContain('203.0.113');
    });
});
