import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Calendar, ChevronRight, Clock, Search, Settings, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePreferences } from '../contexts/PreferencesContext';
import ImageUploader from '../components/ui/ImageUploader';
import RiskIndicator from '../components/ui/RiskIndicator';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import ResultCard, { ApiAnalysis, InvalidImageNotice, RiskLevel, labelOf, riskLevelOf } from '../components/ui/ResultCard';
import toast from 'react-hot-toast';
import { API_URL, backendUrl } from '../lib/api';

type AnalysisStatus = 'none' | 'uploading' | 'analyzing' | 'complete';

interface Analysis {
  id: string;
  date: Date;
  imageUrl: string;
  riskLevel: RiskLevel;
  riskScore: number;
  prediction: 'malignant' | 'benign';
  label: string;
}


const authHeaders = (): Record<string, string> => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

// Turns one analysis from the backend into the shape this page uses
const toAnalysis = (data: ApiAnalysis): Analysis => ({
  id: data.id,
  date: data.created_at ? new Date(data.created_at) : new Date(),
  imageUrl: backendUrl(data.image_url),
  prediction: data.prediction === 'malignant' ? 'malignant' : 'benign',
  riskLevel: riskLevelOf(data),
  riskScore: typeof data.risk_score === 'number' ? data.risk_score : 0,
  label: labelOf(data),
});

const RESOURCES = [
  { to: '/education#prevention', title: 'Prevention Tips', text: 'Learn how to protect your skin', icon: ShieldCheck, tone: 'bg-primary/10 text-primary' },
  { to: '/education#detection', title: 'Early Detection', text: 'Signs to watch for', icon: Search, tone: 'bg-secondary/10 text-secondary' },
  { to: '/education#treatment', title: 'Treatment Options', text: 'Latest approaches to treatment', icon: BookOpen, tone: 'bg-accent/10 text-accent' },
];

const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const { prefs } = usePreferences();
  const [analysisStatus, setAnalysisStatus] = useState<AnalysisStatus>('none');
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [result, setResult] = useState<ApiAnalysis | null>(null);
  const [invalidImage, setInvalidImage] = useState<string | null>(null);

  const [pastAnalyses, setPastAnalyses] = useState<Analysis[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  // Load this user's saved analyses from the database
  useEffect(() => {
    const loadHistory = async () => {
      try {
        const res = await fetch(`${API_URL}/my-analyses`, { headers: authHeaders() });
        if (!res.ok) throw new Error(`History request failed (${res.status})`);
        const data = await res.json();
        setPastAnalyses(data.map(toAnalysis));
      } catch (err) {
        console.error(err);
        toast.error('Could not load your analysis history');
      } finally {
        setHistoryLoading(false);
      }
    };
    loadHistory();
  }, []);

  const handleImageSelect = (file: File) => {
    setSelectedImage(file);
    setPreviewUrl(URL.createObjectURL(file));
    setAnalysisStatus('none');
    setResult(null);
    setInvalidImage(null);
  };

  const handleClearImage = () => {
    setSelectedImage(null);
    setPreviewUrl('');
    setAnalysisStatus('none');
    setResult(null);
    setInvalidImage(null);
  };

  const handleUploadToBackend = async (photo?: File) => {
    const image = photo ?? selectedImage;
    if (!image) {
      toast.error('Please select an image first');
      return;
    }

    const formData = new FormData();
    formData.append('file', image);

    setAnalysisStatus('uploading');
    setInvalidImage(null);
    setResult(null);

    try {
      const response = await fetch(`${API_URL}/predict`, {
        method: 'POST',
        headers: authHeaders(),
        body: formData,
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        // 400: not an image file; 422: not a photo of skin
        if (response.status === 400 || response.status === 422) {
          setInvalidImage(body.detail || 'This file could not be read as a photo.');
          setAnalysisStatus('none');
          return;
        }
        throw new Error(body.detail || 'Failed to get prediction');
      }

      const data: ApiAnalysis = await response.json();
      const newAnalysis = toAnalysis(data);
      setResult(data);
      setAnalysisStatus('complete');

      setPastAnalyses((prev) => [newAnalysis, ...prev]);
      toast.success(`Analysis complete: ${newAnalysis.label}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Prediction failed.');
      console.error(err);
      setAnalysisStatus('none');
    }
  };

  const formatDate = (date: Date) =>
    date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

  const shownHistory = prefs.historyLimit > 0 ? pastAnalyses.slice(0, prefs.historyLimit) : pastAnalyses;
  const firstAnalysis = pastAnalyses.length
    ? new Date(Math.min(...pastAnalyses.map((a) => a.date.getTime())))
    : null;

  return (
    <div className="pb-8 pt-6">
      <div className="container-custom">
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h1 className="mb-2 text-3xl font-bold">Welcome, {user?.name}</h1>
            <p className="mb-0 text-text-light">Monitor your skin health and track your analysis history</p>
          </div>
          <Link to="/account?section=dashboard" className="btn-outline self-start md:self-auto">
            <Settings size={16} aria-hidden="true" /> Dashboard settings
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left column: upload, analyse, history */}
          <div className="space-y-6 lg:col-span-2">
            <div className="card p-6 sm:p-8">
              <h2 className="mb-5 text-xl font-semibold">Analyze New Image</h2>
              <ImageUploader
                onImageSelect={handleImageSelect}
                onClear={handleClearImage}
                preview={previewUrl}
                onCameraCapture={(photo) => {
                  handleImageSelect(photo);
                  handleUploadToBackend(photo);
                }}
              />

              <div className="mt-6">
                <button
                  onClick={() => handleUploadToBackend()}
                  disabled={!selectedImage || analysisStatus === 'uploading' || analysisStatus === 'analyzing'}
                  className="btn-primary w-full py-3 text-base"
                >
                  {analysisStatus === 'uploading' ? (
                    <>
                      <LoadingSpinner size="small" color="white" label="Uploading" />
                      <span>Uploading…</span>
                    </>
                  ) : analysisStatus === 'analyzing' ? (
                    <>
                      <LoadingSpinner size="small" color="white" label="Analyzing" />
                      <span>Analyzing…</span>
                    </>
                  ) : analysisStatus === 'complete' ? (
                    'Analysis Complete'
                  ) : (
                    'Analyze Image'
                  )}
                </button>

                {invalidImage && <InvalidImageNotice message={invalidImage} className="mt-6" />}

                {analysisStatus === 'complete' && result && (
                  <ResultCard data={result} className="mt-6">
                    <Link to={`/analysis/${result.id}`} className="btn-outline mt-4 w-full">
                      View Detailed Results
                    </Link>
                  </ResultCard>
                )}
              </div>
            </div>

            {/* Past analyses */}
            <div className="card p-6 sm:p-8">
              <div className="mb-5 flex items-center justify-between gap-3">
                <h2 className="mb-0 text-xl font-semibold">Analysis History</h2>
                <span className="chip border border-line bg-surface/60 text-text-light">
                  {pastAnalyses.length} {pastAnalyses.length === 1 ? 'analysis' : 'analyses'}
                </span>
              </div>

              {historyLoading ? (
                <div className="py-10">
                  <LoadingSpinner size="medium" label="Loading history" />
                </div>
              ) : pastAnalyses.length === 0 ? (
                <div className="py-10 text-center">
                  <Clock className="mx-auto mb-4 h-12 w-12 text-text-lighter" aria-hidden="true" />
                  <p className="mb-1 font-semibold text-text">No analysis history yet</p>
                  <p className="mb-0 text-sm text-text-light">Upload and analyze your first image</p>
                </div>
              ) : (
                <>
                  <ul className="space-y-3">
                    {shownHistory.map((analysis) => (
                      <li key={analysis.id}>
                        <Link
                          to={`/analysis/${analysis.id}`}
                          className="group flex items-center gap-4 rounded-2xl border border-line/70 bg-surface/50 p-3 transition-colors hover:border-primary/50 hover:bg-muted/70"
                        >
                          <img src={analysis.imageUrl} alt="" width={64} height={64} loading="lazy" className="h-16 w-16 flex-shrink-0 rounded-xl object-cover" />
                          <div className="min-w-0 flex-grow">
                            <p className="mb-1 flex items-center gap-1.5 text-sm text-text-light">
                              <Calendar size={14} aria-hidden="true" />
                              {formatDate(analysis.date)}
                            </p>
                            <p className="mb-1.5 truncate font-semibold text-text">{analysis.label}</p>
                            <RiskIndicator
                              level={analysis.riskLevel}
                              score={analysis.riskScore}
                              showScore={prefs.showRiskScores}
                              showAnimation={false}
                            />
                          </div>
                          <ChevronRight
                            size={20}
                            className="flex-shrink-0 text-text-lighter transition-transform group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {shownHistory.length < pastAnalyses.length && (
                    <Link to="/account?section=history" className="btn-ghost mt-4 w-full">
                      See all {pastAnalyses.length} in Prediction history
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Right column: profile and resources */}
          <div className="space-y-6">
            <div className="card">
              <h2 className="mb-5 text-xl font-semibold">Your Profile</h2>
              <dl className="space-y-4">
                <div>
                  <dt className="mb-0.5 text-sm text-text-light">Name</dt>
                  <dd className="font-semibold text-text">{user?.name}</dd>
                </div>
                <div>
                  <dt className="mb-0.5 text-sm text-text-light">Email</dt>
                  <dd className="break-all font-semibold text-text">{user?.email}</dd>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="tile p-3">
                    <dt className="mb-0.5 text-sm text-text-light">Analyses</dt>
                    <dd className="font-display text-xl font-bold text-text">{pastAnalyses.length}</dd>
                  </div>
                  <div className="tile p-3">
                    <dt className="mb-0.5 text-sm text-text-light">First analysis</dt>
                    <dd className="font-semibold text-text">{firstAnalysis ? formatDate(firstAnalysis) : 'None yet'}</dd>
                  </div>
                </div>
              </dl>
              <Link to="/account" className="btn-outline mt-5 w-full">
                <Settings size={16} aria-hidden="true" /> Account settings
              </Link>
            </div>

            {prefs.showResources && (
              <div className="card">
                <h2 className="mb-4 text-xl font-semibold">Helpful Resources</h2>
                <ul className="space-y-2">
                  {RESOURCES.map(({ to, title, text, icon: Icon, tone }) => (
                    <li key={to}>
                      <Link to={to} className="flex items-center gap-3 rounded-2xl p-3 transition-colors hover:bg-muted/70">
                        <span className={`icon-bubble h-10 w-10 ${tone}`}>
                          <Icon size={18} aria-hidden="true" />
                        </span>
                        <span>
                          <span className="block font-semibold text-text">{title}</span>
                          <span className="block text-sm text-text-light">{text}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
