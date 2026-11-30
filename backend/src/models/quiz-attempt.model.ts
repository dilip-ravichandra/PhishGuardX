import { Schema, model } from 'mongoose';

const quizAttemptSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    total: { type: Number, required: true },
    correct: { type: Number, required: true },
    scorePercent: { type: Number, required: true },
    durationSeconds: { type: Number, default: 0 },
    answers: [
      {
        _id: false,
        itemId: String,
        category: String,
        answer: String,
        correct: Boolean
      }
    ]
  },
  { timestamps: true }
);

quizAttemptSchema.index({ userId: 1, createdAt: -1 });

export const QuizAttemptModel = model('QuizAttempt', quizAttemptSchema);
