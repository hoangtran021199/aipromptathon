/* =====================================================================
   NeverSick – Booking assistant demo
   ---------------------------------------------------------------------
   A guided chat: reason → doctor → time slot → (video?) → confirmation.
   Free slots are generated from the mock data in data.js, so the demo
   always shows dates in the near future. No data leaves the browser.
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

  /* Simple repeatable "random" number, so the same slots are free on every visit */
  function pseudoRandom(text) {
    let h = 0;
    for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return h % 100;
  }

  /* Find free slots in the next 14 days for the given doctors */
  function findSlots(reason, doctorIds) {
    const slots = [];
    const earliest = new Date(Date.now() + 60 * 60 * 1000); // not sooner than in 1 hour
    const day = new Date();
    day.setHours(0, 0, 0, 0);

    for (let i = 0; i < 14 && slots.length < 40; i++) {
      const hours = NS.openingHours[day.getDay()];
      if (hours) {
        for (let m = hours[0] * 60; m + reason.minutes <= hours[1] * 60; m += 15) {
          if (m >= 12 * 60 && m < 13 * 60) continue; // lunch break
          const start = new Date(day);
          start.setMinutes(m);
          if (start < earliest) continue;
          for (const id of doctorIds) {
            const doc = NS.doctors.find((d) => d.id === id);
            if (!doc.days.includes(day.getDay())) continue;
            if (pseudoRandom(id + start.toISOString()) < 18) { // about 1 in 5 slots is free
              slots.push({ start, doctor: doc });
              break; // one doctor per time is enough
            }
          }
        }
      }
      day.setDate(day.getDate() + 1);
    }
    return slots;
  }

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

    const ids = reason.doctors === 'all' ? NS.doctors.map((d) => d.id) : reason.doctors;
    await chat.bot('<p>Do you have a preferred doctor?</p>');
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
    booking.slots = findSlots(booking.reason, ids);
    booking.page = 0;
    const who = ids.length === 1 ? ' with ' + NS.doctors.find((d) => d.id === ids[0]).name : '';
    await chat.bot('<p>Here are the next free slots' + who + ' (' + booking.reason.minutes + ' minutes):</p>');
    showSlots();
  }

  function showSlots() {
    const pageSize = 6;
    const list = booking.slots.slice(booking.page * pageSize, (booking.page + 1) * pageSize);
    if (!list.length) {
      chat.bot('<p>Sorry, I couldn\'t find more free slots in the next two weeks. In a real practice, I\'d offer you a callback from our team.</p>')
        .then(() => chat.choices([{ label: 'Start again', value: 'r' }], start));
      return;
    }
    const options = list.map((s, i) => ({
      label: fmtDay.format(s.start) + ', ' + timeOf(s.start),
      sub: s.doctor.name,
      value: booking.page * pageSize + i
    }));
    options.push({ label: 'Show later times', value: 'more' });
    chat.choices(options, (v) => {
      if (v === 'more') {
        booking.page++;
        chat.bot('<p>Here are some later times:</p>').then(showSlots);
      } else {
        pickSlot(booking.slots[v]);
      }
    });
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
      '<li>' + s.doctor.name + ' · ' + (booking.mode === 'video' ? 'video consultation' : 'in the practice') + '</li></ul>' +
      '<p>In a real practice I\'d now ask for your name and insurance details. <strong>This demo doesn\'t ask for any personal data.</strong></p>'
    );
    chat.choices([
      { label: 'Confirm appointment', value: 'ok' },
      { label: 'Choose another time', value: 'back' }
    ], (v) => {
      if (v === 'ok') confirm();
      else { booking.page = 0; chat.bot('<p>No problem. Here are the available times again:</p>').then(showSlots); }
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
      '<dt>Where</dt><dd>' + (booking.mode === 'video' ? 'Video consultation (link by text message)' : 'NeverSick, Musterstraße 12, 2nd floor') + '</dd>' +
      '<dt>Booking no.</dt><dd>' + ref + '</dd>' +
      '</dl>' +
      '<p>A reminder would be sent the day before. Nothing was actually booked or sent.</p>';
    chat.add(card);

    await chat.bot('<p>Please bring your health insurance card. If your symptoms get much worse before then, call 116 117, or 112 in an emergency.</p><p>Can I help with anything else?</p>');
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
