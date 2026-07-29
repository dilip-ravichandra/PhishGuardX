from fastapi import APIRouter

from app.models.classifier import run_prediction
from app.schemas.predict import PredictRequest, PredictResponse

router = APIRouter()


@router.post("/predict", response_model=PredictResponse)
def predict(request: PredictRequest) -> PredictResponse:
    """
    Classify an email as phishing or legitimate.
    Backed by either the fine-tuned DistilBERT model (when MODEL_PATH is set)
    or the rule-based stand-in (development mode).
    """
    return run_prediction(request)
