import json

from fastapi import APIRouter

from app.core.config import settings
from app.models.classifier import get_classifier, run_prediction
from app.schemas.predict import PredictRequest, PredictResponse

router = APIRouter()


@router.post("/predict", response_model=PredictResponse)
def predict(request: PredictRequest) -> PredictResponse:
    """
    Classify an email as phishing or legitimate using the trained hybrid
    model (falls back to DistilBERT or rules if the artifact is missing).
    """
    return run_prediction(request)


@router.get("/model-info")
def model_info() -> dict:
    """Active model version plus the metrics recorded at training time."""
    clf = get_classifier()
    report = None
    if settings.training_report_path.exists():
        report = json.loads(settings.training_report_path.read_text())
    return {
        "active_model": getattr(clf, "version", "rule-based-v1"),
        "training_report": report,
    }
