/* =====================================================================
   NeverSick – Read aloud (text-to-speech)
   ---------------------------------------------------------------------
   Uses the browser's built-in speech (Web Speech API, speechSynthesis).
   No extra AI, no server, nothing to install.

   PRIVACY: only voices that run OFFLINE on this computer are used
   (voice.localService === true, e.g. "Microsoft Hedda" / "Zira" on
   Windows). Online voices such as Chrome's "Google …" or Edge's
   "… Online (Natural)" send the text to a cloud service, so they are
   skipped on purpose.

   Used by: chatbot (support chat), live-triage.js (MedGemma chat),
   phone.js (the sample call is spoken with two voices).

   API
     NS.speech.say(text, { variant, force })  → Promise (resolves when done)
     NS.speech.stop()
     NS.speech.attach(messageElement, { skip }) adds a "Read again" button
                                               and reads the message now
     NS.speech.ready()                         → true if it can speak
   ===================================================================== */

window.NS = window.NS || {};

NS.speech = (() => {
  const synth = window.speechSynthesis;
  const supported = !!synth && typeof window.SpeechSynthesisUtterance === 'function';

  // On by default; the choice is remembered in this browser only
  let enabled = true;
  try { enabled = localStorage.getItem('ns-speech') !== 'off'; } catch (e) { /* storage blocked: stay on */ }

  let voices = [];
  const loadVoices = () => { if (supported) voices = synth.getVoices().filter((v) => v.localService); };
  if (supported) {
    loadVoices();
    synth.addEventListener('voiceschanged', () => { loadVoices(); updateToggles(); });
  }

  /* Rough language guess, so German text gets a German voice */
  const detectLang = (t) => (/[äöüß]|\b(ich|und|nicht|habe|seit|bitte|sie|mein|meine|der|die|das)\b/i.test(t) ? 'de' : 'en');

  /* variant 0 / 1 = first / second voice for that language (phone: agent / caller) */
  function pickVoice(lang, variant) {
    if (!voices.length) loadVoices();
    const same = voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
    const pool = same.length ? same : voices;
    return pool.length ? pool[variant % pool.length] : null;
  }

  const ready = () => supported && pickVoice('en', 0) !== null;

  /* Split long text into sentence chunks (Chrome stops long utterances after ~15 s) */
  function chunks(text) {
    const sentences = text.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]*\s*/g) || [text];
    const out = [];
    let cur = '';
    for (const s of sentences) {
      if ((cur + s).length > 180 && cur) { out.push(cur); cur = ''; }
      cur += s;
    }
    if (cur.trim()) out.push(cur);
    return out;
  }

  let token = 0; // increases on stop(), so an old queue doesn't continue

  function stop() {
    token++;
    if (supported) synth.cancel();
  }

  function say(text, { variant = 0, force = false } = {}) {
    if (!supported || (!enabled && !force) || !text || !text.trim()) return Promise.resolve(false);
    const voice = pickVoice(detectLang(text), variant);
    if (!voice) return Promise.resolve(false);
    stop();
    const my = token;
    const parts = chunks(text);
    return new Promise((resolve) => {
      let i = 0;
      const next = () => {
        if (my !== token) return resolve(false);   // stopped by someone else
        if (i >= parts.length) return resolve(true);
        const u = new SpeechSynthesisUtterance(parts[i++]);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = 1;
        u.onend = next;
        u.onerror = () => resolve(false);          // e.g. not allowed before the first click
        synth.speak(u);
      };
      next();
    });
  }

  /* The readable text of a chat message (without labels, buttons, hidden text) */
  function textOf(el, skip) {
    const clone = el.cloneNode(true);
    clone.querySelectorAll('.msg__who, .visually-hidden, .msg__speak, button' + (skip ? ', ' + skip : '')).forEach((n) => n.remove());
    clone.querySelectorAll('p, li, h4, div, br').forEach((n) => n.append(' '));
    return clone.textContent.replace(/\s+/g, ' ').trim();
  }

  /* Add a "Read again" button to a message and read it aloud now (if sound is on) */
  function attach(el, { skip = '' } = {}) {
    if (!supported || !el || el.querySelector('.msg__speak')) return;
    const text = textOf(el, skip);
    if (!text) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'msg__speak';
    btn.innerHTML = '<span aria-hidden="true">🔊</span> Read again';
    btn.setAttribute('aria-label', 'Read this message aloud');
    btn.hidden = !ready();
    btn.addEventListener('click', () => say(text, { force: true }));
    el.appendChild(btn);
    say(text);
  }

  /* Sound on/off buttons (class "speech-toggle"), kept in sync on the whole page */
  function updateToggles() {
    document.querySelectorAll('.speech-toggle').forEach((b) => {
      b.hidden = !ready();
      b.setAttribute('aria-pressed', String(enabled));
      b.innerHTML = enabled ? '<span aria-hidden="true">🔊</span> Sound on' : '<span aria-hidden="true">🔇</span> Sound off';
      b.title = enabled ? 'Answers are read aloud. Click to mute.' : 'Click to read answers aloud.';
    });
    document.querySelectorAll('.msg__speak').forEach((b) => { b.hidden = !ready(); });
  }

  function setEnabled(on) {
    enabled = on;
    try { localStorage.setItem('ns-speech', on ? 'on' : 'off'); } catch (e) { /* ignore */ }
    if (!on) stop();
    updateToggles();
  }

  document.addEventListener('DOMContentLoaded', () => {
    updateToggles();
    document.addEventListener('click', (e) => {
      if (e.target.closest('.speech-toggle')) setEnabled(!enabled);
    });
    // stop talking when the user switches to another demo or leaves the page
    document.addEventListener('ns:tab', stop);
    window.addEventListener('pagehide', stop);
  });

  return { say, stop, attach, ready, isOn: () => supported && enabled && ready() };
})();
