import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';

import { AuthService } from './auth.service';
import type { AuthResponseDto } from './dto/auth.dto';
import { signInSchema, signUpSchema } from './dto/auth.dto';
import type { SignInDto, SignUpDto } from './dto/auth.dto';
import type { AuthUser } from './auth.types';

@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    @Public()
    @Post('register')
    register(
        @Body({ schema: signUpSchema }) body: SignUpDto,
    ): Promise<AuthResponseDto> {
        return this.authService.register(body.email, body.password);
    }

    @Public()
    @HttpCode(200)
    @Post('login')
    login(@Body({ schema: signInSchema }) body: SignInDto): Promise<AuthResponseDto> {
        return this.authService.login(body.email, body.password);
    }

    @Get('me')
    me(@CurrentUser() user: AuthUser): AuthUser {
        return user;
    }
}
