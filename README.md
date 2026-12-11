# NeverSick – the doctor's office of the future

A website for **NeverSick**, a *fictional* general practice (family doctor / GP) in Berlin.
It shows how AI can support a doctor's office in five areas:

1. **AI-ready website (GEO)**: so AI assistants like ChatGPT, Gemini and Perplexity understand, quote and recommend the practice
2. **AI phone assistant** (concept only; the demo was removed)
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
├── demos.html        3 interactive demos (in tabs) + a link to Skin screening, which runs locally (see below)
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
│   ├── triage.js     Symptom check demo (scripted, works everywhere)
│   └── live-triage.js LIVE AI first assessment (MedGemma via the local server)
├── local-ai/         Only used for the LOCAL live-AI demo (see below)
│   ├── server.py     Local server: serves the site + forwards chats to Ollama
│   └── system_prompt.txt  The rules the AI assistant follows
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

## Live AI demo (local only): MedGemma + Ollama

On GitHub Pages the symptom check is the scripted demo. On your own laptop it can run with a **real medical AI model**, [MedGemma](https://developers.google.com/health-ai-developer-foundations/medgemma) by Google, through [Ollama](https://ollama.com). **No cloud API is used, and no data leaves the computer.**

### Start it (3 steps)

1. **Start Ollama.** Open the Ollama app; it runs in the background (tray icon). Check it with `ollama --version`.
2. **Download the model (once, 3.3 GB):**
   ```bash
   ollama pull medgemma:4b
   ```
3. **Start the local demo server** in the project folder, then open <http://localhost:8080/demos.html#triage>:
   ```bash
   python local-ai/server.py
   ```
   The Symptom check tab now shows the **Live AI** chat. Stop the server with `Ctrl + C`.

> Tip for the presentation: send one test message before recording. The first answer loads the model into memory (+20–60 s); after that it stays loaded for 30 minutes.

### Hardware

Tested on an Intel Core i7-8665U laptop (4 cores, no graphics card Ollama can use) with 16 GB RAM:

| | MedGemma v1 4B (`medgemma:4b`, default) | MedGemma 1.5 4B (`medgemma1.5`) |
|---|---|---|
| Memory while loaded (measured with `ollama ps`) | 2.9 GB RAM | 2.9 GB RAM |
| Hidden "thinking" before each reply | none | 300–1,100 tokens |
| Time per reply on this laptop | **20–45 s** | **1.5–5 min** |
| Red-flag reply (safety check in code) | under 1 s | under 1 s |

Minimum: 8 GB RAM (16 GB recommended), about 3.5 GB free disk per model. A supported graphics card (e.g. NVIDIA) or an Apple Silicon Mac makes replies much faster, but isn't required.

To try MedGemma 1.5 instead (slower), start the server like this:
```bash
set NEVERSICK_MODEL=medgemma1.5        (Windows cmd)
$env:NEVERSICK_MODEL="medgemma1.5"     (PowerShell)
python local-ai/server.py
```

### How it works

```
Browser (demos.html, js/live-triage.js)
   │  1. GET  /api/local-ai/status   → is Ollama running, is the model installed?
   │  2. POST /api/local-ai/chat     → the conversation (only user + assistant messages)
   ▼
local-ai/server.py  (Python standard library, listens on 127.0.0.1 only)
   │  • safety check: red-flag words → fixed "EMERGENCY, call 112" answer, no AI involved
   │  • adds the system prompt (local-ai/system_prompt.txt) + a step instruction:
   │      patient messages 1–2 → "ask 1–3 questions about …",  message 3 → "write the assessment"
   │  • removes hidden reasoning and stray instructions from the model's output
   ▼
Ollama (localhost:11434) → MedGemma, running on the laptop's CPU
```

If the local server isn't running (e.g. on GitHub Pages), the page automatically shows the scripted demo with the note *"Live AI only available in the local demo"*.

### Why these design decisions

| Decision | Why |
|---|---|
| Small Python proxy instead of the browser calling Ollama directly | Same address for site and API, so no CORS / `OLLAMA_ORIGINS` setup and no Ollama restart. Standard library only, nothing to install. The system prompt and safety logic can't be changed from the browser. |
| MedGemma v1 as default instead of 1.5 | MedGemma 1.5 always writes long hidden reasoning before answering. Ollama can't cut it short: its "think: false" option has no effect on this model, and the special end-of-reasoning token can't be inserted in raw mode (it's split into 5 text pieces). On a laptop CPU that means minutes per reply. |
| Red flags are checked by code, not by the AI | In tests, the 4B model rated clear stroke signs as "urgent" instead of "emergency". Safety-critical rules must not depend on a small model: the server answers "call 112" in under a second. |
| The server controls the conversation steps | Given only the prompt, the model gave an assessment straight away or repeated questions. A short instruction per step ("ask about duration and severity", then "assess now") made it reliable. |
| Hidden reasoning is never shown | It may contain guesses about illnesses. The assistant must never give diagnoses. |
| Streaming + progress indicator + Stop button | Answers take 20–45 s on a CPU. Text appears word by word, a timer explains the wait, and the user can stop. |
| No logging | The server never prints or saves chat content. Ollama runs locally; the chat exists only in the open browser tab. |

### Read aloud (text-to-speech)

The support chat, the live AI chat and the phone demo read their answers aloud automatically ([js/speech.js](js/speech.js)). Every answer gets a 🔊 **Read again** button, and **Sound on / off** in the chat header mutes it (remembered in the browser). In the phone demo, Nova and the caller speak with two different voices.

- It uses the browser's built-in speech (Web Speech API), so no extra AI model or server is needed, and it also works on GitHub Pages.
- **Privacy:** only voices that run **offline on the computer** are used. Online voices (Chrome's "Google …", Edge's "… Online (Natural)") would send the text to a cloud service, so they're skipped on purpose.
- Browsers only allow speech after the first click on the page, so the very first greeting may stay silent.
- **English voice:** the site is in English. If Windows only has German voices, English is read with a German accent. To add one: *Settings → Time & language → Speech → Manage voices → Add voices → English (United States)*, then restart the browser.

### Limits (honest list for the presentation)

- A 4B model can still make mistakes. It sometimes re-asks something the patient already said, or asks an unfitting question (e.g. pregnancy for an elderly patient).
- The red-flag check uses word lists. It catches clear phrases ("chest pain", "slurred speech"), but not every possible wording. The model and the "if unsure, choose the more urgent level" rule are the second line of defence.
- MedGemma is a research model and is **not approved for clinical use**. This is a student demo, not medical advice.

---

## Skin screening demo (local only): DermaTriage AI

The footer menu **Try the demos** has a fifth entry, **Skin screening**. It links to `http://localhost:8000/`,
so it **only works when the skin screening server runs on your own computer**. On GitHub Pages the link leads nowhere.

The skin screening demo (DermaTriage AI) is a separate project and is **not part of this repository**.
It uses a Python server (FastAPI) and an image classification model
([`Anwarkh1/Skin_Cancer-Image_Classification`](https://huggingface.co/Anwarkh1/Skin_Cancer-Image_Classification))
that runs on your computer.

### Download and install

1. **Get the project folder** `hautkrebs-demo` from the team (it contains `main.py` and `static/index.html`) and save it on your computer.
2. **Install Python 3.10 or newer** ([python.org](https://www.python.org/downloads/)). Check it with `python --version`.
3. **Install the packages** in the `hautkrebs-demo` folder (once; PyTorch is large, about 1–2 GB):
   ```bash
   pip install fastapi uvicorn python-multipart pillow transformers torch
   ```
4. **Start the server** in the `hautkrebs-demo` folder:
   ```bash
   uvicorn main:app --port 8000
   ```
   The first start downloads the model from Hugging Face (needs internet once), which takes a moment.
5. Open <http://localhost:8000/> or click **Skin screening** in the footer of the NeverSick site.
   Stop the server with `Ctrl + C`.

> The optional video avatar in the demo needs your own LiveAvatar API key in `main.py`.
> **Never commit an API key to this public repository.**

> Like the symptom check, this is a student demo, **not a medical device and not a diagnosis**.

---

## Publish on GitHub Pages (free)

The site is set up for **`https://hoangtran021199.github.io/aipromptathon/`**. All absolute links
(canonical URLs, Open Graph tags, JSON-LD, `llms.txt`, `robots.txt`, `sitemap.xml`) already use this address.

The code lives in the public repository **<https://github.com/hoangtran021199/aipromptathon>**.

1. **Push changes** from the project folder:
   ```bash
   git push
   ```
2. **Turn on Pages (once):** in the repository go to **Settings → Pages**. Under *Build and deployment* choose
   **Source: Deploy from a branch**, **Branch: `main`**, folder **`/ (root)`**, then **Save**.
3. After about a minute, the site is live at **<https://hoangtran021199.github.io/aipromptathon/>**.
   Share this link with the lecturer. It works outside the HTW network.

**Moving the site to another address?** Use "Find and replace in files" (VS Code: `Ctrl+Shift+H`) to replace
`https://hoangtran021199.github.io/aipromptathon/` with the new address in all `*.html` files, `llms.txt`, `robots.txt` and `sitemap.xml`.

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
| Doctors, appointment types | `js/data.js` → `NS.doctors`, `NS.reasons`, `NS.openingHours` |
| Free / private-only / booked slots (the hardcoded "database") | `js/data.js` → `NS.slotDB` (a weekly template per doctor), `NS.insurance` (which slot types GKV / PKV patients can book), `NS.holidays` (closed days) |
| Support chatbot answers | `js/data.js` → `NS.faq` (question, keywords, answer, follow-up questions) |
| Triage questions | `js/data.js` → `NS.triage` (the rules are in `js/triage.js`, function `decide()`) |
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
| Booking slots come from a hardcoded weekly template (`NS.slotDB`) | Stands in for a database: dates are always in the near future and the same on every visit (predictable when presenting). Public holidays are skipped. |
| Statutory vs. private patients see different slots | Shows a real issue in German practices: many keep extra slots for private patients. The week view makes the difference visible (locked slots + "private patients would see N") and says it's example data. |
| Chatbot = keyword matching, honestly labelled | No API keys or costs; the page explains how a real system would work |
| FAQ visible in HTML, collapsed by JS | Works without JavaScript and is readable for crawlers |
