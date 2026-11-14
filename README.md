# NeverSick – the doctor's office of the future

A website for **NeverSick**, a *fictional* general practice (family doctor / GP) in Berlin.
It shows how AI can support a doctor's office in five areas:

1. **AI-ready website (GEO)**: so AI assistants like ChatGPT, Gemini and Perplexity understand, quote and recommend the practice
2. **AI phone assistant**
3. **AI calendar booking**
4. **AI first-level support** (FAQ, prescriptions, sick notes, opening hours)
5. **AI triage** before the patient sees a doctor

> **Student project:** AWE Promptathon.wtf II, HTW Berlin, WS 2026/27.
> NeverSick is fictional. All names, addresses and phone numbers are invented. It is not a real medical service.

**Tech:** plain HTML, CSS and vanilla JavaScript. No build step, no backend, no cookies, no tracking, no external requests. The site runs on any static host (e.g. GitHub Pages).

---

## Folder structure

```
/
├── index.html        Home: hero, quick actions, "About NeverSick" fact box, patient journey, hours
├── about.html        Practice, team (fictional) and referral network
├── services.html     Services, each with a note on where AI helps
├── ai.html           "AI in our practice": the 5 areas (how it works / benefits / limits),
│                     patient journey and Responsible AI principles
├── demos.html        The 4 interactive demos (in tabs)
├── faq.html          FAQ (accordion + FAQPage structured data)
├── contact.html      Address, phone, hours, map placeholder, emergency numbers
├── privacy.html      Privacy note for this demo site
├── 404.html          "Page not found" page (GitHub Pages uses it automatically)
│
├── llms.txt          Plain-text summary of the practice for AI crawlers (GEO)
├── robots.txt        Allows all crawlers, including AI crawlers, and points to the sitemap
├── sitemap.xml       List of all pages for search engines
├── .nojekyll         Tells GitHub Pages to serve the files as they are
│
├── css/
│   └── style.css     ALL styles. Colours and fonts are "design tokens" at the top
├── js/
│   ├── main.js       Shared: mobile menu, fade-in, accordion, today's opening hours
│   ├── data.js       ALL demo content: doctors, appointment types, FAQ answers,
│   │                 emergency words, triage questions, phone script
│   ├── demos.js      Tabs on the demos page + a small chat helper
│   ├── booking.js    Booking assistant demo
│   ├── chatbot.js    Support chatbot demo
│   ├── triage.js     Symptom check demo
│   └── phone.js      Phone assistant demo
└── assets/
    ├── logo.svg, favicon.svg
    └── og-image.png  Preview image when the link is shared (1200 × 630)
```

---

## View it on your computer

The pages work when you double-click `index.html`. For everything to behave exactly as it will online, start a small local web server in the project folder:

```bash
python -m http.server 8080
```

Then open <http://localhost:8080> in your browser. (Alternative with Node.js: `npx serve`.)

---

## Publish on GitHub Pages (free)

The site is set up for **`https://hoangtran021199.github.io/neversick/`**. All absolute links
(canonical URLs, Open Graph tags, JSON-LD, `llms.txt`, `robots.txt`, `sitemap.xml`) already use this address.

1. **Create a repository** at [github.com/new](https://github.com/new) named **`neversick`**. Make it **public**,
   and don't add a README, .gitignore or licence (the repository must start empty).
2. **Push the code** from the project folder (the local git repository already exists):
   ```bash
   git remote add origin https://github.com/hoangtran021199/neversick.git
   git push -u origin main
   ```
   Alternatively, upload in the browser: on the repository page click **Add file → Upload files** and drag in all files and folders.
3. **Turn on Pages:** in the repository go to **Settings → Pages**. Under *Build and deployment* choose
   **Source: Deploy from a branch**, **Branch: `main`**, folder **`/ (root)`**, then **Save**.
4. After about a minute, the site is live at **<https://hoangtran021199.github.io/neversick/>**.
   Share this link with the lecturer. It works outside the HTW network.

**Moving the site to another address?** Use "Find and replace in files" (VS Code: `Ctrl+Shift+H`) to replace
`https://hoangtran021199.github.io/neversick/` with the new address in all `*.html` files, `llms.txt`, `robots.txt` and `sitemap.xml`.

**After publishing, you can check:**
- `…/llms.txt`, `…/robots.txt` and `…/sitemap.xml` open in the browser
- the structured data with Google's [Rich Results Test](https://search.google.com/test/rich-results) or the [Schema.org validator](https://validator.schema.org/)
- the link preview, by pasting the URL into a chat app

---

## How to edit

| I want to change… | Where |
|---|---|
| Colours, fonts, corner radius | `css/style.css`, block **1. Design tokens** at the top |
| Texts on a page | directly in the `.html` file (sections are marked with comments) |
| Doctors, appointment types, booking slots | `js/data.js` → `NS.doctors`, `NS.reasons`, `NS.openingHours` |
| Support chatbot answers | `js/data.js` → `NS.faq` (question, keywords, answer, follow-up questions) |
| Triage questions | `js/data.js` → `NS.triage` (the rules are in `js/triage.js`, function `decide()`) |
| Phone call transcript | `js/data.js` → `NS.phoneScript` and `NS.phoneActions` |
| FAQ page | `faq.html`: copy an `accordion__item` block. **Also update the `FAQPage` part of the JSON-LD in the `<head>`** so both match |
| Opening hours | appear in several places: `index.html` (table, fact box, JSON-LD), `contact.html` (table, JSON-LD), `faq.html`, `llms.txt`, and in `js/data.js` (`NS.openingHours` and the FAQ answer) |

**Header and footer** are copied into every page, because there is no build step. If you change the menu or the footer, change it in all `.html` files (Find and replace in files makes this quick).

**Icons** are line icons defined once per page in a hidden `<svg>` block at the top of `<body>` and used like this: `<svg><use href="#i-calendar"/></svg>`.

---

## GEO & SEO measures

GEO (Generative Engine Optimization) means making content easy for AI assistants to find, understand and cite.

- **Structured data (Schema.org JSON-LD)** on every page: `MedicalClinic` with address, opening hours (`OpeningHoursSpecification`), services and fictional `Physician`s, plus `FAQPage`, `BreadcrumbList` and `MedicalWebPage`. All describe the same practice via one shared `@id`.
- **"About NeverSick" fact box** on the home page: short, factual, quotable sentences.
- **`llms.txt`**: a plain-text summary written for AI crawlers.
- **`robots.txt`**: explicitly allows AI crawlers (GPTBot, PerplexityBot, Google-Extended, ClaudeBot …).
- **Semantic HTML:** landmarks (`header`, `nav`, `main`, `footer`), one `h1` per page, clear heading order.
- **FAQ in plain HTML**, readable without JavaScript (many crawlers don't run scripts).
- **Meta tags:** title, description, canonical URL, Open Graph and Twitter card with a preview image, `sitemap.xml`.
- **Fiction made clear for machines too:** the JSON-LD descriptions, `llms.txt` and the FAQ all say it's a fictional student project, so AI tools don't present it as a real practice.

## Accessibility

- Colour contrast meets WCAG AA (primary teal `#0F766E` on white = 5.4 : 1)
- "Skip to content" link, visible focus outlines, everything usable by keyboard
- Tabs, accordion and menu with correct ARIA attributes; arrow keys work in the tabs
- Chat messages are announced to screen readers (`role="log"`, `aria-live`)
- Decorative icons are hidden from screen readers; the map has a text description
- Reduced animations when the system asks for less motion (`prefers-reduced-motion`)
- Responsive down to 320 px wide

## Safety & privacy rules (from the briefing)

- Footer on every page: *"Fictional practice – student project, HTW Berlin. Not a real medical service."*
- **Triage demo:** a red 112 bar is always visible, warning signs are asked first, "not sure" always leads to the more urgent level, it **never** gives a diagnosis, and every result shows a disclaimer.
- **Support chatbot:** detects emergency words and shows 112 / 116 117 first, and never gives medical advice.
- **No data is sent anywhere:** no forms that submit, no cookies, no analytics, no external fonts, maps or scripts.
- The phone number 030 23125 456 is from a range the German Federal Network Agency reserves for film and TV. The address is marked as fictional everywhere.

---

## Design decisions (for the documentation)

| Decision | Why |
|---|---|
| Plain HTML/CSS/JS, no framework | Free hosting on GitHub Pages, no build step, easy for non-experts to edit |
| Teal = practice, **blue = AI only** | AI features are recognisable at a glance (transparency, in the spirit of the EU AI Act) |
| System fonts, no Google Fonts | No requests to third parties (privacy) and faster loading |
| Icons and abstract shapes instead of photos | Briefing: no stock-photo clichés; also keeps the site light |
| Initials instead of team photos | Fictional people should not have realistic faces |
| CSS map instead of Google Maps | An embedded map would set cookies and send data to Google |
| Demo content in one file (`data.js`) | Texts can be changed without touching the logic |
| Booking slots are generated from opening hours | Dates are always in the near future and the same on every visit (predictable when presenting) |
| Chatbot = keyword matching, honestly labelled | No API keys or costs; the page explains how a real system would work |
| FAQ visible in HTML, collapsed by JS | Works without JavaScript and is readable for crawlers |
