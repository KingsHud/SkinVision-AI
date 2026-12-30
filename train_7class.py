"""
Smart Dermatology - 7-class skin lesion classifier (HAM10000)
=============================================================

Run it from the project folder with the project's own Python, AFTER the
melanoma training (train_resnet50.py) has finished, so the two don't share the CPU:

    venv\\Scripts\\python train_7class.py --quick     (smoke test, a few minutes)
    venv\\Scripts\\python train_7class.py             (full run: compares the models below)

Models compared (choose with --models, comma-separated):
    cnn             your original CNN from melanoma_train.ipynb (3 conv blocks, trained
                    from scratch), with a 7-class output instead of 1
    efficientnetb0  EfficientNetB0 pretrained on ImageNet (transfer learning)
    mobilenetv2     MobileNetV2 pretrained on ImageNet (optional, not in the default list)

What it does
------------
1. Data audit: finds every ISIC_*.jpg under the dataset folder, matches it to its
   label in HAM10000_metadata.csv, and reports missing files, corrupted or
   unreadable images, and duplicate images (identical files, and near-identical
   images by perceptual hash).
2. Split 70/15/15 by lesion: all photos of one lesion stay in the same split, and
   duplicate images are kept together too, so nothing leaks from train into test.
   Each split keeps the same share of every disease.
3. Class weights make up for the imbalance (nv is about 67% of the images).
4. Augmentation (flips, rotations, zoom, brightness/contrast/saturation) is applied
   to training images only.
5. Each model trains with early stopping and checkpoints (best validation macro-F1).
   Pretrained models train in two phases: new head only, then fine-tuning.
6. The model with the best VALIDATION macro-F1 is chosen. The test set is used only
   to report the final results, never to choose.
7. Saves to training_output_7class/:
      model.keras               the chosen model (takes raw RGB 0-255, 224x224)
      model_info.json           class order, names, input format, metrics
      evaluation_report.txt     data audit, split, metrics for every model
      comparison.csv            one row per model
      <model>/                  history.csv, per-class metrics, confusion matrices,
                                accuracy/loss curves, test_predictions.csv
      checkpoints/              best checkpoint of every model and phase
      data_audit/               class distribution chart, corrupted/duplicate lists
      splits/                   exactly which images went into train/val/test

Dataset: HAM10000 (Tschandl, Rosendahl & Kittler, 2018, Scientific Data 5:180161,
https://doi.org/10.1038/sdata.2018.161; data: https://doi.org/10.7910/DVN/DBW86T).
Licence: CC BY-NC 4.0 - non-commercial use, credit the authors.
"""

import argparse
import csv
import datetime
import hashlib
import io
import json
import os
import random
import re
import sys
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

import numpy as np
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers
from PIL import Image

try:
    from sklearn.metrics import (balanced_accuracy_score, classification_report,
                                 confusion_matrix, precision_recall_fscore_support,
                                 roc_auc_score)
except ImportError:
    sys.exit("scikit-learn is missing. Run:  venv\\Scripts\\python -m pip install scikit-learn")

try:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import matplotlib.ticker
    HAVE_PLT = True
except ImportError:
    HAVE_PLT = False

SEED = 42
CLASSES = ["akiec", "bcc", "bkl", "df", "mel", "nv", "vasc"]  # model output order
CLASS_NAMES = {
    "akiec": "Actinic keratosis / Bowen's disease",
    "bcc": "Basal cell carcinoma",
    "bkl": "Benign keratosis",
    "df": "Dermatofibroma",
    "mel": "Melanoma",
    "nv": "Melanocytic nevus (mole)",
    "vasc": "Vascular lesion",
}
CLASS_TYPE = {
    "akiec": "pre-cancerous / early cancer", "bcc": "malignant", "mel": "malignant",
    "bkl": "benign", "df": "benign", "nv": "benign", "vasc": "benign",
}
IMAGE_RE = re.compile(r"^(ISIC_\d+)\.(jpg|jpeg|png)$", re.IGNORECASE)
MODEL_CHOICES = ["cnn", "efficientnetb0", "mobilenetv2"]


# --------------------------------------------------------------------------- #
# Arguments
# --------------------------------------------------------------------------- #
def parse_args():
    p = argparse.ArgumentParser(description="Train and compare 7-class skin lesion models.")
    p.add_argument("--data-dir", default="dataset",
                   help="Folder searched (with subfolders) for ISIC_*.jpg images. Default: dataset")
    p.add_argument("--metadata", default=None,
                   help="Path to HAM10000_metadata.csv. Default: found inside --data-dir")
    p.add_argument("--out", default="training_output_7class", help="Output folder")
    p.add_argument("--models", default="cnn,efficientnetb0",
                   help="Comma-separated: cnn, efficientnetb0, mobilenetv2. Default: cnn,efficientnetb0")
    p.add_argument("--img-size", type=int, default=224)
    p.add_argument("--batch-size", type=int, default=32)
    p.add_argument("--epochs-cnn", type=int, default=25, help="Max epochs for the CNN. Default: 25")
    p.add_argument("--epochs-head", type=int, default=8, help="Max head epochs (pretrained). Default: 8")
    p.add_argument("--epochs-fine", type=int, default=15, help="Max fine-tune epochs. Default: 15")
    p.add_argument("--weights", choices=["imagenet", "none"], default="imagenet",
                   help="Starting weights for the pretrained models. Default: imagenet")
    p.add_argument("--quick", action="store_true",
                   help="Tiny run (about 30 images per class, 1 epoch) to check that everything works")
    args = p.parse_args()
    args.models = [m.strip().lower() for m in args.models.split(",") if m.strip()]
    bad = [m for m in args.models if m not in MODEL_CHOICES]
    if bad or not args.models:
        sys.exit(f"Unknown model(s) {bad}. Choose from: {', '.join(MODEL_CHOICES)}")
    return args


# --------------------------------------------------------------------------- #
# Data discovery and audit
# --------------------------------------------------------------------------- #
def find_metadata(data_dir: Path) -> Path:
    hits = sorted(data_dir.rglob("HAM10000_metadata.csv"))
    if not hits:
        sys.exit(f"Could not find HAM10000_metadata.csv under {data_dir}. Pass it with --metadata.")
    return hits[0]


def find_images(data_dir: Path) -> dict:
    """image_id -> path of the first copy found (the same file can sit in several folders)."""
    found = {}
    for root, _dirs, files in os.walk(data_dir):
        for name in files:
            m = IMAGE_RE.match(name)
            if m and m.group(1) not in found:
                found[m.group(1)] = str(Path(root) / name)
    return found


def dhash(img: Image.Image, size=16):
    """256-bit perceptual difference hash: equal for visually identical images
    (for example the same photo saved twice). Returns None for near-blank images,
    whose hash says nothing about their content."""
    g = img.convert("L").resize((size + 1, size), Image.BILINEAR)
    a = np.asarray(g, dtype=np.int16)
    bits = (a[:, 1:] > a[:, :-1]).flatten()
    if not 0.1 <= bits.mean() <= 0.9:
        return None
    return np.packbits(bits).tobytes().hex()


def check_one(item):
    image_id, path = item
    try:
        data = Path(path).read_bytes()
        md5 = hashlib.md5(data).hexdigest()
        img = Image.open(io.BytesIO(data))
        img.load()  # full decode: catches truncated or damaged files
        if img.width < 32 or img.height < 32:
            return image_id, None, None, f"too small ({img.width}x{img.height})"
        return image_id, md5, dhash(img), None
    except Exception as e:  # noqa: BLE001 - any failure means the file is unusable
        return image_id, None, None, f"{type(e).__name__}: {e}"


def audit(meta_path: Path, images: dict, out: Path):
    """Match labels to files and check every image. Returns (records, audit_summary)."""
    rows = list(csv.DictReader(open(meta_path, newline="", encoding="utf-8")))
    meta_ids = [r["image_id"] for r in rows]
    dup_meta = [i for i, c in Counter(meta_ids).items() if c > 1]
    missing = [i for i in meta_ids if i not in images]
    extra = sorted(set(images) - set(meta_ids))
    bad_labels = [r["image_id"] for r in rows if r["dx"] not in CLASSES]

    to_check = [(r["image_id"], images[r["image_id"]]) for r in rows
                if r["image_id"] in images and r["dx"] in CLASSES]
    print(f"Checking {len(to_check)} images for damage and duplicates (about 1-3 minutes) ...")
    t0 = time.time()
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(check_one, to_check, chunksize=64))
    print(f"  done in {time.time() - t0:.0f}s")

    md5_of, dh_of, corrupted = {}, {}, {}
    for image_id, md5, dh, err in results:
        if err:
            corrupted[image_id] = err
        else:
            md5_of[image_id], dh_of[image_id] = md5, dh

    by_md5, by_dh = defaultdict(list), defaultdict(list)
    for i, h in md5_of.items():
        by_md5[h].append(i)
    for i, h in dh_of.items():
        if h is not None:
            by_dh[h].append(i)
    exact_groups = [sorted(g) for g in by_md5.values() if len(g) > 1]
    exact_sets = [set(g) for g in exact_groups]
    # near-identical = same perceptual hash but not already an identical-file group;
    # very large groups mean the hash is not telling images apart, so they are ignored
    near_all = [sorted(g) for g in by_dh.values() if len(g) > 1 and set(g) not in exact_sets]
    near_groups = [g for g in near_all if len(g) <= 6]
    near_ignored = len(near_all) - len(near_groups)

    row_of = {r["image_id"]: r for r in rows}
    records = []
    for image_id in md5_of:
        r = row_of[image_id]
        records.append({"image_id": image_id, "lesion_id": r["lesion_id"], "dx": r["dx"],
                        "label": CLASSES.index(r["dx"]), "path": images[image_id]})

    # Groups: same lesion, or duplicate images, must end up in the same split
    parent = {}

    def find(x):
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    for r in records:
        union("img:" + r["image_id"], "les:" + r["lesion_id"])
    for g in exact_groups + near_groups:
        for other in g[1:]:
            union("img:" + g[0], "img:" + other)
    for r in records:
        r["group"] = find("img:" + r["image_id"])

    # Identical files that carry different labels cannot both be right: drop them.
    # Near-identical images with different labels are only reported, not dropped.
    conflicts = set()
    for g in exact_groups:
        if len({row_of[i]["dx"] for i in g}) > 1:
            conflicts.update(g)
    near_label_mismatch = [g for g in near_groups if len({row_of[i]["dx"] for i in g}) > 1]
    if conflicts:
        records = [r for r in records if r["image_id"] not in conflicts]

    cross_lesion = [g for g in exact_groups + near_groups
                    if len({row_of[i]["lesion_id"] for i in g}) > 1]

    folder = out / "data_audit"
    folder.mkdir(parents=True, exist_ok=True)
    with open(folder / "corrupted_images.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["image_id", "path", "problem"])
        for i, err in sorted(corrupted.items()):
            w.writerow([i, images.get(i, ""), err])
    with open(folder / "duplicate_images.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["kind", "group", "image_id", "lesion_id", "dx"])
        for kind, groups in [("identical file", exact_groups), ("near-identical image", near_groups)]:
            for n, g in enumerate(groups, 1):
                for i in g:
                    w.writerow([kind, n, i, row_of[i]["lesion_id"], row_of[i]["dx"]])
    with open(folder / "missing_images.txt", "w", encoding="utf-8") as f:
        f.write("\n".join(missing))

    summary = {
        "metadata_rows": len(rows),
        "duplicate_metadata_rows": len(dup_meta),
        "unknown_labels": len(bad_labels),
        "missing_files": len(missing),
        "extra_files_not_in_metadata": len(extra),
        "corrupted_or_unreadable": len(corrupted),
        "identical_file_groups": len(exact_groups),
        "near_identical_groups": len(near_groups),
        "near_identical_groups_with_different_labels": len(near_label_mismatch),
        "near_identical_hash_groups_ignored_as_too_large": near_ignored,
        "duplicate_groups_across_different_lesions": len(cross_lesion),
        "dropped_identical_files_with_conflicting_labels": len(conflicts),
        "usable_images": len(records),
        "lesions": len({r["lesion_id"] for r in records}),
        "groups_after_merging_duplicates": len({r["group"] for r in records}),
        "class_counts": dict(sorted(Counter(r["dx"] for r in records).items())),
    }
    return records, summary


# --------------------------------------------------------------------------- #
# Split
# --------------------------------------------------------------------------- #
def split_by_group(records, fractions=(0.70, 0.15, 0.15), seed=SEED):
    groups = defaultdict(list)
    for r in records:
        groups[r["group"]].append(r)
    by_class = defaultdict(list)
    for gid, recs in groups.items():
        # a group's class is its most common label (groups are single-label after the audit)
        by_class[Counter(r["dx"] for r in recs).most_common(1)[0][0]].append(gid)
    rng = random.Random(seed)
    splits = {"train": [], "val": [], "test": []}
    for dx in sorted(by_class):
        gids = sorted(by_class[dx])
        rng.shuffle(gids)
        n_train = round(len(gids) * fractions[0])
        n_val = round(len(gids) * fractions[1])
        for name, part in [("train", gids[:n_train]), ("val", gids[n_train:n_train + n_val]),
                           ("test", gids[n_train + n_val:])]:
            for gid in part:
                splits[name].extend(groups[gid])
    for name in splits:
        splits[name].sort(key=lambda r: r["image_id"])
    sets = {n: {r["group"] for r in v} for n, v in splits.items()}
    if (sets["train"] & sets["val"]) or (sets["train"] & sets["test"]) or (sets["val"] & sets["test"]):
        sys.exit("Internal error: a lesion/duplicate group appears in more than one split.")
    return splits


def shrink_for_quick(splits, per_class=None, seed=SEED):
    per_class = per_class or {"train": 30, "val": 10, "test": 10}
    rng = random.Random(seed)
    out = {}
    for name, recs in splits.items():
        by = defaultdict(list)
        for r in recs:
            by[r["dx"]].append(r)
        out[name] = [r for dx in sorted(by) for r in rng.sample(by[dx], min(len(by[dx]), per_class[name]))]
    return out


def write_splits(splits, folder: Path):
    folder.mkdir(parents=True, exist_ok=True)
    for name, recs in splits.items():
        with open(folder / f"{name}.csv", "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=["image_id", "lesion_id", "dx", "label", "group", "path"])
            w.writeheader()
            w.writerows(recs)


# --------------------------------------------------------------------------- #
# tf.data pipeline - every model receives raw RGB 0-255; normalisation is inside the model
# --------------------------------------------------------------------------- #
def make_dataset(recs, img_size, batch_size, training, class_weights=None):
    paths = [r["path"] for r in recs]
    onehot = np.eye(len(CLASSES), dtype="float32")[[r["label"] for r in recs]]

    def load(path):
        img = tf.io.decode_image(tf.io.read_file(path), channels=3, expand_animations=False)
        img.set_shape([None, None, 3])
        img = tf.image.resize(tf.cast(img, tf.float32), [img_size, img_size],
                              method="bicubic", antialias=True)  # within ~1 grey level of PIL
        return tf.round(tf.clip_by_value(img, 0.0, 255.0))

    def augment(img):
        img = tf.image.random_flip_left_right(img)
        img = tf.image.random_flip_up_down(img)
        img = tf.image.rot90(img, k=tf.random.uniform([], 0, 4, dtype=tf.int32))
        crop = tf.cast(tf.cast(img_size, tf.float32) * tf.random.uniform([], 0.80, 1.0), tf.int32)
        img = tf.image.random_crop(img, [crop, crop, 3])
        img = tf.image.resize(img, [img_size, img_size])
        img = tf.image.random_brightness(img, max_delta=20.0)
        img = tf.image.random_contrast(img, 0.85, 1.15)
        img = tf.image.random_saturation(img, 0.85, 1.15)
        return tf.clip_by_value(img, 0.0, 255.0)

    if training:
        w = np.array([class_weights[r["label"]] for r in recs], dtype="float32")
        ds = tf.data.Dataset.from_tensor_slices((paths, onehot, w))
        ds = ds.shuffle(len(paths), seed=SEED, reshuffle_each_iteration=True)
        ds = ds.map(lambda p, y, sw: (augment(load(p)), y, sw), num_parallel_calls=tf.data.AUTOTUNE)
    else:
        ds = tf.data.Dataset.from_tensor_slices((paths, onehot))
        ds = ds.map(lambda p, y: (load(p), y), num_parallel_calls=tf.data.AUTOTUNE)
    return ds.batch(batch_size).prefetch(tf.data.AUTOTUNE)


# --------------------------------------------------------------------------- #
# Models
# --------------------------------------------------------------------------- #
def build_cnn(img_size):
    """The CNN from melanoma_train.ipynb, with 7 outputs. Rescaling replaces the old /255 step."""
    return keras.Sequential([
        keras.Input(shape=(img_size, img_size, 3), name="image"),
        layers.Rescaling(1.0 / 255, name="scale_0_1"),
        layers.Conv2D(32, (3, 3), activation="relu"),
        layers.MaxPooling2D(2, 2),
        layers.Conv2D(64, (3, 3), activation="relu"),
        layers.MaxPooling2D(2, 2),
        layers.Conv2D(128, (3, 3), activation="relu"),
        layers.MaxPooling2D(2, 2),
        layers.Flatten(),
        layers.Dense(128, activation="relu"),
        layers.Dropout(0.5),
        layers.Dense(len(CLASSES), activation="softmax", name="class_probabilities"),
    ], name="original_cnn")


def build_pretrained(name, img_size, weights):
    w = None if weights == "none" else weights
    inputs = keras.Input(shape=(img_size, img_size, 3), name="image")
    if name == "efficientnetb0":
        # EfficientNet in Keras normalises inside the model and expects 0-255 input
        base = keras.applications.EfficientNetB0(include_top=False, weights=w,
                                                 input_shape=(img_size, img_size, 3))
        x = inputs
    else:
        base = keras.applications.MobileNetV2(include_top=False, weights=w,
                                              input_shape=(img_size, img_size, 3))
        x = layers.Rescaling(1.0 / 127.5, offset=-1.0, name="scale_minus1_1")(inputs)
    base.trainable = False
    x = base(x, training=False)  # BatchNorm stays in inference mode, also when fine-tuning
    x = layers.GlobalAveragePooling2D(name="gap")(x)
    x = layers.Dropout(0.3, name="dropout")(x)
    outputs = layers.Dense(len(CLASSES), activation="softmax", name="class_probabilities")(x)
    return keras.Model(inputs, outputs, name=name)


FINE_TUNE_FROM = {"efficientnetb0": "block6a_", "mobilenetv2": "block_13_"}


def unfreeze_top(model, name):
    base = next(l for l in model.layers if isinstance(l, keras.Model))
    base.trainable = True
    start = next(i for i, l in enumerate(base.layers) if l.name.startswith(FINE_TUNE_FROM[name]))
    n = 0
    for i, layer in enumerate(base.layers):
        layer.trainable = i >= start and not isinstance(layer, layers.BatchNormalization)
        n += layer.trainable
    print(f"Fine-tuning {n} of {len(base.layers)} {name} layers (from {FINE_TUNE_FROM[name]}*, BatchNorm frozen)")


def compile_model(model, lr):
    model.compile(
        optimizer=keras.optimizers.Adam(learning_rate=lr),
        loss="categorical_crossentropy",
        metrics=["accuracy", keras.metrics.F1Score(average="macro", name="macro_f1")],
    )


def fit_phase(model, tag, train_ds, val_ds, epochs, out: Path, patience, reduce_lr=False):
    ckpt = out / "checkpoints" / f"{tag}.keras"
    ckpt.parent.mkdir(parents=True, exist_ok=True)
    callbacks = [
        keras.callbacks.ModelCheckpoint(str(ckpt), monitor="val_macro_f1", mode="max",
                                        save_best_only=True, verbose=1),
        keras.callbacks.EarlyStopping(monitor="val_macro_f1", mode="max", patience=patience, verbose=1),
        keras.callbacks.CSVLogger(str(out / "checkpoints" / f"{tag}_history.csv")),
    ]
    if reduce_lr:
        callbacks.append(keras.callbacks.ReduceLROnPlateau(monitor="val_macro_f1", mode="max",
                                                           factor=0.3, patience=2, min_lr=1e-7, verbose=1))
    print(f"\n=== {tag}: up to {epochs} epochs ===")
    t0 = time.time()
    hist = model.fit(train_ds, validation_data=val_ds, epochs=epochs, callbacks=callbacks, verbose=1)
    minutes = (time.time() - t0) / 60
    print(f"{tag} took {minutes:.1f} min")
    return hist.history, ckpt, minutes


# --------------------------------------------------------------------------- #
# Evaluation
# --------------------------------------------------------------------------- #
def predict_probs(model, ds):
    return model.predict(ds, verbose=0)


def evaluate(y, probs):
    pred = probs.argmax(1)
    labels = list(range(len(CLASSES)))
    p, r, f, s = precision_recall_fscore_support(y, pred, labels=labels, zero_division=0)
    cm = confusion_matrix(y, pred, labels=labels)
    try:
        auc = roc_auc_score(np.eye(len(CLASSES))[y], probs, average="macro", multi_class="ovr")
    except ValueError:
        auc = float("nan")
    mp, mr, mf, _ = precision_recall_fscore_support(y, pred, average="macro", zero_division=0)
    _, _, wf, _ = precision_recall_fscore_support(y, pred, average="weighted", zero_division=0)
    return {
        "accuracy": float((pred == y).mean()),
        "balanced_accuracy": float(balanced_accuracy_score(y, pred)),
        "macro_precision": float(mp), "macro_recall": float(mr), "macro_f1": float(mf),
        "weighted_f1": float(wf),
        "macro_roc_auc_ovr": float(auc),
        "melanoma_recall": float(r[CLASSES.index("mel")]),
        "per_class": {c: {"precision": float(p[i]), "recall": float(r[i]), "f1": float(f[i]),
                          "support": int(s[i])} for i, c in enumerate(CLASSES)},
        "confusion_matrix": cm.tolist(),
    }


def r4(x):
    return round(float(x), 4)


def save_model_outputs(name, history, n_head, test_eval, y_test, probs_test, splits, folder: Path):
    folder.mkdir(parents=True, exist_ok=True)
    keys = [k for k in ["loss", "val_loss", "accuracy", "val_accuracy", "macro_f1", "val_macro_f1"] if k in history]
    with open(folder / "history.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["epoch", "phase"] + keys)
        for i in range(len(history["loss"])):
            phase = "train" if n_head == 0 else ("head" if i < n_head else "fine-tune")
            w.writerow([i + 1, phase] + [r4(history[k][i]) for k in keys])
    with open(folder / "per_class_metrics.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["class", "name", "precision", "recall", "f1", "support"])
        for c in CLASSES:
            m = test_eval["per_class"][c]
            w.writerow([c, CLASS_NAMES[c], r4(m["precision"]), r4(m["recall"]), r4(m["f1"]), m["support"]])
    with open(folder / "test_predictions.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["image_id", "true", "predicted"] + [f"p_{c}" for c in CLASSES])
        for r, pr in zip(splits["test"], probs_test):
            w.writerow([r["image_id"], r["dx"], CLASSES[int(pr.argmax())]] + [r4(v) for v in pr])
    with open(folder / "test_metrics.json", "w") as f:
        json.dump(test_eval, f, indent=2)

    if not HAVE_PLT:
        return
    plt.rcParams.update({"figure.facecolor": "white", "savefig.facecolor": "white", "font.size": 10})
    epochs = np.arange(1, len(history["loss"]) + 1)
    for key, title, fname in [("accuracy", "Accuracy", "accuracy_curve.png"), ("loss", "Loss", "loss_curve.png")]:
        fig, ax = plt.subplots(figsize=(6.4, 4.2))
        ax.plot(epochs, history[key], marker="o", ms=3, label="Training")
        ax.plot(epochs, history["val_" + key], marker="o", ms=3, label="Validation")
        if 0 < n_head < len(epochs):
            ax.axvline(n_head + 0.5, color="grey", ls="--", lw=1)
            ax.text(n_head + 0.6, ax.get_ylim()[1], " fine-tuning", va="top", fontsize=8, color="grey")
        ax.xaxis.set_major_locator(matplotlib.ticker.MaxNLocator(integer=True))
        ax.set_xlabel("Epoch"); ax.set_ylabel(title); ax.set_title(f"{title} - {name}")
        ax.grid(alpha=0.3); ax.legend()
        fig.tight_layout(); fig.savefig(folder / fname, dpi=200); plt.close(fig)

    cm = np.array(test_eval["confusion_matrix"])
    for norm in (False, True):
        data = cm / np.maximum(cm.sum(1, keepdims=True), 1) if norm else cm
        fig, ax = plt.subplots(figsize=(7, 6))
        ax.imshow(data, cmap="Blues")
        for i in range(len(CLASSES)):
            for j in range(len(CLASSES)):
                txt = f"{data[i, j]:.2f}" if norm else str(int(data[i, j]))
                ax.text(j, i, txt, ha="center", va="center", fontsize=9,
                        color="white" if data[i, j] > data.max() / 2 else "black")
        ax.set_xticks(range(len(CLASSES))); ax.set_xticklabels(CLASSES)
        ax.set_yticks(range(len(CLASSES))); ax.set_yticklabels(CLASSES)
        ax.set_xlabel("Predicted"); ax.set_ylabel("Actual")
        ax.set_title(f"Confusion matrix{' (row %)' if norm else ''} - {name} - test set")
        fig.tight_layout()
        fig.savefig(folder / ("confusion_matrix_normalised.png" if norm else "confusion_matrix.png"), dpi=200)
        plt.close(fig)


def plot_distribution(splits, folder: Path):
    if not HAVE_PLT:
        return
    counts = {n: Counter(r["dx"] for r in recs) for n, recs in splits.items()}
    x = np.arange(len(CLASSES)); width = 0.27
    fig, ax = plt.subplots(figsize=(8, 4.5))
    for k, name in enumerate(["train", "val", "test"]):
        vals = [counts[name].get(c, 0) for c in CLASSES]
        bars = ax.bar(x + (k - 1) * width, vals, width, label=name)
        ax.bar_label(bars, fontsize=7, padding=1)
    ax.set_xticks(x); ax.set_xticklabels(CLASSES); ax.set_ylabel("Images")
    ax.set_title("Class distribution by split (lesion-level split)"); ax.legend(); ax.grid(axis="y", alpha=0.3)
    fig.tight_layout(); fig.savefig(folder / "class_distribution.png", dpi=200); plt.close(fig)


def plot_comparison(rows, out: Path):
    if not HAVE_PLT or not rows:
        return
    metrics = [("test_accuracy", "Accuracy"), ("test_balanced_accuracy", "Balanced acc."),
               ("test_macro_f1", "Macro F1"), ("test_melanoma_recall", "Melanoma recall")]
    x = np.arange(len(metrics)); width = 0.8 / len(rows)
    fig, ax = plt.subplots(figsize=(8, 4.5))
    for k, row in enumerate(rows):
        bars = ax.bar(x + (k - (len(rows) - 1) / 2) * width, [row[m] for m, _ in metrics], width, label=row["model"])
        ax.bar_label(bars, fmt="%.2f", fontsize=8, padding=1)
    ax.set_xticks(x); ax.set_xticklabels([t for _, t in metrics]); ax.set_ylim(0, 1.05)
    ax.set_title("Model comparison - test set"); ax.legend(); ax.grid(axis="y", alpha=0.3)
    fig.tight_layout(); fig.savefig(out / "model_comparison.png", dpi=200); plt.close(fig)


# --------------------------------------------------------------------------- #
# Main
# --------------------------------------------------------------------------- #
def main():
    args = parse_args()
    keras.utils.set_random_seed(SEED)
    data_dir = Path(args.data_dir).resolve()
    out = Path(args.out + ("_quick" if args.quick and args.out == "training_output_7class" else "")).resolve()
    out.mkdir(parents=True, exist_ok=True)
    if args.quick:
        args.epochs_cnn = args.epochs_head = args.epochs_fine = 1
        args.batch_size = min(args.batch_size, 16)

    print(f"TensorFlow {tf.__version__} | Keras {keras.__version__}")
    gpus = tf.config.list_physical_devices("GPU")
    print("GPU:", gpus if gpus else "none - training on CPU")
    print("Models to train:", ", ".join(args.models))

    meta_path = Path(args.metadata).resolve() if args.metadata else find_metadata(data_dir)
    print(f"Metadata: {meta_path}\nSearching for images under {data_dir} ...")
    records, audit_summary = audit(meta_path, find_images(data_dir), out)
    print("Data audit:")
    for k, v in audit_summary.items():
        print(f"  {k}: {v}")
    if audit_summary["usable_images"] < 0.9 * audit_summary["metadata_rows"]:
        sys.exit("Fewer than 90% of the images are usable. Check the data audit files.")

    splits = split_by_group(records)
    if args.quick:
        splits = shrink_for_quick(splits)
    write_splits(splits, out / "splits")
    plot_distribution(splits, out / "data_audit")
    split_table = {n: dict(sorted(Counter(r["dx"] for r in recs).items())) for n, recs in splits.items()}
    for n, recs in splits.items():
        print(f"  {n:5s}: {len(recs):5d} images  {split_table[n]}")

    train_counts = Counter(r["label"] for r in splits["train"])
    n_train = len(splits["train"])
    class_weights = {i: n_train / (len(CLASSES) * train_counts[i]) for i in range(len(CLASSES))}
    print("Class weights:", {CLASSES[i]: round(w, 2) for i, w in class_weights.items()})

    train_ds = make_dataset(splits["train"], args.img_size, args.batch_size, True, class_weights)
    val_ds = make_dataset(splits["val"], args.img_size, args.batch_size, False)
    test_ds = make_dataset(splits["test"], args.img_size, args.batch_size, False)
    y_val = np.array([r["label"] for r in splits["val"]])
    y_test = np.array([r["label"] for r in splits["test"]])

    rows, evals, best = [], {}, None
    for name in args.models:
        keras.utils.set_random_seed(SEED)
        t_start = time.time()
        if name == "cnn":
            model = build_cnn(args.img_size)
            compile_model(model, 1e-3)
            h, ckpt, _ = fit_phase(model, "cnn", train_ds, val_ds, args.epochs_cnn, out, patience=5, reduce_lr=True)
            history, n_head = h, 0
            model = keras.models.load_model(ckpt)
        else:
            model = build_pretrained(name, args.img_size, args.weights)
            compile_model(model, 1e-3)
            h1, ck1, _ = fit_phase(model, f"{name}_head", train_ds, val_ds, args.epochs_head, out, patience=3)
            model = keras.models.load_model(ck1)
            f1_head = evaluate(y_val, predict_probs(model, val_ds))["macro_f1"]
            unfreeze_top(model, name)
            compile_model(model, 2e-5)
            h2, ck2, _ = fit_phase(model, f"{name}_fine", train_ds, val_ds, args.epochs_fine, out,
                                   patience=4, reduce_lr=True)
            model = keras.models.load_model(ck2)
            f1_fine = evaluate(y_val, predict_probs(model, val_ds))["macro_f1"]
            if f1_fine < f1_head:
                print(f"{name}: fine-tuning did not beat the head-only model on validation; keeping head-only.")
                model = keras.models.load_model(ck1)
            history = {k: list(h1.get(k, [])) + list(h2.get(k, [])) for k in set(h1) | set(h2) if k != "learning_rate"}
            n_head = len(h1["loss"])
        minutes = (time.time() - t_start) / 60

        val_eval = evaluate(y_val, predict_probs(model, val_ds))
        probs_test = predict_probs(model, test_ds)
        test_eval = evaluate(y_test, probs_test)
        evals[name] = (val_eval, test_eval)
        save_model_outputs(name, history, n_head, test_eval, y_test, probs_test, splits, out / name)
        rows.append({"model": name, "params": int(model.count_params()), "train_minutes": round(minutes, 1),
                     "epochs_run": len(history["loss"]), "val_macro_f1": r4(val_eval["macro_f1"]),
                     **{f"test_{k}": r4(v) for k, v in test_eval.items() if not isinstance(v, (dict, list))}})
        print(f"\n{name}: validation macro-F1 {val_eval['macro_f1']:.4f} | test accuracy "
              f"{test_eval['accuracy']:.4f}, macro-F1 {test_eval['macro_f1']:.4f}, "
              f"melanoma recall {test_eval['melanoma_recall']:.4f}")
        if best is None or val_eval["macro_f1"] > best[1]:
            best = (name, val_eval["macro_f1"])
            model.save(out / "model.keras")
            print(f"  -> best so far on validation; saved as {out / 'model.keras'}")
        keras.backend.clear_session()

    with open(out / "comparison.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader(); w.writerows(rows)
    plot_comparison(rows, out)

    chosen, _ = best
    val_eval, test_eval = evals[chosen]
    info = {
        "model_file": "model.keras",
        "task": "multiclass",
        "architecture": chosen,
        "classes": CLASSES,
        "class_names": [CLASS_NAMES[c] for c in CLASSES],
        "class_types": [CLASS_TYPE[c] for c in CLASSES],
        "img_size": args.img_size,
        "input": "RGB, resized to img_size x img_size, raw pixel values 0-255 (normalisation is inside the model)",
        "selection": "highest validation macro-F1 among: " + ", ".join(args.models),
        "split": "70/15/15 by lesion (duplicates kept together), stratified by class, seed 42",
        "split_counts": {n: len(r) for n, r in splits.items()},
        "quick_run": args.quick,
        "trained_at": datetime.datetime.now().isoformat(timespec="seconds"),
        "tensorflow": tf.__version__, "keras": keras.__version__,
        "validation_macro_f1": r4(val_eval["macro_f1"]),
        "test_metrics": {k: r4(v) for k, v in test_eval.items() if not isinstance(v, (dict, list))},
        "dataset": "HAM10000 (Tschandl et al., 2018), doi:10.7910/DVN/DBW86T, licence CC BY-NC 4.0",
    }
    with open(out / "model_info.json", "w") as f:
        json.dump(info, f, indent=2)
    with open(out / "data_audit" / "audit_summary.json", "w") as f:
        json.dump(audit_summary, f, indent=2)

    # ---- text report ----
    L = ["Smart Dermatology - 7-class skin lesion model report", "=" * 54,
         f"Run: {info['trained_at']}   TensorFlow {tf.__version__}   Keras {keras.__version__}"
         + ("   [QUICK TEST RUN - numbers are meaningless]" if args.quick else ""),
         "Dataset: HAM10000 (Tschandl, Rosendahl & Kittler, 2018), licence CC BY-NC 4.0", "",
         "DATA AUDIT"]
    L += [f"  {k.replace('_', ' ')}: {v}" for k, v in audit_summary.items()]
    L += ["", "SPLIT (by lesion, duplicates kept together)"]
    L += [f"  {n:5s} {len(splits[n]):5d} images  " + "  ".join(f"{c}={split_table[n].get(c, 0)}" for c in CLASSES)
          for n in ["train", "val", "test"]]
    L += ["", "Class weights: " + ", ".join(f"{CLASSES[i]} {w:.2f}" for i, w in class_weights.items()), "",
          "MODEL COMPARISON (test set; the model is chosen on validation macro-F1)",
          f"  {'model':16s}{'val F1':>8s}{'acc':>8s}{'bal.acc':>9s}{'prec':>8s}{'recall':>8s}{'F1':>8s}"
          f"{'AUC':>8s}{'mel rec':>9s}{'min':>7s}"]
    for row in rows:
        L.append(f"  {row['model']:16s}{row['val_macro_f1']:8.3f}{row['test_accuracy']:8.3f}"
                 f"{row['test_balanced_accuracy']:9.3f}{row['test_macro_precision']:8.3f}"
                 f"{row['test_macro_recall']:8.3f}{row['test_macro_f1']:8.3f}{row['test_macro_roc_auc_ovr']:8.3f}"
                 f"{row['test_melanoma_recall']:9.3f}{row['train_minutes']:7.1f}")
    L += ["  (precision, recall and F1 are macro averages over the 7 classes)", "",
          f"CHOSEN MODEL: {chosen}  -> saved as model.keras"]
    for name in args.models:
        _, te = evals[name]
        L += ["", f"--- {name}: per-class results on the test set ---",
              f"  {'class':6s}{'name':38s}{'precision':>10s}{'recall':>8s}{'F1':>8s}{'images':>8s}"]
        for c in CLASSES:
            m = te["per_class"][c]
            L.append(f"  {c:6s}{CLASS_NAMES[c]:38s}{m['precision']:10.3f}{m['recall']:8.3f}{m['f1']:8.3f}{m['support']:8d}")
        L += ["  Confusion matrix (rows = actual, columns = predicted):",
              "        " + "".join(f"{c:>7s}" for c in CLASSES)]
        L += [f"  {c:6s}" + "".join(f"{v:7d}" for v in te["confusion_matrix"][i]) for i, c in enumerate(CLASSES)]
    report = "\n".join(L)
    (out / "evaluation_report.txt").write_text(report, encoding="utf-8")
    print("\n" + report)
    print(f"\nDone. Everything is in {out}")


if __name__ == "__main__":
    main()
