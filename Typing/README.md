<div align="center">

# ⌨️ Typeora — Typing Studio

**A private, local-first typing studio for deliberate practice.**

[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![JavaScript](https://img.shields.io/badge/Vanilla_JS-F7DF1E?style=for-the-badge&logo=javascript&logoColor=111111)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![IndexedDB](https://img.shields.io/badge/Storage-IndexedDB-4F46E5?style=for-the-badge&logo=databricks&logoColor=white)](#-data--privacy)
[![Offline Ready](https://img.shields.io/badge/Offline-Ready-16A34A?style=for-the-badge&logo=cloudflare&logoColor=white)](#-data--privacy)
[![Responsive](https://img.shields.io/badge/Responsive-360px%2B-8B5CF6?style=for-the-badge&logo=googlechrome&logoColor=white)](#-accessibility--compatibility)

*Add your own paragraphs, practise with real-time feedback, take an SSC-style timed test, and watch your speed and accuracy grow — all without an account, a server, or an internet connection.*

</div>

---

## ✨ Overview

**Typeora** is a complete typing studio that runs entirely in your browser. Everything — paragraphs, categories, practice history and settings — lives on **your device** in IndexedDB, with the app itself loading from simple static files. No frameworks, no build step, no telemetry.

It was designed around two things that matter when you want to type faster:

1. **A calm, distraction-free exam stage** that keeps your eyes on the passage and your hands on the keys.
2. **Honest, local progress tracking** that turns every session into useful insight.

---

## 🚀 Highlights

<table>
<tr>
<td width="50%" valign="top">

### 🖊️ Exam-Style Practice
- Dark, full-screen SSC-inspired typing stage
- Read-only passage panel with exact line-fit sizing
- Active-line highlight + quiet dimming of finished text
- **Automatic line-by-line scrolling** once you pass the top lines
- Backspace walks back one character and scrolls back naturally
- Pause / Resume, Restart, Finish early, Exit with leave guard
- Start overlay or just begin typing — your choice

</td>
<td width="50%" valign="top">

### ⏱️ Timed Typing Test
- Test lengths: **1, 5, 10, 15, 20, 30, 45, 60 minutes**
- Countdown starts on your first keystroke
- Live **Time Left** clock, WPM and accuracy
- Auto-submits when time runs out or the passage is complete
- Paste and drop are blocked while the test is active
- Instant graded result, saved to your history

</td>
</tr>
<tr>
<td valign="top">

### 📚 Personal Paragraph Library
- Write or paste your own passages
- Categories, difficulty ratings and full-text search
- Filter, sort, paginate, edit and delete
- Built-in and custom categories
- Highlighted navigation to recently added paragraphs

</td>
<td valign="top">

### 📈 Real Progress Analytics
- Personal bests and session comparisons on every result screen
- Detailed history with a per-session breakdown modal
- Statistics page with trends and verdicts
- **Four interactive SVG charts:** WPM over time, accuracy over time, daily practice duration, and weekly activity

</td>
</tr>
<tr>
<td valign="top">

### 💾 Backup, Export & Import
- Export paragraphs, sessions, or everything as JSON
- Validated import with clear error messages
- Merge or replace your workspace
- Duplicate detection and a preview of what will change
- Invalid or malformed files never touch your data

</td>
<td valign="top">

### 🎨 Personalisation
- Light, dark and system themes
- Four typing colour presets: Classic, Ocean, Colour-blind friendly, High contrast
- Typing font size from **16 px to 40 px**
- Optional countdown (off / 3 s / 5 s)
- Sounds, keyboard clicks, auto-scroll, paste control and live-stat toggles

</td>
</tr>
</table>

---

## 🧭 App Routes

Typeora is a single-page app with hash-based routing. No server configuration is needed.

| Route | Page | What it does |
| :--- | :--- | :--- |
| `#/dashboard` | **Dashboard** | Greeting, quick actions, recent paragraphs and recent sessions |
| `#/practice` | **Typing Practice** | Exam-style practice session on a chosen or random paragraph |
| `#/test` | **Timed Test** | Timed copy-typing test with automatic grading |
| `#/library` | **My Paragraphs** | Search, filter, sort, edit and delete your passages |
| `#/add` | **Add Paragraph** | Create a new paragraph for practice and tests |
| `#/history` | **Practice History** | Every saved practice and test session |
| `#/statistics` | **Statistics** | Personal bests, averages, trends and charts |
| `#/settings` | **Settings** | Profile, appearance, typing preferences and data tools |

---

## 🖥️ Getting Started

### Option 1 — Just open it

Open **`index.html`** in a modern browser. That's it. Typeora works directly from `file://` — no install, no build, no dependencies.

### Option 2 — Serve it locally (recommended for consistent browser storage)

```bash
# Any static file server works. For example:
python -m http.server 4173
# → http://localhost:4173
```

```bash
# …or with Node.js
npx serve .
```

> **Tip:** Using the same URL and port (e.g. `http://localhost:4173`) each time keeps your IndexedDB workspace consistent across visits.

---

## 🕹️ How to Use

### Practise a paragraph

1. Open **Typing Practice** from the sidebar, the dashboard, or press **Ctrl / ⌘ + K**.
2. Press **Start practice** — or simply start typing.
3. Retype the passage shown in the top panel inside the typing box.
4. Press **Enter** for line breaks and **Backspace** to correct the previous character.
5. Finish the passage, or select **Finish** to save a partial session.

When a paragraph is longer than the passage panel, the panel **follows your active line automatically** — moving up one line at a time and keeping two finished lines above your cursor. You can still scroll with the mouse wheel whenever you like; your next keystroke brings you back to the active line.

### Take a timed test

1. Open **Timed Test** from the sidebar.
2. Choose a **Test length** (1–60 minutes).
3. Click into the typing box and start typing — the countdown begins with your first keystroke.
4. Submit early if you finish the passage; otherwise the test auto-submits when time expires.
5. Review your WPM, accuracy, completion and per-character breakdown, then try again or return to your library.

### Track your progress

- Every completed or partial session is saved locally to **Practice History**.
- The **Results** screen compares your performance with your best previous result on the same paragraph.
- **Statistics** aggregates all sessions into personal bests, averages, practice consistency, trend verdicts and live charts.

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl / ⌘ + K` | Jump straight to Typing Practice (outside inputs) |
| `Enter` | Commit a line break in the passage |
| `Backspace` | Undo the previous character and re-open it for correction |
| `Esc` | Cancel a countdown, close the mobile menu, or dismiss a dialog |
| `Tab` / `Shift + Tab` | Move focus through controls and inside dialogs |

---

## 🗄️ Data & Privacy

Typeora is **local-first by design**.

- **Nothing leaves your browser.** There is no backend, no account system, no analytics and no third-party requests.
- **Fonts are bundled locally** (`assets/fonts`) rather than fetched from a CDN, so the app is fully usable offline.
- **IndexedDB** database `typeora_db` stores:

| Store | Contents |
| :--- | :--- |
| `paragraphs` | Title, content, category, difficulty, practice count, timestamps |
| `categories` | Built-in and custom paragraph categories |
| `sessions` | WPM, accuracy, CPM, completion, character counts, active duration, partial flags |
| `settings` | Profile, theme, typing preferences |

- **Automatic fallback:** if IndexedDB is blocked (for example in strict private browsing modes), Typeora transparently falls back to `localStorage` so the app stays usable.
- **Active time only (Practice):** the practice timer stops while you are paused or away from the tab, so pauses never lower your WPM or inflate your daily practice duration.

> ⚠️ Clearing your browser's site data will erase your local workspace. Use **Settings → Backup & Restore** to export a JSON backup before clearing data or switching devices.

---

## 🎨 Design System

| Token | Choice |
| :--- | :--- |
| **Typography** | Inter (UI) · JetBrains Mono (numbers & code) · Georgia / serif (exam passages) |
| **Accent** | Indigo → Violet gradient |
| **Themes** | Light, Dark, System |
| **Typing colours** | Classic · Ocean · Colour-blind friendly · High contrast |
| **Exam stage** | Always-dark `#121212` surface with green `#4CAF50` actions |
| **Layout** | Responsive from 360 px phones to ultrawide desktops |

The **typing stages** for Practice and Timed Test use the focused SSC-style exam skin (no sidebar or topbar while typing), while the Dashboard, Library, History, Statistics, Settings and Results screens use Typeora's themed card layout.

---

## 🧱 Tech Stack

| Layer | Technology |
| :--- | :--- |
| Markup | Semantic HTML5 |
| Styling | Modern CSS3 — custom properties, grid, flexbox, `:has()`, `color-mix()`, container-aware responsive rules |
| Logic | Vanilla JavaScript (ES5-friendly modules, IIFE namespaces, zero dependencies) |
| Storage | IndexedDB with automatic `localStorage` fallback |
| Charts | Hand-built animated SVG charts (no chart library) |
| Icons & fonts | Inline SVG icon set and self-hosted WOFF2 fonts |
| Build | **None** — edit and refresh |

---

## 📁 Project Structure

```text
Typing/
├── index.html                  # App shell: sidebar, topbar, toast/modal roots, script order
├── assets/
│   ├── fonts/                  # Self-hosted Inter + JetBrains Mono (WOFF2)
│   └── icons/                  # Favicon
├── css/
│   ├── style.css               # Design tokens, themes, base components, typing colour presets
│   ├── dashboard.css           # Dashboard hero, quick actions, recent lists
│   ├── library.css             # Paragraph library + editor
│   ├── practice.css            # Exam-style practice stage, overlays, results, picker
│   ├── test.css                # Timed test stage and test results
│   ├── pages.css               # History, statistics, settings, modals, profiles
│   └── responsive.css          # Tablet/mobile breakpoints, including exam stage rules
└── js/
    ├── icons.js                # Inline SVG icon registry
    ├── utils.js                # Formatting, escaping, dates, helpers
    ├── charts.js               # Lightweight animated SVG chart engine
    ├── database.js             # IndexedDB + localStorage fallback data layer
    ├── backup.js               # Export, validation, merge/replace import
    ├── app.js                  # Router, shell, themes, settings propagation, modals, toasts
    ├── dashboard.js            # Dashboard page
    ├── paragraphs.js           # Paragraph library + add/edit editor
    ├── practice-view.js        # Practice page markup, overlays, results template
    ├── practice.js             # Practice typing engine, auto-scroll, timers, saving
    ├── test-mode.js            # Timed test engine, grading, test results
    ├── history.js              # Session history + session detail modal
    ├── statistics.js           # Aggregated metrics, trends, chart data
    ├── settings-view.js        # Settings page markup
    └── settings.js             # Settings interactions: profile, categories, backup UI
```

Each feature keeps **data, view and behaviour** in separate, focused files; pages register themselves with the shared router so new screens can be added without touching the shell.

---

## ♿ Accessibility & Compatibility

- Semantic landmarks (`aside`, `nav`, `main`, `header`), a **skip-to-content** link and labelled controls throughout.
- Dialogs use `role="dialog"`, focus trapping and focus restoration; live regions announce toasts and status changes.
- Full keyboard operation for Practice and Timed Test, including when focus slips off the typing box.
- Respects `prefers-reduced-motion` for scrolling and animations.
- Responsive layouts tested from **360 px** phones through tablets to wide desktops.
- Works in current Chrome, Edge, Firefox and Safari. JavaScript is required.

---

## ✅ Quality Checks

The app is exercised by end-to-end browser suites covering:

- Paragraph CRUD, library search/filter/sort/pagination and editor validation
- Practice flow: countdown, pause/resume, restart, partial finish, auto-scroll, auto-complete, results
- Timed Test flow: clock, grading, timeout, paste blocking, results and history
- Settings persistence, themes, colour presets, font size and category management
- Export / import validation, merge and replace modes
- Offline navigation with zero console or network errors
- Accessibility naming basics and responsive layouts at 360 px, 390 px, 768 px and desktop

---

<div align="center">

### Repository

[github.com/onlinechesseventsind-cmyk/Typing-DEO](https://github.com/onlinechesseventsind-cmyk/Typing-DEO)

**Built for one simple goal — becoming a better typist.**

`Typeora v1.0.0` · Offline ready

</div>
