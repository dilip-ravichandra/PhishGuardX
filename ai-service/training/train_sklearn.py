"""
PhishGuardX - CPU-friendly classifier training (TF-IDF + Logistic Regression)
==============================================================================
Trains on the public "phishing-email-dataset" (18,650 labeled emails,
huggingface.co/datasets/zefang-liu/phishing-email-dataset) and writes a
single joblib artifact that the AI service loads at startup.

Why this model: it trains in seconds on a laptop CPU, is well calibrated,
and is explainable - every prediction can be traced to the exact words /
character patterns that pushed it toward "phishing" (used for the XAI
indicators in app/inference/sklearn_model.py).

Usage (from ai-service/):
    .venv/Scripts/python -I training/train_sklearn.py \
        --csv training/data/raw/Phishing_Email.csv \
        --out model_artifacts
"""

from __future__ import annotations

import argparse
import json
import re
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from scipy.sparse import hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split

SEED = 42
URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
EMAIL_RE = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")
NUM_RE = re.compile(r"\b\d{4,}\b")


def normalize(text: str) -> str:
    """Same normalization is applied at inference time (see sklearn_model.py)."""
    text = str(text or "")
    text = URL_RE.sub(" URLTOKEN ", text)
    text = EMAIL_RE.sub(" EMAILTOKEN ", text)
    text = NUM_RE.sub(" NUMTOKEN ", text)
    return re.sub(r"\s+", " ", text).strip().lower()


def load_dataset(csv_path: Path) -> pd.DataFrame:
    df = pd.read_csv(csv_path)
    df = df.rename(columns={"Email Text": "text", "Email Type": "type"})
    df = df.dropna(subset=["text", "type"])
    df["text"] = df["text"].astype(str)
    df = df[df["text"].str.strip().str.len() > 20]
    df = df[df["text"].str.lower() != "empty"]
    df["label"] = (df["type"].str.strip().str.lower() == "phishing email").astype(int)
    df = df.drop_duplicates(subset=["text"])
    return df[["text", "label"]].reset_index(drop=True)


def build_vectorizers() -> tuple[TfidfVectorizer, TfidfVectorizer]:
    word = TfidfVectorizer(
        ngram_range=(1, 2), min_df=2, max_df=0.9, max_features=60000,
        sublinear_tf=True, strip_accents="unicode",
    )
    char = TfidfVectorizer(
        analyzer="char_wb", ngram_range=(3, 5), min_df=3, max_features=60000,
        sublinear_tf=True,
    )
    return word, char


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", type=Path, required=True)
    parser.add_argument("--out", type=Path, default=Path("model_artifacts"))
    args = parser.parse_args()

    t0 = time.time()
    df = load_dataset(args.csv)
    print(f"Loaded {len(df)} emails  (phishing={int(df.label.sum())}, legitimate={int((1 - df.label).sum())})")

    df["norm"] = df["text"].map(normalize)
    train_df, temp_df = train_test_split(df, test_size=0.2, stratify=df.label, random_state=SEED)
    val_df, test_df = train_test_split(temp_df, test_size=0.5, stratify=temp_df.label, random_state=SEED)
    print(f"Split: train={len(train_df)} val={len(val_df)} test={len(test_df)}")

    word_vec, char_vec = build_vectorizers()
    X_train = hstack([word_vec.fit_transform(train_df.norm), char_vec.fit_transform(train_df.norm)]).tocsr()
    X_val = hstack([word_vec.transform(val_df.norm), char_vec.transform(val_df.norm)]).tocsr()
    X_test = hstack([word_vec.transform(test_df.norm), char_vec.transform(test_df.norm)]).tocsr()

    # Tune regularization strength on the validation split
    best = None
    for C in (0.5, 1.0, 2.0, 4.0, 8.0):
        clf = LogisticRegression(C=C, max_iter=3000, class_weight="balanced", solver="liblinear")
        clf.fit(X_train, train_df.label)
        f1 = f1_score(val_df.label, clf.predict(X_val))
        print(f"  C={C:<4} val F1={f1:.4f}")
        if best is None or f1 > best[0]:
            best = (f1, C, clf)
    best_f1, best_C, model = best
    print(f"Best C={best_C} (val F1={best_f1:.4f})")

    probs = model.predict_proba(X_test)[:, 1]
    preds = (probs >= 0.5).astype(int)
    metrics = {
        "accuracy": round(float(accuracy_score(test_df.label, preds)), 4),
        "precision": round(float(precision_score(test_df.label, preds)), 4),
        "recall": round(float(recall_score(test_df.label, preds)), 4),
        "f1": round(float(f1_score(test_df.label, preds)), 4),
        "roc_auc": round(float(roc_auc_score(test_df.label, probs)), 4),
        "confusion_matrix": confusion_matrix(test_df.label, preds).tolist(),
    }
    print("\nHeld-out TEST results:")
    print(json.dumps(metrics, indent=2))
    print(classification_report(test_df.label, preds, target_names=["legitimate", "phishing"]))

    args.out.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {"word_vec": word_vec, "char_vec": char_vec, "model": model, "version": "tfidf-lr-v1"},
        args.out / "phishguard_sklearn.joblib",
        compress=3,
    )
    report = {
        "model_version": "tfidf-lr-v1",
        "dataset": "zefang-liu/phishing-email-dataset (18,650 emails)",
        "rows_after_cleaning": len(df),
        "split": {"train": len(train_df), "val": len(val_df), "test": len(test_df)},
        "best_C": best_C,
        "val_f1": round(float(best_f1), 4),
        "test_metrics": metrics,
        "training_seconds": round(time.time() - t0, 1),
    }
    (args.out / "training_report.json").write_text(json.dumps(report, indent=2))
    print(f"\nSaved model -> {args.out / 'phishguard_sklearn.joblib'}  ({report['training_seconds']}s)")


if __name__ == "__main__":
    main()
