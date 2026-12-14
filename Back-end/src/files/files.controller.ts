import { randomUUID } from 'node:crypto';

import {
    BadRequestException,
    Body,
    Controller,
    Delete,
    Get,
    Headers,
    HttpCode,
    Param,
    Post,
    Req,
    Res,
    UploadedFile,
    UseInterceptors,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import {
    ApiBearerAuth,
    ApiBody,
    ApiConsumes,
    ApiCreatedResponse,
    ApiHeader,
    ApiNoContentResponse,
    ApiOkResponse,
    ApiOperation,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { uploadToDisk, type StoredUpload } from '@nestjs/storage';
import type { Request, Response } from 'express';
import type { StreamableFile } from '@nestjs/common';

import type { AuthUser } from '../auth/auth.types';
import { toOpenApiSchema } from '../common/openapi';
import { FilesService } from './files.service';
import type { ShareFileDto } from './dto/share-file.dto';
import { shareFileSchema } from './dto/share-file.dto';
import type { ShareInfoDto } from './dto/share-info.dto';
import { shareInfoSchema } from './dto/share-info.dto';
import type { UploadResultDto } from './dto/upload-result.dto';
import { uploadResultSchema } from './dto/upload-result.dto';
import {
    clientContentType,
    MAX_EXPIRY_DAYS,
    MAX_FILE_SIZE,
    MAX_PASSWORD_LENGTH,
    MIN_PASSWORD_LENGTH,
} from './upload-rules';
import { DEFAULT_EXPIRY_DAYS } from './dto/upload.dto';
import {
    forbiddenExtensionsMessage,
    isForbiddenFileName,
} from './upload-rules';

@Controller('files')
export class FilesController {
    constructor(private readonly filesService: FilesService) { }

    /**
     * Dépose un fichier sur MinIO (streaming, sans passage en mémoire) et
     * renvoie son lien de partage unique.
     */
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Déposer un fichier et obtenir un lien de partage' })
    @ApiConsumes('multipart/form-data')
    @ApiBody({
        description:
            'Le fichier et les champs optionnels du partage. Les champs texte voyagent en chaînes (multipart).',
        schema: {
            type: 'object',
            required: ['file'],
            properties: {
                file: {
                    type: 'string',
                    format: 'binary',
                    description: `Fichier à partager (${MAX_FILE_SIZE / (1024 * 1024 * 1024)} Go maximum).`,
                },
                expiresInDays: {
                    type: 'string',
                    example: String(DEFAULT_EXPIRY_DAYS),
                    description: `Conservation en jours, de 1 à ${MAX_EXPIRY_DAYS} (défaut : ${DEFAULT_EXPIRY_DAYS}).`,
                },
                password: {
                    type: 'string',
                    description: `Mot de passe facultatif du lien, de ${MIN_PASSWORD_LENGTH} à ${MAX_PASSWORD_LENGTH} caractères.`,
                },
            },
        },
    })
    @ApiCreatedResponse({
        description: 'Fichier stocké, lien de partage renvoyé.',
        schema: toOpenApiSchema(uploadResultSchema),
    })
    @Post()
    @UseInterceptors(
        FileInterceptor('file', {
            storage: uploadToDisk({
                disk: 'files',
                key: (file) => `files/${randomUUID()}${file.extension}`,
                // Pour les formats sans signature binaire (zip, docx, txt…),
                // on retombe sur le type déclaré, assaini.
                detectContentType: (_bytes, file) =>
                    clientContentType(file.mimetype),
            }),
            limits: { fileSize: MAX_FILE_SIZE, files: 1 },
            // Refus avant écriture : rien n'est stocké sur MinIO.
            fileFilter: (_req, file, callback) => {
                if (isForbiddenFileName(file.originalname)) {
                    callback(
                        new BadRequestException(
                            forbiddenExtensionsMessage(),
                        ),
                        false,
                    );
                    return;
                }
                callback(null, true);
            },
        }),
    )
    upload(
        @CurrentUser() user: AuthUser,
        @UploadedFile() file: StoredUpload | undefined,
        // Champs multipart bruts : validés par FilesService, après écriture.
        @Body() body: unknown,
    ): Promise<UploadResultDto> {
        if (!file) {
            throw new BadRequestException('Aucun fichier reçu.');
        }

        return this.filesService.create(user, file, body);
    }

    /** Les fichiers de l'utilisateur connecté, avec leur lien de partage. */
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Lister ses fichiers partagés' })
    @ApiOkResponse({
        description: 'Fichiers de l’utilisateur connecté.',
        schema: { type: 'array', items: toOpenApiSchema(shareFileSchema) },
    })
    @Get('mine')
    listMine(@CurrentUser() user: AuthUser): Promise<ShareFileDto[]> {
        return this.filesService.listMine(user.id);
    }

    /** Métadonnées publiques d'un lien (nom, taille, expiration, mot de passe). */
    @Public()
    @ApiOperation({ summary: 'Métadonnées publiques d’un lien de partage' })
    @ApiOkResponse({
        description: 'Informations affichées avant le téléchargement.',
        schema: toOpenApiSchema(shareInfoSchema),
    })
    @Get('share/:token')
    shareInfo(@Param('token') token: string): Promise<ShareInfoDto> {
        return this.filesService.shareInfo(token);
    }

    /** Téléchargement public, protégé par le jeton et le mot de passe éventuel. */
    @Public()
    @ApiOperation({ summary: 'Télécharger un fichier partagé' })
    @ApiHeader({
        name: 'x-file-password',
        required: false,
        description: 'Mot de passe du lien, quand il en a un.',
    })
    @ApiOkResponse({
        description: 'Contenu du fichier, servi en pièce jointe.',
        schema: { type: 'string', format: 'binary' },
    })
    @HttpCode(200)
    @Post('share/:token/download')
    download(
        @Param('token') token: string,
        @Headers('x-file-password') password: string | undefined,
        @Req() req: Request,
        @Res({ passthrough: true }) res: Response,
    ): Promise<StreamableFile | undefined> {
        return this.filesService.download(token, password, req, res);
    }

    /** Supprime le fichier du bucket et de l'espace personnel. */
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Supprimer un de ses fichiers' })
    @ApiNoContentResponse({ description: 'Fichier supprimé.' })
    @Delete(':id')
    @HttpCode(204)
    async remove(
        @CurrentUser() user: AuthUser,
        @Param('id') id: string,
    ): Promise<void> {
        await this.filesService.remove(user.id, id);
    }
}
