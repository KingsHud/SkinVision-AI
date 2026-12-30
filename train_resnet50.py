"""
Smart Dermatology - ResNet50 training script (melanoma vs non-melanoma)
=======================================================================

Run it from the project folder with the project's own Python:

    venv\\Scripts\\python -m pip install matplotlib      (once, for the charts)
    venv\\Scripts\\python train_resnet50.py --quick      (smoke test, a few minutes)
    venv\\Scripts\\python train_resnet50.py              (full training, a few hours on CPU)

What it does
------------
1. Reads HAM10000_metadata.csv and finds every ISIC_*.jpg under the dataset folder.
2. Splits the data 70/15/15 by LESION, not by photo. HAM10000 has several photos
   of many lesions, so a photo-level split puts the same lesion in train and test
   and inflates the test score. Each split keeps the same melanoma share.
3. Trains a ResNet50 pretrained on ImageNet in two phases:
      phase 1 - backbone frozen, only the new classification head learns;
      phase 2 - the last ResNet block (conv5) is unfrozen and fine-tuned slowly.
   Class weights make up for melanoma being only about 11% of the images.
4. Picks the decision threshold on the VALIDATION set (Youden's J: the point
   that best balances sensitivity and specificity).
5. Tests ONCE on the held-out test set and saves everything to the output folder:
      melanoma_resnet50.keras   the trained model
      model_info.json           threshold, image size, preprocessing, metrics
      evaluation_report.txt     confusion matrix, classification report, per-diagnosis results
      test_metrics.json         the same numbers in machine-readable form
      history.csv               loss/AUC for every epoch
      training_curves.png, roc_curve.png, confusion_matrix.png, pr_curve.png
      splits/train.csv, val.csv, test.csv   exactly which images went where

Preprocessing matches main.py: RGB image -> resize to 224x224 ->
tensorflow.keras.applications.resnet50.preprocess_input (no /255 scaling).
"""

import argparse
import csv
import datetime
import json
import os
import random
import re
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")  # hide TensorFlow info spam

import numpy as np
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers

try:
    from sklearn.metrics import (average_precision_score, classification_report,
                                 confusion_matrix, precision_recall_curve,
                                 roc_auc_score, roc_curve)
except ImportError:
    sys.exit("scikit-learn is missing. Run:  venv\\Scripts\\python -m pip install scikit-learn")

try:
    import matplotlib
    import matplotlib.ticker
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    HAVE_PLT = True
except ImportError:
    HAVE_PLT = False

SEED = 42
IMAGENET_BGR_MEAN = [103.939, 116.779, 123.68]
TARGETS = {
    # "melanoma":  melanoma vs every other lesion type (what dataset_final used)
    "melanoma": {"mel"},
    # "malignant": melanoma + basal cell carcinoma + actinic keratosis/Bowen's vs the rest
    "malignant": {"mel", "bcc", "akiec"},
}
DX_NAMES = {
    "mel": "melanoma", "nv": "melanocytic nevus", "bcc": "basal cell carcinoma",
    "akiec": "actinic keratosis / Bowen's", "bkl": "benign keratosis",
    "df": "dermatofibroma", "vasc": "vascular lesion",
}
IMAGE_RE = re.compile(r"^(ISIC_\d+)\.(jpg|jpeg|png)$", re.IGNORECASE)


# --------------------------------------------------------------------------- #
# Arguments
# --------------------------------------------------------------------------- #
def parse_args():
    p = argparse.ArgumentParser(description="Train the Smart Dermatology ResNet50 model.")
    p.add_argument("--data-dir", default="dataset",
                   help="Folder searched (with subfolders) for ISIC_*.jpg images. Default: dataset")
    p.add_argument("--metadata", default=None,
                   help="Path to HAM10000_metadata.csv. Default: found automatically inside --data-dir")
    p.add_argument("--out", default="training_output", help="Output folder. Default: training_output")
    p.add_argument("--target", choices=sorted(TARGETS), default="melanoma",
                   help="What counts as the positive class. Default: melanoma")
    p.add_argument("--img-size", type=int, default=224)
    p.add_argument("--batch-size", type=int, default=32)
    p.add_argument("--epochs-head", type=int, default=8, help="Max epochs for phase 1. Default: 8")
    p.add_argument("--epochs-fine", type=int, default=12, help="Max epochs for phase 2. Default: 12")
    p.add_argument("--lr-head", type=float, default=1e-3)
    p.add_argument("--lr-fine", type=float, default=1e-5)
    p.add_argument("--weights", choices=["imagenet", "none"], default="imagenet",
                   help="Starting weights for ResNet50. Default: imagenet")
    p.add_argument("--quick", action="store_true",
                   help="Tiny run (about 200 images, 1 epoch per phase) to check that everything works")
    return p.parse_args()


# --------------------------------------------------------------------------- #
# Data
# --------------------------------------------------------------------------- #
def find_metadata(data_dir: Path) -> Path:
    hits = sorted(data_dir.rglob("HAM10000_metadata.csv"))
    if not hits:
        sys.exit(f"Could not find HAM10000_metadata.csv under {data_dir}. Pass it with --metadata.")
    return hits[0]


def find_images(data_dir: Path) -> dict:
    """Map image_id -> path for every ISIC_*.jpg under data_dir (first copy wins)."""
    found = {}
    for root, _dirs, files in os.walk(data_dir):
        for name in files:
            m = IMAGE_RE.match(name)
            if m and m.group(1) not in found:
                found[m.group(1)] = str(Path(root) / name)
    return found


def load_records(meta_path: Path, images: dict, positive_dx: set) -> list:
    records, missing = [], 0
    with open(meta_path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            path = images.get(row["image_id"])
            if path is None:
                missing += 1
                continue
            records.append({
                "image_id": row["image_id"],
                "lesion_id": row["lesion_id"],
                "dx": row["dx"],
                "label": 1 if row["dx"] in positive_dx else 0,
                "path": path,
            })
    total = len(records) + missing
    print(f"Metadata rows: {total}   images found: {len(records)}   missing: {missing}")
    if total == 0 or len(records) < 0.95 * total:
        sys.exit("Fewer than 95% of the metadata images were found. Check --data-dir.")
    return records


def split_by_lesion(records: list, fractions=(0.70, 0.15, 0.15), seed=SEED) -> dict:
    """Stratified 70/15/15 split where all photos of one lesion stay together."""
    lesions = defaultdict(list)
    for r in records:
        lesions[r["lesion_id"]].append(r)
    by_label = defaultdict(list)
    for lesion_id, recs in lesions.items():
        by_label[max(r["label"] for r in recs)].append(lesion_id)

    rng = random.Random(seed)
    splits = {"train": [], "val": [], "test": []}
    for label in sorted(by_label):
        ids = sorted(by_label[label])
        rng.shuffle(ids)
        n_train = round(len(ids) * fractions[0])
        n_val = round(len(ids) * fractions[1])
        parts = {"train": ids[:n_train],
                 "val": ids[n_train:n_train + n_val],
                 "test": ids[n_train + n_val:]}
        for name, part in parts.items():
            for lesion_id in part:
                splits[name].extend(lesions[lesion_id])
    for name in splits:
        splits[name].sort(key=lambda r: r["image_id"])
    return splits


def shrink_for_quick(splits: dict, sizes=None, seed=SEED) -> dict:
    """Keep a small stratified sample of each split for --quick runs."""
    sizes = sizes or {"train": 160, "val": 48, "test": 48}
    rng = random.Random(seed)
    out = {}
    for name, recs in splits.items():
        pos = [r for r in recs if r["label"] == 1]
        neg = [r for r in recs if r["label"] == 0]
        n_pos = min(len(pos), max(4, sizes[name] // 4))
        n_neg = min(len(neg), sizes[name] - n_pos)
        out[name] = rng.sample(pos, n_pos) + rng.sample(neg, n_neg)
    return out


def check_no_leak(splits: dict):
    sets = {n: {r["lesion_id"] for r in recs} for n, recs in splits.items()}
    overlap = (sets["train"] & sets["val"]) | (sets["train"] & sets["test"]) | (sets["val"] & sets["test"])
    if overlap:
        sys.exit(f"Internal error: {len(overlap)} lesions appear in more than one split.")


def write_split_csvs(splits: dict, folder: Path):
    folder.mkdir(parents=True, exist_ok=True)
    for name, recs in splits.items():
        with open(folder / f"{name}.csv", "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=["image_id", "lesion_id", "dx", "label", "path"])
            w.writeheader()
            w.writerows(recs)


def resnet_preprocess(img):
    """Same maths as tensorflow.keras.applications.resnet50.preprocess_input:
    RGB -> BGR, then subtract the ImageNet channel means. No scaling."""
    img = img[..., ::-1]
    return img - tf.constant(IMAGENET_BGR_MEAN, dtype=img.dtype)


def verify_preprocessing():
    """Stop early if our preprocessing ever drifts from Keras's (and so from main.py)."""
    from tensorflow.keras.applications.resnet50 import preprocess_input
    sample = np.random.RandomState(0).randint(0, 256, (2, 8, 8, 3)).astype("float32")
    ours = resnet_preprocess(tf.constant(sample)).numpy()
    theirs = np.asarray(preprocess_input(sample.copy()))
    if not np.allclose(ours, theirs, atol=1e-3):
        sys.exit("Preprocessing check failed: does not match resnet50.preprocess_input.")


def make_dataset(recs, img_size, batch_size, training, weights=None):
    paths = [r["path"] for r in recs]
    labels = np.array([[r["label"]] for r in recs], dtype="float32")

    def load(path):
        raw = tf.io.read_file(path)
        img = tf.io.decode_image(raw, channels=3, expand_animations=False)
        img.set_shape([None, None, 3])
        # bicubic + antialias + rounding = within about 1 grey level of the PIL resize in main.py
        img = tf.image.resize(tf.cast(img, tf.float32), [img_size, img_size],
                              method="bicubic", antialias=True)
        return tf.round(tf.clip_by_value(img, 0.0, 255.0))

    def augment(img):
        img = tf.image.random_flip_left_right(img)
        img = tf.image.random_flip_up_down(img)
        img = tf.image.rot90(img, k=tf.random.uniform([], 0, 4, dtype=tf.int32))
        # random zoom: crop 80-100% of the image, then resize back
        crop = tf.cast(tf.cast(img_size, tf.float32) * tf.random.uniform([], 0.80, 1.0), tf.int32)
        img = tf.image.random_crop(img, [crop, crop, 3])
        img = tf.image.resize(img, [img_size, img_size])
        img = tf.image.random_brightness(img, max_delta=20.0)
        img = tf.image.random_contrast(img, 0.85, 1.15)
        img = tf.image.random_saturation(img, 0.85, 1.15)
        return tf.clip_by_value(img, 0.0, 255.0)

    if training:
        w = np.array([weights[r["label"]] for r in recs], dtype="float32")
        ds = tf.data.Dataset.from_tensor_slices((paths, labels, w))
        ds = ds.shuffle(len(paths), seed=SEED, reshuffle_each_iteration=True)
        ds = ds.map(lambda p, y, sw: (resnet_preprocess(augment(load(p))), y, sw),
                    num_parallel_calls=tf.data.AUTOTUNE)
    else:
        ds = tf.data.Dataset.from_tensor_slices((paths, labels))
        ds = ds.map(lambda p, y: (resnet_preprocess(load(p)), y),
                    num_parallel_calls=tf.data.AUTOTUNE)
    return ds.batch(batch_size).prefetch(tf.data.AUTOTUNE)


# --------------------------------------------------------------------------- #
# Model
# --------------------------------------------------------------------------- #
def build_model(img_size, weights):
    base = keras.applications.ResNet50(
        include_top=False, weights=None if weights == "none" else weights,
        input_shape=(img_size, img_size, 3))
    base.trainable = False
    inputs = keras.Input(shape=(img_size, img_size, 3), name="image")
    x = base(inputs, training=False)  # keeps BatchNorm in inference mode in both phases
    x = layers.GlobalAveragePooling2D(name="gap")(x)
    x = layers.Dense(256, activation="relu", name="dense_256")(x)
    x = layers.Dropout(0.5, name="dropout")(x)
    outputs = layers.Dense(1, activation="sigmoid", name="melanoma_probability")(x)
    return keras.Model(inputs, outputs, name="smart_dermatology_resnet50")


def compile_model(model, lr):
    model.compile(
        optimizer=keras.optimizers.Adam(learning_rate=lr),
        loss="binary_crossentropy",
        metrics=[keras.metrics.AUC(name="auc"),
                 keras.metrics.Recall(name="recall"),
                 keras.metrics.Precision(name="precision"),
                 keras.metrics.BinaryAccuracy(name="accuracy")],
    )


def unfreeze_conv5(model):
    base = next(l for l in model.layers if isinstance(l, keras.Model))
    base.trainable = True
    n = 0
    for layer in base.layers:
        layer.trainable = layer.name.startswith("conv5_") and not isinstance(layer, layers.BatchNormalization)
        n += layer.trainable
    print(f"Phase 2: unfroze {n} of {len(base.layers)} ResNet50 layers (conv5 block, BatchNorm kept frozen)")


def run_phase(model, name, train_ds, val_ds, epochs, out: Path, patience):
    ckpt = out / f"best_{name}.keras"
    callbacks = [
        keras.callbacks.ModelCheckpoint(str(ckpt), monitor="val_auc", mode="max",
                                        save_best_only=True, verbose=1),
        keras.callbacks.EarlyStopping(monitor="val_auc", mode="max", patience=patience, verbose=1),
        keras.callbacks.CSVLogger(str(out / f"history_{name}.csv")),
    ]
    if name == "fine":
        callbacks.append(keras.callbacks.ReduceLROnPlateau(
            monitor="val_auc", mode="max", factor=0.3, patience=2, min_lr=1e-7, verbose=1))
    print(f"\n=== {name}: up to {epochs} epochs ===")
    t0 = time.time()
    hist = model.fit(train_ds, validation_data=val_ds, epochs=epochs, callbacks=callbacks, verbose=1)
    print(f"{name} took {(time.time() - t0) / 60:.1f} min")
    return hist.history, ckpt


def predict(model, ds):
    return model.predict(ds, verbose=0).reshape(-1)


# --------------------------------------------------------------------------- #
# Evaluation
# --------------------------------------------------------------------------- #
def youden_threshold(y, p):
    fpr, tpr, thr = roc_curve(y, p)
    j = tpr - fpr
    i = int(np.argmax(j[1:]) + 1)  # skip the artificial first point (threshold = inf)
    return float(thr[i])


def metrics_at(y, p, threshold):
    pred = (p >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y, pred, labels=[0, 1]).ravel()
    sens = tp / (tp + fn) if tp + fn else 0.0
    spec = tn / (tn + fp) if tn + fp else 0.0
    prec = tp / (tp + fp) if tp + fp else 0.0
    f1 = 2 * prec * sens / (prec + sens) if prec + sens else 0.0
    return {
        "threshold": round(float(threshold), 4),
        "accuracy": round((tp + tn) / len(y), 4),
        "balanced_accuracy": round((sens + spec) / 2, 4),
        "sensitivity_recall": round(sens, 4),
        "specificity": round(spec, 4),
        "precision_ppv": round(prec, 4),
        "f1": round(f1, 4),
        "tp": int(tp), "fp": int(fp), "tn": int(tn), "fn": int(fn),
    }


def save_plots(history, n_head_epochs, y_test, p_test, threshold, class_names, out: Path):
    if not HAVE_PLT:
        print("matplotlib is not installed, so no charts were drawn. "
              "Run:  venv\\Scripts\\python -m pip install matplotlib")
        return
    plt.rcParams.update({"figure.facecolor": "white", "savefig.facecolor": "white", "font.size": 10})

    # 1. Training curves
    epochs = np.arange(1, len(history["loss"]) + 1)
    fig, axes = plt.subplots(1, 2, figsize=(10, 4))
    for ax, key, title in [(axes[0], "loss", "Loss"), (axes[1], "auc", "ROC AUC")]:
        ax.plot(epochs, history[key], marker="o", ms=3, label="Training")
        ax.plot(epochs, history["val_" + key], marker="o", ms=3, label="Validation")
        if 0 < n_head_epochs < len(epochs):
            ax.axvline(n_head_epochs + 0.5, color="grey", ls="--", lw=1)
            ax.text(n_head_epochs + 0.6, ax.get_ylim()[1], " fine-tuning", va="top", fontsize=8, color="grey")
        ax.xaxis.set_major_locator(matplotlib.ticker.MaxNLocator(integer=True))
        ax.set_xlabel("Epoch"); ax.set_title(title); ax.grid(alpha=0.3); ax.legend()
    fig.tight_layout(); fig.savefig(out / "training_curves.png", dpi=200); plt.close(fig)

    # 2. ROC curve
    fpr, tpr, _ = roc_curve(y_test, p_test)
    m = metrics_at(y_test, p_test, threshold)
    fig, ax = plt.subplots(figsize=(5, 5))
    ax.plot(fpr, tpr, lw=2, label=f"ResNet50 (AUC = {roc_auc_score(y_test, p_test):.3f})")
    ax.plot([0, 1], [0, 1], "k--", lw=1, label="Chance")
    ax.scatter([1 - m["specificity"]], [m["sensitivity_recall"]], zorder=3, color="crimson",
               label=f"Chosen threshold ({threshold:.2f})")
    ax.set_xlabel("False positive rate (1 - specificity)"); ax.set_ylabel("True positive rate (sensitivity)")
    ax.set_title("ROC curve - test set"); ax.legend(loc="lower right"); ax.grid(alpha=0.3)
    fig.tight_layout(); fig.savefig(out / "roc_curve.png", dpi=200); plt.close(fig)

    # 3. Precision-recall curve
    prec, rec, _ = precision_recall_curve(y_test, p_test)
    fig, ax = plt.subplots(figsize=(5, 5))
    ax.plot(rec, prec, lw=2, label=f"AP = {average_precision_score(y_test, p_test):.3f}")
    ax.axhline(np.mean(y_test), color="k", ls="--", lw=1, label="Chance (class share)")
    ax.set_xlabel("Recall (sensitivity)"); ax.set_ylabel("Precision")
    ax.set_title("Precision-recall curve - test set"); ax.legend(); ax.grid(alpha=0.3)
    fig.tight_layout(); fig.savefig(out / "pr_curve.png", dpi=200); plt.close(fig)

    # 4. Confusion matrix
    cm = np.array([[m["tn"], m["fp"]], [m["fn"], m["tp"]]])
    fig, ax = plt.subplots(figsize=(4.8, 4.2))
    ax.imshow(cm, cmap="Blues")
    for i in range(2):
        for j in range(2):
            ax.text(j, i, str(cm[i, j]), ha="center", va="center", fontsize=13,
                    color="white" if cm[i, j] > cm.max() / 2 else "black")
    ax.set_xticks([0, 1]); ax.set_xticklabels(class_names)
    ax.set_yticks([0, 1]); ax.set_yticklabels(class_names)
    ax.set_xlabel("Predicted"); ax.set_ylabel("Actual")
    ax.set_title(f"Confusion matrix - test set (threshold {threshold:.2f})")
    fig.tight_layout(); fig.savefig(out / "confusion_matrix.png", dpi=200); plt.close(fig)


# --------------------------------------------------------------------------- #
# Main
# --------------------------------------------------------------------------- #
def main():
    args = parse_args()
    keras.utils.set_random_seed(SEED)
    verify_preprocessing()

    data_dir = Path(args.data_dir).resolve()
    out = Path(args.out + ("_quick" if args.quick and args.out == "training_output" else "")).resolve()
    out.mkdir(parents=True, exist_ok=True)
    if args.quick:
        args.epochs_head, args.epochs_fine, args.batch_size = 1, 1, min(args.batch_size, 16)

    print(f"TensorFlow {tf.__version__} | Keras {keras.__version__}")
    gpus = tf.config.list_physical_devices("GPU")
    print("GPU:", gpus if gpus else "none - training on CPU (expect a few hours for the full run)")

    positive_dx = TARGETS[args.target]
    pos_name = "melanoma" if args.target == "melanoma" else "malignant"
    neg_name = "non-melanoma" if args.target == "melanoma" else "benign"

    meta_path = Path(args.metadata).resolve() if args.metadata else find_metadata(data_dir)
    print(f"Metadata: {meta_path}")
    print(f"Searching for images under {data_dir} ...")
    records = load_records(meta_path, find_images(data_dir), positive_dx)

    splits = split_by_lesion(records)
    if args.quick:
        splits = shrink_for_quick(splits)
    check_no_leak(splits)
    write_split_csvs(splits, out / "splits")
    for name, recs in splits.items():
        n_pos = sum(r["label"] for r in recs)
        print(f"  {name:5s}: {len(recs):5d} images, {len({r['lesion_id'] for r in recs}):5d} lesions, "
              f"{n_pos:4d} {pos_name} ({100 * n_pos / len(recs):.1f}%)")

    n_train = len(splits["train"])
    n_pos = sum(r["label"] for r in splits["train"])
    class_weights = {0: n_train / (2 * (n_train - n_pos)), 1: n_train / (2 * n_pos)}
    print(f"Class weights: {neg_name} {class_weights[0]:.2f}, {pos_name} {class_weights[1]:.2f}")

    train_ds = make_dataset(splits["train"], args.img_size, args.batch_size, True, class_weights)
    val_ds = make_dataset(splits["val"], args.img_size, args.batch_size, False)
    test_ds = make_dataset(splits["test"], args.img_size, args.batch_size, False)
    y_val = np.array([r["label"] for r in splits["val"]])
    y_test = np.array([r["label"] for r in splits["test"]])

    # ---- Phase 1: train the new head only ----
    model = build_model(args.img_size, args.weights)
    compile_model(model, args.lr_head)
    h1, ckpt1 = run_phase(model, "head", train_ds, val_ds, args.epochs_head, out, patience=3)
    model = keras.models.load_model(ckpt1)
    auc1 = roc_auc_score(y_val, predict(model, val_ds))
    print(f"Best phase-1 validation AUC: {auc1:.4f}")

    # ---- Phase 2: fine-tune the conv5 block ----
    unfreeze_conv5(model)
    compile_model(model, args.lr_fine)
    h2, ckpt2 = run_phase(model, "fine", train_ds, val_ds, args.epochs_fine, out, patience=4)
    model = keras.models.load_model(ckpt2)
    auc2 = roc_auc_score(y_val, predict(model, val_ds))
    print(f"Best phase-2 validation AUC: {auc2:.4f}")
    if auc2 < auc1:
        print("Fine-tuning did not beat phase 1 on validation, so the phase-1 model is kept.")
        model = keras.models.load_model(ckpt1)

    final_path = out / "melanoma_resnet50.keras"
    model.save(final_path)

    history = {k: list(h1.get(k, [])) + list(h2.get(k, [])) for k in ["loss", "val_loss", "auc", "val_auc"]}
    with open(out / "history.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["epoch", "phase", "loss", "val_loss", "auc", "val_auc"])
        for i in range(len(history["loss"])):
            w.writerow([i + 1, "head" if i < len(h1["loss"]) else "fine-tune"] +
                       [round(float(history[k][i]), 5) for k in ["loss", "val_loss", "auc", "val_auc"]])

    # ---- Threshold from validation, then one look at the test set ----
    p_val = predict(model, val_ds)
    threshold = youden_threshold(y_val, p_val)
    p_test = predict(model, test_ds)

    results = {
        "validation_auc": round(float(roc_auc_score(y_val, p_val)), 4),
        "test_auc": round(float(roc_auc_score(y_test, p_test)), 4),
        "test_average_precision": round(float(average_precision_score(y_test, p_test)), 4),
        "test_at_chosen_threshold": metrics_at(y_test, p_test, threshold),
        "test_at_0.5": metrics_at(y_test, p_test, 0.5),
    }
    dx_test = [r["dx"] for r in splits["test"]]
    flagged = Counter(dx for dx, p in zip(dx_test, p_test) if p >= threshold)
    per_dx = {dx: {"images": n, f"flagged_{pos_name}": flagged.get(dx, 0),
                   "flagged_pct": round(100 * flagged.get(dx, 0) / n, 1)}
              for dx, n in sorted(Counter(dx_test).items())}
    results["test_by_diagnosis"] = per_dx

    with open(out / "test_metrics.json", "w") as f:
        json.dump(results, f, indent=2)

    info = {
        "model_file": final_path.name,
        "architecture": "ResNet50 (ImageNet) + GAP + Dense(256, relu) + Dropout(0.5) + Dense(1, sigmoid)",
        "img_size": args.img_size,
        "preprocessing": "RGB, resize to img_size x img_size, then "
                         "tensorflow.keras.applications.resnet50.preprocess_input (no /255)",
        "output": f"probability of {pos_name}",
        "positive_class": pos_name,
        "negative_class": neg_name,
        "positive_diagnoses": sorted(positive_dx),
        "threshold": round(threshold, 4),
        "threshold_method": "Youden's J on the validation set",
        "split": "70/15/15 by lesion_id, stratified, seed 42",
        "split_counts": {n: len(r) for n, r in splits.items()},
        "quick_run": args.quick,
        "trained_at": datetime.datetime.now().isoformat(timespec="seconds"),
        "tensorflow": tf.__version__,
        "keras": keras.__version__,
        "test_metrics": {k: results[k] for k in ["test_auc", "test_average_precision", "test_at_chosen_threshold"]},
    }
    with open(out / "model_info.json", "w") as f:
        json.dump(info, f, indent=2)

    pred_test = (p_test >= threshold).astype(int)
    m = results["test_at_chosen_threshold"]
    lines = [
        "Smart Dermatology - ResNet50 evaluation report",
        "=" * 48,
        f"Trained: {info['trained_at']}   TensorFlow {tf.__version__}   Keras {keras.__version__}",
        f"Task: {pos_name} vs {neg_name}   (positive = {', '.join(sorted(positive_dx))})",
        f"Split by lesion: train {len(splits['train'])}, val {len(splits['val'])}, test {len(splits['test'])} images"
        + ("   [QUICK TEST RUN - numbers are meaningless]" if args.quick else ""),
        "",
        f"Validation AUC: {results['validation_auc']}",
        f"Decision threshold (Youden's J on validation): {threshold:.4f}",
        "",
        "TEST SET (held out, used once)",
        f"  ROC AUC:            {results['test_auc']}",
        f"  Average precision:  {results['test_average_precision']}",
        f"  Sensitivity:        {m['sensitivity_recall']}",
        f"  Specificity:        {m['specificity']}",
        f"  Precision (PPV):    {m['precision_ppv']}",
        f"  F1:                 {m['f1']}",
        f"  Balanced accuracy:  {m['balanced_accuracy']}",
        f"  Accuracy:           {m['accuracy']}",
        "",
        "Confusion matrix (rows = actual, columns = predicted)",
        f"  {'':14s}{neg_name:>14s}{pos_name:>14s}",
        f"  {neg_name:14s}{m['tn']:>14d}{m['fp']:>14d}",
        f"  {pos_name:14s}{m['fn']:>14d}{m['tp']:>14d}",
        "",
        "Classification report",
        classification_report(y_test, pred_test, target_names=[neg_name, pos_name], digits=3, zero_division=0),
        f"Share of each diagnosis flagged as {pos_name} (test set)",
    ]
    for dx, d in per_dx.items():
        lines.append(f"  {dx:6s} {DX_NAMES.get(dx, dx):30s} {d[f'flagged_{pos_name}']:4d} / {d['images']:4d}"
                     f"  ({d['flagged_pct']}%)")
    m5 = results["test_at_0.5"]
    lines += ["", f"For comparison, at threshold 0.5: sensitivity {m5['sensitivity_recall']}, "
                  f"specificity {m5['specificity']}, accuracy {m5['accuracy']}"]
    report = "\n".join(lines)
    (out / "evaluation_report.txt").write_text(report, encoding="utf-8")
    print("\n" + report)

    save_plots(history, len(h1["loss"]), y_test, p_test, threshold, [neg_name, pos_name], out)
    for name in ["head", "fine"]:
        (out / f"best_{name}.keras").unlink(missing_ok=True)

    print(f"\nDone. Everything is in {out}")
    print(f"Model: {final_path}")
    print(f"Use threshold {threshold:.4f} in main.py (it is also saved in model_info.json).")


if __name__ == "__main__":
    main()
