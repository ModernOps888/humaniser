/**
 * Detector Engine - Analyzes text for AI-generated patterns and signatures.
 */

import {
  AI_WORDS,
  AI_PHRASES,
  TRANSITION_WORDS,
  CONTRACTION_MAP,
  HEDGING_PHRASES,
  FILLER_STARTERS,
  PATTERN_CATEGORIES
} from './patterns.js';
import { ACADEMIC_METHODOLOGY_TERMS } from './workbench-data.js';

const EDITORIAL_SUGGESTION_RE = /^(?:directly state|state directly|state positively|cut to the point|just state it|be specific|be creative|think differently|try restructuring|vary\b|use active|reduce\b|rewrite\b|rephrase\b|omit\b|delete\b)/i;

function matchReplacementCase(original, replacement) {
  if (!replacement || !original) return replacement;
  if (original.length > 1 && original === original.toUpperCase() && /[A-Z]/.test(original)) {
    return replacement.toUpperCase();
  }
  const firstAlpha = original.match(/[A-Za-z]/);
  if (firstAlpha) {
    if (firstAlpha[0] === firstAlpha[0].toUpperCase()) {
      return replacement.charAt(0).toUpperCase() + replacement.slice(1);
    }
    if (!/^I(?:\b|')/.test(replacement)) {
      return replacement.charAt(0).toLowerCase() + replacement.slice(1);
    }
  }
  return replacement;
}

/**
 * Converts a pattern's suggestion string into a safe one-click literal replacement:
 * - Returns '' for clean deletion patterns ("remove", "cut this", or empty string).
 * - Returns null for advisory editorial notes, placeholder templates ("...", "X"),
 *   or wildcard-capturing regexes (".*", ".{m,n}") so instructions are never spliced into prose.
 * - Takes the first literal candidate for slash-separated alternatives ("A / B").
 */
export function resolvePatternReplacement(suggestion, matchedText = '', patternSource = '') {
  if (suggestion === null || suggestion === undefined) return null;
  const raw = String(suggestion).trim();
  if (raw === '' || /^(?:remove(?:\s+completely)?|cut this)$/i.test(raw)) {
    return '';
  }
  if (/(?:\.\*|\.\{\d|\[\^[^\]]+\]\{\d)/.test(patternSource)) {
    return null;
  }
  if (raw.includes('...') || /\bX\b/.test(raw)) {
    return null;
  }
  const firstCandidate = raw.split('/')[0].trim();
  if (!firstCandidate || EDITORIAL_SUGGESTION_RE.test(firstCandidate)) {
    return null;
  }
  return matchReplacementCase(matchedText, firstCandidate);
}

function needsIndefiniteAn(word) {
  if (!word) return false;
  if (/^(?:hour|honest|honor|honour|heir)/i.test(word)) return true;
  if (/^(?:uni|use|user|useful|usual|eu|one|once|url)/i.test(word)) return false;
  if (/^[AEFHILMNORSX][A-Z0-9-]*$/.test(word) && word.length >= 2) return true;
  return /^[aeiou]/i.test(word);
}

/**
 * Applies a single detected pattern fix cleanly, healing punctuation/spacing/capitalization
 * on deletions and a/an agreement on replacements. Returns original text for advisory-only patterns.
 */
export function applyPatternFix(text, pattern) {
  if (!pattern || pattern.replacement === null || pattern.replacement === undefined) {
    return text;
  }
  let before = text.substring(0, pattern.start);
  let after = text.substring(pattern.end);
  const replacement = String(pattern.replacement);

  if (replacement === '') {
    const trimmedAfterPunct = after.replace(/^[ \t]*[,;:][ \t]*/, '');
    if (trimmedAfterPunct !== after) {
      after = trimmedAfterPunct;
    } else if (before === '' || /[\s(\[{"']$/.test(before)) {
      after = after.replace(/^[ \t]+/, '');
    } else if (/^[ \t]+/.test(after)) {
      // Preserve single space between surviving words on either side
      after = after.replace(/^[ \t]+/, ' ');
    }
    const atSentenceStart = before === '' || /(?:^|\n|[.!?][ \t]+)$/.test(before);
    if (atSentenceStart) {
      after = after.replace(/^([a-z])/, (_, ch) => ch.toUpperCase());
    }
    return before + after;
  }

  // Heal indefinite article ("a important" -> "an important", "an key" -> "a key") right before splice
  const nextWordMatch = replacement.match(/^([A-Za-z0-9'-]+)/);
  if (nextWordMatch) {
    const useAn = needsIndefiniteAn(nextWordMatch[1]);
    before = before.replace(/(^|[\s("'])(an?)([ \t]+)$/i, (_, lead, art, ws) => {
      const isCap = art[0] === art[0].toUpperCase();
      const fixedArt = useAn ? (isCap ? 'An' : 'an') : (isCap ? 'A' : 'a');
      return lead + fixedArt + ws;
    });
  }

  return before + replacement + after;
}

/**
 * Checks if a proposed range overlaps with any already registered patterns.
 * @param {number} start 
 * @param {number} end 
 * @param {Array<Object>} patterns 
 * @returns {boolean}
 */
function isOverlapping(start, end, patterns) {
  return patterns.some(p => {
    return (start >= p.start && start < p.end) || (end > p.start && end <= p.end) || (start <= p.start && end >= p.end);
  });
}

/**
 * Extracts sentences carefully, trying not to break on abbreviations.
 * @param {string} text 
 * @returns {Array<{text: string, start: number, end: number}>}
 */
function extractSentences(text) {
  // basic abbreviation list
  const abbr = ['Mr', 'Mrs', 'Ms', 'Dr', 'Prof', 'Rev', 'St', 'Jr', 'Sr', 'vs', 'etc', 'ie', 'eg', 'Inc', 'Ltd'];
  const abbrRegexStr = abbr.join('|');
  const endRegex = new RegExp(`(?<!\\b(?:${abbrRegexStr}))[.!?]+(?:\\s+|$)`, 'g');
  
  let sentences = [];
  let lastIndex = 0;
  let match;
  
  while ((match = endRegex.exec(text)) !== null) {
    const start = lastIndex;
    const end = match.index + match[0].length;
    const sentenceText = text.substring(start, end);
    if (sentenceText.trim().length > 0) {
      sentences.push({ text: sentenceText, start, end });
    }
    lastIndex = end;
  }
  
  if (lastIndex < text.length) {
    const sentenceText = text.substring(lastIndex);
    if (sentenceText.trim().length > 0) {
      sentences.push({ text: sentenceText, start: lastIndex, end: text.length });
    }
  }
  
  return sentences;
}

/**
 * Get word count roughly.
 */
function getWordCount(text) {
  const matches = text.match(/\b\w+\b/g);
  return matches ? matches.length : 0;
}

/**
 * Calculates sentence variance
 */
function getVarianceStats(sentences) {
  if (sentences.length === 0) return { avg: 0, cv: 0 };
  const lengths = sentences.map(s => getWordCount(s.text));
  const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  if (lengths.length === 1) return { avg, cv: 1 };
  const sumSq = lengths.reduce((a, b) => a + Math.pow(b - avg, 2), 0);
  const variance = sumSq / (lengths.length - 1);
  const stdDev = Math.sqrt(variance);
  const cv = avg > 0 ? stdDev / avg : 0;
  return { avg, cv };
}

/**
 * Masks non-prose regions (fenced code blocks, inline code, LaTeX math, HTML/JSX tags,
 * URLs, emails, DOIs, arXiv IDs, CLI flags, file paths, and academic citations) with
 * equal-length spaces while preserving line breaks so all character offsets stay exact.
 * @param {string} text
 * @param {boolean} [protectAcademicCitations=true]
 * @returns {string}
 */
export function maskNonProse(text, protectAcademicCitations = true) {
  if (!text) return '';
  const maskSpan = (match) => match.replace(/[^\r\n]/g, ' ');
  const maskTrimmed = (match) => {
    const trimmed = match.replace(/[.,;:!?'"]+$/, '');
    return maskSpan(trimmed) + match.slice(trimmed.length);
  };

  let masked = text;

  // 1. Fenced Markdown code blocks
  masked = masked.replace(/```[\s\S]*?```/g, maskSpan);

  // 2. Inline Markdown code spans
  masked = masked.replace(/`[^`\n]*`/g, maskSpan);

  // 3. LaTeX Display & Inline Math (currency-safe)
  masked = masked.replace(/\$\$[\s\S]*?\$\$/g, maskSpan);
  masked = masked.replace(/\\\[[\s\S]*?\\\]/g, maskSpan);
  masked = masked.replace(/\\\([\s\S]*?\\\)/g, maskSpan);
  masked = masked.replace(
    /(?<![\\$A-Za-z0-9])\$(?!\s)(?![0-9]+(?:[.,][0-9]+)*(?:[kmbKMB]|bn)?(?:[\s).,;:!?\u2014\u2013/-]|$))[^$\n]{1,120}?(?<!\s)\$(?![0-9$A-Za-z])/g,
    maskSpan
  );

  // 4. HTML / JSX / XML tags
  masked = masked.replace(/<\/?[A-Za-z][A-Za-z0-9:_-]*(?:\s+(?:"[^"\n]*"|'[^'\n]*'|[^>"'\n])*)?>/g, maskSpan);

  // 5. URLs, www. domains, emails, DOIs, arXiv IDs, CLI flags & file paths
  masked = masked.replace(/https?:\/\/(?:[^\s()<>]+|\([^\s()<>]*\))+/g, maskTrimmed);
  masked = masked.replace(/\bwww\.[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/(?:[^\s()<>]+|\([^\s()<>]*\))*)?/gi, maskTrimmed);
  masked = masked.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, maskSpan);
  masked = masked.replace(/\bdoi:\s*10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/gi, maskTrimmed);
  masked = masked.replace(/\barXiv:\d{4}\.\d{4,5}(?:v\d+)?\b/gi, maskSpan);
  masked = masked.replace(/(?:^|(?<=[\s([{"']))(?:--[A-Za-z][A-Za-z0-9_-]*|-[A-Za-z0-9](?:=[A-Za-z0-9_./-]+)?\b)/g, maskSpan);
  masked = masked.replace(
    /(?:^|(?<=[\s([{"']))(?:\.{1,2}\/[A-Za-z0-9_./-]+|(?:\/[A-Za-z0-9_.-]+){2,}|[A-Za-z]:\\[A-Za-z0-9_.\\-]+|[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+\.[A-Za-z0-9]{1,6})(?=$|[\s)\]}.,;:!?'"])/g,
    maskSpan
  );

  // 6. Academic citations & attributed verbatim quotes
  if (protectAcademicCitations) {
    masked = masked.replace(
      /"[^"\n]{8,280}"[ \t]*(?:\([A-Z][A-Za-z'\u2019\s&.,;\u2013-]{0,140}\b(?:18|19|20)\d{2}[a-z]?[^)\n]{0,80}\)|\[\d+(?:[ \t]*[,\u2013-][ \t]*\d+)*\])/g,
      maskSpan
    );
    masked = masked.replace(
      /\([ \t]*(?:(?:see|cf\.|e\.g\.|i\.e\.)[,\s]+)?[A-Z][A-Za-z'\u2019\s&.,;\u2013-]{0,140}\b(?:18|19|20)\d{2}[a-z]?(?:[,;:\s]+(?:p|pp|vol|no|ch|sec|fig)s?\.?[ \t]*\d[\d\u2013-]*)*[ \t]*\)/g,
      maskSpan
    );
    masked = masked.replace(/\((?:p|pp|vol|no|ch|sec|fig|eq)s?\.\s*\d+(?:[\u2013-]\d+)?\)/gi, maskSpan);
    masked = masked.replace(/\[\d+(?:[ \t]*[,\u2013-][ \t]*\d+)*\]/g, maskSpan);
  }

  return masked;
}

/**
 * Analyzes the text against all known AI patterns.
 * @param {string} text
 * @param {string|{mode?: string, style?: string, protectAcademicCitations?: boolean}} [opts]
 * @returns {{score: number, patterns: Array<Object>, stats: Object}}
 */
export function analyse(text, opts = {}) {
  const mode = typeof opts === 'string' ? opts : (opts?.mode || opts?.style || '');
  const isAcademicMode = mode === 'academic';
  const isFormalOrTechMode = mode === 'academic' || mode === 'technical';
  const protectAcademicCitations =
    typeof opts === 'object' && opts !== null && 'protectAcademicCitations' in opts
      ? Boolean(opts.protectAcademicCitations)
      : true;
  const scanText = maskNonProse(text || '', protectAcademicCitations);

  let patterns = [];
  let patternIdCounter = 0;
  
  const addPattern = (category, severity, start, end, matchedText, message, suggestion, replacement = null) => {
    if (!isOverlapping(start, end, patterns)) {
      patterns.push({
        id: `${category}-${patternIdCounter++}`,
        category,
        severity,
        start,
        end,
        matchedText,
        message,
        suggestion,
        replacement
      });
    }
  };

  // 1. Vocabulary Scan
  const wordsRegex = /\b([a-zA-Z]+(?:-[a-zA-Z]+)*)\b/g;
  let match;
  while ((match = wordsRegex.exec(scanText)) !== null) {
    const word = match[1].toLowerCase();
    if (isFormalOrTechMode && ACADEMIC_METHODOLOGY_TERMS.has(word)) {
      continue;
    }
    if (AI_WORDS.has(word)) {
      const data = AI_WORDS.get(word);
      const start = match.index;
      const end = start + match[0].length;
      const suggestion = data.alternatives[patternIdCounter % data.alternatives.length];
      const replacement = matchReplacementCase(match[0], suggestion);
      addPattern('vocabulary', data.severity, start, end, match[0], `Overused AI word: ${word}`, suggestion, replacement);
    }
  }

  // 2. Phrase Scan
  AI_PHRASES.forEach(phraseDef => {
    const regex = new RegExp(phraseDef.pattern.source, 'gi'); // clone regex
    let pMatch;
    while ((pMatch = regex.exec(scanText)) !== null) {
      const replacement = resolvePatternReplacement(phraseDef.suggestion, pMatch[0], phraseDef.pattern.source);
      addPattern('phrase', phraseDef.severity, pMatch.index, pMatch.index + pMatch[0].length, pMatch[0], phraseDef.message, phraseDef.suggestion, replacement);
    }
  });

  const sentences = extractSentences(scanText);
  let totalTransitions = 0;
  let passiveCount = 0;
  const sentenceStarts = [];

  // Sentence-level scanning
  sentences.forEach((sentenceObj) => {
    const leadingWsLen = sentenceObj.text.length - sentenceObj.text.trimStart().length;
    const sText = sentenceObj.text.trim();
    if (!sText) return;
    
    // First word extraction
    const firstWordMatch = sText.match(/^[A-Za-z]+/);
    if (firstWordMatch) {
      const firstWord = firstWordMatch[0];
      const firstWordStart = sentenceObj.start + leadingWsLen;
      sentenceStarts.push({ word: firstWord.toLowerCase(), rawWord: firstWord, start: firstWordStart, end: firstWordStart + firstWord.length });
      
      // 3. Transition Density Check
      if (TRANSITION_WORDS.has(firstWord) || TRANSITION_WORDS.has(firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase())) {
        totalTransitions++;
        addPattern('flow', 3, firstWordStart, firstWordStart + firstWord.length, firstWord, `Overused AI transition`, 'Try restructuring or omitting');
      }
    }

    // 6. Filler Starters Check
    FILLER_STARTERS.forEach(fs => {
      const regex = new RegExp(fs.pattern.source, 'gi');
      let fsMatch;
      while ((fsMatch = regex.exec(sText)) !== null) {
        if (fsMatch.index === 0) { // Should be at the start
          const globalStart = sentenceObj.start + leadingWsLen + fsMatch.index;
          addPattern('structure', fs.severity, globalStart, globalStart + fsMatch[0].length, fsMatch[0], `Redundant filler starter`, 'Remove completely', '');
        }
      }
    });

    // 9. Passive Voice Detection
    const passiveRegex = /\b(is|are|was|were|been|being)\s+([a-zA-Z]+(?:ed|en|t))\b/gi;
    while (passiveRegex.exec(sText) !== null) {
      passiveCount++;
    }
  });

  // 4. Contraction Check (academic mode expects expanded forms like "do not", "cannot")
  if (!isAcademicMode) {
    CONTRACTION_MAP.forEach((contracted, formal) => {
      const regex = new RegExp(`\\b${formal}\\b`, 'gi');
      let cMatch;
      while ((cMatch = regex.exec(scanText)) !== null) {
        const replacement = matchReplacementCase(cMatch[0], contracted);
        addPattern('tone', 2, cMatch.index, cMatch.index + cMatch[0].length, cMatch[0], `Formal uncontracted phrase`, contracted, replacement);
      }
    });
  }

  // 5. Hedging Phrases
  HEDGING_PHRASES.forEach(hedge => {
    const regex = new RegExp(hedge.pattern.source, 'gi');
    let hMatch;
    while ((hMatch = regex.exec(scanText)) !== null) {
      const replacement = resolvePatternReplacement(hedge.suggestion, hMatch[0], hedge.pattern.source);
      addPattern('hedging', hedge.severity, hMatch.index, hMatch.index + hMatch[0].length, hMatch[0], `Excessive hedging`, hedge.suggestion, replacement);
    }
  });

  // 7. Repetitive Sentence Starters
  const starterCounts = {};
  sentenceStarts.forEach(s => {
    starterCounts[s.word] = (starterCounts[s.word] || 0) + 1;
  });
  sentenceStarts.forEach(s => {
    if (starterCounts[s.word] >= 3) {
      addPattern('structure', 4, s.start, s.end, s.rawWord, `Repetitive sentence starter (${s.rawWord} used ${starterCounts[s.word]} times)`, 'Vary the starting word');
    }
  });

  // 8. Sentence length uniformity
  const { avg: avgSentenceLength, cv: sentenceLengthVariance } = getVarianceStats(sentences);
  if (sentenceLengthVariance > 0 && sentenceLengthVariance < 0.3 && sentences.length > 3) {
    const firstSent = sentences[0];
    const leadWs = firstSent.text.length - firstSent.text.trimStart().length;
    const spanStart = firstSent.start + leadWs;
    const spanEnd = Math.min(firstSent.end, spanStart + 100);
    addPattern('structure', 5, spanStart, spanEnd, text.substring(spanStart, spanEnd) + '...', `Highly uniform sentence length (CV: ${sentenceLengthVariance.toFixed(2)})`, 'Vary sentence length');
  }

  // Calculate passive voice percent
  let passiveVoicePercent = 0;
  const sentenceCount = sentences.length;
  if (sentenceCount > 0) {
    passiveVoicePercent = passiveCount / sentenceCount;
    if (passiveVoicePercent > 0.3) {
       addPattern('tone', 4, 0, 0, '', `High passive voice usage (${(passiveVoicePercent*100).toFixed(0)}%)`, 'Use active voice');
    }
  }

  // 10. Em-dash overuse
  const dashMatches = scanText.match(/\u2014|--/g);
  const wordCount = getWordCount(scanText);
  if (dashMatches && dashMatches.length > 0) {
    const ratio = wordCount > 0 ? dashMatches.length / (wordCount / 500) : dashMatches.length * 500;
    if (ratio > 2) {
      addPattern('structure', 3, 0, 0, '', `Overuse of em-dashes (${dashMatches.length} found)`, 'Reduce dash usage');
    }
  }

  // Scoring algorithm
  let score = 100;
  const categoryCounts = {};
  const weights = {
    vocabulary: 1.5,
    phrase: 2.5,
    structure: 2.0,
    tone: 1.0,
    flow: 1.5,
    hedging: 1.5
  };

  patterns.forEach(p => {
    const cat = p.category;
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    
    // Diminishing returns: 1st penalty is 100%, 2nd is 80%, 3rd is 60% etc.
    const reductionFactor = Math.max(0.2, 1 - (categoryCounts[cat] - 1) * 0.2);
    const penalty = p.severity * (weights[cat] || 1.0) * reductionFactor;
    score -= penalty;
  });

  // Calculate stats for bonus points
  // Contraction rate approximation (contracted vs formal possibilities)
  const formalMatches = Array.from(scanText.matchAll(/\b(do not|does not|cannot|it is)\b/gi)).length;
  const contractedMatches = Array.from(scanText.matchAll(/\b(don't|doesn't|can't|it's)\b/gi)).length;
  const contractionRate = formalMatches + contractedMatches > 0 ? contractedMatches / (formalMatches + contractedMatches) : 1.0;

  if (!isAcademicMode && contractionRate > 0.5) score += 5;
  if (sentenceLengthVariance > 0.4) score += 5;

  score = Math.max(0, Math.min(100, Math.round(score)));

  // Determine reading level
  let readingLevel = 'Medium';
  if (avgSentenceLength > 20) readingLevel = 'Advanced';
  else if (avgSentenceLength < 12) readingLevel = 'Easy';

  return {
    score,
    patterns,
    stats: {
      wordCount,
      sentenceCount,
      avgSentenceLength: Math.round(avgSentenceLength * 10) / 10,
      sentenceLengthVariance: Math.round(sentenceLengthVariance * 100) / 100,
      readingLevel,
      passiveVoicePercent: Math.round(passiveVoicePercent * 100) / 100,
      contractionRate: Math.round(contractionRate * 100) / 100,
      transitionDensity: sentenceCount > 0 ? totalTransitions / sentenceCount : 0,
      patternsByCategory: categoryCounts
    }
  };
}
