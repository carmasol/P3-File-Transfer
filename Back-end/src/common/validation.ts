import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

/**
 * Valide une valeur avec un schéma Zod et renvoie sa sortie transformée.
 *
 * Même contrat que `StandardSchemaValidationPipe` : 400 et liste de messages
 * `champ: message`. Les routes validées par le pipe (`@Body({ schema })`) et
 * celles validées dans un service répondent donc de la même façon.
 *
 * Sert aux entrées que le pipe ne peut pas couvrir : un corps multipart est
 * peuplé par `FileInterceptor`, donc un schéma sur `@Body()` s'exécuterait
 * après l'écriture du fichier et laisserait un objet orphelin sur MinIO.
 */
export function parseDto<S extends z.ZodType>(
    schema: S,
    value: unknown,
): z.infer<S> {
    const result = schema.safeParse(value);

    if (result.success) {
        return result.data;
    }

    throw new BadRequestException(
        result.error.issues.map((issue) =>
            issue.path.length > 0
                ? `${issue.path.map(String).join('.')}: ${issue.message}`
                : issue.message,
        ),
    );
}
