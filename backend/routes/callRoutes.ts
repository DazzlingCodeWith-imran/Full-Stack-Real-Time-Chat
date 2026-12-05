import { Router } from 'express';
import { getCallHistory, getIceConfig } from '../controllers/callController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';

const router = Router();

router.use(requireAuth);
router.get('/', getCallHistory);
router.get('/ice-config', getIceConfig);

export default router;
