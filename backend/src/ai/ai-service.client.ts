import axios from 'axios';
import { config } from '../config/env';
import { logger } from '../utils/logger';
import { getEmbeddedModel } from './embedded-model';

export interface AiPredictRequest {
  subject: string;
  body: string;
  sender: string;
}

export interface RiskIndicator {
  label: string;
  severity: string;
  explanation: string;
}

export interface AiPredictResponse {
  prediction: 'phishing' | 'legitimate';
  confidence: number;
  risk_score: number;
  indicators: RiskIndicator[];
  model_version: string;
}

export interface AiModelInfo {
  active_model: string;
  training_report: Record<string, unknown> | null;
}

const aiClient = axios.create({
  baseURL: config.aiServiceUrl,
  timeout: 30_000, // 30s: model inference can be slow on CPU
  headers: { 'Content-Type': 'application/json' }
});

/**
 * AI_MODE:
 *  - "auto" (default): call the Python AI service; if it is unreachable, run the
 *    identical embedded model in-process so scanning never goes down.
 *  - "embedded": never call the service (serverless hosting such as Vercel).
 *  - "service": Python service only - fail if it is down.
 */
function embeddedPredict(request: AiPredictRequest): AiPredictResponse {
  return getEmbeddedModel().predict(request.subject, request.body, request.sender);
}

export const aiServiceClient = {
  async predict(request: AiPredictRequest): Promise<AiPredictResponse> {
    if (config.aiMode === 'embedded') return embeddedPredict(request);
    try {
      const { data } = await aiClient.post<AiPredictResponse>('/api/v1/predict', request);
      return data;
    } catch (error) {
      logger.error('AI service predict call failed', {
        message: error instanceof Error ? error.message : String(error)
      });
      if (config.aiMode === 'service') throw error;
      logger.warn('Falling back to the embedded model');
      return embeddedPredict(request);
    }
  },

  async modelInfo(): Promise<AiModelInfo> {
    const embedded = (): AiModelInfo => {
      const model = getEmbeddedModel();
      return { active_model: `${model.version} (embedded)`, training_report: model.report };
    };
    if (config.aiMode === 'embedded') return embedded();
    try {
      const { data } = await aiClient.get<AiModelInfo>('/api/v1/model-info', { timeout: 3000 });
      return data;
    } catch {
      return embedded();
    }
  }
};
