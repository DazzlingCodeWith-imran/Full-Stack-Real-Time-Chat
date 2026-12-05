import { Router } from 'express';
import {
  deleteMessage,
  editMessage,
  forwardMessage,
  getChatExtras,
  getStarred,
  listChatMessages,
  markChatRead,
  searchMessages,
  sendMessage,
  togglePinMessage,
  toggleReaction,
  toggleStarMessage,
} from '../controllers/messageController.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';

const router = Router();

router.use(requireAuth);
router.get('/starred', getStarred);
router.get('/search', searchMessages);
router.get('/chat/:chatId', listChatMessages);
router.get('/chat/:chatId/extras', getChatExtras);
router.post('/chat/:chatId/read', markChatRead);
router.post('/', sendMessage);
router.patch('/:messageId', editMessage);
router.delete('/:messageId', deleteMessage);
router.post('/:messageId/react', toggleReaction);
router.post('/:messageId/pin', togglePinMessage);
router.post('/:messageId/star', toggleStarMessage);
router.post('/:messageId/forward', forwardMessage);

export default router;
