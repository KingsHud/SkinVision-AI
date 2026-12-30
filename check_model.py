import tensorflow as tf
import numpy as np
from pathlib import Path
from PIL import Image

model = tf.keras.models.load_model("cnn_model.h5", compile=False)

print("Model input:", model.input_shape)
print("Model output:", model.output_shape)

for label in ["benign", "malignant"]:
    folder = Path("dataset/dataset/train") / label
    images = list(folder.glob("*.jpg")) + list(folder.glob("*.jpeg")) + list(folder.glob("*.png"))

    if not images:
        print(f"No images found for {label}")
        continue

    print(f"\nTesting {label.upper()} image:")

    for image_path in images[:3]:
        img = Image.open(image_path).convert("RGB").resize((224, 224))
        arr = np.array(img, dtype=np.float32) / 255.0
        arr = np.expand_dims(arr, axis=0)

        prediction = model.predict(arr, verbose=0)
        score = float(prediction[0][0])

        print(image_path.name, "Raw score:", score)
