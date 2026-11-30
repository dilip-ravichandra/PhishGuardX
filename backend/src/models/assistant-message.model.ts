import { Schema, model } from 'mongoose';

const assistantMessageSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    meta: { type: Schema.Types.Mixed, default: null }
  },
  { timestamps: true }
);

assistantMessageSchema.index({ userId: 1, createdAt: 1 });

export const AssistantMessageModel = model('AssistantMessage', assistantMessageSchema);
