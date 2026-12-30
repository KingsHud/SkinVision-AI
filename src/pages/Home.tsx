import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, LayoutDashboard, ScanLine, ShieldCheck, Target, Upload, Lock } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePreferences } from '../contexts/PreferencesContext';

const Stars: React.FC = () => (
  <div className="flex text-warning" aria-label="5 out of 5 stars">
    {[1, 2, 3, 4, 5].map((star) => (
      <svg key={star} className="h-5 w-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
      </svg>
    ))}
  </div>
);

const Home: React.FC = () => {
  const { user } = useAuth();
  const { prefs } = usePreferences();

  const heroImageUrl =
    'https://images.pexels.com/photos/7088530/pexels-photo-7088530.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2';
  const featureImageUrl =
    'https://images.pexels.com/photos/7089401/pexels-photo-7089401.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2';

  const features = [
    {
      icon: Target,
      title: 'High Accuracy Detection',
      text: 'Our AI model has been trained on thousands of clinical images to provide highly accurate risk assessments.',
    },
    {
      icon: LayoutDashboard,
      title: 'Personalized Dashboard',
      text: 'Track your skin health over time with a comprehensive dashboard showing your history and changes.',
    },
    {
      icon: BookOpen,
      title: 'Educational Resources',
      text: 'Access a wealth of information about skin health, prevention tips, and treatment options.',
    },
    {
      icon: Lock,
      title: 'HIPAA Compliant Security',
      text: 'Your privacy is our priority with end-to-end encryption and secure data storage.',
    },
  ];

  const testimonials = [
    {
      initials: 'JS',
      name: 'John S.',
      role: 'User since 2024',
      text: '"SkinVision AI caught a suspicious mole that my doctor later confirmed was an early-stage melanoma. The early detection made all the difference in my treatment."',
    },
    {
      initials: 'ML',
      name: 'Maria L.',
      role: 'User since 2023',
      text: '"As someone with a family history of skin cancer, this app gives me peace of mind. The educational resources have helped me better understand how to protect my skin."',
    },
    {
      initials: 'DT',
      name: 'Dr. Taylor',
      role: 'Dermatologist',
      text: '"I recommend SkinVision AI to many of my patients as a supplementary tool between appointments. It\'s a great way to encourage regular skin monitoring."',
    },
  ];

  return (
    <div>
      {/* Hero */}
      <section className="pb-16 pt-6 md:pb-24 md:pt-12">
        <div className="container-custom">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="order-2 lg:order-1">
              <span className="chip mb-6 border border-primary/25 bg-surface/70 text-primary backdrop-blur">
                <ScanLine size={14} aria-hidden="true" /> AI-assisted skin check
              </span>
              <h1 className="mb-5 font-display text-[2.6rem] font-bold leading-[1.08] tracking-[-0.03em] text-text sm:text-5xl lg:text-[3.6rem]">
                Early Detection, Better Protection
              </h1>
              <p className="mb-8 max-w-xl text-lg text-text-light">
                Our AI-powered skin analysis helps identify potential skin cancer risks early, providing you with peace
                of mind and timely information.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                {user ? (
                  <Link to="/dashboard" className="btn-primary px-8 py-3 text-base">
                    Analyse a photo <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                ) : (
                  <Link to="/signup" className="btn-primary px-8 py-3 text-base">
                    Get Started <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                )}
                <Link to="/education" className="btn-outline px-8 py-3 text-base">
                  Learn More
                </Link>
              </div>
              <p className="mt-6 mb-0 flex items-start gap-2 text-sm text-text-light">
                <ShieldCheck size={18} className="mt-0.5 flex-shrink-0 text-primary" aria-hidden="true" />
                A screening aid, not a diagnosis. Always have a changing skin spot checked by a doctor.
              </p>
            </div>

            {/* Dermatoscope lens */}
            <div className="order-1 flex justify-center lg:order-2">
              <div className="relative aspect-square w-[min(80vw,30rem)]">
                <span className="lens-ring" aria-hidden="true" />
                <span className="lens-ring" aria-hidden="true" />
                <span className="lens-ring" aria-hidden="true" />
                <div className="glass absolute inset-0 rounded-full p-3 sm:p-4">
                  <img
                    width={480}
                    height={480}
                    fetchPriority="high"
                    src={heroImageUrl}
                    alt="Dermatologist examining patient's skin"
                    className="h-full w-full rounded-full object-cover"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-3 rounded-full sm:inset-4"
                    style={{
                      background:
                        'radial-gradient(circle at 30% 25%, rgb(255 255 255 / 0.35), transparent 40%), radial-gradient(circle at 50% 50%, transparent 62%, rgb(var(--color-primary-dark) / 0.35) 100%)',
                    }}
                  />
                </div>
                <div className="glass absolute -bottom-2 left-0 flex items-center gap-3 rounded-2xl px-4 py-3 sm:left-[-1rem]">
                  <span className="icon-bubble h-10 w-10 bg-primary/15 text-primary">
                    <Upload size={18} aria-hidden="true" />
                  </span>
                  <span className="text-sm">
                    <span className="block font-display font-semibold text-text">Upload a photo</span>
                    <span className="block text-text-light">Get a risk result</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works: a real sequence, so the steps are numbered */}
      <section className="py-16 md:py-20">
        <div className="container-custom">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="mb-4 text-3xl font-bold">How SkinVision AI Works</h2>
            <p className="mb-0 text-text-light">
              Our AI technology makes skin health monitoring simple, accessible, and reliable.
            </p>
          </div>

          <ol className="relative grid grid-cols-1 gap-6 md:grid-cols-3">
            <span
              aria-hidden="true"
              className="absolute left-[16.6%] right-[16.6%] top-[3.25rem] hidden h-px bg-gradient-to-r from-primary/0 via-primary/40 to-primary/0 md:block"
            />
            {[
              { icon: Upload, title: 'Upload Photo', text: 'Take a clear photo of your skin lesion and upload it securely to our platform.', tone: 'text-primary bg-primary/10' },
              { icon: ScanLine, title: 'AI Analysis', text: 'Our advanced AI examines the image, identifying patterns and risk factors.', tone: 'text-secondary bg-secondary/10' },
              { icon: ShieldCheck, title: 'Get Results', text: 'Receive an assessment with risk level and recommendations for next steps.', tone: 'text-accent bg-accent/10' },
            ].map(({ icon: Icon, title, text, tone }, i) => (
              <li key={title} className="card relative flex flex-col items-center text-center">
                <span className={`icon-bubble mb-5 h-16 w-16 rounded-full ${tone}`}>
                  <Icon className="h-7 w-7" aria-hidden="true" />
                </span>
                <span className="mb-2 font-display text-sm font-semibold text-text-lighter">Step {i + 1}</span>
                <h3 className="mb-3 text-xl font-semibold">{title}</h3>
                <p className="mb-0 text-text-light">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Features */}
      {prefs.showHomeFeatures && (
        <section className="py-16 md:py-20">
          <div className="container-custom">
            <div className="glass grid grid-cols-1 items-center gap-10 rounded-[2rem] p-6 sm:p-10 lg:grid-cols-2">
              <img
                width={630}
                height={420}
                loading="lazy"
                src={featureImageUrl}
                alt="SkinVision AI features"
                className="w-full rounded-[1.5rem] object-cover shadow-soft"
              />
              <div>
                <h2 className="mb-8 text-3xl font-bold">Advanced Features For Your Skin Health</h2>
                <ul className="space-y-6">
                  {features.map(({ icon: Icon, title, text }) => (
                    <li key={title} className="flex gap-4">
                      <span className="icon-bubble h-11 w-11 bg-primary/10 text-primary">
                        <Icon size={20} aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="mb-1 text-lg font-semibold">{title}</h3>
                        <p className="mb-0 text-text-light">{text}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="mt-8">
                  <Link to="/signup" className="btn-primary">
                    Start Monitoring Your Skin Health <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Testimonials */}
      {prefs.showTestimonials && (
        <section className="py-16 md:py-20">
          <div className="container-custom">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <h2 className="mb-4 text-3xl font-bold">What Our Users Say</h2>
              <p className="mb-0 text-text-light">SkinVision AI has helped thousands of people monitor their skin health.</p>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {testimonials.map((t) => (
                <figure key={t.name} className="card flex flex-col">
                  <Stars />
                  <blockquote className="my-4 flex-grow text-text-light">{t.text}</blockquote>
                  <figcaption className="flex items-center gap-3 border-t border-line pt-4">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/15 font-display font-bold text-primary">
                      {t.initials}
                    </span>
                    <span>
                      <span className="block font-semibold text-text">{t.name}</span>
                      <span className="block text-sm text-text-light">{t.role}</span>
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Call to action */}
      <section className="py-16">
        <div className="container-custom">
          <div className="relative overflow-hidden rounded-[2rem] px-6 py-14 text-center sm:px-12 nav-glass">
            <span
              aria-hidden="true"
              className="absolute -right-24 -top-24 h-72 w-72 rounded-full border border-emerald-200/20"
            />
            <span
              aria-hidden="true"
              className="absolute -right-12 -top-12 h-48 w-48 rounded-full border border-emerald-200/20"
            />
            <div className="relative mx-auto max-w-3xl">
              <h2 className="mb-4 text-3xl font-bold text-white">Start Your Skin Health Journey Today</h2>
              <p className="mb-8 text-white/80">
                Join thousands of users who trust SkinVision AI to help monitor their skin health. Early detection
                makes all the difference.
              </p>
              <Link to={user ? '/dashboard' : '/signup'} className="btn-primary px-8 py-3 text-base">
                {user ? 'Analyse a photo' : 'Create Your Free Account'}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
