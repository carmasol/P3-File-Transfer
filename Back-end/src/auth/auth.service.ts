import {
    ConflictException,
    Injectable,
    UnauthorizedException,
} from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';

import { PrismaService } from '../prisma/prisma.service';
import type { AuthResponseDto } from './dto/auth.dto';
import { authResponseSchema } from './dto/auth.dto';

const INVALID_CREDENTIALS = 'Email ou mot de passe incorrect.';

@Injectable()
export class AuthService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly passwordHasher: PasswordHasher,
        private readonly tokenService: TokenService,
    ) { }

    async register(email: string, password: string): Promise<AuthResponseDto> {
        const existing = await this.prisma.user.findUnique({
            where: { email },
            select: { id: true },
        });
        if (existing) {
            throw new ConflictException('Un compte existe déjà avec cet email.');
        }

        const passwordHash = await this.passwordHasher.hash(password);

        let user: { id: string; email: string; passwordHash: string };
        try {
            user = await this.prisma.user.create({
                data: { email, passwordHash },
                select: { id: true, email: true, passwordHash: true },
            });
        } catch (error) {
            // Course entre deux inscriptions simultanées : l'index unique tranche.
            if ((error as { code?: string }).code === 'P2002') {
                throw new ConflictException(
                    'Un compte existe déjà avec cet email.',
                );
            }
            throw error;
        }

        return this.issueToken(user);
    }

    async login(email: string, password: string): Promise<AuthResponseDto> {
        const user = await this.prisma.user.findUnique({
            where: { email },
        });

        // Sans compte connu, verify() vérifie un hash factice : le temps de
        // réponse ne révèle pas si l'email existe.
        const valid = await this.passwordHasher.verify(
            password,
            user?.passwordHash,
        );
        if (!valid || !user) {
            throw new UnauthorizedException(INVALID_CREDENTIALS);
        }

        if (this.passwordHasher.needsRehash(user.passwordHash)) {
            await this.prisma.user.update({
                where: { id: user.id },
                data: {
                    passwordHash: await this.passwordHasher.hash(password),
                },
            });
        }

        return this.issueToken(user);
    }

    private async issueToken(user: {
        id: string;
        email: string;
    }): Promise<AuthResponseDto> {
        const { accessToken } = await this.tokenService.issue(user.id, {
            method: 'password',
            claims: { amr: ['pwd'] },
        });

        return authResponseSchema.parse({
            token: accessToken,
            user: { id: user.id, email: user.email },
        });
    }
}
