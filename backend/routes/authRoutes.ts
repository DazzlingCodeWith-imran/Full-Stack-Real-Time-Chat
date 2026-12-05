import { Router } from 'express';
import {
  forgotPassword,
  getAuthConfig,
  getMe,
  googleLogin,
  login,
  logout,
  refreshSession,
  register,
  resendVerification,
  resetPassword,
  verifyEmail,
} from '../controllers/authController.ts';
import { authRateLimiter, requireAuth, requireCsrfHeader } from '../middleware/authMiddleware.ts';

const router = Router();

router.get('/config', getAuthConfig);
router.post('/register', authRateLimiter, register);
router.post('/login', authRateLimiter, login);
router.post('/google', authRateLimiter, googleLogin);
router.post('/refresh', requireCsrfHeader, refreshSession);
router.post('/logout', requireCsrfHeader, logout);
router.get('/me', requireAuth, getMe);
router.post('/verify-email', authRateLimiter, verifyEmail);
router.post('/resend-verification', requireAuth, resendVerification);
router.post('/forgot-password', authRateLimiter, forgotPassword);
router.post('/reset-password', authRateLimiter, resetPassword);

export default router;
