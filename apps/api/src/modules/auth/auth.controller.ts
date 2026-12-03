import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthUserContext, CurrentUser, Public } from '../../common/security/rbac';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  ResetPasswordDto,
} from './auth.dto';
import { AuthService } from './auth.service';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private buildCookieOptions(req: Request, maxAgeMs?: number) {
    const forwardedProto = req?.headers?.['x-forwarded-proto'];
    const protoValue = Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto;
    const isHttps =
      process.env.NODE_ENV === 'production' ||
      Boolean(req?.secure) ||
      protoValue?.split(',')[0]?.trim().toLowerCase() === 'https';

    const sameSite: 'lax' | 'none' =
      process.env.COOKIE_SAME_SITE?.toLowerCase() === 'none' && isHttps ? 'none' : 'lax';

    return {
      httpOnly: true,
      sameSite,
      secure: isHttps,
      path: '/',
      ...(maxAgeMs !== undefined ? { maxAge: maxAgeMs } : {}),
    } as const;
  }

  private setAuthCookies(
    req: Request,
    res: Response,
    accessToken: string,
    refreshToken: string,
    rememberMe = true,
  ) {
    res.cookie(
      'wos_access_token',
      accessToken,
      this.buildCookieOptions(req, rememberMe ? 15 * 60 * 1000 : undefined),
    );
    res.cookie(
      'wos_refresh_token',
      refreshToken,
      this.buildCookieOptions(req, rememberMe ? 30 * 24 * 60 * 60 * 1000 : undefined),
    );
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({ summary: 'Authenticate user and issue JWT tokens' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookies(req, res, result.accessToken, result.refreshToken, result.rememberMe);
    return result;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and obtain new access token' })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = dto.refreshToken || (req.cookies?.['wos_refresh_token'] as string);
    const result = await this.authService.refresh(token, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookies(req, res, result.accessToken, result.refreshToken, result.rememberMe);
    return result;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke active session and clear cookies' })
  async logout(
    @CurrentUser() user: AuthUserContext,
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = dto.refreshToken || (req.cookies?.['wos_refresh_token'] as string);
    const clearOptions = this.buildCookieOptions(req);
    res.clearCookie('wos_access_token', clearOptions);
    res.clearCookie('wos_refresh_token', clearOptions);
    return this.authService.logout(user.userId, token);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Request password reset email' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete password reset using token' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change password for authenticated user' })
  changePassword(@CurrentUser() user: AuthUserContext, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(user, dto);
  }

  @Public()
  @Get('session')
  @ApiOperation({ summary: 'Check optional current browser session without throwing 401' })
  session(@Req() req: Request) {
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const cookieToken = req.cookies?.['wos_access_token'] as string | undefined;
    return this.authService.getSessionFromToken(bearerToken || cookieToken);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user profile, roles, and permission matrix' })
  me(@CurrentUser() user: AuthUserContext) {
    return this.authService.getMe(user);
  }
}
