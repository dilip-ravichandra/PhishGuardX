from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.health import router as health_router
from app.api.predict import router as predict_router
from app.core.config import settings
from app.models.classifier import load_classifier


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load the classifier at startup so the first request isn't slow."""
    load_classifier()
    yield


app = FastAPI(
    title="PhishGuardX AI Service",
    description=(
        "AI inference microservice. Uses fine-tuned DistilBERT when MODEL_PATH "
        "is set; falls back to a rule-based classifier in development mode."
    ),
    version="0.2.0",
    lifespan=lifespan,
)

app.include_router(health_router, prefix="/api/v1")
app.include_router(predict_router, prefix="/api/v1")


@app.get("/")
def root() -> dict[str, str]:
    return {
        "service": "PhishGuardX AI Service",
        "status": "running",
        "model_path": str(settings.model_path) if settings.model_path else "rule-based (no MODEL_PATH set)",
    }
