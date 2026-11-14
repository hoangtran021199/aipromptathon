/* =====================================================================
   NeverSick – shared JavaScript (loaded on every page)
   ---------------------------------------------------------------------
   Small, independent features:
     1. Mark that JS is available (lets CSS hide/show things safely)
     2. Mobile navigation toggle
     3. Highlight today's row in opening-hours tables
     4. Fade-in animation when sections scroll into view
     5. Accordion (used on the FAQ page)
     6. Current year in the footer
   Nothing here sends data anywhere, and nothing stores cookies.
   ===================================================================== */

document.documentElement.classList.add('js');

document.addEventListener('DOMContentLoaded', () => {

  /* ---- 2. Mobile navigation ---------------------------------------- */
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('site-nav');

  if (toggle && nav) {
    const setOpen = (open) => {
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    };

    toggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));

    // Close the menu when keyboard focus moves out of it (e.g. tabbing past the last link)
    nav.addEventListener('focusout', (e) => {
      if (nav.classList.contains('is-open') && e.relatedTarget && !nav.contains(e.relatedTarget) && e.relatedTarget !== toggle) {
        setOpen(false);
      }
    });

    // Close the menu with the Escape key and return focus to the button
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) {
        setOpen(false);
        toggle.focus();
      }
    });
  }

  /* ---- 3. Today's opening hours ------------------------------------ */
  // Rows need data-day="1" (Monday) … data-day="0" (Sunday)
  const today = new Date().getDay();
  document.querySelectorAll(`.hours tr[data-day="${today}"]`).forEach((row) => {
    row.classList.add('is-today');
    const label = row.querySelector('th');
    if (label) label.insertAdjacentHTML('beforeend', ' <span class="visually-hidden">(today)</span>');
  });

  /* ---- 4. Scroll reveal -------------------------------------------- */
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    // threshold 0 = trigger as soon as any part is visible
    // (important for tall cards on small screens)
    }, { threshold: 0, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  /* ---- 5. Accordion ------------------------------------------------- */
  // Markup: <button class="accordion__trigger" aria-expanded="false" aria-controls="id">
  //         <div id="id" class="accordion__panel">…</div>
  // Answers are visible in the HTML (good for no-JS users and for crawlers);
  // here we collapse them on load.
  document.querySelectorAll('.accordion__trigger').forEach((btn) => {
    const startPanel = document.getElementById(btn.getAttribute('aria-controls'));
    if (startPanel && btn.getAttribute('aria-expanded') !== 'true') startPanel.hidden = true;

    btn.addEventListener('click', () => {
      const panel = document.getElementById(btn.getAttribute('aria-controls'));
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      if (panel) panel.hidden = open;
    });
  });

  /* ---- 6. Footer year ---------------------------------------------- */
  document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
});
