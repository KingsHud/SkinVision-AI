import React, { useState, useRef, ChangeEvent } from 'react';
import { Camera, ImagePlus, RefreshCw, X } from 'lucide-react';
import toast from 'react-hot-toast';
import CameraCapture from './CameraCapture';

interface ImageUploaderProps {
  onImageSelect: (file: File) => void;
  onClear?: () => void;
  preview?: string;
  className?: string;
  /** Called instead of onImageSelect when a photo is taken with the camera (e.g. to analyse it straight away). */
  onCameraCapture?: (file: File) => void;
}

const ImageUploader: React.FC<ImageUploaderProps> = ({
  onImageSelect,
  onClear,
  preview = '',
  className = '',
  onCameraCapture,
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>(preview);
  const [cameraOpen, setCameraOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraButtonRef = useRef<HTMLButtonElement>(null);

  const closeCamera = React.useCallback(() => {
    setCameraOpen(false);
    window.setTimeout(() => cameraButtonRef.current?.focus(), 0);
  }, []);

  const handleCameraPhoto = (file: File) => {
    setCameraOpen(false);
    setPreviewUrl(URL.createObjectURL(file));
    if (fileInputRef.current) fileInputRef.current.value = '';
    (onCameraCapture ?? onImageSelect)(file);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  const handleFile = (file: File) => {
    if (!file.type.match('image.*')) {
      toast.error('Choose an image file (PNG or JPG).');
      return;
    }
    setPreviewUrl(URL.createObjectURL(file));
    onImageSelect(file);
  };

  const openPicker = () => fileInputRef.current?.click();

  const clearImage = () => {
    setPreviewUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    onClear?.();
  };

  return (
    <div className={`w-full ${className}`}>
      <div
        className={`relative rounded-[1.25rem] border-2 border-dashed p-4 transition-colors duration-200 ${
          dragActive ? 'border-primary bg-primary/10' : 'border-line hover:border-primary/60'
        } ${previewUrl ? 'bg-muted/60' : 'bg-surface/40'}`}
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
      >
        {previewUrl ? (
          <div className="relative">
            <button
              type="button"
              onClick={openPicker}
              className="group block w-full overflow-hidden rounded-tile"
              aria-label="Choose a different photo"
            >
              <img src={previewUrl} alt="Selected skin photo" className="h-64 w-full rounded-tile object-contain" />
              <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-gradient-to-t from-black/55 to-transparent py-3 text-sm font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <RefreshCw size={16} aria-hidden="true" /> Choose a different photo
              </span>
            </button>
            <button
              type="button"
              onClick={clearImage}
              className="absolute right-2 top-2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur hover:bg-black/70"
              aria-label="Remove photo"
            >
              <X size={18} />
            </button>
            <button
              ref={cameraButtonRef}
              type="button"
              onClick={() => setCameraOpen(true)}
              className="absolute left-2 top-2 inline-flex h-10 items-center gap-2 rounded-full bg-black/55 px-3 text-sm font-semibold text-white backdrop-blur hover:bg-black/70"
            >
              <Camera size={16} aria-hidden="true" /> Take a new photo
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
            <span className="relative mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 text-primary">
              <span className="absolute inset-0 rounded-full border border-primary/30" aria-hidden="true" />
              <span className="absolute -inset-2 rounded-full border border-primary/15" aria-hidden="true" />
              <ImagePlus size={30} aria-hidden="true" />
            </span>
            <p className="mb-1 font-display text-lg font-semibold text-text">Add a photo of the skin spot</p>
            <p className="mb-5 max-w-sm text-sm text-text-light">
              Drag a photo here, choose one from your device, or take one with your camera. A sharp, close-up photo
              in good light works best.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={openPicker} className="btn-primary">
                <ImagePlus size={18} aria-hidden="true" /> Choose photo
              </button>
              <button ref={cameraButtonRef} type="button" onClick={() => setCameraOpen(true)} className="btn-outline">
                <Camera size={18} aria-hidden="true" /> Use camera
              </button>
            </div>
          </div>
        )}
      </div>
      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleChange} className="hidden" />
      <CameraCapture open={cameraOpen} onClose={closeCamera} onCapture={handleCameraPhoto} />
      {previewUrl && (
        <p className="mt-2 mb-0 text-sm text-text-light">Click the photo to choose a different one.</p>
      )}
    </div>
  );
};

export default ImageUploader;
