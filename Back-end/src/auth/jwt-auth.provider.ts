import { Injectable } from '@nestjs/common';
import {
    AuthenticationRegistry,
    JwtBearerProvider,
    type JwtClaims,
} from '@nestjs/authentication';

import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from './auth.types';

/**
 * Vérifie le jeton `Authorization: Bearer <jwt>` signé par TokenService
 * (options `accessToken` du module), puis recharge l'utilisateur en base.
 */
@Injectable()
export class JwtAuth extends JwtBearerProvider<AuthUser> {
    constructor(
        private readonly prisma: PrismaService,
        registry: AuthenticationRegistry,
    ) {
        super({ realm: 'datashare' });
        registry.registerProvider(this);
    }

    protected async validate(claims: JwtClaims): Promise<AuthUser | null> {
        if (!claims.sub) {
            return null;
        }

        return this.prisma.user.findUnique({
            where: { id: claims.sub },
            select: { id: true, email: true },
        });
    }
}
