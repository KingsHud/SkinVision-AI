import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, CameraOff, RefreshCw, SwitchCamera, X } from 'lucide-react';
import { API_URL } from '../../lib/api';


/** Share of the shorter side of the video that is kept as the square photo (the box shown on screen). */
const CROP = 0.75;
const QUALITY_EVERY_MS = 300;
const LIVE_EVERY_MS = 1200;

type Facing = 'environment' | 'user';

interface LiveResult {
  skin: boolean;
  label?: string;
  disease_name?: string;
  confidence?: number;
  risk_level?: 'high' | 'medium' | 'low';
  uncertain?: boolean;
}

interface Quality {
  light: 'dark' | 'bright' | 'ok';
  sharp: boolean;
}

interface CameraCaptureProps {
  open: boolean;
  onClose: () => void;
  /** Called with the square photo (JPEG) when the user takes it. */
  onCapture: (file: File) => void;
  /** Ask the backend for a quick, unsaved check of the picture while the camera is open. */
  liveCheck?: boolean;
}

/** Draws the centre square of the video onto a canvas of the given size. */
function drawCrop(video: HTMLVideoElement, canvas: HTMLCanvasElement, size: number) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const side = Math.round(Math.min(vw, vh) * CROP);
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, size, size);
  return ctx;
}

/** Brightness (mean grey level) and sharpness (variance of the Laplacian) of a small grey copy. */
function measure(ctx: CanvasRenderingContext2D, size: number): Quality {
  const { data } = ctx.getImageData(0, 0, size, size);
  const grey = new Float32Array(size * size);
  let sum = 0;
  for (let i = 0, p = 0; i < grey.length; i += 1, p += 4) {
    const g = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    grey[i] = g;
    sum += g;
  }
  const mean = sum / grey.length;
  let lsum = 0;
  let lsq = 0;
  let n = 0;
  for (let y = 1; y < size - 1; y += 1) {
    for (let x = 1; x < size - 1; x += 1) {
      const i = y * size + x;
      const l = 4 * grey[i] - grey[i - 1] - grey[i + 1] - grey[i - size] - grey[i + size];
      lsum += l;
      lsq += l * l;
      n += 1;
    }
  }
  const variance = lsq / n - (lsum / n) ** 2;
  return { light: mean < 55 ? 'dark' : mean > 215 ? 'bright' : 'ok', sharp: variance >= 12 };
}

function cameraError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'Camera access was blocked. Click the camera icon in the browser address bar, allow the camera, then try again.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found on this device.';
  if (name === 'NotReadableError') return 'The camera is being used by another app. Close that app and try again.';
  return 'The camera could not be started. You can choose a photo from your device instead.';
}

const riskStyle: Record<string, string> = {
  high: 'bg-error/90 text-white',
  medium: 'bg-warning/90 text-black',
  low: 'bg-success/90 text-white',
};

const CameraCapture: React.FC<CameraCaptureProps> = ({ open, onClose, onCapture, liveCheck = true }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const qualityCanvas = useRef<HTMLCanvasElement | null>(null);
  const liveCanvas = useRef<HTMLCanvasElement | null>(null);
  const liveBusy = useRef(false);
  const captureBtn = useRef<HTMLButtonElement>(null);

  const [facing, setFacing] = useState<Facing>('environment');
  const [canSwitch, setCanSwitch] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const [videoSize, setVideoSize] = useState<{ w: number; h: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quality, setQuality] = useState<Quality | null>(null);
  const [live, setLive] = useState<LiveResult | null>(null);
  const [liveDown, setLiveDown] = useState(false);
  const [liveOn, setLiveOn] = useState(liveCheck);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  // Start (or restart) the camera while the dialog is open
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setError(null);
    setVideoSize(null);
    setQuality(null);
    setLive(null);

    const start = async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError('The camera only works when the site is opened as http://localhost or over https.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        stopCamera();
        streamRef.current = stream;
        const settings = stream.getVideoTracks()[0]?.getSettings() ?? {};
        // Laptop webcams face the user: show them like a mirror (the saved photo is not mirrored)
        setMirrored(settings.facingMode ? settings.facingMode === 'user' : true);
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (!cancelled) setCanSwitch(devices.filter((d) => d.kind === 'videoinput').length > 1);
      } catch (err) {
        if (!cancelled) setError(cameraError(err));
      }
    };
    start();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, facing, stopCamera]);

  // Light and focus hints, measured in the browser
  useEffect(() => {
    if (!open || !videoSize) return undefined;
    qualityCanvas.current ??= document.createElement('canvas');
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || document.hidden) return;
      const ctx = drawCrop(video, qualityCanvas.current!, 96);
      if (ctx) setQuality(measure(ctx, 96));
    }, QUALITY_EVERY_MS);
    return () => window.clearInterval(id);
  }, [open, videoSize]);

  // Quick check by the model (nothing is saved); one request at a time
  useEffect(() => {
    if (!open || !videoSize || !liveOn) return undefined;
    liveCanvas.current ??= document.createElement('canvas');
    const controller = new AbortController();
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || document.hidden || liveBusy.current) return;
      if (!drawCrop(video, liveCanvas.current!, 320)) return;
      liveBusy.current = true;
      liveCanvas.current!.toBlob(async (blob) => {
        try {
          if (!blob) return;
          const form = new FormData();
          form.append('file', blob, 'frame.jpg');
          const res = await fetch(`${API_URL}/predict/live`, { method: 'POST', body: form, signal: controller.signal });
          if (!res.ok) throw new Error(String(res.status));
          setLive(await res.json());
          setLiveDown(false);
        } catch (err) {
          if (!(err instanceof DOMException && err.name === 'AbortError')) setLiveDown(true);
        } finally {
          liveBusy.current = false;
        }
      }, 'image/jpeg', 0.85);
    }, LIVE_EVERY_MS);
    return () => {
      window.clearInterval(id);
      controller.abort();
      liveBusy.current = false;
    };
  }, [open, videoSize, liveOn]);

  // Escape closes; focus the shutter button when the camera is ready
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (videoSize) captureBtn.current?.focus();
  }, [videoSize]);

  const takePhoto = () => {
    const video = videoRef.current;
    if (!video || !videoSize) return;
    const side = Math.round(Math.min(videoSize.w, videoSize.h) * CROP);
    const canvas = document.createElement('canvas');
    if (!drawCrop(video, canvas, Math.min(side, 1024))) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const d = new Date();
      const two = (n: number) => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
      const file = new File([blob], `camera-${stamp}.jpg`, { type: 'image/jpeg' });
      stopCamera();
      onCapture(file);
    }, 'image/jpeg', 0.92);
  };

  if (!open) return null;

  const box = videoSize
    ? (() => {
        const side = Math.min(videoSize.w, videoSize.h) * CROP;
        return {
          left: `${((videoSize.w - side) / 2 / videoSize.w) * 100}%`,
          top: `${((videoSize.h - side) / 2 / videoSize.h) * 100}%`,
          width: `${(side / videoSize.w) * 100}%`,
          height: `${(side / videoSize.h) * 100}%`,
        };
      })()
    : null;

  const hint = !quality
    ? null
    : quality.light === 'dark'
      ? 'Too dark: move to better light'
      : quality.light === 'bright'
        ? 'Too bright: avoid direct light or glare'
        : !quality.sharp
          ? 'Blurry: hold still and keep the spot in focus'
          : 'Good light and focus';

  // Rendered into <body>: a parent card with a backdrop filter would otherwise trap the fixed overlay
  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-2 backdrop-blur-sm sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="camera-title"
        className="card flex max-h-[calc(100dvh-1rem)] w-full max-w-3xl flex-col gap-4 overflow-y-auto p-4 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="camera-title" className="mb-1 text-xl font-semibold">Take a photo of the skin spot</h2>
            <p className="mb-0 text-sm text-text-light">
              Hold the camera close, fill the box with the spot, and use good, even light.
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn-ghost h-11 w-11 shrink-0 p-0" aria-label="Close camera">
            <X size={20} />
          </button>
        </div>

        {error ? (
          <div className="tile flex flex-col items-center gap-3 py-10 text-center" role="alert">
            <CameraOff size={32} className="text-text-light" aria-hidden="true" />
            <p className="mb-0 max-w-md text-text">{error}</p>
          </div>
        ) : (
          <div
            className="relative mx-auto overflow-hidden rounded-tile bg-black"
            style={
              videoSize
                ? { aspectRatio: `${videoSize.w} / ${videoSize.h}`, width: `min(100%, calc(58dvh * ${videoSize.w / videoSize.h}))` }
                : { aspectRatio: '4 / 3', width: '100%' }
            }
          >
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                setVideoSize({ w: v.videoWidth, h: v.videoHeight });
              }}
              className="h-full w-full object-cover"
              style={mirrored ? { transform: 'scaleX(-1)' } : undefined}
              aria-label="Camera preview"
            />
            {box && (
              <div
                className="pointer-events-none absolute rounded-2xl border-2 border-white/90"
                style={{ ...box, boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.45)' }}
                aria-hidden="true"
              />
            )}
            {!videoSize && (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-white/80">Starting camera…</div>
            )}
            {videoSize && (
              <div className="absolute inset-x-2 top-2 flex flex-wrap justify-center gap-2" aria-live="polite">
                {hint && (
                  <span className={`chip ${quality?.light === 'ok' && quality.sharp ? 'bg-black/55 text-white' : 'bg-warning/90 text-black'}`}>
                    {hint}
                  </span>
                )}
              </div>
            )}
            {videoSize && liveOn && (
              <div className="absolute inset-x-2 bottom-2 flex justify-center" aria-live="polite">
                {liveDown ? (
                  <span className="chip bg-black/60 text-white">Live check unavailable: is the backend running?</span>
                ) : !live ? (
                  <span className="chip bg-black/60 text-white">Checking the picture…</span>
                ) : !live.skin ? (
                  <span className="chip bg-black/60 text-white">No skin spot found yet: point the camera at the spot</span>
                ) : (
                  <span className={`chip ${riskStyle[live.risk_level ?? 'low']}`}>
                    Live: {live.label} ({live.confidence?.toFixed(0)}%){live.uncertain ? ', not sure' : ''}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-text-light">
            <input
              type="checkbox"
              checked={liveOn}
              onChange={(e) => {
                setLiveOn(e.target.checked);
                setLive(null);
              }}
              className="h-4 w-4 accent-[rgb(var(--color-primary))]"
            />
            Live check while aiming (not saved)
          </label>
          <div className="flex items-center gap-2">
            {canSwitch && !error && (
              <button
                type="button"
                onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
                className="btn-outline"
                aria-label="Switch camera"
              >
                <SwitchCamera size={18} aria-hidden="true" /> Switch
              </button>
            )}
            {error ? (
              <button type="button" onClick={onClose} className="btn-primary">
                <RefreshCw size={18} aria-hidden="true" /> Choose a photo instead
              </button>
            ) : (
              <button ref={captureBtn} type="button" onClick={takePhoto} disabled={!videoSize} className="btn-primary px-6">
                <Camera size={18} aria-hidden="true" /> Take photo and analyze
              </button>
            )}
          </div>
        </div>
        <p className="mb-0 text-center text-xs text-text-lighter">
          The live label is a quick preview from the camera and is not saved. Your full result comes from the photo you take.
        </p>
      </div>
    </div>,
    document.body,
  );
};

export default CameraCapture;
