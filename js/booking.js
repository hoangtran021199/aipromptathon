/* =====================================================================
   NeverSick – Booking assistant demo
   ---------------------------------------------------------------------
   A guided chat: reason → insurance → doctor → week view → (video?) →
   confirmation.
   Slots come from the hardcoded "database" NS.slotDB in data.js (a weekly
   template, so the dates are always in the near future):
     free    → bookable by everyone
     private → only bookable with private insurance (locked for statutory)
     busy    → already booked
   No data leaves the browser.
   ===================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('booking-chat');
  if (!root) return;

  const chat = new NS.Chat(root);
  let booking = {}; // what the user has chosen so far

  /* ---------- Date helpers ----------------------------------------- */
  const fmtDay = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const fmtLong = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const pad = (n) => String(n).padStart(2, '0');
  const timeOf = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());

  const DAYS_PER_WEEK = 5;  // the week view shows the next 5 opening days
  const MAX_WEEKS = 3;      // how far ahead the patient can browse

  /* Can this patient book a slot of this status? (free / private / busy) */
  const canBook = (status) => booking.insurance.sees.includes(status);

  /* The opening days for week number `week` (0 = starting today) */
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

  /* Read the slot "database" for one week and the chosen doctors.
     Returns [{ date, slots: [{ start, time, status, doctor }] }] */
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
      const slots = Object.values(byTime).sort((a, b) => a.start - b.start);
      return { date, slots };
    });
  }

  /* Count bookable slots in a week for a given insurance type */
  function countFor(days, insuranceId) {
    const sees = NS.insurance.find((i) => i.id === insuranceId).sees;
    return days.reduce((n, d) => n + d.slots.filter((s) => sees.includes(s.status)).length, 0);
  }

  const LOCK_ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

  /* ---------- Conversation steps ----------------------------------- */
  async function start() {
    chat.reset();
    booking = {};
    await chat.bot('<p>Hi, I\'m Nova, NeverSick\'s AI booking assistant. 👋</p><p>What\'s the reason for your visit?</p>', { delay: 500 });
    askReason();
  }

  function askReason() {
    chat.choices(
      NS.reasons.map((r) => ({ label: r.label, sub: r.hint, value: r.id })),
      pickReason
    );
  }

  async function pickReason(id) {
    const reason = NS.reasons.find((r) => r.id === id);
    booking.reason = reason;

    if (reason.redirect) {
      await chat.bot('<p>' + reason.redirect + '</p>');
      chat.choices([
        { label: 'Open the support chat', value: 'chat' },
        { label: 'Book something else', value: 'again' }
      ], (v) => {
        if (v === 'chat') { NS.selectTab('chatbot', { focusPanel: true }); }
        else { chat.bot('<p>Sure! What\'s the reason for your visit?</p>').then(askReason); }
      });
      return;
    }

    if (reason.note) await chat.bot('<p>' + reason.note + '</p>');

    await chat.bot('<p>How are you insured?</p>');
    chat.choices(
      NS.insurance.map((i) => ({ label: i.label, sub: i.sub, value: i.id })),
      pickInsurance
    );
  }

  async function pickInsurance(id) {
    booking.insurance = NS.insurance.find((i) => i.id === id);
    const reason = booking.reason;
    const ids = reason.doctors === 'all' ? NS.doctors.map((d) => d.id) : reason.doctors;
    await chat.bot('<p>Thanks. Do you have a preferred doctor?</p>');
    chat.choices(
      [{ label: 'No preference', sub: 'earliest free slot', value: 'any' }]
        .concat(ids.map((docId) => {
          const d = NS.doctors.find((x) => x.id === docId);
          return { label: d.name, sub: d.focus, value: d.id };
        })),
      (v) => pickDoctor(v === 'any' ? ids : [v])
    );
  }

  async function pickDoctor(ids) {
    booking.doctorIds = ids;
    const who = ids.length === 1 ? ' for ' + NS.doctors.find((d) => d.id === ids[0]).name : '';
    await chat.bot('<p>Here is the calendar' + who + ' (' + booking.reason.minutes + ' minutes). Pick a time:</p>');
    showWeek(0);
  }

  /* ---------- Week view: the "database" as a small calendar ---------- */
  function showWeek(week) {
    const card = document.createElement('div');
    card.className = 'slot-week';
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', 'Appointment calendar');
    const run = chat.run;   // ignore clicks if the chat was restarted
    let active = true;
    let days = [];
    const several = booking.doctorIds.length > 1;

    function render() {
      days = loadWeek(week, booking.doctorIds);
      const gkv = countFor(days, 'gkv');
      const pkv = countFor(days, 'pkv');
      const mine = booking.insurance.id === 'gkv' ? gkv : pkv;
      const range = fmtDay.format(days[0].date) + ' – ' + fmtDay.format(days[days.length - 1].date);

      const summary = booking.insurance.id === 'gkv'
        ? '<strong>' + gkv + '</strong> free slots for you this week · privately insured patients would see <strong>' + pkv + '</strong>.'
        : '<strong>' + pkv + '</strong> free slots for you this week, including <strong>' + (pkv - gkv) + '</strong> reserved for private patients.';

      card.innerHTML =
        '<div class="slot-week__head">' +
          '<button type="button" class="slot-week__nav" data-week="-1"' + (week === 0 ? ' disabled' : '') + ' aria-label="Earlier week">‹</button>' +
          '<strong>' + range + '</strong>' +
          '<button type="button" class="slot-week__nav" data-week="1"' + (week >= MAX_WEEKS - 1 ? ' disabled' : '') + ' aria-label="Later week">›</button>' +
        '</div>' +
        '<p class="slot-week__summary" aria-live="polite">' + summary + '</p>' +
        '<div class="slot-week__days">' +
        days.map((d, di) =>
          '<div class="slot-day"><h4>' + fmtDay.format(d.date) + '</h4>' +
          (d.slots.length
            ? '<ul>' + d.slots.map((s, si) => '<li>' + slotHtml(s, di, si) + '</li>').join('') + '</ul>'
            : '<p class="slot-day__none">' + (d.date.toDateString() === new Date().toDateString() ? 'No more slots today' : 'No consultations') + '</p>') +
          '</div>'
        ).join('') +
        '</div>' +
        '<ul class="slot-week__legend" aria-label="Legend">' +
          '<li><span class="slot slot--free">09:00</span> free</li>' +
          (booking.insurance.id === 'gkv'
            ? '<li><span class="slot slot--locked">' + LOCK_ICON + '09:00</span> reserved for private patients</li>'
            : '<li><span class="slot slot--private">09:00</span> private-patient slot</li>') +
          '<li><span class="slot slot--busy"><s>09:00</s></span> booked</li>' +
        '</ul>' +
        '<p class="slot-week__note">Example data (hardcoded). Many practices in Germany keep extra slots for privately insured patients; this demo makes that difference visible.</p>';

      if (!mine) {
        card.querySelector('.slot-week__summary').insertAdjacentHTML('beforeend', ' No free slots this week. Try the next week.');
      }
    }

    function slotHtml(s, di, si) {
      const label = fmtDay.format(s.start) + ', ' + s.time + ' with ' + s.doctor.name;
      const who = several ? '<small>' + s.doctor.name.split(' ').pop() + '</small>' : '';
      if (canBook(s.status)) {
        const cls = s.status === 'private' ? 'slot slot--private' : 'slot slot--free';
        return '<button type="button" class="' + cls + '" data-slot="' + di + '-' + si + '" aria-label="' + label + '">' + s.time + who + '</button>';
      }
      if (s.status === 'private') {
        return '<span class="slot slot--locked" title="Reserved for private patients">' + LOCK_ICON + s.time + who +
               '<span class="visually-hidden"> reserved for private patients</span></span>';
      }
      return '<span class="slot slot--busy"><s>' + s.time + '</s>' + who + '<span class="visually-hidden"> booked</span></span>';
    }

    card.addEventListener('click', (e) => {
      if (!active || run !== chat.run) return;
      const nav = e.target.closest('[data-week]');
      if (nav && !nav.disabled) {
        week += Number(nav.dataset.week);
        render();
        const again = card.querySelector('[data-week="' + nav.dataset.week + '"]:not(:disabled)') || card.querySelector('.slot-week__nav:not(:disabled)');
        if (again) again.focus();
        return;
      }
      const btn = e.target.closest('[data-slot]');
      if (!btn) return;
      const [di, si] = btn.dataset.slot.split('-').map(Number);
      const slot = days[di].slots[si];
      active = false;
      card.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      btn.classList.add('is-chosen');
      chat.userActive = true;
      chat.user(fmtDay.format(slot.start) + ', ' + slot.time + ' with ' + slot.doctor.name);
      pickSlot(slot);
    });

    render();
    chat.add(card);
    if (chat.userActive) {
      const first = card.querySelector('[data-slot]') || card.querySelector('.slot-week__nav:not(:disabled)');
      if (first) first.focus({ preventScroll: true });
    }
  }

  async function pickSlot(slot) {
    booking.slot = slot;
    if (booking.reason.video) {
      await chat.bot('<p>This appointment can also be a video consultation. What do you prefer?</p>');
      chat.choices([
        { label: 'In the practice', value: 'practice' },
        { label: 'Video consultation', value: 'video' }
      ], (v) => { booking.mode = v; askConfirm(); });
    } else {
      booking.mode = 'practice';
      askConfirm();
    }
  }

  async function askConfirm() {
    const s = booking.slot;
    await chat.bot(
      '<p>Please check your appointment:</p><ul>' +
      '<li><strong>' + NS.escape(booking.reason.label) + '</strong></li>' +
      '<li>' + fmtLong.format(s.start) + ' at ' + timeOf(s.start) + '</li>' +
      '<li>' + s.doctor.name + ' · ' + (booking.mode === 'video' ? 'video consultation' : 'in the practice') + '</li>' +
      '<li>' + booking.insurance.label + ' (' + booking.insurance.sub + ')</li></ul>' +
      '<p>In a real practice I\'d now ask for your name and insurance details. <strong>This demo doesn\'t ask for any personal data.</strong></p>'
    );
    chat.choices([
      { label: 'Confirm appointment', value: 'ok' },
      { label: 'Choose another time', value: 'back' }
    ], (v) => {
      if (v === 'ok') confirm();
      else chat.bot('<p>No problem. Here is the calendar again:</p>').then(() => showWeek(0));
    });
  }

  async function confirm() {
    const s = booking.slot;
    const ref = 'NS-' + (1000 + Math.floor(Math.random() * 9000));
    await chat.bot('<p>Done! Your appointment is booked. ✅</p>', { delay: 900 });

    const card = document.createElement('div');
    card.className = 'confirm-card';
    card.innerHTML =
      '<h3><svg aria-hidden="true"><use href="#i-check"/></svg> Appointment confirmed (demo)</h3>' +
      '<dl>' +
      '<dt>Reason</dt><dd>' + NS.escape(booking.reason.label) + '</dd>' +
      '<dt>Date</dt><dd>' + fmtLong.format(s.start) + '</dd>' +
      '<dt>Time</dt><dd>' + timeOf(s.start) + ' (' + booking.reason.minutes + ' min)</dd>' +
      '<dt>Doctor</dt><dd>' + s.doctor.name + '</dd>' +
      '<dt>Insurance</dt><dd>' + booking.insurance.label + ' (' + booking.insurance.id.toUpperCase() + ')</dd>' +
      '<dt>Where</dt><dd>' + (booking.mode === 'video' ? 'Video consultation (link by text message)' : 'NeverSick, Musterstraße 12, 2nd floor') + '</dd>' +
      '<dt>Booking no.</dt><dd>' + ref + '</dd>' +
      '</dl>' +
      '<p>A reminder would be sent the day before. Nothing was actually booked or sent.</p>';
    chat.add(card);

    const bring = booking.insurance.id === 'gkv'
      ? 'Please bring your health insurance card (eGK).'
      : 'Please bring your insurance details. As a private patient you\'ll get an invoice after the visit.';
    await chat.bot('<p>' + bring + ' If your symptoms get much worse before then, call 116 117, or 112 in an emergency.</p><p>Can I help with anything else?</p>');
    chat.choices([
      { label: 'Add to my calendar', sub: 'downloads an .ics file', value: 'ics' },
      { label: 'Book another appointment', value: 'again' }
    ], (v) => {
      if (v === 'ics') {
        downloadIcs();
        chat.bot('<p>Your calendar file is ready. It was created in your browser, so nothing was sent anywhere. Get well soon!</p>')
          .then(() => chat.choices([{ label: 'Book another appointment', value: 'again' }], start));
      } else {
        start();
      }
    });
  }

  /* Create a calendar file (.ics) locally in the browser */
  function downloadIcs() {
    const s = booking.slot.start;
    const e = new Date(s.getTime() + booking.reason.minutes * 60000);
    const stamp = (d) => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00';
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NeverSick demo//EN', 'BEGIN:VEVENT',
      'UID:' + Date.now() + '@neversick.example',
      'DTSTAMP:' + stamp(new Date()), 'DTSTART:' + stamp(s), 'DTEND:' + stamp(e),
      'SUMMARY:NeverSick (demo) – ' + booking.reason.label,
      'LOCATION:' + (booking.mode === 'video' ? 'Video consultation' : 'Musterstraße 12, 10115 Berlin (fictional)'),
      'DESCRIPTION:Demo appointment with ' + booking.slot.doctor.name + '. Fictional practice – student project.',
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

  root.querySelector('.chat__reset').addEventListener('click', () => { chat.userActive = true; start(); });
  start();
});
