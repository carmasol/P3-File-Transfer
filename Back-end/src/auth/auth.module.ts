import { Module } from '@nestjs/common';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuth } from './jwt-auth.provider';

@Module({
    controllers: [AuthController],
    providers: [AuthService, JwtAuth],
})
export class AuthModule { }
