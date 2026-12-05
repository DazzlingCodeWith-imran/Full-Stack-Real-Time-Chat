import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { getSqliteDb, isMongoMode } from '../config/db.ts';
import { CallModel } from '../models/Call.ts';
import { ChatModel } from '../models/Chat.ts';
import { MessageModel } from '../models/Message.ts';
import { NotificationModel } from '../models/Notification.ts';
import { ReportModel } from '../models/Report.ts';
import { UserModel } from '../models/User.ts';
import type {
  AttachmentDTO,
  CallDTO,
  ChatDTO,
  MessageDTO,
  MessageType,
  NotificationDTO,
  PublicUserDTO,
  UserSettingsDTO,
} from '../types/domain.ts';

export function newId(): string {
  return crypto.randomBytes(12).toString('hex');
}

export function defaultUserSettings(): UserSettingsDTO {
  return {
    theme: 'light',
    privacy: {
      lastSeenVisibility: 'everyone',
      profilePhotoVisibility: 'everyone',
      readReceipts: true,
    },
    notifications: {
      soundEnabled: true,
      desktopEnabled: true,
      messagePreview: true,
    },
  };
}

interface StoredUserRecord {
  id: string;
  name: string;
  username: string;
  email: string;
  password?: string;
  avatar: string;
  bio: string;
  statusText: string;
  isOnline: boolean;
  lastSeen: string;
  isEmailVerified: boolean;
  emailVerificationToken?: string | null;
  emailVerificationExpires?: string | null;
  resetPasswordToken?: string | null;
  resetPasswordExpires?: string | null;
  googleId?: string | null;
  blockedUsers: string[];
  contacts: string[];
  fcmTokens: string[];
  settings: UserSettingsDTO;
  createdAt: string;
  updatedAt: string;
}

interface StoredChatRecord {
  id: string;
  participants: string[];
  isGroup: boolean;
  groupName?: string;
  groupDescription?: string;
  groupAvatar?: string;
  admins: string[];
  moderators: string[];
  createdBy?: string;
  latestMessage?: string | null;
  archivedBy: string[];
  mutedBy: Array<{ user: string; mutedUntil?: string | null }>;
  clearedAt: Array<{ user: string; timestamp: string }>;
  deletedBy: string[];
  createdAt: string;
  updatedAt: string;
}

interface StoredMessageRecord {
  id: string;
  sender: string;
  chat: string;
  content: string;
  messageType: MessageType;
  attachments: AttachmentDTO[];
  replyTo?: string | null;
  forwardedFrom?: string | null;
  isForwarded: boolean;
  reactions: Array<{ emoji: string; users: string[] }>;
  pinnedBy?: string | null;
  pinnedAt?: string | null;
  starredBy: string[];
  deliveredTo: string[];
  readBy: string[];
  isEdited: boolean;
  editedAt?: string | null;
  deletedFor: string[];
  deletedForEveryone: boolean;
  createdAt: string;
  updatedAt: string;
}

function toIdString(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && '_id' in val) {
    return String((val as { _id: unknown })._id);
  }
  return String(val);
}

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function mapMongoUser(doc: any): StoredUserRecord {
  const obj = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(obj._id || obj.id),
    name: obj.name,
    username: obj.username,
    email: obj.email,
    password: obj.password,
    avatar: obj.avatar || '',
    bio: obj.bio || '',
    statusText: obj.statusText || '',
    isOnline: Boolean(obj.isOnline),
    lastSeen: toIso(obj.lastSeen),
    isEmailVerified: Boolean(obj.isEmailVerified),
    emailVerificationToken: obj.emailVerificationToken || null,
    emailVerificationExpires: obj.emailVerificationExpires ? toIso(obj.emailVerificationExpires) : null,
    resetPasswordToken: obj.resetPasswordToken || null,
    resetPasswordExpires: obj.resetPasswordExpires ? toIso(obj.resetPasswordExpires) : null,
    googleId: obj.googleId || null,
    blockedUsers: (obj.blockedUsers || []).map(toIdString),
    contacts: (obj.contacts || []).map(toIdString),
    fcmTokens: obj.fcmTokens || [],
    settings: {
      ...defaultUserSettings(),
      ...(obj.settings || {}),
      privacy: {
        ...defaultUserSettings().privacy,
        ...(obj.settings?.privacy || {}),
      },
      notifications: {
        ...defaultUserSettings().notifications,
        ...(obj.settings?.notifications || {}),
      },
    },
    createdAt: toIso(obj.createdAt),
    updatedAt: toIso(obj.updatedAt),
  };
}

function mapSqliteUser(row: any): StoredUserRecord {
  const parsed = JSON.parse(row.data);
  return {
    ...parsed,
    id: row.id,
    name: row.name,
    username: row.username,
    email: row.email,
    password: row.password ?? undefined,
    googleId: row.googleId ?? null,
    isOnline: Boolean(row.isOnline),
    lastSeen: row.lastSeen,
    isEmailVerified: Boolean(row.isEmailVerified),
    emailVerificationToken: row.emailVerificationToken ?? null,
    emailVerificationExpires: row.emailVerificationExpires ?? null,
    resetPasswordToken: row.resetPasswordToken ?? null,
    resetPasswordExpires: row.resetPasswordExpires ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function sanitizeUser(user: StoredUserRecord, viewerId?: string): PublicUserDTO {
  const isSelf = viewerId === user.id;
  if (isSelf) {
    return {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      avatar: user.avatar,
      bio: user.bio,
      statusText: user.statusText,
      isOnline: user.isOnline,
      lastSeen: user.lastSeen,
      isEmailVerified: user.isEmailVerified,
      blockedUsers: user.blockedUsers,
      contacts: user.contacts,
      settings: user.settings,
      createdAt: user.createdAt,
    };
  }

  const isBlocked = viewerId ? user.blockedUsers.includes(viewerId) : false;
  const isContact = viewerId ? user.contacts.includes(viewerId) : false;
  const photoVis = user.settings?.privacy?.profilePhotoVisibility ?? 'everyone';
  const lastSeenVis = user.settings?.privacy?.lastSeenVisibility ?? 'everyone';

  const canSeePhoto =
    !isBlocked && (photoVis === 'everyone' || (photoVis === 'contacts' && isContact));
  const canSeeLastSeen =
    !isBlocked && (lastSeenVis === 'everyone' || (lastSeenVis === 'contacts' && isContact));

  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    avatar: canSeePhoto ? user.avatar : '',
    bio: isBlocked ? '' : user.bio,
    statusText: isBlocked ? '' : user.statusText,
    isOnline: canSeeLastSeen ? user.isOnline : false,
    lastSeen: canSeeLastSeen ? user.lastSeen : '',
    isEmailVerified: user.isEmailVerified,
    createdAt: user.createdAt,
  };
}

// ======================= USERS =======================

export async function createUser(input: {
  name: string;
  username: string;
  email: string;
  password?: string;
  avatar?: string;
  googleId?: string | null;
  isEmailVerified?: boolean;
  emailVerificationToken?: string | null;
  emailVerificationExpires?: string | null;
}): Promise<StoredUserRecord> {
  const now = new Date().toISOString();
  const settings = defaultUserSettings();

  if (isMongoMode()) {
    const doc = await UserModel.create({
      name: input.name,
      username: input.username,
      email: input.email,
      password: input.password,
      avatar: input.avatar || '',
      googleId: input.googleId || undefined,
      isEmailVerified: Boolean(input.isEmailVerified),
      emailVerificationToken: input.emailVerificationToken || undefined,
      emailVerificationExpires: input.emailVerificationExpires
        ? new Date(input.emailVerificationExpires)
        : undefined,
      settings,
    });
    return mapMongoUser(doc);
  }

  const id = newId();
  const record: StoredUserRecord = {
    id,
    name: input.name,
    username: input.username.toLowerCase(),
    email: input.email.toLowerCase(),
    password: input.password,
    avatar: input.avatar || '',
    bio: 'Available on Relay',
    statusText: '',
    isOnline: false,
    lastSeen: now,
    isEmailVerified: Boolean(input.isEmailVerified),
    emailVerificationToken: input.emailVerificationToken || null,
    emailVerificationExpires: input.emailVerificationExpires || null,
    resetPasswordToken: null,
    resetPasswordExpires: null,
    googleId: input.googleId || null,
    blockedUsers: [],
    contacts: [],
    fcmTokens: [],
    settings,
    createdAt: now,
    updatedAt: now,
  };

  const db = getSqliteDb();
  const { password: _p, emailVerificationToken: _e, resetPasswordToken: _r, ...jsonPart } = record;
  db.prepare(
    `INSERT INTO users (id, name, username, email, password, googleId, isOnline, lastSeen, isEmailVerified, emailVerificationToken, emailVerificationExpires, resetPasswordToken, resetPasswordExpires, data, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    record.id,
    record.name,
    record.username,
    record.email,
    record.password ?? null,
    record.googleId ?? null,
    0,
    record.lastSeen,
    record.isEmailVerified ? 1 : 0,
    record.emailVerificationToken ?? null,
    record.emailVerificationExpires ?? null,
    null,
    null,
    JSON.stringify(jsonPart),
    record.createdAt,
    record.updatedAt
  );
  return record;
}

export async function findUserById(id: string): Promise<StoredUserRecord | null> {
  if (!id) return null;
  if (isMongoMode()) {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await UserModel.findById(id);
    return doc ? mapMongoUser(doc) : null;
  }
  const row = getSqliteDb().prepare('SELECT * FROM users WHERE id = ?').get(id);
  return row ? mapSqliteUser(row) : null;
}

export async function findUsersByIds(ids: string[]): Promise<Map<string, StoredUserRecord>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  const map = new Map<string, StoredUserRecord>();
  if (unique.length === 0) return map;

  if (isMongoMode()) {
    const validIds = unique.filter((i) => mongoose.isValidObjectId(i));
    if (validIds.length === 0) return map;
    const docs = await UserModel.find({ _id: { $in: validIds } });
    for (const d of docs) {
      const mapped = mapMongoUser(d);
      map.set(mapped.id, mapped);
    }
    return map;
  }

  const placeholders = unique.map(() => '?').join(',');
  const rows = getSqliteDb()
    .prepare(`SELECT * FROM users WHERE id IN (${placeholders})`)
    .all(...unique);
  for (const row of rows) {
    const mapped = mapSqliteUser(row);
    map.set(mapped.id, mapped);
  }
  return map;
}

export async function findUserByEmail(email: string, includePassword = false): Promise<StoredUserRecord | null> {
  const normalized = email.trim().toLowerCase();
  if (isMongoMode()) {
    const q = UserModel.findOne({ email: normalized });
    if (includePassword) {
      q.select('+password +emailVerificationToken +resetPasswordToken');
    }
    const doc = await q;
    return doc ? mapMongoUser(doc) : null;
  }
  const row = getSqliteDb().prepare('SELECT * FROM users WHERE email = ?').get(normalized);
  return row ? mapSqliteUser(row) : null;
}

export async function findUserByUsername(username: string): Promise<StoredUserRecord | null> {
  const normalized = username.trim().toLowerCase();
  if (isMongoMode()) {
    const doc = await UserModel.findOne({ username: normalized });
    return doc ? mapMongoUser(doc) : null;
  }
  const row = getSqliteDb().prepare('SELECT * FROM users WHERE username = ?').get(normalized);
  return row ? mapSqliteUser(row) : null;
}

export async function findUserByVerificationToken(token: string): Promise<StoredUserRecord | null> {
  if (isMongoMode()) {
    const doc = await UserModel.findOne({ emailVerificationToken: token }).select(
      '+emailVerificationToken +emailVerificationExpires'
    );
    return doc ? mapMongoUser(doc) : null;
  }
  const row = getSqliteDb()
    .prepare('SELECT * FROM users WHERE emailVerificationToken = ?')
    .get(token);
  return row ? mapSqliteUser(row) : null;
}

export async function findUserByResetToken(token: string): Promise<StoredUserRecord | null> {
  if (isMongoMode()) {
    const doc = await UserModel.findOne({ resetPasswordToken: token }).select(
      '+resetPasswordToken +resetPasswordExpires'
    );
    return doc ? mapMongoUser(doc) : null;
  }
  const row = getSqliteDb().prepare('SELECT * FROM users WHERE resetPasswordToken = ?').get(token);
  return row ? mapSqliteUser(row) : null;
}

export async function updateUser(
  id: string,
  patch: Partial<StoredUserRecord>
): Promise<StoredUserRecord | null> {
  const existing = await findUserById(id);
  if (!existing) return null;

  const updated: StoredUserRecord = {
    ...existing,
    ...patch,
    settings: patch.settings
      ? {
          ...existing.settings,
          ...patch.settings,
          privacy: { ...existing.settings.privacy, ...(patch.settings.privacy || {}) },
          notifications: { ...existing.settings.notifications, ...(patch.settings.notifications || {}) },
        }
      : existing.settings,
    updatedAt: new Date().toISOString(),
  };

  if (isMongoMode()) {
    const doc = await UserModel.findByIdAndUpdate(
      id,
      {
        $set: {
          name: updated.name,
          username: updated.username,
          email: updated.email,
          ...(patch.password !== undefined ? { password: updated.password } : {}),
          avatar: updated.avatar,
          bio: updated.bio,
          statusText: updated.statusText,
          isOnline: updated.isOnline,
          lastSeen: new Date(updated.lastSeen),
          isEmailVerified: updated.isEmailVerified,
          emailVerificationToken: updated.emailVerificationToken ?? undefined,
          emailVerificationExpires: updated.emailVerificationExpires
            ? new Date(updated.emailVerificationExpires)
            : undefined,
          resetPasswordToken: updated.resetPasswordToken ?? undefined,
          resetPasswordExpires: updated.resetPasswordExpires
            ? new Date(updated.resetPasswordExpires)
            : undefined,
          googleId: updated.googleId ?? undefined,
          blockedUsers: updated.blockedUsers,
          contacts: updated.contacts,
          fcmTokens: updated.fcmTokens,
          settings: updated.settings,
        },
      },
      { new: true }
    );
    return doc ? mapMongoUser(doc) : null;
  }

  const { password: _p, emailVerificationToken: _e, resetPasswordToken: _r, ...jsonPart } = updated;
  getSqliteDb()
    .prepare(
      `UPDATE users SET name = ?, username = ?, email = ?, password = ?, googleId = ?, isOnline = ?, lastSeen = ?, isEmailVerified = ?, emailVerificationToken = ?, emailVerificationExpires = ?, resetPasswordToken = ?, resetPasswordExpires = ?, data = ?, updatedAt = ? WHERE id = ?`
    )
    .run(
      updated.name,
      updated.username,
      updated.email,
      updated.password ?? null,
      updated.googleId ?? null,
      updated.isOnline ? 1 : 0,
      updated.lastSeen,
      updated.isEmailVerified ? 1 : 0,
      updated.emailVerificationToken ?? null,
      updated.emailVerificationExpires ?? null,
      updated.resetPasswordToken ?? null,
      updated.resetPasswordExpires ?? null,
      JSON.stringify(jsonPart),
      updated.updatedAt,
      id
    );

  return updated;
}

export async function setUserPresence(id: string, isOnline: boolean): Promise<void> {
  const now = new Date().toISOString();
  if (isMongoMode()) {
    if (!mongoose.isValidObjectId(id)) return;
    await UserModel.findByIdAndUpdate(id, {
      $set: { isOnline, lastSeen: new Date(now) },
    });
    return;
  }
  getSqliteDb()
    .prepare('UPDATE users SET isOnline = ?, lastSeen = ?, updatedAt = ? WHERE id = ?')
    .run(isOnline ? 1 : 0, now, now, id);
}

export async function searchUsers(query: string, excludeUserId: string, limit = 30): Promise<PublicUserDTO[]> {
  const q = query.trim().toLowerCase();
  if (isMongoMode()) {
    const filter: any = { _id: { $ne: excludeUserId } };
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { username: regex }, { email: regex }];
    }
    const docs = await UserModel.find(filter)
      .sort({ isOnline: -1, lastSeen: -1 })
      .limit(limit);
    return docs.map((d) => sanitizeUser(mapMongoUser(d), excludeUserId));
  }

  let rows: any[];
  if (q) {
    const pattern = `%${q}%`;
    rows = getSqliteDb()
      .prepare(
        `SELECT * FROM users WHERE id != ? AND (LOWER(name) LIKE ? OR LOWER(username) LIKE ? OR LOWER(email) LIKE ?) ORDER BY isOnline DESC, lastSeen DESC LIMIT ?`
      )
      .all(excludeUserId, pattern, pattern, pattern, limit);
  } else {
    rows = getSqliteDb()
      .prepare(`SELECT * FROM users WHERE id != ? ORDER BY isOnline DESC, lastSeen DESC LIMIT ?`)
      .all(excludeUserId, limit);
  }
  return rows.map((r) => sanitizeUser(mapSqliteUser(r), excludeUserId));
}

export async function toggleBlockUser(currentUserId: string, targetUserId: string): Promise<string[]> {
  const user = await findUserById(currentUserId);
  if (!user) return [];
  const exists = user.blockedUsers.includes(targetUserId);
  const blockedUsers = exists
    ? user.blockedUsers.filter((id) => id !== targetUserId)
    : [...user.blockedUsers, targetUserId];
  await updateUser(currentUserId, { blockedUsers });
  return blockedUsers;
}

export async function toggleContactUser(currentUserId: string, targetUserId: string): Promise<string[]> {
  const user = await findUserById(currentUserId);
  if (!user) return [];
  const exists = user.contacts.includes(targetUserId);
  const contacts = exists
    ? user.contacts.filter((id) => id !== targetUserId)
    : [...user.contacts, targetUserId];
  await updateUser(currentUserId, { contacts });
  return contacts;
}

// ======================= REFRESH TOKENS =======================

export async function saveRefreshToken(tokenHash: string, userId: string, expiresAt: Date): Promise<void> {
  if (isMongoMode()) {
    // Store in a lightweight collection or reuse sqlite-free in-memory/mongo collection
    const db = mongoose.connection.db;
    if (db) {
      await db.collection('refresh_tokens').insertOne({
        tokenHash,
        userId,
        expiresAt,
        createdAt: new Date(),
      });
    }
    return;
  }
  getSqliteDb()
    .prepare('INSERT OR REPLACE INTO refresh_tokens (tokenHash, userId, expiresAt, createdAt) VALUES (?, ?, ?, ?)')
    .run(tokenHash, userId, expiresAt.toISOString(), new Date().toISOString());
}

export async function findRefreshToken(tokenHash: string): Promise<{ userId: string; expiresAt: string } | null> {
  if (isMongoMode()) {
    const db = mongoose.connection.db;
    if (!db) return null;
    const doc = await db.collection('refresh_tokens').findOne({ tokenHash });
    if (!doc) return null;
    return { userId: String(doc.userId), expiresAt: new Date(doc.expiresAt).toISOString() };
  }
  const row = getSqliteDb()
    .prepare('SELECT userId, expiresAt FROM refresh_tokens WHERE tokenHash = ?')
    .get(tokenHash) as { userId: string; expiresAt: string } | undefined;
  return row || null;
}

export async function deleteRefreshToken(tokenHash: string): Promise<void> {
  if (isMongoMode()) {
    const db = mongoose.connection.db;
    if (db) await db.collection('refresh_tokens').deleteOne({ tokenHash });
    return;
  }
  getSqliteDb().prepare('DELETE FROM refresh_tokens WHERE tokenHash = ?').run(tokenHash);
}

export async function deleteUserRefreshTokens(userId: string): Promise<void> {
  if (isMongoMode()) {
    const db = mongoose.connection.db;
    if (db) await db.collection('refresh_tokens').deleteMany({ userId });
    return;
  }
  getSqliteDb().prepare('DELETE FROM refresh_tokens WHERE userId = ?').run(userId);
}

// ======================= CHATS =======================

function mapMongoChat(doc: any): StoredChatRecord {
  const obj = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(obj._id || obj.id),
    participants: (obj.participants || []).map(toIdString),
    isGroup: Boolean(obj.isGroup),
    groupName: obj.groupName || '',
    groupDescription: obj.groupDescription || '',
    groupAvatar: obj.groupAvatar || '',
    admins: (obj.admins || []).map(toIdString),
    moderators: (obj.moderators || []).map(toIdString),
    createdBy: obj.createdBy ? toIdString(obj.createdBy) : undefined,
    latestMessage: obj.latestMessage ? toIdString(obj.latestMessage) : null,
    archivedBy: (obj.archivedBy || []).map(toIdString),
    mutedBy: (obj.mutedBy || []).map((m: any) => ({
      user: toIdString(m.user),
      mutedUntil: m.mutedUntil ? toIso(m.mutedUntil) : null,
    })),
    clearedAt: (obj.clearedAt || []).map((c: any) => ({
      user: toIdString(c.user),
      timestamp: toIso(c.timestamp),
    })),
    deletedBy: (obj.deletedBy || []).map(toIdString),
    createdAt: toIso(obj.createdAt),
    updatedAt: toIso(obj.updatedAt),
  };
}

function mapSqliteChat(row: any): StoredChatRecord {
  const parsed = JSON.parse(row.data);
  return {
    ...parsed,
    id: row.id,
    isGroup: Boolean(row.isGroup),
    latestMessage: row.latestMessageId ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function findChatRecordById(chatId: string): Promise<StoredChatRecord | null> {
  if (!chatId) return null;
  if (isMongoMode()) {
    if (!mongoose.isValidObjectId(chatId)) return null;
    const doc = await ChatModel.findById(chatId);
    return doc ? mapMongoChat(doc) : null;
  }
  const row = getSqliteDb().prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
  return row ? mapSqliteChat(row) : null;
}

export async function findDirectChatRecord(userA: string, userB: string): Promise<StoredChatRecord | null> {
  if (isMongoMode()) {
    const doc = await ChatModel.findOne({
      isGroup: false,
      participants: { $all: [userA, userB], $size: 2 },
    });
    return doc ? mapMongoChat(doc) : null;
  }

  const rows = getSqliteDb()
    .prepare(
      `SELECT c.* FROM chats c
       INNER JOIN chat_participants cp1 ON c.id = cp1.chatId AND cp1.userId = ?
       INNER JOIN chat_participants cp2 ON c.id = cp2.chatId AND cp2.userId = ?
       WHERE c.isGroup = 0`
    )
    .all(userA, userB);

  for (const row of rows) {
    const chat = mapSqliteChat(row);
    if (chat.participants.length === 2) return chat;
  }
  return null;
}

export async function saveNewChat(record: Omit<StoredChatRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<StoredChatRecord> {
  const now = new Date().toISOString();
  if (isMongoMode()) {
    const doc = await ChatModel.create({
      ...record,
      latestMessage: record.latestMessage || undefined,
    });
    return mapMongoChat(doc);
  }

  const id = newId();
  const full: StoredChatRecord = {
    ...record,
    id,
    createdAt: now,
    updatedAt: now,
  };
  const db = getSqliteDb();
  db.prepare(
    `INSERT INTO chats (id, isGroup, latestMessageId, data, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(full.id, full.isGroup ? 1 : 0, full.latestMessage ?? null, JSON.stringify(full), full.createdAt, full.updatedAt);

  const insertCp = db.prepare('INSERT OR IGNORE INTO chat_participants (chatId, userId) VALUES (?, ?)');
  for (const uid of full.participants) {
    insertCp.run(full.id, uid);
  }
  return full;
}

export async function updateChatRecord(
  chatId: string,
  patch: Partial<StoredChatRecord>
): Promise<StoredChatRecord | null> {
  const existing = await findChatRecordById(chatId);
  if (!existing) return null;

  const updated: StoredChatRecord = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  if (isMongoMode()) {
    const doc = await ChatModel.findByIdAndUpdate(
      chatId,
      {
        $set: {
          participants: updated.participants,
          groupName: updated.groupName,
          groupDescription: updated.groupDescription,
          groupAvatar: updated.groupAvatar,
          admins: updated.admins,
          moderators: updated.moderators,
          latestMessage: updated.latestMessage || undefined,
          archivedBy: updated.archivedBy,
          mutedBy: updated.mutedBy.map((m) => ({
            user: m.user,
            mutedUntil: m.mutedUntil ? new Date(m.mutedUntil) : null,
          })),
          clearedAt: updated.clearedAt.map((c) => ({
            user: c.user,
            timestamp: new Date(c.timestamp),
          })),
          deletedBy: updated.deletedBy,
        },
      },
      { new: true }
    );
    return doc ? mapMongoChat(doc) : null;
  }

  const db = getSqliteDb();
  db.prepare(`UPDATE chats SET latestMessageId = ?, data = ?, updatedAt = ? WHERE id = ?`).run(
    updated.latestMessage ?? null,
    JSON.stringify(updated),
    updated.updatedAt,
    chatId
  );

  if (patch.participants) {
    db.prepare('DELETE FROM chat_participants WHERE chatId = ?').run(chatId);
    const insertCp = db.prepare('INSERT OR IGNORE INTO chat_participants (chatId, userId) VALUES (?, ?)');
    for (const uid of updated.participants) {
      insertCp.run(chatId, uid);
    }
  }
  return updated;
}

async function hydrateChats(records: StoredChatRecord[], viewerId: string): Promise<ChatDTO[]> {
  const userIds = new Set<string>();
  const latestMsgIds: string[] = [];

  for (const c of records) {
    c.participants.forEach((p) => userIds.add(p));
    if (c.latestMessage) latestMsgIds.push(c.latestMessage);
  }

  const latestMessagesMap = new Map<string, StoredMessageRecord>();
  for (const msgId of latestMsgIds) {
    const msg = await findMessageRecordById(msgId);
    if (msg) {
      latestMessagesMap.set(msg.id, msg);
      userIds.add(msg.sender);
    }
  }

  const usersMap = await findUsersByIds(Array.from(userIds));
  const result: ChatDTO[] = [];

  for (const chat of records) {
    const clearedEntry = chat.clearedAt.find((c) => c.user === viewerId);
    const latestRaw = chat.latestMessage ? latestMessagesMap.get(chat.latestMessage) : undefined;
    let latestDto: MessageDTO | null = null;
    if (
      latestRaw &&
      !latestRaw.deletedFor.includes(viewerId) &&
      (!clearedEntry || new Date(latestRaw.createdAt) > new Date(clearedEntry.timestamp))
    ) {
      latestDto = await hydrateSingleMessage(latestRaw, viewerId, usersMap);
    }

    const unreadCount = await countUnreadMessages(chat.id, viewerId, clearedEntry?.timestamp);
    const muteEntry = chat.mutedBy.find((m) => m.user === viewerId);
    const isMuted = Boolean(
      muteEntry && (!muteEntry.mutedUntil || new Date(muteEntry.mutedUntil) > new Date())
    );

    result.push({
      id: chat.id,
      participants: chat.participants
        .map((id) => usersMap.get(id))
        .filter((u): u is StoredUserRecord => Boolean(u))
        .map((u) => sanitizeUser(u, viewerId)),
      isGroup: chat.isGroup,
      groupName: chat.groupName,
      groupDescription: chat.groupDescription,
      groupAvatar: chat.groupAvatar,
      admins: chat.admins,
      moderators: chat.moderators,
      createdBy: chat.createdBy,
      latestMessage: latestDto,
      unreadCount,
      isArchived: chat.archivedBy.includes(viewerId),
      isMuted,
      mutedUntil: muteEntry?.mutedUntil ?? null,
      createdAt: chat.createdAt,
      updatedAt: chat.updatedAt,
    });
  }

  return result;
}

export async function getUserChats(viewerId: string): Promise<ChatDTO[]> {
  let records: StoredChatRecord[];
  if (isMongoMode()) {
    const docs = await ChatModel.find({
      participants: viewerId,
      deletedBy: { $ne: viewerId },
    }).sort({ updatedAt: -1 });
    records = docs.map(mapMongoChat);
  } else {
    const rows = getSqliteDb()
      .prepare(
        `SELECT c.* FROM chats c
         INNER JOIN chat_participants cp ON c.id = cp.chatId
         WHERE cp.userId = ?
         ORDER BY c.updatedAt DESC`
      )
      .all(viewerId);
    records = rows.map(mapSqliteChat).filter((c) => !c.deletedBy.includes(viewerId));
  }
  return hydrateChats(records, viewerId);
}

export async function getHydratedChatById(chatId: string, viewerId: string): Promise<ChatDTO | null> {
  const record = await findChatRecordById(chatId);
  if (!record || !record.participants.includes(viewerId)) return null;
  const hydrated = await hydrateChats([record], viewerId);
  return hydrated[0] || null;
}

// ======================= MESSAGES =======================

function mapMongoMessage(doc: any): StoredMessageRecord {
  const obj = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(obj._id || obj.id),
    sender: toIdString(obj.sender),
    chat: toIdString(obj.chat),
    content: obj.content || '',
    messageType: obj.messageType || 'text',
    attachments: obj.attachments || [],
    replyTo: obj.replyTo ? toIdString(obj.replyTo) : null,
    forwardedFrom: obj.forwardedFrom ? toIdString(obj.forwardedFrom) : null,
    isForwarded: Boolean(obj.isForwarded),
    reactions: (obj.reactions || []).map((r: any) => ({
      emoji: r.emoji,
      users: (r.users || []).map(toIdString),
    })),
    pinnedBy: obj.pinnedBy ? toIdString(obj.pinnedBy) : null,
    pinnedAt: obj.pinnedAt ? toIso(obj.pinnedAt) : null,
    starredBy: (obj.starredBy || []).map(toIdString),
    deliveredTo: (obj.deliveredTo || []).map(toIdString),
    readBy: (obj.readBy || []).map(toIdString),
    isEdited: Boolean(obj.isEdited),
    editedAt: obj.editedAt ? toIso(obj.editedAt) : null,
    deletedFor: (obj.deletedFor || []).map(toIdString),
    deletedForEveryone: Boolean(obj.deletedForEveryone),
    createdAt: toIso(obj.createdAt),
    updatedAt: toIso(obj.updatedAt),
  };
}

function mapSqliteMessage(row: any): StoredMessageRecord {
  const parsed = JSON.parse(row.data);
  return {
    ...parsed,
    id: row.id,
    chat: row.chatId,
    sender: row.senderId,
    content: row.content,
    messageType: row.messageType,
    deletedForEveryone: Boolean(row.deletedForEveryone),
    pinnedBy: row.pinnedBy ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function findMessageRecordById(messageId: string): Promise<StoredMessageRecord | null> {
  if (!messageId) return null;
  if (isMongoMode()) {
    if (!mongoose.isValidObjectId(messageId)) return null;
    const doc = await MessageModel.findById(messageId);
    return doc ? mapMongoMessage(doc) : null;
  }
  const row = getSqliteDb().prepare('SELECT * FROM messages WHERE id = ?').get(messageId);
  return row ? mapSqliteMessage(row) : null;
}

async function hydrateSingleMessage(
  msg: StoredMessageRecord,
  viewerId: string,
  usersCache?: Map<string, StoredUserRecord>
): Promise<MessageDTO> {
  const neededIds = [msg.sender];
  let replyRecord: StoredMessageRecord | null = null;
  if (msg.replyTo) {
    replyRecord = await findMessageRecordById(msg.replyTo);
    if (replyRecord) neededIds.push(replyRecord.sender);
  }

  const users = usersCache || (await findUsersByIds(neededIds));
  for (const uid of neededIds) {
    if (!users.has(uid)) {
      const u = await findUserById(uid);
      if (u) users.set(uid, u);
    }
  }

  const senderUser = users.get(msg.sender);
  let replyDto: MessageDTO | null = null;
  if (replyRecord && !replyRecord.deletedFor.includes(viewerId)) {
    const replySender = users.get(replyRecord.sender);
    replyDto = {
      id: replyRecord.id,
      sender: replySender ? sanitizeUser(replySender, viewerId) : replyRecord.sender,
      chat: replyRecord.chat,
      content: replyRecord.deletedForEveryone ? 'This message was deleted' : replyRecord.content,
      messageType: replyRecord.messageType,
      attachments: replyRecord.deletedForEveryone ? [] : replyRecord.attachments,
      replyTo: null,
      forwardedFrom: replyRecord.forwardedFrom,
      isForwarded: replyRecord.isForwarded,
      reactions: [],
      starredBy: [],
      deliveredTo: [],
      readBy: [],
      isEdited: replyRecord.isEdited,
      deletedFor: [],
      deletedForEveryone: replyRecord.deletedForEveryone,
      createdAt: replyRecord.createdAt,
      updatedAt: replyRecord.updatedAt,
    };
  }

  return {
    id: msg.id,
    sender: senderUser ? sanitizeUser(senderUser, viewerId) : msg.sender,
    chat: msg.chat,
    content: msg.deletedForEveryone ? 'This message was deleted' : msg.content,
    messageType: msg.deletedForEveryone ? 'text' : msg.messageType,
    attachments: msg.deletedForEveryone ? [] : msg.attachments,
    replyTo: replyDto,
    forwardedFrom: msg.forwardedFrom,
    isForwarded: msg.isForwarded,
    reactions: msg.deletedForEveryone ? [] : msg.reactions,
    pinnedBy: msg.pinnedBy ?? null,
    pinnedAt: msg.pinnedAt ?? null,
    starredBy: msg.starredBy,
    deliveredTo: msg.deliveredTo,
    readBy: msg.readBy,
    isEdited: msg.isEdited,
    editedAt: msg.editedAt ?? null,
    deletedFor: msg.deletedFor,
    deletedForEveryone: msg.deletedForEveryone,
    createdAt: msg.createdAt,
    updatedAt: msg.updatedAt,
  };
}

export async function hydrateMessages(
  records: StoredMessageRecord[],
  viewerId: string
): Promise<MessageDTO[]> {
  const userIds = new Set<string>();
  records.forEach((m) => userIds.add(m.sender));
  const usersMap = await findUsersByIds(Array.from(userIds));
  return Promise.all(records.map((m) => hydrateSingleMessage(m, viewerId, usersMap)));
}

export async function createMessageRecord(input: {
  sender: string;
  chat: string;
  content: string;
  messageType: MessageType;
  attachments?: AttachmentDTO[];
  replyTo?: string | null;
  forwardedFrom?: string | null;
  isForwarded?: boolean;
}): Promise<StoredMessageRecord> {
  const now = new Date().toISOString();
  if (isMongoMode()) {
    const doc = await MessageModel.create({
      sender: input.sender,
      chat: input.chat,
      content: input.content,
      messageType: input.messageType,
      attachments: input.attachments || [],
      replyTo: input.replyTo || undefined,
      forwardedFrom: input.forwardedFrom || undefined,
      isForwarded: Boolean(input.isForwarded),
      deliveredTo: [input.sender],
      readBy: [input.sender],
    });
    const mapped = mapMongoMessage(doc);
    await ChatModel.findByIdAndUpdate(input.chat, {
      $set: { latestMessage: doc._id, deletedBy: [] },
    });
    return mapped;
  }

  const id = newId();
  const full: StoredMessageRecord = {
    id,
    sender: input.sender,
    chat: input.chat,
    content: input.content,
    messageType: input.messageType,
    attachments: input.attachments || [],
    replyTo: input.replyTo || null,
    forwardedFrom: input.forwardedFrom || null,
    isForwarded: Boolean(input.isForwarded),
    reactions: [],
    pinnedBy: null,
    pinnedAt: null,
    starredBy: [],
    deliveredTo: [input.sender],
    readBy: [input.sender],
    isEdited: false,
    editedAt: null,
    deletedFor: [],
    deletedForEveryone: false,
    createdAt: now,
    updatedAt: now,
  };

  getSqliteDb()
    .prepare(
      `INSERT INTO messages (id, chatId, senderId, content, messageType, deletedForEveryone, pinnedBy, data, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      full.id,
      full.chat,
      full.sender,
      full.content,
      full.messageType,
      0,
      null,
      JSON.stringify(full),
      full.createdAt,
      full.updatedAt
    );

  // Update chat latestMessage & restore chat if deleted by a recipient
  const chat = await findChatRecordById(input.chat);
  if (chat) {
    await updateChatRecord(input.chat, {
      latestMessage: full.id,
      deletedBy: [],
    });
  }

  return full;
}

export async function updateMessageRecord(
  messageId: string,
  patch: Partial<StoredMessageRecord>
): Promise<StoredMessageRecord | null> {
  const existing = await findMessageRecordById(messageId);
  if (!existing) return null;

  const updated: StoredMessageRecord = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  if (isMongoMode()) {
    const doc = await MessageModel.findByIdAndUpdate(
      messageId,
      {
        $set: {
          content: updated.content,
          reactions: updated.reactions,
          pinnedBy: updated.pinnedBy || undefined,
          pinnedAt: updated.pinnedAt ? new Date(updated.pinnedAt) : undefined,
          starredBy: updated.starredBy,
          deliveredTo: updated.deliveredTo,
          readBy: updated.readBy,
          isEdited: updated.isEdited,
          editedAt: updated.editedAt ? new Date(updated.editedAt) : undefined,
          deletedFor: updated.deletedFor,
          deletedForEveryone: updated.deletedForEveryone,
          ...(updated.pinnedBy === null ? { $unset: { pinnedBy: 1, pinnedAt: 1 } } : {}),
        },
      },
      { new: true }
    );
    return doc ? mapMongoMessage(doc) : null;
  }

  getSqliteDb()
    .prepare(
      `UPDATE messages SET content = ?, deletedForEveryone = ?, pinnedBy = ?, data = ?, updatedAt = ? WHERE id = ?`
    )
    .run(
      updated.content,
      updated.deletedForEveryone ? 1 : 0,
      updated.pinnedBy ?? null,
      JSON.stringify(updated),
      updated.updatedAt,
      messageId
    );
  return updated;
}

export async function getChatMessages(options: {
  chatId: string;
  viewerId: string;
  before?: string;
  limit?: number;
  query?: string;
}): Promise<{ messages: MessageDTO[]; hasMore: boolean }> {
  const limit = Math.min(options.limit || 40, 100);
  const chat = await findChatRecordById(options.chatId);
  const clearedEntry = chat?.clearedAt.find((c) => c.user === options.viewerId);

  let records: StoredMessageRecord[] = [];
  if (isMongoMode()) {
    const filter: any = {
      chat: options.chatId,
      deletedFor: { $ne: options.viewerId },
    };
    if (clearedEntry) {
      filter.createdAt = { ...(filter.createdAt || {}), $gt: new Date(clearedEntry.timestamp) };
    }
    if (options.before) {
      filter.createdAt = { ...(filter.createdAt || {}), $lt: new Date(options.before) };
    }
    if (options.query) {
      const escaped = options.query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.content = new RegExp(escaped, 'i');
      filter.deletedForEveryone = false;
    }
    const docs = await MessageModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit + 1);
    records = docs.map(mapMongoMessage);
  } else {
    const conditions = ['chatId = ?'];
    const params: any[] = [options.chatId];

    if (clearedEntry) {
      conditions.push('createdAt > ?');
      params.push(clearedEntry.timestamp);
    }
    if (options.before) {
      conditions.push('createdAt < ?');
      params.push(options.before);
    }
    if (options.query) {
      conditions.push('LOWER(content) LIKE ? AND deletedForEveryone = 0');
      params.push(`%${options.query.trim().toLowerCase()}%`);
    }

    const rows = getSqliteDb()
      .prepare(`SELECT * FROM messages WHERE ${conditions.join(' AND ')} ORDER BY createdAt DESC LIMIT ?`)
      .all(...params, limit + 30);

    records = rows
      .map(mapSqliteMessage)
      .filter((m) => !m.deletedFor.includes(options.viewerId))
      .slice(0, limit + 1);
  }

  const hasMore = records.length > limit;
  const page = records.slice(0, limit).reverse();
  const hydrated = await hydrateMessages(page, options.viewerId);
  return { messages: hydrated, hasMore };
}

export async function getPinnedMessages(chatId: string, viewerId: string): Promise<MessageDTO[]> {
  let records: StoredMessageRecord[];
  if (isMongoMode()) {
    const docs = await MessageModel.find({
      chat: chatId,
      pinnedBy: { $ne: null },
      deletedFor: { $ne: viewerId },
      deletedForEveryone: false,
    }).sort({ pinnedAt: -1 });
    records = docs.map(mapMongoMessage);
  } else {
    const rows = getSqliteDb()
      .prepare('SELECT * FROM messages WHERE chatId = ? AND pinnedBy IS NOT NULL AND deletedForEveryone = 0 ORDER BY updatedAt DESC')
      .all(chatId);
    records = rows.map(mapSqliteMessage).filter((m) => !m.deletedFor.includes(viewerId));
  }
  return hydrateMessages(records, viewerId);
}

export async function getStarredMessages(viewerId: string): Promise<MessageDTO[]> {
  let records: StoredMessageRecord[];
  if (isMongoMode()) {
    const docs = await MessageModel.find({
      starredBy: viewerId,
      deletedFor: { $ne: viewerId },
      deletedForEveryone: false,
    })
      .sort({ createdAt: -1 })
      .limit(100);
    records = docs.map(mapMongoMessage);
  } else {
    const rows = getSqliteDb()
      .prepare('SELECT * FROM messages WHERE deletedForEveryone = 0 ORDER BY createdAt DESC LIMIT 500')
      .all();
    records = rows
      .map(mapSqliteMessage)
      .filter((m) => m.starredBy.includes(viewerId) && !m.deletedFor.includes(viewerId))
      .slice(0, 100);
  }
  return hydrateMessages(records, viewerId);
}

export async function getChatMedia(chatId: string, viewerId: string): Promise<MessageDTO[]> {
  let records: StoredMessageRecord[];
  if (isMongoMode()) {
    const docs = await MessageModel.find({
      chat: chatId,
      messageType: { $in: ['image', 'video', 'audio', 'voice', 'pdf', 'document'] },
      deletedFor: { $ne: viewerId },
      deletedForEveryone: false,
    })
      .sort({ createdAt: -1 })
      .limit(100);
    records = docs.map(mapMongoMessage);
  } else {
    const rows = getSqliteDb()
      .prepare(
        `SELECT * FROM messages WHERE chatId = ? AND messageType IN ('image','video','audio','voice','pdf','document') AND deletedForEveryone = 0 ORDER BY createdAt DESC LIMIT 100`
      )
      .all(chatId);
    records = rows.map(mapSqliteMessage).filter((m) => !m.deletedFor.includes(viewerId));
  }
  return hydrateMessages(records, viewerId);
}

export async function countUnreadMessages(
  chatId: string,
  viewerId: string,
  clearedAtIso?: string
): Promise<number> {
  if (isMongoMode()) {
    const filter: any = {
      chat: chatId,
      sender: { $ne: viewerId },
      readBy: { $ne: viewerId },
      deletedFor: { $ne: viewerId },
      deletedForEveryone: false,
    };
    if (clearedAtIso) {
      filter.createdAt = { $gt: new Date(clearedAtIso) };
    }
    return MessageModel.countDocuments(filter);
  }

  const rows = clearedAtIso
    ? getSqliteDb()
        .prepare(
          'SELECT * FROM messages WHERE chatId = ? AND senderId != ? AND deletedForEveryone = 0 AND createdAt > ?'
        )
        .all(chatId, viewerId, clearedAtIso)
    : getSqliteDb()
        .prepare('SELECT * FROM messages WHERE chatId = ? AND senderId != ? AND deletedForEveryone = 0')
        .all(chatId, viewerId);

  let count = 0;
  for (const row of rows) {
    const msg = mapSqliteMessage(row);
    if (!msg.readBy.includes(viewerId) && !msg.deletedFor.includes(viewerId)) {
      count += 1;
    }
  }
  return count;
}

export async function markChatMessagesDelivered(chatId: string, userId: string): Promise<string[]> {
  if (isMongoMode()) {
    const msgs = await MessageModel.find({
      chat: chatId,
      sender: { $ne: userId },
      deliveredTo: { $ne: userId },
    }).select('_id');
    const ids = msgs.map((m) => String(m._id));
    if (ids.length > 0) {
      await MessageModel.updateMany(
        { _id: { $in: ids } },
        { $addToSet: { deliveredTo: userId } }
      );
    }
    return ids;
  }

  const rows = getSqliteDb()
    .prepare('SELECT * FROM messages WHERE chatId = ? AND senderId != ?')
    .all(chatId, userId);
  const updatedIds: string[] = [];
  for (const row of rows) {
    const msg = mapSqliteMessage(row);
    if (!msg.deliveredTo.includes(userId)) {
      msg.deliveredTo.push(userId);
      await updateMessageRecord(msg.id, { deliveredTo: msg.deliveredTo });
      updatedIds.push(msg.id);
    }
  }
  return updatedIds;
}

export async function markChatMessagesRead(chatId: string, userId: string): Promise<string[]> {
  if (isMongoMode()) {
    const msgs = await MessageModel.find({
      chat: chatId,
      sender: { $ne: userId },
      readBy: { $ne: userId },
    }).select('_id');
    const ids = msgs.map((m) => String(m._id));
    if (ids.length > 0) {
      await MessageModel.updateMany(
        { _id: { $in: ids } },
        { $addToSet: { readBy: userId, deliveredTo: userId } }
      );
    }
    return ids;
  }

  const rows = getSqliteDb()
    .prepare('SELECT * FROM messages WHERE chatId = ? AND senderId != ?')
    .all(chatId, userId);
  const updatedIds: string[] = [];
  for (const row of rows) {
    const msg = mapSqliteMessage(row);
    if (!msg.readBy.includes(userId)) {
      const readBy = [...msg.readBy, userId];
      const deliveredTo = msg.deliveredTo.includes(userId)
        ? msg.deliveredTo
        : [...msg.deliveredTo, userId];
      await updateMessageRecord(msg.id, { readBy, deliveredTo });
      updatedIds.push(msg.id);
    }
  }
  return updatedIds;
}

export async function searchMessagesGlobal(viewerId: string, query: string): Promise<MessageDTO[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const chats = await getUserChats(viewerId);
  const chatIds = chats.map((c) => c.id);
  if (chatIds.length === 0) return [];

  let records: StoredMessageRecord[];
  if (isMongoMode()) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const docs = await MessageModel.find({
      chat: { $in: chatIds },
      content: new RegExp(escaped, 'i'),
      deletedFor: { $ne: viewerId },
      deletedForEveryone: false,
    })
      .sort({ createdAt: -1 })
      .limit(40);
    records = docs.map(mapMongoMessage);
  } else {
    const placeholders = chatIds.map(() => '?').join(',');
    const rows = getSqliteDb()
      .prepare(
        `SELECT * FROM messages WHERE chatId IN (${placeholders}) AND LOWER(content) LIKE ? AND deletedForEveryone = 0 ORDER BY createdAt DESC LIMIT 40`
      )
      .all(...chatIds, `%${q}%`);
    records = rows.map(mapSqliteMessage).filter((m) => !m.deletedFor.includes(viewerId));
  }
  return hydrateMessages(records, viewerId);
}

// ======================= CALLS =======================

interface StoredCallRecord {
  id: string;
  caller: string;
  chat?: string | null;
  participants: Array<{
    user: string;
    status: 'invited' | 'ringing' | 'accepted' | 'rejected' | 'missed' | 'ended';
    joinedAt?: string;
    leftAt?: string;
  }>;
  callType: 'audio' | 'video';
  status: 'ringing' | 'ongoing' | 'completed' | 'missed' | 'rejected' | 'cancelled';
  startedAt: string;
  endedAt?: string;
  duration: number;
  createdAt: string;
  updatedAt: string;
}

function mapMongoCall(doc: any): StoredCallRecord {
  const obj = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(obj._id || obj.id),
    caller: toIdString(obj.caller),
    chat: obj.chat ? toIdString(obj.chat) : null,
    participants: (obj.participants || []).map((p: any) => ({
      user: toIdString(p.user),
      status: p.status,
      joinedAt: p.joinedAt ? toIso(p.joinedAt) : undefined,
      leftAt: p.leftAt ? toIso(p.leftAt) : undefined,
    })),
    callType: obj.callType,
    status: obj.status,
    startedAt: toIso(obj.startedAt),
    endedAt: obj.endedAt ? toIso(obj.endedAt) : undefined,
    duration: Number(obj.duration || 0),
    createdAt: toIso(obj.createdAt),
    updatedAt: toIso(obj.updatedAt),
  };
}

export async function createCallRecord(input: {
  caller: string;
  chat?: string | null;
  participantIds: string[];
  callType: 'audio' | 'video';
}): Promise<StoredCallRecord> {
  const now = new Date().toISOString();
  const participants = input.participantIds.map((uid) => ({
    user: uid,
    status: 'ringing' as const,
  }));

  if (isMongoMode()) {
    const doc = await CallModel.create({
      caller: input.caller,
      chat: input.chat || undefined,
      participants,
      callType: input.callType,
      status: 'ringing',
      startedAt: new Date(now),
      duration: 0,
    });
    return mapMongoCall(doc);
  }

  const id = newId();
  const full: StoredCallRecord = {
    id,
    caller: input.caller,
    chat: input.chat || null,
    participants,
    callType: input.callType,
    status: 'ringing',
    startedAt: now,
    duration: 0,
    createdAt: now,
    updatedAt: now,
  };
  getSqliteDb()
    .prepare(
      'INSERT INTO calls (id, callerId, chatId, callType, status, data, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(full.id, full.caller, full.chat ?? null, full.callType, full.status, JSON.stringify(full), now, now);
  return full;
}

export async function findCallRecordById(callId: string): Promise<StoredCallRecord | null> {
  if (!callId) return null;
  if (isMongoMode()) {
    if (!mongoose.isValidObjectId(callId)) return null;
    const doc = await CallModel.findById(callId);
    return doc ? mapMongoCall(doc) : null;
  }
  const row = getSqliteDb().prepare('SELECT data FROM calls WHERE id = ?').get(callId) as
    | { data: string }
    | undefined;
  return row ? JSON.parse(row.data) : null;
}

export async function updateCallRecord(
  callId: string,
  patch: Partial<StoredCallRecord>
): Promise<StoredCallRecord | null> {
  const existing = await findCallRecordById(callId);
  if (!existing) return null;
  const updated: StoredCallRecord = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  if (isMongoMode()) {
    const doc = await CallModel.findByIdAndUpdate(
      callId,
      {
        $set: {
          status: updated.status,
          participants: updated.participants.map((p) => ({
            user: p.user,
            status: p.status,
            joinedAt: p.joinedAt ? new Date(p.joinedAt) : undefined,
            leftAt: p.leftAt ? new Date(p.leftAt) : undefined,
          })),
          endedAt: updated.endedAt ? new Date(updated.endedAt) : undefined,
          duration: updated.duration,
        },
      },
      { new: true }
    );
    return doc ? mapMongoCall(doc) : null;
  }

  getSqliteDb()
    .prepare('UPDATE calls SET status = ?, data = ?, updatedAt = ? WHERE id = ?')
    .run(updated.status, JSON.stringify(updated), updated.updatedAt, callId);
  return updated;
}

export async function getUserCalls(viewerId: string): Promise<CallDTO[]> {
  let records: StoredCallRecord[];
  if (isMongoMode()) {
    const docs = await CallModel.find({
      $or: [{ caller: viewerId }, { 'participants.user': viewerId }],
    })
      .sort({ createdAt: -1 })
      .limit(60);
    records = docs.map(mapMongoCall);
  } else {
    const rows = getSqliteDb()
      .prepare('SELECT data FROM calls ORDER BY createdAt DESC LIMIT 120')
      .all() as Array<{ data: string }>;
    records = rows
      .map((r) => JSON.parse(r.data) as StoredCallRecord)
      .filter((c) => c.caller === viewerId || c.participants.some((p) => p.user === viewerId))
      .slice(0, 60);
  }

  const userIds = new Set<string>();
  records.forEach((c) => {
    userIds.add(c.caller);
    c.participants.forEach((p) => userIds.add(p.user));
  });
  const usersMap = await findUsersByIds(Array.from(userIds));

  return records.map((c) => {
    const callerUser = usersMap.get(c.caller);
    return {
      id: c.id,
      caller: callerUser
        ? sanitizeUser(callerUser, viewerId)
        : {
            id: c.caller,
            name: 'Unknown User',
            username: 'unknown',
            email: '',
            avatar: '',
            bio: '',
            statusText: '',
            isOnline: false,
            lastSeen: '',
            isEmailVerified: false,
            createdAt: c.createdAt,
          },
      chat: c.chat ?? null,
      participants: c.participants.map((p) => {
        const pu = usersMap.get(p.user);
        return {
          user: pu
            ? sanitizeUser(pu, viewerId)
            : {
                id: p.user,
                name: 'Unknown User',
                username: 'unknown',
                email: '',
                avatar: '',
                bio: '',
                statusText: '',
                isOnline: false,
                lastSeen: '',
                isEmailVerified: false,
                createdAt: c.createdAt,
              },
          status: p.status,
          joinedAt: p.joinedAt,
          leftAt: p.leftAt,
        };
      }),
      callType: c.callType,
      status: c.status,
      startedAt: c.startedAt,
      endedAt: c.endedAt,
      duration: c.duration,
      createdAt: c.createdAt,
    };
  });
}

// ======================= NOTIFICATIONS & REPORTS =======================

export async function createNotificationRecord(input: {
  recipient: string;
  sender?: string | null;
  chat?: string | null;
  type: NotificationDTO['type'];
  title: string;
  message: string;
}): Promise<NotificationDTO> {
  const now = new Date().toISOString();
  let id: string;
  if (isMongoMode()) {
    const doc = await NotificationModel.create({
      recipient: input.recipient,
      sender: input.sender || undefined,
      chat: input.chat || undefined,
      type: input.type,
      title: input.title,
      message: input.message,
    });
    id = String(doc._id);
  } else {
    id = newId();
    const payload = {
      id,
      recipient: input.recipient,
      sender: input.sender || null,
      chat: input.chat || null,
      type: input.type,
      title: input.title,
      message: input.message,
      isRead: false,
      createdAt: now,
    };
    getSqliteDb()
      .prepare('INSERT INTO notifications (id, recipientId, isRead, data, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, input.recipient, 0, JSON.stringify(payload), now, now);
  }

  const senderUser = input.sender ? await findUserById(input.sender) : null;
  return {
    id,
    recipient: input.recipient,
    sender: senderUser ? sanitizeUser(senderUser, input.recipient) : null,
    chat: input.chat || null,
    type: input.type,
    title: input.title,
    message: input.message,
    isRead: false,
    createdAt: now,
  };
}

export async function getUserNotifications(viewerId: string): Promise<NotificationDTO[]> {
  let rawList: Array<{
    id: string;
    recipient: string;
    sender?: string | null;
    chat?: string | null;
    type: NotificationDTO['type'];
    title: string;
    message: string;
    isRead: boolean;
    createdAt: string;
  }>;

  if (isMongoMode()) {
    const docs = await NotificationModel.find({ recipient: viewerId })
      .sort({ createdAt: -1 })
      .limit(50);
    rawList = docs.map((d: any) => ({
      id: String(d._id),
      recipient: toIdString(d.recipient),
      sender: d.sender ? toIdString(d.sender) : null,
      chat: d.chat ? toIdString(d.chat) : null,
      type: d.type,
      title: d.title,
      message: d.message,
      isRead: Boolean(d.isRead),
      createdAt: toIso(d.createdAt),
    }));
  } else {
    const rows = getSqliteDb()
      .prepare('SELECT data, isRead FROM notifications WHERE recipientId = ? ORDER BY createdAt DESC LIMIT 50')
      .all(viewerId) as Array<{ data: string; isRead: number }>;
    rawList = rows.map((r) => ({ ...JSON.parse(r.data), isRead: Boolean(r.isRead) }));
  }

  const senderIds = rawList.map((n) => n.sender).filter((s): s is string => Boolean(s));
  const usersMap = await findUsersByIds(senderIds);

  return rawList.map((n) => ({
    id: n.id,
    recipient: n.recipient,
    sender: n.sender && usersMap.has(n.sender) ? sanitizeUser(usersMap.get(n.sender)!, viewerId) : null,
    chat: n.chat ?? null,
    type: n.type,
    title: n.title,
    message: n.message,
    isRead: n.isRead,
    createdAt: n.createdAt,
  }));
}

export async function markNotificationRead(id: string, viewerId: string): Promise<void> {
  if (isMongoMode()) {
    if (!mongoose.isValidObjectId(id)) return;
    await NotificationModel.updateOne({ _id: id, recipient: viewerId }, { $set: { isRead: true } });
    return;
  }
  getSqliteDb()
    .prepare('UPDATE notifications SET isRead = 1, updatedAt = ? WHERE id = ? AND recipientId = ?')
    .run(new Date().toISOString(), id, viewerId);
}

export async function markAllNotificationsRead(viewerId: string): Promise<void> {
  if (isMongoMode()) {
    await NotificationModel.updateMany({ recipient: viewerId, isRead: false }, { $set: { isRead: true } });
    return;
  }
  getSqliteDb()
    .prepare('UPDATE notifications SET isRead = 1, updatedAt = ? WHERE recipientId = ?')
    .run(new Date().toISOString(), viewerId);
}

export async function createReportRecord(input: {
  reporter: string;
  reportedUser: string;
  chat?: string;
  reason: string;
  details?: string;
}): Promise<void> {
  const now = new Date().toISOString();
  if (isMongoMode()) {
    await ReportModel.create({
      reporter: input.reporter,
      reportedUser: input.reportedUser,
      chat: input.chat || undefined,
      reason: input.reason,
      details: input.details || '',
    });
    return;
  }
  const id = newId();
  getSqliteDb()
    .prepare('INSERT INTO reports (id, reporterId, reportedUserId, data, createdAt) VALUES (?, ?, ?, ?, ?)')
    .run(id, input.reporter, input.reportedUser, JSON.stringify({ id, ...input, createdAt: now }), now);
}
