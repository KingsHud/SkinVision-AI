import React from 'react';
import { AlertTriangle, Info, ImageOff } from 'lucide-react';
import RiskIndicator from './RiskIndicator';
import DiseaseProbabilities, { extractDiseaseProbabilities } from './DiseaseProbabilities';

// One analysis as the backend returns it (fields after "summary" exist only for the 8-disease model)
export interface ApiAnalysis {
  id: string;
  prediction: string;
  label?: string;
  risk_level?: string;
  risk_score?: number | null;
  threshold?: number | null;
  model?: string | null;
  image_url: string;
  created_at?: string | null;
  summary?: string | null;
  disease_code?: string | null;
  disease_name?: string | null;
  disease_type?: string | null;
  confidence?: number | null;
  uncertain?: boolean | null;
  probabilities?: Record<string, number> | null;
  image_check?: string | null;
}

export type RiskLevel = 'low' | 'medium' | 'high';

export const riskLevelOf = (data: Pick<ApiAnalysis, 'risk_level' | 'prediction'>): RiskLevel => {
  if (data.risk_level === 'high' || data.risk_level === 'medium' || data.risk_level === 'low') return data.risk_level;
  return data.prediction === 'malignant' ? 'high' : 'low';
};

export const labelOf = (data: Pick<ApiAnalysis, 'label' | 'prediction'>) =>
  data.label || (data.prediction === 'malignant' ? 'Possible melanoma' : 'Melanoma unlikely');

/** Shown when the backend refuses a picture (not a skin photo, or not an image at all). */
export const InvalidImageNotice: React.FC<{ message: string; className?: string }> = ({ message, className = '' }) => (
  <div
    role="alert"
    className={`flex gap-4 rounded-[1.25rem] border border-warning/30 bg-warning/10 p-5 animate-fadeIn ${className}`}
  >
    <span className="icon-bubble h-11 w-11 rounded-full bg-warning/15 text-warning">
      <ImageOff size={22} aria-hidden="true" />
    </span>
    <div>
      <h3 className="mb-1 text-lg font-bold">Not a valid image</h3>
      <p className="mb-0 text-text-light">
        {message.replace(/^Not a valid image:\s*/i, '').replace(/^./, (c) => c.toUpperCase())}
      </p>
    </div>
  </div>
);

interface ResultCardProps {
  data: ApiAnalysis;
  showScore?: boolean;
  children?: React.ReactNode;
  className?: string;
}

/** The result shown right after an analysis, on the Dashboard and the Predict page. */
const ResultCard: React.FC<ResultCardProps> = ({ data, showScore = true, children, className = '' }) => {
  const level = riskLevelOf(data);
  const diseases = extractDiseaseProbabilities(data);
  const hasScore = typeof data.risk_score === 'number';

  return (
    <div className={`rounded-[1.25rem] border border-line bg-surface/60 p-5 animate-fadeIn ${className}`} aria-live="polite">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="mb-1 text-xl font-bold">{labelOf(data)}</h3>
          {!diseases && data.disease_name && data.label !== data.disease_name && (
            <p className="mb-0 text-sm text-text-light">
              Closest match: {data.disease_name}
              {typeof data.confidence === 'number' ? ` (${data.confidence.toFixed(0)}%)` : ''}
            </p>
          )}
        </div>
        <RiskIndicator level={level} score={data.risk_score ?? 0} showScore={showScore && hasScore} />
      </div>

      {data.summary && <p className="mb-0 mt-3 text-text">{data.summary}</p>}

      {data.image_check === 'unusual' && (
        <p className="mb-0 mt-3 flex items-start gap-2 rounded-tile border border-warning/25 bg-warning/10 p-3 text-sm text-text">
          <AlertTriangle size={16} className="mt-0.5 flex-shrink-0 text-warning" aria-hidden="true" />
          This photo looks different from the skin photos the model learned from, so the result may be less
          reliable. A sharp, close-up photo of the spot in good light works best.
        </p>
      )}

      {diseases && <DiseaseProbabilities items={diseases} className="mt-5" />}

      <p className="mb-0 mt-4 flex items-start gap-2 text-sm text-text-light">
        <Info size={16} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
        Remember, this is not a medical diagnosis. Always consult with a healthcare professional.
      </p>

      {children}
    </div>
  );
};

export default ResultCard;
