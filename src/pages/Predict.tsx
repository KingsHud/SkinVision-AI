import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ScanLine } from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "../contexts/AuthContext";
import ImageUploader from "../components/ui/ImageUploader";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import ResultCard, { ApiAnalysis, InvalidImageNotice } from "../components/ui/ResultCard";
import { API_URL } from '../lib/api';

const Predict: React.FC = () => {
  const { user } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ApiAnalysis | null>(null);
  const [invalidImage, setInvalidImage] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleFileChange = (selected: File) => {
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
    setResult(null);
    setInvalidImage(null);
  };

  const handleClear = () => {
    setFile(null);
    setPreview("");
    setResult(null);
    setInvalidImage(null);
  };

  const handleUpload = async (photo?: File) => {
    const image = photo ?? file;
    if (!image) {
      toast.error("Please select an image first");
      return;
    }

    const formData = new FormData();
    formData.append("file", image);

    setLoading(true);
    setInvalidImage(null);
    setResult(null);
    try {
      // Logged-in users send their token so the result is saved to their history
      const token = localStorage.getItem("token");
      const response = await fetch(`${API_URL}/predict`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        // 400: not an image file; 422: not a photo of skin
        if (response.status === 400 || response.status === 422) {
          setInvalidImage(body.detail || "This file could not be read as a photo.");
          return;
        }
        throw new Error(body.detail || "Failed to get prediction");
      }

      const data = await response.json();

      if (user) {
        // Redirect to analysis/:id with the returned MongoDB ID
        navigate(`/analysis/${data.id}`);
        return;
      }

      // Guests can't open saved analyses, so the result is shown here
      setResult(data);
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : "Error during prediction");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pb-8 pt-6">
      <div className="container-custom">
        <div className="mx-auto max-w-2xl">
          <div className="mb-8 text-center">
            <h1 className="mb-3 text-3xl font-bold">Melanoma Skin Cancer Detection</h1>
            <p className="mb-0 text-text-light">
              Upload or take a clear, close-up photo of one skin spot.
              {!user && " Log in to save results to your history."}
            </p>
          </div>

          <div className="card p-6 sm:p-8">
            <ImageUploader
              onImageSelect={handleFileChange}
              onClear={handleClear}
              preview={preview}
              onCameraCapture={(photo) => {
                handleFileChange(photo);
                handleUpload(photo);
              }}
            />

            <button
              type="button"
              onClick={() => handleUpload()}
              disabled={!file || loading}
              className="btn-primary mt-6 w-full py-3 text-base"
            >
              {loading ? (
                <>
                  <LoadingSpinner size="small" color="white" label="Analyzing" />
                  Analyzing…
                </>
              ) : (
                <>
                  <ScanLine size={18} aria-hidden="true" /> Predict
                </>
              )}
            </button>

            {invalidImage && <InvalidImageNotice message={invalidImage} className="mt-6" />}

            {result && (
              <ResultCard data={result} className="mt-6">
                <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                  <Link to="/signup" className="btn-primary flex-1">Create an account</Link>
                  <Link to="/login" className="btn-outline flex-1">Log in</Link>
                </div>
              </ResultCard>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Predict;
