import tensorflow as tf
import numpy as np
from tensorflow.keras.preprocessing.image import ImageDataGenerator
from sklearn.metrics import confusion_matrix, classification_report

model = tf.keras.models.load_model("cnn_model.h5", compile=False)

generator = ImageDataGenerator(rescale=1./255).flow_from_directory(
    "dataset/dataset_final/test",
    target_size=(224, 224),
    batch_size=32,
    class_mode="binary",
    shuffle=False
)

print("\nCLASS MAPPING:", generator.class_indices)

probs = model.predict(generator, verbose=1).reshape(-1)
actual = generator.classes
predicted = (probs > 0.5).astype(int)

print("\nCONFUSION MATRIX:")
print(confusion_matrix(actual, predicted))

print("\nCLASSIFICATION REPORT:")
print(classification_report(
    actual,
    predicted,
    target_names=list(generator.class_indices.keys()),
    zero_division=0
))

for label, index in generator.class_indices.items():
    scores = probs[actual == index]
    print(f"\n{label.upper()}:")
    print("Images:", len(scores))
    print("Minimum score:", scores.min())
    print("Maximum score:", scores.max())
    print("Average score:", scores.mean())
