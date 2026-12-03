import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { StoredUpload } from '@nestjs/storage';
import type { Request, Response } from 'express';

import { FilesController } from './files.controller';
import { FilesService } from './files.service';
import type { AuthUser } from '../auth/auth.types';
import { FILE_ID } from '../../test/factories/file.factory';

const USER: AuthUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'alice@example.com',
};

const UPLOAD: StoredUpload = {
    fieldname: 'file',
    originalname: 'rapport.pdf',
    encoding: '7bit',
    mimetype: 'application/pdf',
    size: 1024,
    key: 'files/abc.pdf',
    contentType: 'application/pdf',
};

describe('FilesController', () => {
    let controller: FilesController;
    let service: {
        create: jest.Mock;
        listMine: jest.Mock;
        shareInfo: jest.Mock;
        download: jest.Mock;
        remove: jest.Mock;
    };

    beforeEach(async () => {
        service = {
            create: jest.fn(),
            listMine: jest.fn(),
            shareInfo: jest.fn(),
            download: jest.fn(),
            remove: jest.fn(),
        };

        const moduleRef = await Test.createTestingModule({
            controllers: [FilesController],
            providers: [{ provide: FilesService, useValue: service }],
        }).compile();

        controller = moduleRef.get(FilesController);
    });

    it('refuse un envoi sans fichier', () => {
        expect(() => controller.upload(USER, undefined, {})).toThrow(
            BadRequestException,
        );
        expect(service.create).not.toHaveBeenCalled();
    });

    it('transmet le fichier stocké et les champs du formulaire', async () => {
        service.create.mockResolvedValue({ shareToken: 'jeton' });

        await controller.upload(USER, UPLOAD, { expiresInDays: '3' });

        expect(service.create).toHaveBeenCalledWith(USER, UPLOAD, {
            expiresInDays: '3',
        });
    });

    it('liste les fichiers de l’utilisateur courant', async () => {
        service.listMine.mockResolvedValue([]);

        await expect(controller.listMine(USER)).resolves.toEqual([]);
        expect(service.listMine).toHaveBeenCalledWith(USER.id);
    });

    it('expose les métadonnées d’un partage', async () => {
        service.shareInfo.mockResolvedValue({ name: 'rapport.pdf' });

        await controller.shareInfo('jeton');

        expect(service.shareInfo).toHaveBeenCalledWith('jeton');
    });

    it('transmet le mot de passe du téléchargement au service', async () => {
        const req = {} as Request;
        const res = {} as Response;
        service.download.mockResolvedValue(undefined);

        await controller.download('jeton', 'secret', req, res);

        expect(service.download).toHaveBeenCalledWith('jeton', 'secret', req, res);
    });

    it('supprime le fichier de l’utilisateur courant', async () => {
        service.remove.mockResolvedValue(undefined);

        await controller.remove(USER, FILE_ID);

        expect(service.remove).toHaveBeenCalledWith(USER.id, FILE_ID);
    });
});
