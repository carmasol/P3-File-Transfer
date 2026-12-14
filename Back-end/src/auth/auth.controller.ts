import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import {
    ApiBearerAuth,
    ApiCreatedResponse,
    ApiOkResponse,
    ApiOperation,
} from '@nestjs/swagger';

import { toOpenApiSchema } from '../common/openapi';
import { AuthService } from './auth.service';
import type { AuthResponseDto } from './dto/auth.dto';
import { authResponseSchema, authUserSchema, signInSchema, signUpSchema } from './dto/auth.dto';
import type { SignInDto, SignUpDto } from './dto/auth.dto';
import type { AuthUser } from './auth.types';

@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    @Public()
    @ApiOperation({ summary: 'Créer un compte' })
    @ApiCreatedResponse({
        description: 'Compte créé, jeton JWT renvoyé.',
        schema: toOpenApiSchema(authResponseSchema),
    })
    @Post('register')
    register(
        @Body({ schema: signUpSchema }) body: SignUpDto,
    ): Promise<AuthResponseDto> {
        return this.authService.register(body.email, body.password);
    }

    @Public()
    @ApiOperation({ summary: 'Se connecter' })
    @ApiOkResponse({
        description: 'Connexion réussie, jeton JWT renvoyé.',
        schema: toOpenApiSchema(authResponseSchema),
    })
    @HttpCode(200)
    @Post('login')
    login(@Body({ schema: signInSchema }) body: SignInDto): Promise<AuthResponseDto> {
        return this.authService.login(body.email, body.password);
    }

    @ApiBearerAuth()
    @ApiOperation({ summary: 'Utilisateur du jeton fourni' })
    @ApiOkResponse({
        description: 'Utilisateur authentifié.',
        schema: toOpenApiSchema(authUserSchema),
    })
    @Get('me')
    me(@CurrentUser() user: AuthUser): AuthUser {
        return user;
    }
}
