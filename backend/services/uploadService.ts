import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { cloudinary } from '../config/cloudinary.ts';
import { isCloudinaryConfigured } from '../config/env.ts';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'audio/'];
const ALLOWED_EXACT_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/zip',
  'application/x-zip-compressed',
]);

const EXT_ALLOWLIST = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.svg',
  '.mp4',
  '.webm',
  '.mov',
  '.mp3',
  '.wav',
  '.ogg',
  '.m4a',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.txt',
  '.csv',
  '.zip',
]);

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25MB

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mimeOk =
      ALLOWED_MIME_PREFIXES.some((prefix) => file.mimetype.startsWith(prefix)) ||
      ALLOWED_EXACT_MIMES.has(file.mimetype);
    if (!mimeOk && !EXT_ALLOWLIST.has(ext)) {
      cb(new Error('Unsupported file type. Allowed: images, video, audio, PDF, and office documents.'));
      return;
    }
    cb(null, true);
  },
});

export interface UploadedFileResult {
  url: string;
  publicId?: string;
  name: string;
  mimeType: string;
  size: number;
}

export async function storeUploadedFile(file: Express.Multer.File): Promise<UploadedFileResult> {
  const safeOriginal = path.basename(file.originalname || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = path.extname(safeOriginal).toLowerCase() || inferExtFromMime(file.mimetype);

  if (isCloudinaryConfigured()) {
    const resourceType = file.mimetype.startsWith('video/') || file.mimetype.startsWith('audio/')
      ? 'video'
      : file.mimetype.startsWith('image/')
        ? 'image'
        : 'raw';

    const result = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'relay-chat',
          resource_type: resourceType,
          use_filename: false,
          unique_filename: true,
        },
        (error, res) => {
          if (error || !res) return reject(error || new Error('Cloudinary upload failed'));
          resolve({ secure_url: res.secure_url, public_id: res.public_id });
        }
      );
      stream.end(file.buffer);
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
      name: safeOriginal,
      mimeType: file.mimetype,
      size: file.size,
    };
  }

  // Local path-confined fallback storage
  const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload path');
  }

  await fs.promises.writeFile(targetPath, file.buffer);
  return {
    url: `/uploads/${filename}`,
    name: safeOriginal,
    mimeType: file.mimetype,
    size: file.size,
  };
}

function inferExtFromMime(mime: string): string {
  if (mime.includes('webm')) return '.webm';
  if (mime.includes('ogg')) return '.ogg';
  if (mime.includes('mpeg')) return '.mp3';
  if (mime.includes('wav')) return '.wav';
  if (mime.includes('png')) return '.png';
  if (mime.includes('jpeg') || mime.includes('jpg')) return '.jpg';
  if (mime.includes('pdf')) return '.pdf';
  return '.bin';
}
