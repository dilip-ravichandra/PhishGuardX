import { Schema, model, Types, type InferSchemaType, type HydratedDocument } from 'mongoose';

export const SCAN_TYPES = ['email', 'url', 'domain'] as const;
export type ScanType = (typeof SCAN_TYPES)[number];

export const VERDICTS = ['phishing', 'suspicious', 'legitimate'] as const;
export type Verdict = (typeof VERDICTS)[number];

const riskIndicatorSchema = new Schema(
  {
    label: { type: String, required: true },
    severity: { type: String, enum: ['high', 'medium', 'low'], required: true },
    explanation: { type: String, required: true }
  },
  { _id: false }
);

const emailMetadataSchema = new Schema(
  {
    subject: { type: String, default: '' },
    sender: { type: String, default: '' },
    recipient: { type: String, default: '' },
    date: { type: String, default: '' },
    hasAttachments: { type: Boolean, default: false },
    urlCount: { type: Number, default: 0 }
  },
  { _id: false }
);

const scanSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    scanType: { type: String, enum: SCAN_TYPES, required: true },
    inputText: { type: String, required: true },
    emailMetadata: { type: emailMetadataSchema, default: null },

    // AI result
    prediction: { type: String, enum: VERDICTS, required: true },
    confidence: { type: Number, required: true },
    riskScore: { type: Number, required: true, min: 0, max: 100 },
    riskIndicators: { type: [riskIndicatorSchema], default: [] },
    modelVersion: { type: String, required: true },

    // Technical analysis (SPF/DKIM/DMARC populated in later milestone)
    technicalAnalysis: { type: Schema.Types.Mixed, default: null }
  },
  { timestamps: true }
);

// Index for fast scan history queries
scanSchema.index({ userId: 1, createdAt: -1 });

export type ScanDocument = HydratedDocument<InferSchemaType<typeof scanSchema>>;
export { Types as MongooseTypes };
export const ScanModel = model('Scan', scanSchema);
