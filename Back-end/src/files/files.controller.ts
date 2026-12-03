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
import { FileInterceptor } from '@nestjs/platform-express';
import { uploadToDisk, type StoredUpload } from '@nestjs/storage';
import type { Request, Response } from 'express';
import type { StreamableFile } from '@nestjs/common';

import type { AuthUser } from '../auth/auth.types';
import { FilesService } from './files.service';
import type { ShareFileDto } from './dto/share-file.dto';
import type { ShareInfoDto } from './dto/share-info.dto';
import type { UploadResultDto } from './dto/upload-result.dto';
import { clientContentType, MAX_FILE_SIZE } from './upload-rules';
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
    @Get('mine')
    listMine(@CurrentUser() user: AuthUser): Promise<ShareFileDto[]> {
        return this.filesService.listMine(user.id);
    }

    /** Métadonnées publiques d'un lien (nom, taille, expiration, mot de passe). */
    @Public()
    @Get('share/:token')
    shareInfo(@Param('token') token: string): Promise<ShareInfoDto> {
        return this.filesService.shareInfo(token);
    }

    /** Téléchargement public, protégé par le jeton et le mot de passe éventuel. */
    @Public()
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
    @Delete(':id')
    @HttpCode(204)
    async remove(
        @CurrentUser() user: AuthUser,
        @Param('id') id: string,
    ): Promise<void> {
        await this.filesService.remove(user.id, id);
    }
}
