/* =====================================================================
   NeverSick – First-level support chatbot demo
   ---------------------------------------------------------------------
   How it "understands" questions (no real AI):
     1. Emergency words  → shows 112 / 116 117 immediately
     2. FAQ keywords     → the FAQ entry with the most matching words wins
     3. Symptom words    → explains it can't give medical advice
     4. Nothing found    → says so honestly and suggests topics
   All answers come from NS.faq in data.js.
   ===================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('support-chat');
  if (!root) return;

  const chat = new NS.Chat(root);
  const form = root.querySelector('.chat__form');
  const input = form.querySelector('input');

  const popular = [
    'What are your opening hours?',
    'How do I order a repeat prescription?',
    'How do I get a sick note?',
    'Can I get an appointment today?',
    'Am I talking to a real person?'
  ];

  const has = (text, words) => words.some((w) => text.includes(w));
  // Word-start match, so "ache" doesn't match "reached" and "flu" doesn't match "influence"
  const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hasWord = (text, words) => words.some((w) => new RegExp('\\b' + reEscape(w) + (w.length < 5 ? '\\b' : '')).test(text));

  /* Find the best FAQ entry for a question */
  function bestMatch(text) {
    let best = null;
    let bestScore = 0;
    for (const item of NS.faq) {
      if (item.q.toLowerCase() === text) return item; // clicked suggestion
      let score = 0;
      for (const k of item.keywords) {
        // match whole words only for short keywords like "ai" or "au"
        const hit = k.length <= 3 ? new RegExp('\\b' + k + '\\b').test(text) : text.includes(k);
        if (hit) score += k.includes(' ') ? 2 : 1; // phrases count double
      }
      if (score > bestScore) { best = item; bestScore = score; }
    }
    return best;
  }

  function suggest(list) {
    chat.choices(list.map((q) => ({ label: q, value: q })), respond);
  }

  /* Answer a question */
  async function respond(raw) {
    // older suggestion buttons can no longer be clicked
    root.querySelectorAll('.choice:not(:disabled)').forEach((b) => { b.disabled = true; });

    const text = raw.toLowerCase().trim();

    // 1. Emergency first: safety always beats everything else
    if (has(text, NS.emergencyWords)) {
      const crisis = has(text, ['suicide', 'kill myself', 'harm myself', 'overdose']);
      await chat.bot(
        '<p><strong>This sounds like it could be an emergency.</strong></p>' +
        '<p>Please call <a href="tel:112">112</a> now. If you are not sure, call 112 anyway.</p>' +
        (crisis ? '<p>If you are having thoughts of harming yourself, you can also talk to someone at the TelefonSeelsorge: <a href="tel:08001110111">0800 111 0 111</a> (free, 24/7).</p>' : '') +
        '<p>For urgent problems that are not life-threatening: <a href="tel:116117">116 117</a>.</p>',
        { alert: true, delay: 300 }
      );
      return;
    }

    // Small talk
    if (/^(hi|hello|hey|good (morning|afternoon|evening)|hallo)\b/.test(text)) {
      await chat.bot('<p>Hello! 😊 What would you like to know?</p>');
      suggest(popular.slice(0, 4));
      return;
    }
    if (/\b(thanks|thank you|danke|great|perfect)\b/.test(text)) {
      await chat.bot('<p>You\'re welcome! Is there anything else I can help with?</p>');
      return;
    }

    // 2. FAQ
    const match = bestMatch(text);

    // 3. Medical question without a clear FAQ match → no medical advice
    if (hasWord(text, NS.symptomWords) &&(!match || !has(text, ['note', 'certificate', 'prescription', 'appointment', 'book']))) {
      await chat.bot(
        '<p>I\'m sorry you\'re not feeling well. I can\'t give medical advice, but I can help you take the next step:</p>' +
        '<ul><li>The <a href="#triage" data-open-tab="triage">symptom check</a> shows how urgent it is</li>' +
        '<li>Or <a href="#booking" data-open-tab="booking">book an appointment</a> with one of our doctors</li></ul>' +
        '<p>In an emergency, call <strong>112</strong>.</p>'
      );
      return;
    }

    if (match) {
      await chat.bot(match.answer);
      if (match.follow && match.follow.length) suggest(match.follow);
      return;
    }

    // 4. Honest fallback
    await chat.bot(
      '<p>Sorry, I don\'t know the answer to that yet. In a real practice I\'d pass your question to our team and arrange a callback.</p>' +
      '<p>These are things I can help with:</p>'
    );
    suggest(popular);
  }

  async function start() {
    chat.reset();
    await chat.bot('<p>Hi, I\'m Nova, NeverSick\'s AI assistant. I can answer questions about appointments, prescriptions, sick notes, opening hours and more.</p><p>Type your question or pick one below.</p>', { delay: 500 });
    suggest(popular);
  }

  // The form never sends data anywhere: we only read the text in the browser
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    chat.userActive = false; // keep focus in the text field
    chat.user(text);
    input.value = '';
    respond(text);
  });

  root.querySelector('.chat__reset').addEventListener('click', () => { start(); input.focus(); });
  start();
});
