import { Router } from 'express';
import { uploadFiles } from '../controllers/mediaController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';
import { uploadMiddleware } from '../services/uploadService.ts';

const router = Router();

router.use(requireAuth);
router.post('/upload', uploadMiddleware.array('files', 5), uploadFiles);

export default router;
