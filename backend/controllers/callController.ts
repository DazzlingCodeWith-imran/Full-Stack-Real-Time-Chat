import type { NextFunction, Response } from 'express';
import { env } from '../config/env.ts';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import * as repo from '../services/repository.ts';

export async function getCallHistory(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const calls = await repo.getUserCalls(req.user!.userId);
    res.json({ calls });
  } catch (err) {
    next(err);
  }
}

export async function getIceConfig(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  if (env.turn.url) {
    iceServers.push({
      urls: env.turn.url,
      ...(env.turn.username ? { username: env.turn.username } : {}),
      ...(env.turn.credential ? { credential: env.turn.credential } : {}),
    });
  }

  res.json({ iceServers });
}
