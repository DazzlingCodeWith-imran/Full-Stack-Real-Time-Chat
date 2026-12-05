import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { AppError } from '../middleware/errorMiddleware.ts';
import { storeUploadedFile } from '../services/uploadService.ts';

export async function uploadFiles(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const files = (req.files as Express.Multer.File[]) || (req.file ? [req.file] : []);
    if (!files.length) {
      throw new AppError('No files were uploaded', 400);
    }

    const uploaded = await Promise.all(files.map((f) => storeUploadedFile(f)));
    res.status(201).json({ files: uploaded });
  } catch (err) {
    next(err);
  }
}
