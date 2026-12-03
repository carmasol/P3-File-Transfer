import { S3Disk } from '@nestjs/storage';

import { createStorageOptions } from './storage.config';
import {
    createConfigMock,
    defaultTestEnv,
} from '../../test/helpers/config.mock';

const STORAGE_ENV = defaultTestEnv({
    S3_ENDPOINT: 'http://localhost:9000',
    S3_BUCKET: 'datashare',
    AWS_ACCESS_KEY_ID: 'cle-acces',
    AWS_SECRET_ACCESS_KEY: 'cle-secrete',
});

describe('createStorageOptions', () => {
    it('expose un disque « files » unique par défaut', () => {
        const config = createConfigMock(STORAGE_ENV);

        const options = createStorageOptions(config);

        expect(options.default).toBe('files');
        expect(options.disks?.files).toBeInstanceOf(S3Disk);
    });

    it('lit les identifiants S3 dans la configuration', () => {
        const config = createConfigMock(STORAGE_ENV);

        createStorageOptions(config);

        expect(config.getOrThrow).toHaveBeenCalledWith('S3_ENDPOINT');
        expect(config.getOrThrow).toHaveBeenCalledWith('S3_BUCKET');
        expect(config.getOrThrow).toHaveBeenCalledWith('AWS_ACCESS_KEY_ID');
        expect(config.getOrThrow).toHaveBeenCalledWith('AWS_SECRET_ACCESS_KEY');
        expect(config.get).toHaveBeenCalledWith('S3_REGION');
    });

    it('échoue au démarrage si un identifiant manque', () => {
        const { AWS_SECRET_ACCESS_KEY, ...incomplete } = STORAGE_ENV;
        void AWS_SECRET_ACCESS_KEY;

        expect(() => createStorageOptions(createConfigMock(incomplete))).toThrow(
            /AWS_SECRET_ACCESS_KEY/,
        );
    });
});
