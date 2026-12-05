import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import mongoose from 'mongoose';
import { env } from './env.ts';

let sqliteDb: DatabaseSync | null = null;
let mongoConnected = false;

export function isMongoMode(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}

export function getSqliteDb(): DatabaseSync {
  if (!sqliteDb) {
    throw new Error('SQLite database is not initialized');
  }
  return sqliteDb;
}

function initSqlite(): DatabaseSync {
  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, 'relay.sqlite');
  const db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password TEXT,
      googleId TEXT,
      isOnline INTEGER NOT NULL DEFAULT 0,
      lastSeen TEXT NOT NULL,
      isEmailVerified INTEGER NOT NULL DEFAULT 0,
      emailVerificationToken TEXT,
      emailVerificationExpires TEXT,
      resetPasswordToken TEXT,
      resetPasswordExpires TEXT,
      data TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
    CREATE INDEX IF NOT EXISTS idx_users_google ON users(googleId);

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      tokenHash TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      expiresAt TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_rt_user ON refresh_tokens(userId);

    CREATE TABLE IF NOT EXISTS chats (
      id TEXT PRIMARY KEY,
      isGroup INTEGER NOT NULL DEFAULT 0,
      latestMessageId TEXT,
      data TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_chats_updated ON chats(updatedAt DESC);

    CREATE TABLE IF NOT EXISTS chat_participants (
      chatId TEXT NOT NULL,
      userId TEXT NOT NULL,
      PRIMARY KEY (chatId, userId)
    );
    CREATE INDEX IF NOT EXISTS idx_cp_user ON chat_participants(userId);

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      chatId TEXT NOT NULL,
      senderId TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      messageType TEXT NOT NULL DEFAULT 'text',
      deletedForEveryone INTEGER NOT NULL DEFAULT 0,
      pinnedBy TEXT,
      data TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_messages_chat_created ON messages(chatId, createdAt DESC);
    CREATE INDEX IF NOT EXISTS idx_messages_content ON messages(content);

    CREATE TABLE IF NOT EXISTS calls (
      id TEXT PRIMARY KEY,
      callerId TEXT NOT NULL,
      chatId TEXT,
      callType TEXT NOT NULL,
      status TEXT NOT NULL,
      data TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_calls_caller ON calls(callerId, createdAt DESC);

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      recipientId TEXT NOT NULL,
      isRead INTEGER NOT NULL DEFAULT 0,
      data TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notif_recipient ON notifications(recipientId, createdAt DESC);

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporterId TEXT NOT NULL,
      reportedUserId TEXT NOT NULL,
      data TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
  `);

  return db;
}

export async function connectDatabase(): Promise<void> {
  if (env.mongodbUri) {
    try {
      await mongoose.connect(env.mongodbUri, {
        serverSelectionTimeoutMS: 8000,
      });
      mongoConnected = true;
      console.log('[db] Connected to MongoDB via Mongoose');
      return;
    } catch (err) {
      console.error('[db] MongoDB connection failed, falling back to local SQLite store:', err);
    }
  }

  sqliteDb = initSqlite();
  mongoConnected = false;
  console.log('[db] Initialized persistent local SQLite store (data/relay.sqlite)');
}
