import { DatabaseCheckController } from './database-check.controller';
import { createPrismaMock, type PrismaMock } from '../../test/mocks/prisma.mock';

describe('DatabaseCheckController', () => {
    let prisma: PrismaMock;
    let controller: DatabaseCheckController;

    beforeEach(() => {
        prisma = createPrismaMock();
        controller = new DatabaseCheckController(prisma);
    });

    it('renvoie l’état de la connexion et les compteurs', async () => {
        prisma.user.count.mockResolvedValue(3);
        prisma.file.count.mockResolvedValue(5);

        await expect(controller.check()).resolves.toEqual({
            status: 'connected',
            database: 'datashare_db',
            users: 3,
            files: 5,
        });
    });

    it('laisse remonter une base indisponible', async () => {
        prisma.user.count.mockRejectedValue(new Error('connexion refusée'));

        await expect(controller.check()).rejects.toThrow('connexion refusée');
    });
});
