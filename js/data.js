/* =====================================================================
   NeverSick – ALL demo data in one place
   ---------------------------------------------------------------------
   Edit the texts and lists here to change what the demos say.
   No real AI is used: the demos just follow these lists and rules.
   Everything stays in the browser. Nothing is sent anywhere.
   ===================================================================== */

window.NS = window.NS || {};

/* ---------- Opening hours (used to generate free slots) -------------
   Key = weekday number (0 = Sunday, 1 = Monday … 6 = Saturday)
   Times as [start hour, end hour]. Missing day = closed.           */
NS.openingHours = {
  1: [8, 18],
  2: [8, 18],
  3: [8, 13],
  4: [8, 19],
  5: [8, 14]
};

/* ---------- Doctors (all fictional) --------------------------------
   days = weekdays the doctor works                                  */
NS.doctors = [
  { id: 'ls', name: 'Dr. Lena Sommerfeld', focus: 'General medicine', days: [1, 2, 4, 5] },
  { id: 'ah', name: 'Dr. Amir Haddad',     focus: 'Long-term conditions', days: [1, 3, 4] },
  { id: 'sm', name: 'Dr. Sofia Marquardt', focus: 'Check-ups & families', days: [2, 3, 4, 5] },
  { id: 'tb', name: 'Dr. Tomás Brenner',   focus: 'Vaccinations & travel', days: [1, 2, 3, 5] }
];

/* ---------- Days the practice is closed --------------------------------
   Berlin public holidays plus Christmas Eve and New Year's Eve.
   Format "MM-DD", repeats every year. Holidays that move each year
   (Easter, Pentecost …) would need to be added per year.              */
NS.holidays = ['01-01', '03-08', '05-01', '10-03', '12-24', '12-25', '12-26', '12-31'];

/* ---------- Insurance types (asked by the booking assistant) ---------
   sees = which slot types this patient can book (see NS.slotDB below)  */
NS.insurance = [
  { id: 'gkv', label: 'Statutory insurance', sub: 'gesetzlich versichert (GKV)', sees: ['free'] },
  { id: 'pkv', label: 'Private insurance', sub: 'privat versichert (PKV) or self-paying', sees: ['free', 'private'] }
];

/* ---------- "Database" of appointment slots (hardcoded) -------------
   A real practice would load this from its scheduling software.
   Here it is a WEEKLY TEMPLATE: the same pattern repeats every week,
   so the demo always shows dates in the near future.

   NS.slotDB[doctorId][weekday] = lists of start times:
     free    = bookable by everyone
     private = reserved for privately insured / self-paying patients
     busy    = already booked (shown crossed out)
   Weekday: 1 = Monday … 5 = Friday. Times must lie within opening hours.
   To change availability, just move times between the lists.           */
NS.slotDB = {
  ls: { // Dr. Lena Sommerfeld – Mon, Tue, Thu, Fri
    1: { free: ['11:30', '16:00'],          private: ['08:30', '10:00', '14:30'], busy: ['08:00', '09:00', '09:30', '10:30', '11:00', '15:00', '17:00'] },
    2: { free: ['09:30'],                   private: ['08:00', '11:00', '15:30'], busy: ['08:30', '09:00', '10:00', '10:30', '14:00', '16:00', '17:00'] },
    4: { free: ['13:30', '18:00'],          private: ['08:30', '10:30', '16:30'], busy: ['08:00', '09:00', '09:30', '11:00', '14:00', '15:00', '17:00'] },
    5: { free: ['12:30'],                   private: ['08:00', '10:00'],          busy: ['08:30', '09:00', '09:30', '11:00', '11:30', '13:00'] }
  },
  ah: { // Dr. Amir Haddad – Mon, Wed, Thu
    1: { free: ['14:00'],                   private: ['08:00', '09:30', '16:30'], busy: ['08:30', '09:00', '10:00', '11:00', '15:00', '15:30'] },
    3: { free: ['11:30'],                   private: ['08:30', '10:00'],          busy: ['08:00', '09:00', '09:30', '10:30', '11:00', '12:00'] },
    4: { free: ['17:30'],                   private: ['09:00', '11:00', '15:00'], busy: ['08:00', '08:30', '10:00', '10:30', '14:00', '16:00', '18:00'] }
  },
  sm: { // Dr. Sofia Marquardt – Tue, Wed, Thu, Fri
    2: { free: ['10:30', '16:30'],          private: ['08:30', '14:00'],          busy: ['08:00', '09:00', '09:30', '11:00', '15:00', '17:00'] },
    3: { free: ['09:00'],                   private: ['08:00', '11:30'],          busy: ['08:30', '10:00', '10:30', '11:00', '12:00'] },
    4: { free: ['15:30'],                   private: ['08:00', '10:00', '17:00'], busy: ['09:00', '09:30', '11:00', '14:00', '14:30', '16:00'] },
    5: { free: ['11:00'],                   private: ['08:30', '12:30'],          busy: ['08:00', '09:00', '09:30', '10:00', '13:00'] }
  },
  tb: { // Dr. Tomás Brenner – Mon, Tue, Wed, Fri
    1: { free: ['15:30'],                   private: ['08:00', '10:30', '17:00'], busy: ['08:30', '09:00', '09:30', '11:00', '14:00', '16:00'] },
    2: { free: ['12:00', '17:30'],          private: ['09:00', '14:30'],          busy: ['08:00', '08:30', '10:00', '11:00', '15:00', '16:00'] },
    3: { free: ['10:30'],                   private: ['08:00', '12:00'],          busy: ['08:30', '09:00', '09:30', '11:00'] },
    5: { free: ['09:30'],                   private: ['08:00', '11:30'],          busy: ['08:30', '10:00', '10:30', '12:00', '13:00'] }
  }
};

/* ---------- Appointment reasons for the booking assistant ----------
   minutes = length of the appointment
   doctors = which doctors offer it ('all' = everyone)
   note    = optional extra message from the assistant
   video   = true if a video consultation is possible
   redirect = if set, no appointment is needed (assistant explains)  */
NS.reasons = [
  { id: 'acute',   label: 'Consultation', hint: 'feeling unwell: cold, pain, infection…', minutes: 15, doctors: 'all',
    note: 'If your symptoms are severe or getting worse quickly, please try our symptom check first. In an emergency, call 112.' },
  { id: 'checkup', label: 'Health check-up', hint: 'prevention, blood test', minutes: 30, doctors: ['ls', 'sm'] },
  { id: 'vaccine', label: 'Vaccination', hint: 'flu, travel, tetanus…', minutes: 15, doctors: ['tb', 'sm'],
    note: 'Please bring your vaccination record if you have one.' },
  { id: 'chronic', label: 'Follow-up for a long-term condition', hint: 'blood pressure, diabetes…', minutes: 20, doctors: ['ah', 'ls'], video: true },
  { id: 'sicknote', label: 'Sick note', hint: 'short consultation', minutes: 10, doctors: 'all', video: true,
    note: 'A sick note needs a short consultation with a doctor. It will be sent digitally to your health insurer.' },
  { id: 'prescription', label: 'Repeat prescription', hint: 'regular medication', redirect:
    'Good news: you don\'t need an appointment for a repeat prescription. Just ask our support chat or phone assistant. A doctor checks the request and the e-prescription is usually ready the next working day.' }
];

/* ---------- FAQ knowledge base for the support chatbot -------------
   keywords: words that trigger this answer (lower case)
   answer:   what the assistant replies (simple HTML allowed)
   follow:   suggested next questions (must match another "q")       */
NS.faq = [
  { q: 'What are your opening hours?',
    keywords: ['opening', 'hours', 'open', 'closed', 'when', 'time', 'saturday', 'sunday', 'weekend', 'holiday'],
    answer: '<p>Our opening hours:</p><ul><li>Mon & Tue: 08:00–18:00</li><li>Wed: 08:00–13:00</li><li>Thu: 08:00–19:00</li><li>Fri: 08:00–14:00</li></ul><p>Closed on weekends and public holidays. I\'m available 24/7.</p>',
    follow: ['What do I do when you are closed?', 'How do I book an appointment?'] },

  { q: 'How do I order a repeat prescription?',
    keywords: ['prescription', 'repeat', 'medication', 'medicine', 'pills', 'refill', 'e-prescription', 'rezept'],
    answer: '<p>You can order a repeat prescription right here, any time. A doctor checks every request.</p><p>The e-prescription is usually ready on your health insurance card or in the e-prescription app on the <strong>next working day</strong>. Then just go to any pharmacy.</p><p><em>(In this demo no real request is sent.)</em></p>',
    follow: ['Do I need to come in for a prescription?', 'What are your opening hours?'] },

  { q: 'Do I need to come in for a prescription?',
    keywords: ['come in', 'visit', 'without'],
    answer: '<p>For your regular medication, usually not. If we haven\'t seen you for a while (about 3 months or more) or something has changed, your doctor may ask for a short consultation, in person or by video.</p>',
    follow: ['How do I book an appointment?'] },

  { q: 'How do I get a sick note?',
    keywords: ['sick note', 'sick', 'note', 'certificate', 'incapacity', 'work', 'employer', 'au', 'krankschreibung'],
    answer: '<p>A sick note needs a short consultation with a doctor: in person, by video or, if you\'re already our patient, by phone.</p><p>The certificate is sent <strong>digitally to your health insurer</strong>. Your employer retrieves it from there, so you don\'t need to send paper.</p>',
    follow: ['How do I book an appointment?', 'Do you offer video consultations?'] },

  { q: 'How do I book an appointment?',
    keywords: ['book', 'appointment', 'slot', 'termin', 'schedule', 'see a doctor', 'reserve'],
    answer: '<p>The easiest way is our <a href="#booking" data-open-tab="booking">booking assistant</a>. It takes less than a minute. You can also call us, and our AI phone assistant answers straight away.</p>',
    follow: ['Can I get an appointment today?', 'How do I cancel an appointment?'] },

  { q: 'Can I get an appointment today?',
    keywords: ['today', 'same day', 'urgent', 'asap', 'quickly', 'soon'],
    answer: '<p>Yes, we keep same-day slots free for urgent cases. The <a href="#triage" data-open-tab="triage">symptom check</a> helps show how urgent it is. We also have open consultation hours Mon–Fri, 08:00–10:00, no appointment needed.</p><p>In a life-threatening emergency, always call <strong>112</strong>.</p>',
    follow: ['What do I do when you are closed?'] },

  { q: 'How do I cancel an appointment?',
    keywords: ['cancel', 'change', 'move', 'reschedule', 'postpone'],
    answer: '<p>Use the link in your confirmation, tell me here, or call us. Please cancel at least <strong>24 hours</strong> before, so another patient can have the slot.</p>',
    follow: ['How do I book an appointment?'] },

  { q: 'Do I need a referral to see a specialist?',
    keywords: ['referral', 'specialist', 'überweisung', 'cardiologist', 'dermatologist', 'orthopedic', 'orthopaedic'],
    answer: '<p>For many specialists a referral from your family doctor is recommended, and for some, such as radiology, it is required. We write the referral with a short summary and help with urgent appointments.</p>',
    follow: ['How do I book an appointment?'] },

  { q: 'Are you accepting new patients?',
    keywords: ['new patient', 'new', 'register', 'join', 'first time', 'first visit'],
    answer: '<p>Yes, we welcome new patients with statutory or private health insurance. For your first visit please bring your <strong>health insurance card</strong>, your vaccination record and a list of your current medication.</p>',
    follow: ['How do I book an appointment?', 'Where are you located?'] },

  { q: 'Do you offer video consultations?',
    keywords: ['video', 'online', 'remote', 'telemedicine', 'call'],
    answer: '<p>Yes, for follow-ups, test results and sick notes for patients we already know. Your doctor decides whether a video consultation is suitable.</p>',
    follow: ['How do I book an appointment?'] },

  { q: 'Where are you located?',
    keywords: ['where', 'address', 'location', 'directions', 'find', 'parking', 'transport', 'wheelchair', 'accessible'],
    answer: '<p>NeverSick, Musterstraße 12, 2nd floor, 10115 Berlin-Mitte <em>(fictional address)</em>. Step-free entrance and a lift. More on our <a href="contact.html">contact page</a>.</p>',
    follow: ['What are your opening hours?'] },

  { q: 'What do I do when you are closed?',
    keywords: ['closed', 'night', 'evening', 'after hours', 'out of hours', '116117', '116 117', 'on-call'],
    answer: '<p>For urgent but not life-threatening problems, call the medical on-call service on <strong>116 117</strong> (free, 24/7).</p><p>In a life-threatening emergency, call <strong>112</strong> immediately.</p>',
    follow: ['Can I get an appointment today?'] },

  { q: 'Am I talking to a real person?',
    keywords: ['human', 'person', 'real', 'robot', 'bot', 'ai', 'staff', 'talk to someone'],
    answer: '<p>No, I\'m Nova, NeverSick\'s AI assistant. During opening hours you can always ask to speak to a member of our team, and I\'ll arrange a callback.</p><p><em>In this demo, I simply answer from a fixed list of questions.</em></p>',
    follow: ['What happens to my data?'] },

  { q: 'What happens to my data?',
    keywords: ['data', 'privacy', 'gdpr', 'dsgvo', 'stored', 'safe', 'secure'],
    answer: '<p>In a real practice, all data would be processed in line with the GDPR on servers in the EU and only used for your care.</p><p><strong>In this demo nothing is stored or sent at all.</strong> Everything happens in your browser.</p>',
    follow: ['Am I talking to a real person?'] }
];

/* Words that make the support chatbot show emergency information right away */
NS.emergencyWords = [
  'chest pain', 'chest pressure', 'heart attack', 'can\'t breathe', 'cannot breathe', 'not breathing', 'difficulty breathing',
  'unconscious', 'passed out', 'fainted', 'stroke', 'heavy bleeding', 'bleeding heavily', 'seizure',
  'suicide', 'kill myself', 'harm myself', 'overdose', 'allergic reaction', 'anaphylaxis', 'emergency'
];

/* Words that suggest a medical question. The chatbot then explains that it
   can't give medical advice and offers the symptom check or an appointment. */
NS.symptomWords = [
  'pain', 'hurts', 'ache', 'fever', 'cough', 'headache', 'rash', 'symptom', 'sore', 'dizzy', 'vomit',
  'diarrh', 'infection', 'swollen', 'itch', 'cold', 'flu', 'sick', 'nausea', 'what should i take', 'is it serious'
];

/* ---------- Triage questions --------------------------------------
   The logic is in triage.js. Here you can change the wording.
   IMPORTANT: the demo never names an illness. It only sorts by urgency. */
NS.triage = {
  redFlags: [
    'Chest pain or pressure in the chest',
    'Severe difficulty breathing',
    'Sudden weakness or numbness of the face, arm or leg, or trouble speaking',
    'Fainting, confusion or being hard to wake',
    'Heavy bleeding that won\'t stop',
    'Swelling of the face or throat after an allergy trigger',
    'Thoughts of harming yourself'
  ],
  questions: [
    { id: 'feel', text: 'How unwell do you feel right now?',
      options: [
        { value: 'mild',     label: 'A bit unwell', sub: 'I can manage my day normally' },
        { value: 'moderate', label: 'Quite unwell', sub: 'It makes my day harder' },
        { value: 'severe',   label: 'Very unwell',  sub: 'I can hardly do anything' }
      ] },
    { id: 'worse', text: 'Are your symptoms getting worse quickly, or do you have a high fever (over 39.5 °C)?',
      options: [
        { value: 'yes', label: 'Yes' },
        { value: 'no',  label: 'No' },
        { value: 'unsure', label: 'I\'m not sure' }
      ] },
    { id: 'duration', text: 'How long have you had these symptoms?',
      options: [
        { value: 'short',  label: 'Less than 3 days' },
        { value: 'medium', label: '3 to 7 days' },
        { value: 'long',   label: 'More than a week' }
      ] },
    { id: 'risk', text: 'Does any of this apply to you?',
      hint: '75 or older · pregnant · a serious long-term illness (e.g. heart, lung, kidney disease, diabetes) · a weakened immune system',
      options: [
        { value: 'yes', label: 'Yes, at least one' },
        { value: 'no',  label: 'No' }
      ] }
  ]
};

/* ---------- Phone assistant: sample call script -------------------
   who: 'agent' (AI) or 'caller'
   action: optional number (or list of numbers) of the background
           step(s) in phoneActions that light up with this line
   flag (in phoneActions): true = shown in amber (a safety check)    */
NS.phoneActions = [
  { title: 'Call answered instantly', text: 'No waiting on hold. The AI says it is an AI.' },
  { title: 'Request understood', text: 'Intent: "new appointment", topic: sore throat + fever.' },
  { title: 'Safety check (red flags)', text: 'Asks about breathing problems and other warning signs. None found.', flag: true },
  { title: 'Urgency sorted', text: 'Result: see a doctor soon (within 24 h), not an emergency.' },
  { title: 'Calendar checked', text: 'Finds a free 15-minute slot for an acute visit tomorrow morning.' },
  { title: 'Appointment booked', text: 'Booked with Dr. Sofia Marquardt and noted for the doctor.' },
  { title: 'Confirmation sent', text: 'SMS confirmation with the date, the address and what to do if it gets worse.' }
];

NS.phoneScript = [
  { who: 'agent',  text: 'Hello, you\'re through to NeverSick family practice. I\'m Nova, the practice\'s AI assistant. How can I help you today?', action: 0 },
  { who: 'caller', text: 'Hi, um, I\'d like to see a doctor. I\'ve had a really sore throat and a fever since Sunday.' },
  { who: 'agent',  text: 'I\'m sorry to hear that. I\'ll help you find an appointment. First, a few quick safety questions: do you have any difficulty breathing or swallowing saliva, or any chest pain?', action: 1 },
  { who: 'caller', text: 'No, nothing like that. It just hurts and I feel exhausted.' },
  { who: 'agent',  text: 'Thank you. How high was your temperature, and is it getting worse?', action: 2 },
  { who: 'caller', text: 'About 38.5. It\'s pretty much the same as yesterday.' },
  { who: 'agent',  text: 'Okay. It sounds like you should be seen by a doctor soon, but it\'s not an emergency. I have a free slot tomorrow, Wednesday, at 8:45 with Dr. Sofia Marquardt. Would that suit you?', action: [3, 4] },
  { who: 'caller', text: 'Tomorrow at 8:45 is perfect.' },
  { who: 'agent',  text: 'Great, I\'ve booked it for you. Please bring your health insurance card. I\'ve noted your symptoms for the doctor, so you won\'t need to explain everything again.', action: 5 },
  { who: 'caller', text: 'Oh, that\'s handy. Thanks!' },
  { who: 'agent',  text: 'You\'re welcome. You\'ll get a text message with the details. If you get breathing problems or feel much worse tonight, call 116 117, or 112 in an emergency. Is there anything else I can help with?', action: 6 },
  { who: 'caller', text: 'No, that\'s all. Bye!' },
  { who: 'agent',  text: 'Get well soon. Goodbye!' }
];
