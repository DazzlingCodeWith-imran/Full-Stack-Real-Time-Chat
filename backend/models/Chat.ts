import mongoose, { Schema, type Document } from 'mongoose';

export interface IChat extends Document {
  participants: mongoose.Types.ObjectId[];
  isGroup: boolean;
  groupName?: string;
  groupDescription?: string;
  groupAvatar?: string;
  admins: mongoose.Types.ObjectId[];
  moderators: mongoose.Types.ObjectId[];
  createdBy?: mongoose.Types.ObjectId;
  latestMessage?: mongoose.Types.ObjectId;
  archivedBy: mongoose.Types.ObjectId[];
  mutedBy: Array<{ user: mongoose.Types.ObjectId; mutedUntil?: Date | null }>;
  clearedAt: Array<{ user: mongoose.Types.ObjectId; timestamp: Date }>;
  deletedBy: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const chatSchema = new Schema<IChat>(
  {
    participants: [{ type: Schema.Types.ObjectId, ref: 'User', required: true, index: true }],
    isGroup: { type: Boolean, default: false, index: true },
    groupName: { type: String, trim: true, maxlength: 100 },
    groupDescription: { type: String, trim: true, maxlength: 300, default: '' },
    groupAvatar: { type: String, default: '' },
    admins: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    moderators: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    latestMessage: { type: Schema.Types.ObjectId, ref: 'Message' },
    archivedBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    mutedBy: [
      {
        user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        mutedUntil: { type: Date, default: null },
      },
    ],
    clearedAt: [
      {
        user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        timestamp: { type: Date, required: true },
      },
    ],
    deletedBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

chatSchema.index({ participants: 1, updatedAt: -1 });

export const ChatModel = mongoose.models.Chat || mongoose.model<IChat>('Chat', chatSchema);
