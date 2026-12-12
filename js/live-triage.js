/* =====================================================================
   NeverSick – LIVE AI first assessment (MedGemma 1.5 via local Ollama)
   ---------------------------------------------------------------------
   How it works:
   1. On the "Symptom check" tab we ask the local server whether the AI is
      available (GET /api/local-ai/status, see local-ai/server.py).
   2. If yes → the live chat is shown. Messages go to the local server,
      which adds the system prompt and forwards them to Ollama. The answer
      is streamed back and appears word by word.
   3. If not (e.g. on GitHub Pages) → the scripted demo (triage.js) is shown
      with the note "Live AI only available in the local demo".

   Privacy: the chat lives only in this page's memory. Nothing is stored
   (no cookies, no localStorage) and nothing goes to the internet.
   ===================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  const live = document.getElementById('live-triage');
  const scripted = document.getElementById('triage-app');
  const note = document.getElementById('live-note');
  if (!live || !scripted || !note) return;

  const log = live.querySelector('.chat__log');
  const form = live.querySelector('.chat__form');
  const input = form.querySelector('textarea');
  const sendBtn = form.querySelector('[type="submit"]');
  const stopBtn = live.querySelector('[data-live="stop"]');
  const statusEl = live.querySelector('.live-status');

  const TIMEOUT_MS = 4 * 60 * 1000;  // give up after 4 minutes (CPU can be slow)
  const SLOW_HINT_MS = 8000;         // after 8 s without text, explain why it's slow

  let messages = [];      // the conversation: { role: 'user' | 'assistant', content }
  let controller = null;  // lets the user stop a running answer
  let liveAvailable = false;
  let run = 0;            // increases on "Restart", so an old answer can't leak into a new chat

  /* ---------- Small helpers ---------------------------------------- */
  const setStatus = (text, state) => {
    statusEl.textContent = text;
    statusEl.dataset.state = state; // ready | busy | loading | offline (colours in CSS)
  };

  const scrollDown = () => { log.scrollTop = log.scrollHeight; };

  function addBubble(cls, html) {
    const el = document.createElement('div');
    el.className = 'msg ' + cls;
    el.innerHTML = html;
    log.appendChild(el);
    scrollDown();
    return el;
  }

  /* Turn the model's plain text into safe, simple HTML:
     **bold**, "- " lists, "1. " lists, the URGENCY line as a coloured badge
     and the "SUMMARY FOR THE DOCTOR" part in its own box. */
  function format(text) {
    const esc = NS.escape(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    const [main, summary] = esc.split(/SUMMARY FOR THE DOCTOR:?/i);

    const block = (part) => {
      let html = '';
      let list = null;
      for (const raw of part.split('\n')) {
        const line = raw.trim();
        const bullet = line.match(/^[-*•]\s+(.*)/);
        const numbered = line.match(/^\d+[.)]\s+(.*)/);
        const kind = bullet ? 'ul' : numbered ? 'ol' : null;
        if (list && list !== kind) { html += '</' + list + '>'; list = null; }
        if (kind) {
          if (!list) { html += '<' + kind + '>'; list = kind; }
          html += '<li>' + (bullet || numbered)[1] + '</li>';
        } else if (line) {
          const level = line.replace(/<\/?strong>/g, '').match(/^URGENCY:\s*(EMERGENCY|URGENT|REGULAR)/i);
          if (level) {
            const l = level[1].toLowerCase();
            const label = { emergency: 'Emergency → call 112', urgent: 'Urgent → 116 117 / same day', regular: 'Regular appointment' }[l];
            html += '<p><span class="urgency urgency--' + l + '">' + label + '</span></p>';
          } else {
            html += '<p>' + line + '</p>';
          }
        }
      }
      if (list) html += '</' + list + '>';
      return html;
    };

    let html = block(main);
    if (summary !== undefined) {
      // the disclaimer at the end belongs below the summary box, not inside it
      const [facts, disclaimer] = summary.split(/(?=This is a demo for a student project)/);
      html += '<div class="result__summary"><h4>Summary for the doctor</h4>' + block(facts) + '</div>';
      if (disclaimer) html += '<p class="muted" style="font-size:var(--fs-sm);margin-top:.6rem">' + disclaimer.trim() + '</p>';
    }
    return html;
  }

  /* Client-side safety net: emergency words show 112 instantly,
     without waiting for the (slow) model. Uses the list in data.js. */
  function emergencyCheck(text) {
    const t = text.toLowerCase();
    if (!NS.emergencyWords.some((w) => t.includes(w))) return;
    const crisis = ['suicide', 'kill myself', 'harm myself', 'overdose'].some((w) => t.includes(w));
    const alertEl = addBubble('msg--alert',
      '<p><strong>This could be an emergency. Please call <a href="tel:112">112</a> now.</strong> Don\'t wait for the assessment.</p>' +
      (crisis ? '<p>Thoughts of harming yourself? TelefonSeelsorge: <a href="tel:08001110111">0800 111 0 111</a> (free, 24/7).</p>' : ''));
    if (NS.speech) NS.speech.attach(alertEl);
  }

  /* ---------- Sending a message and streaming the answer ------------ */
  async function send(text) {
    const myRun = run;
    if (NS.speech) NS.speech.stop();
    messages.push({ role: 'user', content: text });
    addBubble('msg--user', '<span class="visually-hidden">You: </span>' + NS.escape(text));
    emergencyCheck(text);

    // "Thinking" state with a seconds counter, so a slow CPU doesn't look broken
    const typing = document.createElement('div');
    typing.className = 'live-thinking';
    typing.innerHTML = '<span class="typing" aria-hidden="true"><span></span><span></span><span></span></span><span class="live-thinking__text">Nova is thinking…</span>';
    log.appendChild(typing);
    scrollDown();
    const started = Date.now();
    let thinkingTokens = 0; // progress of the model's hidden reasoning (MedGemma 1.5)
    const tick = setInterval(() => {
      const s = Math.round((Date.now() - started) / 1000);
      let text = 'Nova is thinking…';
      if (thinkingTokens > 0) text = 'Nova is reviewing your answers… (' + thinkingTokens + ' reasoning steps, ' + s + ' s)';
      else if (s * 1000 >= SLOW_HINT_MS) text = 'Nova is thinking… ' + s + ' s. The AI runs on this laptop\'s processor, so an answer can take up to a minute.';
      typing.querySelector('.live-thinking__text').textContent = text;
    }, 1000);

    setBusy(true);
    controller = new AbortController();
    const timeout = setTimeout(() => controller.abort('timeout'), TIMEOUT_MS);

    let answer = '';
    let bubble = null;
    let frame = 0;           // id of the pending redraw (0 = none)
    const render = () => {   // redraw at most once per frame while streaming
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; bubble.innerHTML = '<span class="msg__who">Nova · AI (MedGemma, local)</span>' + format(answer); scrollDown(); });
    };
    const finishRender = () => { if (frame) { cancelAnimationFrame(frame); frame = 0; } }; // no late redraw after the answer is complete

    try {
      const res = await fetch('/api/local-ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }),
        signal: controller.signal
      });
      if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);

      // The local server sends one JSON object per line (see local-ai/server.py):
      //   { phase: 'thinking', tokens: 40 }  → the model is reasoning (hidden), show progress
      //   { phase: 'answer', text: '…' }     → a piece of the visible answer
      //   { done: true }  or  { error: '…' }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          if (!line.trim()) continue;
          const data = JSON.parse(line);
          if (data.error) throw new Error(data.error);
          if (data.phase === 'thinking') { thinkingTokens = data.tokens; continue; }
          const piece = data.phase === 'answer' && data.text;
          if (piece) {
            if (!bubble) { // first words arrived: replace "thinking" with the answer bubble
              clearInterval(tick);
              typing.remove();
              bubble = addBubble('msg--bot', '');
            }
            answer += piece;
            render();
          }
        }
      }
      if (!answer) throw new Error('empty answer');
      if (myRun === run) {
        messages.push({ role: 'assistant', content: answer });
        addActions(answer);
        // final redraw, then read the answer aloud (the doctor's summary box is skipped)
        finishRender();
        bubble.innerHTML = '<span class="msg__who">Nova · AI (MedGemma, local)</span>' + format(answer);
        if (NS.speech) NS.speech.attach(bubble, { skip: '.result__summary' });
      }
    } catch (err) {
      finishRender();
      if (bubble && answer) bubble.innerHTML = '<span class="msg__who">Nova · AI (MedGemma, local)</span>' + format(answer);
      const stopped = controller.signal.aborted && controller.signal.reason !== 'timeout';
      if (myRun !== run) {
        // the chat was restarted meanwhile: forget this answer
      } else if (answer) {
        // keep the partial answer so the conversation stays consistent
        messages.push({ role: 'assistant', content: answer });
        if (bubble) bubble.insertAdjacentHTML('beforeend', '<p class="muted"><em>' + (stopped ? 'Stopped.' : 'The answer was cut off.') + '</em></p>');
      } else {
        messages.pop(); // remove the unanswered question, so the user can try again
        addBubble('msg--alert', stopped
          ? '<p>Stopped. You can send your message again.</p>'
          : '<p><strong>The local AI didn\'t answer.</strong> ' +
            (controller.signal.reason === 'timeout' ? 'It took too long.' : 'Is Ollama still running?') +
            ' You can try again, or <button type="button" class="link-btn" data-live="to-scripted">use the scripted symptom check</button>.</p>' +
            '<p>In an emergency, call <a href="tel:112">112</a>.</p>');
      }
    } finally {
      clearInterval(tick);
      clearTimeout(timeout);
      typing.remove();
      setBusy(false);
      controller = null;
      input.focus();
    }
  }

  /* After an assessment: buttons for the next step (same as the scripted demo) */
  function addActions(answer) {
    const m = answer.match(/URGENCY:\s*\**\s*(EMERGENCY|URGENT|REGULAR)/i);
    if (!m) return;
    const level = m[1].toUpperCase();
    const buttons = {
      EMERGENCY: '<a class="btn btn--danger" href="tel:112"><svg aria-hidden="true"><use href="#i-phone"/></svg> Call 112</a>',
      URGENT: '<a class="btn btn--primary" href="#booking" data-open-tab="booking"><svg aria-hidden="true"><use href="#i-calendar"/></svg> Book a same-day slot</a>' +
              '<a class="btn btn--ghost" href="tel:116117"><svg aria-hidden="true"><use href="#i-phone"/></svg> Call 116 117</a>',
      REGULAR: '<a class="btn btn--primary" href="#booking" data-open-tab="booking"><svg aria-hidden="true"><use href="#i-calendar"/></svg> Book an appointment</a>'
    }[level];
    const row = document.createElement('div');
    row.className = 'btn-row live-actions';
    row.innerHTML = buttons + '<button type="button" class="btn btn--ghost" data-live="restart">Start a new assessment</button>';
    log.appendChild(row);
    scrollDown();
  }

  function setBusy(busy) {
    sendBtn.disabled = busy;
    input.disabled = busy;
    stopBtn.hidden = !busy;
    log.setAttribute('aria-busy', String(busy)); // screen readers read the answer when it's complete
    if (busy) setStatus('Thinking…', 'busy');
    else setStatus('Ready', 'ready');
  }

  function greet() {
    run++;
    messages = [];
    log.innerHTML = '';
    if (NS.speech) NS.speech.stop();
    const hello = addBubble('msg--bot',
      '<span class="msg__who">Nova · AI (MedGemma, local)</span>' +
      '<p>Hi, I\'m Nova, NeverSick\'s AI assistant for a first assessment. I\'ll ask a few short questions and then tell you how urgently you should get care. <strong>I don\'t give diagnoses.</strong></p>' +
      '<p>What symptoms do you have?</p>');
    // Read the greeting aloud (browsers only allow speech after the first click on the page)
    if (NS.speech) NS.speech.attach(hello);
  }

  /* ---------- Switching between live AI and the scripted demo ------- */
  function showLive() {
    live.hidden = false;
    scripted.hidden = true;
    note.hidden = true;
  }

  function showScripted(reasonHtml) {
    live.hidden = true;
    scripted.hidden = false;
    note.hidden = false;
    note.innerHTML =
      '<svg aria-hidden="true"><use href="#i-sparkle"/></svg><p><strong>Live AI only available in the local demo.</strong> ' + reasonHtml +
      (liveAvailable ? ' <button type="button" class="link-btn" data-live="to-live">Back to the live AI</button>' : '') + '</p>';
  }

  live.addEventListener('click', (e) => {
    if (e.target.closest('[data-live="stop"]') && controller) controller.abort('stopped');
    if (e.target.closest('[data-live="restart"]')) { if (controller) controller.abort('stopped'); greet(); input.focus(); }
    if (e.target.closest('[data-live="to-scripted"]')) showScripted('You are using the scripted version.');
  });
  note.addEventListener('click', (e) => {
    if (e.target.closest('[data-live="to-live"]')) { showLive(); input.focus(); }
  });

  // Enter sends, Shift + Enter makes a new line
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });

  // The form never submits anywhere: we read the text and send it to the LOCAL server only
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || controller) return;
    input.value = '';
    send(text);
  });

  /* ---------- Is the local AI available? ---------------------------- */
  async function detect() {
    const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    if (!isLocal) {
      showScripted('This hosted version uses the scripted demo. The live version runs MedGemma 1.5 on a laptop with Ollama, so no data leaves the computer.');
      return;
    }
    try {
      const res = await fetch('/api/local-ai/status', { cache: 'no-store', signal: AbortSignal.timeout(4000) });
      const s = await res.json();
      if (!s.ollama) return showScripted('Ollama isn\'t running. Start it, then reload this page.');
      if (!s.installed) return showScripted('The model is missing. Run <code>ollama pull ' + NS.escape(s.model) + '</code>, then reload.');
    } catch (err) {
      // e.g. the page was opened with "python -m http.server" instead of local-ai/server.py
      return showScripted('Start the local demo server with <code>python local-ai/server.py</code> to use it.');
    }

    liveAvailable = true;
    greet();
    showLive();
    // Load the model into memory now, while the user reads and types
    setStatus('Loading AI model…', 'loading');
    fetch('/api/local-ai/warmup', { method: 'POST' })
      .then((r) => { if (!controller) setStatus(r.ok ? 'Ready' : 'Model not loaded', r.ok ? 'ready' : 'offline'); })
      .catch(() => { if (!controller) setStatus('Offline', 'offline'); });
  }

  detect();
});
