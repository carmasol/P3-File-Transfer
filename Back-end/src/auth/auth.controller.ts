import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';

import { AuthService } from './auth.service';
import type { AuthResponse } from './auth.service';
import { signInSchema, signUpSchema } from './auth.schema';
import type { SignInDto, SignUpDto } from './auth.schema';
import type { AuthUser } from './auth.types';

@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    @Public()
    @Post('register')
    register(
        @Body({ schema: signUpSchema }) body: SignUpDto,
    ): Promise<AuthResponse> {
        return this.authService.register(body.email, body.password);
    }

    @Public()
    @HttpCode(200)
    @Post('login')
    login(@Body({ schema: signInSchema }) body: SignInDto): Promise<AuthResponse> {
        return this.authService.login(body.email, body.password);
    }

    @Get('me')
    me(@CurrentUser() user: AuthUser): AuthUser {
        return user;
    }
}
