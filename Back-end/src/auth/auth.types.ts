/**
 * Utilisateur authentifié tel qu'exposé par l'API.
 * Le hash du mot de passe ne quitte jamais la couche Prisma.
 */
export interface AuthUser {
    id: string;
    email: string;
}

declare module '@nestjs/authentication' {
    interface AuthenticationTypes {
        user: AuthUser;
        /**
         * L'application n'émet que des access tokens (pas de refresh token) :
         * TokenService.issue() renvoie { accessToken, expiresIn }.
         */
        refreshTokens: false;
    }
}
