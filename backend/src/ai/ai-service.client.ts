import axios from 'axios';
import { config } from '../config/env';
import { logger } from '../utils/logger';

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

const aiClient = axios.create({
  baseURL: config.aiServiceUrl,
  timeout: 30_000, // 30s: model inference can be slow on CPU
  headers: { 'Content-Type': 'application/json' }
});

export const aiServiceClient = {
  async predict(request: AiPredictRequest): Promise<AiPredictResponse> {
    try {
      const { data } = await aiClient.post<AiPredictResponse>('/api/v1/predict', request);
      return data;
    } catch (error) {
      logger.error('AI service predict call failed', {
        message: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }
};
