"""Offline benchmark: SFace vs dlib on the 9-person face dataset.

Outputs go to backend/app/static/evaluation/ and are rendered by the
"模型评估" page in the admin console:

    metrics.json
    confusion_matrix.png
    roc_curve.png
    threshold_tuning.png
    latency.png
    dataset_distribution.png
    robustness.png

Run from backend/:
    python scripts/evaluate_engines.py --dataset "D:\\...\\dataset"
"""

from __future__ import annotations

import argparse
import json
import random
import sys
import time
from datetime import datetime
from pathlib import Path

import cv2
import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import matplotlib  # noqa: E402

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from sklearn.metrics import (  # noqa: E402
    accuracy_score,
    auc,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_curve,
)

from app.core.config import STATIC_DIR, settings  # noqa: E402
from app.services.face.dlib_engine import DlibEngine  # noqa: E402
from app.services.face.sface_engine import SFaceEngine  # noqa: E402

IMAGE_EXTS = (".jpg", ".jpeg", ".png")
OUT_DIR = STATIC_DIR / "evaluation"
COLORS = {"sface": "#4F46E5", "dlib": "#059669"}


def collect_images(dataset: Path):
    people = sorted(p for p in dataset.iterdir() if p.is_dir())
    rng = random.Random(42)
    gallery, probe = [], []
    for person in people:
        images = sorted(
            p for p in person.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS
        )
        rng.shuffle(images)
        n = max(1, round(len(images) * 0.7))
        gallery += [(person.name, p) for p in images[:n]]
        probe += [(person.name, p) for p in images[n:]]
    return people, gallery, probe


def encode_images(engine, items):
    """Returns (names, embeddings, misses, latency_ms)."""
    names, vectors, misses = [], [], []
    started = time.perf_counter()
    for name, path in items:
        image = cv2.imread(str(path))
        if image is None:
            misses.append(str(path))
            continue
        faces = engine.detect_and_embed(image)
        if not faces:
            misses.append(str(path))
            continue
        face = max(faces, key=lambda f: f.area)
        if face.embedding is None:
            misses.append(str(path))
            continue
        names.append(name)
        vectors.append(face.embedding)
    elapsed = (time.perf_counter() - started) * 1000
    latency = elapsed / max(1, len(items))
    return names, vectors, misses, latency


def predict(engine, probe_vectors, gallery_vectors, gallery_names, min_similarity):
    predictions = []
    for vector in probe_vectors:
        best = -1.0
        best_name = "Unknown"
        for gallery_vector, name in zip(gallery_vectors, gallery_names):
            score = engine.similarity(vector, gallery_vector)
            if score > best:
                best = score
                best_name = name
        predictions.append((best_name if best >= min_similarity else "Unknown", best))
    return predictions


def sweep(engine, probe_vectors, gallery_vectors, gallery_names, y_true, thresholds):
    accs, f1s = [], []
    for raw_threshold in thresholds:
        min_similarity = engine.min_similarity(raw_threshold)
        predictions = predict(
            engine, probe_vectors, gallery_vectors, gallery_names, min_similarity
        )
        y_pred = [p[0] for p in predictions]
        accs.append(float(accuracy_score(y_true, y_pred)))
        f1s.append(float(f1_score(y_true, y_pred, average="weighted", zero_division=0)))
    return accs, f1s


def evaluate_engine(name, display_name, engine, gallery, probe, raw_threshold, sweep_range):
    print(f"\n[{display_name}] encoding gallery ...")
    gallery_names, gallery_vectors, gallery_misses, gallery_latency = encode_images(
        engine, gallery
    )
    print(f"  gallery: {len(gallery_vectors)} usable, {len(gallery_misses)} skipped")

    print(f"[{display_name}] encoding probe ...")
    probe_names, probe_vectors, probe_misses, probe_latency = encode_images(engine, probe)
    print(f"  probe: {len(probe_vectors)} usable, {len(probe_misses)} skipped")

    min_similarity = engine.min_similarity(raw_threshold)
    predictions = predict(
        engine, probe_vectors, gallery_vectors, gallery_names, min_similarity
    )
    y_true = probe_names
    y_pred = [p[0] for p in predictions]

    labels = sorted(set(y_true) | set(y_pred))
    cm = confusion_matrix(y_true, y_pred, labels=labels)

    pair_scores, pair_labels = [], []
    for probe_name, vector in zip(probe_names, probe_vectors):
        for gallery_vector, gallery_name in zip(gallery_vectors, gallery_names):
            pair_scores.append(engine.similarity(vector, gallery_vector))
            pair_labels.append(1 if gallery_name == probe_name else 0)
    fpr, tpr, _ = roc_curve(pair_labels, pair_scores)
    roc_auc = float(auc(fpr, tpr))

    thresholds = np.arange(*sweep_range)
    accs, f1s = sweep(
        engine, probe_vectors, gallery_vectors, gallery_names, y_true, thresholds
    )
    # Highest accuracy wins; on a tie, prefer the stricter threshold.
    best_index = max(range(len(thresholds)), key=lambda i: (accs[i], f1s[i], thresholds[i]))
    best_threshold = float(thresholds[best_index])

    metrics = {
        "name": name,
        "display_name": display_name,
        "threshold": raw_threshold,
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "precision": float(precision_score(y_true, y_pred, average="weighted", zero_division=0)),
        "recall": float(recall_score(y_true, y_pred, average="weighted", zero_division=0)),
        "f1": float(f1_score(y_true, y_pred, average="weighted", zero_division=0)),
        "roc_auc": roc_auc,
        "detection_rate": len(probe_vectors) / max(1, len(probe)),
        "avg_latency_ms": round(probe_latency, 2),
        "gallery_faces": len(gallery_vectors),
        "probe_images": len(probe_vectors),
        "skipped_probe": len(probe_misses),
        "best_threshold": best_threshold,
        "best_accuracy": accs[best_index],
        "labels": labels,
        "confusion_matrix": cm.tolist(),
        "threshold_curve": {
            "thresholds": [round(float(t), 4) for t in thresholds],
            "accuracy": [round(a, 4) for a in accs],
            "f1": [round(f, 4) for f in f1s],
        },
        "roc": {"fpr": [round(float(v), 5) for v in fpr],
                "tpr": [round(float(v), 5) for v in tpr]},
        "_predictions": y_pred,
        "_roc_raw": (fpr, tpr),
    }
    print(
        f"  accuracy={metrics['accuracy']:.4f}  F1={metrics['f1']:.4f}  "
        f"AUC={metrics['roc_auc']:.4f}  latency={metrics['avg_latency_ms']:.1f} ms"
    )
    return metrics


def save_confusion(metrics):
    cm = np.asarray(metrics["confusion_matrix"])
    labels = metrics["labels"]
    fig, ax = plt.subplots(figsize=(max(7, 0.55 * len(labels) + 3), max(6, 0.45 * len(labels) + 2)))
    im = ax.imshow(cm, interpolation="nearest", cmap="Blues")
    fig.colorbar(im, ax=ax)
    ax.set_xticks(range(len(labels)))
    ax.set_yticks(range(len(labels)))
    ax.set_xticklabels(labels, rotation=45, ha="right", fontsize=8)
    ax.set_yticklabels(labels, fontsize=8)
    ax.set_xlabel("Predicted")
    ax.set_ylabel("True")
    ax.set_title(f"Confusion matrix - {metrics['display_name']}")
    threshold = cm.max() / 2.0 if cm.size else 0
    for i in range(cm.shape[0]):
        for j in range(cm.shape[1]):
            ax.text(j, i, str(cm[i, j]), ha="center", va="center",
                    color="white" if cm[i, j] > threshold else "black", fontsize=8)
    fig.tight_layout()
    fig.savefig(OUT_DIR / "confusion_matrix.png", dpi=150)
    plt.close(fig)


def save_roc(metrics_list):
    plt.figure(figsize=(6.5, 6))
    for item in metrics_list:
        fpr, tpr = item["_roc_raw"]
        plt.plot(fpr, tpr, lw=2, color=COLORS[item["name"]],
                 label=f"{item['display_name']} (AUC={item['roc_auc']:.4f})")
    plt.plot([0, 1], [0, 1], "k--", lw=1, label="random")
    plt.xlabel("False positive rate")
    plt.ylabel("True positive rate")
    plt.title("ROC - same-person vs different-person pairs")
    plt.legend(loc="lower right")
    plt.tight_layout()
    plt.savefig(OUT_DIR / "roc_curve.png", dpi=150)
    plt.close()


def save_threshold_curves(metrics_list):
    fig, axes = plt.subplots(1, 2, figsize=(13, 4.5))
    for item in metrics_list:
        curve = item["threshold_curve"]
        axes[0].plot(curve["thresholds"], curve["accuracy"], "o-", ms=2,
                     color=COLORS[item["name"]], label=item["display_name"])
        axes[1].plot(curve["thresholds"], curve["f1"], "s-", ms=2,
                     color=COLORS[item["name"]], label=item["display_name"])
    axes[0].set_title("Accuracy vs threshold")
    axes[1].set_title("Weighted F1 vs threshold")
    for ax in axes:
        ax.set_xlabel("Threshold (SFace: cosine, dlib: Euclidean distance)")
        ax.set_ylim(0, 1.05)
        ax.legend(fontsize=8)
        ax.grid(alpha=0.25)
    fig.tight_layout()
    fig.savefig(OUT_DIR / "threshold_tuning.png", dpi=150)
    plt.close(fig)


def save_latency(metrics_list):
    names = [m["display_name"] for m in metrics_list]
    values = [m["avg_latency_ms"] for m in metrics_list]
    plt.figure(figsize=(6.5, 4))
    bars = plt.bar(names, values, color=[COLORS[m["name"]] for m in metrics_list])
    for bar, value in zip(bars, values):
        plt.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 0.3,
                 f"{value:.1f} ms", ha="center", fontsize=10)
    plt.ylabel("ms / image (detect + embed)")
    plt.title("Inference latency on CPU")
    plt.ylim(0, max(values) * 1.25)
    plt.tight_layout()
    plt.savefig(OUT_DIR / "latency.png", dpi=150)
    plt.close()


def save_dataset_distribution(people):
    names = [p.name for p in people]
    counts = [
        len([f for f in p.iterdir() if f.is_file() and f.suffix.lower() in IMAGE_EXTS])
        for p in people
    ]
    plt.figure(figsize=(max(7, 0.9 * len(names)), 4.2))
    bars = plt.bar(names, counts, color="#6366F1")
    for bar, count in zip(bars, counts):
        plt.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 0.2,
                 str(count), ha="center", fontsize=9)
    plt.xticks(rotation=35, ha="right", fontsize=8)
    plt.ylabel("Images")
    plt.title("Dataset distribution (images per identity)")
    plt.tight_layout()
    plt.savefig(OUT_DIR / "dataset_distribution.png", dpi=150)
    plt.close()


def adjust_brightness(bgr, factor):
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
    hsv[..., 2] = np.clip(hsv[..., 2] * factor, 0, 255)
    return cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)


def rotate(bgr, angle):
    h, w = bgr.shape[:2]
    matrix = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    return cv2.warpAffine(bgr, matrix, (w, h), flags=cv2.INTER_LINEAR,
                          borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0))


VARIANTS = {
    "normal": lambda img: img,
    "dim": lambda img: adjust_brightness(img, 0.45),
    "bright": lambda img: adjust_brightness(img, 1.6),
    "pose15": lambda img: rotate(img, 15),
    "pose30": lambda img: rotate(img, 30),
}


def evaluate_robustness(engine, gallery_names, gallery_vectors, probe, raw_threshold):
    min_similarity = engine.min_similarity(raw_threshold)
    rows = []
    for group, transform in VARIANTS.items():
        correct = detected = 0
        for name, path in probe:
            image = cv2.imread(str(path))
            if image is None:
                continue
            faces = engine.detect_and_embed(transform(image))
            if not faces:
                continue
            detected += 1
            face = max(faces, key=lambda f: f.area)
            if face.embedding is None:
                continue
            scores = [engine.similarity(face.embedding, g) for g in gallery_vectors]
            best = int(np.argmax(scores))
            if scores[best] >= min_similarity and gallery_names[best] == name:
                correct += 1
        rows.append(
            {
                "group": group,
                "accuracy": round(correct / detected, 4) if detected else 0.0,
                "detection_rate": round(detected / len(probe), 4),
            }
        )
        print(f"  robustness {group:<7} accuracy={rows[-1]['accuracy']:.4f} "
              f"detection={rows[-1]['detection_rate']:.4f}")

    df = pd.DataFrame(rows)
    plt.figure(figsize=(9, 4.4))
    bars = plt.bar(df["group"], df["accuracy"], color="#8B5CF6")
    for bar, value in zip(bars, df["accuracy"]):
        plt.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 0.01,
                 f"{value:.3f}", ha="center", fontsize=9)
    plt.ylim(0, 1.15)
    plt.ylabel("Accuracy")
    plt.title("SFace robustness - lighting and 2D pose variants")
    plt.tight_layout()
    plt.savefig(OUT_DIR / "robustness.png", dpi=150)
    plt.close()
    return rows


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--dataset",
        default=r"D:\INT4203 AUG2026\face_attendance\dataset",
    )
    args = parser.parse_args()
    dataset = Path(args.dataset)
    if not dataset.exists():
        raise SystemExit(f"Dataset not found: {dataset}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    people, gallery, probe = collect_images(dataset)
    print(f"Dataset: {len(people)} identities, {len(gallery)} gallery, {len(probe)} probe")

    sface = SFaceEngine(settings.yunet_model, settings.sface_model)
    dlib = DlibEngine()

    sface_metrics = evaluate_engine(
        "sface", "OpenCV SFace (ArcFace)", sface, gallery, probe,
        raw_threshold=0.363, sweep_range=(0.20, 0.601, 0.02),
    )
    dlib_metrics = evaluate_engine(
        "dlib", "dlib ResNet 128-d", dlib, gallery, probe,
        raw_threshold=0.50, sweep_range=(0.30, 0.701, 0.02),
    )
    metrics_list = [sface_metrics, dlib_metrics]

    print("\nSaving charts ...")
    save_confusion(sface_metrics)
    save_roc(metrics_list)
    save_threshold_curves(metrics_list)
    save_latency(metrics_list)
    save_dataset_distribution(people)
    print("Evaluating SFace robustness ...")
    # The gallery vectors are needed for robustness; re-encode once more.
    gallery_names, gallery_vectors, _, _ = encode_images(sface, gallery)
    robustness = evaluate_robustness(
        sface, gallery_names, gallery_vectors, probe, raw_threshold=0.363
    )

    for item in metrics_list:
        item.pop("_predictions", None)
        item.pop("_roc_raw", None)

    payload = {
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "dataset": {
            "people": len(people),
            "images": sum(
                len([f for f in p.iterdir() if f.is_file() and f.suffix.lower() in IMAGE_EXTS])
                for p in people
            ),
            "gallery": len(gallery),
            "probe": len(probe),
            "split_ratio": 0.7,
            "seed": 42,
        },
        "engines": metrics_list,
        "robustness": robustness,
        "assets": sorted(p.name for p in OUT_DIR.glob("*.png")),
    }
    (OUT_DIR / "metrics.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"\nSaved {OUT_DIR / 'metrics.json'}")


if __name__ == "__main__":
    main()
