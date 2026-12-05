import { Router } from 'express';
import {
  addGroupMembers,
  clearChatHistory,
  createGroupChat,
  createOrGetDirectChat,
  deleteConversation,
  listChats,
  removeGroupMember,
  toggleArchiveChat,
  toggleMuteChat,
  updateGroupInfo,
  updateGroupRole,
} from '../controllers/chatController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';

const router = Router();

router.use(requireAuth);
router.get('/', listChats);
router.post('/direct', createOrGetDirectChat);
router.post('/group', createGroupChat);
router.patch('/:chatId/group', updateGroupInfo);
router.post('/:chatId/members', addGroupMembers);
router.delete('/:chatId/members/:userId', removeGroupMember);
router.patch('/:chatId/role', updateGroupRole);
router.post('/:chatId/archive', toggleArchiveChat);
router.post('/:chatId/mute', toggleMuteChat);
router.post('/:chatId/clear', clearChatHistory);
router.delete('/:chatId', deleteConversation);

export default router;
