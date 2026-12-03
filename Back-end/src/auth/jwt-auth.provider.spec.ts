import {
    AuthenticationRegistry,
    type JwtClaims,
} from '@nestjs/authentication';
import { mockDeep } from 'jest-mock-extended';

import { JwtAuth } from './jwt-auth.provider';
import { createPrismaMock, type PrismaMock } from '../../test/mocks/prisma.mock';
import { USER_ID, userRow } from '../../test/factories/user.factory';
import type { AuthUser } from './auth.types';

/** `validate()` est `protected` : on l'atteint par un accesseur typé, sans `any`. */
function validate(
    provider: JwtAuth,
    claims: JwtClaims,
): Promise<AuthUser | null> {
    return (
        provider as unknown as {
            validate(c: JwtClaims): Promise<AuthUser | null>;
        }
    ).validate(claims);
}

describe('JwtAuth', () => {
    let prisma: PrismaMock;
    let registry: ReturnType<typeof mockDeep<AuthenticationRegistry>>;
    let provider: JwtAuth;

    beforeEach(() => {
        prisma = createPrismaMock();
        registry = mockDeep<AuthenticationRegistry>();
        provider = new JwtAuth(prisma, registry);
    });

    it('s’enregistre auprès du registre d’authentification', () => {
        expect(registry.registerProvider).toHaveBeenCalledWith(provider);
    });

    it('rejette un jeton sans sujet', async () => {
        await expect(validate(provider, {} as JwtClaims)).resolves.toBeNull();
        expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('recharge l’utilisateur à partir du sujet du jeton', async () => {
        const { id, email } = userRow();
        prisma.user.findUnique.mockResolvedValue({ id, email } as never);

        await expect(
            validate(provider, { sub: USER_ID } as JwtClaims),
        ).resolves.toEqual({ id: USER_ID, email });

        expect(prisma.user.findUnique).toHaveBeenCalledWith({
            where: { id: USER_ID },
            select: { id: true, email: true },
        });
    });

    it('rejette un sujet qui ne correspond plus à aucun compte', async () => {
        prisma.user.findUnique.mockResolvedValue(null);

        await expect(
            validate(provider, { sub: USER_ID } as JwtClaims),
        ).resolves.toBeNull();
    });
});
