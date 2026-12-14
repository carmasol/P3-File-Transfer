import type { SchemaObject } from '@nestjs/swagger';
import { z } from 'zod';

/**
 * Convertit un schéma Zod en schéma OpenAPI 3.0.
 *
 * Les DTO de ce projet sont des schémas Zod : le pipe global et
 * `@nestjs/swagger` lisent déjà les corps annotés `@Body({ schema })`. Les
 * décorateurs de réponse (`@ApiOkResponse`, `@ApiCreatedResponse`…) attendent
 * en revanche un schéma OpenAPI brut : c'est ce que produit cette fonction.
 *
 * `io: 'input'` décrit ce qu'envoie le client, `io: 'output'` ce que renvoie
 * l'API (après les transformations du schéma).
 */
export function toOpenApiSchema(
    schema: z.ZodType,
    io: 'input' | 'output' = 'output',
): SchemaObject {
    return z.toJSONSchema(schema, {
        target: 'openapi-3.0',
        io,
    }) as SchemaObject;
}
