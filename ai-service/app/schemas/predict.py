from pydantic import BaseModel, ConfigDict, Field


class PredictRequest(BaseModel):
    subject: str = Field(default="", description="Email subject line")
    body: str = Field(default="", description="Plain-text body of the email")
    sender: str = Field(default="", description="Sender address from headers")
    full_text: str = Field(default="", description="Concatenated subject + body")


class RiskIndicator(BaseModel):
    label: str
    severity: str
    explanation: str


class PredictResponse(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    prediction: str
    confidence: float
    risk_score: int
    indicators: list[RiskIndicator]
    model_version: str
