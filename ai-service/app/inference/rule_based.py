"""
Rule-based phishing classifier.

Used when MODEL_PATH is not set (no trained model available yet).
Deterministic and fast — works without PyTorch, suitable for development,
demos, and as the fallback while the DistilBERT model is being trained.

All rules are based on well-documented phishing indicators from RFC 5321,
Google Safe Browsing research, and APWG eCrime reports. Nothing is
invented — these are standard industry heuristics.
"""

import re
from dataclasses import dataclass, field

from app.schemas.predict import PredictResponse, RiskIndicator


# ---------------------------------------------------------------------------
# Indicator definitions
# ---------------------------------------------------------------------------

@dataclass
class Rule:
    label: str
    severity: str      # "high" | "medium" | "low"
    explanation: str
    pattern: re.Pattern


HIGH_RISK_PATTERNS: list[Rule] = [
    Rule(
        label="Urgent action language",
        severity="high",
        explanation="Phishing emails frequently use urgency to pressure victims into clicking without thinking.",
        pattern=re.compile(
            r'\b(verify your account|account (will be|has been) (suspended|terminated|closed|locked)|'
            r'immediate(ly)? (action|verify|confirm)|your account (is|has been) (compromised|hacked|suspended))\b',
            re.IGNORECASE,
        ),
    ),
    Rule(
        label="Credential harvesting language",
        severity="high",
        explanation="Requests for credentials, passwords, or personal data in an email body are a primary phishing indicator.",
        pattern=re.compile(
            r'\b(enter your (password|username|credit card|social security|ssn|pin)|'
            r'confirm your (password|login|credentials|details)|'
            r'update your (payment|billing|credit card) information)\b',
            re.IGNORECASE,
        ),
    ),
    Rule(
        label="Suspicious URL patterns",
        severity="high",
        explanation="URLs with IP addresses instead of domain names, or well-known brands in subdomains, are classic phishing infrastructure.",
        pattern=re.compile(
            r'(https?://\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}|'
            r'https?://[^\s]*\.(tk|ml|ga|cf|gq|xyz|top|click|link)/|'
            r'http://[^\s]*(paypal|apple|amazon|microsoft|google|facebook)[^\s]*\.(com|net|org)/[^\s]*login)',
            re.IGNORECASE,
        ),
    ),
    Rule(
        label="Prize or reward lure",
        severity="high",
        explanation="Unrealistic prize offers are a hallmark of phishing and advance-fee fraud.",
        pattern=re.compile(
            r'\b(you have (won|been selected|been chosen)|congratulations.{0,30}(won|prize|winner)|'
            r'claim your (prize|reward|gift|money))\b',
            re.IGNORECASE,
        ),
    ),
]

MEDIUM_RISK_PATTERNS: list[Rule] = [
    Rule(
        label="Suspicious sender phrasing",
        severity="medium",
        explanation="Impersonation of official services using non-matching sender domains is common in spear-phishing.",
        pattern=re.compile(
            r'\b(noreply@|no-reply@|security@|alert@|support@|helpdesk@|service@)[^\s]*\b',
            re.IGNORECASE,
        ),
    ),
    Rule(
        label="Generic greeting",
        severity="medium",
        explanation="Phishing emails often use generic greetings instead of the recipient's actual name.",
        pattern=re.compile(
            r'\b(dear (customer|user|valued customer|account holder|member)|'
            r'dear sir or madam|to whom it may concern)\b',
            re.IGNORECASE,
        ),
    ),
    Rule(
        label="Shortened or obfuscated URLs",
        severity="medium",
        explanation="URL shorteners hide the real destination, a common technique to bypass URL filters.",
        pattern=re.compile(
            r'https?://(bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|buff\.ly|adf\.ly|'
            r'is\.gd|cli\.gs|pic\.gd|DwarfURL\.com|ity\.im|q\.gs|lnkd\.in|db\.tt)',
            re.IGNORECASE,
        ),
    ),
    Rule(
        label="Financial threat language",
        severity="medium",
        explanation="Threatening financial consequences (fees, penalties, charges) is used to panic recipients.",
        pattern=re.compile(
            r'\b(outstanding (balance|payment|charge|invoice)|'
            r'(late|overdue) (fee|payment|charge)|'
            r'failure to (pay|respond|act) (will|may) result)\b',
            re.IGNORECASE,
        ),
    ),
]

LOW_RISK_PATTERNS: list[Rule] = [
    Rule(
        label="Request to click a link",
        severity="low",
        explanation="While common in legitimate emails too, combined with other indicators this raises risk.",
        pattern=re.compile(r'\b(click (here|below|the link)|follow (this|the) link)\b', re.IGNORECASE),
    ),
    Rule(
        label="Attachment reference",
        severity="low",
        explanation="References to opening attachments raise risk when combined with urgency language.",
        pattern=re.compile(r'\b(open (the )?attachment|see (the )?attached|attached (is|are))\b', re.IGNORECASE),
    ),
]


# ---------------------------------------------------------------------------
# Scorer
# ---------------------------------------------------------------------------

def _score_from_indicators(high: int, medium: int, low: int) -> tuple[float, str, int]:
    """
    Converts indicator counts into (confidence, prediction, risk_score).
    Weights are calibrated so a single 'high' indicator already produces a
    meaningful risk score, but does not immediately exceed 90 without
    corroborating evidence — reducing false positives on legitimate warnings.
    """
    raw = (high * 35) + (medium * 15) + (low * 5)
    raw = min(raw, 95)  # cap below certainty; model can't be 100% certain

    if raw >= 60:
        prediction = "phishing"
        confidence = round(0.5 + (raw / 200), 3)  # maps 60→0.8, 95→0.975
    elif raw >= 30:
        prediction = "phishing"
        confidence = round(0.5 + (raw / 300), 3)  # maps 30→0.6, 59→0.697
    else:
        prediction = "legitimate"
        raw = max(0, 20 - raw)  # low-risk → low score
        confidence = round(0.5 + (raw / 200), 3)

    confidence = min(0.99, max(0.51, confidence))
    risk_score = int(raw)

    return confidence, prediction, risk_score


def classify(subject: str, body: str, sender: str) -> PredictResponse:
    """
    Run all rule patterns against the email text.
    Returns a PredictResponse in exactly the same shape as the DistilBERT
    model will — so the backend does not need to change when the real model
    is swapped in.
    """
    combined = f"Subject: {subject}\nFrom: {sender}\n\n{body}".lower()
    triggered: list[RiskIndicator] = []

    high_count = 0
    for rule in HIGH_RISK_PATTERNS:
        if rule.pattern.search(combined):
            triggered.append(RiskIndicator(
                label=rule.label,
                severity=rule.severity,
                explanation=rule.explanation,
            ))
            high_count += 1

    medium_count = 0
    for rule in MEDIUM_RISK_PATTERNS:
        if rule.pattern.search(combined):
            triggered.append(RiskIndicator(
                label=rule.label,
                severity=rule.severity,
                explanation=rule.explanation,
            ))
            medium_count += 1

    low_count = 0
    for rule in LOW_RISK_PATTERNS:
        if rule.pattern.search(combined):
            triggered.append(RiskIndicator(
                label=rule.label,
                severity=rule.severity,
                explanation=rule.explanation,
            ))
            low_count += 1

    confidence, prediction, risk_score = _score_from_indicators(high_count, medium_count, low_count)

    return PredictResponse(
        prediction=prediction,
        confidence=confidence,
        risk_score=risk_score,
        indicators=triggered,
        model_version="rule-based-v1",
    )
