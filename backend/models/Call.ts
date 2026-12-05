import mongoose, { Schema, type Document } from 'mongoose';

export interface ICall extends Document {
  caller: mongoose.Types.ObjectId;
  chat?: mongoose.Types.ObjectId;
  participants: Array<{
    user: mongoose.Types.ObjectId;
    status: 'invited' | 'ringing' | 'accepted' | 'rejected' | 'missed' | 'ended';
    joinedAt?: Date;
    leftAt?: Date;
  }>;
  callType: 'audio' | 'video';
  status: 'ringing' | 'ongoing' | 'completed' | 'missed' | 'rejected' | 'cancelled';
  startedAt: Date;
  endedAt?: Date;
  duration: number;
  createdAt: Date;
  updatedAt: Date;
}

const callSchema = new Schema<ICall>(
  {
    caller: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    chat: { type: Schema.Types.ObjectId, ref: 'Chat' },
    participants: [
      {
        user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        status: {
          type: String,
          enum: ['invited', 'ringing', 'accepted', 'rejected', 'missed', 'ended'],
          default: 'ringing',
        },
        joinedAt: { type: Date },
        leftAt: { type: Date },
      },
    ],
    callType: { type: String, enum: ['audio', 'video'], required: true },
    status: {
      type: String,
      enum: ['ringing', 'ongoing', 'completed', 'missed', 'rejected', 'cancelled'],
      default: 'ringing',
      index: true,
    },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date },
    duration: { type: Number, default: 0 },
  },
  { timestamps: true }
);

callSchema.index({ caller: 1, createdAt: -1 });
callSchema.index({ 'participants.user': 1, createdAt: -1 });

export const CallModel = mongoose.models.Call || mongoose.model<ICall>('Call', callSchema);
