import mongoose, { Schema, type Document } from 'mongoose';

export interface IUserSettings {
  theme: 'light' | 'dark' | 'system';
  privacy: {
    lastSeenVisibility: 'everyone' | 'contacts' | 'nobody';
    profilePhotoVisibility: 'everyone' | 'contacts' | 'nobody';
    readReceipts: boolean;
  };
  notifications: {
    soundEnabled: boolean;
    desktopEnabled: boolean;
    messagePreview: boolean;
  };
}

export interface IUser extends Document {
  name: string;
  username: string;
  email: string;
  password?: string;
  avatar: string;
  bio: string;
  statusText: string;
  isOnline: boolean;
  lastSeen: Date;
  isEmailVerified: boolean;
  emailVerificationToken?: string;
  emailVerificationExpires?: Date;
  resetPasswordToken?: string;
  resetPasswordExpires?: Date;
  googleId?: string;
  blockedUsers: mongoose.Types.ObjectId[];
  contacts: mongoose.Types.ObjectId[];
  fcmTokens: string[];
  settings: IUserSettings;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 32,
      index: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: { type: String, select: false },
    avatar: { type: String, default: '' },
    bio: { type: String, default: 'Available on Relay', maxlength: 220 },
    statusText: { type: String, default: '', maxlength: 80 },
    isOnline: { type: Boolean, default: false, index: true },
    lastSeen: { type: Date, default: Date.now },
    isEmailVerified: { type: Boolean, default: false },
    emailVerificationToken: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
    googleId: { type: String, sparse: true, index: true },
    blockedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    contacts: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    fcmTokens: [{ type: String }],
    settings: {
      theme: { type: String, enum: ['light', 'dark', 'system'], default: 'light' },
      privacy: {
        lastSeenVisibility: {
          type: String,
          enum: ['everyone', 'contacts', 'nobody'],
          default: 'everyone',
        },
        profilePhotoVisibility: {
          type: String,
          enum: ['everyone', 'contacts', 'nobody'],
          default: 'everyone',
        },
        readReceipts: { type: Boolean, default: true },
      },
      notifications: {
        soundEnabled: { type: Boolean, default: true },
        desktopEnabled: { type: Boolean, default: true },
        messagePreview: { type: Boolean, default: true },
      },
    },
  },
  { timestamps: true }
);

userSchema.index({ name: 'text', username: 'text', email: 'text' });

export const UserModel = mongoose.models.User || mongoose.model<IUser>('User', userSchema);
