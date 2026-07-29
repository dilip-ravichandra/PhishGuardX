import type { AiPredictResponse } from '../ai/ai-service.client';
import type { Verdict } from '../models/scan.model';

export interface ScoredResult {
  verdict: Verdict;
  riskScore: number;
  confidence: number;
}

/**
 * Maps the raw AI prediction + score into a final, three-class verdict.
 *
 * Milestones 5 and 7 will enrich this with threat-intelligence and
 * Explainable AI signals respectively. For now (Milestones 3+4 combined
 * sprint) the AI output is the only evidence source.
 *
 * Thresholds per the reference UI's risk display (0–100 score bar):
 *   0–39   → legitimate
 *   40–69  → suspicious
 *   70–100 → phishing
 */
export function computeVerdict(aiResult: AiPredictResponse): ScoredResult {
  const score = aiResult.risk_score;

  let verdict: Verdict;
  if (aiResult.prediction === 'phishing' && score >= 70) {
    verdict = 'phishing';
  } else if (aiResult.prediction === 'phishing' || score >= 40) {
    verdict = 'suspicious';
  } else {
    verdict = 'legitimate';
  }

  return { verdict, riskScore: score, confidence: aiResult.confidence };
}
