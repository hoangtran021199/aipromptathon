/* =====================================================================
   NeverSick – shared code for the demos page
   ---------------------------------------------------------------------
   1. Tabs: switch between the four demos (also via links like demos.html#triage)
   2. NS.Chat: a small helper that draws chat messages and answer buttons.
      Used by booking.js and chatbot.js.
   ===================================================================== */

window.NS = window.NS || {};

/* Shorter delays for people who prefer reduced motion */
NS.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
NS.wait = (ms) => new Promise((resolve) => setTimeout(resolve, NS.reducedMotion ? Math.min(ms, 150) : ms));

/* Turn user text into safe text (no HTML can be injected) */
NS.escape = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- 1. Tabs -------------------------------------------------- */
NS.initTabs = function () {
  const tabs = [...document.querySelectorAll('.tabs__tab')];
  const panels = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')));
  if (!tabs.length) return;

  function select(id, { focusPanel = false, updateHash = true } = {}) {
    tabs.forEach((tab, i) => {
      const active = panels[i].id === id;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[i].hidden = !active;
    });
    if (updateHash) history.replaceState(null, '', '#' + id);
    if (focusPanel) {
      const panel = document.getElementById(id);
      panel.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'start' });
    }
    document.dispatchEvent(new CustomEvent('ns:tab', { detail: id }));
  }
  NS.selectTab = select;

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(panels[i].id));
    // Arrow keys move between tabs (standard tab pattern)
    tab.addEventListener('keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % tabs.length;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + tabs.length) % tabs.length;
      if (e.key === 'Home') next = 0;
      if (e.key === 'End') next = tabs.length - 1;
      if (next !== null) { e.preventDefault(); tabs[next].focus(); select(panels[next].id); }
    });
  });

  // Links inside the demos that open another tab (data-open-tab="booking")
  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-open-tab]');
    if (!link) return;
    e.preventDefault();
    select(link.dataset.openTab, { focusPanel: true });
  });

  // Open the tab from the address (#booking, #chatbot, #triage, #phone)
  const fromHash = () => {
    const id = location.hash.slice(1);
    if (panels.some((p) => p.id === id)) { select(id, { updateHash: false }); return true; }
    return false;
  };
  if (fromHash()) {
    // Arriving from a link like demos.html#booking: show the tab bar too, not just the panel
    requestAnimationFrame(() => document.querySelector('.tabs__list').scrollIntoView({ block: 'start' }));
  } else {
    select(panels[0].id, { updateHash: false });
  }
  window.addEventListener('hashchange', () => { if (fromHash()) document.getElementById(location.hash.slice(1)).scrollIntoView({ block: 'start' }); });
};

/* ---------- 2. Chat helper ------------------------------------------ */
NS.Chat = class {
  constructor(root) {
    this.root = root;
    this.log = root.querySelector('.chat__log');
    this.run = 0;            // increases on reset, so old timers stop
    this.userActive = false; // only move focus after the user has interacted
  }

  scroll() { this.log.scrollTop = this.log.scrollHeight; }

  reset() { this.run++; this.log.innerHTML = ''; if (NS.speech) NS.speech.stop(); }

  add(el) { this.log.appendChild(el); this.scroll(); return el; }

  /* Show a message from the assistant (with "typing" dots first) */
  async bot(html, { delay, alert = false } = {}) {
    const run = this.run;
    const typing = document.createElement('div');
    typing.className = 'typing';
    typing.setAttribute('aria-hidden', 'true');
    typing.innerHTML = '<span></span><span></span><span></span>';
    this.add(typing);
    await NS.wait(delay ?? Math.min(450 + html.length * 6, 1300));
    typing.remove();
    if (run !== this.run) return null; // chat was restarted meanwhile
    const msg = document.createElement('div');
    msg.className = 'msg ' + (alert ? 'msg--alert' : 'msg--bot');
    msg.innerHTML = '<span class="msg__who">Nova · AI assistant</span>' + html;
    this.add(msg);
    if (NS.speech) NS.speech.attach(msg); // read aloud + "Read again" button (js/speech.js)
    this.scroll();
    return msg;
  }

  /* Show a message from the user (always plain text) */
  user(text) {
    const msg = document.createElement('div');
    msg.className = 'msg msg--user';
    msg.innerHTML = '<span class="visually-hidden">You: </span>' + NS.escape(text);
    return this.add(msg);
  }

  /* Show answer buttons. options = [{ label, sub?, value }] */
  choices(options, onPick) {
    const run = this.run;
    const wrap = document.createElement('div');
    wrap.className = 'choices';
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Choose an answer');
    options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice';
      btn.innerHTML = NS.escape(opt.label) + (opt.sub ? '<small>' + NS.escape(opt.sub) + '</small>' : '');
      btn.addEventListener('click', () => {
        if (run !== this.run) return;
        this.userActive = true;
        wrap.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        btn.classList.add('is-chosen');
        this.user(opt.label);
        onPick(opt.value, opt);
      });
      wrap.appendChild(btn);
    });
    this.add(wrap);
    if (this.userActive) wrap.querySelector('button').focus({ preventScroll: true });
    return wrap;
  }
};

document.addEventListener('DOMContentLoaded', NS.initTabs);
