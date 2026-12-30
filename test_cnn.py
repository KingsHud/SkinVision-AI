import tensorflow as tf
import numpy as np
from pathlib import Path
from PIL import Image

model = tf.keras.models.load_model("cnn_model.h5", compile=False)

for label in ["benign", "malignant"]:
    folder = Path("dataset/dataset_final/test") / label
    images = list(folder.glob("*.jpg")) + list(folder.glob("*.jpeg")) + list(folder.glob("*.png"))

    print(f"\nACTUAL CLASS: {label.upper()}")

    for path in images[:10]:
        img = Image.open(path).convert("RGB").resize((224, 224))
        arr = np.array(img, dtype=np.float32) / 255.0
        arr = np.expand_dims(arr, axis=0)

        score = float(model.predict(arr, verbose=0)[0][0])
        predicted = "MALIGNANT" if score > 0.5 else "BENIGN"

        print(f"{path.name} | Score: {score:.4f} | Predicted: {predicted}")
