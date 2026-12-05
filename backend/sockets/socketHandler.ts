import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import * as repo from '../services/repository.ts';
import { verifyAccessToken } from '../utils/jwt.ts';
import {
  emitToChat,
  emitToUser,
  isUserOnlineSocket,
  registerUserSocket,
  setIO,
  unregisterUserSocket,
} from './socketBridge.ts';

interface AuthedSocket extends Socket {
  data: {
    userId: string;
    userName: string;
  };
}

export function initSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, cb) => cb(null, origin || true),
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  setIO(io);

  io.use(async (socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        (socket.handshake.headers.authorization?.replace('Bearer ', '') as string | undefined);
      if (!token) {
        next(new Error('Authentication required'));
        return;
      }
      const payload = verifyAccessToken(token);
      const user = await repo.findUserById(payload.userId);
      if (!user) {
        next(new Error('User not found'));
        return;
      }
      socket.data.userId = user.id;
      socket.data.userName = user.name;
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', async (rawSocket: Socket) => {
    const socket = rawSocket as AuthedSocket;
    const { userId, userName } = socket.data;

    socket.join(`user:${userId}`);
    const becameOnline = registerUserSocket(userId, socket.id);
    if (becameOnline) {
      await repo.setUserPresence(userId, true);
      const user = await repo.findUserById(userId);
      const showPresence = user?.settings?.privacy?.lastSeenVisibility !== 'nobody';
      if (showPresence) {
        io.emit('presence:update', {
          userId,
          isOnline: true,
          lastSeen: new Date().toISOString(),
        });
      }
    }

    // Join all user chat rooms and mark pending messages delivered
    try {
      const chats = await repo.getUserChats(userId);
      for (const chat of chats) {
        socket.join(`chat:${chat.id}`);
        const deliveredIds = await repo.markChatMessagesDelivered(chat.id, userId);
        if (deliveredIds.length > 0) {
          emitToChat(chat.id, 'message:delivered', {
            chatId: chat.id,
            userId,
            messageIds: deliveredIds,
          });
        }
      }
    } catch (err) {
      console.error('[socket] room sync failed:', err);
    }

    socket.on('chat:join', async (payload: { chatId?: string }) => {
      if (!payload?.chatId) return;
      const chat = await repo.findChatRecordById(payload.chatId);
      if (chat && chat.participants.includes(userId)) {
        socket.join(`chat:${chat.id}`);
        const deliveredIds = await repo.markChatMessagesDelivered(chat.id, userId);
        if (deliveredIds.length > 0) {
          emitToChat(chat.id, 'message:delivered', {
            chatId: chat.id,
            userId,
            messageIds: deliveredIds,
          });
        }
      }
    });

    socket.on('typing:start', async (payload: { chatId?: string }) => {
      if (!payload?.chatId) return;
      const chat = await repo.findChatRecordById(payload.chatId);
      if (!chat || !chat.participants.includes(userId)) return;
      socket.to(`chat:${chat.id}`).emit('typing:start', {
        chatId: chat.id,
        userId,
        userName,
      });
    });

    socket.on('typing:stop', async (payload: { chatId?: string }) => {
      if (!payload?.chatId) return;
      const chat = await repo.findChatRecordById(payload.chatId);
      if (!chat || !chat.participants.includes(userId)) return;
      socket.to(`chat:${chat.id}`).emit('typing:stop', {
        chatId: chat.id,
        userId,
      });
    });

    socket.on('message:delivered', async (payload: { chatId?: string }) => {
      if (!payload?.chatId) return;
      const chat = await repo.findChatRecordById(payload.chatId);
      if (!chat || !chat.participants.includes(userId)) return;
      const ids = await repo.markChatMessagesDelivered(chat.id, userId);
      if (ids.length > 0) {
        emitToChat(chat.id, 'message:delivered', {
          chatId: chat.id,
          userId,
          messageIds: ids,
        });
      }
    });

    socket.on('message:read', async (payload: { chatId?: string }) => {
      if (!payload?.chatId) return;
      const chat = await repo.findChatRecordById(payload.chatId);
      if (!chat || !chat.participants.includes(userId)) return;
      const user = await repo.findUserById(userId);
      const readIds = await repo.markChatMessagesRead(chat.id, userId);
      if (readIds.length > 0 && user?.settings?.privacy?.readReceipts !== false) {
        emitToChat(chat.id, 'message:read', {
          chatId: chat.id,
          userId,
          messageIds: readIds,
        });
      }
    });

    // ==================== WebRTC Signaling ====================

    socket.on(
      'call:initiate',
      async (
        payload: { targetUserIds?: string[]; chatId?: string; callType?: 'audio' | 'video' },
        ack?: (res: { callId?: string; error?: string }) => void
      ) => {
        try {
          const targetIds = (payload?.targetUserIds || []).filter((id) => id && id !== userId);
          const callType = payload?.callType === 'video' ? 'video' : 'audio';
          if (targetIds.length === 0) {
            ack?.({ error: 'No call recipients specified' });
            return;
          }

          const callerUser = await repo.findUserById(userId);
          if (!callerUser) {
            ack?.({ error: 'Caller not found' });
            return;
          }

          // Block check for direct calls
          for (const tid of targetIds) {
            const targetUser = await repo.findUserById(tid);
            if (targetUser?.blockedUsers.includes(userId) || callerUser.blockedUsers.includes(tid)) {
              ack?.({ error: 'Unable to reach this user' });
              return;
            }
          }

          const call = await repo.createCallRecord({
            caller: userId,
            chat: payload.chatId || null,
            participantIds: targetIds,
            callType,
          });

          const callerDto = repo.sanitizeUser(callerUser, userId);
          for (const tid of targetIds) {
            emitToUser(tid, 'call:incoming', {
              callId: call.id,
              caller: callerDto,
              chatId: payload.chatId || null,
              callType,
              isOnline: isUserOnlineSocket(tid),
            });
          }

          ack?.({ callId: call.id });
        } catch (err) {
          console.error('[socket] call:initiate failed:', err);
          ack?.({ error: 'Failed to initiate call' });
        }
      }
    );

    socket.on('call:accept', async (payload: { callId?: string }) => {
      if (!payload?.callId) return;
      const call = await repo.findCallRecordById(payload.callId);
      if (!call) return;

      const isParticipant = call.participants.some((p) => p.user === userId);
      if (!isParticipant && call.caller !== userId) return;

      const now = new Date().toISOString();
      const participants = call.participants.map((p) =>
        p.user === userId ? { ...p, status: 'accepted' as const, joinedAt: now } : p
      );

      await repo.updateCallRecord(call.id, { status: 'ongoing', participants });

      emitToUser(call.caller, 'call:accepted', {
        callId: call.id,
        userId,
        userName,
      });
      for (const p of call.participants) {
        if (p.user !== userId) {
          emitToUser(p.user, 'call:accepted', {
            callId: call.id,
            userId,
            userName,
          });
        }
      }
    });

    socket.on('call:reject', async (payload: { callId?: string; reason?: string }) => {
      if (!payload?.callId) return;
      const call = await repo.findCallRecordById(payload.callId);
      if (!call) return;

      const participants = call.participants.map((p) =>
        p.user === userId ? { ...p, status: 'rejected' as const } : p
      );
      const anyActive = participants.some((p) => p.status === 'accepted' || p.status === 'ringing');
      const nextStatus = anyActive ? call.status : 'rejected';

      await repo.updateCallRecord(call.id, {
        status: nextStatus,
        participants,
        ...(nextStatus === 'rejected' ? { endedAt: new Date().toISOString() } : {}),
      });

      emitToUser(call.caller, 'call:rejected', {
        callId: call.id,
        userId,
        reason: payload.reason || 'declined',
      });
    });

    socket.on('call:end', async (payload: { callId?: string; missed?: boolean }) => {
      if (!payload?.callId) return;
      const call = await repo.findCallRecordById(payload.callId);
      if (!call) return;
      if (call.caller !== userId && !call.participants.some((p) => p.user === userId)) return;

      const now = new Date();
      const firstJoined = call.participants
        .map((p) => (p.joinedAt ? new Date(p.joinedAt).getTime() : 0))
        .filter((t) => t > 0)
        .sort((a, b) => a - b)[0];

      const wasOngoing = call.status === 'ongoing' && firstJoined;
      const duration = wasOngoing ? Math.max(1, Math.round((now.getTime() - firstJoined) / 1000)) : 0;
      const nextStatus = wasOngoing
        ? 'completed'
        : payload.missed
          ? 'missed'
          : 'cancelled';

      const participants = call.participants.map((p) => {
        if (p.status === 'ringing' && !wasOngoing) {
          return { ...p, status: payload.missed ? ('missed' as const) : ('ended' as const) };
        }
        if (p.status === 'accepted') {
          return { ...p, status: 'ended' as const, leftAt: now.toISOString() };
        }
        return p;
      });

      await repo.updateCallRecord(call.id, {
        status: nextStatus,
        participants,
        endedAt: now.toISOString(),
        duration,
      });

      // Notify missed call
      if (nextStatus === 'missed') {
        const callerUser = await repo.findUserById(call.caller);
        for (const p of call.participants) {
          const notif = await repo.createNotificationRecord({
            recipient: p.user,
            sender: call.caller,
            chat: call.chat || null,
            type: 'missed_call',
            title: `Missed ${call.callType} call`,
            message: `You missed a ${call.callType} call from ${callerUser?.name || 'a user'}`,
          });
          emitToUser(p.user, 'notification:new', notif);
        }
      }

      // Log call summary message inside the chat if linked
      if (call.chat) {
        const label =
          nextStatus === 'completed'
            ? `${call.callType === 'video' ? 'Video' : 'Audio'} call · ${formatDuration(duration)}`
            : nextStatus === 'missed'
              ? `Missed ${call.callType} call`
              : `${call.callType === 'video' ? 'Video' : 'Audio'} call ended`;
        const msg = await repo.createMessageRecord({
          sender: call.caller,
          chat: call.chat,
          content: label,
          messageType: 'call',
        });
        const chat = await repo.findChatRecordById(call.chat);
        if (chat) {
          for (const uid of chat.participants) {
            const [dto] = await repo.hydrateMessages([msg], uid);
            emitToUser(uid, 'message:new', dto);
            const updatedChat = await repo.getHydratedChatById(chat.id, uid);
            if (updatedChat) emitToUser(uid, 'chat:updated', updatedChat);
          }
        }
      }

      emitToUser(call.caller, 'call:ended', { callId: call.id, duration, status: nextStatus });
      for (const p of call.participants) {
        emitToUser(p.user, 'call:ended', { callId: call.id, duration, status: nextStatus });
      }
    });

    socket.on(
      'call:offer',
      (payload: { callId: string; targetUserId: string; sdp: unknown }) => {
        if (!payload?.targetUserId || !payload?.sdp) return;
        emitToUser(payload.targetUserId, 'call:offer', {
          callId: payload.callId,
          fromUserId: userId,
          sdp: payload.sdp,
        });
      }
    );

    socket.on(
      'call:answer',
      (payload: { callId: string; targetUserId: string; sdp: unknown }) => {
        if (!payload?.targetUserId || !payload?.sdp) return;
        emitToUser(payload.targetUserId, 'call:answer', {
          callId: payload.callId,
          fromUserId: userId,
          sdp: payload.sdp,
        });
      }
    );

    socket.on(
      'call:ice-candidate',
      (payload: { callId: string; targetUserId: string; candidate: unknown }) => {
        if (!payload?.targetUserId || !payload?.candidate) return;
        emitToUser(payload.targetUserId, 'call:ice-candidate', {
          callId: payload.callId,
          fromUserId: userId,
          candidate: payload.candidate,
        });
      }
    );

    socket.on(
      'call:media-state',
      (payload: { callId: string; targetUserIds?: string[]; audioEnabled: boolean; videoEnabled: boolean }) => {
        for (const tid of payload?.targetUserIds || []) {
          if (tid && tid !== userId) {
            emitToUser(tid, 'call:media-state', {
              callId: payload.callId,
              fromUserId: userId,
              audioEnabled: payload.audioEnabled,
              videoEnabled: payload.videoEnabled,
            });
          }
        }
      }
    );

    socket.on('disconnect', async () => {
      const becameOffline = unregisterUserSocket(userId, socket.id);
      if (becameOffline) {
        const lastSeen = new Date().toISOString();
        await repo.setUserPresence(userId, false);
        const user = await repo.findUserById(userId);
        const showPresence = user?.settings?.privacy?.lastSeenVisibility !== 'nobody';
        if (showPresence) {
          io.emit('presence:update', {
            userId,
            isOnline: false,
            lastSeen,
          });
        }
      }
    });
  });

  return io;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
