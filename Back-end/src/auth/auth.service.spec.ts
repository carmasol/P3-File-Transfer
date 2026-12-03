import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';

import { AuthService } from './auth.service';
import { createPrismaMock, uniqueViolation, type PrismaMock } from '../../test/mocks/prisma.mock';
import { USER_ID, userRow } from '../../test/factories/user.factory';

const EMAIL = 'alice@example.com';
const PASSWORD = 'mot-de-passe-solide';

describe('AuthService', () => {
    let prisma: PrismaMock;
    let hasher: PasswordHasher;
    let tokens: DeepMockProxy<TokenService>;
    let service: AuthService;

    beforeEach(() => {
        prisma = createPrismaMock();
        // Coût réduit : on teste le comportement, pas la robustesse de scrypt.
        hasher = new PasswordHasher({ logN: 10 });
        tokens = mockDeep<TokenService>();
        tokens.issue.mockResolvedValue({
            accessToken: 'jwt-de-test',
            expiresIn: 3600,
        } as never);

        service = new AuthService(prisma, hasher, tokens);
    });

    describe('register', () => {
        it('crée le compte avec un hash (jamais le mot de passe) et renvoie un jeton', async () => {
            prisma.user.findUnique.mockResolvedValue(null);
            prisma.user.create.mockResolvedValue(
                userRow({ passwordHash: 'hash-produit-par-le-service' }) as never,
            );

            const result = await service.register(EMAIL, PASSWORD);

            expect(prisma.user.findUnique).toHaveBeenCalledWith({
                where: { email: EMAIL },
                select: { id: true },
            });

            const { data } = prisma.user.create.mock.calls[0][0] as unknown as {
                data: { email: string; passwordHash: string };
            };
            expect(data.email).toBe(EMAIL);
            expect(data.passwordHash).not.toBe(PASSWORD);
            expect(await hasher.verify(PASSWORD, data.passwordHash)).toBe(true);

            expect(tokens.issue).toHaveBeenCalledWith(USER_ID, {
                method: 'password',
                claims: { amr: ['pwd'] },
            });
            expect(result).toEqual({
                token: 'jwt-de-test',
                user: { id: USER_ID, email: EMAIL },
            });
        });

        it('refuse un email déjà utilisé sans rien insérer', async () => {
            prisma.user.findUnique.mockResolvedValue({ id: USER_ID } as never);

            await expect(service.register(EMAIL, PASSWORD)).rejects.toBeInstanceOf(
                ConflictException,
            );
            expect(prisma.user.create).not.toHaveBeenCalled();
        });

        it('traduit la course entre deux inscriptions (P2002) en 409', async () => {
            prisma.user.findUnique.mockResolvedValue(null);
            prisma.user.create.mockRejectedValue(uniqueViolation());

            await expect(service.register(EMAIL, PASSWORD)).rejects.toBeInstanceOf(
                ConflictException,
            );
        });

        it('laisse remonter les autres erreurs Prisma', async () => {
            const boom = new Error('connexion perdue');
            prisma.user.findUnique.mockResolvedValue(null);
            prisma.user.create.mockRejectedValue(boom);

            await expect(service.register(EMAIL, PASSWORD)).rejects.toBe(boom);
        });
    });

    describe('login', () => {
        it('répond 401 pour un compte inconnu, en vérifiant quand même un hash factice', async () => {
            const verify = jest.spyOn(hasher, 'verify');
            prisma.user.findUnique.mockResolvedValue(null);

            await expect(service.login(EMAIL, PASSWORD)).rejects.toBeInstanceOf(
                UnauthorizedException,
            );
            // Temps de réponse constant : l'email inconnu ne se distingue pas.
            expect(verify).toHaveBeenCalledWith(PASSWORD, undefined);
        });

        it('répond 401 quand le mot de passe ne correspond pas', async () => {
            prisma.user.findUnique.mockResolvedValue(
                userRow({ passwordHash: await hasher.hash('autre-mot-de-passe') }),
            );

            await expect(service.login(EMAIL, PASSWORD)).rejects.toBeInstanceOf(
                UnauthorizedException,
            );
            expect(prisma.user.update).not.toHaveBeenCalled();
        });

        it('renvoie un jeton pour des identifiants valides', async () => {
            prisma.user.findUnique.mockResolvedValue(
                userRow({ passwordHash: await hasher.hash(PASSWORD) }),
            );

            const result = await service.login(EMAIL, PASSWORD);

            expect(result.token).toBe('jwt-de-test');
            expect(result.user).toEqual({ id: USER_ID, email: EMAIL });
        });

        it('réécrit le hash quand ses paramètres ont évolué', async () => {
            const oldHash = await hasher.hash(PASSWORD);
            prisma.user.findUnique.mockResolvedValue(
                userRow({ passwordHash: oldHash }),
            );
            jest.spyOn(hasher, 'needsRehash').mockReturnValue(true);

            await service.login(EMAIL, PASSWORD);

            expect(prisma.user.update).toHaveBeenCalledTimes(1);
            const { data } = prisma.user.update.mock.calls[0][0] as unknown as {
                data: { passwordHash: string };
            };
            expect(data.passwordHash).not.toBe(oldHash);
            expect(await hasher.verify(PASSWORD, data.passwordHash)).toBe(true);
        });

        it('ne touche pas au hash quand il est à jour', async () => {
            prisma.user.findUnique.mockResolvedValue(
                userRow({ passwordHash: await hasher.hash(PASSWORD) }),
            );
            jest.spyOn(hasher, 'needsRehash').mockReturnValue(false);

            await service.login(EMAIL, PASSWORD);

            expect(prisma.user.update).not.toHaveBeenCalled();
        });
    });
});
