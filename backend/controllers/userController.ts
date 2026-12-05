import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { AppError } from '../middleware/errorMiddleware.ts';
import * as repo from '../services/repository.ts';
import { getIO } from '../sockets/socketBridge.ts';
import {
  reportUserSchema,
  updateProfileSchema,
  updateSettingsSchema,
} from '../validators/schemas.ts';

export async function searchUsers(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const users = await repo.searchUsers(query, req.user!.userId, 40);
    res.json({ users });
  } catch (err) {
    next(err);
  }
}

export async function getContacts(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const me = await repo.findUserById(req.user!.userId);
    if (!me) throw new AppError('User not found', 404);
    const usersMap = await repo.findUsersByIds(me.contacts);
    const contacts = Array.from(usersMap.values()).map((u) => repo.sanitizeUser(u, me.id));
    res.json({ contacts });
  } catch (err) {
    next(err);
  }
}

export async function toggleContact(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const targetId = String(req.params.userId || '');
    if (targetId === req.user!.userId) {
      throw new AppError('Cannot add yourself as a contact', 400);
    }
    const target = await repo.findUserById(targetId);
    if (!target) throw new AppError('User not found', 404);

    const contacts = await repo.toggleContactUser(req.user!.userId, targetId);
    res.json({ contacts, isContact: contacts.includes(targetId) });
  } catch (err) {
    next(err);
  }
}

export async function getUserProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const target = await repo.findUserById(String(req.params.userId || ''));
    if (!target) throw new AppError('User not found', 404);
    res.json({ user: repo.sanitizeUser(target, req.user!.userId) });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = updateProfileSchema.parse(req.body);
    if (data.username) {
      const existing = await repo.findUserByUsername(data.username);
      if (existing && existing.id !== req.user!.userId) {
        throw new AppError('Username is already taken', 409);
      }
    }

    const updated = await repo.updateUser(req.user!.userId, data);
    if (!updated) throw new AppError('User not found', 404);

    const dto = repo.sanitizeUser(updated, updated.id);
    const io = getIO();
    if (io) {
      io.emit('user:updated', {
        userId: updated.id,
        name: updated.name,
        username: updated.username,
        avatar: updated.avatar,
        bio: updated.bio,
        statusText: updated.statusText,
      });
    }

    res.json({ user: dto });
  } catch (err) {
    next(err);
  }
}

export async function updateSettings(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = updateSettingsSchema.parse(req.body);
    const me = await repo.findUserById(req.user!.userId);
    if (!me) throw new AppError('User not found', 404);

    const updated = await repo.updateUser(me.id, {
      settings: {
        theme: data.theme ?? me.settings.theme,
        privacy: {
          ...me.settings.privacy,
          ...(data.privacy || {}),
        },
        notifications: {
          ...me.settings.notifications,
          ...(data.notifications || {}),
        },
      },
    });
    res.json({ user: repo.sanitizeUser(updated!, me.id) });
  } catch (err) {
    next(err);
  }
}

export async function toggleBlock(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const targetId = String(req.params.userId || '');
    if (targetId === req.user!.userId) {
      throw new AppError('Cannot block yourself', 400);
    }
    const target = await repo.findUserById(targetId);
    if (!target) throw new AppError('User not found', 404);

    const blockedUsers = await repo.toggleBlockUser(req.user!.userId, targetId);
    res.json({ blockedUsers, isBlocked: blockedUsers.includes(targetId) });
  } catch (err) {
    next(err);
  }
}

export async function reportUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = reportUserSchema.parse(req.body);
    if (data.reportedUserId === req.user!.userId) {
      throw new AppError('Cannot report yourself', 400);
    }
    const target = await repo.findUserById(data.reportedUserId);
    if (!target) throw new AppError('Reported user not found', 404);

    await repo.createReportRecord({
      reporter: req.user!.userId,
      reportedUser: data.reportedUserId,
      chat: data.chatId,
      reason: data.reason,
      details: data.details,
    });
    res.status(201).json({ success: true, message: 'Report submitted for review' });
  } catch (err) {
    next(err);
  }
}
