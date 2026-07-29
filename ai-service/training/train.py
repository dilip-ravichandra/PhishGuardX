"""
PhishGuardX — DistilBERT Fine-Tuning Training Script
======================================================
Run this on your laptop (GPU recommended) or Google Colab after preparing the dataset.

Usage:
    python train.py --data_dir ./data --output_dir ./model_output

Google Colab quick-start:
    !git clone <your-repo>
    %cd PhishGuardX/ai-service/training
    !pip install -r requirements-training.txt
    !python datasets/prepare_dataset.py --enron_path /content/maildir ...
    !python train.py --data_dir ./data --output_dir ./model_output

After training, copy model_output/ → PhishGuardX/ai-service/model_artifacts/
and set MODEL_PATH=./model_artifacts in your ai-service/.env
"""

import argparse
import json
import os
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    roc_auc_score,
)
from torch.utils.data import DataLoader, Dataset
from transformers import (
    DistilBertForSequenceClassification,
    DistilBertTokenizerFast,
    get_linear_schedule_with_warmup,
)

# ---------------------------------------------------------------------------
# Configuration — modify these if needed, but these defaults match the
# architecture decisions documented in Volume 5 Section 34
# ---------------------------------------------------------------------------
MODEL_NAME = 'distilbert-base-uncased'
NUM_LABELS = 2          # 0 = legitimate, 1 = phishing
MAX_LENGTH = 512        # DistilBERT max; Vol5 §26 Tokenization
BATCH_SIZE = 16         # Reduce to 8 if you get OOM on a laptop GPU
EPOCHS = 4              # Vol5 §34; 3–5 is typical for fine-tuning
LEARNING_RATE = 2e-5    # Vol5 §34 Hyperparameter Optimization
WARMUP_RATIO = 0.1      # 10% warmup steps
WEIGHT_DECAY = 0.01
RANDOM_SEED = 42


# ---------------------------------------------------------------------------
# Dataset
# ---------------------------------------------------------------------------

class PhishingDataset(Dataset):
    def __init__(self, df: pd.DataFrame, tokenizer: DistilBertTokenizerFast) -> None:
        self.labels = df['label'].tolist()
        encodings = tokenizer(
            df['text'].tolist(),
            truncation=True,
            padding='max_length',
            max_length=MAX_LENGTH,
            return_tensors='pt',
        )
        self.input_ids = encodings['input_ids']
        self.attention_mask = encodings['attention_mask']

    def __len__(self) -> int:
        return len(self.labels)

    def __getitem__(self, idx: int) -> dict:
        return {
            'input_ids': self.input_ids[idx],
            'attention_mask': self.attention_mask[idx],
            'labels': torch.tensor(self.labels[idx], dtype=torch.long),
        }


# ---------------------------------------------------------------------------
# Evaluation helper
# ---------------------------------------------------------------------------

def evaluate(model: DistilBertForSequenceClassification, loader: DataLoader, device: torch.device) -> dict:
    model.eval()
    all_preds, all_labels, all_probs = [], [], []

    with torch.no_grad():
        for batch in loader:
            input_ids = batch['input_ids'].to(device)
            attention_mask = batch['attention_mask'].to(device)
            labels = batch['labels'].to(device)

            outputs = model(input_ids=input_ids, attention_mask=attention_mask)
            logits = outputs.logits
            probs = torch.softmax(logits, dim=-1)[:, 1].cpu().numpy()
            preds = logits.argmax(dim=-1).cpu().numpy()

            all_preds.extend(preds.tolist())
            all_labels.extend(labels.cpu().numpy().tolist())
            all_probs.extend(probs.tolist())

    return {
        'accuracy': accuracy_score(all_labels, all_preds),
        'f1': f1_score(all_labels, all_preds),
        'roc_auc': roc_auc_score(all_labels, all_probs),
        'report': classification_report(all_labels, all_preds, target_names=['Legitimate', 'Phishing']),
        'confusion_matrix': confusion_matrix(all_labels, all_preds).tolist(),
    }


# ---------------------------------------------------------------------------
# Training loop
# ---------------------------------------------------------------------------

def train(args: argparse.Namespace) -> None:
    torch.manual_seed(RANDOM_SEED)
    np.random.seed(RANDOM_SEED)

    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print(f"\n🔧 Device: {device}")
    if device.type == 'cuda':
        print(f"   GPU: {torch.cuda.get_device_name(0)}")
    else:
        print("   ⚠️  No GPU detected — training will be slow on CPU.")
        print("   Consider using Google Colab (Runtime → Change runtime type → GPU).")

    print(f"\n📂 Loading data from {args.data_dir} ...")
    train_df = pd.read_csv(args.data_dir / 'train.csv')
    val_df = pd.read_csv(args.data_dir / 'val.csv')
    test_df = pd.read_csv(args.data_dir / 'test.csv')
    print(f"   Train: {len(train_df)}, Val: {len(val_df)}, Test: {len(test_df)}")

    print(f"\n🤗 Loading tokenizer and model ({MODEL_NAME}) ...")
    tokenizer = DistilBertTokenizerFast.from_pretrained(MODEL_NAME)
    model = DistilBertForSequenceClassification.from_pretrained(MODEL_NAME, num_labels=NUM_LABELS)
    model.to(device)

    train_dataset = PhishingDataset(train_df, tokenizer)
    val_dataset = PhishingDataset(val_df, tokenizer)
    test_dataset = PhishingDataset(test_df, tokenizer)

    train_loader = DataLoader(train_dataset, batch_size=BATCH_SIZE, shuffle=True)
    val_loader = DataLoader(val_dataset, batch_size=BATCH_SIZE)
    test_loader = DataLoader(test_dataset, batch_size=BATCH_SIZE)

    optimizer = torch.optim.AdamW(model.parameters(), lr=LEARNING_RATE, weight_decay=WEIGHT_DECAY)
    total_steps = len(train_loader) * EPOCHS
    warmup_steps = int(total_steps * WARMUP_RATIO)
    scheduler = get_linear_schedule_with_warmup(optimizer, num_warmup_steps=warmup_steps, num_training_steps=total_steps)

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    best_f1 = 0.0
    history = []

    print(f"\n🚀 Training for {EPOCHS} epochs ...\n")

    for epoch in range(1, EPOCHS + 1):
        model.train()
        total_loss = 0.0

        for step, batch in enumerate(train_loader, 1):
            input_ids = batch['input_ids'].to(device)
            attention_mask = batch['attention_mask'].to(device)
            labels = batch['labels'].to(device)

            optimizer.zero_grad()
            outputs = model(input_ids=input_ids, attention_mask=attention_mask, labels=labels)
            loss = outputs.loss
            loss.backward()

            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            scheduler.step()

            total_loss += loss.item()

            if step % 20 == 0 or step == len(train_loader):
                avg_loss = total_loss / step
                print(f"  Epoch {epoch}/{EPOCHS} | Step {step}/{len(train_loader)} | Loss: {avg_loss:.4f}")

        val_metrics = evaluate(model, val_loader, device)
        epoch_record = {
            'epoch': epoch,
            'train_loss': total_loss / len(train_loader),
            'val_accuracy': val_metrics['accuracy'],
            'val_f1': val_metrics['f1'],
            'val_roc_auc': val_metrics['roc_auc'],
        }
        history.append(epoch_record)

        print(f"\n  📊 Epoch {epoch} validation results:")
        print(f"     Accuracy : {val_metrics['accuracy']:.4f}")
        print(f"     F1       : {val_metrics['f1']:.4f}")
        print(f"     ROC-AUC  : {val_metrics['roc_auc']:.4f}")
        print(val_metrics['report'])

        if val_metrics['f1'] > best_f1:
            best_f1 = val_metrics['f1']
            model.save_pretrained(output_dir / 'best_model')
            tokenizer.save_pretrained(output_dir / 'best_model')
            print(f"  ✅ Best model saved (F1: {best_f1:.4f})\n")

    # Final evaluation on held-out test set
    print("=" * 60)
    print("🏁 Final evaluation on test set:")
    model_best = DistilBertForSequenceClassification.from_pretrained(output_dir / 'best_model')
    tokenizer_best = DistilBertTokenizerFast.from_pretrained(output_dir / 'best_model')
    model_best.to(device)
    test_dataset_final = PhishingDataset(test_df, tokenizer_best)
    test_loader_final = DataLoader(test_dataset_final, batch_size=BATCH_SIZE)
    test_metrics = evaluate(model_best, test_loader_final, device)

    print(f"  Accuracy : {test_metrics['accuracy']:.4f}")
    print(f"  F1       : {test_metrics['f1']:.4f}")
    print(f"  ROC-AUC  : {test_metrics['roc_auc']:.4f}")
    print(test_metrics['report'])
    print("=" * 60)

    results = {
        'model_name': MODEL_NAME,
        'epochs': EPOCHS,
        'learning_rate': LEARNING_RATE,
        'batch_size': BATCH_SIZE,
        'max_length': MAX_LENGTH,
        'training_history': history,
        'test_metrics': {
            'accuracy': test_metrics['accuracy'],
            'f1': test_metrics['f1'],
            'roc_auc': test_metrics['roc_auc'],
            'confusion_matrix': test_metrics['confusion_matrix'],
        },
    }
    with open(output_dir / 'training_results.json', 'w') as f:
        json.dump(results, f, indent=2)

    print(f"\n✅ Training complete.")
    print(f"   Best model saved to : {output_dir / 'best_model'}/")
    print(f"   Results saved to    : {output_dir / 'training_results.json'}")
    print(f"\n📦 Next step:")
    print(f"   Copy {output_dir / 'best_model'}/ → PhishGuardX/ai-service/model_artifacts/")
    print(f"   Then set MODEL_PATH=./model_artifacts in ai-service/.env")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description="Train PhishGuardX DistilBERT classifier")
    parser.add_argument('--data_dir', type=Path, default=Path('./data'), help="Directory with train/val/test.csv")
    parser.add_argument('--output_dir', type=Path, default=Path('./model_output'), help="Where to save the trained model")
    train(parser.parse_args())
