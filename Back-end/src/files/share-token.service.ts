import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Jeton de partage déterministe : `<fileId>.<HMAC(fileId)>`.
 *
 * La base ne stocke que le SHA-256 du jeton (`File.shareTokenHash`), mais le
 * propriétaire doit pouvoir retrouver son lien dans « Mon espace ». Comme le
 * jeton se recalcule à partir de l'id du fichier et de SHARE_SECRET, aucun
 * secret n'est écrit en clair. Un jeton forgé est rejeté par la signature
 * avant toute requête SQL.
 */
@Injectable()
export class ShareTokenService {
    private readonly secret: string;

    constructor(config: ConfigService) {
        this.secret = config.getOrThrow<string>('SHARE_SECRET');
    }

    /** Reconstruit le jeton d'un fichier à partir de son id. */
    create(fileId: string): string {
        const signature = createHmac('sha256', this.secret)
            .update(fileId)
            .digest('base64url');

        return `${fileId}.${signature}`;
    }

    /** Valeur stockée en base pour la recherche. */
    hash(token: string): string {
        return createHash('sha256').update(token).digest('hex');
    }

    /** Vérifie la signature et renvoie l'id du fichier, ou null. */
    verify(token: string): string | null {
        const separator = token.lastIndexOf('.');
        if (separator <= 0) {
            return null;
        }

        const fileId = token.slice(0, separator);
        if (!UUID_RE.test(fileId)) {
            return null;
        }

        const expected = this.create(fileId);
        const receivedBytes = Buffer.from(token, 'utf8');
        const expectedBytes = Buffer.from(expected, 'utf8');

        if (
            receivedBytes.length !== expectedBytes.length ||
            !timingSafeEqual(receivedBytes, expectedBytes)
        ) {
            return null;
        }

        return fileId;
    }
}
