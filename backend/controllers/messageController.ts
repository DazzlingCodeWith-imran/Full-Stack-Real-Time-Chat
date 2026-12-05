import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { AppError } from '../middleware/errorMiddleware.ts';
import * as repo from '../services/repository.ts';
import { emitToChat, emitToUser } from '../sockets/socketBridge.ts';
import {
  deleteMessageSchema,
  editMessageSchema,
  forwardMessageSchema,
  reactionSchema,
  sendMessageSchema,
} from '../validators/schemas.ts';

export async function listChatMessages(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const chatId = String(req.params.chatId || '');
    const userId = req.user!.userId;
    const chat = await repo.findChatRecordById(chatId);
    if (!chat || !chat.participants.includes(userId)) {
      throw new AppError('Chat not found', 404);
    }

    const before = typeof req.query.before === 'string' ? req.query.before : undefined;
    const query = typeof req.query.q === 'string' ? req.query.q : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 40;

    const result = await repo.getChatMessages({
      chatId,
      viewerId: userId,
      before,
      limit: Number.isFinite(limit) ? limit : 40,
      query,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getChatExtras(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const chatId = String(req.params.chatId || '');
    const userId = req.user!.userId;
    const chat = await repo.findChatRecordById(chatId);
    if (!chat || !chat.participants.includes(userId)) {
      throw new AppError('Chat not found', 404);
    }

    const [pinned, media] = await Promise.all([
      repo.getPinnedMessages(chatId, userId),
      repo.getChatMedia(chatId, userId),
    ]);

    res.json({ pinned, media });
  } catch (err) {
    next(err);
  }
}

export async function getStarred(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const messages = await repo.getStarredMessages(req.user!.userId);
    res.json({ messages });
  } catch (err) {
    next(err);
  }
}

export async function searchMessages(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const messages = await repo.searchMessagesGlobal(req.user!.userId, q);
    res.json({ messages });
  } catch (err) {
    next(err);
  }
}

export async function sendMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = sendMessageSchema.parse(req.body);
    const senderId = req.user!.userId;

    if (!data.content.trim() && data.attachments.length === 0) {
      throw new AppError('Message must contain text or an attachment', 400);
    }

    const chat = await repo.findChatRecordById(data.chatId);
    if (!chat || !chat.participants.includes(senderId)) {
      throw new AppError('Chat not found', 404);
    }

    // Enforce block list in 1-to-1 chats
    if (!chat.isGroup) {
      const otherId = chat.participants.find((id) => id !== senderId);
      if (otherId) {
        const [senderUser, otherUser] = await Promise.all([
          repo.findUserById(senderId),
          repo.findUserById(otherId),
        ]);
        if (senderUser?.blockedUsers.includes(otherId)) {
          throw new AppError('You have blocked this user. Unblock to send messages.', 403);
        }
        if (otherUser?.blockedUsers.includes(senderId)) {
          throw new AppError('You cannot send messages to this user.', 403);
        }
      }
    }

    const created = await repo.createMessageRecord({
      sender: senderId,
      chat: data.chatId,
      content: data.content.trim(),
      messageType: data.messageType,
      attachments: data.attachments,
      replyTo: data.replyTo || null,
    });

    const senderDtoList = await repo.hydrateMessages([created], senderId);
    const senderDto = senderDtoList[0];

    for (const participantId of chat.participants) {
      const [participantDto] = await repo.hydrateMessages([created], participantId);
      emitToUser(participantId, 'message:new', participantDto);
      const updatedChat = await repo.getHydratedChatById(chat.id, participantId);
      if (updatedChat) {
        emitToUser(participantId, 'chat:updated', updatedChat);
      }

      if (participantId !== senderId) {
        const isMuted = chat.mutedBy.some(
          (m) => m.user === participantId && (!m.mutedUntil || new Date(m.mutedUntil) > new Date())
        );
        if (!isMuted) {
          const senderUser = await repo.findUserById(senderId);
          const preview =
            created.content ||
            (created.attachments.length > 0 ? `Sent ${created.messageType}` : 'New message');
          const notif = await repo.createNotificationRecord({
            recipient: participantId,
            sender: senderId,
            chat: chat.id,
            type: 'message',
            title: chat.isGroup
              ? `${senderUser?.name || 'Member'} in ${chat.groupName || 'Group'}`
              : senderUser?.name || 'New message',
            message: preview.slice(0, 140),
          });
          emitToUser(participantId, 'notification:new', notif);
        }
      }
    }

    res.status(201).json({ message: senderDto });
  } catch (err) {
    next(err);
  }
}

export async function editMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const messageId = String(req.params.messageId || '');
    const userId = req.user!.userId;
    const { content } = editMessageSchema.parse(req.body);

    const msg = await repo.findMessageRecordById(messageId);
    if (!msg) throw new AppError('Message not found', 404);
    if (msg.sender !== userId) throw new AppError('You can only edit your own messages', 403);
    if (msg.deletedForEveryone) throw new AppError('Cannot edit a deleted message', 400);

    const updated = await repo.updateMessageRecord(messageId, {
      content,
      isEdited: true,
      editedAt: new Date().toISOString(),
    });

    const chat = await repo.findChatRecordById(msg.chat);
    if (chat && updated) {
      for (const uid of chat.participants) {
        const [dto] = await repo.hydrateMessages([updated], uid);
        emitToUser(uid, 'message:updated', dto);
      }
    }

    const [dto] = await repo.hydrateMessages([updated!], userId);
    res.json({ message: dto });
  } catch (err) {
    next(err);
  }
}

export async function deleteMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const messageId = String(req.params.messageId || '');
    const userId = req.user!.userId;
    const { scope } = deleteMessageSchema.parse(req.body || {});

    const msg = await repo.findMessageRecordById(messageId);
    if (!msg) throw new AppError('Message not found', 404);

    const chat = await repo.findChatRecordById(msg.chat);
    if (!chat || !chat.participants.includes(userId)) {
      throw new AppError('Chat not found', 404);
    }

    if (scope === 'forEveryone') {
      const isModerator = chat.admins.includes(userId) || chat.moderators.includes(userId);
      if (msg.sender !== userId && !isModerator) {
        throw new AppError('Only the sender or group moderator can delete for everyone', 403);
      }
      const updated = await repo.updateMessageRecord(messageId, {
        deletedForEveryone: true,
        content: '',
        attachments: [],
        pinnedBy: null,
        pinnedAt: null,
      });
      if (updated) {
        for (const uid of chat.participants) {
          const [dto] = await repo.hydrateMessages([updated], uid);
          emitToUser(uid, 'message:updated', dto);
        }
      }
      const [dto] = await repo.hydrateMessages([updated!], userId);
      res.json({ message: dto });
      return;
    }

    const deletedFor = msg.deletedFor.includes(userId)
      ? msg.deletedFor
      : [...msg.deletedFor, userId];
    await repo.updateMessageRecord(messageId, { deletedFor });
    res.json({ success: true, deletedForMe: true, messageId });
  } catch (err) {
    next(err);
  }
}

export async function toggleReaction(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const messageId = String(req.params.messageId || '');
    const userId = req.user!.userId;
    const { emoji } = reactionSchema.parse(req.body);

    const msg = await repo.findMessageRecordById(messageId);
    if (!msg) throw new AppError('Message not found', 404);

    const chat = await repo.findChatRecordById(msg.chat);
    if (!chat || !chat.participants.includes(userId)) {
      throw new AppError('Chat not found', 404);
    }

    const reactions = msg.reactions.map((r) => ({ emoji: r.emoji, users: [...r.users] }));
    const existing = reactions.find((r) => r.emoji === emoji);
    if (existing) {
      if (existing.users.includes(userId)) {
        existing.users = existing.users.filter((id) => id !== userId);
      } else {
        existing.users.push(userId);
      }
    } else {
      reactions.push({ emoji, users: [userId] });
    }
    const cleaned = reactions.filter((r) => r.users.length > 0);

    const updated = await repo.updateMessageRecord(messageId, { reactions: cleaned });
    if (updated) {
      for (const uid of chat.participants) {
        const [dto] = await repo.hydrateMessages([updated], uid);
        emitToUser(uid, 'message:updated', dto);
      }
    }
    const [dto] = await repo.hydrateMessages([updated!], userId);
    res.json({ message: dto });
  } catch (err) {
    next(err);
  }
}

export async function togglePinMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const messageId = String(req.params.messageId || '');
    const userId = req.user!.userId;

    const msg = await repo.findMessageRecordById(messageId);
    if (!msg) throw new AppError('Message not found', 404);

    const chat = await repo.findChatRecordById(msg.chat);
    if (!chat || !chat.participants.includes(userId)) {
      throw new AppError('Chat not found', 404);
    }
    if (chat.isGroup && !chat.admins.includes(userId) && !chat.moderators.includes(userId)) {
      throw new AppError('Only group admins or moderators can pin messages', 403);
    }

    const isPinned = Boolean(msg.pinnedBy);
    const updated = await repo.updateMessageRecord(messageId, {
      pinnedBy: isPinned ? null : userId,
      pinnedAt: isPinned ? null : new Date().toISOString(),
    });

    if (updated) {
      for (const uid of chat.participants) {
        const [dto] = await repo.hydrateMessages([updated], uid);
        emitToUser(uid, 'message:updated', dto);
      }
    }
    const [dto] = await repo.hydrateMessages([updated!], userId);
    res.json({ message: dto });
  } catch (err) {
    next(err);
  }
}

export async function toggleStarMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const messageId = String(req.params.messageId || '');
    const userId = req.user!.userId;

    const msg = await repo.findMessageRecordById(messageId);
    if (!msg) throw new AppError('Message not found', 404);

    const chat = await repo.findChatRecordById(msg.chat);
    if (!chat || !chat.participants.includes(userId)) {
      throw new AppError('Chat not found', 404);
    }

    const isStarred = msg.starredBy.includes(userId);
    const starredBy = isStarred
      ? msg.starredBy.filter((id) => id !== userId)
      : [...msg.starredBy, userId];

    const updated = await repo.updateMessageRecord(messageId, { starredBy });
    const [dto] = await repo.hydrateMessages([updated!], userId);
    res.json({ message: dto, isStarred: !isStarred });
  } catch (err) {
    next(err);
  }
}

export async function forwardMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const messageId = String(req.params.messageId || '');
    const userId = req.user!.userId;
    const { targetChatIds } = forwardMessageSchema.parse(req.body);

    const source = await repo.findMessageRecordById(messageId);
    if (!source || source.deletedForEveryone) {
      throw new AppError('Source message not found', 404);
    }
    const sourceChat = await repo.findChatRecordById(source.chat);
    if (!sourceChat || !sourceChat.participants.includes(userId)) {
      throw new AppError('Access denied to source message', 403);
    }

    const createdMessages = [];
    for (const targetChatId of targetChatIds) {
      const targetChat = await repo.findChatRecordById(targetChatId);
      if (!targetChat || !targetChat.participants.includes(userId)) continue;

      const created = await repo.createMessageRecord({
        sender: userId,
        chat: targetChatId,
        content: source.content,
        messageType: source.messageType,
        attachments: source.attachments,
        forwardedFrom: source.id,
        isForwarded: true,
      });
      createdMessages.push(created);

      for (const uid of targetChat.participants) {
        const [dto] = await repo.hydrateMessages([created], uid);
        emitToUser(uid, 'message:new', dto);
        const updatedChat = await repo.getHydratedChatById(targetChatId, uid);
        if (updatedChat) emitToUser(uid, 'chat:updated', updatedChat);
      }
    }

    res.status(201).json({ forwardedCount: createdMessages.length });
  } catch (err) {
    next(err);
  }
}

export async function markChatRead(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const chatId = String(req.params.chatId || '');
    const userId = req.user!.userId;

    const chat = await repo.findChatRecordById(chatId);
    if (!chat || !chat.participants.includes(userId)) {
      throw new AppError('Chat not found', 404);
    }

    const user = await repo.findUserById(userId);
    const readReceiptsEnabled = user?.settings?.privacy?.readReceipts ?? true;
    const readIds = await repo.markChatMessagesRead(chatId, userId);

    if (readIds.length > 0 && readReceiptsEnabled) {
      emitToChat(chatId, 'message:read', {
        chatId,
        userId,
        messageIds: readIds,
      });
    }

    res.json({ success: true, count: readIds.length });
  } catch (err) {
    next(err);
  }
}
