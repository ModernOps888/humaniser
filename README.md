<p align="center">
  <img src="logo.jpg" alt="Humaniser" width="120" />
</p>

<h1 align="center">Humaniser</h1>

<p align="center">
  <strong>Make AI-generated text sound like a real person wrote it.</strong><br/>
  A zero-dependency, privacy-first web app that detects robotic AI writing patterns and rewrites them into plainer, more natural prose.
</p>

<p align="center">
  <a href="https://github.com/ModernOps888/humaniser/releases/tag/v2.6.3"><img src="https://img.shields.io/badge/release-v2.6.3-10b981" alt="Release v2.6.3" /></a>
  <img src="https://img.shields.io/badge/tests-43_passed-brightgreen" alt="Tests Passed" />
  <img src="https://img.shields.io/badge/dependencies-zero-brightgreen" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/voice_modes-6-00f0ff" alt="6 Voice Modes" />
  <img src="https://img.shields.io/badge/API-optional-blue" alt="API Optional" />
  <img src="https://img.shields.io/badge/license-MIT-orange" alt="MIT License" />
  <a href="https://infinitytechstack.uk/humaniser"><img src="https://img.shields.io/badge/Live_Workbench-infinitytechstack.uk-10b981" alt="Live Workbench" /></a>
</p>

> 🌐 **Live Interactive Workbench (Free, Zero Sign-Up)**: The Quick Fix engine in this repo is the full vanilla-JS port of the **Humaniser v2.6** engine behind [**infinitytechstack.uk/humaniser ->**](https://infinitytechstack.uk/humaniser) (6 voice modes, 603 AI words, 211 phrases, 153 scholarly overrides, 110 protected methodology terms, 48 semantic collocation shield patterns across 19 domain groups, Academic Citation/LaTeX/Currency/HTML/CLI Shield, Non-English Sentence Shield, UK/US Dialect Calibrator, Bounded Myers Word Diff, Sentence AI Heatmap, and Local Stylometric Heuristic Indicators).

---

## Why Humaniser?

AI writing tools tend to repeat the same stock phrasing: *"In today's fast-paced world, it is crucial to leverage cutting-edge technology..."*

Paste any text and Humaniser highlights the AI-style patterns it finds, gives the text a 0 to 100 score, and rewrites it with a deterministic, rule-based engine that runs locally in your browser.

**No account. No server. Quick Fix makes no network requests.** Text only leaves your browser if you opt into Deep Rewrite with your own API key.

---

## Features

### 🔍 Detection (`js/detector.js` -> `analyse()`)

| Check | What it flags | Data |
|------|----------------|------|
| **Vocabulary** | AI-overused words (*delve, crucial, leverage, landscape*) | 217 words (`AI_WORDS`) |
| **Phrases** | Cliché AI phrases (*"It is worth noting that"*) | 104 patterns (`AI_PHRASES`) |
| **Transitions** | Sentences opening with *However, Moreover, Furthermore...* | 25 words (`TRANSITION_WORDS`) |
| **Contractions** | Uncontracted forms (*"do not"*, *"it is"*) | 45 pairs (`CONTRACTION_MAP`) |
| **Hedging** | Qualifying filler (*"It is important to note that"*) | 22 patterns (`HEDGING_PHRASES`) |
| **Fillers** | Redundant sentence starters (*"That being said,"*) | 20 patterns (`FILLER_STARTERS`) |
| **Repetitive starters** | 3+ sentences starting with the same word | Built-in |
| **Uniformity** | Sentence-length coefficient of variation < 0.3 (4+ sentences) | Built-in |
| **Passive voice** | Passive constructions in more than 30% of sentences | Built-in |
| **Em-dashes** | More than 2 dashes per 500 words | Built-in |

### ⚡ Quick Fix: deterministic rewrite, no API (`js/workbench.js` -> `transformHumaniser()`)

Synced with the live workbench. Stages run in this order:

1. **Watermark cleaner**: strips invisible zero-width characters, soft hyphens, Trojan bidi overrides, Unicode Tag characters, and variation-selector watermarks (U+00AD, U+061C, U+200B..U+200F, U+202A..U+202E, U+2060..U+2064, U+2066..U+2069, U+FE00..U+FE0E, U+FEFF, U+E0000..U+E007F, U+E0100..U+E01EF), converts non-breaking and narrow spaces (U+00A0, U+2009, U+202F) into regular spaces, and normalizes curly quotes into straight quotes.
2. **Code, LaTeX, HTML, CLI, Citation & Non-English shield**: fenced code blocks, inline `code`, LaTeX math, HTML/JSX tags, URLs, DOIs, arXiv IDs, CLI flags, file paths, APA/IEEE citations, 48 semantic collocation shield patterns, and non-English sentences are swapped for placeholders and restored byte-for-byte at the end (`protectBlocks()` / `restoreBlocks()`).
3. **Chat-wrapper stripper** (toggle): removes *"Certainly! Here is...:"* preambles and *"Let me know if you'd like..."* sign-offs; in Chat, Casual, and Email modes it also cleans `- **Point:** text` bullets without injecting em-dashes when em-dash normalization is enabled.
4. **Template rewrites**: *"It's not just about X, it's about Y"*, *"Not only does/do S verb O, but it also..."*, *"Whether it's X or Y"*, *"Whether you're a X or a Y"*.
5. **Transition orchestrator**: replaces *Furthermore / Moreover / However / Therefore / In conclusion...* with a voice-specific pool before word-level swaps so they never collide.
6. **Phrase replacements**: 211 multi-word phrases, matched with punctuation-safe boundaries (`buildPhraseRegex()`) and neighbor-collision filtering.
7. **Vocabulary replacements**: 603 AI words with POS-slot, modifier, passive-participle, and scholarly register guards; **Depth** picks which severities are replaced (Light >= 4, Balanced >= 3, Deep: all).
8. **Anti-repetition ledger**: every choice in stages 4 through 7 goes through `pickUniqueAlternative()`, which tracks used alternatives across the document so the same replacement isn't reused while unused options remain.
9. **Em-dash normaliser** (toggle): clause-level em-dashes, spaced en-dashes, and `--` become commas, parenthetical pairs, sentence breaks, or ` - ` / `; ` without breaking numeric ranges or stanza line breaks.
10. **Cadence splitter** (Balanced/Deep only): splits *", thereby ...ing"*, *", ensuring that"*, *", which in turn"* clauses and breaks sentences of 21 to 22+ words, working paragraph by paragraph so `\n\n` breaks are preserved.
11. **Contractions & Dialect** (toggle): inserts contractions with clause-final copula and auxiliary `have` guards (Academic mode expands *n't* forms instead), and preserves predominant UK (`en-GB`) spelling in `auto` mode or converts across 112 `US_TO_UK_SPELLING` pairs.
12. **a/an self-healer**: `fixEnglishArticlesAndGrammar()` fixes articles by sound (*an hour, a unique, a user, a one-time, a URL, an LLM, an API*) and removes accidental doubled prepositions while preserving valid reduplications like *"had had"*.

### 🎛️ Workbench controls (`index.html`, `app.js`)

- **Six voice modes** (table below) and a **Depth** selector (Light Polish / Balanced / Deep).
- **Toggles**: strip chat intros and sign-offs, fix em-dashes, natural contractions, protect citations/LaTeX/domain terms, and auto-humanise as you type.
- **↻ Variation**: cycles four alternative phrasings (`variationSeed` 0 to 3).
- **Highlight changes**: marks every term Quick Fix inserted in the output panel (`highlightChangedTerms()`).
- **View modes**: switch between **Clean**, **Word Diff** (bounded Myers linear-space diff), and **Sentence Heatmap** (per-sentence AI cadence risk).
- **Metrics & Local Heuristics**: AI-risk %, burstiness CV, TTR %, Flesch-Kincaid grade level, and 5 local stylometric heuristic indicators (Lexicon Cleanliness, Phrase Naturalness, Sentence Rhythm, Punctuation Style, Structure Balance; clearly labeled as local heuristic estimates, not third-party AI detectors).

### 🎨 Six Voice Modes (`VOICE_MODES` in `js/workbench.js`)

All six share the same pipeline; they differ in the rules below (checked by `tests/regression.mjs`, which asserts every pair of modes gives different output).

| Voice Mode | Transition pool | Em-dash replacement | Bold-bullet cleanup | Contractions |
|------------|-----------------|---------------------|---------------------|--------------|
| **Chat / Everyday** | chat (*Beyond that, Plus, On top of that...*) | `, ` / ` - ` | yes | inserted |
| **Casual & Natural** | casual (*Plus, Still, At the end of the day...*) | `, ` / ` - ` | yes | inserted |
| **Email & Outreach** | email (*Along with that, That said...*) | `, ` / `; ` | yes | inserted |
| **Executive & Pitch** | executive (*Equally important, Bottom line:...*) | `, ` / `; ` | no | inserted |
| **Academic & Formal** | academic (*In parallel, Accordingly, In sum...*) | `, ` / `; ` | no | expanded (*do not, cannot*) |
| **Technical & Direct** | technical (*Separately, Summary:...*) | `, ` / `; ` | no | inserted |

Each mode also starts the alternative rotation at a different offset, and long-sentence connectors differ (*Plus / Meanwhile* for Chat and Casual, *In addition / By contrast* for Academic, *Also / Meanwhile* for the others).

### ✨ Deep Rewrite: bring your own key (`js/humaniser.js` -> `deepRewrite()`)

| Provider | Model ID (`DEEP_REWRITE_MODELS`) |
|----------|----------------------------------|
| OpenAI | `gpt-6-luna` |
| Google Gemini | `gemini-3.8-flash` |
| Anthropic | `claude-haiku-5-5` |
| DeepSeek | `deepseek-v4-pro` |

Requests go directly from your browser to the provider with a 30-second timeout (`AbortSignal.timeout(30000)`) and safe non-JSON error handling. Gemini keys are sent via the `x-goog-api-key` request header rather than URL query parameters. Anthropic browser calls include the `anthropic-dangerous-direct-browser-access` header required by Anthropic's CORS policy. By default, your key is kept in `sessionStorage` (cleared when the tab closes), with optional Memory-only (RAM) or persistent `localStorage` opt-in in Settings.

### 📊 Dashboard (`js/gauge.js`, `js/highlighter.js`, `app.js`)

- **Animated SVG gauge**: colour-coded score from 0 (AI) to 100 (human)
- **Live stats**: word count, sentences, reading level, passive voice %
- **Pattern highlighting & interactive tooltips**: detected spans are colour-coded by category behind the input text with coordinate hit-tested hover tooltips and one-click Fix buttons built using safe DOM nodes (no `innerHTML`)
- **Category legend**: count of vocabulary, phrase, structure, tone, flow, and hedging findings

### 🕐 History (`js/history.js`)

- Last 20 Quick Fix / Deep Rewrite runs saved in `localStorage`
- Shows before -> after score for each entry
- Click an entry to restore its input, output, highlights, metrics, and local heuristic indicators

---

## Limitations & Scope

- **Deterministic Rule-Based Style Cleaner (Not a Local LLM)**: Quick Fix (`js/workbench.js`) is a deterministic, client-side rule-based style and cliché cleaner, not a local language model or syntactic parser. It strips common LLM clichés, chat preambles, zero-width watermarks, and excessive em-dashes, but it cannot reorganize paragraph-level arguments or supply concrete domain specifics. For full semantic rewriting, use optional **Deep Rewrite** (BYOK LLM) or edit manually.
- **No Guarantee on Third-Party AI Detectors**: All scores and indicators in Humaniser (Human Score, AI Risk %, Burstiness CV, Lexical Diversity TTR, and the 5 Local Heuristic Estimates) are internal stylometric heuristics computed strictly on your device. Humaniser does **not** query, emulate, or guarantee outcomes on external third-party AI detectors, and should not be used for academic dishonesty.
- **Proper Nouns & Domain Terms**: Quick Fix includes a 48-pattern domain collocation shield, POS-slot guards, and a mid-sentence Title-Case proper-noun guard, but deterministic rewriting does not perform full Named-Entity Recognition (NER). Always review names, product titles, and technical terminology in **Word Diff** view before publishing.
- **English-Only Rules**: While the Non-English Sentence Shield preserves foreign-language sentences inside mixed documents, detection and rewriting rules apply only to English (`en-US` / `en-GB`).
- **Offline & Air-Gapped Use**: Quick Fix and Analyse send zero user text over the network. On initial page load, `index.html` requests typography from Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`); offline environments fall back to local system fonts.

---

## Quick Start (Run on Your Own PC)

```bash
git clone https://github.com/ModernOps888/humaniser.git
cd humaniser

# Option A: One-click launcher (Windows):
start-humaniser.bat

# Option B: One-click launcher (macOS / Linux):
chmod +x start-humaniser.sh && ./start-humaniser.sh

# Option C: Local loopback HTTP server (127.0.0.1:3000):
python -m http.server 3000 --bind 127.0.0.1   # or: npm start
```

Then open [http://127.0.0.1:3000](http://127.0.0.1:3000). There is no build step and no `npm install`: it is pure HTML, CSS, and ES modules. (ES modules need a local HTTP server; opening `index.html` directly via `file://` won't load module imports.)

---

## What's New in v2.6.3 (Unicode Tag/Bidi Watermark Hardening & Bounded Local History)

- **Extended Stage 1 Watermark & Trojan Unicode Cleaner (`js/workbench.js`)**: Expanded `transformHumaniser()` Stage 1 to strip Unicode Tag steganographic watermarks (`U+E0000..U+E007F`), Trojan Source bidi overrides/isolates (`U+061C`, `U+200E..U+200F`, `U+202A..U+202E`, `U+2066..U+2069`), invisible math operators (`U+2061..U+2064`), and variation-selector smuggling (`U+FE00..U+FE0E`, `U+E0100..U+E01EF`) while preserving `U+FE0F` emoji presentation selectors.
- **Bounded `localStorage` History & Quota Recovery (`js/history.js`)**: Capped per-entry stored history snapshots at `50,000` characters, validated stored JSON schema integrity on read, and added automatic oldest-entry eviction on `QuotaExceededError`.
- **Clean ASCII UI Metadata (`index.html`, `app.js`, `js/humaniser.js`)**: Removed literal em-dashes across HTML page titles, settings labels, and UI fallback placeholders.

---

## What's New in v2.6.2 (Detector Non-Prose Masking, Local Heuristics & ReDoS Hardening)

- **Non-Prose Detector Masking (`js/detector.js`)**: `maskNonProse()` masks fenced code blocks, inline code, URLs, email addresses, APA/IEEE citations, and LaTeX math while preserving exact character offsets for prose highlights.
- **Honest Local Heuristics & Proper-Noun Guards (`js/workbench.js`, `js/highlighter.js`)**: Replaced vendor-named detector labels with transparent local stylometric heuristic indicators, protected mid-sentence Title-Case proper nouns and brand names during Stage 5 vocabulary rewrites, prevented editorial advisory notes from splicing during one-click tooltip fixes, and stripped same-line chat sign-offs cleanly.
- **Bounded Linear-Time Phrase Regexes & Local Server Guards (`js/patterns.js`, `package.json`, `SECURITY.md`)**: Bounded wildcard `AI_PHRASES` patterns against multi-clause over-matching and ReDoS on large single-line inputs, hardened `npm start` against directory `EISDIR`, dotfiles, and sibling path traversal, and published [SECURITY.md](SECURITY.md) with GitHub Private Vulnerability Reporting.

---

## What's New in v2.6.1 (Pipeline Sync, Security & Stability Release)

- **v2.6 Dictionary & Pipeline Sync (`js/workbench-data.js`, `js/workbench.js`)**: Expanded to **603** AI words, **211** multi-word phrases (including Late-2026 conversational tells), **153** scholarly overrides, **110** protected methodology terms, **48** collocation shield patterns across **19** domain groups, **112** UK/US spelling pairs, HTML/JSX/XML/CLI/file-path protection, and a Non-English Sentence Shield.
- **Bounded Linear-Space Word Diff (`computeWordLevelDiff`)**: Replaced recursive paragraph fallback on single oversized paragraphs with bounded Myers O(ND) diff (`myersTokenDiff` / `boundedLinearDiff`), eliminating stack overflow crashes on large single-paragraph inputs.
- **Security & Privacy Hardening**: Moved Gemini API key from URL query string to `x-goog-api-key` header, added `AbortSignal.timeout(30000)` and safe non-JSON error parsing across all Deep Rewrite providers, replaced all `innerHTML` calls in `js/highlighter.js` with `createElement` / `textContent` / `dataset`, and bound local launch scripts (`start-humaniser.bat`, `start-humaniser.sh`, `npm start`) strictly to `127.0.0.1` without unpinned `npx --yes serve`.
- **Detector, Tooltip & UI Fixes**: Fixed case-insensitive repetitive-starter offsets, leading-whitespace offsets, and zero-word em-dash division in `js/detector.js`; made highlight tooltips reachable under the textarea via client-rect coordinate hit-testing; kept Quick Fix enabled while typing; and ensured Clear / Escape / History selection properly reset and re-render state.
- **December 2026 Deep Rewrite Defaults**: Updated defaults to `gpt-6-luna`, `gemini-3.8-flash`, `claude-haiku-5-5`, and `deepseek-v4-pro`.

---

## Tests

```bash
node tests/regression.mjs
```

Zero-dependency (`node:assert`). Covers corpus artefacts, paragraph preservation, `a/an` phonetic healing, zero-width watermark stripping, all 6 voice modes, academic/LaTeX/collocation shields, UK/US dialect calibration, morphological participle conjugation, large single-paragraph word diff, case-insensitive detector offsets, Stage 2 em-dash guard, CSP / DOM-XSS / header security checks, and README/code agreement.

---

## How It Works

### Architecture

```
┌──────────────────────────────────────────────────────────┐
│ Presentation   index.html · index.css · app.js           │
│                js/gauge.js · js/highlighter.js           │
├──────────────────────────────────────────────────────────┤
│ Logic          js/detector.js   analyse() -> score/patterns│
│                js/workbench.js  transformHumaniser(),     │
│                                 analyzeAIProbabilities()  │
│                js/humaniser.js  quickFix(), deepRewrite() │
├──────────────────────────────────────────────────────────┤
│ Data           js/patterns.js       detector tables       │
│                js/workbench-data.js Quick Fix tables      │
│                js/history.js        localStorage history  │
└──────────────────────────────────────────────────────────┘
```

### Scoring (`analyse()` in `js/detector.js`)

- Starts at **100**
- Each detected pattern subtracts `severity * category_weight`
- **Diminishing returns** within a category (100%, 80%, 60% ... floor 20%)
- **Bonuses**: +5 if contraction rate > 50%, +5 if sentence-length CV > 0.4

| Category | Weight |
|----------|--------|
| Vocabulary | 1.5x |
| AI Phrases | 2.5x |
| Structure | 2.0x |
| Tone | 1.0x |
| Flow | 1.5x |
| Hedging | 1.5x |

> [!IMPORTANT]
> The score is Humaniser's own heuristic. It is **not** an external AI detector, and a high score doesn't mean third-party detectors will pass the text.

---

## File Structure

```
humaniser/
├── .github/workflows/
│   └── ci.yml            # GitHub Actions regression suite
├── index.html            # App shell: dashboard, options strip, editor panels, modals
├── index.css             # Design system: light/dark themes, responsive layout
├── app.js                # Controller: events, state, Quick Fix / Deep Rewrite orchestration
├── js/
│   ├── workbench.js      # Quick Fix v2.6 engine + site scorer + diff/heatmap/heuristics
│   ├── workbench-data.js # 603 AI words, 211 phrases, 153 scholarly overrides, shields
│   ├── humaniser.js      # quickFix() wrapper + deepRewrite() providers
│   ├── detector.js       # analyse(): 10 checks, weighted score
│   ├── patterns.js       # Detector tables (217 words, 104 phrases, 25 transitions, 45 contractions, 22 hedges, 20 fillers)
│   ├── history.js        # localStorage history (20 entries)
│   ├── gauge.js          # Animated SVG score gauge
│   └── highlighter.js    # Safe-DOM category highlights & hit-tested hover tooltips
├── tests/
│   └── regression.mjs    # node tests/regression.mjs
├── start-humaniser.bat   # Windows loopback launcher (127.0.0.1:3000)
├── start-humaniser.sh    # macOS/Linux loopback launcher (127.0.0.1:3000)
├── logo.jpg
├── LICENSE
└── README.md
```

---

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl + Enter` | Analyse |
| `Ctrl + Shift + Enter` | Quick Fix |
| `Escape` | Close modals/panels |

---

## Browser Support

Needs ES modules, top-level `await`, and RegExp lookbehind: Chrome/Edge 89+, Firefox 89+, Safari 16.4+.

---

## Privacy

- **No analytics, no cookies.** The page loads web fonts from Google Fonts.
- **Quick Fix and Analyse run 100% client-side** and make no network requests.
- **API keys** default to browser `sessionStorage` (cleared when the tab closes), with optional Memory-only or persistent `localStorage` storage in Settings, and are only sent to the provider you choose.
- **Deep Rewrite** sends your text to OpenAI, Google, Anthropic, or DeepSeek only when you click it, using your key.

---

## Contributing

Contributions are welcome. Some ideas:

- Add patterns to `js/workbench-data.js` (Quick Fix) or `js/patterns.js` (detector)
- Add cases to `tests/regression.mjs`
- Add browser extension support
- Add more LLM providers to Deep Rewrite

---

## License

MIT: do whatever you want with it.

---

<p align="center">
  <strong>Humaniser</strong>: Your text, your voice.<br/>
  Built with vanilla HTML, CSS, and JavaScript. No frameworks. No build tools.
</p>
