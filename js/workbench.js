/**
 * Workbench engine v2.6 — vanilla-JS port of the live Humaniser v2.6 workbench
 * (https://infinitytechstack.uk/humaniser, Next.js source src/app/humaniser/page.tsx).
 *
 * Synced features:
 *   - 603 AI words, 211 multi-word phrases (incl. Late-2026 cliché phrases), 153 academic overrides,
 *     110 methodology terms, 19-group contextual collocation shield, non-English sentence shield,
 *     HTML/JSX/XML & CLI/path shield, POS-slot & neighbor-collision guards, UK/US auto-dialect
 *     preservation, bounded Myers linear-space word diff (fixes single-paragraph recursion crash),
 *     and 5 local stylometric heuristic indicators (lexicon, phrasing, rhythm, punctuation, structure).
 */

import {
  AI_WORDS_MAP,
  PHRASE_REPLACEMENTS,
  ACADEMIC_AI_OVERRIDES,
  ACADEMIC_METHODOLOGY_TERMS,
  CONTEXTUAL_COLLOCATION_SHIELD,
  CONTRACTION_MAP,
  REVERSE_CONTRACTION_MAP,
  US_TO_UK_SPELLING,
  SCHOLARLY_ABBREVIATIONS,
} from './workbench-data.js';

/** The six voice modes of the live workbench (PRESETS in page.tsx). */
export const VOICE_MODES = [
  {
    id: 'chat',
    label: 'Chat / Everyday',
    desc: "Strips ChatGPT wrappers ('Certainly!'), em-dashes & stiff transitions for natural chat/paste",
  },
  {
    id: 'casual',
    label: 'Casual & Natural',
    desc: 'Conversational cadence, active voice, natural contractions enabled',
  },
  {
    id: 'email',
    label: 'Email & Outreach',
    desc: "Warm, direct human messages without 'I hope this email finds you well'",
  },
  {
    id: 'executive',
    label: 'Executive & Pitch',
    desc: 'Direct, punchy business tone, zero fluff, high signal',
  },
  {
    id: 'academic',
    label: 'Academic & Formal',
    desc: 'Scholarly register, protects APA/IEEE citations & page ranges (pp. 142–158), zero colloquialisms',
  },
  {
    id: 'technical',
    label: 'Technical & Direct',
    desc: 'Crisp engineering writing, zero buzzwords, preserves ```code``` & URLs',
  },
];

export const INTENSITIES = ['light', 'balanced', 'deep'];

/** Interactive sample presets matching the live workbench at https://infinitytechstack.uk/humaniser */
export const PRESETS = [
  {
    name: 'Chat / Everyday',
    badge: 'MOST POPULAR',
    style: 'chat',
    sample:
      "Certainly! Here is a comprehensive multi-paragraph breakdown for your team:\n\nIn today's fast-paced world, it is worth noting that our deployment pipeline plays a pivotal role in engineering velocity — ensuring that every release is seamless. It is not just about speed, it is about building a robust foundation that empowers developers across the entire organization.\n\nFurthermore, we must leverage automated testing to delve into complex edge cases before they impact production. By utilizing continuous integration workflows, teams can streamline code reviews, mitigate regressions, and foster a culture of unwavering reliability.\n\nMoreover, when it comes to observability, having a holistic view of system metrics acts as a catalyst for rapid incident resolution. In conclusion, these interconnected practices serve as a testament to modern engineering excellence.\n\nLet me know if you'd like any further adjustments!",
  },
  {
    name: 'Casual & Natural',
    badge: 'GENERAL',
    style: 'casual',
    sample:
      'In conclusion, it is worth noting that artificial intelligence plays a vital role in modern software development. Furthermore, developers must leverage cutting-edge tools to delve into complex codebases seamlessly. This is a testament to technological progress.',
  },
  {
    name: 'Email & Outreach',
    badge: 'WORK & DMs',
    style: 'email',
    sample:
      'I hope this email finds you well. I wanted to reach out and shed light on how our team can streamline your onboarding workflow. Moreover, by leveraging our comprehensive platform, you can unlock significant time savings across a wide range of tasks.',
  },
  {
    name: 'Executive & Pitch',
    badge: 'BUSINESS',
    style: 'executive',
    sample:
      'Moreover, leveraging state-of-the-art cloud infrastructure underscores the importance of scalability. It is important to remember that harnessing the power of automation acts as a game-changer for enterprise velocity.',
  },
  {
    name: 'Academic & Formal',
    badge: 'ESSAYS & RESEARCH',
    style: 'academic',
    sample:
      'In the contemporary academic landscape, a growing body of literature suggests that the rich tapestry of neural architecture design serves as a pivotal role in computational efficiency (Vaswani et al., 2017, pp. 142–158). This essay will delve into transformer mechanics — thereby reducing memory bottlenecks and amplifying long-context recall across multi-modal benchmarks [1–3].\n\nFurthermore, it is widely acknowledged that sparse mixture-of-experts models play an instrumental role in scaling parameter capacity without commensurate latency penalties (Fedus et al., 2022; Jiang et al., 2024). By utilizing dynamic routing gates, researchers can streamline token allocation, mitigate representational collapse, and foster a holistic understanding of emergent reasoning.\n\nMoreover, when examining alignment through the lens of epistemic verification, prior work sheds new light on how post-training calibration undermines sycophantic drift (cf. Section 4.2, e.g. reward modelling vs. direct preference optimization). In conclusion, these empirical findings serve as a testament to architectural efficiency and pave the way for future research.',
  },
  {
    name: 'Technical & Direct',
    badge: 'DOCS & CODE',
    style: 'technical',
    sample:
      'It is worth noting that compiling CUDA kernels seamlessly reduces latency. Furthermore, developers must leverage `torch.compile()` to maximize hardware throughput across `https://infinitytechstack.uk`.',
  },
];

// ── Punctuation-safe phrase regex builder (handles trailing commas/colons & "it's"/"it is") ──
export function buildPhraseRegex(phrase, flags = 'gi') {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const startsWithWord = /^\w/.test(phrase);
  const endsWithWord = /\w$/.test(phrase);
  const prefix = startsWithWord ? '\\b' : "(?:^|(?<=\\s|[([{\"']))";
  const suffix = endsWithWord ? '\\b' : "(?=\\s|[.!?;:)\\]}\"']|$)";
  const body = /^it is /i.test(phrase) ? escaped.replace(/^it is /i, "it(?:'s| is) ") : escaped;
  return new RegExp(`${prefix}${body}${suffix}`, flags);
}

// ── Non-English Sentence Shield ──
const NON_ENGLISH_STOPWORDS_REGEX =
  /\b(?:ist|sind|nicht|auch|auf|für|mit|sich|werden|wurde|wurden|haben|sein|zu|zum|zur|vom|beim|eine|einem|einer|eines|einen|dass|oder|aber|wenn|weil|wie|wir|ihr|ihnen|dieser|diese|dieses|durch|über|unter|nach|noch|nur|schon|sehr|kann|können|müssen|nous|vous|ils|elles|dans|avec|mais|donc|cette|ces|cet|aux|des|les|une|sont|être|avoir|devons|devez|peuvent|peut|ceci|cela|très|pas|ne|du|au|sur|sous|chez|comme|même|tout|tous|toutes|leur|leurs|qui|que|quoi|dont|où|c'est|n'est|d'un|d'une|qu'il|qu'elle|j'ai|más|pero|para|como|esta|este|estos|estas|está|están|esto|hacer|puede|pueden|todos|todas|también|porque|cuando|donde|desde|hasta|entre|sobre|muy|hay|ser|estar|tiene|tienen|nuestro|nuestra|sus|del|los|las|una|unos|unas|qué|cómo|della|delle|degli|dei|nella|nelle|negli|sullo|sulla|sono|anche|questo|questa|questi|queste|essere|hanno|può|possono|molto|più|però|perché|quando|dove|tutti|tutte|nostro|nostra|loro|gli|não|pelo|pela|pelos|pelas|muito|também|são|fazer|pode|podem|onde|nosso|nossa|uma|umas|uns|dos|das|aos|nas|nos|niet|zijn|voor|naar|maar|deze|dit|heeft|hebben|worden|wordt|ook|bij|uit|tegen|zonder|zeer|wij|jullie|hun|een|het|jest|nie|się|oraz|tylko|przez|jako|które|który|która|tego|tej|tym|czy|aby|już|bardzo|może|mogą|musi|nasz|nasza)\b/gi;

const CORE_ENGLISH_STOPWORDS_REGEX =
  /\b(?:the|and|of|to|in|is|that|for|it|with|as|be|on|not|by|are|this|we|you|they|from|or|have|has|was|were|can|will|our|your|their|should|must|would|could|which|when|where|while|into|across|before|after)\b/gi;

function isNonEnglishSentence(sent) {
  const clean = sent.replace(/__PROTECTED_BLOCK_\d+__/g, ' ').trim();
  if (!clean) return false;
  const nonLatinChars = (
    clean.match(/[\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/g) || []
  ).length;
  const latinChars = (clean.match(/[A-Za-z]/g) || []).length;
  if (nonLatinChars >= 3 && nonLatinChars > latinChars * 0.35) return true;

  const nonEngHits = (clean.match(NON_ENGLISH_STOPWORDS_REGEX) || []).length;
  if (nonEngHits < 2) return false;
  const engHits = (clean.match(CORE_ENGLISH_STOPWORDS_REGEX) || []).length;
  return nonEngHits > engHits * 1.2;
}

// ── Code block, URL, LaTeX, HTML, Academic Citation, Semantic Collocation & Non-English Shield ──
export function protectBlocks(text, protectAcademicCitations = true) {
  const blocks = [];
  let processedText = text;
  let index = 0;

  const stash = (match) => {
    const placeholder = `__PROTECTED_BLOCK_${index}__`;
    blocks[index++] = match;
    return placeholder;
  };

  // 0. Escape any literal placeholder tokens already present in user input
  processedText = processedText.replace(/__PROTECTED_BLOCK_\d+__/g, stash);

  // 1. Fenced Markdown code blocks
  processedText = processedText.replace(/```[\s\S]*?```/g, stash);

  // 2. Inline Markdown code spans
  processedText = processedText.replace(/`[^`\n]*`/g, stash);

  // 3. LaTeX Display & Inline Math (currency-safe)
  processedText = processedText.replace(/\$\$[\s\S]*?\$\$/g, stash);
  processedText = processedText.replace(/\\\[[\s\S]*?\\\]/g, stash);
  processedText = processedText.replace(/\\\([\s\S]*?\\\)/g, stash);
  processedText = processedText.replace(
    /(?<![\\$A-Za-z0-9])\$(?!\s)(?![0-9]+(?:[.,][0-9]+)*(?:[kmbKMB]|bn)?(?:[\s).,;:!?—–/-]|$))[^$\n]{1,120}?(?<!\s)\$(?![0-9$A-Za-z])/g,
    stash
  );

  // 3b. HTML / JSX / XML tags
  processedText = processedText.replace(/<\/?[A-Za-z][A-Za-z0-9:_-]*(?:\s+(?:"[^"\n]*"|'[^'\n]*'|[^>"'\n])*)?>/g, stash);

  // 4. URLs (balanced-parenthesis safe), www. domains, emails, DOIs, arXiv IDs, CLI flags & file paths
  const stashTrimmedUrl = (m) => {
    const trimmed = m.replace(/[.,;:!?'"]+$/, '');
    return stash(trimmed) + m.slice(trimmed.length);
  };
  processedText = processedText.replace(/https?:\/\/(?:[^\s()<>]+|\([^\s()<>]*\))+/g, stashTrimmedUrl);
  processedText = processedText.replace(/\bwww\.[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/(?:[^\s()<>]+|\([^\s()<>]*\))*)?/gi, stashTrimmedUrl);
  processedText = processedText.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, stash);
  processedText = processedText.replace(/\bdoi:\s*10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/gi, stash);
  processedText = processedText.replace(/\barXiv:\d{4}\.\d{4,5}(?:v\d+)?\b/gi, stash);
  processedText = processedText.replace(/(?:^|(?<=[\s([{"']))(?:--[A-Za-z][A-Za-z0-9_-]*|-[A-Za-z0-9](?:=[A-Za-z0-9_./-]+)?\b)/g, stash);
  processedText = processedText.replace(
    /(?:^|(?<=[\s([{"']))(?:\.{1,2}\/[A-Za-z0-9_./-]+|(?:\/[A-Za-z0-9_.-]+){2,}|[A-Za-z]:\\[A-Za-z0-9_.\\-]+|[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+\.[A-Za-z0-9]{1,6})(?=$|[\s)\]}.,;:!?'"])/g,
    stash
  );

  // 5. Academic Citations & Verbatim Attributed Quotations
  if (protectAcademicCitations) {
    processedText = processedText.replace(
      /"[^"\n]{8,280}"[ \t]*(?:\([A-Z][A-Za-z'’\s&.,;–-]{0,140}\b(?:18|19|20)\d{2}[a-z]?[^)\n]{0,80}\)|\[\d+(?:[ \t]*[,–-][ \t]*\d+)*\])/g,
      stash
    );
    processedText = processedText.replace(
      /(\b(?:said|says|stated|states|wrote|writes|noted|notes|argued|argues|explained|explains|warned|warns|added|adds|remarked|observed|concluded|testified|recalled|claimed|insisted|declared|announced|replied|responded|told\s+[A-Za-z]+|according\s+to\s+[^,"\n]{2,50})[,:\s]+)("[^"\n]{8,320}")/gi,
      (_, lead, quote) => lead + stash(quote)
    );
    processedText = processedText.replace(
      /\([ \t]*(?:(?:see|cf\.|e\.g\.|i\.e\.)[,\s]+)?[A-Z][A-Za-z'’\s&.,;–-]{0,140}\b(?:18|19|20)\d{2}[a-z]?(?:[,;:\s]+(?:p|pp|vol|no|ch|sec|fig)s?\.?[ \t]*\d[\d–-]*)*[ \t]*\)/g,
      stash
    );
    processedText = processedText.replace(/\((?:p|pp|vol|no|ch|sec|fig|eq)s?\.\s*\d+(?:[–-]\d+)?\)/gi, stash);
    processedText = processedText.replace(/\[\d+(?:[ \t]*[,–-][ \t]*\d+)*\]/g, stash);
  }

  // 6. Context-Aware Semantic Collocation Shield
  for (const collocationRegex of CONTEXTUAL_COLLOCATION_SHIELD) {
    processedText = processedText.replace(collocationRegex, stash);
  }

  // 7. Non-English Sentence Shield
  processedText = processedText
    .split('\n')
    .map((line) => {
      if (!line.trim()) return line;
      const leading = (line.match(/^[ \t]*/) || [''])[0];
      const sents = splitSentencesSafely(line.trim());
      let hasForeign = false;
      const mapped = sents.map((s) => {
        if (isNonEnglishSentence(s)) {
          hasForeign = true;
          return stash(s);
        }
        return s;
      });
      return hasForeign ? leading + mapped.join(' ') : line;
    })
    .join('\n');

  return { text: processedText, blocks };
}

export function restoreBlocks(text, blocks) {
  let restoredText = text;
  for (let i = blocks.length - 1; i >= 0; i--) {
    restoredText = restoredText.replace(`__PROTECTED_BLOCK_${i}__`, () => blocks[i]);
  }
  return restoredText;
}

// ── Abbreviation-safe sentence boundary helpers ──
export function isAbbreviationBoundary(prefixText) {
  const m = prefixText.match(/([A-Za-z.]+)\.[ \t]*$/);
  if (!m) return false;
  const token = m[1].toLowerCase().replace(/^\.+|\.+$/g, '');
  if (SCHOLARLY_ABBREVIATIONS.has(token)) return true;
  if (/^[a-z]$/i.test(token) && /[A-Z]\.[ \t]*$/.test(prefixText)) return true;
  return false;
}

export function splitSentencesSafely(text) {
  const rawParts = text.split(/(?<=[.!?])[ \t]+/);
  const merged = [];
  for (const part of rawParts) {
    if (!part.trim()) continue;
    if (merged.length > 0 && isAbbreviationBoundary(merged[merged.length - 1])) {
      merged[merged.length - 1] += ' ' + part;
    } else {
      merged.push(part);
    }
  }
  return merged;
}

export function capitalizeSentenceStartsSafely(text) {
  return text.replace(/(^\s*|\n\s*|[.!?][ \t]+)([a-z])/g, (match, p1, p2, offset, fullStr) => {
    if (p1.includes('.') && offset >= 0) {
      const lookback = fullStr.slice(Math.max(0, offset - 18), offset + p1.length);
      if (isAbbreviationBoundary(lookback)) {
        return match;
      }
    }
    return p1 + p2.toUpperCase();
  });
}

// Clause-level AI em-dash matcher: matches em-dashes (—), spaced en-dashes ( – ), or spaced double-hyphens ( -- )
export const CLAUSE_EM_DASH_REGEX = /[ \t]*—[ \t]*|[ \t]+–[ \t]+|[ \t]+--[ \t]+/g;

// Shared ChatGPT / Claude / Gemini conversational wrapper patterns
const AI_CHAT_PREAMBLE_REGEX =
  /^\s*(?:(?:certainly|sure(?:\s+thing)?(?:,\s*i\s+can\s+help[^!.\n]*)?|of\s+course|absolutely|great\s+question|good\s+question|happy\s+to\s+help|glad\s+to\s+help|gladly|no\s+problem|got\s+it|understood)[!,.—–-]*\s+(?:here(?:'s|\s+is|\s+are)|below\s+(?:is|are)|i(?:'ve|\s+have))[^\n:]*[:\n]\s*|(?:here(?:'s|\s+is)|below\s+is)\s+(?:a|an|the|your)(?:\s+[A-Za-z-]+,?)?\s+(?:[A-Za-z-]+,?\s+){0,3}(?:revised|rewritten|polished|updated|improved|refined|draft|drafted|comprehensive|concise|clear|quick|short|brief|professional|friendly|formal|breakdown|summary|overview|version|response|reply|email|essay|article|report|memo|update|post|message|letter|template|outline|bio|guide)[^\n:]{0,80}:\s*\n+)/i;

const AI_CHAT_POSTAMBLE_REGEX =
  /(?:(?:\n+[ \t]*(?:---+|\*\*\*+)[ \t]*)?\n+[ \t]*|(?<=[.!?])[ \t]+)(?:(?:please\s+|just\s+)?let\s+me\s+know\s+if\s+you(?:'d|\s+would|\s+want|\s+need)\s+(?:like\s+)?(?:me\s+to|any\s+(?:further\s+)?(?:tweaks|changes|edits|adjustments|revisions)|a\s+(?:shorter|longer|more))|[^.!?\n]{0,140}(?:\bwant\s+me\s+to\s+(?:tweak|adjust|shorten|expand|tailor|rewrite|make|turn|draft)|adjust\s+the\s+tone|tweak\s+the\s+tone)[^\n]{0,100}|feel\s+free\s+to\s+ask\s+if|(?:i\s+)?hope\s+this\s+helps|if\s+you(?:'d\s+like|\s+would\s+like|\s+want|\s+need)\s+(?:me\s+to|any\s+(?:further\s+)?(?:tweaks|changes|edits|adjustments|revisions))|would\s+you\s+like\s+me\s+to|happy\s+to\s+(?:tweak|adjust|refine|tailor|shorten|expand)\b)[^\n]*\s*$/i;

// ── Detector (site's analyzeAIProbabilities v2.6) ──
export function analyzeAIProbabilities(text, style = 'chat', protectAcademicCitations = true, intensity = 'balanced') {
  if (!text || !text.trim()) {
    return {
      rawAIScore: 0,
      humanScore: 100,
      totalWords: 0,
      charCount: 0,
      readingTimeSec: 0,
      detectedPatterns: [],
      sentenceCount: 0,
      burstinessCV: '0.00',
      emDashCount: 0,
      watermarkChars: 0,
      protectedBlocksCount: 0,
      avgSentenceWords: 0,
      lexicalDiversityTTR: 100,
      anaphoraCount: 0,
      sentenceLengths: [],
    };
  }

  const watermarkMatches = text.match(/[\u200B\u200C\u200D\uFEFF\u2060\u00AD\u00A0\u2009\u202F]/g) || [];
  const normalizedForScan = text
    .replace(/[\u200B\u200C\u200D\uFEFF\u2060\u00AD]/g, '')
    .replace(/[\u00A0\u2009\u202F]/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
  const { text: cleanText, blocks } = protectBlocks(normalizedForScan, protectAcademicCitations);
  const emDashMatches = cleanText.match(CLAUSE_EM_DASH_REGEX) || [];

  const words = cleanText.match(/\b[a-zA-Z'-]+\b/g) || [];
  const validWords = words.filter((w) => !w.startsWith('__PROTECTED'));
  const totalWords = validWords.length || 1;
  const charCount = text.length;
  const readingTimeSec = Math.max(1, Math.round((totalWords / 220) * 60));

  let patternScore = 0;
  const detectedPatterns = [];

  const structuralChecks = [
    {
      regex: /\b(?:it is not|it's not|it isn't|this is not|this isn't|is not)\s+(?:(?:just|merely|only)\s+)?(?:about\s+)?([^,;—.\n!?]{1,90})(?:[,;][ \t]*|[ \t]*—[ \t]*|[ \t]+--\s+)(?:it is|it's|this is|but rather|but)\s+/gi,
      label: "AI 'Not Just X, It's Y' Contrast",
      replacement: 'More than [clause], this is ',
      severity: 5,
    },
    {
      regex: /\bwhether it(?:'s| is)\s+[^,;\n.!?]{2,55}?\s+or\s+[^,;\n.!?]{2,55}?,\s+/gi,
      label: "AI 'Whether It's X or Y' Opener",
      replacement: 'When / For X or Y, ',
      severity: 4,
    },
    {
      regex: AI_CHAT_PREAMBLE_REGEX,
      label: 'ChatGPT/Claude Chat Preamble',
      replacement: '[Stripped Chat Wrapper]',
      severity: 5,
    },
    {
      regex: AI_CHAT_POSTAMBLE_REGEX,
      label: 'ChatGPT/Claude Sign-off Prompt',
      replacement: '[Stripped Chat Sign-off]',
      severity: 4,
    },
  ];

  structuralChecks.forEach((chk, idx) => {
    const m = cleanText.match(chk.regex);
    if (m) {
      patternScore += chk.severity * 8;
      detectedPatterns.push({
        id: `struct-${idx}`,
        category: 'AI Structure',
        severity: chk.severity,
        matchedText: m[0].slice(0, 42) + (m[0].length > 42 ? '…' : ''),
        message: chk.label,
        replacement: chk.replacement,
      });
    }
  });

  if (watermarkMatches.length > 0) {
    detectedPatterns.push({
      id: 'unicode-spacing-artifacts',
      category: 'Unicode / Spacing Tell',
      severity: 4,
      matchedText: `${watermarkMatches.length}× Hidden Unicode (U+202F / Zero-Width)`,
      message: 'Invisible zero-width or narrow no-break space (U+202F) tokenizer artifacts',
      replacement: 'Clean ASCII whitespace',
    });
  }

  if (emDashMatches.length >= 2) {
    patternScore += emDashMatches.length * 6;
    detectedPatterns.push({
      id: 'em-dash-overuse',
      category: 'Punctuation Tell',
      severity: 4,
      matchedText: `${emDashMatches.length}× Em-Dashes (—)`,
      message: 'Excessive AI em-dash punctuation',
      replacement: 'Natural commas / semicolons',
    });
  }

  PHRASE_REPLACEMENTS.forEach((item, idx) => {
    const regex = buildPhraseRegex(item.phrase, 'gi');
    let match;
    while ((match = regex.exec(cleanText)) !== null) {
      patternScore += item.severity * 6;
      detectedPatterns.push({
        id: `phrase-${idx}-${match.index}`,
        category: 'Cliché Phrase',
        severity: item.severity,
        matchedText: match[0],
        message: `AI telltale phrase '${match[0]}'`,
        replacement: item.alternatives[0] || '[removed]',
      });
    }
  });

  const minDetectSeverity = intensity === 'light' ? 4 : intensity === 'balanced' ? 3 : 1;
  validWords.forEach((w, idx) => {
    const lower = w.toLowerCase();
    if ((style === 'academic' || style === 'technical') && ACADEMIC_METHODOLOGY_TERMS.has(lower)) {
      return;
    }
    if (Object.prototype.hasOwnProperty.call(AI_WORDS_MAP, lower) && AI_WORDS_MAP[lower].severity >= minDetectSeverity) {
      const data = AI_WORDS_MAP[lower];
      patternScore += data.severity * 3;
      const previewAlt =
        style === 'academic' && Object.prototype.hasOwnProperty.call(ACADEMIC_AI_OVERRIDES, lower)
          ? ACADEMIC_AI_OVERRIDES[lower][0]
          : data.alternatives[0];
      if (!detectedPatterns.some((p) => p.matchedText.toLowerCase() === lower)) {
        detectedPatterns.push({
          id: `word-${idx}`,
          category: 'AI Word',
          severity: data.severity,
          matchedText: w,
          message: `Overused AI vocabulary '${w}'`,
          replacement: previewAlt,
        });
      }
    }
  });

  const sentences = cleanText
    .split(/\n+/)
    .flatMap((line) => splitSentencesSafely(line))
    .filter((s) => s.trim().length > 0);
  const sentenceLengths = sentences.map((s) => {
    const sw = s.match(/\b[a-zA-Z'-]+\b/g) || [];
    return sw.filter((w) => !w.startsWith('__PROTECTED')).length;
  });
  const avgLen = sentenceLengths.reduce((a, b) => a + b, 0) / (sentenceLengths.length || 1);
  const variance = sentenceLengths.reduce((a, b) => a + Math.pow(b - avgLen, 2), 0) / (sentenceLengths.length || 1);
  const cv = avgLen > 0 ? Math.sqrt(variance) / avgLen : 0;

  let anaphoraCount = 0;
  for (let i = 1; i < sentences.length; i++) {
    const prevFirst = (sentences[i - 1].trim().match(/^([A-Za-z']+)/) || [])[1]?.toLowerCase();
    const currFirst = (sentences[i].trim().match(/^([A-Za-z']+)/) || [])[1]?.toLowerCase();
    if (
      prevFirst &&
      currFirst &&
      prevFirst === currFirst &&
      ['this', 'these', 'furthermore', 'moreover', 'additionally', 'consequently', 'however'].includes(currFirst)
    ) {
      anaphoraCount++;
    }
  }

  const windowSize = Math.min(validWords.length, 120);
  let ttrSum = 0;
  let windows = 0;
  if (windowSize > 0) {
    const step = Math.max(1, Math.floor(windowSize / 2));
    for (let start = 0; start <= Math.max(0, validWords.length - windowSize); start += step) {
      const slice = validWords.slice(start, start + windowSize).map((w) => w.toLowerCase());
      const unique = new Set(slice).size;
      ttrSum += (unique / slice.length) * 100;
      windows++;
    }
  }
  const lexicalDiversityTTR = windows > 0 ? Math.round(ttrSum / windows) : 100;

  const targetCV = style === 'academic' || style === 'technical' ? 0.36 : 0.44;
  const cvSampleWeight = sentences.length >= 4 ? 1 : sentences.length / 4;
  const burstinessPenalty = sentences.length > 1 ? Math.max(0, (targetCV - Math.min(cv, targetCV)) * 38 * cvSampleWeight) : 3;
  const anaphoraPenalty = Math.min(12, anaphoraCount * 3);
  const effectiveWords = totalWords + 18;
  const rawAIScore = Math.min(
    99,
    Math.max(
      0,
      Math.round((patternScore / effectiveWords) * 112 + burstinessPenalty + anaphoraPenalty + (watermarkMatches.length > 0 ? 8 : 0))
    )
  );
  const humanScore = 100 - rawAIScore;

  return {
    rawAIScore,
    humanScore,
    totalWords: text.trim() ? validWords.length : 0,
    charCount,
    readingTimeSec,
    detectedPatterns,
    sentenceCount: sentences.length,
    burstinessCV: cv.toFixed(2),
    emDashCount: emDashMatches.length,
    watermarkChars: watermarkMatches.length,
    protectedBlocksCount: blocks.length,
    avgSentenceWords: Math.round(avgLen),
    lexicalDiversityTTR,
    anaphoraCount,
    sentenceLengths,
  };
}

// ── Transform helpers ──
export function matchCase(source, target) {
  if (!target) return '';
  if (!source) return target;
  if (source === source.toUpperCase() && source.length > 1) {
    return target.toUpperCase();
  }
  if (source[0] === source[0].toUpperCase()) {
    return target.charAt(0).toUpperCase() + target.slice(1);
  }
  return target;
}

export function detectPredominantDialect(rawText) {
  if (!rawText) return null;
  let ukHits = 0;
  let usHits = 0;
  for (const [us, uk] of US_TO_UK_SPELLING) {
    if (us === uk) continue;
    const ukMatches = rawText.match(new RegExp(`\\b${uk}\\b`, 'gi'));
    const usMatches = rawText.match(new RegExp(`\\b${us}\\b`, 'gi'));
    if (ukMatches) ukHits += ukMatches.length;
    if (usMatches) usHits += usMatches.length;
  }
  if (ukHits >= 1 && ukHits > usHits) return 'uk';
  if (usHits >= 1 && usHits > ukHits) return 'us';
  return null;
}

/** UK (en-GB) <-> US (en-US) Dialect Harmonizer */
export function applyEnglishDialect(text, dialect = 'auto') {
  if (dialect === 'auto') return text;
  let out = text;
  for (const [us, uk] of US_TO_UK_SPELLING) {
    if (us === uk) continue;
    const fromWord = dialect === 'uk' ? us : uk;
    const toWord = dialect === 'uk' ? uk : us;
    const re = new RegExp(`\\b${fromWord}\\b`, 'gi');
    if (re.test(out)) {
      out = out.replace(re, (m) => matchCase(m, toWord));
    }
  }
  return out;
}

/** Non-repeating rotation selector */
export function pickUniqueAlternative(alternatives, style, variationSeed, occurrenceIndex, usedSet) {
  const valid = alternatives.filter((a) => a !== undefined);
  if (valid.length === 0) return '';
  const styleOffset =
    style === 'chat'
      ? 2
      : style === 'casual'
      ? 0
      : style === 'email'
      ? 1
      : style === 'executive'
      ? 3
      : style === 'academic'
      ? 1
      : 2;

  const startIdx = (styleOffset + variationSeed + occurrenceIndex) % valid.length;
  for (let offset = 0; offset < valid.length; offset++) {
    const candidate = valid[(startIdx + offset) % valid.length];
    const norm = candidate.trim() ? candidate.trim().toLowerCase().replace(/[.,!?;:]+$/, '') : '__direct_start__';
    if (!usedSet.has(norm)) {
      usedSet.add(norm);
      return candidate;
    }
  }
  return valid[startIdx];
}

// Acronyms pronounced with a leading vowel sound
const VOWEL_SOUND_ACRONYMS =
  /^(?:AI|API|LLM|MCP|SLA|SLO|SDK|SQL|HTML|HTTP|HTTPS|SSR|SEO|AEO|ATS|ROI|SOP|RFP|NDA|IDE|ORM|IAM|AWS|F1|M1|M2|M3|M4|R1|R2)$/;

/** Phonetic English indefinite article ("a" <-> "an") & grammar self-healer. */
export function fixEnglishArticlesAndGrammar(input) {
  const consonantSoundVowelWords =
    /^(?:user|users|usability|usable|used|useful|usefulness|using|usual|usually|usurp|utensil|utility|utilities|utilize|utilized|utilizing|utilization|utilise|utilised|utilising|utilisation|utopia|utopian|ubiquitous|ubiquitously|ubiquity|unanimous|unanimously|unicorn|unicorns|uniform|uniforms|uniformly|unify|unified|unifying|union|unions|unique|uniquely|unison|unit|units|unite|united|uniting|unity|universal|universally|universe|universes|university|universities|unilateral|url|urls|uri|uris|uuid|uuids|eulogy|euphemism|euphoria|euphoric|ophoria|europe|european|euro|euros|one|ones|once)(?:$|-)/i;

  const vowelSoundHWords =
    /^(?:hour|hours|hourly|honest|honestly|honesty|honor|honors|honorable|honour|honours|honourable|heir|heiress|heirloom|herb|herbal)(?:$|-)/i;

  let out = input;

  // "a" + vowel-sound word -> "an"
  out = out.replace(/\b([Aa])([ \t]+)([a-zA-Z0-9][a-zA-Z0-9-]*)\b/g, (full, article, space, nextWord) => {
    if (nextWord.startsWith('__PROTECTED')) return full;
    const lowerNext = nextWord.toLowerCase();
    const startsWithVowelLetter = /^[aeiou]/i.test(lowerNext);
    const isSilentH = vowelSoundHWords.test(lowerNext);
    const isVowelAcronym = VOWEL_SOUND_ACRONYMS.test(nextWord);
    if ((startsWithVowelLetter && !consonantSoundVowelWords.test(lowerNext)) || isSilentH || isVowelAcronym) {
      return `${article === 'A' ? 'An' : 'an'}${space}${nextWord}`;
    }
    return full;
  });

  // "an" + consonant-sound word -> "a"
  out = out.replace(/\b([Aa]n)([ \t]+)([a-zA-Z0-9][a-zA-Z0-9-]*)\b/g, (full, article, space, nextWord) => {
    if (nextWord.startsWith('__PROTECTED')) return full;
    if (VOWEL_SOUND_ACRONYMS.test(nextWord)) return full;
    const lowerNext = nextWord.toLowerCase();
    if (/^\d/.test(lowerNext)) return full;
    const startsWithVowelLetter = /^[aeiou]/i.test(lowerNext);
    const isSilentH = vowelSoundHWords.test(lowerNext);
    const needsA = (!startsWithVowelLetter && !isSilentH) || consonantSoundVowelWords.test(lowerNext);
    if (needsA) {
      return `${article[0] === 'A' ? 'A' : 'a'}${space}${nextWord}`;
    }
    return full;
  });

  const allowedReduplications = new Set([
    'had', 'that', 'very', 'many', 'long', 'far', 'bye', 'no', 'so', 'win', 'knock', 'blah', 'tut', 'hear', 'there',
  ]);
  out = out
    .replace(/\b(to|into|of|in|for|with|on|at|by|from|as|the|a|an)[ \t]+\1\b/gi, '$1')
    .replace(/\b([A-Za-z]{2,})[ \t]+\1\b/gi, (full, word) =>
      allowedReduplications.has(word.toLowerCase()) ? full : word
    )
    .replace(/\binto[ \t]+to\b/gi, 'into')
    .replace(/\b([Aa])[ \t]+(many|countless|numerous|several|lots of)\b(?![-])/g, (_, art, quant) => matchCase(art, quant))
    .replace(/\bas[ \t]+a[ \t]+(proves|shows|demonstrates|reflects|highlights)\b/gi, '$1');

  return out;
}

// ── Morphologically Exact Present-Participle (-ing) -> 3rd-Person Singular & Infinitive Converter ──
export function conjugateParticipleToPresent3rd(ingWord) {
  const lower = ingWord.toLowerCase();
  if (!lower.endsWith('ing') || lower.length <= 4) return ingWord;

  const irregular3rd = {
    being: 'is',
    having: 'has',
    doing: 'does',
    going: 'goes',
    undergoing: 'undergoes',
    foregoing: 'foregoes',
    echoing: 'echoes',
    vetoing: 'vetoes',
    dying: 'dies',
    lying: 'lies',
    tying: 'ties',
    vying: 'vies',
    making: 'makes',
    taking: 'takes',
    giving: 'gives',
    coming: 'comes',
    becoming: 'becomes',
    overcoming: 'overcomes',
    seeing: 'sees',
    overseeing: 'oversees',
    foreseeing: 'foresees',
    agreeing: 'agrees',
    disagreeing: 'disagrees',
    freeing: 'frees',
    fleeing: 'flees',
    guaranteeing: 'guarantees',
    ageing: 'ages',
    eyeing: 'eyes',
    singeing: 'singes',
    tingeing: 'tinges',
    dyeing: 'dyes',
    gluing: 'glues',
    suing: 'sues',
    pursuing: 'pursues',
    ensuing: 'ensues',
    issuing: 'issues',
    valuing: 'values',
    arguing: 'argues',
    rescuing: 'rescues',
    continuing: 'continues',
    accruing: 'accrues',
    construing: 'construes',
    subduing: 'subdues',
    imbuing: 'imbues',
    queueing: 'queues',
    queuing: 'queues',
    creating: 'creates',
    recreating: 'recreates',
    procreating: 'procreates',
    delineating: 'delineates',
    permeating: 'permeates',
  };
  if (Object.prototype.hasOwnProperty.call(irregular3rd, lower)) return irregular3rd[lower];

  const stem = lower.slice(0, -3);

  if (/(?:creat|delineat|permeat|nucleat|nauseat)$/.test(stem)) {
    return stem + 'es';
  }

  if (stem.endsWith('y') && stem.length >= 2 && !/[aeiou]y$/.test(stem)) {
    return stem.slice(0, -1) + 'ies';
  }

  if (/([bcdfghjklmnpqrstvwxz])\1$/.test(stem) && !/[lsz]$/.test(stem)) {
    return stem.slice(0, -1) + 's';
  }
  if (
    /^(compel|propel|excel|repel|expel|impel|dispel|control|patrol|enrol|extol|instil|distil|fulfil|appal|instal|annul|cancel|model|label|travel|level|channel|tunnel|signal|equal|rival|marshal|pedal|total|spiral|quarrel|fuel|duel|dial)l$/.test(
      stem
    )
  ) {
    return stem.slice(0, -1) + 's';
  }

  if (/(?:ss|sh|ch|x|zz)$/.test(stem)) {
    return stem + 'es';
  }

  if (/[cgvz]$/.test(stem)) {
    return stem + 'es';
  }
  if (/[^aeiou]l$/.test(stem) && !/ll$/.test(stem)) {
    return stem + 'es';
  }
  if (/^(rul|scal|schedul|profil|compil|fil|smil|styl|til|pil|mil|exil|reconcil|whil|consol|isol|viol|pol|rol|mol|hol|sol|stol|whol)$/.test(stem)) {
    return stem + 'es';
  }

  const noSilentEExceptions =
    /(?:develop|consider|deliver|discover|recover|uncover|cover|hover|lower|power|empower|overpower|tower|flower|shower|cower|trigger|foster|bolster|master|cluster|bluster|muster|luster|fluster|register|administer|minister|sinister|banister|canister|cloister|roister|encounter|counter|center|enter|reenter|render|surrender|tender|slender|gender|fender|bender|lender|sender|vendor|splendor|wander|squander|ponder|wonder|yonder|thunder|plunder|blunder|sunder|under|hinder|cinder|tinder|finder|binder|grinder|reminder|cylinder|order|border|disorder|recorder|warder|murder|girder|herder|offer|suffer|differ|prefer|refer|confer|transfer|infer|defer|pilfer|proffer|coffer|buffer|duffer|puffer|cater|water|alter|falter|palter|halter|psalter|filter|kilter|philter|shelter|welter|swelter|helter|skelter|pelt|shatter|scatter|matter|batter|chatter|flatter|platter|smatter|spatter|tatter|clatter|patter|hatter|natter|latter|clutter|flutter|mutter|stutter|utter|butter|cutter|gutter|putter|shutter|splutter|sputter|gather|lather|rather|father|weather|feather|leather|heather|tether|wether|together|altogether|bother|mother|smother|brother|other|another|further|strengthen|lengthen|shorten|heighten|lighten|tighten|brighten|frighten|straighten|broaden|widen|deepen|steepen|cheapen|sharpen|ripen|waken|awaken|weaken|shaken|taken|token|betoken|liken|darken|harken|hearken|thicken|sicken|quicken|blacken|slacken|soften|fasten|hasten|chasten|listen|glisten|christen|moisten|happen|open|reopen|pen|garden|burden|overburden|warden|harden|pardon|cordon|abandon|reckon|beckon|iron|environ|apron|patron|matron|citron|positron|neutron|proton|electron|photon|phonon|boson|fermion|lepton|hadron|baryon|meson|gluon|graviton|button|unbutton|glutton|mutton|cotton|bottom|blossom|bosom|custom|accustom|fathom|symptom|phantom|atom|idiom|axiom|theorem|problem|emblem|system|ecosystem|subsystem|item|totem|modem|tandem|random|freedom|wisdom|kingdom|boredom|martyrdom|stardom|seldom|venom|groom|bloom|boom|doom|gloom|loom|room|broom|mushroom|zoom|limit|visit|audit|edit|credit|exhibit|prohibit|inhibit|inhabit|orbit|profit|benefit|merit|inherit|deposit|elicit|solicit|recruit|suit|signal|model|label|travel|level|channel|tunnel|equal|rival|marshal|pedal|total|spiral|cancel|counsel|parcel|marvel|grovel|shovel|shrivel|swivel|snivel|drivel|chisel|weasel|pummel|funnel|barrel|quarrel|squirrel|apparel|enamel|caramel|flannel|panel|kennel|tassel|vessel|mussel|towel|vowel|trowel|bowel|disembowel|jewel|refuel|fuel|duel|unravel|ravel|gravel|gavel|navel|cavil|imperil|peril|pencil|stencil|council)$/;

  if (
    /(?:iz|is|at|ur|ir|or|ar|er|ul|il|el|al|ol|id|od|ud|ad|ed|ak|ek|ik|ok|uk|am|em|im|om|um|an|en|in|on|un|ap|ep|ip|op|up|as|es|os|us|av|ev|iv|ov|uv)$/.test(
      stem
    )
  ) {
    if (/[aeiou]{2}[bcdfghjklmnpqrstvwxz]$/.test(stem)) {
      return stem + 's';
    }
    if (/[^aeiou]{2}$/.test(stem)) {
      if (/(?:[bpcdfgkzt]l|rg|ng|lg|dg|nc|rc|lv|rv|past|wast|tast|hast|bast|chast)$/.test(stem)) {
        return stem + 'es';
      }
      return stem + 's';
    }
    if (!noSilentEExceptions.test(stem)) {
      return stem + 'es';
    }
  }

  return stem + 's';
}

export function conjugateParticipleToInfinitive(ingWord) {
  const third = conjugateParticipleToPresent3rd(ingWord);
  if (third === 'is') return 'be';
  if (third === 'has') return 'have';
  if (third === 'does') return 'do';
  if (third === 'goes') return 'go';
  if (third === 'undergoes') return 'undergo';
  if (third.endsWith('ies')) return third.slice(0, -3) + 'y';
  if (third.endsWith('es')) {
    const baseWithoutEs = third.slice(0, -2);
    if (/(?:ss|sh|ch|x|zz|o)$/.test(baseWithoutEs)) return baseWithoutEs;
    return third.slice(0, -1);
  }
  if (third.endsWith('s')) return third.slice(0, -1);
  return ingWord;
}

function conjugateInfinitiveToPresent3rd(baseVerb) {
  const lower = baseVerb.toLowerCase();
  if (!lower) return baseVerb;
  if (lower === 'be') return 'is';
  if (lower === 'have') return 'has';
  if (lower === 'do') return 'does';
  if (lower === 'go') return 'goes';
  if (lower.endsWith('y') && lower.length > 2 && !/[aeiou]y$/.test(lower)) {
    return lower.slice(0, -1) + 'ies';
  }
  if (/(?:s|sh|ch|x|z|o)$/.test(lower)) {
    return lower + 'es';
  }
  return lower + 's';
}

const NOT_ONLY_VERBS = new Set([
  'provide', 'offer', 'help', 'improve', 'enable', 'allow', 'make', 'give', 'create', 'reduce', 'increase', 'enhance', 'support', 'boost',
  'build', 'bring', 'deliver', 'teach', 'show', 'save', 'cut', 'drive', 'shape', 'affect', 'change', 'transform', 'expand', 'strengthen',
  'simplify', 'speed', 'protect', 'ensure', 'require', 'need', 'cost', 'take', 'have', 'foster', 'promote', 'encourage', 'empower', 'enrich',
  'benefit', 'impact', 'influence', 'contribute', 'lead', 'produce', 'generate', 'limit', 'raise', 'lower', 'serve', 'work', 'run', 'address',
  'solve', 'handle', 'manage', 'streamline', 'cover', 'include', 'contain', 'feature', 'reflect', 'reveal', 'demonstrate', 'highlight',
  'illustrate', 'accelerate', 'amplify', 'develop', 'deepen', 'broaden', 'unlock', 'open', 'add', 'bolster', 'undermine', 'threaten', 'harm',
  'hurt', 'damage', 'disrupt', 'challenge', 'inspire', 'motivate', 'connect', 'link', 'integrate', 'automate', 'optimize', 'optimise', 'secure',
  'look', 'seem', 'appear', 'sound', 'feel', 'remain', 'become',
]);

/**
 * Multi-stage humaniser transform v2.6 (site's transformHumaniser).
 */
export function transformHumaniser(text, opts = {}, ...legacyArgs) {
  const normalizedOpts =
    typeof opts === 'string'
      ? {
          style: opts,
          useContractions: legacyArgs[0] ?? true,
          intensity: legacyArgs[1] ?? 'balanced',
          stripChatWrappers: legacyArgs[2] ?? true,
          normalizeEmDashes: legacyArgs[3] ?? true,
          variationSeed: legacyArgs[4] ?? 0,
          protectAcademicCitations: legacyArgs[5] ?? true,
          englishDialect: legacyArgs[6] ?? 'auto',
        }
      : opts || {};

  const {
    style = 'chat',
    useContractions = true,
    intensity = 'balanced',
    stripChatWrappers = true,
    normalizeEmDashes = true,
    variationSeed = 0,
    protectAcademicCitations = true,
    englishDialect = 'auto',
  } = normalizedOpts;

  if (!text || !text.trim()) {
    return {
      text: '',
      replacementsCount: 0,
      structuresFixed: 0,
      emDashesFixed: 0,
      watermarksStripped: 0,
      changedTerms: [],
      protectedBlocksCount: 0,
    };
  }

  // Stage 1: Strip invisible Unicode watermarks, soft-hyphens, Trojan bidi controls, Tag characters & variation selectors
  const INVISIBLE_WATERMARK_RE =
    /[\u00AD\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFE00-\uFE0E\uFEFF\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu;
  const SPACE_WATERMARK_RE = /[\u00A0\u2009\u202F]/g;
  const watermarksStripped =
    (text.match(INVISIBLE_WATERMARK_RE)?.length || 0) + (text.match(SPACE_WATERMARK_RE)?.length || 0);
  const cleanedInput = text
    .replace(INVISIBLE_WATERMARK_RE, '')
    .replace(SPACE_WATERMARK_RE, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");

  const { text: protectedText, blocks } = protectBlocks(cleanedInput, protectAcademicCitations);
  let currentText = protectedText;
  let replacementsCount = 0;
  let structuresFixed = 0;
  let emDashesFixed = 0;
  const changedTerms = [];
  const usedReplacements = new Set();
  let occurrenceCounter = 0;

  // Stage 2: Strip ChatGPT / Claude conversational preambles & sign-offs
  if (stripChatWrappers) {
    if (AI_CHAT_PREAMBLE_REGEX.test(currentText)) {
      currentText = currentText.replace(AI_CHAT_PREAMBLE_REGEX, '');
      structuresFixed++;
    }
    if (AI_CHAT_POSTAMBLE_REGEX.test(currentText)) {
      currentText = currentText.replace(AI_CHAT_POSTAMBLE_REGEX, '');
      structuresFixed++;
    }
    // Clean robotic bold-colon list starters ("- **Point:** text") without injecting em-dashes when normalizeEmDashes is on
    if (style === 'chat' || style === 'casual' || style === 'email') {
      const boldBulletRegex = /^(\s*(?:[-*•]|\d+\.)\s+)\*\*([^*\n:]+?)(?::\*\*|\*\*:)\s+/gm;
      if (boldBulletRegex.test(currentText)) {
        currentText = currentText.replace(boldBulletRegex, normalizeEmDashes ? '$1$2: ' : '$1$2 — ');
        structuresFixed++;
      }
    }
  }

  // Stage 3: Rewrite signature AI syntactic templates
  const midSentenceFillerRegex =
    /([,;][ \t]+)(?:it is (?:worth noting|important to note|important to remember|worth mentioning) that|it bears mentioning that|it should be noted that)[ \t]+/gi;
  if (midSentenceFillerRegex.test(currentText)) {
    currentText = currentText.replace(midSentenceFillerRegex, '$1');
    structuresFixed++;
    replacementsCount++;
  }

  const contrastTemplates = [
    {
      regex: /\b(It is not|It's not|It isn't|This is not|This isn't)\s+(just|merely|only)\s+about\s+([^,;—.\n!?]{1,90}?)(?:[,;][ \t]*|[ \t]*—[ \t]*|[ \t]+--\s+)(it is|it's|this is|but rather)\s+about\s+/gi,
      repl:
        style === 'academic'
          ? ['Beyond $3, the primary focus is ', 'More than $3, this analysis centers on ', 'Rather than solely $3, the core issue is ']
          : ['Beyond $3, the real point is ', 'More than $3, this comes down to ', 'Rather than just $3, it centers on '],
    },
    {
      regex: /\b(It is not|It's not|It isn't|This is not|This isn't)\s+about\s+([^,;—.\n!?]{2,80}?)(?:[,;][ \t]*|[ \t]*—[ \t]*|[ \t]+--\s+)(it is|it's|this is|but rather)\s+about\s+/gi,
      repl:
        style === 'academic'
          ? ['Rather than $2, this analysis centers on ', 'Beyond $2, the primary focus is ', 'Instead of $2, the core issue is ']
          : ['Instead of $2, this comes down to ', 'Rather than $2, the real focus is ', 'More than $2, what matters is '],
    },
    {
      regex: /\b(It is not|It's not|It isn't|This is not|This isn't)\s+(just|merely|only)\s+([^,;—.\n!?]{1,90}?)(?:[,;][ \t]*|[ \t]*—[ \t]*|[ \t]+--\s+)(it is|it's|this is|but rather)\s+/gi,
      repl:
        style === 'academic'
          ? ['More than $3, it is ', 'Beyond $3, this represents ', 'Rather than solely $3, it is ']
          : ['More than $3, it is ', 'Beyond $3, this is ', 'Rather than just $3, it is '],
    },
    {
      regex: /\bNot only (does|do) ([^,;\n.!?]{3,90}?),?[ \t]+but (?:(it|they|he|she)[ \t]+)?also[ \t]+/gi,
      repl: [],
      custom: (g, pick) => {
        const aux = g[1].toLowerCase();
        const tokens = g[2].trim().split(/\s+/);
        const blockers = new Set(['the', 'a', 'an', 'this', 'that', 'these', 'those', 'my', 'our', 'their', 'its', 'your', 'his', 'her', 'each', 'every', 'some', 'any', 'no', 'of', 'in', 'on', 'for', 'with', 'to', 'and', 'or']);
        let vi = -1;
        for (let i = 1; i < tokens.length; i++) {
          if (NOT_ONLY_VERBS.has(tokens[i].toLowerCase()) && !blockers.has(tokens[i - 1].toLowerCase())) {
            vi = i;
            break;
          }
        }
        if (vi < 1) return null;
        const verb = aux === 'does' ? conjugateInfinitiveToPresent3rd(tokens[vi]) : tokens[vi].toLowerCase();
        const subject = tokens.slice(0, vi).join(' ');
        const rest = tokens.slice(vi + 1).join(' ');
        const startsUpper = /^[A-Z]/.test(g[0]);
        const lead = (startsUpper ? subject.charAt(0).toUpperCase() + subject.slice(1) : subject) + ' ' + verb + (rest ? ' ' + rest : '');
        const pronoun = g[3] ? g[3].toLowerCase() : '';
        const joiners = pronoun
          ? [', and ' + pronoun + ' also ', '. ' + pronoun.charAt(0).toUpperCase() + pronoun.slice(1) + ' also ', '; ' + pronoun + ' also ']
          : [', and also '];
        return lead + joiners[(pick + variationSeed) % joiners.length];
      },
    },
    {
      regex: /\bWhether you('re| are) an? ([^,;\n.!?]{1,60}?) or an? ([^,;\n.!?]{1,60}?),/gi,
      repl: ['For any $2 or $3,', 'From a $2 to a $3,', 'For a $2 or a $3 alike,'],
    },
    {
      regex: /\bWhether it(?:'s| is)\s+([^,;\n.!?]{2,55}?)\s+or\s+([^,;\n.!?]{2,55}?),\s+/gi,
      repl: [],
      custom: (g, pick) => {
        const first = g[1].trim();
        const second = g[2].trim();
        const startsUpper = /^[A-Z]/.test(g[0]);
        const isGerund = /^[a-z]+ing\b/i.test(first);
        const prefixes = isGerund
          ? style === 'academic'
            ? ['In ', 'Across ']
            : ['When ', 'In ']
          : ['For ', 'Across '];
        const chosen = prefixes[(pick + variationSeed) % prefixes.length];
        const conj = chosen === 'Across ' ? ' and ' : ' or ';
        const lead = startsUpper ? chosen : chosen.toLowerCase();
        return `${lead}${first}${conj}${second}, `;
      },
    },
    {
      regex: /\bFrom ([^,;\n.!?]{3,35}) to ([^,;\n.!?]{3,35}),?\s+and everything in between,\s*/gi,
      repl: ['Across both $1 and $2, ', 'Covering $1 through $2, ', 'Spanning $1 and $2, '],
    },
    {
      regex: /\bAt its core,\s+/gi,
      repl: style === 'academic' ? ['Fundamentally, ', 'In essence, ', 'Specifically, '] : ['Basically, ', 'In short, ', 'At heart, '],
    },
  ];

  contrastTemplates.forEach((tpl, idx) => {
    currentText = currentText.replace(tpl.regex, (...args) => {
      if (tpl.custom) {
        const rewritten = tpl.custom(args.map((a) => (typeof a === 'string' ? a : '')), idx + occurrenceCounter++);
        if (rewritten === null) return String(args[0]);
        structuresFixed++;
        return rewritten;
      }
      structuresFixed++;
      const templateStr = pickUniqueAlternative(tpl.repl, style, variationSeed, idx + occurrenceCounter++, usedReplacements);
      return templateStr
        .replace(/\$2_3RD/g, () => conjugateInfinitiveToPresent3rd(String(args[2] ?? '')))
        .replace(/\$([1-9])/g, (_, digit) => String(args[Number(digit)] ?? ''));
    });
  });

  // Stage 3.5: Discourse & transition orchestrator
  const transitionGroups = [
    {
      regex: /(^|\n\s*|[.!?][ \t]+)(?:Furthermore|Moreover|Additionally|In addition|What is more),\s+/gi,
      pool: {
        chat: ['Beyond that, ', 'Plus, ', '', 'Along with that, ', 'On top of that, ', 'Also, '],
        casual: ['Plus, ', 'Beyond that, ', '', 'Also, ', 'Along with that, ', 'On top of that, '],
        email: ['Along with that, ', 'Beyond that, ', '', 'Plus, ', 'Also, '],
        executive: ['Beyond that, ', '', 'In parallel, ', 'Equally important, ', 'Alongside this, '],
        academic: ['In parallel, ', 'Beyond this, ', '', 'Further, ', 'Alongside this, ', 'Concurrently, '],
        technical: ['In addition, ', '', 'Alongside this, ', 'Separately, ', 'Further, '],
      },
    },
    {
      regex: /(^|\n\s*|[.!?][ \t]+)(?:Consequently|Therefore|Thus|Hence|As a consequence),\s+/gi,
      pool: {
        chat: ['So, ', 'Because of that, ', 'As a result, ', 'That means ', 'In turn, '],
        casual: ['So, ', 'As a result, ', 'Because of this, ', 'That means '],
        email: ['As a result, ', 'Because of this, ', 'So, ', 'That means '],
        executive: ['As a result, ', 'Consequently, ', 'In turn, ', 'This means '],
        academic: ['As a result, ', 'In turn, ', 'Accordingly, ', 'Because of this, ', 'For this reason, '],
        technical: ['As a result, ', 'In turn, ', 'Because of this, ', 'So '],
      },
    },
    {
      regex: /(^|\n\s*|[.!?][ \t]+)(?:However|Nevertheless|Nonetheless|Be that as it may),\s+/gi,
      pool: {
        chat: ['That said, ', 'Still, ', 'Even so, ', 'At the same time, ', 'Yet '],
        casual: ['Still, ', 'That said, ', 'Even so, ', 'Though, '],
        email: ['That said, ', 'Still, ', 'At the same time, '],
        executive: ['That said, ', 'Still, ', 'Even so, ', 'Yet '],
        academic: ['Even so, ', 'Still, ', 'Yet, ', 'By contrast, ', 'At the same time, '],
        technical: ['However, ', 'That said, ', 'Still, ', 'Even so, '],
      },
    },
    {
      regex: /(^|\n\s*|[.!?][ \t]+)(?:In conclusion|To summarize|In summary|All in all|To sum up|Ultimately),\s+/gi,
      pool: {
        chat: ['Overall, ', 'To wrap up, ', 'In short, ', 'Taken together, ', 'Looking at the big picture, '],
        casual: ['Overall, ', 'In short, ', 'To wrap up, ', 'At the end of the day, '],
        email: ['Overall, ', 'In short, ', 'To wrap up, '],
        executive: ['Bottom line: ', 'In short, ', 'Overall, ', 'Taken together, '],
        academic: ['Taken together, ', 'Overall, ', 'In sum, ', 'Collectively, ', 'In synthesis, '],
        technical: ['In short, ', 'Overall, ', 'Taken together, ', 'Summary: '],
      },
    },
  ];

  transitionGroups.forEach((grp, gIdx) => {
    currentText = currentText.replace(grp.regex, (fullMatch, prefix) => {
      structuresFixed++;
      replacementsCount++;
      const choices = grp.pool[style] || grp.pool.casual;
      const chosen = pickUniqueAlternative(choices, style, variationSeed, gIdx + occurrenceCounter++, usedReplacements);
      const term = chosen.trim().replace(/,$/, '');
      if (term && !changedTerms.includes(term)) changedTerms.push(term);
      const matchedBody = fullMatch.slice(prefix.length);
      const isAllCaps = /[A-Z]{2,}/.test(matchedBody) && matchedBody === matchedBody.toUpperCase();
      return `${prefix}${isAllCaps ? chosen.toUpperCase() : chosen}`;
    });
  });
  currentText = capitalizeSentenceStartsSafely(currentText);

  const filterNeighborCollisions = (candidates, fullStr, offset, matchLen) => {
    const before = fullStr.slice(Math.max(0, offset - 28), offset);
    const after = fullStr.slice(offset + matchLen, Math.min(fullStr.length, offset + matchLen + 28));
    const prevWord = ((before.match(/(?:^|[\s([{"'])([A-Za-z'-]+)[ \t]+$/) || [])[1] || '').toLowerCase();
    const nextWord = ((after.match(/^[ \t]+([A-Za-z'-]+)/) || [])[1] || '').toLowerCase();
    if (!prevWord && !nextWord) return candidates;
    const filtered = candidates.filter((cand) => {
      if (!cand.trim()) return true;
      const tokens = cand.trim().toLowerCase().replace(/[.,!?;:]+$/, '').split(/\s+/);
      const firstTok = tokens[0] || '';
      const lastTok = tokens[tokens.length - 1] || '';
      if (prevWord && firstTok === prevWord) return false;
      if (nextWord && lastTok === nextWord) return false;
      return true;
    });
    return filtered.length > 0 ? filtered : candidates;
  };

  // Stage 4: Multi-word phrase replacements
  PHRASE_REPLACEMENTS.forEach((item, idx) => {
    const regex = buildPhraseRegex(item.phrase, 'gi');
    if (regex.test(currentText)) {
      regex.lastIndex = 0;
      currentText = currentText.replace(regex, (m, ...rest) => {
        const fullStr = String(rest[rest.length - 1] ?? '');
        const offset = Number(rest[rest.length - 2] ?? 0);
        replacementsCount++;
        const pool =
          style === 'academic'
            ? item.alternatives.filter(
                (a) =>
                  !/\b(lots|plenty|kicker|catch|bottom line|dive|dig into|look into|key here|worth noting|keep in mind|bear in mind|don't forget|first off|to wrap up|big picture|at the end of the day|what's more|don't|it's|let's|we'll)\b/i.test(
                    a
                  )
              )
            : item.alternatives;
        const basePool = pool.length > 0 ? pool : item.alternatives;
        const nextWord = ((fullStr.slice(offset + m.length, offset + m.length + 24).match(/^[ \t]+([A-Za-z'-]+)/) || [])[1] || '').toLowerCase();
        const gerundSafe = nextWord.length > 4 && /ing$/.test(nextWord) ? basePool.filter((a) => /\b(?:to|of|for|in|on|at|by|with|from|about)$/i.test(a.trim())) : [];
        const slotPool = gerundSafe.length > 0 ? gerundSafe : basePool;
        const safePool = filterNeighborCollisions(slotPool, fullStr, offset, m.length);
        const repl = pickUniqueAlternative(safePool, style, variationSeed, idx + occurrenceCounter++, usedReplacements);
        if (repl && !changedTerms.includes(repl)) changedTerms.push(repl);
        return matchCase(m, repl);
      });
    }
  });

  // Stage 4.5: Quantifier slot guards for "a myriad <noun>" and "a plethora <noun>" (missing "of")
  currentText = currentText.replace(/\ba[ \t]+myriad\b(?![ \t]+of\b)/gi, (m) => {
    replacementsCount++;
    const pool = style === 'academic' ? ['numerous', 'multiple', 'several'] : ['many', 'countless', 'numerous'];
    const repl = pickUniqueAlternative(pool, style, variationSeed, occurrenceCounter++, usedReplacements);
    if (repl && !changedTerms.includes(repl)) changedTerms.push(repl);
    return matchCase(m, repl);
  });
  currentText = currentText.replace(
    /\ba[ \t]+plethora(?=[ \t]+[A-Za-z])(?![ \t]+(?:of|in|on|at|for|with|from|to|by)\b)/gi,
    (m) => {
      replacementsCount++;
      const pool = style === 'academic' ? ['numerous', 'an abundance of', 'a broad array of'] : ['many', 'plenty of', 'numerous'];
      const repl = pickUniqueAlternative(pool, style, variationSeed, occurrenceCounter++, usedReplacements);
      if (repl && !changedTerms.includes(repl)) changedTerms.push(repl);
      return matchCase(m, repl);
    }
  );

  // Stage 5: Single-word AI vocabulary replacements (with POS-slot, modifier & neighbor-collision guards)
  const pureBaseVerbs = new Set([
    'delve', 'leverage', 'utilize', 'utilise', 'facilitate', 'streamline', 'underscore', 'foster',
    'navigate', 'unpack', 'unravel', 'embark', 'spearhead', 'bolster', 'harness', 'elevate',
    'elucidate', 'delineate', 'ameliorate', 'mitigate', 'exemplify', 'resonate', 'captivate',
    'galvanize', 'articulate', 'illustrate', 'encompass', 'encapsulate', 'embody', 'epitomize',
    'alleviate', 'circumvent', 'proliferate', 'propagate', 'disseminate', 'exacerbate', 'perpetuate',
    'undermine', 'demarcate', 'substantiate', 'corroborate', 'validate', 'authenticate', 'accentuate',
    'amplify', 'synergize', 'operationalize', 'operationalise', 'curate', 'optimize', 'optimise',
    'prioritize', 'prioritise', 'illuminate', 'spotlight', 'intertwine', 'intersect', 'catalyze',
    'catapult', 'culminate', 'transcend', 'supersede', 'supplant', 'incentivize', 'incentivise',
    'conceptualize', 'contextualize', 'revolutionize', 'revolutionise', 'juxtapose', 'extrapolate',
    'interpolate', 'orchestrate', 'demystify', 'supercharge', 'skyrocket', 'turbocharge', 'reimagine',
    'empower', 'unleash', 'unlock', 'crystallize', 'crystallise', 'codify', 'recalibrate',
    'interrogate', 'anchor', 'double-click', 'showcase',
  ]);
  const posSlotOverrides = {
    articulate: { nominal: ['well-spoken', 'clear', 'expressive'], adjectival: ['well-spoken', 'clear', 'expressive'], verbal: ['express', 'explain', 'voice'] },
    spotlight: { nominal: ['focus', 'attention'], verbal: ['highlight', 'feature', 'focus on'] },
    endeavor: { nominal: ['effort', 'attempt', 'project'], verbal: ['try', 'strive', 'aim', 'work'] },
    endeavour: { nominal: ['effort', 'attempt', 'project'], verbal: ['try', 'strive', 'aim', 'work'] },
    benchmark: { nominal: ['standard', 'baseline', 'reference'], verbal: ['test', 'measure', 'evaluate'] },
    integral: { nominal: 'preserve', adjectival: ['key', 'core', 'central', 'vital'] },
    imperative: { nominal: ['priority', 'requirement', 'necessity'], adjectival: ['essential', 'vital', 'critical', 'urgent'] },
    stalwart: { nominal: ['veteran', 'pillar', 'mainstay'], adjectival: ['loyal', 'strong', 'steady'] },
    prerequisite: { nominal: ['requirement', 'must-have', 'condition'], adjectival: ['required', 'needed', 'necessary'] },
    curate: { nominal: 'preserve', verbal: ['select', 'organize', 'gather'] },
    underscore: { nominal: 'preserve', verbal: ['highlight', 'emphasize', 'show', 'stress', 'point to'] },
    anchor: { nominal: 'preserve', verbal: ['ground', 'base', 'center', 'root'] },
    showcase: { nominal: 'preserve', verbal: ['highlight', 'show', 'present', 'demonstrate'] },
  };
  const LANDSCAPE_BUSINESS_MODS = new Set(['competitive', 'economic', 'regulatory', 'legal', 'political', 'media', 'business', 'industry', 'market', 'policy', 'financial', 'geopolitical', 'security', 'threat', 'cyber', 'healthcare', 'retail']);
  const LANDSCAPE_DIGITAL_MODS = new Set(['digital', 'online', 'technological', 'tech', 'modern', 'current', 'evolving', 'changing']);
  const TO_COMPLEMENT = /^[ \t]+[A-Za-z'’-]+(?:[ \t]+[A-Za-z'’-]+){0,4}[ \t]+to[ \t]/i;
  const NAVIGATE_TO = /^[ \t]+(?:to|into|through|back)\b/i;
  const NAVIGATE_BETWEEN = /^[ \t]+between\b/i;
  const INFO_OBJECT = /^[ \t]+(?:[A-Za-z'’-]+[ \t]+){0,2}(?:insights?|data|knowledge|information|answers?|findings|intelligence)\b/i;
  const DELVE_PREP_AHEAD = /^[ \t]+(?:[A-Za-z-]+[ \t]+){0,2}(?:into|in|through)\b/i;
  const CLAUSE_END_PUNCT = /^[ \t]*(?:[.!?;:,)\]}]|$)/;
  const modifierPools = {
    delve: [
      { test: (_p, after) => DELVE_PREP_AHEAD.test(after), pool: style === 'academic' ? ['probe', 'inquire', 'look'] : ['look', 'dig', 'probe'] },
      { test: (_p, after) => CLAUSE_END_PUNCT.test(after), pool: ['explore', 'investigate', 'probe'] },
    ],
    delves: [
      { test: (_p, after) => DELVE_PREP_AHEAD.test(after), pool: style === 'academic' ? ['probes', 'inquires', 'looks'] : ['looks', 'digs', 'probes'] },
      { test: (_p, after) => CLAUSE_END_PUNCT.test(after), pool: ['explores', 'investigates', 'probes'] },
    ],
    delving: [
      { test: (_p, after) => DELVE_PREP_AHEAD.test(after), pool: style === 'academic' ? ['probing', 'inquiring', 'looking'] : ['looking', 'digging', 'probing'] },
      { test: (_p, after) => CLAUSE_END_PUNCT.test(after), pool: ['exploring', 'investigating', 'probing'] },
    ],
    delved: [
      { test: (_p, after) => DELVE_PREP_AHEAD.test(after), pool: style === 'academic' ? ['probed', 'inquired', 'looked'] : ['looked', 'dug', 'probed'] },
      { test: (_p, after) => CLAUSE_END_PUNCT.test(after), pool: ['explored', 'investigated', 'probed'] },
    ],
    landscape: [
      { test: (prev) => LANDSCAPE_BUSINESS_MODS.has(prev), pool: ['market', 'field', 'environment'] },
      { test: (prev) => LANDSCAPE_DIGITAL_MODS.has(prev), pool: ['world', 'space', 'environment'] },
    ],
    landscapes: [
      { test: (prev) => LANDSCAPE_BUSINESS_MODS.has(prev), pool: ['markets', 'fields', 'environments'] },
      { test: (prev) => LANDSCAPE_DIGITAL_MODS.has(prev), pool: ['worlds', 'spaces', 'environments'] },
    ],
    navigate: [
      { test: (_p, after) => NAVIGATE_TO.test(after), pool: ['go', 'head', 'move'] },
      { test: (_p, after) => NAVIGATE_BETWEEN.test(after), pool: ['move', 'switch'] },
    ],
    navigates: [
      { test: (_p, after) => NAVIGATE_TO.test(after), pool: ['goes', 'heads', 'moves'] },
      { test: (_p, after) => NAVIGATE_BETWEEN.test(after), pool: ['moves', 'switches'] },
    ],
    navigated: [
      { test: (_p, after) => NAVIGATE_TO.test(after), pool: ['headed', 'moved', 'proceeded'] },
      { test: (_p, after) => NAVIGATE_BETWEEN.test(after), pool: ['moved', 'switched'] },
    ],
    navigating: [
      { test: (_p, after) => NAVIGATE_TO.test(after), pool: ['going', 'heading', 'moving'] },
      { test: (_p, after) => NAVIGATE_BETWEEN.test(after), pool: ['moving', 'switching'] },
    ],
    empower: [{ test: (_p, after) => TO_COMPLEMENT.test(after), pool: ['enable', 'help', 'equip', 'allow'] }],
    empowers: [{ test: (_p, after) => TO_COMPLEMENT.test(after), pool: ['enables', 'helps', 'equips', 'allows'] }],
    empowering: [{ test: (_p, after) => TO_COMPLEMENT.test(after), pool: ['enabling', 'helping', 'equipping', 'allowing'] }],
    empowered: [{ test: (_p, after) => TO_COMPLEMENT.test(after), pool: ['enabled', 'equipped', 'allowed'] }],
    unlock: [{ test: (_p, after) => INFO_OBJECT.test(after), pool: ['gain', 'get', 'find'] }],
    unlocks: [{ test: (_p, after) => INFO_OBJECT.test(after), pool: ['gains', 'gets', 'uncovers'] }],
    unlocked: [{ test: (_p, after) => INFO_OBJECT.test(after), pool: ['gained', 'uncovered', 'found'] }],
    unlocking: [{ test: (_p, after) => INFO_OBJECT.test(after), pool: ['gaining', 'getting', 'finding'] }],
  };
  const nominalDetSet = new Set(['a', 'an', 'the', 'my', 'your', 'our', 'their', 'his', 'its', 'no', 'every', 'each', 'another', 'this', 'that', 'these', 'those']);
  const nominalPrepSet = new Set(['for', 'of', 'with', 'without', 'from', 'through', 'as', 'into', 'over', 'under', 'by', 'against', 'beyond', 'via']);
  const nominalQuantSet = new Set(['more', 'less', 'much', 'little', 'some', 'any', 'enough', 'extra', 'additional', 'greater', 'maximum', 'minimum', 'zero', 'full', 'total', 'real']);
  const singularOnlyDetSet = new Set(['a', 'an', 'each', 'every', 'another', 'this', 'that']);
  const verbalAuxOrPronSet = new Set([
    'must', 'should', 'would', 'could', 'can', 'may', 'might', 'will', 'shall', 'do', 'does', 'did',
    "don't", "doesn't", "didn't", 'cannot', "can't", "won't", "shouldn't", "couldn't", "wouldn't", "let's",
    'we', 'they', 'i', 'you',
  ]);
  const copulaOrIntensifierSet = new Set([
    'very', 'quite', 'highly', 'deeply', 'remarkably', 'truly', 'fairly', 'rather', 'too', 'so', 'more', 'most', 'less', 'least',
    'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being', 'seem', 'seems', 'seemed', 'appear', 'appears', 'appeared', 'remain', 'remains', 'remained', 'become', 'becomes', 'became',
  ]);
  const passiveAuxSet = new Set(['be', 'is', 'are', 'was', 'were', 'been', 'being', 'get', 'gets', 'got', 'gotten', 'getting', 'as']);

  const minSeverity = intensity === 'light' ? 4 : intensity === 'balanced' ? 3 : 1;
  Object.entries(AI_WORDS_MAP).forEach(([word, data], idx) => {
    if (data.severity < minSeverity) return;
    if ((style === 'academic' || style === 'technical') && ACADEMIC_METHODOLOGY_TERMS.has(word)) {
      return;
    }
    const escapedWord = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?<![A-Za-z0-9_-])${escapedWord}(?![A-Za-z0-9_-])`, 'gi');
    if (regex.test(currentText)) {
      regex.lastIndex = 0;
      currentText = currentText.replace(regex, (m, offset, fullStr) => {
        // Guard mid-sentence Title-Case proper nouns and brand names (e.g. "David Foster Wallace", "Cisco Catalyst")
        if (/^[A-Z][a-z]/.test(m)) {
          const prefixSlice = fullStr.slice(Math.max(0, offset - 48), offset);
          const atBoundaryStart =
            offset === 0 ||
            /^\s*$/.test(fullStr.slice(0, offset)) ||
            /(?:^|\n)[ \t]*(?:(?:[-*+>\u2022]|\d+[.)]|#{1,6})[ \t]+)?[*_"'([{\u201C\u2018]*$/.test(prefixSlice) ||
            /(?:(?<!\b(?:Mr|Mrs|Ms|Dr|Prof|Rev|St|Jr|Sr))\.[ \t]+|[!?\n:][ \t]*|["'(\u201C\u2018][ \t]*)[*_]*$/.test(prefixSlice);
          if (!atBoundaryStart) {
            return m;
          }
        }
        const beforeSlice = fullStr.slice(Math.max(0, offset - 32), offset);
        const afterSlice = fullStr.slice(offset + m.length, Math.min(fullStr.length, offset + m.length + 56));
        const prevWord = ((beforeSlice.match(/(?:^|[\s([{"'])([A-Za-z'-]+)[ \t]+$/) || [])[1] || '').toLowerCase();
        const prevTwoWord = ((beforeSlice.match(/(?:^|[\s([{"'])([A-Za-z'-]+)[ \t]+[A-Za-z'-]+[ \t]+$/) || [])[1] || '').toLowerCase();
        const prevTwo = ((beforeSlice.match(/([A-Za-z'-]+)[ \t]+to[ \t]+$/i) || [])[1] || '').toLowerCase();
        const isInfinitiveTo =
          prevWord === 'to' &&
          !['due', 'according', 'prior', 'key', 'central', 'essential', 'vital', 'crucial', 'critical', 'akin', 'similar', 'compared', 'relative', 'thanks', 'next', 'close'].includes(prevTwo);
        const isDetModNominal =
          singularOnlyDetSet.has(prevTwoWord) &&
          Boolean(prevWord) &&
          !verbalAuxOrPronSet.has(prevWord) &&
          prevWord !== 'to' &&
          prevWord !== 'not';
        const isNominalSlot = nominalDetSet.has(prevWord) || nominalPrepSet.has(prevWord) || isDetModNominal;
        const isPureVerbNominalSlot = isNominalSlot || nominalQuantSet.has(prevWord);
        const isVerbalSlot = isInfinitiveTo || verbalAuxOrPronSet.has(prevWord);
        const isAdjSlot = copulaOrIntensifierSet.has(prevWord);
        const followedByPrepOrPunct = /^(?:[.,;:!?)\]}"']|[ \t]+(?:of|in|on|at|for|with|from|by|to|into|over|under|between|among|across|through|during|before|after|without|within|that|which|who|whom|whose|where|when|and|or|but)\b|$)/i.test(
          afterSlice
        );

        let basePool =
          style === 'academic' && Object.prototype.hasOwnProperty.call(ACADEMIC_AI_OVERRIDES, word)
            ? ACADEMIC_AI_OVERRIDES[word]
            : data.alternatives;
        const posRule = posSlotOverrides[word];
        if (posRule) {
          if (isVerbalSlot && posRule.verbal) {
            basePool = posRule.verbal;
          } else if (isAdjSlot && posRule.adjectival) {
            basePool = posRule.adjectival;
          } else if (isNominalSlot) {
            if (!followedByPrepOrPunct && posRule.adjectival) {
              basePool = posRule.adjectival;
            } else if (posRule.nominal === 'preserve') {
              return m;
            } else if (posRule.nominal) {
              basePool = posRule.nominal;
            }
          }
        } else if (pureBaseVerbs.has(word) && isPureVerbNominalSlot) {
          return m;
        }

        const modRules = modifierPools[word];
        if (modRules) {
          const hit = modRules.find((rule) => rule.test(prevWord, afterSlice));
          if (hit) basePool = hit.pool;
        }

        if (word.endsWith('ed') && (passiveAuxSet.has(prevWord) || /^[ \t]+by\b/i.test(afterSlice))) {
          const singleWordParticiples = basePool.filter((a) => !a.trim().includes(' '));
          if (singleWordParticiples.length > 0) basePool = singleWordParticiples;
        }

        const safePool = filterNeighborCollisions(basePool, fullStr, offset, m.length);
        replacementsCount++;
        const repl = pickUniqueAlternative(safePool, style, variationSeed, idx + occurrenceCounter++, usedReplacements);
        if (repl && !changedTerms.includes(repl)) changedTerms.push(repl);
        return matchCase(m, repl);
      });
    }
  });

  // Stage 6: Normalise excessive Clause-Level AI Em-Dashes
  if (normalizeEmDashes) {
    let dashCounter = 0;
    let clauseDashCounter = 0;
    let asideOpen = false;
    const dashProbe = /[ \t]*—[ \t]*|[ \t]+–[ \t]+|[ \t]+--[ \t]+/;
    const independentClauseStart = /^(?:I|[Ww]e|[Yy]ou|[Tt]hey|[Hh]e|[Ss]he|[Ii]t|[Tt]here)\b/;
    currentText = currentText.replace(CLAUSE_EM_DASH_REGEX, (match, offset, fullStr) => {
      dashCounter++;
      emDashesFixed++;
      const tail = fullStr.slice(offset + match.length);
      if (asideOpen) {
        asideOpen = false;
        return /^(?:[.!?)]|$)/.test(tail) ? '' : ', ';
      }
      if (dashProbe.test(tail.split(/[.!?\n]/)[0])) {
        asideOpen = true;
        return ', ';
      }
      if (independentClauseStart.test(tail)) {
        clauseDashCounter++;
        return /^I\b/.test(tail) || clauseDashCounter % 2 === 1 ? '. ' : '; ';
      }
      if (style === 'chat' || style === 'casual') {
        return dashCounter % 2 === 1 ? ', ' : ' - ';
      }
      return dashCounter % 2 === 1 ? ', ' : '; ';
    });
  }

  // Stage 7: Burstiness & Morphologically Exact Cadence Splitter
  if (intensity === 'balanced' || intensity === 'deep') {
    currentText = currentText.replace(/[,;]\s+thereby\s+([a-z]+ing)\b/gi, (fullMatch, ingWord, offset, fullStr) => {
      structuresFixed++;
      const trailingSlice = fullStr.slice(offset + fullMatch.length, offset + fullMatch.length + 70);
      if (/^[^.;!?]{1,55}\band\s+[a-z]+ing\b/i.test(trailingSlice)) {
        return `, ${ingWord}`;
      }
      const thirdVerb = conjugateParticipleToPresent3rd(ingWord);
      const infVerb = conjugateParticipleToInfinitive(ingWord);
      const choices =
        style === 'academic'
          ? [`. This ${thirdVerb}`, `; in turn, this ${thirdVerb}`, `, which directly ${thirdVerb}`]
          : [`. This ${thirdVerb}`, `, which directly ${thirdVerb}`, `, helping to ${infVerb}`];
      const chosen = pickUniqueAlternative(choices, style, variationSeed, occurrenceCounter++, usedReplacements);
      if (!changedTerms.includes(thirdVerb)) changedTerms.push(thirdVerb);
      return chosen;
    });

    currentText = currentText.replace(
      /[,;]\s+(?:ultimately|finally|in the end|thus|hence|consequently)\s+([a-z]+ing)\b/gi,
      (fullMatch, ingWord, offset, fullStr) => {
        structuresFixed++;
        const trailingSlice = fullStr.slice(offset + fullMatch.length, offset + fullMatch.length + 70);
        if (/^[^.;!?]{1,55}\band\s+[a-z]+ing\b/i.test(trailingSlice)) {
          return `, ultimately ${ingWord}`;
        }
        const thirdVerb = conjugateParticipleToPresent3rd(ingWord);
        const choices =
          style === 'academic'
            ? [`. In turn, this ${thirdVerb}`, `. Accordingly, this ${thirdVerb}`, ` and ${thirdVerb}`]
            : [`. In the end, this ${thirdVerb}`, `. That ultimately ${thirdVerb}`, ` and ${thirdVerb}`];
        const chosen = pickUniqueAlternative(choices, style, variationSeed, occurrenceCounter++, usedReplacements);
        if (!changedTerms.includes(thirdVerb)) changedTerms.push(thirdVerb);
        return chosen;
      }
    );

    const staticClauseSplitters = [
      {
        regex: /,\s+ensuring\s+that\s+/g,
        replacements:
          style === 'academic'
            ? ['. This ensures that ', '; in doing so, it ensures that ', ' so that ']
            : ['. This makes sure ', '. That way, ', ' so that '],
      },
      {
        regex: /,\s+which\s+in\s+turn\s+/g,
        replacements:
          style === 'academic'
            ? ['. In turn, this ', '; consequently, this ', ' and subsequently ']
            : ['. That in turn ', '. As a result, it ', ' and then '],
      },
      {
        regex: /,\s+making\s+it\s+easier\s+to\s+/g,
        replacements:
          style === 'academic'
            ? ['. This simplifies efforts to ', ', which enables researchers to ', ' so teams can more readily ']
            : ['. That makes it much easier to ', ' so you can easily ', '. From there, it is simpler to '],
      },
      {
        regex: /,\s+demonstrating\s+that\s+/g,
        replacements: ['. This demonstrates that ', '. These results show that ', '; notably, this shows that '],
      },
      {
        regex: /,\s+suggesting\s+that\s+/g,
        replacements: ['. This suggests that ', '. Such patterns indicate that ', '; in turn, this implies that '],
      },
    ];

    staticClauseSplitters.forEach((sp, idx) => {
      if (sp.regex.test(currentText)) {
        sp.regex.lastIndex = 0;
        currentText = currentText.replace(sp.regex, () => {
          structuresFixed++;
          return pickUniqueAlternative(sp.replacements, style, variationSeed, idx + occurrenceCounter++, usedReplacements);
        });
      }
    });

    const discourseOpenerSet = new Set([
      'overall', 'plus', 'also', 'still', 'further', 'furthermore', 'moreover', 'additionally',
      'however', 'nevertheless', 'nonetheless', 'consequently', 'therefore', 'thus', 'hence',
      'accordingly', 'meanwhile', 'similarly', 'likewise', 'notably', 'specifically', 'importantly',
      'beyond that', 'beyond this', 'along with that', 'alongside this', 'on top of that',
      'at the same time', 'that said', 'even so', 'as a result', 'because of this', 'because of that',
      'in short', 'in sum', 'in synthesis', 'in parallel', 'in addition', 'in turn', 'in practice',
      'for example', 'for instance', 'for this reason', 'by contrast', 'taken together', 'to wrap up',
      'at the end of the day',
    ]);
    const paragraphs = currentText.split(/\n{2,}/);
    const seenParaOpeners = new Set();
    const processedParagraphs = paragraphs.map((para, pIdx) => {
      let updatedPara = para.replace(/^\n+|\s+$/g, '');

      const openerMatch = updatedPara.match(/^([A-Za-z']+(?:\s+[A-Za-z']+){0,4}),\s+/);
      if (openerMatch) {
        const openerKey = openerMatch[1].toLowerCase();
        if (discourseOpenerSet.has(openerKey)) {
          if (seenParaOpeners.has(openerKey)) {
            updatedPara = updatedPara.slice(openerMatch[0].length);
            if (/^[a-z]/.test(updatedPara)) {
              updatedPara = updatedPara.charAt(0).toUpperCase() + updatedPara.slice(1);
            }
            structuresFixed++;
          } else {
            seenParaOpeners.add(openerKey);
          }
        }
      }

      const lines = updatedPara.split('\n');
      const processedLines = lines.map((line, lIdx) => {
        if (/^\s*(?:#{1,6}\s|\|)/.test(line)) return line;
        const leadingIndent = (line.match(/^[ \t]+/) || [''])[0];
        const sentences = splitSentencesSafely(line);
        let prevStarter = '';
        const variedSentences = sentences.map((s, sIdx) => {
          let currentSent = s;

          const starterMatch = currentSent.trim().match(/^([A-Za-z']+)\s+([a-z]+)/);
          if (starterMatch) {
            const firstWord = starterMatch[1].toLowerCase();
            if (firstWord === prevStarter && firstWord === 'this') {
              const anaphoraPrefixes =
                style === 'academic'
                  ? ['In this context, this ', 'Specifically, this ', 'At the same time, this ']
                  : ['In practice, this ', 'At the same time, this ', 'Here, this '];
              const chosenPrefix = anaphoraPrefixes[(pIdx + sIdx + variationSeed) % anaphoraPrefixes.length];
              currentSent = currentSent.replace(/^This\s+/, chosenPrefix);
              structuresFixed++;
            }
            prevStarter = firstWord;
          }

          const sentWords = currentSent.match(/\b[a-zA-Z'-]+\b/g) || [];
          const wordCount = sentWords.filter((w) => !w.startsWith('__PROTECTED')).length;
          const independentClauseAndRegex =
            /,[ \t]+(?:(while|whereas)|(and)(?=[ \t]+(?:we|they|it|he|she|you|i|this|that|these|those|the|a|an|our|their|its|his|her|your|my|many|most|some|all|several|prior|recent|such|each|every)\b))[ \t]+([a-z])/i;
          if (wordCount >= 22 && independentClauseAndRegex.test(currentSent)) {
            structuresFixed++;
            const splitIsAdditive = Boolean((currentSent.match(independentClauseAndRegex) || [])[2]);
            const connectorChoices = splitIsAdditive
              ? style === 'chat' || style === 'casual'
                ? ['. Plus, ', '. Also, ', '. On top of that, ', '. ']
                : style === 'academic'
                ? ['. In addition, ', '. Concurrently, ', '. Likewise, ', '. ']
                : ['. Also, ', '. In addition, ', '. On top of that, ', '. ']
              : style === 'chat' || style === 'casual'
              ? ['. Meanwhile, ', '. At the same time, ', '. By comparison, ', '. ']
              : style === 'academic'
              ? ['. By contrast, ', '. At the same time, ', '. Concurrently, ', '. ']
              : ['. Meanwhile, ', '. By contrast, ', '. At the same time, ', '. '];
            const connector = connectorChoices[(pIdx + lIdx + sIdx + variationSeed) % connectorChoices.length];
            const needsCap = connector.trim().endsWith('.');
            return currentSent.replace(independentClauseAndRegex, (_, _contrastWord, _andWord, firstChar) =>
              connector + (needsCap ? firstChar.toUpperCase() : firstChar.toLowerCase())
            );
          }
          if (wordCount >= 21 && /,[ \t]+which[ \t]+([a-z]+s)\b/i.test(currentSent)) {
            structuresFixed++;
            const relChoices =
              style === 'academic'
                ? ['. This ', '; in turn, this ', '. Consequently, this ']
                : ['. This ', '. In practice, this ', '. That directly '];
            const chosenRel = relChoices[(pIdx + lIdx + sIdx + variationSeed) % relChoices.length];
            return currentSent.replace(/,[ \t]+which[ \t]+([a-z]+s)\b/i, (_, verb) => `${chosenRel}${verb}`);
          }
          const trailingParticipleMatch = currentSent.match(
            /^(.*?),[ \t]+(enabling|allowing|forcing|prompting|causing|helping|driving|creating|generating|producing|yielding|reducing|increasing|improving|enhancing|accelerating|expanding|highlighting|showcasing|underscoring|emphasizing|emphasising|illustrating|signaling|signalling|reflecting|revealing|reinforcing|confirming|showing|stressing|demonstrating|presenting|exhibiting|featuring|proving|indicating)[ \t]+([^,]+)$/i
          );
          if (wordCount >= 18 && trailingParticipleMatch) {
            const rawPrefixWords = trailingParticipleMatch[1].match(/\b[a-zA-Z'-]+\b/g) || [];
            const prefixWords = rawPrefixWords.filter((w) => !w.startsWith('__PROTECTED')).length;
            const tailText = trailingParticipleMatch[3];
            if (prefixWords >= 5 && !/\band\s+[a-z]+ing\b/i.test(tailText.slice(0, 55))) {
              structuresFixed++;
              const thirdVerb = conjugateParticipleToPresent3rd(trailingParticipleMatch[2]);
              const bridge =
                style === 'academic'
                  ? ['. In turn, this ', '. Specifically, this ', '; in turn, this '][(pIdx + lIdx + sIdx + variationSeed) % 3]
                  : ['. This ', '. That ', '. In practice, this '][(pIdx + lIdx + sIdx + variationSeed) % 3];
              return `${trailingParticipleMatch[1]}${bridge}${thirdVerb} ${tailText}`;
            }
          }
          return currentSent;
        });
        const joinedLine = variedSentences.join(' ');
        return leadingIndent && !joinedLine.startsWith(leadingIndent) ? leadingIndent + joinedLine.trimStart() : joinedLine;
      });

      return processedLines.join('\n');
    });
    currentText = processedParagraphs.join('\n\n');
  }

  // Stage 8: Tone & Contraction Calibration
  if (useContractions && style !== 'academic') {
    const auxHaveParticipleLookahead =
      '(?=[ \\t]+(?:(?:already|always|also|often|just|only|ever|never|still|recently|now)[ \\t]+)?(?:been|got|gotten|had|done|made|seen|taken|given|found|known|shown|grown|come|gone|run|set|put|kept|left|lost|held|spent|sent|brought|thought|led|built|begun|proven|[a-z]{3,}ed)\\b)';
    const whOrComparativeTraceLookbehind =
      '(?<!\\b(?:who|what|where|when|why|how|which|whatever|whoever|wherever|whichever|however|than|as)[ \\t]+)';
    const nonFinalClauseLookahead =
      '(?=[ \\t]+(?!(?:and|or|but|nor|yet|so|than|as)\\b)[A-Za-z0-9"\'])';
    Object.entries(CONTRACTION_MAP).forEach(([full, contract]) => {
      const isNegation = /\bnot$|^cannot$/i.test(full);
      const isAuxHave = /\bhave$/i.test(full) && !isNegation;
      const prefixGuard = isNegation || isAuxHave ? '' : whOrComparativeTraceLookbehind;
      const suffixGuard = isNegation ? '' : isAuxHave ? auxHaveParticipleLookahead : nonFinalClauseLookahead;
      const regex = new RegExp(`${prefixGuard}\\b${full}\\b${suffixGuard}`, 'gi');
      if (regex.test(currentText)) {
        regex.lastIndex = 0;
        currentText = currentText.replace(regex, (m) => matchCase(m, contract));
      }
    });
  } else {
    currentText = currentText.replace(
      /\b(it's)\s+(been|become|grown|shown|taken|had|got|gotten|made|done|given|seen|come|gone|found|known|led|kept|left|brought|thought|built|spent|sent|lost|held|set|put|run|begun|proven|demonstrated|remained|emerged|evolved)\b/gi,
      (_, its, pp) => `${matchCase(its, 'it has')} ${pp}`
    );
    currentText = currentText.replace(
      /\b(it's)\s+(not|never|always|also|often|already|still|just|only|even|recently|now|since)\s+(been|become|grown|shown|taken|had|made|done|given|seen|come|gone|found|known|led|proven|demonstrated|remained|emerged|evolved)\b/gi,
      (_, its, adv, pp) => `${matchCase(its, 'it has')} ${adv} ${pp}`
    );
    currentText = currentText.replace(/\bit's\b/gi, (m) => matchCase(m, 'it is'));

    Object.entries(REVERSE_CONTRACTION_MAP).forEach(([contract, full]) => {
      const regex = new RegExp(`\\b${contract}\\b`, 'gi');
      if (regex.test(currentText)) {
        regex.lastIndex = 0;
        currentText = currentText.replace(regex, (m) => matchCase(m, full));
      }
    });
  }

  // Stage 8.5: UK (en-GB) / US (en-US) Dialect Calibration
  const effectiveDialect =
    englishDialect !== 'auto' ? englishDialect : detectPredominantDialect(cleanedInput) === 'uk' ? 'uk' : 'auto';
  if (effectiveDialect !== 'auto') {
    currentText = applyEnglishDialect(currentText, effectiveDialect);
  }

  // Stage 9: Phonetic a/an & grammar agreement self-healer
  currentText = fixEnglishArticlesAndGrammar(currentText);

  // Final cleanup
  currentText = capitalizeSentenceStartsSafely(
    currentText
      .replace(/\r\n/g, '\n')
      .replace(
        /\b(Beyond this|In addition|Moreover|Further|Equally|Similarly|However|Yet|Still|As a result|Accordingly),\s+(?:notably|importantly|specifically|key here|worth noting)[,:]?\s+/gi,
        '$1, '
      )
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/[ \t]+,/g, ',')
      .replace(/,[ \t]*,/g, ',')
      .replace(/([.!?])[ \t]+[.,;:]+/g, '$1')
      .replace(/(?:^|\n)[ \t]*(?:[,;:]+|\.(?!\.))[ \t]*/g, (m) => (m.startsWith('\n') ? '\n' : ''))
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );

  return {
    text: restoreBlocks(currentText, blocks),
    replacementsCount,
    structuresFixed,
    emDashesFixed,
    watermarksStripped,
    changedTerms,
    protectedBlocksCount: blocks.length,
  };
}

/**
 * Split text into segments for the "Highlight changes" view.
 */
export function highlightChangedTerms(text, changedTerms) {
  if (!text || !changedTerms || changedTerms.length === 0) return null;
  const escapedTerms = changedTerms
    .filter((t) => t.trim().length > 1)
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (escapedTerms.length === 0) return null;
  const regex = new RegExp(`(\\b(?:${escapedTerms.join('|')})\\b)`, 'gi');
  const lowerTerms = changedTerms.map((t) => t.toLowerCase());
  return text.split(regex).map((part) => ({ part, isMatch: lowerTerms.includes(part.toLowerCase()) }));
}

// -- Studio Visual Word Diff, Sentence AI Heatmap & Local Stylometric Heuristics --

function mergeWordDiffTokens(raw, orderChangeRuns = false) {
  let source = raw;
  if (orderChangeRuns) {
    source = [];
    let removedBuf = '';
    let addedBuf = '';
    const flush = () => {
      if (removedBuf) source.push({ type: 'removed', text: removedBuf });
      if (addedBuf) source.push({ type: 'added', text: addedBuf });
      removedBuf = '';
      addedBuf = '';
    };
    for (const tok of raw) {
      if (tok.type === 'same') {
        flush();
        source.push(tok);
      } else if (tok.type === 'removed') {
        removedBuf += tok.text;
      } else {
        addedBuf += tok.text;
      }
    }
    flush();
  }
  const merged = [];
  for (const tok of source) {
    if (merged.length > 0 && merged[merged.length - 1].type === tok.type) {
      merged[merged.length - 1].text += tok.text;
    } else {
      merged.push({ ...tok });
    }
  }
  return merged;
}

function myersTokenDiff(a, b, maxD) {
  const n = a.length;
  const m = b.length;
  if (n === 0) return b.map((t) => ({ type: 'added', text: t }));
  if (m === 0) return a.map((t) => ({ type: 'removed', text: t }));
  const limit = Math.min(n + m, maxD);
  const off = limit + 1;
  const v = new Int32Array(2 * limit + 3);
  const trace = [];
  let found = -1;
  for (let d = 0; d <= limit && found < 0; d++) {
    trace.push(v.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x;
      if (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) {
        x = v[off + k + 1];
      } else {
        x = v[off + k - 1] + 1;
      }
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[off + k] = x;
      if (x >= n && y >= m) {
        found = d;
        break;
      }
    }
  }
  if (found < 0) return null;

  const edits = [];
  let x = n;
  let y = m;
  for (let d = found; d >= 0; d--) {
    const snap = trace[d];
    const k = x - y;
    const prevK = k === -d || (k !== d && snap[k - 1 + d + 1] < snap[k + 1 + d + 1]) ? k + 1 : k - 1;
    const prevX = snap[prevK + d + 1];
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      edits.push({ type: 'same', text: a[x - 1] });
      x--;
      y--;
    }
    if (d > 0) {
      if (x === prevX) edits.push({ type: 'added', text: b[y - 1] });
      else edits.push({ type: 'removed', text: a[x - 1] });
    }
    x = prevX;
    y = prevY;
  }
  return edits.reverse();
}

function boundedLinearDiff(a, b, maxD = 2400) {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const head = a.slice(0, start).map((t) => ({ type: 'same', text: t }));
  const tail = a.slice(endA).map((t) => ({ type: 'same', text: t }));
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  const mid =
    myersTokenDiff(midA, midB, maxD) ?? [
      ...midA.map((t) => ({ type: 'removed', text: t })),
      ...midB.map((t) => ({ type: 'added', text: t })),
    ];
  return mergeWordDiffTokens([...head, ...mid, ...tail], true);
}

/**
 * Compute word-level LCS diff between original and humanised text.
 * Uses bounded linear diff on single oversized paragraphs to prevent infinite recursion.
 */
export function computeWordLevelDiff(beforeText, afterText, depth = 0) {
  if (!beforeText || !beforeText.trim() || !afterText || !afterText.trim()) return [];
  const tokenize = (str) => str.split(/(\s+)/).filter((t) => t.length > 0);
  const a = tokenize(beforeText);
  const b = tokenize(afterText);

  if (a.length * b.length > 220000) {
    const aParas = beforeText.split(/\n{2,}/);
    const bParas = afterText.split(/\n{2,}/);
    if (depth === 0 && aParas.length > 1 && aParas.length === bParas.length) {
      const out = [];
      for (let p = 0; p < aParas.length; p++) {
        if (p > 0) out.push({ type: 'same', text: '\n\n' });
        const ap = aParas[p];
        const bp = bParas[p];
        if (!ap.trim() || !bp.trim()) {
          if (ap) out.push({ type: 'removed', text: ap });
          if (bp) out.push({ type: 'added', text: bp });
        } else {
          out.push(...computeWordLevelDiff(ap, bp, depth + 1));
        }
      }
      return out;
    }
    return boundedLinearDiff(a, b);
  }

  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const raw = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: 'removed', text: a[i] });
      i++;
    } else {
      raw.push({ type: 'added', text: b[j] });
      j++;
    }
  }
  while (i < m) raw.push({ type: 'removed', text: a[i++] });
  while (j < n) raw.push({ type: 'added', text: b[j++] });

  return mergeWordDiffTokens(raw, false);
}

/**
 * Sentence-by-sentence AI cadence & vocabulary risk heatmap.
 */
export function analyzeSentenceHeatmap(text, style = 'chat', protectAcademicCitations = true) {
  if (!text || !text.trim()) return [];
  const normalizedText = text
    .replace(/[\u200B\u200C\u200D\uFEFF\u2060\u00AD]/g, '')
    .replace(/[\u00A0\u2009\u202F]/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
  const { text: cleanFull, blocks } = protectBlocks(normalizedText, protectAcademicCitations);
  const paragraphs = cleanFull.split(/\n{2,}/);
  const items = [];

  paragraphs.forEach((para, pIdx) => {
    const sents = splitSentencesSafely(para.trim()).filter((s) => s.trim().length > 0);
    let prevWc = -1;
    sents.forEach((s) => {
      const rawWords = s.match(/\b[a-zA-Z'-]+\b/g) || [];
      const words = rawWords.filter((w) => !w.startsWith('__PROTECTED'));
      const displaySent = restoreBlocks(s, blocks);
      const displayWords = displaySent.match(/\b[a-zA-Z0-9'-]+\b/g) || [];
      const wc = displayWords.length || words.length;
      let aiHits = 0;
      words.forEach((w) => {
        const low = w.toLowerCase();
        if ((style === 'academic' || style === 'technical') && ACADEMIC_METHODOLOGY_TERMS.has(low)) return;
        if (Object.prototype.hasOwnProperty.call(AI_WORDS_MAP, low) && AI_WORDS_MAP[low].severity >= 3) aiHits++;
      });
      const hasEmDash = CLAUSE_EM_DASH_REGEX.test(s);
      CLAUSE_EM_DASH_REGEX.lastIndex = 0;
      const hasRoboticStarter = /^(Furthermore|Moreover|Additionally|Consequently|In conclusion|It is worth noting|It is important to note|In today's)/i.test(
        s.trim()
      );
      const isUniformNeighbor = prevWc >= 15 && prevWc <= 25 && wc >= 16 && wc <= 24 && Math.abs(wc - prevWc) <= 4;
      prevWc = wc;

      let tier = 'human';
      let reason = 'Natural human cadence & vocabulary';

      if (aiHits >= 2 || hasRoboticStarter || (aiHits >= 1 && hasEmDash)) {
        tier = 'high';
        reason = 'High AI lexical/structural signature';
      } else if (aiHits === 1 || hasEmDash || isUniformNeighbor) {
        tier = 'moderate';
        reason = isUniformNeighbor ? `Uniform consecutive sentence length (${wc}w)` : 'Moderate AI phrasing / punctuation';
      }

      items.push({
        text: displaySent,
        wordCount: wc,
        tier,
        reason,
        paragraphIndex: pIdx,
      });
    });
  });

  return items;
}

/**
 * Flesch-Kincaid Grade Level + 5 local stylometric heuristic indicators.
 * These are local heuristic estimates computed client-side, not third-party AI detectors.
 */
export function computeReadabilityAndDetectors(text, rawAIScore, burstinessCVStr, lexicalDiversityTTR, emDashCount) {
  const words = (text || '').match(/\b[a-zA-Z'-]+\b/g) || [];
  const sentences = (text || '')
    .split(/\n+/)
    .flatMap((l) => splitSentencesSafely(l))
    .filter((s) => s.trim().length > 0);
  const totalWords = Math.max(1, words.length);
  const totalSentences = Math.max(1, sentences.length);

  const countSyllables = (word) => {
    const w = word.toLowerCase().replace(/[^a-z]/g, '');
    if (w.length <= 3) return 1;
    const cleaned = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
    const matches = cleaned.match(/[aeiouy]{1,2}/g);
    return matches ? Math.max(1, matches.length) : 1;
  };
  const totalSyllables = words.reduce((acc, w) => acc + countSyllables(w), 0);
  const fkGradeRaw = 0.39 * (totalWords / totalSentences) + 11.8 * (totalSyllables / totalWords) - 15.59;
  const fkGrade = Math.max(1, Math.min(18, Number(fkGradeRaw.toFixed(1))));

  const cv = parseFloat(burstinessCVStr) || 0;
  const lexiconCleanliness = Math.min(99, Math.max(2, Math.round(100 - rawAIScore * 0.95 + (lexicalDiversityTTR > 68 ? 5 : -4))));
  const phraseNaturalness = Math.min(99, Math.max(2, Math.round(100 - rawAIScore * 0.9 + (lexicalDiversityTTR > 66 && cv >= 0.36 ? 6 : -3))));
  const sentenceRhythm = Math.min(99, Math.max(2, Math.round(100 - rawAIScore * 0.85 + (cv >= 0.38 ? 8 : -6))));
  const punctuationStyle = Math.min(99, Math.max(2, Math.round(100 - rawAIScore * 0.92 - emDashCount * 2)));
  const structureBalance = Math.min(99, Math.max(2, Math.round(100 - rawAIScore * 0.88 + (cv >= 0.35 ? 5 : 0))));

  return {
    fkGrade,
    fkLabel:
      fkGrade <= 8
        ? 'Conversational'
        : fkGrade <= 12
        ? 'Standard / Clear'
        : fkGrade <= 15
        ? 'University / Executive'
        : 'Post-Grad / Scholarly',
    disclaimer: 'Local Heuristic Estimates (not third-party AI detectors)',
    detectors: [
      { name: 'Lexicon Cleanliness', humanPct: lexiconCleanliness, focus: 'Local heuristic: AI cliché word density and vocabulary variety (TTR)' },
      { name: 'Phrase Naturalness', humanPct: phraseNaturalness, focus: 'Local heuristic: Stock AI phrase density and lexical diversity' },
      { name: 'Sentence Rhythm', humanPct: sentenceRhythm, focus: 'Local heuristic: Sentence-length burstiness (CV) and pacing' },
      { name: 'Punctuation Style', humanPct: punctuationStyle, focus: 'Local heuristic: Em-dash and clause-punctuation density' },
      { name: 'Structure Balance', humanPct: structureBalance, focus: 'Local heuristic: Combined cliché density and cadence variance' },
    ],
  };
}
