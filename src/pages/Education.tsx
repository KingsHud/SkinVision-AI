import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle, ChevronDown, BookOpen, ExternalLink, Download, Settings } from 'lucide-react';
import { usePreferences } from '../contexts/PreferencesContext';
import { useAuth } from '../contexts/AuthContext';

// Icons inside the HTML strings below must be plain SVG, because the strings are not React.
const INFO_ICON = `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-primary mr-3 flex-shrink-0 mt-0.5"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`;
const WARNING_ICON = `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-warning mr-3 flex-shrink-0 mt-0.5"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`;

const TAB_IDS = ['prevention', 'detection', 'treatment'];

interface ResourceSection {
  id: string;
  title: string;
  content: string;
}

interface FAQ {
  question: string;
  answer: string;
}

const Education: React.FC = () => {
  const { prefs } = usePreferences();
  const { user } = useAuth();
  const location = useLocation();
  const hashTab = location.hash.replace('#', '');
  const [expandedFaq, setExpandedFaq] = useState<number | null>(prefs.openFirstFaq ? 0 : null);
  const [activeTab, setActiveTab] = useState(TAB_IDS.includes(hashTab) ? hashTab : prefs.educationTab);

  // Links such as /education#detection open that tab
  useEffect(() => {
    if (TAB_IDS.includes(hashTab)) {
      setActiveTab(hashTab);
      document.getElementById('topics')?.scrollIntoView({ block: 'start' });
    }
  }, [hashTab]);
  
  const toggleFaq = (index: number) => {
    if (expandedFaq === index) {
      setExpandedFaq(null);
    } else {
      setExpandedFaq(index);
    }
  };
  
  const resourceSections: ResourceSection[] = [
    {
      id: 'prevention',
      title: 'Prevention',
      content: `
        <p>Preventing skin cancer starts with protecting your skin from harmful UV radiation. Here are key strategies:</p>
        
        <h3 class="text-xl font-semibold mt-6 mb-3">Sun Protection</h3>
        <ul class="list-disc pl-6 space-y-2 mb-6">
          <li>Apply broad-spectrum sunscreen with SPF 30+ daily, even on cloudy days</li>
          <li>Reapply sunscreen every 2 hours, or more frequently when swimming or sweating</li>
          <li>Seek shade during peak sun hours (10am-4pm)</li>
          <li>Wear protective clothing: wide-brimmed hats, long sleeves, and UV-blocking sunglasses</li>
        </ul>
        
        <h3 class="text-xl font-semibold mt-6 mb-3">Avoiding Tanning Beds</h3>
        <p>Indoor tanning devices emit harmful UV radiation that significantly increases skin cancer risk. The World Health Organization classifies them as carcinogenic to humans.</p>
        
        <h3 class="text-xl font-semibold mt-6 mb-3">Regular Skin Checks</h3>
        <p>Perform monthly self-examinations to identify any new or changing skin spots. Have a professional skin examination annually, especially if you have risk factors like:</p>
        <ul class="list-disc pl-6 space-y-2 mb-6">
          <li>Fair skin, light hair or eyes</li>
          <li>History of sunburns, especially in childhood</li>
          <li>Family history of skin cancer</li>
          <li>Large number of moles or atypical moles</li>
          <li>History of extensive sun exposure</li>
        </ul>
      `
    },
    {
      id: 'detection',
      title: 'Early Detection',
      content: `
        <p>Early detection of skin cancer significantly improves treatment outcomes. Know the warning signs and conduct regular self-examinations.</p>
        
        <h3 class="text-xl font-semibold mt-6 mb-3">The ABCDE Rule for Melanoma</h3>
        <p>When examining moles, look for these warning signs:</p>
        
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6 my-6">
          <div class="tile">
            <h4 class="font-semibold mb-2">A - Asymmetry</h4>
            <p>One half of the mole doesn't match the other half</p>
          </div>
          
          <div class="tile">
            <h4 class="font-semibold mb-2">B - Border</h4>
            <p>Irregular, ragged, notched, or blurred edges</p>
          </div>
          
          <div class="tile">
            <h4 class="font-semibold mb-2">C - Color</h4>
            <p>Varied colors throughout (brown, black, tan, red, white, or blue)</p>
          </div>
          
          <div class="tile">
            <h4 class="font-semibold mb-2">D - Diameter</h4>
            <p>Larger than 6mm (about the size of a pencil eraser)</p>
          </div>
          
          <div class="tile md:col-span-2">
            <h4 class="font-semibold mb-2">E - Evolution</h4>
            <p>Changes in size, shape, color, or elevation; new symptoms like itching or bleeding</p>
          </div>
        </div>
        
        <h3 class="text-xl font-semibold mt-6 mb-3">How to Perform a Skin Self-Exam</h3>
        <ol class="list-decimal pl-6 space-y-3 mb-6">
          <li>Examine your body front and back in the mirror, then right and left sides with arms raised</li>
          <li>Bend elbows and look carefully at forearms, upper arms, and palms</li>
          <li>Look at the backs of your legs and feet, spaces between toes, and soles</li>
          <li>Examine the back of your neck and scalp with a hand mirror; part hair for a closer look</li>
          <li>Check your back and buttocks with a hand mirror</li>
        </ol>
        
        <div class="flex items-start rounded-tile border border-primary/20 bg-primary/10 p-4">
          ${INFO_ICON}
          <p class="mb-0">Document any suspicious spots with photos to track changes over time. SkinVision AI can help you monitor these changes and identify potential risks.</p>
        </div>
      `
    },
    {
      id: 'treatment',
      title: 'Treatment Options',
      content: `
        <p>Treatment options for skin cancer depend on several factors, including the type of cancer, its stage, location, and the patient's overall health. Early detection generally leads to more treatment options and better outcomes.</p>
        
        <h3 class="text-xl font-semibold mt-6 mb-3">Common Treatment Approaches</h3>
        
        <h4 class="font-semibold mt-4 mb-2">Surgery</h4>
        <p>The most common approach for treating skin cancers includes:</p>
        <ul class="list-disc pl-6 space-y-2 mb-4">
          <li><strong>Excisional surgery:</strong> Cutting out the cancerous tissue and a margin of healthy skin</li>
          <li><strong>Mohs surgery:</strong> Removing cancer layer by layer, examining each layer until no abnormal cells remain</li>
          <li><strong>Curettage and electrodesiccation:</strong> Scraping away cancer cells and destroying remaining cells with electricity</li>
          <li><strong>Cryosurgery:</strong> Freezing cancer cells with liquid nitrogen</li>
        </ul>
        
        <h4 class="font-semibold mt-4 mb-2">Radiation Therapy</h4>
        <p>Uses high-energy beams to kill cancer cells. Often used when surgery isn't an option or for cancers in difficult-to-treat areas.</p>
        
        <h4 class="font-semibold mt-4 mb-2">Immunotherapy</h4>
        <p>Boosts the body's immune system to fight cancer cells. Especially useful for advanced melanoma.</p>
        
        <h4 class="font-semibold mt-4 mb-2">Targeted Therapy</h4>
        <p>Uses drugs that target specific abnormalities in cancer cells. Primarily used for advanced skin cancers.</p>
        
        <h4 class="font-semibold mt-4 mb-2">Chemotherapy</h4>
        <p>Uses drugs to kill cancer cells, sometimes applied directly to the skin (topical chemotherapy) for very early skin cancers.</p>
        
        <h4 class="font-semibold mt-4 mb-2">Photodynamic Therapy (PDT)</h4>
        <p>Uses drugs that make cancer cells sensitive to light, then exposes the area to specific wavelengths to destroy the cells.</p>
        
        <div class="mt-6 flex items-start rounded-tile border border-warning/25 bg-warning/10 p-4">
          ${WARNING_ICON}
          <p class="mb-0">This information is for educational purposes only. Always consult with a qualified healthcare provider for personalized medical advice and treatment options.</p>
        </div>
      `
    },
  ];
  
  const faqs: FAQ[] = [
    {
      question: "How accurate is SkinVision AI at detecting skin cancer?",
      answer: "SkinVision AI has been developed using advanced machine learning algorithms trained on thousands of clinical images. While it can identify potential risk factors with high accuracy, it is not a replacement for professional medical diagnosis. We always recommend consulting with a dermatologist for any concerning skin lesions."
    },
    {
      question: "How often should I check my skin for suspicious changes?",
      answer: "Dermatologists recommend performing a thorough skin self-examination once a month. This helps you become familiar with your skin's normal appearance and makes it easier to notice any changes. For people with higher risk factors (fair skin, history of sunburns, family history of skin cancer), more frequent checks may be advised."
    },
    {
      question: "What types of skin lesions should I be concerned about?",
      answer: "While not all skin changes indicate cancer, you should be attentive to new growths, spots that change in size, shape, or color, spots that look different from others (ugly duckling sign), sores that don't heal, redness or swelling beyond a spot's border, itchiness, tenderness, or pain, and changes in the surface (scaliness, oozing, bleeding, or the appearance of a bump or nodule)."
    },
    {
      question: "Can I prevent skin cancer completely?",
      answer: "While no prevention method is 100% effective, you can significantly reduce your risk by: using broad-spectrum sunscreen daily, avoiding sun exposure during peak hours (10am-4pm), wearing protective clothing, avoiding tanning beds, performing regular skin self-exams, and seeing a dermatologist for professional skin checks annually, especially if you have risk factors."
    },
    {
      question: "Is SkinVision AI a replacement for seeing a dermatologist?",
      answer: "No, SkinVision AI is designed to be a supportive tool, not a replacement for professional medical care. Our technology can help you monitor your skin and identify potential risks, but a dermatologist should evaluate any concerning findings. Always follow up with a healthcare professional for proper diagnosis and treatment."
    },
  ];
  
  const quickLinkClass =
    'flex min-h-[44px] items-center gap-2.5 rounded-xl px-2 font-semibold text-primary transition-colors hover:bg-muted/70 hover:text-primary-dark';

  const resources = [
    { href: '/Prevention.pdf', download: true, title: 'Skin Cancer Foundation', text: 'Comprehensive resources for skin cancer prevention' },
    { href: 'https://www.aad.org/member/clinical-quality/guidelines', download: false, title: 'American Academy of Dermatology', text: 'Professional guidance on skin health' },
    { href: '/WHO.pdf', download: true, title: 'World Health Organization', text: 'Global perspective on UV protection' },
  ];

  return (
    <div className="pb-8 pt-6">
      <div className="container-custom">
        {/* Hero section */}
        <div className="mb-12 text-center">
          <span className="icon-bubble mx-auto mb-5 h-14 w-14 rounded-full bg-primary/10 text-primary">
            <BookOpen size={26} aria-hidden="true" />
          </span>
          <h1 className="mb-4 text-4xl font-bold">Skin Health Education Center</h1>
          <p className="mx-auto mb-0 max-w-2xl text-lg text-text-light">
            Learn about skin cancer prevention, detection, and treatment options
            to help protect your skin health.
          </p>
        </div>

        {/* Tab navigation */}
        <div id="topics" className="mb-6 flex scroll-mt-28 flex-wrap items-center justify-between gap-3">
          <div className="segmented" role="tablist" aria-label="Topics">
            {resourceSections.map((section) => (
              <button
                key={section.id}
                id={`tab-${section.id}`}
                type="button"
                role="tab"
                aria-selected={activeTab === section.id}
                aria-controls={`panel-${section.id}`}
                className={`${activeTab === section.id ? 'segment-active' : 'segment'} whitespace-nowrap`}
                onClick={() => setActiveTab(section.id)}
              >
                {section.title}
              </button>
            ))}
          </div>
          {user && (
            <Link to="/account?section=education" className="btn-ghost px-3 text-sm">
              <Settings size={16} aria-hidden="true" /> Education settings
            </Link>
          )}
        </div>

        {/* Content section */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Main content */}
          <div className="lg:col-span-2">
            <div className="card sm:p-8">
              {resourceSections.map((section) => (
                <div
                  key={section.id}
                  id={`panel-${section.id}`}
                  role="tabpanel"
                  aria-labelledby={`tab-${section.id}`}
                  className={activeTab === section.id ? 'block' : 'hidden'}
                >
                  <h2 className="mb-6 text-2xl font-bold">{section.title}</h2>
                  <div
                    className="edu-content max-w-none"
                    dangerouslySetInnerHTML={{ __html: section.content }}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Quick links */}
            <div className="card">
              <h3 className="mb-3 text-xl font-semibold">Quick Links</h3>
              <ul className="space-y-1">
                <li>
                  <Link to="/dashboard" className={quickLinkClass}>
                    <CheckCircle size={18} aria-hidden="true" />
                    <span>Start a Skin Analysis</span>
                  </Link>
                </li>
                <li>
                  <a href="#faq" className={quickLinkClass}>
                    <CheckCircle size={18} aria-hidden="true" />
                    <span>Frequently Asked Questions</span>
                  </a>
                </li>
                <li>
                  <a href="/Guide.pdf" download className={quickLinkClass}>
                    <Download size={18} aria-hidden="true" />
                    <span>Download Skin Check Guide</span>
                  </a>
                </li>
                <li>
                  <a href="https://disharc.org/doctors/" target="_blank" rel="noopener noreferrer" className={quickLinkClass}>
                    <ExternalLink size={18} aria-hidden="true" />
                    <span>Find a Dermatologist</span>
                  </a>
                </li>
              </ul>
            </div>

            {/* Resources */}
            <div className="card">
              <h3 className="mb-4 text-xl font-semibold">Additional Resources</h3>
              <ul className="space-y-4">
                {resources.map((r) => (
                  <li key={r.title} className="flex gap-3">
                    <span className="icon-bubble h-11 w-11 rounded-full bg-primary/10 text-primary">
                      <BookOpen size={18} aria-hidden="true" />
                    </span>
                    <div>
                      {r.download ? (
                        <a href={r.href} download className="font-semibold text-text hover:text-primary">
                          {r.title}
                        </a>
                      ) : (
                        <a href={r.href} target="_blank" rel="noopener noreferrer" className="font-semibold text-text hover:text-primary">
                          {r.title}
                        </a>
                      )}
                      <p className="mb-0 text-sm text-text-light">{r.text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* FAQ section */}
        <div id="faq" className="mt-16 scroll-mt-28">
          <div className="mb-8 text-center">
            <h2 className="mb-4 text-3xl font-bold">Frequently Asked Questions</h2>
            <p className="mx-auto mb-0 max-w-2xl text-text-light">
              Get answers to common questions about skin health and using SkinVision AI.
            </p>
          </div>

          <div className="card mx-auto max-w-3xl px-2 py-2 sm:px-4">
            {faqs.map((faq, index) => (
              <div key={index} className="border-b border-line last:border-b-0">
                <h3 className="mb-0 text-base">
                  <button
                    type="button"
                    id={`faq-q-${index}`}
                    aria-expanded={expandedFaq === index}
                    aria-controls={`faq-a-${index}`}
                    className="flex min-h-[56px] w-full items-center justify-between gap-4 rounded-xl px-3 py-4 text-left font-sans text-[1.02rem] font-semibold text-text"
                    onClick={() => toggleFaq(index)}
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      size={20}
                      aria-hidden="true"
                      className={`flex-shrink-0 text-primary transition-transform duration-300 ${expandedFaq === index ? 'rotate-180' : ''}`}
                    />
                  </button>
                </h3>
                <div
                  id={`faq-a-${index}`}
                  role="region"
                  aria-labelledby={`faq-q-${index}`}
                  hidden={expandedFaq !== index}
                  className="px-3 pb-5"
                >
                  <p className="mb-0 text-text-light">{faq.answer}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA section */}
        <div className="glass mt-16 rounded-[2rem] p-8 text-center sm:p-12">
          <h2 className="mb-4 text-2xl font-bold">Start Your Skin Health Journey Today</h2>
          <p className="mx-auto mb-6 max-w-2xl text-text-light">
            Regular skin checks are your first line of defense against skin cancer.
            Use SkinVision AI to help monitor your skin health.
          </p>
          <Link to="/dashboard" className="btn-primary px-8 py-3 text-base">
            Analyze Your Skin Now
          </Link>
        </div>
      </div>
    </div>
  );
};

export default Education;
