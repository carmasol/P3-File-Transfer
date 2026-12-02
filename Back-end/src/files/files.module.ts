import { Module } from '@nestjs/common';

import { FilesController } from './files.controller';
import { FilesCleanupService } from './files-cleanup.service';
import { FilesService } from './files.service';
import { ShareTokenService } from './share-token.service';

@Module({
    controllers: [FilesController],
    providers: [FilesService, FilesCleanupService, ShareTokenService],
})
export class FilesModule { }
