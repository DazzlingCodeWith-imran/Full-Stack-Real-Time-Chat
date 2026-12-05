import mongoose, { Schema, type Document } from 'mongoose';

export type MessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'audio'
  | 'voice'
  | 'pdf'
  | 'document'
  | 'system'
  | 'call';

export interface IAttachment {
  url: string;
  publicId?: string;
  name: string;
  mimeType: string;
  size: number;
  duration?: number;
}

export interface IReaction {
  emoji: string;
  users: mongoose.Types.ObjectId[];
}

export interface IMessage extends Document {
  sender: mongoose.Types.ObjectId;
  chat: mongoose.Types.ObjectId;
  content: string;
  messageType: MessageType;
  attachments: IAttachment[];
  replyTo?: mongoose.Types.ObjectId;
  forwardedFrom?: mongoose.Types.ObjectId;
  isForwarded: boolean;
  reactions: IReaction[];
  pinnedBy?: mongoose.Types.ObjectId;
  pinnedAt?: Date;
  starredBy: mongoose.Types.ObjectId[];
  deliveredTo: mongoose.Types.ObjectId[];
  readBy: mongoose.Types.ObjectId[];
  isEdited: boolean;
  editedAt?: Date;
  deletedFor: mongoose.Types.ObjectId[];
  deletedForEveryone: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const attachmentSchema = new Schema<IAttachment>(
  {
    url: { type: String, required: true },
    publicId: { type: String },
    name: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    duration: { type: Number },
  },
  { _id: false }
);

const messageSchema = new Schema<IMessage>(
  {
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    chat: { type: Schema.Types.ObjectId, ref: 'Chat', required: true, index: true },
    content: { type: String, default: '', maxlength: 8000 },
    messageType: {
      type: String,
      enum: ['text', 'image', 'video', 'audio', 'voice', 'pdf', 'document', 'system', 'call'],
      default: 'text',
    },
    attachments: [attachmentSchema],
    replyTo: { type: Schema.Types.ObjectId, ref: 'Message' },
    forwardedFrom: { type: Schema.Types.ObjectId, ref: 'Message' },
    isForwarded: { type: Boolean, default: false },
    reactions: [
      {
        emoji: { type: String, required: true },
        users: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      },
    ],
    pinnedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    pinnedAt: { type: Date },
    starredBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    deliveredTo: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    isEdited: { type: Boolean, default: false },
    editedAt: { type: Date },
    deletedFor: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    deletedForEveryone: { type: Boolean, default: false },
  },
  { timestamps: true }
);

messageSchema.index({ chat: 1, createdAt: -1 });
messageSchema.index({ content: 'text' });

export const MessageModel =
  mongoose.models.Message || mongoose.model<IMessage>('Message', messageSchema);
