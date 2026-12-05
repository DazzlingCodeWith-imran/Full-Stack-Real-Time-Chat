import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { AppError } from '../middleware/errorMiddleware.ts';
import * as repo from '../services/repository.ts';
import { emitToUser, getIO } from '../sockets/socketBridge.ts';
import {
  createDirectChatSchema,
  createGroupChatSchema,
  groupMembersSchema,
  groupRoleSchema,
  muteChatSchema,
  updateGroupSchema,
} from '../validators/schemas.ts';

export async function listChats(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const chats = await repo.getUserChats(req.user!.userId);
    res.json({ chats });
  } catch (err) {
    next(err);
  }
}

export async function createOrGetDirectChat(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { userId } = createDirectChatSchema.parse(req.body);
    const currentUserId = req.user!.userId;

    if (userId === currentUserId) {
      throw new AppError('Cannot create a direct chat with yourself', 400);
    }
    const target = await repo.findUserById(userId);
    if (!target) throw new AppError('User not found', 404);

    let chat = await repo.findDirectChatRecord(currentUserId, userId);
    if (!chat) {
      chat = await repo.saveNewChat({
        participants: [currentUserId, userId],
        isGroup: false,
        admins: [],
        moderators: [],
        createdBy: currentUserId,
        latestMessage: null,
        archivedBy: [],
        mutedBy: [],
        clearedAt: [],
        deletedBy: [],
      });
    } else if (chat.deletedBy.includes(currentUserId)) {
      chat =
        (await repo.updateChatRecord(chat.id, {
          deletedBy: chat.deletedBy.filter((id) => id !== currentUserId),
        })) || chat;
    }

    const dto = await repo.getHydratedChatById(chat.id, currentUserId);
    const targetDto = await repo.getHydratedChatById(chat.id, userId);
    if (targetDto) {
      emitToUser(userId, 'chat:created', targetDto);
    }
    res.status(200).json({ chat: dto });
  } catch (err) {
    next(err);
  }
}

export async function createGroupChat(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = createGroupChatSchema.parse(req.body);
    const creatorId = req.user!.userId;
    const memberSet = new Set<string>([creatorId, ...data.participants]);
    const validUsers = await repo.findUsersByIds(Array.from(memberSet));
    const finalParticipants = Array.from(validUsers.keys());

    if (finalParticipants.length < 2) {
      throw new AppError('A group requires at least 2 valid members', 400);
    }

    const chat = await repo.saveNewChat({
      participants: finalParticipants,
      isGroup: true,
      groupName: data.groupName,
      groupDescription: data.groupDescription || '',
      groupAvatar: data.groupAvatar || '',
      admins: [creatorId],
      moderators: [],
      createdBy: creatorId,
      latestMessage: null,
      archivedBy: [],
      mutedBy: [],
      clearedAt: [],
      deletedBy: [],
    });

    const creator = validUsers.get(creatorId);
    await repo.createMessageRecord({
      sender: creatorId,
      chat: chat.id,
      content: `${creator?.name || 'Admin'} created the group "${data.groupName}"`,
      messageType: 'system',
    });

    for (const uid of finalParticipants) {
      const hydrated = await repo.getHydratedChatById(chat.id, uid);
      if (hydrated) {
        emitToUser(uid, 'chat:created', hydrated);
      }
      if (uid !== creatorId) {
        const notif = await repo.createNotificationRecord({
          recipient: uid,
          sender: creatorId,
          chat: chat.id,
          type: 'group_invite',
          title: `Added to ${data.groupName}`,
          message: `${creator?.name || 'Someone'} added you to the group "${data.groupName}"`,
        });
        emitToUser(uid, 'notification:new', notif);
      }
    }

    const creatorChat = await repo.getHydratedChatById(chat.id, creatorId);
    res.status(201).json({ chat: creatorChat });
  } catch (err) {
    next(err);
  }
}

export async function updateGroupInfo(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const chatId = String(req.params.chatId || '');
    const userId = req.user!.userId;
    const data = updateGroupSchema.parse(req.body);

    const chat = await repo.findChatRecordById(chatId);
    if (!chat || !chat.isGroup || !chat.participants.includes(userId)) {
      throw new AppError('Group chat not found', 404);
    }

    const isPrivileged = chat.admins.includes(userId) || chat.moderators.includes(userId);
    if (!isPrivileged) {
      throw new AppError('Only group admins or moderators can edit group info', 403);
    }

    await repo.updateChatRecord(chatId, data);

    const io = getIO();
    for (const uid of chat.participants) {
      const dto = await repo.getHydratedChatById(chatId, uid);
      if (io && dto) {
        emitToUser(uid, 'chat:updated', dto);
      }
    }

    const updatedDto = await repo.getHydratedChatById(chatId, userId);
    res.json({ chat: updatedDto });
  } catch (err) {
    next(err);
  }
}

export async function addGroupMembers(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const chatId = String(req.params.chatId || '');
    const actorId = req.user!.userId;
    const { userIds } = groupMembersSchema.parse(req.body);

    const chat = await repo.findChatRecordById(chatId);
    if (!chat || !chat.isGroup || !chat.participants.includes(actorId)) {
      throw new AppError('Group chat not found', 404);
    }

    if (!chat.admins.includes(actorId) && !chat.moderators.includes(actorId)) {
      throw new AppError('Only admins or moderators can add members', 403);
    }

    const usersMap = await repo.findUsersByIds(userIds);
    const addedIds = Array.from(usersMap.keys()).filter((id) => !chat.participants.includes(id));
    if (addedIds.length === 0) {
      const current = await repo.getHydratedChatById(chatId, actorId);
      res.json({ chat: current });
      return;
    }

    const nextParticipants = [...chat.participants, ...addedIds];
    await repo.updateChatRecord(chatId, { participants: nextParticipants });

    const actor = await repo.findUserById(actorId);
    const addedNames = addedIds.map((id) => usersMap.get(id)?.name || 'User').join(', ');
    await repo.createMessageRecord({
      sender: actorId,
      chat: chatId,
      content: `${actor?.name || 'Admin'} added ${addedNames}`,
      messageType: 'system',
    });

    for (const uid of nextParticipants) {
      const dto = await repo.getHydratedChatById(chatId, uid);
      if (dto) {
        emitToUser(uid, addedIds.includes(uid) ? 'chat:created' : 'chat:updated', dto);
      }
      if (addedIds.includes(uid)) {
        const notif = await repo.createNotificationRecord({
          recipient: uid,
          sender: actorId,
          chat: chatId,
          type: 'group_invite',
          title: `Added to ${chat.groupName || 'group'}`,
          message: `${actor?.name || 'Admin'} added you to ${chat.groupName || 'the group'}`,
        });
        emitToUser(uid, 'notification:new', notif);
      }
    }

    res.json({ chat: await repo.getHydratedChatById(chatId, actorId) });
  } catch (err) {
    next(err);
  }
}

export async function removeGroupMember(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const chatId = String(req.params.chatId || '');
    const targetUserId = String(req.params.userId || '');
    const actorId = req.user!.userId;

    const chat = await repo.findChatRecordById(chatId);
    if (!chat || !chat.isGroup || !chat.participants.includes(actorId)) {
      throw new AppError('Group chat not found', 404);
    }

    const isSelfLeave = targetUserId === actorId;
    const isActorAdmin = chat.admins.includes(actorId);
    const isActorMod = chat.moderators.includes(actorId);

    if (!isSelfLeave && !isActorAdmin && !(isActorMod && !chat.admins.includes(targetUserId))) {
      throw new AppError('Insufficient permissions to remove this member', 403);
    }

    const nextParticipants = chat.participants.filter((id) => id !== targetUserId);
    let nextAdmins = chat.admins.filter((id) => id !== targetUserId);
    const nextMods = chat.moderators.filter((id) => id !== targetUserId);

    if (nextParticipants.length > 0 && nextAdmins.length === 0) {
      nextAdmins = [nextMods[0] || nextParticipants[0]];
    }

    await repo.updateChatRecord(chatId, {
      participants: nextParticipants,
      admins: nextAdmins,
      moderators: nextMods,
    });

    const targetUser = await repo.findUserById(targetUserId);
    const actorUser = await repo.findUserById(actorId);
    if (nextParticipants.length > 0) {
      await repo.createMessageRecord({
        sender: actorId,
        chat: chatId,
        content: isSelfLeave
          ? `${actorUser?.name || 'A member'} left the group`
          : `${actorUser?.name || 'Admin'} removed ${targetUser?.name || 'a member'}`,
        messageType: 'system',
      });
    }

    emitToUser(targetUserId, 'chat:removed', { chatId });
    for (const uid of nextParticipants) {
      const dto = await repo.getHydratedChatById(chatId, uid);
      if (dto) emitToUser(uid, 'chat:updated', dto);
    }

    res.json({
      success: true,
      chat: isSelfLeave ? null : await repo.getHydratedChatById(chatId, actorId),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateGroupRole(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const chatId = String(req.params.chatId || '');
    const actorId = req.user!.userId;
    const { userId, role } = groupRoleSchema.parse(req.body);

    const chat = await repo.findChatRecordById(chatId);
    if (!chat || !chat.isGroup || !chat.participants.includes(actorId)) {
      throw new AppError('Group chat not found', 404);
    }
    if (!chat.admins.includes(actorId)) {
      throw new AppError('Only group admins can change member roles', 403);
    }
    if (!chat.participants.includes(userId)) {
      throw new AppError('Target user is not a member of this group', 400);
    }

    let admins = chat.admins.filter((id) => id !== userId);
    let moderators = chat.moderators.filter((id) => id !== userId);

    if (role === 'admin') admins.push(userId);
    if (role === 'moderator') moderators.push(userId);

    if (admins.length === 0) {
      throw new AppError('A group must have at least one admin', 400);
    }

    await repo.updateChatRecord(chatId, { admins, moderators });
    for (const uid of chat.participants) {
      const dto = await repo.getHydratedChatById(chatId, uid);
      if (dto) emitToUser(uid, 'chat:updated', dto);
    }

    res.json({ chat: await repo.getHydratedChatById(chatId, actorId) });
  } catch (err) {
    next(err);
  }
}

export async function toggleArchiveChat(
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

    const isArchived = chat.archivedBy.includes(userId);
    const archivedBy = isArchived
      ? chat.archivedBy.filter((id) => id !== userId)
      : [...chat.archivedBy, userId];

    await repo.updateChatRecord(chatId, { archivedBy });
    res.json({ chat: await repo.getHydratedChatById(chatId, userId) });
  } catch (err) {
    next(err);
  }
}

export async function toggleMuteChat(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const chatId = String(req.params.chatId || '');
    const userId = req.user!.userId;
    const data = muteChatSchema.parse(req.body);

    const chat = await repo.findChatRecordById(chatId);
    if (!chat || !chat.participants.includes(userId)) {
      throw new AppError('Chat not found', 404);
    }

    const filtered = chat.mutedBy.filter((m) => m.user !== userId);
    if (data.muted) {
      const mutedUntil = data.durationHours
        ? new Date(Date.now() + data.durationHours * 3600 * 1000).toISOString()
        : null;
      filtered.push({ user: userId, mutedUntil });
    }

    await repo.updateChatRecord(chatId, { mutedBy: filtered });
    res.json({ chat: await repo.getHydratedChatById(chatId, userId) });
  } catch (err) {
    next(err);
  }
}

export async function clearChatHistory(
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

    const clearedAt = chat.clearedAt.filter((c) => c.user !== userId);
    clearedAt.push({ user: userId, timestamp: new Date().toISOString() });
    await repo.updateChatRecord(chatId, { clearedAt });

    res.json({ success: true, chat: await repo.getHydratedChatById(chatId, userId) });
  } catch (err) {
    next(err);
  }
}

export async function deleteConversation(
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

    const clearedAt = chat.clearedAt.filter((c) => c.user !== userId);
    clearedAt.push({ user: userId, timestamp: new Date().toISOString() });
    const deletedBy = chat.deletedBy.includes(userId) ? chat.deletedBy : [...chat.deletedBy, userId];
    await repo.updateChatRecord(chatId, { clearedAt, deletedBy });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
