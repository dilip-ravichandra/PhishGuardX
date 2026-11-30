import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getEmbeddedModel, normalize } from '../../src/ai/embedded-model';

interface Golden {
  text: string;
  label: number;
  prob: number;
}

const golden: Golden[] = JSON.parse(readFileSync(path.join(__dirname, '..', 'fixtures', 'model-golden.json'), 'utf8'));

describe('embedded model (Node port of the trained scikit-learn model)', () => {
  const model = getEmbeddedModel();

  it('loads the exported weights', () => {
    expect(model.version).toBe('tfidf-lr-v1+rules');
    expect((model.report as { test_metrics: { accuracy: number } }).test_metrics.accuracy).toBeGreaterThan(0.98);
  });

  it.each(golden.map((g, i) => [i, g] as const))('matches Python predict_proba on held-out email #%i', (_i, g) => {
    expect(Math.abs(model.probability(g.text) - g.prob)).toBeLessThan(1e-6);
  });

  it('normalizes URLs, emails and long numbers like the Python pipeline', () => {
    expect(normalize('Visit https://x.example/a?b=1 or mail Bob@Example.com, ref 123456\n\tNOW')).toBe(
      'visit urltoken or mail emailtoken , ref numtoken now'
    );
  });

  it('flags an obvious phishing email and explains why', () => {
    const r = model.predict(
      'Your account has been suspended',
      'Dear customer, verify your account immediately at http://198.51.100.7/login or it will be closed.',
      'security@bank-alerts.xyz'
    );
    expect(r.prediction).toBe('phishing');
    expect(r.risk_score).toBeGreaterThanOrEqual(70);
    expect(r.indicators.map((i) => i.label)).toEqual(expect.arrayContaining(['Urgent action language', 'Suspicious URL patterns']));
    expect(r.indicators.some((i) => i.label.startsWith('AI signal'))).toBe(true);
  });

  it('keeps an ordinary email legitimate', () => {
    const r = model.predict('Lunch on Friday?', 'Hi Sam, are you free for lunch on Friday at 12:30? Cheers, Priya', 'priya@contoso.com');
    expect(r.prediction).toBe('legitimate');
    expect(r.risk_score).toBeLessThan(40);
  });
});
