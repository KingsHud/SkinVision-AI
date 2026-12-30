import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, AlertOctagon } from 'lucide-react';

type RiskLevel = 'low' | 'medium' | 'high';

interface RiskIndicatorProps {
  level: RiskLevel;
  score?: number;
  showScore?: boolean;
  showAnimation?: boolean;
  className?: string;
}

const CONFIG: Record<RiskLevel, { icon: React.ReactNode; tone: string; label: string }> = {
  low: {
    icon: <CheckCircle2 className="h-5 w-5" aria-hidden="true" />,
    tone: 'text-success bg-success/10 border-success/25',
    label: 'Low Risk',
  },
  medium: {
    icon: <AlertTriangle className="h-5 w-5" aria-hidden="true" />,
    tone: 'text-warning bg-warning/10 border-warning/25',
    label: 'Medium Risk',
  },
  high: {
    icon: <AlertOctagon className="h-5 w-5" aria-hidden="true" />,
    tone: 'text-error bg-error/10 border-error/25',
    label: 'High Risk',
  },
};

const RiskIndicator: React.FC<RiskIndicatorProps> = ({
  level,
  score = 0,
  showScore = true,
  showAnimation = true,
  className = '',
}) => {
  const [animateIn, setAnimateIn] = useState(!showAnimation);

  useEffect(() => {
    if (!showAnimation) {
      setAnimateIn(true);
      return;
    }
    const timer = setTimeout(() => setAnimateIn(true), 150);
    return () => clearTimeout(timer);
  }, [showAnimation]);

  const config = CONFIG[level] ?? CONFIG.low;

  return (
    <div
      className={`inline-flex max-w-full flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-[1.25rem] border px-3.5 py-1.5 transition-[opacity,transform] duration-300 ${config.tone} ${
        animateIn ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
      } ${className}`}
    >
      {config.icon}
      <span className="whitespace-nowrap font-display text-sm font-semibold">{config.label}</span>
      {showScore && (
        <span className="whitespace-nowrap border-l border-line pl-2.5 text-xs font-semibold tabular-nums text-text-light">
          Risk Score: {score.toFixed(1)}%
        </span>
      )}
    </div>
  );
};

export default RiskIndicator;
