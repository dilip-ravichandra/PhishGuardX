"""
Model registry — decides at startup whether to use the real DistilBERT model
or the rule-based fallback, and exposes a single `get_classifier()` function
that the FastAPI route calls.
"""

from __future__ import annotations

import logging

from app.core.config import settings
from app.schemas.predict import PredictRequest, PredictResponse

logger = logging.getLogger(__name__)

# Module-level singleton, populated during application startup.
_classifier = None


def load_classifier() -> None:
    """
    Called once during FastAPI startup (see main.py). Sets the module-level
    _classifier based on whether MODEL_PATH is configured.
    """
    global _classifier

    # Preferred: trained TF-IDF + LogisticRegression hybrid (training/train_sklearn.py)
    if settings.sklearn_model_path.exists():
        try:
            from app.inference.sklearn_model import SklearnHybridClassifier
            _classifier = SklearnHybridClassifier(settings.sklearn_model_path)
            logger.info("Classifier: trained sklearn hybrid (%s)", settings.sklearn_model_path)
            return
        except Exception as exc:
            logger.warning("Failed to load sklearn model (%s): %s", settings.sklearn_model_path, exc)

    if settings.model_path and settings.model_path.exists():
        try:
            from app.inference.distilbert_model import DistilBertClassifier
            _classifier = DistilBertClassifier(settings.model_path, device=settings.device)
            logger.info("Classifier: DistilBERT (%s)", settings.model_path)
            return
        except Exception as exc:
            logger.warning(
                "Failed to load DistilBERT model (%s) — falling back to rule-based classifier. "
                "Error: %s", settings.model_path, exc
            )
    else:
        if settings.model_path:
            logger.warning(
                "MODEL_PATH=%s does not exist — falling back to rule-based classifier",
                settings.model_path,
            )
        else:
            logger.info("MODEL_PATH not set — using rule-based classifier (development mode)")

    from app.inference.rule_based import classify as rule_classify

    class _RuleBasedWrapper:
        def predict(self, subject: str, body: str, sender: str) -> PredictResponse:
            return rule_classify(subject=subject, body=body, sender=sender)

    _classifier = _RuleBasedWrapper()


def get_classifier():
    """Return the active classifier. Raises if load_classifier() was never called."""
    if _classifier is None:
        raise RuntimeError("Classifier not loaded. Call load_classifier() during app startup.")
    return _classifier


def run_prediction(request: PredictRequest) -> PredictResponse:
    """Convenience wrapper called by the FastAPI route."""
    clf = get_classifier()
    return clf.predict(
        subject=request.subject,
        body=request.body,
        sender=request.sender,
    )
