import { Test } from '@nestjs/testing';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import type { AuthUser } from './auth.types';

describe('AuthController', () => {
    let controller: AuthController;
    let service: { register: jest.Mock; login: jest.Mock };

    beforeEach(async () => {
        service = { register: jest.fn(), login: jest.fn() };

        const moduleRef = await Test.createTestingModule({
            controllers: [AuthController],
            providers: [{ provide: AuthService, useValue: service }],
        }).compile();

        controller = moduleRef.get(AuthController);
    });

    it('délègue l’inscription au service', async () => {
        const expected = {
            token: 'jwt',
            user: { id: 'u1', email: 'alice@example.com' },
        };
        service.register.mockResolvedValue(expected);

        await expect(
            controller.register({
                email: 'alice@example.com',
                password: 'mot-de-passe',
            }),
        ).resolves.toBe(expected);
        expect(service.register).toHaveBeenCalledWith(
            'alice@example.com',
            'mot-de-passe',
        );
    });

    it('délègue la connexion au service', async () => {
        service.login.mockResolvedValue({
            token: 'jwt',
            user: { id: 'u1', email: 'alice@example.com' },
        });

        await controller.login({
            email: 'alice@example.com',
            password: 'mot-de-passe',
        });

        expect(service.login).toHaveBeenCalledWith(
            'alice@example.com',
            'mot-de-passe',
        );
    });

    it('renvoie l’utilisateur courant tel que le guard l’a chargé', () => {
        const user: AuthUser = { id: 'u1', email: 'alice@example.com' };

        expect(controller.me(user)).toBe(user);
    });
});
