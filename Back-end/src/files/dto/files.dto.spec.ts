import { shareFileSchema } from './share-file.dto';
import { shareInfoSchema } from './share-info.dto';
import { uploadResultSchema } from './upload-result.dto';

const FILE_ID = '3f1c0d6e-74b4-427a-8239-0ab3dc3a31d2';

describe('files DTO', () => {
    describe('shareFileSchema', () => {
        const valid = {
            id: FILE_ID,
            name: 'rapport annuel.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 1024,
            uploadedAt: '2026-01-01T00:00:00.000Z',
            expiresAt: '2099-01-01T00:00:00.000Z',
            status: 'active' as const,
            hasPassword: false,
            shareToken: `${FILE_ID}.signature`,
        };

        it('accepte la forme renvoyée par « Mon espace »', () => {
            expect(shareFileSchema.parse(valid)).toEqual(valid);
        });

        it('refuse un sizeBytes resté en BigInt', () => {
            // Garde-fou : Prisma renvoie un BigInt, la sérialisation JSON casse.
            expect(
                shareFileSchema.safeParse({ ...valid, sizeBytes: 1024n }).success,
            ).toBe(false);
        });

        it('refuse une date non sérialisée en ISO', () => {
            expect(
                shareFileSchema.safeParse({
                    ...valid,
                    expiresAt: new Date('2099-01-01T00:00:00.000Z'),
                }).success,
            ).toBe(false);
        });

        it('refuse un statut inconnu', () => {
            expect(
                shareFileSchema.safeParse({ ...valid, status: 'pending' })
                    .success,
            ).toBe(false);
        });
    });

    describe('shareInfoSchema', () => {
        const valid = {
            name: 'rapport annuel.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 1024,
            expiresAt: '2099-01-01T00:00:00.000Z',
            expired: false,
            requiresPassword: true,
        };

        it('accepte la forme de la page de partage', () => {
            expect(shareInfoSchema.parse(valid)).toEqual(valid);
        });

        it('exige le type MIME (affiché par la page de partage)', () => {
            const { mimeType, ...withoutMimeType } = valid;
            void mimeType;

            expect(shareInfoSchema.safeParse(withoutMimeType).success).toBe(
                false,
            );
        });
    });

    describe('uploadResultSchema', () => {
        it('accepte un lien de partage absolu', () => {
            const result = {
                shareToken: `${FILE_ID}.signature`,
                shareUrl: `http://localhost:5173/share/${FILE_ID}.signature`,
                expiresAt: '2099-01-01T00:00:00.000Z',
            };

            expect(uploadResultSchema.parse(result)).toEqual(result);
        });

        it('refuse un lien relatif (APP_URL mal configurée)', () => {
            expect(
                uploadResultSchema.safeParse({
                    shareToken: 'jeton',
                    shareUrl: '/share/jeton',
                    expiresAt: '2099-01-01T00:00:00.000Z',
                }).success,
            ).toBe(false);
        });
    });
});
