import { InMemoryDisk } from '@nestjs/storage';

import { FilesCleanupService } from './files-cleanup.service';
import { FileStatus } from '../generated/prisma/client';
import {
    createPrismaMock,
    type PrismaMock,
} from '../../test/mocks/prisma.mock';

describe('FilesCleanupService', () => {
    let prisma: PrismaMock;
    let disk: InMemoryDisk;
    let service: FilesCleanupService;

    beforeEach(() => {
        prisma = createPrismaMock();
        disk = new InMemoryDisk();
        service = new FilesCleanupService(prisma, disk);
    });

    it('ne supprime rien quand aucun fichier n’est expiré', async () => {
        prisma.file.findMany.mockResolvedValue([] as never);

        await expect(service.purgeExpired()).resolves.toBe(0);

        expect(prisma.file.findMany).toHaveBeenCalledWith({
            where: {
                expiresAt: { lte: expect.any(Date) },
                status: { notIn: [FileStatus.DELETED, FileStatus.FAILED] },
            },
            select: { id: true, storageKey: true },
        });
        expect(disk.keys()).toEqual([]);
        expect(prisma.file.delete).not.toHaveBeenCalled();
    });

    it('supprime l’objet puis la ligne de chaque fichier expiré', async () => {
        prisma.file.findMany.mockResolvedValue([
            { id: 'a', storageKey: 'files/a.pdf' },
            { id: 'b', storageKey: 'files/b.pdf' },
        ] as never);
        await disk.put('files/a.pdf', Buffer.from('a'));
        await disk.put('files/b.pdf', Buffer.from('b'));

        await expect(service.purgeExpired()).resolves.toBe(2);

        expect(disk.keys()).toEqual([]);
        expect(prisma.file.delete).toHaveBeenNthCalledWith(1, {
            where: { id: 'a' },
        });
        expect(prisma.file.delete).toHaveBeenNthCalledWith(2, {
            where: { id: 'b' },
        });
    });

    it('conserve la ligne quand le stockage échoue et continue les autres', async () => {
        prisma.file.findMany.mockResolvedValue([
            { id: 'a', storageKey: 'files/a.pdf' },
            { id: 'b', storageKey: 'files/b.pdf' },
        ] as never);
        jest.spyOn(disk, 'delete').mockRejectedValueOnce(
            new Error('MinIO indisponible'),
        );

        await expect(service.purgeExpired()).resolves.toBe(1);

        // La ligne du fichier non supprimé reste pour le prochain passage.
        expect(prisma.file.delete).toHaveBeenCalledTimes(1);
        expect(prisma.file.delete).toHaveBeenCalledWith({
            where: { id: 'b' },
        });
    });

    it('ignore un passage qui démarre pendant le précédent', async () => {
        let release: (rows: unknown[]) => void = () => undefined;
        prisma.file.findMany.mockImplementation(
            (() =>
                new Promise((resolve) => {
                    release = resolve as (rows: unknown[]) => void;
                })) as never,
        );

        const first = service.purgeExpired();
        await expect(service.purgeExpired()).resolves.toBe(0);
        expect(prisma.file.findMany).toHaveBeenCalledTimes(1);

        release([]);
        await expect(first).resolves.toBe(0);
    });

    it('libère le verrou après un échec de la base', async () => {
        prisma.file.findMany.mockRejectedValue(new Error('base indisponible'));

        await expect(service.purgeExpired()).rejects.toThrow(
            'base indisponible',
        );

        prisma.file.findMany.mockResolvedValue([] as never);
        await expect(service.purgeExpired()).resolves.toBe(0);
    });

    it('déclenche la purge à chaque passage planifié', async () => {
        const purge = jest.spyOn(service, 'purgeExpired').mockResolvedValue(0);

        await service.handleCron();

        expect(purge).toHaveBeenCalledTimes(1);
    });
});
