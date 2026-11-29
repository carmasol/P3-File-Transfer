import { createHmac } from 'node:crypto';

/**
 * Adresse IP anonymisée pour DownloadHistory : HMAC-SHA256 tronqué, avec
 * SHARE_SECRET comme clé. On ne conserve jamais l'IP en clair.
 */
export function anonymizeIp(
    ip: string | null | undefined,
    secret: string,
): string | null {
    if (!ip) {
        return null;
    }

    return createHmac('sha256', secret).update(ip).digest('hex').slice(0, 32);
}
