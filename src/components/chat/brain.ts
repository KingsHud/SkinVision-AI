// The chat assistant's "brain": a small, rule-based set of answers. It runs entirely in the browser,
// needs no API key and sends nothing anywhere. It gives general guidance only, never a diagnosis.
import type { HospitalHit } from './hospitals';

export type Action =
  | { kind: 'send'; text: string } // behaves as if the user typed it
  | { kind: 'locate' } // use the device location to find hospitals
  | { kind: 'cities' } // show the list of towns
  | { kind: 'city'; name: string } // find hospitals near a town
  | { kind: 'go'; to: string }; // open a page of this website

export interface QuickReply {
  label: string;
  action: Action;
}

export interface ChatLink {
  label: string;
  href: string;
  internal?: boolean;
}

export interface ChatMessage {
  id: string;
  from: 'bot' | 'user';
  text?: string; // paragraphs separated by blank lines
  bullets?: string[];
  hospitals?: HospitalHit[];
  links?: ChatLink[];
  quick?: QuickReply[];
  tone?: 'urgent' | 'support';
}

export type Intent =
  | 'crisis'
  | 'emergency'
  | 'urgent_signs'
  | 'worried'
  | 'hospital'
  | 'result'
  | 'abcde'
  | 'sun'
  | 'photo'
  | 'how_ai'
  | 'use_site'
  | 'general_skin'
  | 'diseases'
  | `disease:${string}`
  | 'greeting'
  | 'thanks'
  | 'bye'
  | 'fallback';

let counter = 0;
export const newId = () => `m${Date.now().toString(36)}${(counter++).toString(36)}`;

export const bot = (m: Omit<ChatMessage, 'id' | 'from'>): ChatMessage => ({ id: newId(), from: 'bot', ...m });

const normalise = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;

const hasAny = (t: string, words: string[]) => words.some((w) => t.includes(` ${w} `) || (w.includes(' ') && t.includes(w)));

const DISEASE_WORDS: Record<string, string[]> = {
  mel: ['melanoma', 'melanomas'],
  bcc: ['basal cell', 'bcc', 'basal'],
  scc: ['squamous', 'scc'],
  ak: ['actinic', 'solar keratosis', 'ak', 'akiec'],
  bkl: ['benign keratosis', 'seborrheic', 'seborrhoeic', 'keratosis', 'bkl', 'lentigo'],
  df: ['dermatofibroma', 'df'],
  nv: ['nevus', 'naevus', 'nevi', 'melanocytic', 'nv'],
  vasc: ['vascular', 'angioma', 'haemangioma', 'hemangioma', 'cherry angioma', 'vasc'],
};

/** Works out what the person is asking about. Safety topics are checked first. */
export const detectIntent = (raw: string): Intent => {
  const t = normalise(raw);

  if (hasAny(t, ['suicide', 'kill myself', 'end my life', 'want to die', 'self harm', 'hurt myself', 'harm myself', 'no reason to live', 'better off dead']))
    return 'crisis';
  if (hasAny(t, ['cant breathe', 'can not breathe', 'cannot breathe', 'trouble breathing', 'difficulty breathing', 'swollen lips', 'swollen tongue', 'face swelling', 'throat swelling', 'anaphylaxis', 'wont stop bleeding', 'heavy bleeding', 'emergency', 'unconscious', 'fainted', 'skin peeling off', 'blisters all over']))
    return 'emergency';
  if (hasAny(t, ['bleeding', 'bleeds', 'growing fast', 'grew quickly', 'getting bigger', 'painful', 'ulcer', 'open sore', 'wont heal', 'not healing', 'doesnt heal', 'oozing', 'changed colour', 'changed color', 'changing']))
    return 'urgent_signs';
  if (hasAny(t, ['worried', 'scared', 'afraid', 'anxious', 'nervous', 'panic', 'frightened', 'stress', 'stressed', 'fear', 'upset', 'tension']))
    return 'worried';
  if (hasAny(t, ['hospital', 'hospitals', 'clinic', 'clinics', 'dermatologist', 'dermatologists', 'skin doctor', 'skin specialist', 'specialist', 'near me', 'nearest', 'nearby', 'appointment', 'where can i go', 'where should i go', 'see a doctor', 'doctor']))
    return 'hospital';
  if (hasAny(t, ['my result', 'my results', 'last result', 'latest result', 'my analysis', 'last analysis', 'my report', 'explain', 'what next', 'next step', 'next steps', 'what should i do', 'what do i do', 'high risk', 'medium risk', 'low risk', 'risk score', 'my scan', 'my photo result']))
    return 'result';
  if (hasAny(t, ['abcde', 'dangerous', 'warning sign', 'warning signs', 'is my mole', 'check my mole', 'check a mole', 'self exam', 'self check', 'ugly duckling', 'how do i know', 'signs of skin cancer', 'skin cancer signs', 'cancerous']))
    return 'abcde';
  if (hasAny(t, ['sun', 'sunscreen', 'sunblock', 'spf', 'uv', 'tan', 'tanning', 'sunburn', 'prevent', 'prevention', 'protect', 'protection']))
    return 'sun';
  if (hasAny(t, ['photo', 'picture', 'image', 'camera', 'upload', 'not a valid', 'invalid', 'blurry', 'take a good']))
    return 'photo';
  if (hasAny(t, ['how does it work', 'how accurate', 'accuracy', 'accurate', 'ai', 'model', 'trained', 'reliable', 'trust', 'diagnosis', 'diagnose']))
    return 'how_ai';
  if (hasAny(t, ['8 conditions', 'eight conditions', '8 skin', 'eight skin', 'all diseases', 'which diseases', 'what diseases', 'types', 'conditions', 'classes']))
    return 'diseases';
  for (const [code, words] of Object.entries(DISEASE_WORDS)) {
    if (hasAny(t, words)) return `disease:${code}`;
  }
  if (hasAny(t, ['mole', 'moles', 'spot', 'spots', 'freckle', 'birthmark']))
    return 'abcde';
  if (hasAny(t, ['rash', 'itch', 'itchy', 'itching', 'acne', 'pimple', 'pimples', 'eczema', 'psoriasis', 'fungal', 'fungus', 'ringworm', 'dadd', 'scabies', 'allergy', 'hives', 'dry skin', 'hair', 'nail', 'nails', 'wart', 'warts', 'vitiligo', 'pigmentation', 'dandruff']))
    return 'general_skin';
  if (hasAny(t, ['how to use', 'how do i use', 'use this', 'use the site', 'use the website', 'history', 'dashboard', 'account', 'login', 'log in', 'sign up', 'register']))
    return 'use_site';
  if (hasAny(t, ['thank', 'thanks', 'thank you', 'dhanyabad', 'dhanyavad', 'ok thanks']))
    return 'thanks';
  if (hasAny(t, ['bye', 'goodbye', 'see you', 'good night']))
    return 'bye';
  if (hasAny(t, ['hi', 'hello', 'hey', 'namaste', 'namaskar', 'good morning', 'good afternoon', 'good evening', 'help', 'start', 'menu']))
    return 'greeting';
  return 'fallback';
};

export const MAIN_MENU: QuickReply[] = [
  { label: 'Explain my last result', action: { kind: 'send', text: 'Explain my last result' } },
  { label: 'Find a skin hospital near me', action: { kind: 'send', text: 'Find a skin hospital near me' } },
  { label: 'Is my mole dangerous?', action: { kind: 'send', text: 'Is my mole dangerous?' } },
  { label: 'How do I take a good photo?', action: { kind: 'send', text: 'How do I take a good photo?' } },
  { label: 'Sun protection tips', action: { kind: 'send', text: 'Sun protection tips' } },
  { label: 'The 8 skin conditions', action: { kind: 'send', text: 'What are the 8 skin conditions?' } },
];

const FIND_HOSPITAL: QuickReply = { label: 'Find a skin hospital near me', action: { kind: 'send', text: 'Find a skin hospital near me' } };

export const DISEASES: Record<string, { name: string; type: string; about: string; todo: string }> = {
  mel: {
    name: 'Melanoma',
    type: 'skin cancer',
    about:
      'Melanoma is the most serious of the common skin cancers. It starts in the cells that give skin its colour and can spread to other parts of the body if it is not treated. Found early, it is usually treatable with a small operation.',
    todo: 'See a dermatologist soon, ideally within 2 weeks, if a spot is new, changing, or looks different from your other moles.',
  },
  bcc: {
    name: 'Basal cell carcinoma',
    type: 'skin cancer',
    about:
      'Basal cell carcinoma is the most common skin cancer. It grows slowly and rarely spreads, but it can damage the skin around it. It often looks like a pearly or shiny bump, or a sore that keeps coming back or does not heal.',
    todo: 'Book a dermatologist appointment. Treatment is usually simple and works well when started early.',
  },
  scc: {
    name: 'Squamous cell carcinoma',
    type: 'skin cancer',
    about:
      'Squamous cell carcinoma is a common skin cancer, often a rough, scaly or crusted patch, or a firm bump, on skin that gets a lot of sun. It can spread if it is not treated.',
    todo: 'See a dermatologist soon, especially if it is growing, painful or bleeding.',
  },
  ak: {
    name: 'Actinic keratosis',
    type: 'pre-cancerous',
    about:
      'Actinic keratosis is a rough, dry, scaly patch caused by years of sun on the face, scalp, ears, arms or hands. It is not cancer, but a small share can turn into squamous cell carcinoma.',
    todo: 'Show it to a doctor. It is usually easy to treat, for example by freezing or with a cream.',
  },
  bkl: {
    name: 'Benign keratosis',
    type: 'harmless',
    about:
      'Benign keratoses, such as seborrheic keratosis, are common harmless growths that become more frequent with age. They are often brown and look waxy or "stuck on" to the skin.',
    todo: 'No treatment is needed unless it is irritated. Because they can look like melanoma, see a doctor if you are not sure.',
  },
  df: {
    name: 'Dermatofibroma',
    type: 'harmless',
    about:
      'A dermatofibroma is a small, firm, harmless bump, often on the legs. It may appear after a small injury or insect bite and usually dimples inwards when you pinch it.',
    todo: 'Usually no treatment is needed. See a doctor if it grows, changes or bothers you.',
  },
  nv: {
    name: 'Melanocytic nevus (common mole)',
    type: 'harmless',
    about:
      'A melanocytic nevus is an ordinary mole. Most people have several, and almost all are harmless.',
    todo: 'Check your moles once a month with the ABCDE signs. A new or changing mole in an adult should be checked by a doctor.',
  },
  vasc: {
    name: 'Vascular lesion',
    type: 'harmless',
    about:
      'Vascular lesions, such as cherry angiomas, are made of small blood vessels. They are usually red or purple and harmless.',
    todo: 'See a doctor if one bleeds often, grows quickly, or appears suddenly with others.',
  },
};

/** Fixed answers. Answers that need data (hospitals, saved results) are built in the chat component. */
export const answer = (intent: Intent, opts: { loggedIn: boolean; name?: string }): ChatMessage[] => {
  const first = opts.name?.split(' ')[0];
  switch (intent) {
    case 'crisis':
      return [
        bot({
          tone: 'support',
          text:
            "I'm really sorry you're feeling this way. You don't have to face it alone.\n\nIn Nepal you can call the National Suicide Prevention Helpline on 1166 to talk to a counsellor. If you are in danger right now, call 102 for an ambulance or 100 for the police, or go to the nearest hospital emergency department.\n\nIf you can, please also reach out to someone you trust and let them know how you're feeling.",
          links: [
            { label: 'Call 1166', href: 'tel:1166' },
            { label: 'Call 102 (ambulance)', href: 'tel:102' },
          ],
        }),
      ];
    case 'emergency':
      return [
        bot({
          tone: 'urgent',
          text:
            'This sounds like it could be an emergency. Call 102 for an ambulance or go to the nearest hospital emergency department now.\n\nGet urgent help for trouble breathing, swelling of the face, lips or tongue, bleeding that will not stop, a fast-spreading painful red rash with fever, or blistering and peeling skin over large areas.',
          links: [{ label: 'Call 102 (ambulance)', href: 'tel:102' }],
          quick: [FIND_HOSPITAL],
        }),
      ];
    case 'urgent_signs':
      return [
        bot({
          tone: 'urgent',
          text:
            'A spot that bleeds without being injured, grows quickly, hurts, changes colour or shape, or is a sore that has not healed in a few weeks should be seen by a doctor soon, ideally within 2 weeks.\n\nTill then, keep it clean and covered if it bleeds, and don\'t pick, scratch or try to remove it yourself.',
          quick: [FIND_HOSPITAL, { label: 'Is my mole dangerous?', action: { kind: 'send', text: 'Is my mole dangerous?' } }],
        }),
      ];
    case 'worried':
      return [
        bot({
          tone: 'support',
          text:
            "It's completely normal to feel worried about a skin spot. A result from this website is not a diagnosis, and most spots that people check turn out to be harmless.\n\nThe best way to stop the worry is to have a dermatologist look at it. Even when a spot is a skin cancer, it is usually very treatable when found early. I can help you find a hospital near you.",
          quick: [FIND_HOSPITAL, { label: 'Explain my last result', action: { kind: 'send', text: 'Explain my last result' } }],
        }),
      ];
    case 'abcde':
      return [
        bot({
          text: 'Look for these warning signs in a mole or spot (the ABCDE rule):',
          bullets: [
            'A, Asymmetry: one half does not match the other.',
            'B, Border: the edge is ragged, notched or blurred.',
            'C, Colour: several colours or uneven shades of brown, black, red, white or blue.',
            'D, Diameter: bigger than about 6 mm (a pencil eraser), though melanomas can be smaller.',
            'E, Evolving: it is changing in size, shape or colour, or starts to itch, crust or bleed.',
            'The "ugly duckling": a spot that looks different from all your other moles.',
          ],
          quick: [
            FIND_HOSPITAL,
            { label: 'Analyse a photo', action: { kind: 'go', to: opts.loggedIn ? '/dashboard' : '/predict' } },
          ],
        }),
        bot({ text: 'If you notice any of these, show the spot to a doctor. This website can help you keep track, but it cannot replace an examination.' }),
      ];
    case 'sun':
      return [
        bot({
          text: 'Simple ways to protect your skin:',
          bullets: [
            'Use a broad-spectrum sunscreen of SPF 30 or more every day, even when it is cloudy.',
            'Reapply every 2 hours, and after swimming or sweating.',
            'Stay in the shade between 10 am and 4 pm, when the sun is strongest.',
            'Wear a wide-brimmed hat, sunglasses and clothing that covers your arms and legs.',
            'Take extra care at high altitude, for example when trekking, where the sun is stronger.',
            'Avoid tanning beds.',
            'Check your skin once a month for new or changing spots.',
          ],
        }),
      ];
    case 'photo':
      return [
        bot({
          text: 'For the best result, the photo should be:',
          bullets: [
            'A close-up of one skin spot, filling most of the picture, with a little normal skin around it.',
            'Sharp and in focus. Tap the spot on your phone screen to focus before taking it.',
            'In good, even light, such as daylight near a window. Avoid flash glare and strong shadows.',
            'Without filters, make-up or cream on the spot.',
          ],
        }),
        bot({
          text:
            'If you see "Not a valid image", the website could not recognise the picture as a close-up of skin. Screenshots, objects, animals and photos of a whole person are rejected. Try again with a closer photo of the spot.',
          quick: [{ label: 'Analyse a photo', action: { kind: 'go', to: opts.loggedIn ? '/dashboard' : '/predict' } }],
        }),
      ];
    case 'how_ai':
      return [
        bot({
          text:
            'The website uses a convolutional neural network (EfficientNetB0) trained on about 17,700 dermatoscope photos from the ISIC 2019 dataset, covering 8 kinds of skin spot. On photos it had not seen before, it named the right kind about 65% of the time.\n\nThat makes it a screening aid, not a diagnosis. It can miss skin cancers and can raise false alarms, and it was trained on close-up dermatoscope photos rather than phone photos. Always let a doctor check a spot that worries you.',
          quick: [{ label: 'The 8 skin conditions', action: { kind: 'send', text: 'What are the 8 skin conditions?' } }],
        }),
      ];
    case 'diseases':
      return [
        bot({
          text: 'The website recognises these 8 kinds of skin spot. Tap one to learn more:',
          quick: Object.entries(DISEASES).map(([code, d]) => ({
            label: `${d.name.replace(' (common mole)', '')} (${d.type})`,
            action: { kind: 'send', text: `What is ${code === 'nv' ? 'a melanocytic nevus' : d.name.toLowerCase()}?` },
          })),
        }),
      ];
    case 'general_skin':
      return [
        bot({
          text:
            "This website's model only recognises spots and growths on the skin (8 kinds). It was not trained on rashes, acne, eczema, fungal infections, hair or nail problems, so it can't give a result for those.\n\nA dermatologist can help with all of them. Avoid using steroid creams, including mixed creams sold for itching or fungal infections, unless a doctor has prescribed them, because they can make some skin infections worse.",
          quick: [FIND_HOSPITAL],
        }),
      ];
    case 'use_site':
      return [
        bot({
          text: 'How to use SkinVision AI:',
          bullets: [
            'Log in and open the Dashboard (guests can use the Predict page).',
            'Add a close-up photo of the skin spot and press Analyze Image.',
            'Read the result, then open View Detailed Results to see all 8 conditions and download a PDF report.',
            'Your past results are in Account, then Prediction history.',
          ],
          links: [
            { label: 'Open Dashboard', href: '/dashboard', internal: true },
            { label: 'Prediction history', href: '/account?section=history', internal: true },
          ],
        }),
      ];
    case 'thanks':
      return [bot({ text: "You're welcome! Is there anything else I can help with?", quick: MAIN_MENU.slice(0, 3) })];
    case 'bye':
      return [bot({ text: 'Take care of your skin! Come back any time you have a question.' })];
    case 'greeting':
      return [
        bot({
          text: `Namaste${first ? `, ${first}` : ''}! I'm the SkinVision assistant. I can explain your results, suggest what to do next, give skin-care advice and find skin hospitals near you.\n\nI'm not a doctor, so for anything serious please see one. What would you like to do?`,
          quick: MAIN_MENU,
        }),
      ];
    default: {
      if (intent.startsWith('disease:')) {
        const d = DISEASES[intent.slice('disease:'.length)];
        if (d) {
          return [
            bot({
              text: `${d.name} (${d.type})\n\n${d.about}\n\nWhat to do: ${d.todo}`,
              quick: [FIND_HOSPITAL, { label: 'The other conditions', action: { kind: 'send', text: 'What are the 8 skin conditions?' } }],
            }),
          ];
        }
      }
      return [
        bot({
          text:
            "Sorry, I didn't quite get that. I'm a simple assistant and understand short questions about skin spots, your results, sun protection and finding a skin hospital. Try one of these:",
          quick: MAIN_MENU,
        }),
      ];
    }
  }
};

/** Advice after an analysis, by risk level. */
export const nextStepsFor = (risk: string): string[] => {
  if (risk === 'high')
    return [
      'Book an appointment with a dermatologist within the next 2 weeks.',
      'Take your result with you: open the result and press Download Report.',
      "Don't pick, scratch, shave or treat the spot at home.",
      'Protect it from the sun until it has been checked.',
    ];
  if (risk === 'medium')
    return [
      'Show the spot to a doctor or dermatologist in the next few weeks.',
      'Take a new photo in 2 to 4 weeks and compare the two.',
      'See a doctor sooner if it bleeds, hurts or changes quickly.',
      'Use sunscreen and keep it out of strong sun.',
    ];
  return [
    'Keep an eye on the spot and check your skin once a month with the ABCDE signs.',
    'Take a new photo if it changes in size, shape or colour, and see a doctor if it does.',
    'Use sunscreen of SPF 30 or more outdoors.',
    'If you have many moles or skin cancer runs in your family, ask a dermatologist about a yearly skin check.',
  ];
};
