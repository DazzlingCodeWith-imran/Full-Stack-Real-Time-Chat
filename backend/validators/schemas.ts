import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Username must be at least 3 characters')
    .max(32)
    .regex(/^[a-z0-9_.-]+$/, 'Username can only contain letters, numbers, underscores, dots, and hyphens'),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email required'),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email required'),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Invalid reset token'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(10, 'Invalid verification token'),
});

export const googleAuthSchema = z.object({
  credential: z.string().min(20, 'Invalid Google credential token'),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(32)
    .regex(/^[a-z0-9_.-]+$/)
    .optional(),
  bio: z.string().trim().max(220).optional(),
  statusText: z.string().trim().max(80).optional(),
  avatar: z.string().max(1000).optional(),
});

export const updateSettingsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).optional(),
  privacy: z
    .object({
      lastSeenVisibility: z.enum(['everyone', 'contacts', 'nobody']).optional(),
      profilePhotoVisibility: z.enum(['everyone', 'contacts', 'nobody']).optional(),
      readReceipts: z.boolean().optional(),
    })
    .optional(),
  notifications: z
    .object({
      soundEnabled: z.boolean().optional(),
      desktopEnabled: z.boolean().optional(),
      messagePreview: z.boolean().optional(),
    })
    .optional(),
});

export const reportUserSchema = z.object({
  reportedUserId: z.string().min(1),
  chatId: z.string().optional(),
  reason: z.string().trim().min(3).max(120),
  details: z.string().trim().max(1000).optional(),
});

export const createDirectChatSchema = z.object({
  userId: z.string().min(1, 'Target user ID required'),
});

export const createGroupChatSchema = z.object({
  groupName: z.string().trim().min(2, 'Group name must be at least 2 characters').max(100),
  groupDescription: z.string().trim().max(300).optional(),
  groupAvatar: z.string().max(1000).optional(),
  participants: z.array(z.string().min(1)).min(1, 'Select at least one member'),
});

export const updateGroupSchema = z.object({
  groupName: z.string().trim().min(2).max(100).optional(),
  groupDescription: z.string().trim().max(300).optional(),
  groupAvatar: z.string().max(1000).optional(),
});

export const groupMembersSchema = z.object({
  userIds: z.array(z.string().min(1)).min(1),
});

export const groupRoleSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(['admin', 'moderator', 'member']),
});

export const muteChatSchema = z.object({
  muted: z.boolean(),
  durationHours: z.number().positive().max(8760).nullable().optional(),
});

export const sendMessageSchema = z.object({
  chatId: z.string().min(1),
  content: z.string().max(8000).default(''),
  messageType: z
    .enum(['text', 'image', 'video', 'audio', 'voice', 'pdf', 'document', 'system', 'call'])
    .default('text'),
  attachments: z
    .array(
      z.object({
        url: z.string().min(1).max(2000),
        publicId: z.string().optional(),
        name: z.string().min(1).max(260),
        mimeType: z.string().min(1).max(150),
        size: z.number().nonnegative(),
        duration: z.number().nonnegative().optional(),
      })
    )
    .default([]),
  replyTo: z.string().nullable().optional(),
});

export const editMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message cannot be empty').max(8000),
});

export const reactionSchema = z.object({
  emoji: z.string().min(1).max(16),
});

export const forwardMessageSchema = z.object({
  targetChatIds: z.array(z.string().min(1)).min(1).max(10),
});

export const deleteMessageSchema = z.object({
  scope: z.enum(['forMe', 'forEveryone']).default('forMe'),
});
