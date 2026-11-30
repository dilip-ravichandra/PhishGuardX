import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

const threatLookupSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['indicator', 'file'], default: 'indicator' },
    indicator: { type: String, required: true },
    indicatorType: { type: String, required: true },
    score: { type: Number, required: true },
    verdict: { type: String, enum: ['malicious', 'suspicious', 'clean'], required: true },
    report: { type: Schema.Types.Mixed, required: true }
  },
  { timestamps: true }
);

threatLookupSchema.index({ userId: 1, createdAt: -1 });

export type ThreatLookupDocument = HydratedDocument<InferSchemaType<typeof threatLookupSchema>>;
export const ThreatLookupModel = model('ThreatLookup', threatLookupSchema);
