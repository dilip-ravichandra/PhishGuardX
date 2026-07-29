"""
DistilBERT inference wrapper.

Loaded only when MODEL_PATH is set in .env. Produces the same PredictResponse
schema as rule_based.py — the backend and frontend do not need to change
when you swap in the real model.

Installation note: PyTorch and Transformers are NOT in requirements.txt
(the production service only needs FastAPI + Pydantic). You install them
on your training machine via requirements-training.txt. On the production
server, either:
  - Also install torch + transformers in the venv (larger image, slower startup), or
  - Ship the model as an ONNX export (recommended for CPU inference; see note below).

For v1.0 the simpler approach (just install transformers in the same venv) is fine.
"""

from __future__ import annotations

import logging
import re
from pathlib import Path

from app.schemas.predict import PredictResponse, RiskIndicator

logger = logging.getLogger(__name__)

# Lazy-import so the service boots without torch installed (falls back to rule-based).
try:
    import torch
    from transformers import DistilBertForSequenceClassification, DistilBertTokenizerFast
    _TORCH_AVAILABLE = True
except ImportError:
    _TORCH_AVAILABLE = False

# ---------------------------------------------------------------------------
# Attention-based keyword extractor (lightweight XAI)
# ---------------------------------------------------------------------------

_PHISHING_KEYWORDS = [
    r'\bverify\b', r'\bpassword\b', r'\burgent\b', r'\bsuspended\b',
    r'\bclick here\b', r'\bconfirm\b', r'\bwon\b', r'\bcongratulations\b',
    r'\bpayment\b', r'\bcredit card\b', r'\bimmediate(ly)?\b', r'\bsecurity alert\b',
    r'\baccount (locked|compromised|hacked)\b', r'\bbit\.ly\b', r'\btinyurl\b',
]
_KEYWORD_RE = re.compile('|'.join(_PHISHING_KEYWORDS), re.IGNORECASE)


def _extract_keyword_indicators(text: str) -> list[RiskIndicator]:
    """
    Scan email text for high-signal phishing keywords. This is a lightweight
    proxy for full attention visualization (SHAP / LIME from Volume 5 §48)
    which requires additional libraries. Replace with SHAP when available.
    """
    found = set(_KEYWORD_RE.findall(text.lower()))
    indicators = []
    for kw in sorted(found):
        indicators.append(RiskIndicator(
            label=f'Keyword: "{kw}"',
            severity='medium',
            explanation=f'The term "{kw}" is frequently observed in phishing emails.',
        ))
    return indicators


# ---------------------------------------------------------------------------
# Model wrapper
# ---------------------------------------------------------------------------

class DistilBertClassifier:
    """Wraps the fine-tuned DistilBERT model for single-sample inference."""

    MAX_LENGTH = 512

    def __init__(self, model_path: Path, device: str = 'cpu') -> None:
        if not _TORCH_AVAILABLE:
            raise RuntimeError(
                "PyTorch and Transformers are not installed. "
                "Run: pip install torch transformers"
            )

        self._device = torch.device(device)
        logger.info("Loading DistilBERT model from %s (device=%s)", model_path, device)

        self._tokenizer = DistilBertTokenizerFast.from_pretrained(str(model_path))
        self._model = DistilBertForSequenceClassification.from_pretrained(str(model_path))
        self._model.to(self._device)
        self._model.eval()

        logger.info("DistilBERT model loaded successfully")

    def predict(self, subject: str, body: str, sender: str) -> PredictResponse:
        text = f"Subject: {subject}\nFrom: {sender}\n\n{body}"
        text = text[:4000]  # guard against very long emails

        encoding = self._tokenizer(
            text,
            truncation=True,
            padding='max_length',
            max_length=self.MAX_LENGTH,
            return_tensors='pt',
        )
        input_ids = encoding['input_ids'].to(self._device)
        attention_mask = encoding['attention_mask'].to(self._device)

        with torch.no_grad():
            outputs = self._model(input_ids=input_ids, attention_mask=attention_mask)
            probs = torch.softmax(outputs.logits, dim=-1)[0]

        phishing_prob = float(probs[1].item())
        legitimate_prob = float(probs[0].item())

        if phishing_prob >= 0.5:
            prediction = "phishing"
            confidence = round(phishing_prob, 4)
        else:
            prediction = "legitimate"
            confidence = round(legitimate_prob, 4)

        risk_score = int(phishing_prob * 100)
        indicators = _extract_keyword_indicators(text) if prediction == 'phishing' else []

        return PredictResponse(
            prediction=prediction,
            confidence=confidence,
            risk_score=risk_score,
            indicators=indicators,
            model_version="distilbert-v1",
        )
