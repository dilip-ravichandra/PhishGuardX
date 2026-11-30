"""
Hybrid classifier: trained TF-IDF + Logistic Regression model (see
training/train_sklearn.py) blended with the deterministic rule engine.

- The ML model contributes 70% of the risk score (learned from 17.5k real emails).
- The rule engine contributes 30% and supplies human-readable indicators.
- Explainability: the words/phrases with the largest positive contribution
  (tf-idf weight x model coefficient) are surfaced as "AI signal" indicators.
"""

from __future__ import annotations

import logging
import re
from pathlib import Path

import joblib
import numpy as np
from scipy.sparse import hstack

from app.inference.rule_based import HIGH_RISK_PATTERNS, LOW_RISK_PATTERNS, MEDIUM_RISK_PATTERNS
from app.schemas.predict import PredictResponse, RiskIndicator

logger = logging.getLogger(__name__)

URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
EMAIL_RE = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")
NUM_RE = re.compile(r"\b\d{4,}\b")
PLACEHOLDER_TOKENS = {"urltoken", "emailtoken", "numtoken"}
# Function words carry statistical weight but explain nothing to a human.
STOPWORDS = {
    "the", "you", "your", "yours", "our", "and", "for", "are", "this", "that", "with", "from", "have", "has",
    "will", "can", "all", "any", "not", "but", "was", "were", "been", "its", "his", "her", "they", "them",
    "who", "what", "which", "when", "how", "here", "there", "into", "out", "now", "just", "get", "out",
    "more", "than", "then", "also", "only", "very", "such", "some", "may", "per", "via", "one", "new",
}


def normalize(text: str) -> str:
    text = URL_RE.sub(" URLTOKEN ", text or "")
    text = EMAIL_RE.sub(" EMAILTOKEN ", text)
    text = NUM_RE.sub(" NUMTOKEN ", text)
    return re.sub(r"\s+", " ", text).strip().lower()


class SklearnHybridClassifier:
    def __init__(self, artifact_path: Path) -> None:
        # Security: joblib uses pickle. Only load artifacts produced locally by
        # training/train_sklearn.py - never a model file from an untrusted source.
        bundle = joblib.load(artifact_path)
        self._word = bundle["word_vec"]
        self._char = bundle["char_vec"]
        self._model = bundle["model"]
        self.version = f"{bundle.get('version', 'tfidf-lr')}+rules"
        n_word = len(self._word.vocabulary_)
        self._word_coef = self._model.coef_[0][:n_word]
        self._word_names = np.array(self._word.get_feature_names_out())
        logger.info("Loaded sklearn model %s (%d word features)", self.version, n_word)

    def _rule_hits(self, combined: str) -> tuple[int, list[RiskIndicator]]:
        raw, hits = 0, []
        for rules, weight in ((HIGH_RISK_PATTERNS, 35), (MEDIUM_RISK_PATTERNS, 15), (LOW_RISK_PATTERNS, 5)):
            for rule in rules:
                if rule.pattern.search(combined):
                    raw += weight
                    hits.append(RiskIndicator(label=rule.label, severity=rule.severity, explanation=rule.explanation))
        return min(raw, 95), hits

    def _ai_signals(self, word_vec_row) -> list[RiskIndicator]:
        row = word_vec_row.tocoo()
        contributions = [(row.data[i] * self._word_coef[j], j) for i, j in enumerate(row.col)]
        contributions = sorted((c for c in contributions if c[0] > 0), reverse=True)
        signals = []
        for score, j in contributions:
            term = self._word_names[j]
            if any(tok in term for tok in PLACEHOLDER_TOKENS) or len(term) < 3:
                continue
            words = term.split()
            if all(w in STOPWORDS for w in words) or (len(words) == 1 and len(term) < 4):
                continue
            signals.append(RiskIndicator(
                label=f'AI signal: "{term}"',
                severity="high" if score > 0.35 else "medium" if score > 0.15 else "low",
                explanation=f'The trained model associates "{term}" strongly with phishing emails it learned from.',
            ))
            if len(signals) == 4:
                break
        return signals

    def predict(self, subject: str, body: str, sender: str) -> PredictResponse:
        combined = f"Subject: {subject}\nFrom: {sender}\n\n{body}"
        norm = normalize(combined[:20000])
        word_row = self._word.transform([norm])
        features = hstack([word_row, self._char.transform([norm])]).tocsr()
        prob = float(self._model.predict_proba(features)[0, 1])

        rule_raw, indicators = self._rule_hits(combined.lower())
        risk = round(0.7 * prob * 100 + 0.3 * rule_raw)
        if prob >= 0.9:
            risk = max(risk, 75)
        if rule_raw >= 70:
            risk = max(risk, 70)
        risk = int(max(0, min(100, risk)))

        prediction = "phishing" if risk >= 50 else "legitimate"
        if prediction == "phishing":
            confidence = max(prob, risk / 100)
            indicators = indicators + self._ai_signals(word_row)
        else:
            confidence = max(1 - prob, 1 - risk / 100)

        return PredictResponse(
            prediction=prediction,
            confidence=round(min(0.99, max(0.5, confidence)), 3),
            risk_score=risk,
            indicators=indicators,
            model_version=self.version,
        )
