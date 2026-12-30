import React, { useState } from 'react';
import * as tf from '@tensorflow/tfjs';

const SkinCancerPredictor = () => {
  const [result, setResult] = useState(null);
  const [imageURL, setImageURL] = useState(null);

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const image = new Image();
      image.src = reader.result;
      setImageURL(reader.result);

      image.onload = async () => {
        const tensor = tf.browser
          .fromPixels(image)
          .resizeNearestNeighbor([224, 224])
          .toFloat()
          .div(255.0)
          .expandDims();

        const model = await tf.loadLayersModel('/model/model.json');
        const prediction = model.predict(tensor);
        const value = prediction.dataSync()[0];
        setResult(value > 0.5 ? 'Malignant' : 'Benign');
      };
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="p-6 text-center">
      <h2 className="text-xl font-bold mb-4">Skin Cancer Detection</h2>
      <input type="file" onChange={handleImageUpload} accept="image/*" />
      {imageURL && <img src={imageURL} alt="Uploaded" className="w-64 mx-auto my-4" />}
      {result && (
        <p className="text-lg font-semibold">
          Prediction: <span className={result === 'Malignant' ? 'text-red-500' : 'text-green-500'}>{result}</span>
        </p>
      )}
    </div>
  );
};

export default SkinCancerPredictor;
