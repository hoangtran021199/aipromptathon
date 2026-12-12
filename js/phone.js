/* =====================================================================
   NeverSick – AI phone assistant demo
   ---------------------------------------------------------------------
   Plays a pre-written call (NS.phoneScript in data.js) line by line,
   like a live transcript. The panel next to it shows what the AI does
   in the background (NS.phoneActions). No audio, no real AI.
   ===================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('phone-demo');
  if (!root) return;

  const log = root.querySelector('.phone__log');
  const wave = root.querySelector('.wave');
  const timerEl = root.querySelector('.phone__timer');
  const statusEl = root.querySelector('.phone__status');
  const icon = root.querySelector('.phone__icon');
  const playBtn = root.querySelector('[data-phone="play"]');
  const fullBtn = root.querySelector('[data-phone="full"]');
  const resetBtn = root.querySelector('[data-phone="reset"]');
  const actionsList = document.getElementById('phone-actions');

  let index = 0;        // next line to play
  let playing = false;
  let run = 0;          // increases on reset/skip so running loops stop
  let seconds = 0;
  let clock = null;
  let waveTimer = null;

  /* Build the waveform bars and the background-actions list */
  wave.innerHTML = '<span></span>'.repeat(28);
  const bars = [...wave.children];
  actionsList.innerHTML = NS.phoneActions
    .map((a) => '<li><span><strong>' + a.title + '</strong>' + a.text + '</span></li>')
    .join('');
  const actionItems = [...actionsList.children];

  /* ---------- Helpers ---------------------------------------------- */
  const fmt = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');

  function speak(who) {
    // animate the waveform in the speaker's colour
    clearInterval(waveTimer);
    wave.className = 'wave' + (who ? ' is-' + who : '');
    if (!who || NS.reducedMotion) { bars.forEach((b) => { b.style.height = who ? '18px' : '6px'; }); return; }
    waveTimer = setInterval(() => {
      bars.forEach((b) => { b.style.height = (6 + Math.random() * 32) + 'px'; });
    }, 110);
  }

  function addLine(line) {
    const el = document.createElement('div');
    el.className = 'line line--' + line.who;
    el.innerHTML = '<b>' + (line.who === 'agent' ? 'Nova (AI assistant)' : 'Caller') + '</b>' + NS.escape(line.text);
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    // light up the background step(s) that belong to this line
    [].concat(line.action ?? []).forEach((i) => {
      actionItems[i].classList.add(NS.phoneActions[i].flag ? 'is-flag' : 'is-done');
    });
  }

  function setPlaying(on) {
    playing = on;
    playBtn.innerHTML = on ? '❚❚ Pause' : (index === 0 ? '▶ Play the call' : '▶ Continue');
    playBtn.setAttribute('aria-pressed', String(on));
    icon.classList.toggle('is-live', on);
    clearInterval(clock);
    if (on) clock = setInterval(() => { seconds++; timerEl.textContent = fmt(seconds); }, 1000);
    if (!on) { speak(null); if (NS.speech) NS.speech.stop(); } // pause / reset / end: stop the voice too
  }

  function finish() {
    setPlaying(false);
    statusEl.textContent = 'Call ended · appointment booked';
    playBtn.innerHTML = '▶ Play again';
    index = NS.phoneScript.length;
  }

  /* ---------- Playback loop ---------------------------------------- */
  async function play() {
    const myRun = ++run;
    setPlaying(true);
    statusEl.textContent = 'Call in progress';
    while (index < NS.phoneScript.length) {
      const line = NS.phoneScript[index];
      speak(line.who);
      addLine(line);
      index++;
      // Sound on: really speak the line (agent and caller get different voices, see js/speech.js).
      // Sound off (or no voice available): wait a reading time based on the length of the line.
      const spoken = NS.speech && NS.speech.isOn()
        ? await NS.speech.say(line.text, { variant: line.who === 'agent' ? 0 : 1 })
        : false;
      if (myRun !== run || !playing) return; // paused or reset
      if (!spoken) await NS.wait(Math.max(1600, line.text.length * 42));
      if (myRun !== run || !playing) return;
      speak(null);
      await NS.wait(450);
      if (myRun !== run || !playing) return;
    }
    finish();
  }

  function reset() {
    run++;
    index = 0;
    seconds = 0;
    timerEl.textContent = '00:00';
    log.innerHTML = '';
    actionItems.forEach((li) => li.classList.remove('is-done', 'is-flag'));
    statusEl.textContent = 'Incoming call · press play';
    setPlaying(false);
  }

  /* ---------- Buttons ---------------------------------------------- */
  playBtn.addEventListener('click', () => {
    if (index >= NS.phoneScript.length) { reset(); play(); return; }
    if (playing) { run++; setPlaying(false); statusEl.textContent = 'Paused'; }
    else play();
  });

  // Show the whole transcript at once (for fast readers and screen readers)
  fullBtn.addEventListener('click', () => {
    run++;
    while (index < NS.phoneScript.length) addLine(NS.phoneScript[index++]);
    seconds = Math.max(seconds, 94);
    timerEl.textContent = fmt(seconds);
    finish();
  });

  resetBtn.addEventListener('click', reset);

  // Pause automatically when the user switches to another demo tab
  document.addEventListener('ns:tab', (e) => {
    if (e.detail !== 'phone' && playing) { run++; setPlaying(false); statusEl.textContent = 'Paused'; }
  });

  reset();
});
