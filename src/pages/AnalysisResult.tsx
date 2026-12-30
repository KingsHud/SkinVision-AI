import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  Calendar,
  Share2,
  AlertTriangle,
  Info,
  BookOpen,
  ScanLine,
} from 'lucide-react';
import toast from 'react-hot-toast';
import RiskIndicator from '../components/ui/RiskIndicator';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import DiseaseProbabilities, { DiseaseProbability, extractDiseaseProbabilities } from '../components/ui/DiseaseProbabilities';
import { API_URL, backendUrl } from '../lib/api';

interface Feature {
  name: string;
  description: string;
}

interface AnalysisResult {
  id: string;
  date: Date;
  imageUrl: string;
  label: string;
  riskLevel: 'low' | 'medium' | 'high';
  riskScore: number | null;
  threshold: number | null;
  model: string | null;
  recommendations: string[];
  diseases: DiseaseProbability[] | null;
  summary: string | null;
  diseaseName: string | null;
  confidence: number | null;
  imageCheck: string | null;
}


// The ABCDE rule is shown as guidance only. The model does not measure these features;
// it gives one overall probability for the whole image.
const ABCDE_FEATURES: Feature[] = [
  { name: 'Asymmetry', description: 'One half of the lesion does not match the other half.' },
  { name: 'Border', description: 'The edges are ragged, notched, or blurred.' },
  { name: 'Color', description: 'The colour is not the same throughout, with shades of brown, black, red, white or blue.' },
  { name: 'Diameter', description: 'Larger than about 6 mm (the size of a pencil eraser), although melanomas can be smaller.' },
  { name: 'Evolving', description: 'The lesion has changed in size, shape, colour, or started to itch or bleed.' },
];

const AnalysisResult: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchAnalysis = async () => {
      if (!id) return;
      setLoading(true);
      setError(null);

      try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${API_URL}/get-analysis/${id}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.status === 401 || res.status === 403) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.detail || 'Please log in again to view this analysis');
        }
        if (!res.ok) throw new Error('Analysis not found');
        const data = await res.json();
        const level: 'low' | 'medium' | 'high' =
          data.risk_level === 'high' || data.risk_level === 'medium' || data.risk_level === 'low'
            ? data.risk_level
            : data.prediction === 'malignant'
            ? 'high'
            : 'low';
        const isHigh = level === 'high';

        const analysisData: AnalysisResult = {
          id: data.id ?? id,
          date: data.created_at ? new Date(data.created_at) : new Date(),
          imageUrl: backendUrl(data.image_url),
          label: data.label ?? (isHigh ? 'Possible melanoma' : 'Melanoma unlikely'),
          riskLevel: level,
          riskScore: typeof data.risk_score === 'number' ? data.risk_score : null,
          threshold: typeof data.threshold === 'number' ? data.threshold : null,
          model: data.model ?? null,
          diseases: extractDiseaseProbabilities(data),
          summary: data.summary ?? null,
          diseaseName: data.disease_name ?? null,
          confidence: typeof data.confidence === 'number' ? data.confidence : null,
          imageCheck: data.image_check ?? null,
          recommendations: isHigh
            ? [
                'Consult with a dermatologist within the next 2 weeks',
                'Schedule a follow-up analysis',
                'Protect the area from sun exposure',
                'Monitor changes regularly',
              ]
            : level === 'medium'
            ? [
                'Show this spot to a doctor or dermatologist',
                'Take a new photo in a few weeks to compare',
                'Protect the area from sun exposure',
                'Monitor changes regularly',
              ]
            : [
                'Continue regular self-examinations',
                'Apply sunscreen SPF 30+ outdoors',
                'Wear protective clothing',
                'Schedule routine check-ups',
              ],
        };

        setResult(analysisData);
      } catch (err: any) {
        console.error(err);
        setError(err.message || 'Failed to fetch analysis');
      } finally {
        setLoading(false);
      }
    };

    fetchAnalysis();
  }, [id]);

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const preventionTips = [
    'Avoid excessive sun exposure',
    'Use sunscreen with SPF 30+',
    'Wear protective clothing',
    'Regularly check your skin for changes',
    'See a dermatologist annually',
  ];

  // PDF Download handler
  const downloadReport = async () => {
    const input = document.getElementById('report-content');
    if (!input) return;

    // The PDF libraries are large, so they load only when a report is downloaded
    const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
      import('html2canvas'),
      import('jspdf'),
    ]);

    // Export in the light colours on a white page, whatever theme is on screen
    input.classList.add('pdf-export');
    // useCORS lets the photo from the backend appear in the PDF (the backend allows this site's origin)
    html2canvas(input, { scale: 2, backgroundColor: '#ffffff', useCORS: true }).then((canvas) => {
      input.classList.remove('pdf-export');
      // JPEG keeps the file small; PNG of a full page is tens of megabytes
      const imgData = canvas.toDataURL('image/jpeg', 0.92);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: 'a4',
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

      // Continue onto more pages when the report is taller than one A4 page
      let offset = 0;
      pdf.addImage(imgData, 'JPEG', 0, offset, pdfWidth, pdfHeight);
      while (pdfHeight + offset > pageHeight) {
        offset -= pageHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, offset, pdfWidth, pdfHeight);
      }
      pdf.save(`analysis-report-${result?.id}.pdf`);
    }).catch((err) => {
      input.classList.remove('pdf-export');
      console.error(err);
      toast.error('The PDF could not be created. Please try again.');
    });
  };

  // Share handler - copy link and show alert
  const handleShare = async () => {
    const urlToCopy = window.location.href;

    try {
      await navigator.clipboard.writeText(urlToCopy);
      toast.success('Link copied to clipboard');
    } catch {
      console.error('Failed to copy link to clipboard');
      toast.error('The link could not be copied. Copy it from the address bar instead.');
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner size="large" label="Loading analysis" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="card max-w-md text-center sm:p-10">
          <AlertTriangle className="mx-auto mb-4 h-12 w-12 text-warning" aria-hidden="true" />
          <h1 className="text-2xl font-bold mb-2">This analysis could not be opened</h1>
          <p className="text-text-light mb-6">{error}</p>
          <Link to="/dashboard" className="btn-primary">
            Return to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="card max-w-md text-center sm:p-10">
          <AlertTriangle className="mx-auto mb-4 h-12 w-12 text-warning" aria-hidden="true" />
          <h1 className="text-2xl font-bold mb-2">Analysis Not Found</h1>
          <p className="text-text-light mb-6">We couldn't find the analysis you're looking for.</p>
          <Link to="/dashboard" className="btn-primary">
            Return to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-8 pt-6">
      <div className="container-custom">
        <Link to="/dashboard" className="btn-ghost mb-6 -ml-3 px-3">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Dashboard
        </Link>

        <div id="report-content">
          <div className="mb-8">
            <h1 className="text-3xl font-bold mb-2">Analysis Results</h1>
            <div className="flex items-center gap-1.5 text-text-light">
              <Calendar size={16} aria-hidden="true" />
              <span>{formatDate(result.date)}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div>
              <div className="card mb-6">
                <h2 className="text-xl font-semibold mb-4">Analyzed Image</h2>
                <div className="relative mb-4 overflow-hidden rounded-[1.25rem]">
                  <img
                    width={400}
                    height={400}
                    src={result.imageUrl}
                    alt="Analyzed skin lesion"
                    className="aspect-square w-full object-cover"
                  />
                  <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[1.25rem] ring-1 ring-inset ring-white/30" />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row lg:flex-col" data-html2canvas-ignore="true">
                  <button
                    onClick={handleShare}
                    className="btn-outline flex-1"
                    title="Copy a link to this report"
                  >
                    <Share2 size={16} aria-hidden="true" />
                    Share
                  </button>
                  <button
                    onClick={downloadReport}
                    className="btn-primary flex-1"
                    title="Download PDF report"
                  >
                    <Download size={16} aria-hidden="true" />
                    Download Report
                  </button>
                </div>
              </div>

              <div className="card">
                <h2 className="text-xl font-semibold mb-4">Risk Assessment</h2>
                <div className="tile mb-4 bg-surface/50">
                  <RiskIndicator
                    level={result.riskLevel}
                    score={result.riskScore ?? 0}
                    showScore={result.riskScore !== null}
                    className="mb-4"
                  />
                  <p className="font-display text-lg font-semibold mb-1">{result.label}</p>
                  <p className="mb-0 text-sm text-text-light">
                    {result.summary ??
                      (result.riskLevel === 'high'
                        ? 'The model rated this lesion as higher risk. Please have it checked by a dermatologist.'
                        : 'The model rated this lesion as lower risk. Keep checking it, and see a doctor if it changes.')}
                  </p>
                </div>
                {result.imageCheck === 'unusual' && (
                  <div className="mb-4 flex items-start gap-2 rounded-tile border border-warning/25 bg-warning/10 p-3">
                    <AlertTriangle size={18} className="mt-0.5 flex-shrink-0 text-warning" aria-hidden="true" />
                    <p className="mb-0 text-sm text-text">
                      This photo looks different from the skin photos the model learned from, so the result may be
                      less reliable.
                    </p>
                  </div>
                )}
                <div className="flex items-start gap-2 rounded-tile border border-primary/20 bg-primary/10 p-3">
                  <Info size={18} className="mt-0.5 flex-shrink-0 text-primary" aria-hidden="true" />
                  <p className="mb-0 text-sm text-text">
                    This is not a medical diagnosis. Always consult with a healthcare professional.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-2">
              <div className="card mb-6 sm:p-8">
                <h2 className="text-xl font-semibold mb-4">How to Read This Result</h2>
                {result.diseases ? (
                  <>
                    <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="tile bg-surface/50">
                        <p className="mb-1 text-sm text-text-light">Closest match</p>
                        <p className="mb-0 font-display text-2xl font-bold">
                          {result.diseaseName ?? result.diseases[0].name}
                          {result.confidence !== null && (
                            <span className="ml-2 text-lg text-text-light">{result.confidence.toFixed(1)}%</span>
                          )}
                        </p>
                      </div>
                      <div className="tile bg-surface/50">
                        <p className="mb-1 text-sm text-text-light">Chance of a skin-cancer type</p>
                        <p className="mb-0 font-display text-2xl font-bold">
                          {result.riskScore !== null ? `${result.riskScore.toFixed(1)}%` : 'Not recorded'}
                          <span className="ml-2 text-sm font-normal text-text-light">
                            high risk from {result.threshold !== null ? result.threshold.toFixed(0) : '50'}%
                          </span>
                        </p>
                      </div>
                    </div>
                    <p className="mb-6 text-sm text-text-light">
                      The image was analysed by a convolutional neural network{result.model ? ` (${result.model})` : ''}{' '}
                      trained on dermatoscope photos of 8 kinds of skin lesion from the ISIC 2019 dataset. The chance of a
                      skin-cancer type adds up melanoma, basal cell carcinoma and squamous cell carcinoma. The model looks at
                      the whole image; it does not measure individual features such as border or diameter.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="tile bg-surface/50">
                        <p className="mb-1 text-sm text-text-light">Model probability</p>
                        <p className="mb-0 font-display text-2xl font-bold">
                          {result.riskScore !== null ? `${result.riskScore.toFixed(1)}%` : 'Not recorded'}
                        </p>
                      </div>
                      <div className="tile bg-surface/50">
                        <p className="mb-1 text-sm text-text-light">Flagged when probability is at least</p>
                        <p className="mb-0 font-display text-2xl font-bold">
                          {result.threshold !== null ? `${result.threshold.toFixed(1)}%` : '50.0%'}
                        </p>
                      </div>
                    </div>
                    <p className="mb-6 text-sm text-text-light">
                      The image was analysed by a convolutional neural network
                      {result.model ? ` (${result.model})` : ''}. It gives one overall probability for the
                      whole image. It does not measure individual features such as border or diameter.
                    </p>
                  </>
                )}

                {result.diseases && <DiseaseProbabilities items={result.diseases} showTop={false} className="mb-8" />}

                <h3 className="text-lg font-semibold mb-3">ABCDE warning signs to check with a doctor</h3>
                <dl className="divide-y divide-line">
                  {ABCDE_FEATURES.map((feature) => (
                    <div key={feature.name} className="flex gap-4 py-3.5">
                      <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 font-display text-sm font-bold text-primary" aria-hidden="true">
                        {feature.name[0]}
                      </span>
                      <div>
                        <dt className="font-semibold text-text">{feature.name}</dt>
                        <dd className="text-sm text-text-light">{feature.description}</dd>
                      </div>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="card sm:p-8">
                <h2 className="text-xl font-semibold mb-4">
                  {result.riskLevel === 'low' ? 'Prevention Tips' : 'Recommendations'}
                </h2>
                <ul className="space-y-3">
                  {(result.riskLevel === 'low' ? preventionTips : result.recommendations).map(
                    (item, index) => (
                      <li key={index} className="flex items-start gap-3">
                        <div
                          className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full font-display text-sm font-bold ${
                            result.riskLevel === 'high' && item.includes('Consult')
                              ? 'bg-error/10 text-error'
                              : 'bg-primary/10 text-primary'
                          }`}
                        >
                          {index + 1}
                        </div>
                        <span className="pt-0.5">{item}</span>
                      </li>
                    )
                  )}
                </ul>
                <div className="mt-8 border-t border-line pt-6" data-html2canvas-ignore="true">
                  <h3 className="text-lg font-semibold mb-3">Next Steps</h3>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <Link to="/dashboard" className="btn-primary">
                      <ScanLine size={16} aria-hidden="true" /> Schedule Follow-up Analysis
                    </Link>
                    <Link to="/education" className="btn-outline">
                      <BookOpen size={16} aria-hidden="true" /> View Educational Resources
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalysisResult;
