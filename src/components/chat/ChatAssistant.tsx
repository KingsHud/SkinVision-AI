import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, LocateFixed, MapPin, MessageCircle, Navigation, Phone, Send, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { usePreferences } from '../../contexts/PreferencesContext';
import Logo from '../layout/Logo';
import { Action, ChatMessage, QuickReply, answer, bot, detectIntent, newId, nextStepsFor, DISEASES } from './brain';
import { CITIES, mapsSearchNear, nearestHospitals } from './hospitals';
import { API_URL } from '../../lib/api';


const LOCATION_CHOICES: QuickReply[] = [
  { label: 'Use my location', action: { kind: 'locate' } },
  { label: 'Choose my city', action: { kind: 'cities' } },
];

const formatDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : 'recently';

/** One message bubble. */
const Bubble: React.FC<{ m: ChatMessage; onAction: (a: Action) => void; busy: boolean }> = ({ m, onAction, busy }) => {
  const mine = m.from === 'user';
  const tone =
    m.tone === 'urgent'
      ? 'border-error/30 bg-error/10'
      : m.tone === 'support'
      ? 'border-accent/30 bg-accent/10'
      : 'border-line bg-surface/80';

  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[88%] ${mine ? '' : 'w-full'}`}>
        <div
          className={
            mine
              ? 'rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-on-primary'
              : `rounded-2xl rounded-bl-md border px-4 py-3 text-text ${tone}`
          }
        >
          {m.text?.split('\n\n').map((p, i) => (
            <p key={i} className="mb-2 text-[0.95rem] leading-relaxed last:mb-0">
              {p}
            </p>
          ))}
          {m.bullets && (
            <ul className="mt-1 list-disc space-y-1.5 pl-5 text-[0.95rem] leading-relaxed marker:text-primary">
              {m.bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          )}
          {m.hospitals && (
            <ul className="mt-1 space-y-2.5">
              {m.hospitals.map((h) => (
                <li key={h.name} className="rounded-xl border border-line bg-background/60 p-3">
                  <p className="mb-0.5 font-semibold leading-snug">{h.name}</p>
                  <p className="mb-1 flex items-start gap-1 text-sm text-text-light">
                    <MapPin size={14} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
                    {h.area}
                  </p>
                  {h.note && <p className="mb-1.5 text-sm text-text-light">{h.note}</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="chip border border-line bg-muted text-text-light">
                      {h.approx && h.km < 3 ? 'close by' : `about ${Math.max(1, Math.round(h.km))} km`}
                    </span>
                    <a href={h.directionsUrl} target="_blank" rel="noopener noreferrer" className="chip border border-primary/30 bg-primary/10 text-primary hover:bg-primary/20">
                      <Navigation size={12} aria-hidden="true" /> Directions
                    </a>
                    <a href={h.mapUrl} target="_blank" rel="noopener noreferrer" className="chip border border-line bg-surface text-text hover:border-primary/40">
                      <ExternalLink size={12} aria-hidden="true" /> Map
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {m.links && (
            <div className="mt-2 flex flex-wrap gap-2">
              {m.links.map((l) =>
                l.internal ? (
                  <Link key={l.href} to={l.href} className="chip border border-primary/30 bg-primary/10 text-primary hover:bg-primary/20">
                    {l.label}
                  </Link>
                ) : (
                  <a
                    key={l.href}
                    href={l.href}
                    {...(l.href.startsWith('tel:') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                    className="chip border border-primary/30 bg-primary/10 text-primary hover:bg-primary/20"
                  >
                    {l.href.startsWith('tel:') ? <Phone size={12} aria-hidden="true" /> : <ExternalLink size={12} aria-hidden="true" />}
                    {l.label}
                  </a>
                )
              )}
            </div>
          )}
        </div>
        {m.quick && (
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Suggested replies">
            {m.quick.map((q) => (
              <button
                key={q.label}
                type="button"
                disabled={busy}
                onClick={() => onAction(q.action)}
                className="min-h-[36px] rounded-full border border-primary/35 bg-surface/80 px-3 py-1.5 text-left text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-on-primary disabled:opacity-50"
              >
                {q.action.kind === 'locate' && <LocateFixed size={14} className="mr-1 inline" aria-hidden="true" />}
                {q.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const ChatAssistant: React.FC = () => {
  const { user } = useAuth();
  const { prefs } = usePreferences();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const push = useCallback((...m: ChatMessage[]) => setMessages((prev) => [...prev, ...m]), []);

  // Replies arrive after a short pause, so the conversation reads naturally
  const reply = useCallback(
    async (make: () => ChatMessage[] | Promise<ChatMessage[]>) => {
      setTyping(true);
      const [msgs] = await Promise.all([Promise.resolve(make()), new Promise((r) => setTimeout(r, 450))]);
      setTyping(false);
      push(...msgs);
    },
    [push]
  );

  // Greet on first open
  useEffect(() => {
    if (open && messages.length === 0) {
      push(...answer('greeting', { loggedIn: !!user, name: user?.name }));
    }
  }, [open, messages.length, push, user]);

  // Keep the newest message in view and focus the text box when opening
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: prefs.reduceMotion ? 'auto' : 'smooth' });
  }, [messages, typing, prefs.reduceMotion]);
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  const close = useCallback(() => {
    setOpen(false);
    // The open button is shown again after this render; move focus back to it
    setTimeout(() => buttonRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);

  const hospitalsNear = useCallback(
    (lat: number, lng: number, where: string): ChatMessage[] => [
      bot({
        text: `Hospitals with a skin (dermatology) department nearest to ${where}:`,
        hospitals: nearestHospitals(lat, lng, 4),
      }),
      bot({
        text:
          'Distances are straight-line and approximate. Phone the hospital before you go to check the dermatology clinic days and times. Private skin clinics near you are on Google Maps:',
        links: [{ label: 'Skin doctors near you on Google Maps', href: mapsSearchNear(lat, lng) }],
        quick: [
          { label: 'What should I do next?', action: { kind: 'send', text: 'What should I do next?' } },
          { label: 'Main menu', action: { kind: 'send', text: 'menu' } },
        ],
      }),
    ],
    []
  );

  /** Explains the latest saved analysis and gives next steps. */
  const explainLatest = useCallback(async (): Promise<ChatMessage[]> => {
    const generic = (intro: string) => [
      bot({ text: intro, bullets: nextStepsFor('low').slice(0, 2).concat('If a spot worries you, see a dermatologist whatever the website says.') }),
    ];
    if (!user) {
      return [
        bot({
          text:
            'Log in and I can read your saved results and suggest what to do next. As a guest, you can analyse a photo on the Predict page and the result is shown there.',
          links: [
            { label: 'Log in', href: '/login', internal: true },
            { label: 'Predict page', href: '/predict', internal: true },
          ],
          quick: [{ label: 'Is my mole dangerous?', action: { kind: 'send', text: 'Is my mole dangerous?' } }],
        }),
      ];
    }
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/my-analyses?limit=1`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(String(res.status));
      const list = await res.json();
      const a = list[0];
      if (!a) {
        return [
          bot({
            text: "You haven't analysed a photo yet. Add a close-up photo of the skin spot on your Dashboard and I can explain the result.",
            links: [{ label: 'Open Dashboard', href: '/dashboard', internal: true }],
            quick: [{ label: 'How do I take a good photo?', action: { kind: 'send', text: 'How do I take a good photo?' } }],
          }),
        ];
      }
      const risk: string = a.risk_level === 'high' || a.risk_level === 'medium' ? a.risk_level : a.risk_level === 'low' ? 'low' : a.prediction === 'malignant' ? 'high' : 'low';
      const label: string = a.label || (a.prediction === 'malignant' ? 'Possible melanoma' : 'Melanoma unlikely');
      const disease = a.disease_code ? DISEASES[a.disease_code] : null;
      const lines = [
        `Your latest result (${formatDate(a.created_at)}) was "${label}", ${risk} risk.`,
        a.summary || '',
        a.uncertain ? 'The model was not sure about this photo, so a doctor\'s check is the safest way to know.' : '',
      ].filter(Boolean);
      const out: ChatMessage[] = [
        bot({ text: lines.join('\n\n'), tone: risk === 'high' ? 'urgent' : undefined }),
        bot({
          text: 'What to do next:',
          bullets: nextStepsFor(risk),
          links: [{ label: 'Open this result', href: `/analysis/${a.id}`, internal: true }],
          quick: [
            { label: 'Find a skin hospital near me', action: { kind: 'send', text: 'Find a skin hospital near me' } },
            ...(disease
              ? [{ label: `What is ${disease.name.replace(' (common mole)', '').toLowerCase()}?`, action: { kind: 'send' as const, text: `What is ${disease.name.toLowerCase()}?` } }]
              : []),
            { label: "I'm worried", action: { kind: 'send', text: "I'm worried" } },
          ],
        }),
      ];
      return out;
    } catch {
      return generic("I couldn't load your results just now (is the backend running?). In general:");
    }
  }, [user]);

  const handleText = useCallback(
    (text: string) => {
      const intent = detectIntent(text);
      if (intent === 'hospital') {
        reply(() => [
          bot({
            text: 'I can list the nearest hospitals with a skin department. Shall I use your location, or would you like to choose your city? Your location stays in this browser.',
            quick: LOCATION_CHOICES,
          }),
        ]);
      } else if (intent === 'result') {
        reply(explainLatest);
      } else {
        reply(() => answer(intent, { loggedIn: !!user, name: user?.name }));
      }
    },
    [reply, explainLatest, user]
  );

  const runAction = useCallback(
    (a: Action) => {
      if (typing) return;
      switch (a.kind) {
        case 'send':
          push({ id: newId(), from: 'user', text: a.text });
          handleText(a.text);
          break;
        case 'go':
          navigate(a.to);
          break;
        case 'cities':
          push({ id: newId(), from: 'user', text: 'Choose my city' });
          reply(() => [
            bot({
              text: 'Which city or town are you in, or closest to?',
              quick: CITIES.map((c) => ({ label: c.name, action: { kind: 'city', name: c.name } })),
            }),
          ]);
          break;
        case 'city': {
          const c = CITIES.find((x) => x.name === a.name);
          if (!c) break;
          push({ id: newId(), from: 'user', text: c.name });
          reply(() => hospitalsNear(c.lat, c.lng, c.name));
          break;
        }
        case 'locate':
          push({ id: newId(), from: 'user', text: 'Use my location' });
          if (!navigator.geolocation) {
            reply(() => [bot({ text: "This browser can't share your location. Please choose your city instead.", quick: [LOCATION_CHOICES[1]] })]);
            break;
          }
          setTyping(true);
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              setTyping(false);
              push(...hospitalsNear(pos.coords.latitude, pos.coords.longitude, 'you'));
            },
            () => {
              setTyping(false);
              push(
                bot({
                  text: "I couldn't get your location (permission may be turned off). You can choose your city instead.",
                  quick: [LOCATION_CHOICES[1]],
                })
              );
            },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
          );
          break;
      }
    },
    [typing, push, handleText, navigate, reply, hospitalsNear]
  );

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || typing) return;
    setInput('');
    push({ id: newId(), from: 'user', text });
    handleText(text);
  };

  if (!prefs.showChat) return null;

  return (
    <>
      {!open && (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open the SkinVision assistant chat"
          aria-expanded={false}
          className="fixed bottom-5 right-5 z-[55] flex h-14 items-center gap-2 rounded-full bg-gradient-to-br from-primary-light to-primary-dark pl-4 pr-5 font-display font-semibold text-on-primary shadow-glow transition-transform hover:-translate-y-0.5 sm:bottom-6 sm:right-6"
        >
          <MessageCircle size={22} aria-hidden="true" />
          <span className="hidden sm:inline">Ask the assistant</span>
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-modal="false"
          aria-labelledby="chat-title"
          className="glass fixed inset-x-2 bottom-2 z-[55] flex max-h-[min(42rem,calc(100dvh-1rem))] flex-col overflow-hidden rounded-[1.5rem] animate-slideUp sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[25rem]"
          style={{ background: 'rgb(var(--color-surface) / 0.96)' }}
        >
          <header className="nav-glass flex items-center gap-3 px-4 py-3 text-white" style={{ borderRadius: 0 }}>
            <Logo size={34} />
            <div className="min-w-0 flex-grow">
              <h2 id="chat-title" className="mb-0 font-display text-base font-semibold text-white">
                SkinVision assistant
              </h2>
              <p className="mb-0 text-xs text-white/75">Guidance only, not a doctor</p>
            </div>
            <button
              type="button"
              onClick={close}
              className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/10"
              aria-label="Close chat"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </header>

          <div ref={listRef} className="flex-grow space-y-3 overflow-y-auto overscroll-contain px-3 py-4" role="log" aria-live="polite" aria-label="Conversation">
            {messages.map((m) => (
              <Bubble key={m.id} m={m} onAction={runAction} busy={typing} />
            ))}
            {typing && (
              <div className="flex justify-start" aria-label="The assistant is typing">
                <div className="flex gap-1 rounded-2xl rounded-bl-md border border-line bg-surface/80 px-4 py-3">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="chat-dot h-2 w-2 rounded-full bg-primary/70" style={{ animationDelay: `${i * 0.15}s` }} />
                  ))}
                </div>
              </div>
            )}
          </div>

          <form onSubmit={onSubmit} className="flex items-center gap-2 border-t border-line bg-surface/90 p-3">
            <label htmlFor="chat-input" className="sr-only">
              Type your question
            </label>
            <input
              id="chat-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your skin…"
              autoComplete="off"
              maxLength={300}
              className="input min-h-[44px] flex-grow rounded-full py-2"
            />
            <button type="submit" disabled={!input.trim() || typing} className="btn-primary h-11 w-11 flex-shrink-0 p-0" aria-label="Send message">
              <Send size={18} aria-hidden="true" />
            </button>
          </form>
        </section>
      )}
    </>
  );
};

export default ChatAssistant;
