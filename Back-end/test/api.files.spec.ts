import { PasswordHasher } from '@nestjs/authentication';

import { ShareTokenService } from '../src/files/share-token.service';
import {
    FileStatus,
    type File as FileRow,
} from '../src/generated/prisma/client';
import {
    createTestApp,
    signInTestUser,
    TEST_ENV,
    type TestContext,
} from './helpers/testing-module';
import { createConfigMock } from './helpers/config.mock';
import { FILE_ID, fileRow } from './factories/file.factory';

describe('API — fichiers et partages (e2e)', () => {
    let ctx: TestContext;
    let shareTokens: ShareTokenService;
    let hasher: PasswordHasher;
    let token: string;
    let shareToken: string;

    beforeAll(async () => {
        ctx = await createTestApp();
        hasher = new PasswordHasher({ logN: 10 });
        // Même secret que l'application : le jeton est recalculable côté test.
        shareTokens = new ShareTokenService(
            createConfigMock({ SHARE_SECRET: TEST_ENV.SHARE_SECRET }),
        );
        shareToken = shareTokens.create(FILE_ID);
    });

    afterAll(async () => {
        await ctx.app.close();
    });

    beforeEach(async () => {
        token = await signInTestUser(ctx);
        ctx.disk.clear();
    });

    describe('« Mon espace »', () => {
        it('refuse la liste sans jeton (401)', async () => {
            await ctx.http().get('/files/mine').expect(401);
        });

        it('renvoie les fichiers de l’utilisateur avec leur lien (200)', async () => {
            ctx.prisma.file.findMany.mockResolvedValue([fileRow()] as never);

            const response = await ctx
                .http()
                .get('/files/mine')
                .set('Authorization', `Bearer ${token}`)
                .expect(200);

            expect(response.body).toEqual([
                {
                    id: FILE_ID,
                    name: 'rapport annuel.pdf',
                    mimeType: 'application/pdf',
                    sizeBytes: 1024,
                    uploadedAt: '2026-01-01T00:00:00.000Z',
                    expiresAt: '2099-01-01T00:00:00.000Z',
                    status: 'active',
                    hasPassword: false,
                    shareToken: shareToken,
                },
            ]);
        });

        it('supprime un fichier (204) et son objet stocké', async () => {
            ctx.prisma.file.findFirst.mockResolvedValue({
                id: FILE_ID,
                storageKey: 'files/abc.pdf',
            } as never);

            await ctx
                .http()
                .delete(`/files/${FILE_ID}`)
                .set('Authorization', `Bearer ${token}`)
                .expect(204);

            expect(ctx.prisma.file.delete).toHaveBeenCalledWith({
                where: { id: FILE_ID },
            });
            expect(ctx.prisma.file.delete).toHaveBeenCalledTimes(1);
        });

        it('refuse un identifiant invalide (404) sans requête SQL', async () => {
            await ctx
                .http()
                .delete('/files/pas-un-uuid')
                .set('Authorization', `Bearer ${token}`)
                .expect(404);

            expect(ctx.prisma.file.findFirst).not.toHaveBeenCalled();
        });

        it('refuse le fichier d’un autre utilisateur (404)', async () => {
            ctx.prisma.file.findFirst.mockResolvedValue(null);

            await ctx
                .http()
                .delete(`/files/${FILE_ID}`)
                .set('Authorization', `Bearer ${token}`)
                .expect(404);

            expect(ctx.prisma.file.delete).not.toHaveBeenCalled();
        });
    });

    describe('envoi', () => {
        it('refuse un envoi sans fichier (400)', async () => {
            await ctx
                .http()
                .post('/files')
                .set('Authorization', `Bearer ${token}`)
                .expect(400);
        });

        it('refuse une extension interdite (400) sans rien écrire', async () => {
            await ctx
                .http()
                .post('/files')
                .set('Authorization', `Bearer ${token}`)
                .attach('file', Buffer.from('MZ'), {
                    filename: 'virus.exe',
                    contentType: 'application/octet-stream',
                })
                .expect(400);

            expect(ctx.prisma.file.create).not.toHaveBeenCalled();
            // Le fileFilter refuse avant que multer n'écrive sur le disque.
            expect(ctx.disk.keys()).toEqual([]);
        });

        it('refuse une durée de conservation hors bornes (400) et nettoie le fichier', async () => {
            await ctx
                .http()
                .post('/files')
                .set('Authorization', `Bearer ${token}`)
                .field('expiresInDays', '0')
                .attach('file', Buffer.from('contenu'), {
                    filename: 'note.txt',
                    contentType: 'text/plain',
                })
                .expect(400);

            expect(ctx.prisma.file.create).not.toHaveBeenCalled();
            // Le fichier a été écrit par multer, puis supprimé par le service.
            expect(ctx.disk.keys()).toEqual([]);
        });

        it('refuse un mot de passe de partage trop court (400)', async () => {
            await ctx
                .http()
                .post('/files')
                .set('Authorization', `Bearer ${token}`)
                .field('password', 'abc')
                .attach('file', Buffer.from('contenu'), {
                    filename: 'note.txt',
                    contentType: 'text/plain',
                })
                .expect(400);

            expect(ctx.prisma.file.create).not.toHaveBeenCalled();
            expect(ctx.disk.keys()).toEqual([]);
        });

        it('stocke le fichier et renvoie son lien de partage (201)', async () => {
            ctx.prisma.file.create.mockResolvedValue(fileRow() as never);

            const response = await ctx
                .http()
                .post('/files')
                .set('Authorization', `Bearer ${token}`)
                .field('expiresInDays', '3')
                .attach('file', Buffer.from('contenu du fichier'), {
                    filename: 'note.txt',
                    contentType: 'text/plain',
                })
                .expect(201);

            expect(response.body.shareToken).toEqual(expect.any(String));
            expect(response.body.shareToken).toContain('.');
            expect(response.body.shareUrl).toBe(
                `${TEST_ENV.APP_URL}/share/${response.body.shareToken}`,
            );
            // L'objet est bien écrit sur le disque avant l'enregistrement.
            expect(ctx.disk.keys()).toHaveLength(1);
            expect(ctx.prisma.file.create).toHaveBeenCalledTimes(1);
        });
    });

    describe('partage public', () => {
        function mockSharedFile(overrides: Partial<FileRow> = {}): void {
            ctx.prisma.file.findUnique.mockResolvedValue(
                fileRow({
                    storageKey: 'files/abc.pdf',
                    shareTokenHash: shareTokens.hash(shareToken),
                    ...overrides,
                }) as never,
            );
        }

        it('expose les métadonnées d’un partage valide (200)', async () => {
            mockSharedFile();

            const response = await ctx
                .http()
                .get(`/files/share/${shareToken}`)
                .expect(200);

            expect(response.body).toEqual({
                name: 'rapport annuel.pdf',
                mimeType: 'application/pdf',
                sizeBytes: 1024,
                expiresAt: '2099-01-01T00:00:00.000Z',
                expired: false,
                requiresPassword: false,
            });
        });

        it('renvoie 404 pour un jeton inconnu', async () => {
            await ctx
                .http()
                .get('/files/share/inconnu.signature')
                .expect(404);
        });

        it('renvoie 404 pour un fichier supprimé', async () => {
            mockSharedFile({ status: FileStatus.DELETED });

            await ctx.http().get(`/files/share/${shareToken}`).expect(404);
        });

        it('télécharge le fichier en pièce jointe (200)', async () => {
            await ctx.disk.put('files/abc.pdf', Buffer.from('%PDF-1.4 demo'), {
                contentType: 'application/pdf',
            });
            mockSharedFile();

            const response = await ctx
                .http()
                .post(`/files/share/${shareToken}/download`)
                .expect(200);

            expect(response.headers['content-type']).toContain(
                'application/pdf',
            );
            expect(response.headers['content-disposition']).toContain(
                'attachment',
            );
            expect(response.headers['x-content-type-options']).toBe('nosniff');
            expect(response.body.toString()).toBe('%PDF-1.4 demo');

            expect(ctx.prisma.downloadHistory.create).toHaveBeenCalledTimes(1);
            const [call] = ctx.prisma.downloadHistory.create.mock.calls;
            expect(call[0]).toMatchObject({
                data: { fileId: FILE_ID, status: 'SUCCESS' },
            });
        });

        it('refuse un mot de passe absent ou faux (401)', async () => {
            mockSharedFile({
                accessPasswordHash: await hasher.hash('bon-mot-de-passe'),
            });

            await ctx
                .http()
                .post(`/files/share/${shareToken}/download`)
                .expect(401);

            await ctx
                .http()
                .post(`/files/share/${shareToken}/download`)
                .set('X-File-Password', 'mauvais')
                .expect(401);
        });

        it('renvoie 410 pour un lien expiré', async () => {
            mockSharedFile({ expiresAt: new Date(Date.now() - 60_000) });

            await ctx
                .http()
                .post(`/files/share/${shareToken}/download`)
                .expect(410);
        });
    });
});
