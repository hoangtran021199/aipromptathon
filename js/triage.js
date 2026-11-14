/* =====================================================================
   NeverSick – Symptom check / triage demo
   ---------------------------------------------------------------------
   SAFETY RULES built into this demo:
   • Warning signs (red flags) are asked FIRST → any "yes" or "not sure"
     leads straight to "Emergency → call 112".
   • When in doubt, the more urgent level is chosen.
   • It NEVER names an illness or gives a diagnosis, only an urgency level.
   • 112 is always visible (red bar above the widget) and a disclaimer is
     shown on every result.
   Questions and wording live in data.js (NS.triage).
   ===================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  const app = document.getElementById('triage-app');
  if (!app) return;

  const body = app.querySelector('.triage__body');
  const T = NS.triage;
  const totalSteps = 1 + T.questions.length; // red flags + questions

  let answers = {};   // question id → option
  let step = -1;      // -1 = intro, 0 = red flags, 1… = questions
  let interacted = false;

  const DISCLAIMER =
    '<p class="disclaimer"><svg aria-hidden="true"><use href="#i-info"/></svg>' +
    '<span><strong>Demo only, not medical advice.</strong> This student project does not give a diagnosis. ' +
    'If you are unsure or feel worse, call 116 117, or 112 in an emergency.</span></p>';

  /* Put new content in the widget and move keyboard focus to its heading */
  function render(html) {
    body.innerHTML = html;
    const heading = body.querySelector('h3');
    if (heading && interacted) { heading.tabIndex = -1; heading.focus(); }
  }

  function progress(n) {
    return '<div class="triage__progress" aria-hidden="true"><span style="width:' + Math.round((n / totalSteps) * 100) + '%"></span></div>' +
           '<p class="triage__step">Step ' + n + ' of ' + totalSteps + '</p>';
  }

  /* ---------- Screens ---------------------------------------------- */
  function intro() {
    step = -1;
    answers = {};
    render(
      '<div class="triage__intro">' +
      '<h3 class="triage__q">How urgent is it?</h3>' +
      '<p>Answer a few simple questions, and the demo shows which kind of help fits best:</p>' +
      '<ul><li><strong>Emergency</strong>: call 112</li><li><strong>Urgent</strong>: same-day appointment or 116 117</li><li><strong>Regular appointment</strong></li></ul>' +
      '<p class="muted">Takes about one minute. Your answers stay in your browser and are not saved.</p>' +
      '<button type="button" class="btn btn--primary" data-act="start">Start the symptom check</button>' +
      '</div>' + DISCLAIMER
    );
  }

  function redFlags() {
    step = 0;
    render(
      progress(1) +
      '<h3 class="triage__q">Do you have any of these warning signs right now?</h3>' +
      '<ul class="triage__list">' + T.redFlags.map((f) => '<li>' + f + '</li>').join('') + '</ul>' +
      '<div class="triage__options">' +
      '<button type="button" class="triage__option" data-flag="yes">Yes, at least one of these</button>' +
      '<button type="button" class="triage__option" data-flag="unsure">I\'m not sure</button>' +
      '<button type="button" class="triage__option" data-flag="no">No, none of these</button>' +
      '</div>' +
      '<div class="triage__nav"><button type="button" class="link-btn" data-act="back">← Back</button></div>'
    );
  }

  function question(i) {
    step = i + 1;
    const q = T.questions[i];
    render(
      progress(i + 2) +
      '<h3 class="triage__q">' + q.text + '</h3>' +
      (q.hint ? '<p class="triage__hint">' + q.hint + '</p>' : '') +
      '<div class="triage__options">' +
      q.options.map((o, n) =>
        '<button type="button" class="triage__option" data-opt="' + n + '">' +
        '<span>' + o.label + (o.sub ? '<small>' + o.sub + '</small>' : '') + '</span></button>'
      ).join('') +
      '</div>' +
      '<div class="triage__nav"><button type="button" class="link-btn" data-act="back">← Back</button></div>'
    );
  }

  /* ---------- Decide the urgency level ------------------------------ */
  function decide() {
    const a = (id) => answers[id] && answers[id].value;
    if (a('feel') === 'severe') return 'urgent';
    if (a('worse') !== 'no') return 'urgent';          // "yes" or "not sure" → more urgent
    if (a('feel') === 'moderate' && a('risk') === 'yes') return 'urgent';
    return 'regular';
  }

  function summary() {
    const items = T.questions
      .filter((q) => answers[q.id])
      .map((q) => '<li>' + q.text.replace(/\?.*$/, '?') + ' <strong>' + answers[q.id].label + '</strong></li>');
    return '<div class="result__summary"><h4>What we would pass to your doctor</h4><ul>' +
      '<li>Warning signs: <strong>none reported</strong></li>' + items.join('') + '</ul></div>';
  }

  function result(level) {
    step = 99;
    let html = '';

    if (level === 'emergency') {
      html =
        '<div class="result result--emergency" role="alert">' +
        '<span class="result__level"><svg width="16" height="16" aria-hidden="true"><use href="#i-alert"/></svg> Emergency</span>' +
        '<h3>Please call 112 now</h3>' +
        '<p>Based on your answers, you may need help <strong>right away</strong>. Call the emergency number 112. Don\'t wait, and don\'t drive yourself.</p>' +
        '<p>If you\'re not sure, it is always safer to call 112.</p>' +
        '<div class="btn-row"><a class="btn btn--danger" href="tel:112"><svg aria-hidden="true"><use href="#i-phone"/></svg> Call 112</a></div>' +
        '<p style="font-size:var(--fs-sm);margin:0">Having thoughts of harming yourself? You can also call the TelefonSeelsorge on <a href="tel:08001110111">0800 111 0 111</a> (free, 24/7).</p>' +
        '</div>';
    }

    if (level === 'urgent') {
      html =
        '<div class="result result--urgent">' +
        '<span class="result__level"><svg width="16" height="16" aria-hidden="true"><use href="#i-clock"/></svg> Urgent</span>' +
        '<h3>Please get medical help today</h3>' +
        '<p><strong>During our opening hours:</strong> book a same-day appointment or call us.<br>' +
        '<strong>When we are closed:</strong> call the medical on-call service on <strong>116 117</strong>.</p>' +
        '<div class="btn-row">' +
        '<a class="btn btn--primary" href="#booking" data-open-tab="booking"><svg aria-hidden="true"><use href="#i-calendar"/></svg> Book a same-day slot</a>' +
        '<a class="btn btn--ghost" href="tel:116117"><svg aria-hidden="true"><use href="#i-phone"/></svg> Call 116 117</a>' +
        '</div>' +
        '<p style="font-size:var(--fs-sm);margin:0">If you get any warning signs or feel much worse, call 112.</p>' +
        '</div>' + summary();
    }

    if (level === 'regular') {
      const long = answers.duration && answers.duration.value === 'long';
      html =
        '<div class="result result--regular">' +
        '<span class="result__level"><svg width="16" height="16" aria-hidden="true"><use href="#i-check"/></svg> Regular appointment</span>' +
        '<h3>A regular appointment should be fine</h3>' +
        '<p>Based on your answers, it doesn\'t look urgent. Book an appointment with one of our doctors' +
        (long ? '. Since you\'ve had the symptoms for more than a week, please don\'t wait too long.' : ' at a time that suits you.') + '</p>' +
        '<div class="btn-row"><a class="btn btn--primary" href="#booking" data-open-tab="booking"><svg aria-hidden="true"><use href="#i-calendar"/></svg> Book an appointment</a></div>' +
        '<p style="font-size:var(--fs-sm);margin:0">If your symptoms get worse or warning signs appear, call 116 117, or 112 in an emergency.</p>' +
        '</div>' + summary();
    }

    render(
      html + DISCLAIMER +
      '<div class="triage__nav"><button type="button" class="link-btn" data-act="back">← Change my last answer</button>' +
      '<button type="button" class="btn btn--ghost" data-act="restart">Start again</button></div>'
    );
  }

  /* ---------- Clicks ----------------------------------------------- */
  body.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    interacted = true;

    if (btn.dataset.act === 'start') return redFlags();
    if (btn.dataset.act === 'restart') return intro();

    if (btn.dataset.act === 'back') {
      if (step === 99) {
        // from a result: back to the red flags (emergency) or the last question
        return answers[T.questions[T.questions.length - 1].id] ? question(T.questions.length - 1) : redFlags();
      }
      if (step === 0) return intro();
      return step === 1 ? redFlags() : question(step - 2);
    }

    if (btn.dataset.flag) {
      if (btn.dataset.flag === 'no') return question(0);
      answers = {};
      return result('emergency'); // "yes" or "not sure" → emergency
    }

    if (btn.dataset.opt !== undefined) {
      const qIndex = step - 1;
      const q = T.questions[qIndex];
      answers[q.id] = q.options[Number(btn.dataset.opt)];
      if (qIndex + 1 < T.questions.length) return question(qIndex + 1);
      return result(decide());
    }
  });

  intro();
});
