import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import * as repo from '../services/repository.ts';

export async function listNotifications(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const notifications = await repo.getUserNotifications(req.user!.userId);
    res.json({ notifications });
  } catch (err) {
    next(err);
  }
}

export async function markRead(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await repo.markNotificationRead(String(req.params.id || ''), req.user!.userId);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function markAllRead(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await repo.markAllNotificationsRead(req.user!.userId);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
