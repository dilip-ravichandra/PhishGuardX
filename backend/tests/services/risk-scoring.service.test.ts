import { computeVerdict } from '../../src/services/risk-scoring.service';
import type { AiPredictResponse } from '../../src/ai/ai-service.client';

function makeAiResult(overrides: Partial<AiPredictResponse> = {}): AiPredictResponse {
  return {
    prediction: 'legitimate',
    confidence: 0.8,
    risk_score: 10,
    indicators: [],
    model_version: 'rule-based-v1',
    ...overrides
  };
}

describe('computeVerdict', () => {
  it('returns phishing when prediction is phishing and score >= 70', () => {
    const result = computeVerdict(makeAiResult({ prediction: 'phishing', risk_score: 90 }));
    expect(result.verdict).toBe('phishing');
  });

  it('returns suspicious when prediction is phishing but score is 40-69', () => {
    const result = computeVerdict(makeAiResult({ prediction: 'phishing', risk_score: 55 }));
    expect(result.verdict).toBe('suspicious');
  });

  it('returns suspicious when prediction is phishing and score < 40', () => {
    const result = computeVerdict(makeAiResult({ prediction: 'phishing', risk_score: 30 }));
    expect(result.verdict).toBe('suspicious');
  });

  it('returns legitimate when prediction is legitimate and score < 40', () => {
    const result = computeVerdict(makeAiResult({ prediction: 'legitimate', risk_score: 5 }));
    expect(result.verdict).toBe('legitimate');
  });

  it('passes confidence and riskScore through', () => {
    const result = computeVerdict(makeAiResult({ prediction: 'phishing', risk_score: 80, confidence: 0.92 }));
    expect(result.riskScore).toBe(80);
    expect(result.confidence).toBe(0.92);
  });
});
