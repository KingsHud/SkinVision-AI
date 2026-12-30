import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  ChevronRight,
  Clock,
  History,
  Home as HomeIcon,
  LayoutDashboard,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Shield,
  Sun,
  UserRound,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { usePreferences, ThemeChoice, TextSize, EducationTab, LandingPage } from '../contexts/PreferencesContext';
import RiskIndicator from '../components/ui/RiskIndicator';
import { RiskLevel, labelOf, riskLevelOf } from '../components/ui/ResultCard';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { API_URL, backendUrl } from '../lib/api';


type SectionId = 'account' | 'history' | 'appearance' | 'dashboard' | 'education' | 'home' | 'admin';

interface HistoryItem {
  id: string;
  date: Date;
  imageUrl: string;
  riskLevel: RiskLevel;
  riskScore: number;
  label: string;
}

// Same request and fields the Dashboard already uses (/my-analyses)
const toHistoryItem = (data: any): HistoryItem => ({
  id: data.id,
  date: data.created_at ? new Date(data.created_at) : new Date(),
  imageUrl: backendUrl(data.image_url),
  riskLevel: riskLevelOf(data),
  riskScore: typeof data.risk_score === 'number' ? data.risk_score : 0,
  label: labelOf(data),
});

const formatDate = (date: Date) =>
  date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

/* ---------- Small building blocks ---------- */

const Toggle: React.FC<{
  label: string;
  description?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}> = ({ label, description, checked, onChange }) => (
  <div className="flex items-start justify-between gap-6 py-4">
    <div>
      <p className="mb-0.5 font-semibold text-text">{label}</p>
      {description && <p className="mb-0 text-sm text-text-light">{description}</p>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative mt-0.5 inline-flex h-8 w-14 flex-shrink-0 items-center rounded-full border transition-colors duration-200 ${
        checked ? 'border-primary bg-primary' : 'border-line bg-muted'
      }`}
    >
      <span
        className={`inline-block h-6 w-6 rounded-full shadow transition-transform duration-200 ${
          checked ? 'translate-x-7 bg-on-primary' : 'translate-x-1 bg-surface'
        }`}
      />
    </button>
  </div>
);

function Choice<T extends string | number>({
  label,
  description,
  value,
  options,
  onChange,
}: {
  label: string;
  description?: string;
  value: T;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="py-4">
      <p className="mb-0.5 font-semibold text-text">{label}</p>
      {description && <p className="mb-3 text-sm text-text-light">{description}</p>}
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((option) => (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            onClick={() => onChange(option.value)}
            className={`${value === option.value ? 'segment-active' : 'segment'} inline-flex items-center gap-1.5`}
          >
            {option.icon}
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const SectionHeader: React.FC<{ title: string; text: string; savedNote?: boolean }> = ({ title, text, savedNote }) => (
  <div className="mb-2 border-b border-line pb-4">
    <h2 className="mb-1 text-2xl">{title}</h2>
    <p className="mb-0 text-text-light">{text}</p>
    {savedNote && <p className="mb-0 mt-2 text-sm text-text-lighter">Changes are saved straight away in this browser.</p>}
  </div>
);

/* ---------- Page ---------- */

const Account: React.FC = () => {
  const { user, logout, isAdmin } = useAuth();
  const { theme, setTheme, prefs, setPref, resetPrefs } = usePreferences();
  const [searchParams, setSearchParams] = useSearchParams();

  const sections = useMemo(
    () =>
      [
        { id: 'account' as SectionId, label: 'Account settings', icon: UserRound },
        { id: 'history' as SectionId, label: 'Prediction history', icon: History },
        { id: 'appearance' as SectionId, label: 'Appearance', icon: Palette },
        { id: 'dashboard' as SectionId, label: 'Dashboard settings', icon: LayoutDashboard },
        { id: 'education' as SectionId, label: 'Education settings', icon: BookOpen },
        { id: 'home' as SectionId, label: 'Home settings', icon: HomeIcon },
        ...(isAdmin ? [{ id: 'admin' as SectionId, label: 'Admin tools', icon: Shield }] : []),
      ],
    [isAdmin]
  );

  const requested = searchParams.get('section') as SectionId | null;
  const active: SectionId = sections.some((s) => s.id === requested) ? (requested as SectionId) : 'account';
  const openSection = (id: SectionId) => setSearchParams(id === 'account' ? {} : { section: id }, { replace: true });

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'all' | RiskLevel>('all');
  const [historyOrder, setHistoryOrder] = useState<'newest' | 'oldest'>('newest');

  useEffect(() => {
    const load = async () => {
      setHistoryLoading(true);
      setHistoryError(null);
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${API_URL}/my-analyses`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) throw new Error(`History request failed (${res.status})`);
        const data = await res.json();
        setHistory(data.map(toHistoryItem));
      } catch (err) {
        console.error(err);
        setHistoryError('Your prediction history could not be loaded. Check that the backend is running, then reload the page.');
      } finally {
        setHistoryLoading(false);
      }
    };
    load();
  }, []);

  const shownHistory = useMemo(() => {
    const filtered = history.filter((h) => historyFilter === 'all' || h.riskLevel === historyFilter);
    return [...filtered].sort((a, b) =>
      historyOrder === 'newest' ? b.date.getTime() - a.date.getTime() : a.date.getTime() - b.date.getTime()
    );
  }, [history, historyFilter, historyOrder]);

  const firstAnalysis = history.length ? new Date(Math.min(...history.map((h) => h.date.getTime()))) : null;
  const latestAnalysis = history.length ? new Date(Math.max(...history.map((h) => h.date.getTime()))) : null;
  const countOf = (level: RiskLevel) => history.filter((h) => h.riskLevel === level).length;

  const handleReset = () => {
    if (!window.confirm('Reset all display settings to their defaults? Your account and history are not affected.')) return;
    resetPrefs();
    setTheme('light');
    toast.success('Settings reset to defaults');
  };

  const initials = (user?.name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className="pb-8 pt-6">
      <div className="container-custom">
        <div className="mb-8">
          <h1 className="mb-2">Account</h1>
          <p className="mb-0 text-text-light">Your details, prediction history and how the website looks for you.</p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[17rem_1fr]">
          {/* Section list */}
          <nav aria-label="Account sections" className="lg:sticky lg:top-28 lg:self-start">
            <div className="card grid grid-cols-2 gap-1 p-2 sm:grid-cols-3 lg:flex lg:flex-col">
              {sections.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => openSection(id)}
                  aria-current={active === id ? 'page' : undefined}
                  className={`flex min-h-[44px] items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left font-display text-sm font-medium transition-colors sm:text-[0.95rem] lg:gap-3 lg:px-4 ${
                    active === id ? 'bg-primary text-on-primary shadow-glow' : 'text-text-light hover:bg-muted hover:text-text'
                  }`}
                >
                  <Icon size={18} className="flex-shrink-0" aria-hidden="true" />
                  <span className="leading-tight">{label}</span>
                </button>
              ))}
            </div>
          </nav>

          <section className="card min-h-[28rem] p-6 sm:p-8" aria-live="polite">
            {/* Account settings */}
            {active === 'account' && (
              <div>
                <SectionHeader title="Account settings" text="The details you signed up with." />
                <div className="flex flex-col gap-5 py-6 sm:flex-row sm:items-center">
                  <span className="flex h-20 w-20 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary-light to-primary-dark font-display text-2xl font-bold text-on-primary shadow-glow">
                    {initials || 'U'}
                  </span>
                  <div className="min-w-0">
                    <p className="mb-0 truncate font-display text-2xl font-semibold text-text">{user?.name}</p>
                    <p className="mb-2 truncate text-text-light">{user?.email}</p>
                    <span className={`chip border ${isAdmin ? 'border-accent/30 bg-accent/10 text-accent' : 'border-primary/25 bg-primary/10 text-primary'}`}>
                      {isAdmin ? 'Administrator' : 'Member'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="tile">
                    <p className="mb-1 text-sm text-text-light">Analyses</p>
                    <p className="mb-0 font-display text-2xl font-bold text-text">{historyLoading ? '…' : history.length}</p>
                  </div>
                  <div className="tile">
                    <p className="mb-1 text-sm text-text-light">First analysis</p>
                    <p className="mb-0 font-display text-lg font-semibold text-text">
                      {historyLoading ? '…' : firstAnalysis ? formatDate(firstAnalysis) : 'None yet'}
                    </p>
                  </div>
                  <div className="tile">
                    <p className="mb-1 text-sm text-text-light">Latest analysis</p>
                    <p className="mb-0 font-display text-lg font-semibold text-text">
                      {historyLoading ? '…' : latestAnalysis ? formatDate(latestAnalysis) : 'None yet'}
                    </p>
                  </div>
                </div>

                <p className="mt-6 text-sm text-text-light">
                  To change your name or email, ask an administrator. They can update it from the admin dashboard.
                </p>

                <div className="mt-2 flex flex-col gap-3 sm:flex-row">
                  <Link to="/dashboard" className="btn-primary">
                    <LayoutDashboard size={18} aria-hidden="true" /> Go to dashboard
                  </Link>
                  <button type="button" onClick={logout} className="btn-outline text-error hover:text-error">
                    <LogOut size={18} aria-hidden="true" /> Log out
                  </button>
                </div>
              </div>
            )}

            {/* Prediction history */}
            {active === 'history' && (
              <div>
                <SectionHeader title="Prediction history" text="Every photo you have analysed while logged in." />

                <div className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="segmented" role="radiogroup" aria-label="Filter by result">
                    {(['all', 'high', 'medium', 'low'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        role="radio"
                        aria-checked={historyFilter === f}
                        onClick={() => setHistoryFilter(f)}
                        className={historyFilter === f ? 'segment-active' : 'segment'}
                      >
                        {f === 'all' ? `All (${history.length})` : `${f[0].toUpperCase()}${f.slice(1)} risk (${countOf(f)})`}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-sm text-text-light">
                    Sort
                    <select
                      value={historyOrder}
                      onChange={(e) => setHistoryOrder(e.target.value as 'newest' | 'oldest')}
                      className="input min-h-[40px] w-auto bg-surface py-1.5 text-text"
                    >
                      <option value="newest">Newest first</option>
                      <option value="oldest">Oldest first</option>
                    </select>
                  </label>
                </div>

                {historyLoading ? (
                  <div className="py-16">
                    <LoadingSpinner size="large" label="Loading history" />
                  </div>
                ) : historyError ? (
                  <p className="tile text-error">{historyError}</p>
                ) : shownHistory.length === 0 ? (
                  <div className="py-12 text-center">
                    <Clock className="mx-auto mb-4 h-12 w-12 text-text-lighter" aria-hidden="true" />
                    <p className="mb-1 font-semibold text-text">
                      {history.length === 0 ? 'No predictions yet' : 'No predictions match this filter'}
                    </p>
                    <p className="mb-5 text-sm text-text-light">
                      {history.length === 0 ? 'Analyse your first photo from the dashboard.' : 'Choose another filter to see the rest.'}
                    </p>
                    {history.length === 0 && (
                      <Link to="/dashboard" className="btn-primary">
                        Analyse a photo
                      </Link>
                    )}
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {shownHistory.map((item) => (
                      <li key={item.id}>
                        <Link
                          to={`/analysis/${item.id}`}
                          className="group flex items-center gap-4 rounded-2xl border border-line/70 bg-surface/50 p-3 transition-colors hover:border-primary/50 hover:bg-muted/70"
                        >
                          <img src={item.imageUrl} alt="" width={64} height={64} loading="lazy" className="h-16 w-16 flex-shrink-0 rounded-xl object-cover" />
                          <div className="min-w-0 flex-grow">
                            <p className="mb-1 flex items-center gap-1.5 text-sm text-text-light">
                              <Calendar size={14} aria-hidden="true" /> {formatDate(item.date)}
                            </p>
                            <p className="mb-1 truncate font-semibold text-text">{item.label}</p>
                            <RiskIndicator
                              level={item.riskLevel}
                              score={item.riskScore}
                              showScore={prefs.showRiskScores}
                              showAnimation={false}
                            />
                          </div>
                          <ChevronRight size={20} className="text-text-lighter transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Appearance */}
            {active === 'appearance' && (
              <div>
                <SectionHeader title="Appearance" text="Colours, text size and motion." savedNote />
                <div className="divide-y divide-line">
                  <Choice<ThemeChoice>
                    label="Theme"
                    description="Light uses mint and white glass. Dark uses deep green and charcoal glass. The switch in the top-right corner changes it too."
                    value={theme}
                    onChange={setTheme}
                    options={[
                      { value: 'light', label: 'Light', icon: <Sun size={16} aria-hidden="true" /> },
                      { value: 'dark', label: 'Dark', icon: <Moon size={16} aria-hidden="true" /> },
                      { value: 'system', label: 'Match my device', icon: <Monitor size={16} aria-hidden="true" /> },
                    ]}
                  />
                  <Choice<TextSize>
                    label="Text size"
                    description="Makes all text and buttons larger across the website."
                    value={prefs.textSize}
                    onChange={(v) => setPref('textSize', v)}
                    options={[
                      { value: 'normal', label: 'Normal' },
                      { value: 'large', label: 'Large' },
                      { value: 'xlarge', label: 'Extra large' },
                    ]}
                  />
                  <Toggle
                    label="Water effects"
                    description="The slow ripples and light patterns in the background."
                    checked={prefs.waterEffects}
                    onChange={(v) => setPref('waterEffects', v)}
                  />
                  <Toggle
                    label="Chat assistant"
                    description="Show the assistant button in the bottom-right corner of every page."
                    checked={prefs.showChat}
                    onChange={(v) => setPref('showChat', v)}
                  />
                  <Toggle
                    label="Reduce motion"
                    description="Turns off animations. Your device's own reduce-motion setting is always respected."
                    checked={prefs.reduceMotion}
                    onChange={(v) => setPref('reduceMotion', v)}
                  />
                </div>
              </div>
            )}

            {/* Dashboard settings */}
            {active === 'dashboard' && (
              <div>
                <SectionHeader title="Dashboard settings" text="What the dashboard shows." savedNote />
                <div className="divide-y divide-line">
                  <Toggle
                    label="Show risk scores"
                    description="Show the model's percentage next to each result in your history."
                    checked={prefs.showRiskScores}
                    onChange={(v) => setPref('showRiskScores', v)}
                  />
                  <Choice<number>
                    label="Past analyses on the dashboard"
                    description="The full list is always in Prediction history."
                    value={prefs.historyLimit}
                    onChange={(v) => setPref('historyLimit', v)}
                    options={[
                      { value: 5, label: 'Latest 5' },
                      { value: 10, label: 'Latest 10' },
                      { value: 0, label: 'All' },
                    ]}
                  />
                  <Toggle
                    label="Show helpful resources"
                    description="The links to prevention, early detection and treatment guides."
                    checked={prefs.showResources}
                    onChange={(v) => setPref('showResources', v)}
                  />
                </div>
              </div>
            )}

            {/* Education settings */}
            {active === 'education' && (
              <div>
                <SectionHeader title="Education settings" text="How the Education page opens." savedNote />
                <div className="divide-y divide-line">
                  <Choice<EducationTab>
                    label="Open on"
                    value={prefs.educationTab}
                    onChange={(v) => setPref('educationTab', v)}
                    options={[
                      { value: 'prevention', label: 'Prevention' },
                      { value: 'detection', label: 'Early detection' },
                      { value: 'treatment', label: 'Treatment options' },
                    ]}
                  />
                  <Toggle
                    label="Open the first question"
                    description="Expand the first frequently asked question when the page loads."
                    checked={prefs.openFirstFaq}
                    onChange={(v) => setPref('openFirstFaq', v)}
                  />
                </div>
              </div>
            )}

            {/* Home settings */}
            {active === 'home' && (
              <div>
                <SectionHeader title="Home settings" text="What the home page shows, and where you land after logging in." savedNote />
                <div className="divide-y divide-line">
                  <Toggle
                    label="Show the features section"
                    checked={prefs.showHomeFeatures}
                    onChange={(v) => setPref('showHomeFeatures', v)}
                  />
                  <Toggle
                    label="Show what users say"
                    checked={prefs.showTestimonials}
                    onChange={(v) => setPref('showTestimonials', v)}
                  />
                  <Choice<LandingPage>
                    label="After logging in, go to"
                    value={prefs.landingAfterLogin}
                    onChange={(v) => setPref('landingAfterLogin', v)}
                    options={[
                      { value: 'dashboard', label: 'Dashboard' },
                      { value: 'home', label: 'Home' },
                    ]}
                  />
                </div>
              </div>
            )}

            {/* Admin tools */}
            {active === 'admin' && isAdmin && (
              <div>
                <SectionHeader title="Admin tools" text="Manage users and see every analysis." />
                <div className="grid grid-cols-1 gap-3 py-6 sm:grid-cols-2">
                  <Link to="/admin" className="tile flex items-center gap-3 transition-colors hover:border-primary/50">
                    <span className="icon-bubble h-11 w-11 bg-primary/10 text-primary">
                      <Shield size={20} aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block font-semibold text-text">Admin dashboard</span>
                      <span className="block text-sm text-text-light">Users, analyses and totals</span>
                    </span>
                  </Link>
                </div>
              </div>
            )}

            {active !== 'account' && active !== 'history' && active !== 'admin' && (
              <div className="mt-6 border-t border-line pt-5">
                <button type="button" onClick={handleReset} className="btn-ghost px-3">
                  <RotateCcw size={16} aria-hidden="true" /> Reset all settings to defaults
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

export default Account;
