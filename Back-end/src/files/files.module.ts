import { Module } from '@nestjs/common';

import { FilesController } from './files.controller';
import { FilesService } from './files.service';
import { ShareTokenService } from './share-token.service';

@Module({
    controllers: [FilesController],
    providers: [FilesService, ShareTokenService],
})
export class FilesModule { }
