import { BadRequestException } from '@nestjs/common';

/** Taille maximale d'un fichier : 1 Go (comme l'interface). */
export const MAX_FILE_SIZE = 1024 * 1024 * 1024;
/** Conservation maximale d'un partage (US01 : 7 jours). */
export const MAX_EXPIRY_DAYS = 7;
/** Longueur minimale du mot de passe de partage (US01 : 6 caractères). */
export const MIN_PASSWORD_LENGTH = 6;
export const MAX_PASSWORD_LENGTH = 128;

/**
 * Extensions refusées à l'upload (US01 — politique de sécurité par défaut).
 * Comparaison sur la dernière extension, insensible à la casse.
 */
export const FORBIDDEN_EXTENSIONS = [
    '.exe',
    '.bat',
    '.cmd',
    '.com',
    '.msi',
    '.scr',
    '.pif',
    '.vbs',
    '.ps1',
    '.jar',
];

/** `true` quand le nom se termine par une extension interdite. */
export function isForbiddenFileName(name: string | undefined): boolean {
    const normalized = (name ?? '')
        .trim()
        .replace(/[.\s]+$/u, '')
        .toLowerCase();

    return FORBIDDEN_EXTENSIONS.some((extension) =>
        normalized.endsWith(extension),
    );
}

export function forbiddenExtensionsMessage(): string {
    return `Les fichiers ${FORBIDDEN_EXTENSIONS.join(', ')} ne sont pas autorisés.`;
}

/** Lit `expiresInDays` (champ multipart, donc une chaîne) et le valide. */
export function parseExpiryDays(raw: unknown): number {
    if (raw !== undefined && raw !== null && raw !== '') {
        if (typeof raw !== 'string' && typeof raw !== 'number') {
            throw new BadRequestException('Durée de conservation invalide.');
        }

        const days = Number(raw);
        if (
            !Number.isInteger(days) ||
            days < 1 ||
            days > MAX_EXPIRY_DAYS
        ) {
            throw new BadRequestException(
                `La durée de conservation doit être comprise entre 1 et ${MAX_EXPIRY_DAYS} jours.`,
            );
        }

        return days;
    }

    return 7;
}

/** Lit le mot de passe optionnel du partage. */
export function parsePassword(raw: unknown): string | undefined {
    if (raw === undefined || raw === null || raw === '') {
        return undefined;
    }
    if (typeof raw !== 'string') {
        throw new BadRequestException('Mot de passe invalide.');
    }
    if (raw.length < MIN_PASSWORD_LENGTH) {
        throw new BadRequestException(
            `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`,
        );
    }
    if (raw.length > MAX_PASSWORD_LENGTH) {
        throw new BadRequestException(
            `Le mot de passe ne peut pas dépasser ${MAX_PASSWORD_LENGTH} caractères.`,
        );
    }

    return raw;
}

/**
 * multer décode les noms de fichiers en latin1 : on rétablit l'UTF-8 quand
 * c'est possible, et on retire tout chemin éventuel.
 */
export function restoreOriginalName(name: string | undefined): string {
    const base = (name ?? '').split(/[\\/]/).pop() ?? '';
    if (!base) {
        return 'fichier';
    }

    const utf8 = Buffer.from(base, 'latin1').toString('utf8');
    const decoded = utf8.includes('\uFFFD') ? base : utf8;

    return decoded.slice(0, 255);
}

const MIME_RE =
    /^[a-z0-9][a-z0-9!#$&^_.+-]{0,63}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,63}$/i;

/**
 * Type déclaré par le client, utilisé seulement quand la signature binaire
 * ne permet pas de détecter le format (archives, documents Office…).
 * Il reste une déclaration non fiable : le téléchargement est toujours servi
 * en pièce jointe avec `X-Content-Type-Options: nosniff`.
 */
export function clientContentType(mimetype: string): string | undefined {
    const value = mimetype.split(';', 1)[0]?.trim().toLowerCase() ?? '';

    return MIME_RE.test(value) ? value : undefined;
}
