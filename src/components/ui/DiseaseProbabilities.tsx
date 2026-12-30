import React from 'react';

// Shows the eight-disease probabilities when the backend sends them.
// Hidden for older analyses made with the melanoma-only model, which have no per-disease scores.

export type LesionType = 'malignant' | 'pre-cancerous' | 'benign';

export interface DiseaseProbability {
  code: string;
  name: string;
  type: LesionType;
  percent: number;
}

const DISEASES: Record<string, { name: string; type: LesionType }> = {
  mel: { name: 'Melanoma', type: 'malignant' },
  bcc: { name: 'Basal cell carcinoma', type: 'malignant' },
  scc: { name: 'Squamous cell carcinoma', type: 'malignant' },
  ak: { name: 'Actinic keratosis', type: 'pre-cancerous' },
  akiec: { name: 'Actinic keratosis', type: 'pre-cancerous' },
  bkl: { name: 'Benign keratosis', type: 'benign' },
  df: { name: 'Dermatofibroma', type: 'benign' },
  nv: { name: 'Melanocytic nevus (mole)', type: 'benign' },
  vasc: { name: 'Vascular lesion', type: 'benign' },
};

const describe = (key: string) => {
  const known = DISEASES[key.toLowerCase()];
  return known ?? { name: key, type: 'benign' as LesionType };
};

/** Reads the probabilities from an API response, whichever of the supported shapes it uses. */
export const extractDiseaseProbabilities = (data: unknown): DiseaseProbability[] | null => {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  const raw = d.probabilities ?? d.class_probabilities;
  let pairs: [string, number][] = [];

  if (Array.isArray(raw) && Array.isArray(d.classes) && raw.length === d.classes.length) {
    pairs = (d.classes as unknown[]).map((c, i) => [String(c), Number(raw[i])]);
  } else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    pairs = Object.entries(raw as Record<string, unknown>).map(([k, v]) => [k, Number(v)]);
  }

  pairs = pairs.filter(([, v]) => Number.isFinite(v));
  if (pairs.length < 2) return null;

  const max = Math.max(...pairs.map(([, v]) => v));
  const scale = max <= 1.0001 ? 100 : 1;

  return pairs
    .map(([code, v]) => ({ code, ...describe(code), percent: v * scale }))
    .sort((a, b) => b.percent - a.percent);
};

const TYPE_STYLE: Record<LesionType, { chip: string; bar: string }> = {
  malignant: { chip: 'bg-error/10 text-error border-error/25', bar: 'bg-error' },
  'pre-cancerous': { chip: 'bg-warning/10 text-warning border-warning/25', bar: 'bg-warning' },
  benign: { chip: 'bg-primary/10 text-primary border-primary/25', bar: 'bg-primary' },
};

interface DiseaseProbabilitiesProps {
  items: DiseaseProbability[];
  className?: string;
  /** Show the 'Closest match' box above the bars (off where the page already shows it). */
  showTop?: boolean;
}

const DiseaseProbabilities: React.FC<DiseaseProbabilitiesProps> = ({ items, className = '', showTop = true }) => {
  const top = items[0];
  return (
    <div className={className}>
      {showTop && (
        <div className="tile mb-5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="mb-0 text-sm text-text-light">Closest match</p>
            <p className="mb-0 font-display text-xl font-semibold text-text">{top.name}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`chip border ${TYPE_STYLE[top.type].chip}`}>{top.type}</span>
            <span className="font-display text-2xl font-bold text-text">{top.percent.toFixed(1)}%</span>
          </div>
        </div>
      )}

      <ul className="space-y-3" aria-label="Probability for each condition">
        {items.map((item) => (
          <li key={item.code}>
            <div className="mb-1 flex items-center justify-between gap-3 text-sm">
              <span className="font-semibold text-text">
                {item.name} <span className="font-normal text-text-lighter">({item.type})</span>
              </span>
              <span className="tabular-nums font-semibold text-text">{item.percent.toFixed(1)}%</span>
            </div>
            <div
              className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-label={item.name}
              aria-valuenow={Math.round(item.percent)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`h-full rounded-full ${TYPE_STYLE[item.type].bar} transition-[width] duration-700`}
                style={{ width: `${Math.max(item.percent, 0.5)}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 mb-0 text-sm text-text-light">
        The bars add up to 100% and show how sure the model is about each condition.
      </p>
    </div>
  );
};

export default DiseaseProbabilities;
