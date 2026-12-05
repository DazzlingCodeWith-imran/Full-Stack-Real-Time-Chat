import type { Server } from 'socket.io';

let ioInstance: Server | null = null;
const onlineSockets = new Map<string, Set<string>>();

export function setIO(io: Server): void {
  ioInstance = io;
}

export function getIO(): Server | null {
  return ioInstance;
}

export function registerUserSocket(userId: string, socketId: string): boolean {
  let set = onlineSockets.get(userId);
  const wasOffline = !set || set.size === 0;
  if (!set) {
    set = new Set<string>();
    onlineSockets.set(userId, set);
  }
  set.add(socketId);
  return wasOffline;
}

export function unregisterUserSocket(userId: string, socketId: string): boolean {
  const set = onlineSockets.get(userId);
  if (!set) return false;
  set.delete(socketId);
  if (set.size === 0) {
    onlineSockets.delete(userId);
    return true;
  }
  return false;
}

export function isUserOnlineSocket(userId: string): boolean {
  const set = onlineSockets.get(userId);
  return Boolean(set && set.size > 0);
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit(event, payload);
}

export function emitToChat(chatId: string, event: string, payload: unknown): void {
  if (!ioInstance) return;
  ioInstance.to(`chat:${chatId}`).emit(event, payload);
}
