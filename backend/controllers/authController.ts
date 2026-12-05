import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import { env, isSmtpConfigured } from '../config/env.ts';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { AppError } from '../middleware/errorMiddleware.ts';
import { sendPasswordResetEmail, sendVerificationEmail } from '../services/emailService.ts';
import * as repo from '../services/repository.ts';
import {
  generateRandomToken,
  getRefreshCookieOptions,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt.ts';
import {
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '../validators/schemas.ts';

function getBaseUrl(req: Request): string {
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host');
  if (host) return `${proto}://${host}`;
  return env.appUrl;
}

export async function getAuthConfig(_req: Request, res: Response): Promise<void> {
  res.json({
    googleClientId: env.googleClientId || null,
    smtpConfigured: isSmtpConfigured(),
    turnConfigured: Boolean(env.turn.url),
  });
}

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = registerSchema.parse(req.body);

    const existingEmail = await repo.findUserByEmail(data.email);
    if (existingEmail) {
      throw new AppError('An account with this email already exists', 409);
    }

    const existingUsername = await repo.findUserByUsername(data.username);
    if (existingUsername) {
      throw new AppError('This username is already taken', 409);
    }

    const hashedPassword = await bcrypt.hash(data.password, 12);
    const rawVerifyToken = generateRandomToken();
    const tokenHash = hashToken(rawVerifyToken);
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const user = await repo.createUser({
      name: data.name,
      username: data.username,
      email: data.email,
      password: hashedPassword,
      isEmailVerified: false,
      emailVerificationToken: tokenHash,
      emailVerificationExpires: expires,
    });

    const dispatched = await sendVerificationEmail(
      user.email,
      user.name,
      rawVerifyToken,
      getBaseUrl(req)
    );

    const accessToken = signAccessToken(user.id, user.email);
    const refresh = signRefreshToken(user.id);
    await repo.saveRefreshToken(refresh.tokenHash, user.id, refresh.expiresAt);
    res.cookie('relay_refresh', refresh.token, getRefreshCookieOptions(req));

    res.status(201).json({
      user: repo.sanitizeUser(user, user.id),
      accessToken,
      ...(!isSmtpConfigured() && dispatched.actionUrl
        ? { devVerificationUrl: dispatched.actionUrl }
        : {}),
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = loginSchema.parse(req.body);
    const user = await repo.findUserByEmail(data.email, true);
    if (!user || !user.password) {
      throw new AppError('Invalid email or password', 401);
    }

    const valid = await bcrypt.compare(data.password, user.password);
    if (!valid) {
      throw new AppError('Invalid email or password', 401);
    }

    const accessToken = signAccessToken(user.id, user.email);
    const refresh = signRefreshToken(user.id);
    await repo.saveRefreshToken(refresh.tokenHash, user.id, refresh.expiresAt);
    res.cookie('relay_refresh', refresh.token, getRefreshCookieOptions(req));

    res.json({
      user: repo.sanitizeUser(user, user.id),
      accessToken,
    });
  } catch (err) {
    next(err);
  }
}

export async function googleLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!env.googleClientId) {
      throw new AppError('Google OAuth is not configured on this server', 501);
    }
    const { credential } = googleAuthSchema.parse(req.body);

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    if (!verifyRes.ok) {
      throw new AppError('Invalid Google token', 401);
    }

    const info = (await verifyRes.json()) as {
      aud?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      picture?: string;
      sub?: string;
    };

    if (info.aud !== env.googleClientId || !info.email || !info.sub) {
      throw new AppError('Google token verification failed', 401);
    }

    let user = await repo.findUserByEmail(info.email);
    if (!user) {
      const baseUsername = info.email
        .split('@')[0]
        .toLowerCase()
        .replace(/[^a-z0-9_.-]/g, '')
        .slice(0, 20) || 'user';
      let candidate = baseUsername;
      let suffix = 1;
      while (await repo.findUserByUsername(candidate)) {
        candidate = `${baseUsername}${suffix++}`;
      }

      user = await repo.createUser({
        name: info.name || candidate,
        username: candidate,
        email: info.email,
        avatar: info.picture || '',
        googleId: info.sub,
        isEmailVerified: Boolean(info.email_verified === true || info.email_verified === 'true'),
      });
    } else if (!user.googleId) {
      user =
        (await repo.updateUser(user.id, {
          googleId: info.sub,
          isEmailVerified: true,
          avatar: user.avatar || info.picture || '',
        })) || user;
    }

    const accessToken = signAccessToken(user.id, user.email);
    const refresh = signRefreshToken(user.id);
    await repo.saveRefreshToken(refresh.tokenHash, user.id, refresh.expiresAt);
    res.cookie('relay_refresh', refresh.token, getRefreshCookieOptions(req));

    res.json({
      user: repo.sanitizeUser(user, user.id),
      accessToken,
    });
  } catch (err) {
    next(err);
  }
}

export async function refreshSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawToken = req.cookies?.relay_refresh as string | undefined;
    if (!rawToken) {
      throw new AppError('No active session', 401);
    }

    let payload;
    try {
      payload = verifyRefreshToken(rawToken);
    } catch {
      throw new AppError('Refresh session expired', 401);
    }

    const tokenHash = hashToken(rawToken);
    const stored = await repo.findRefreshToken(tokenHash);
    if (!stored || new Date(stored.expiresAt) < new Date()) {
      await repo.deleteRefreshToken(tokenHash);
      throw new AppError('Refresh session invalid or expired', 401);
    }

    const user = await repo.findUserById(payload.userId);
    if (!user) {
      await repo.deleteRefreshToken(tokenHash);
      throw new AppError('Account not found', 401);
    }

    // Rotate refresh token
    await repo.deleteRefreshToken(tokenHash);
    const nextRefresh = signRefreshToken(user.id);
    await repo.saveRefreshToken(nextRefresh.tokenHash, user.id, nextRefresh.expiresAt);
    res.cookie('relay_refresh', nextRefresh.token, getRefreshCookieOptions(req));

    const accessToken = signAccessToken(user.id, user.email);
    res.json({
      user: repo.sanitizeUser(user, user.id),
      accessToken,
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawToken = req.cookies?.relay_refresh as string | undefined;
    if (rawToken) {
      await repo.deleteRefreshToken(hashToken(rawToken));
    }
    res.clearCookie('relay_refresh', { path: '/api/auth' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await repo.findUserById(req.user!.userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }
    res.json({ user: repo.sanitizeUser(user, user.id) });
  } catch (err) {
    next(err);
  }
}

export async function verifyEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { token } = verifyEmailSchema.parse(req.body);
    const tokenHash = hashToken(token);
    const user = await repo.findUserByVerificationToken(tokenHash);
    if (!user || !user.emailVerificationExpires || new Date(user.emailVerificationExpires) < new Date()) {
      throw new AppError('Verification link is invalid or has expired', 400);
    }

    const updated = await repo.updateUser(user.id, {
      isEmailVerified: true,
      emailVerificationToken: null,
      emailVerificationExpires: null,
    });

    res.json({
      success: true,
      user: updated ? repo.sanitizeUser(updated, updated.id) : null,
    });
  } catch (err) {
    next(err);
  }
}

export async function resendVerification(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await repo.findUserById(req.user!.userId);
    if (!user) throw new AppError('User not found', 404);
    if (user.isEmailVerified) {
      res.json({ success: true, alreadyVerified: true });
      return;
    }

    const rawToken = generateRandomToken();
    await repo.updateUser(user.id, {
      emailVerificationToken: hashToken(rawToken),
      emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    });

    const dispatched = await sendVerificationEmail(user.email, user.name, rawToken, getBaseUrl(req));
    res.json({
      success: true,
      ...(!isSmtpConfigured() && dispatched.actionUrl
        ? { devVerificationUrl: dispatched.actionUrl }
        : {}),
    });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email } = forgotPasswordSchema.parse(req.body);
    const user = await repo.findUserByEmail(email);

    let devResetUrl: string | undefined;
    if (user) {
      const rawToken = generateRandomToken();
      await repo.updateUser(user.id, {
        resetPasswordToken: hashToken(rawToken),
        resetPasswordExpires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      });
      const dispatched = await sendPasswordResetEmail(user.email, user.name, rawToken, getBaseUrl(req));
      if (!isSmtpConfigured() && dispatched.actionUrl) {
        devResetUrl = dispatched.actionUrl;
      }
    }

    res.json({
      success: true,
      message: 'If an account exists for that email, reset instructions have been sent.',
      ...(devResetUrl ? { devResetUrl } : {}),
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { token, password } = resetPasswordSchema.parse(req.body);
    const tokenHash = hashToken(token);
    const user = await repo.findUserByResetToken(tokenHash);
    if (!user || !user.resetPasswordExpires || new Date(user.resetPasswordExpires) < new Date()) {
      throw new AppError('Reset link is invalid or has expired', 400);
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    await repo.updateUser(user.id, {
      password: hashedPassword,
      resetPasswordToken: null,
      resetPasswordExpires: null,
    });
    await repo.deleteUserRefreshTokens(user.id);

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
}
