"""
PhishGuardX — Model Evaluation Script
======================================
Run after training to get a detailed breakdown of model performance.

Usage:
    python evaluate.py --model_dir ./model_output/best_model --test_csv ./data/test.csv
"""

import argparse
import json
from pathlib import Path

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
from transformers import DistilBertForSequenceClassification, DistilBertTokenizerFast

MAX_LENGTH = 512
BATCH_SIZE = 16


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


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--model_dir', type=Path, required=True)
    parser.add_argument('--test_csv', type=Path, required=True)
    args = parser.parse_args()

    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print(f"Device: {device}\n")

    tokenizer = DistilBertTokenizerFast.from_pretrained(args.model_dir)
    model = DistilBertForSequenceClassification.from_pretrained(args.model_dir)
    model.to(device)
    model.eval()

    df = pd.read_csv(args.test_csv)
    dataset = PhishingDataset(df, tokenizer)
    loader = DataLoader(dataset, batch_size=BATCH_SIZE)

    all_preds, all_labels, all_probs = [], [], []

    with torch.no_grad():
        for batch in loader:
            outputs = model(
                input_ids=batch['input_ids'].to(device),
                attention_mask=batch['attention_mask'].to(device),
            )
            probs = torch.softmax(outputs.logits, dim=-1)[:, 1].cpu().numpy()
            preds = outputs.logits.argmax(dim=-1).cpu().numpy()
            all_preds.extend(preds.tolist())
            all_labels.extend(batch['labels'].numpy().tolist())
            all_probs.extend(probs.tolist())

    print("=" * 60)
    print("Test Set Evaluation")
    print("=" * 60)
    print(f"Accuracy : {accuracy_score(all_labels, all_preds):.4f}")
    print(f"F1       : {f1_score(all_labels, all_preds):.4f}")
    print(f"ROC-AUC  : {roc_auc_score(all_labels, all_probs):.4f}")
    print()
    print(classification_report(all_labels, all_preds, target_names=['Legitimate', 'Phishing']))
    print("Confusion Matrix (rows=actual, cols=predicted):")
    print(confusion_matrix(all_labels, all_preds))

    # Show the 10 highest-confidence errors
    errors = [
        {'text': df.iloc[i]['text'][:200], 'true': all_labels[i], 'pred': all_preds[i], 'confidence': float(all_probs[i])}
        for i in range(len(all_labels))
        if all_preds[i] != all_labels[i]
    ]
    errors.sort(key=lambda x: abs(x['confidence'] - 0.5), reverse=True)
    print(f"\nTop 5 most confident errors:")
    for e in errors[:5]:
        label_str = 'Phishing' if e['true'] == 1 else 'Legitimate'
        pred_str = 'Phishing' if e['pred'] == 1 else 'Legitimate'
        print(f"  True={label_str}, Pred={pred_str}, Conf={e['confidence']:.3f}")
        print(f"  Text: {e['text'][:100]}...\n")


if __name__ == '__main__':
    main()
