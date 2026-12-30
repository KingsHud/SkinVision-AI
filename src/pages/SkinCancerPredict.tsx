import React, { useState } from "react";
import { API_URL } from '../lib/api';

const SkinCancerPredict: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<string>("");

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFile(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file) {
      alert("Please select an image first");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(`${API_URL}/predict`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Failed to get prediction");
      }

      const data = await response.json();
      setResult(data.prediction);
    } catch (error) {
      console.error(error);
      alert("Error during prediction");
    }
  };

  return (
    <div style={{ padding: "2rem" }}>
      <h1>Melanoma Skin Cancer Detection</h1>
      <input type="file" accept="image/*" onChange={handleFileChange} />
      <button onClick={handleUpload} style={{ marginLeft: 10 }}>
        Predict
      </button>

      {result && (
        <h2>
          Prediction: {result === "malignant" ? "Cancer" : "No Cancer"}
        </h2>
      )}
    </div>
  );
};

export default SkinCancerPredict;
