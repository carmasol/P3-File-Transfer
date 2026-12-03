import { PrismaService } from './prisma.service';
import {
    createConfigMock,
    defaultTestEnv,
} from '../../test/helpers/config.mock';

function buildService(): PrismaService {
    return new PrismaService(createConfigMock(defaultTestEnv()));
}

describe('PrismaService', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('exige DATABASE_URL au démarrage', () => {
        expect(() => new PrismaService(createConfigMock({}))).toThrow(
            /DATABASE_URL/,
        );
    });

    it('ouvre la connexion à l’initialisation du module', async () => {
        const service = buildService();
        const connect = jest
            .spyOn(service, '$connect')
            .mockResolvedValue(undefined);

        await service.onModuleInit();

        expect(connect).toHaveBeenCalledTimes(1);
    });

    it('ferme la connexion à l’arrêt du module', async () => {
        const service = buildService();
        const disconnect = jest
            .spyOn(service, '$disconnect')
            .mockResolvedValue(undefined);

        await service.onModuleDestroy();

        expect(disconnect).toHaveBeenCalledTimes(1);
    });
});
