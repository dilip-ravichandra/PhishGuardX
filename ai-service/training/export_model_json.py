"""
Export the trained TF-IDF + Logistic Regression model to a portable gzipped
JSON bundle that the Node backend can run in-process (backend/src/ai/embedded-model.ts).

Also writes "golden" predictions from the Python model on held-out test emails
so the Node implementation can be verified number-for-number.

Usage (from ai-service/):
    .venv/Scripts/python -I training/export_model_json.py \
        --model model_artifacts/phishguard_sklearn.joblib \
        --report model_artifacts/training_report.json \
        --csv training/data/raw/Phishing_Email.csv \
        --out ../backend/model/phishguard-model.json.gz \
        --golden ../backend/tests/fixtures/model-golden.json --golden-full <scratch>/golden-full.json
"""
import argparse
import gzip
import json
import re
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from scipy.sparse import hstack
from sklearn.model_selection import train_test_split

SEED = 42
URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
EMAIL_RE = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")
NUM_RE = re.compile(r"\b\d{4,}\b")


def normalize(text):
    text = URL_RE.sub(" URLTOKEN ", str(text or ""))
    text = EMAIL_RE.sub(" EMAILTOKEN ", text)
    text = NUM_RE.sub(" NUMTOKEN ", text)
    return re.sub(r"\s+", " ", text).strip().lower()


def sig(x, digits=7):
    return float(f"{x:.{digits}g}")


def vec_payload(vec, coef):
    vocab = vec.vocabulary_
    terms = [None] * len(vocab)
    for term, idx in vocab.items():
        terms[idx] = term
    return {
        "terms": terms,
        "idf": [sig(v) for v in vec.idf_],
        "coef": [sig(v) for v in coef],
        "ngram": list(vec.ngram_range),
        "analyzer": vec.analyzer,
        "sublinearTf": bool(vec.sublinear_tf),
        "stripAccents": vec.strip_accents,
    }


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--model", type=Path, required=True)
    p.add_argument("--report", type=Path, required=True)
    p.add_argument("--csv", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--golden", type=Path, required=True)
    p.add_argument("--golden-full", type=Path, required=True)
    args = p.parse_args()

    # Security: joblib uses pickle - only our own locally trained artifact is loaded here.
    bundle = joblib.load(args.model)
    word, char, model = bundle["word_vec"], bundle["char_vec"], bundle["model"]
    n_word = len(word.vocabulary_)
    coef = model.coef_[0]

    payload = {
        "version": bundle.get("version", "tfidf-lr-v1"),
        "intercept": sig(float(model.intercept_[0]), 10),
        "word": vec_payload(word, coef[:n_word]),
        "char": vec_payload(char, coef[n_word:]),
        "report": json.loads(args.report.read_text()),
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(args.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump(payload, f, separators=(",", ":"), ensure_ascii=False)
    print(f"Exported {n_word} word + {len(char.vocabulary_)} char features -> {args.out} ({args.out.stat().st_size / 1e6:.2f} MB)")

    # Golden predictions on the held-out test split (same split as training)
    df = pd.read_csv(args.csv).rename(columns={"Email Text": "text", "Email Type": "type"})
    df = df.dropna(subset=["text", "type"])
    df["text"] = df["text"].astype(str)
    df = df[df["text"].str.strip().str.len() > 20]
    df = df[df["text"].str.lower() != "empty"]
    df["label"] = (df["type"].str.strip().str.lower() == "phishing email").astype(int)
    df = df.drop_duplicates(subset=["text"])[["text", "label"]].reset_index(drop=True)
    df["norm"] = df["text"].map(normalize)
    _, temp = train_test_split(df, test_size=0.2, stratify=df.label, random_state=SEED)
    _, test = train_test_split(temp, test_size=0.5, stratify=temp.label, random_state=SEED)

    rows = []
    for text, label in zip(test.text, test.label):
        clipped = text[:20000]
        n = normalize(clipped)
        x = hstack([word.transform([n]), char.transform([n])]).tocsr()
        rows.append({"text": clipped, "label": int(label), "prob": float(model.predict_proba(x)[0, 1])})
    args.golden_full.write_text(json.dumps(rows), encoding="utf-8")
    # Small, diverse fixture committed for the Jest regression test
    small = sorted(rows, key=lambda r: len(r["text"]))
    pick = small[5:400:20] + [r for r in rows if r["label"] == 1][:6]
    args.golden.parent.mkdir(parents=True, exist_ok=True)
    args.golden.write_text(json.dumps(pick, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"Golden predictions: {len(rows)} (full), {len(pick)} (committed fixture)")


if __name__ == "__main__":
    main()
