import { Router } from 'express';
import {
  getContacts,
  getUserProfile,
  reportUser,
  searchUsers,
  toggleBlock,
  toggleContact,
  updateProfile,
  updateSettings,
} from '../controllers/userController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';

const router = Router();

router.use(requireAuth);
router.get('/search', searchUsers);
router.get('/contacts', getContacts);
router.post('/contacts/:userId', toggleContact);
router.patch('/profile', updateProfile);
router.patch('/settings', updateSettings);
router.post('/block/:userId', toggleBlock);
router.post('/report', reportUser);
router.get('/:userId', getUserProfile);

export default router;
