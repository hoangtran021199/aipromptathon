/* =====================================================================
   NeverSick – Booking demo (form, no chat)
   ---------------------------------------------------------------------
   Steps on one page:
     1. insurance  2. doctor  3. topic  4. calendar  5. summary + confirm
   The calendar updates as soon as any choice changes.

   Slots come from the hardcoded "database" NS.slotDB in data.js (a weekly
   template, so the dates are always in the near future):
     free    → bookable by everyone
     private → only bookable with private insurance (locked for statutory)
     busy    → already booked
   No data leaves the browser.
   ===================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  const app = document.getElementById('booking-app');
  if (!app) return;

  const calendarEl = app.querySelector('[data-calendar]');
  const summaryEl = app.querySelector('[data-summary]');

  // What the user has chosen so far
  const state = { insurance: null, doctor: null, reason: null, week: 0, slot: null, mode: 'practice' };

  const DAYS_PER_WEEK = 5;  // the calendar shows the next 5 opening days
  const MAX_WEEKS = 3;      // how far ahead the patient can browse

  /* ---------- Date helpers ----------------------------------------- */
  const fmtDay = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const fmtLong = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const pad = (n) => String(n).padStart(2, '0');

  const LOCK_ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

  /* ---------- 1–3: build the option cards from data.js ------------- */
  function optionHtml(name, value, title, sub) {
    return '<label class="bk-opt"><input type="radio" name="' + name + '" value="' + value + '">' +
           '<span class="bk-opt__body"><strong>' + title + '</strong>' + (sub ? '<small>' + sub + '</small>' : '') + '</span></label>';
  }

  app.querySelector('[data-options="insurance"]').innerHTML =
    NS.insurance.map((i) => optionHtml('insurance', i.id, i.label, i.sub)).join('');

  app.querySelector('[data-options="doctor"]').innerHTML =
    optionHtml('doctor', 'any', 'No preference', 'earliest free slot of any doctor') +
    NS.doctors.map((d) => optionHtml('doctor', d.id, d.name, d.focus)).join('');

  app.querySelector('[data-options="reason"]').innerHTML =
    NS.reasons.map((r) => optionHtml('reason', r.id, r.label, r.hint + (r.minutes ? ' · ' + r.minutes + ' min' : ''))).join('');

  /* Doctors who offer a topic */
  const doctorsFor = (reason) => (reason.doctors === 'all' || !reason.doctors ? NS.doctors.map((d) => d.id) : reason.doctors);

  /* Grey out topics the chosen doctor doesn't offer */
  function updateReasonAvailability() {
    app.querySelectorAll('input[name="reason"]').forEach((input) => {
      const reason = NS.reasons.find((r) => r.id === input.value);
      const offered = !state.doctor || state.doctor === 'any' || reason.redirect || doctorsFor(reason).includes(state.doctor);
      input.disabled = !offered;
      input.closest('.bk-opt').classList.toggle('is-unavailable', !offered);
      input.closest('.bk-opt').title = offered ? '' : 'Not offered by this doctor';
      if (!offered && input.checked) { input.checked = false; state.reason = null; }
    });
  }

  /* ---------- 4: read the slot "database" -------------------------- */
  const canBook = (status) => state.insurance.sees.includes(status);

  /* The opening days for week number `week` (0 = starting today), without holidays */
  function openDays(week) {
    const days = [];
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    const isHoliday = (d) => NS.holidays.includes(pad(d.getMonth() + 1) + '-' + pad(d.getDate()));
    while (days.length < (week + 1) * DAYS_PER_WEEK) {
      if (NS.openingHours[day.getDay()] && !isHoliday(day)) days.push(new Date(day));
      day.setDate(day.getDate() + 1);
    }
    return days.slice(week * DAYS_PER_WEEK);
  }

  /* Returns [{ date, slots: [{ start, time, status, doctor }] }] for one week */
  function loadWeek(week, doctorIds) {
    const earliest = new Date(Date.now() + 60 * 60 * 1000); // not sooner than in 1 hour
    // if several doctors have the same time, show the best one for this patient
    const rank = (status) => (canBook(status) ? 0 : status === 'private' ? 1 : 2);

    return openDays(week).map((date) => {
      const byTime = {};
      for (const id of doctorIds) {
        const template = (NS.slotDB[id] || {})[date.getDay()];
        if (!template) continue; // doctor doesn't work that day
        const doctor = NS.doctors.find((d) => d.id === id);
        for (const status of ['free', 'private', 'busy']) {
          for (const time of template[status] || []) {
            const [h, m] = time.split(':').map(Number);
            const start = new Date(date);
            start.setHours(h, m);
            if (start < earliest) continue; // already over
            const old = byTime[time];
            if (!old || rank(status) < rank(old.status)) byTime[time] = { start, time, status, doctor };
          }
        }
      }
      return { date, slots: Object.values(byTime).sort((a, b) => a.start - b.start) };
    });
  }

  /* Count bookable slots in a week for a given insurance type */
  function countFor(days, insuranceId) {
    const sees = NS.insurance.find((i) => i.id === insuranceId).sees;
    return days.reduce((n, d) => n + d.slots.filter((s) => sees.includes(s.status)).length, 0);
  }

  let days = []; // the week currently shown

  function renderCalendar() {
    state.slot = null;
    hideSummary();

    const missing = [!state.insurance && 'your insurance', !state.doctor && 'a doctor', !state.reason && 'a topic'].filter(Boolean);
    if (missing.length) {
      calendarEl.innerHTML = '<p class="bk-hint">Choose ' + missing.join(', ').replace(/, ([^,]*)$/, ' and $1') + ' to see the available dates.</p>';
      return;
    }

    // Some topics don't need an appointment (e.g. repeat prescriptions)
    if (state.reason.redirect) {
      calendarEl.innerHTML = '<div class="notice"><svg aria-hidden="true"><use href="#i-info"/></svg><p>' + state.reason.redirect +
        ' <a href="#chatbot" data-open-tab="chatbot">Open the support chat</a></p></div>';
      return;
    }

    const doctorIds = state.doctor === 'any'
      ? doctorsFor(state.reason)
      : [state.doctor];
    days = loadWeek(state.week, doctorIds);
    const several = doctorIds.length > 1;
    const gkv = countFor(days, 'gkv');
    const pkv = countFor(days, 'pkv');
    const mine = state.insurance.id === 'gkv' ? gkv : pkv;
    const range = fmtDay.format(days[0].date) + ' – ' + fmtDay.format(days[days.length - 1].date);

    const summary = state.insurance.id === 'gkv'
      ? '<strong>' + gkv + '</strong> free slots for you this week · privately insured patients would see <strong>' + pkv + '</strong>.'
      : '<strong>' + pkv + '</strong> free slots for you this week, including <strong>' + (pkv - gkv) + '</strong> reserved for private patients.';

    function slotHtml(s, di, si) {
      const label = fmtDay.format(s.start) + ', ' + s.time + ' with ' + s.doctor.name;
      const who = several ? '<small>' + s.doctor.name.split(' ').pop() + '</small>' : '';
      if (canBook(s.status)) {
        const cls = s.status === 'private' ? 'slot slot--private' : 'slot slot--free';
        return '<button type="button" class="' + cls + '" data-slot="' + di + '-' + si + '" aria-pressed="false" aria-label="' + label + '">' + s.time + who + '</button>';
      }
      if (s.status === 'private') {
        return '<span class="slot slot--locked" title="Reserved for private patients">' + LOCK_ICON + s.time + who +
               '<span class="visually-hidden"> reserved for private patients</span></span>';
      }
      return '<span class="slot slot--busy"><s>' + s.time + '</s>' + who + '<span class="visually-hidden"> booked</span></span>';
    }

    const today = new Date().toDateString();
    calendarEl.innerHTML =
      (state.reason.note ? '<p class="bk-hint bk-hint--note">' + state.reason.note + '</p>' : '') +
      '<div class="slot-week">' +
        '<div class="slot-week__head">' +
          '<button type="button" class="slot-week__nav" data-week="-1"' + (state.week === 0 ? ' disabled' : '') + ' aria-label="Earlier week">‹</button>' +
          '<strong>' + range + '</strong>' +
          '<button type="button" class="slot-week__nav" data-week="1"' + (state.week >= MAX_WEEKS - 1 ? ' disabled' : '') + ' aria-label="Later week">›</button>' +
        '</div>' +
        '<p class="slot-week__summary">' + summary + (mine ? '' : ' No free slots this week. Try the next week.') + '</p>' +
        '<div class="slot-week__days">' +
        days.map((d, di) =>
          '<div class="slot-day"><h4>' + fmtDay.format(d.date) + '</h4>' +
          (d.slots.length
            ? '<ul>' + d.slots.map((s, si) => '<li>' + slotHtml(s, di, si) + '</li>').join('') + '</ul>'
            : '<p class="slot-day__none">' + (d.date.toDateString() === today ? 'No more slots today' : 'No consultations') + '</p>') +
          '</div>'
        ).join('') +
        '</div>' +
        '<ul class="slot-week__legend" aria-label="Legend">' +
          '<li><span class="slot slot--free">09:00</span> free</li>' +
          (state.insurance.id === 'gkv'
            ? '<li><span class="slot slot--locked">' + LOCK_ICON + '09:00</span> reserved for private patients</li>'
            : '<li><span class="slot slot--private">09:00</span> private-patient slot</li>') +
          '<li><span class="slot slot--busy"><s>09:00</s></span> booked</li>' +
        '</ul>' +
        '<p class="slot-week__note">Example data (hardcoded). Many practices in Germany keep extra slots for privately insured patients; this demo makes that difference visible.</p>' +
      '</div>';
  }

  /* ---------- 5: summary, confirm, confirmation -------------------- */
  function hideSummary() {
    summaryEl.hidden = true;
    summaryEl.innerHTML = '';
  }

  function showSummary() {
    const s = state.slot;
    const r = state.reason;
    summaryEl.hidden = false;
    summaryEl.innerHTML =
      '<h3><span class="bk-step__num" aria-hidden="true">5</span> Check and confirm</h3>' +
      '<dl class="bk-summary__list">' +
        '<dt>Date</dt><dd>' + fmtLong.format(s.start) + ', ' + s.time + ' (' + r.minutes + ' min)</dd>' +
        '<dt>Doctor</dt><dd>' + s.doctor.name + '</dd>' +
        '<dt>Topic</dt><dd>' + r.label + '</dd>' +
        '<dt>Insurance</dt><dd>' + state.insurance.label + ' (' + state.insurance.id.toUpperCase() + ')</dd>' +
      '</dl>' +
      (r.video
        ? '<fieldset class="bk-mode"><legend>Where?</legend>' +
            '<label><input type="radio" name="mode" value="practice" checked> In the practice</label>' +
            '<label><input type="radio" name="mode" value="video"> Video consultation</label>' +
          '</fieldset>'
        : '') +
      '<p class="bk-hint">This demo doesn\'t ask for your name or any other personal data.</p>' +
      '<div class="btn-row"><button type="button" class="btn btn--primary" data-act="confirm">Confirm appointment</button></div>';
    state.mode = 'practice';
    summaryEl.scrollIntoView({ block: 'nearest', behavior: NS.reducedMotion ? 'auto' : 'smooth' });
  }

  function showConfirmation() {
    const s = state.slot;
    const r = state.reason;
    const ref = 'NS-' + (1000 + Math.floor(Math.random() * 9000));
    const bring = state.insurance.id === 'gkv'
      ? 'Please bring your health insurance card (eGK).'
      : 'Please bring your insurance details. As a private patient you\'ll get an invoice after the visit.';

    // lock the form so the confirmed booking can't change underneath
    app.querySelectorAll('.booking__form input, [data-calendar] button').forEach((el) => { el.disabled = true; });

    summaryEl.innerHTML =
      '<div class="confirm-card">' +
        '<h3><svg aria-hidden="true"><use href="#i-check"/></svg> Appointment confirmed (demo)</h3>' +
        '<dl>' +
          '<dt>Topic</dt><dd>' + r.label + '</dd>' +
          '<dt>Date</dt><dd>' + fmtLong.format(s.start) + '</dd>' +
          '<dt>Time</dt><dd>' + s.time + ' (' + r.minutes + ' min)</dd>' +
          '<dt>Doctor</dt><dd>' + s.doctor.name + '</dd>' +
          '<dt>Insurance</dt><dd>' + state.insurance.label + ' (' + state.insurance.id.toUpperCase() + ')</dd>' +
          '<dt>Where</dt><dd>' + (state.mode === 'video' ? 'Video consultation (link by text message)' : 'NeverSick, Musterstraße 12, 2nd floor') + '</dd>' +
          '<dt>Booking no.</dt><dd>' + ref + '</dd>' +
        '</dl>' +
        '<p>' + bring + ' A reminder would be sent the day before. Nothing was actually booked or sent.</p>' +
      '</div>' +
      '<div class="btn-row">' +
        '<button type="button" class="btn btn--ghost" data-act="ics">Add to my calendar (.ics)</button>' +
        '<button type="button" class="btn btn--primary" data-act="again">Book another appointment</button>' +
      '</div>';
    summaryEl.querySelector('[data-act="again"]').focus({ preventScroll: true });
  }

  function resetAll() {
    app.querySelectorAll('.booking__form input').forEach((el) => { el.checked = false; el.disabled = false; });
    Object.assign(state, { insurance: null, doctor: null, reason: null, week: 0, slot: null, mode: 'practice' });
    updateReasonAvailability();
    renderCalendar();
    app.querySelector('input[name="insurance"]').focus({ preventScroll: true });
    app.scrollIntoView({ block: 'start', behavior: NS.reducedMotion ? 'auto' : 'smooth' });
  }

  /* Create a calendar file (.ics) locally in the browser */
  function downloadIcs() {
    const s = state.slot.start;
    const e = new Date(s.getTime() + state.reason.minutes * 60000);
    const stamp = (d) => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00';
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NeverSick demo//EN', 'BEGIN:VEVENT',
      'UID:' + Date.now() + '@neversick.example',
      'DTSTAMP:' + stamp(new Date()), 'DTSTART:' + stamp(s), 'DTEND:' + stamp(e),
      'SUMMARY:NeverSick (demo) – ' + state.reason.label,
      'LOCATION:' + (state.mode === 'video' ? 'Video consultation' : 'Musterstraße 12, 10115 Berlin (fictional)'),
      'DESCRIPTION:Demo appointment with ' + state.slot.doctor.name + '. Fictional practice – student project.',
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'neversick-appointment.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- Events ----------------------------------------------- */
  // Steps 1–3: any change updates the calendar right away
  app.querySelector('.booking__form').addEventListener('change', (e) => {
    const { name, value } = e.target;
    if (name === 'insurance') state.insurance = NS.insurance.find((i) => i.id === value);
    if (name === 'doctor') { state.doctor = value; updateReasonAvailability(); }
    if (name === 'reason') state.reason = NS.reasons.find((r) => r.id === value);
    state.week = 0;
    renderCalendar();
  });
  app.querySelector('.booking__form').addEventListener('submit', (e) => e.preventDefault());

  // Step 4: browse weeks and pick a time
  calendarEl.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-week]');
    if (nav && !nav.disabled) {
      const dir = nav.dataset.week;
      state.week += Number(dir);
      renderCalendar();
      const again = calendarEl.querySelector('[data-week="' + dir + '"]:not(:disabled)') || calendarEl.querySelector('.slot-week__nav:not(:disabled)');
      if (again) again.focus();
      return;
    }
    const btn = e.target.closest('[data-slot]');
    if (!btn || btn.disabled) return;
    const [di, si] = btn.dataset.slot.split('-').map(Number);
    state.slot = days[di].slots[si];
    calendarEl.querySelectorAll('[data-slot]').forEach((b) => {
      b.classList.toggle('is-chosen', b === btn);
      b.setAttribute('aria-pressed', String(b === btn));
    });
    showSummary();
  });

  // Step 5: video or practice, confirm, and the buttons after confirming
  summaryEl.addEventListener('change', (e) => { if (e.target.name === 'mode') state.mode = e.target.value; });
  summaryEl.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]');
    if (!act) return;
    if (act.dataset.act === 'confirm') showConfirmation();
    if (act.dataset.act === 'ics') downloadIcs();
    if (act.dataset.act === 'again') resetAll();
  });

  renderCalendar();
});
