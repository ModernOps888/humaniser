import { createGauge } from './js/gauge.js';
import { highlightPatterns, clearHighlights } from './js/highlighter.js';

// Stub imports for modules not strictly requested but assumed to exist
let analyse = (text) => ({ score: 75, patterns: [], stats: { wordCount: text.split(/\s+/).filter(w=>w).length, sentenceCount: text.split(/[.!?]+/).filter(w=>w).length, readingLevel: 'Medium', passiveVoicePercent: 0, avgSentenceLength: 0, sentenceLengthVariance: 0, contractionRate: 0, transitionDensity: 0, patternsByCategory: {} } });
let quickFix = (text) => ({ text, changes: [] });
let deepRewrite = async (text) => ({ text });
let getEntries = () => [];
let saveEntry = () => {};
let deleteEntry = () => {};
let clearHistoryAPI = () => {};

// Try importing real ones if they exist
try {
  const detector = await import('./js/detector.js');
  analyse = detector.analyse || analyse;
} catch (e) { console.warn('Humaniser: detector.js import failed', e); }
try {
  const humaniser = await import('./js/humaniser.js');
  quickFix = humaniser.quickFix || quickFix;
  deepRewrite = humaniser.deepRewrite || deepRewrite;
} catch (e) { console.warn('Humaniser: humaniser.js import failed', e); }
let analyzeAIProbabilities = null;
let highlightChangedTerms = () => null;
let computeWordLevelDiff = () => [];
let analyzeSentenceHeatmap = () => [];
let computeReadabilityAndDetectors = () => null;
let PRESETS = [];
try {
  const workbench = await import('./js/workbench.js');
  analyzeAIProbabilities = workbench.analyzeAIProbabilities;
  highlightChangedTerms = workbench.highlightChangedTerms;
  computeWordLevelDiff = workbench.computeWordLevelDiff || computeWordLevelDiff;
  analyzeSentenceHeatmap = workbench.analyzeSentenceHeatmap || analyzeSentenceHeatmap;
  computeReadabilityAndDetectors = workbench.computeReadabilityAndDetectors || computeReadabilityAndDetectors;
  PRESETS = workbench.PRESETS || [];
} catch (e) { console.warn('Humaniser: workbench.js import failed', e); }
try {
  const history = await import('./js/history.js');
  getEntries = history.getEntries || getEntries;
  saveEntry = history.saveEntry || saveEntry;
  deleteEntry = history.deleteEntry || deleteEntry;
  clearHistoryAPI = history.clearHistory || clearHistoryAPI;
} catch (e) { console.warn('Humaniser: history.js import failed', e); }

// DOM is already ready since script is at the bottom of <body> and we used top-level await
(function init() {
  // Elements
  const btnTheme = document.getElementById('btn-theme');
  const iconSun = btnTheme.querySelector('.icon-sun');
  const iconMoon = btnTheme.querySelector('.icon-moon');
  const btnHistory = document.getElementById('btn-history');
  const btnSettings = document.getElementById('btn-settings');
  
  const textarea = document.getElementById('input-text');
  const highlightLayer = document.getElementById('input-highlight-layer');
  const outputText = document.getElementById('output-text');
  
  const btnAnalyse = document.getElementById('btn-analyse');
  const btnQuickFix = document.getElementById('btn-quickfix');
  const btnDeepRewrite = document.getElementById('btn-deeprewrite');
  
  const btnPaste = document.getElementById('btn-paste');
  const btnClear = document.getElementById('btn-clear');
  const btnCopy = document.getElementById('btn-copy');
  const btnDownload = document.getElementById('btn-download');
  
  const settingsModal = document.getElementById('settings-modal');
  const btnCloseSettings = document.getElementById('settings-close');
  const btnSaveSettings = document.getElementById('btn-save-settings');
  const inputApiKey = document.getElementById('api-key');
  const selectApiProvider = document.getElementById('api-provider');
  const selectApiStorageMode = document.getElementById('api-storage-mode');
  const btnToggleKey = document.getElementById('btn-toggle-key');
  
  const historyPanel = document.getElementById('history-panel');
  const historyBackdrop = document.getElementById('history-backdrop');
  const btnCloseHistory = document.getElementById('btn-close-history');
  
  const statWords = document.getElementById('stat-words');
  const statSentences = document.getElementById('stat-sentences');
  const statReading = document.getElementById('stat-reading');
  const statPassive = document.getElementById('stat-passive');
  const scoreLabel = document.getElementById('score-label');
  const patternCount = document.getElementById('pattern-count');

  const styleSelect = document.getElementById('style-select');
  const intensitySelect = document.getElementById('intensity-select');
  const dialectSelect = document.getElementById('dialect-select');
  const optStripWrappers = document.getElementById('opt-strip-wrappers');
  const optEmDash = document.getElementById('opt-emdash');
  const optContractions = document.getElementById('opt-contractions');
  const optProtectCitations = document.getElementById('opt-protect-citations');
  const optAuto = document.getElementById('opt-auto');
  const btnVariation = document.getElementById('btn-variation');
  const btnSecondPass = document.getElementById('btn-second-pass');
  const btnHighlight = document.getElementById('btn-highlight');
  const btnSample = document.getElementById('btn-sample');
  const btnUpload = document.getElementById('btn-upload');
  const fileUpload = document.getElementById('file-upload');
  const viewTabs = document.querySelectorAll('.view-tab');
  const outputMetrics = document.getElementById('output-metrics');
  const detectorRadar = document.getElementById('detector-radar');
  
  // State
  let currentAnalysis = null;
  let variationSeed = 0;          // 0..3, cycled by the Variation button
  let showHighlights = false;     // "Highlight changes" toggle
  let outputViewMode = 'clean';   // 'clean' | 'diff' | 'heatmap'
  let lastOutput = '';            // plain-text output (copy/download source of truth)
  let lastChangedTerms = [];      // terms inserted by the last Quick Fix
  let lastProtectedCount = 0;     // citations/LaTeX/code/collocations shielded
  const gauge = createGauge(document.getElementById('gauge-container'));

  const getAnalyseOptions = () => ({
    mode: styleSelect ? styleSelect.value : 'chat',
    protectAcademicCitations: optProtectCitations ? optProtectCitations.checked : true,
  });

  const getScoreSummary = (score) => {
    if (score <= 30) return 'Heavy AI patterns';
    if (score <= 60) return 'Mixed AI & human style';
    if (score <= 80) return 'Mostly natural prose';
    return 'Clean, natural prose';
  };

  const updateScoreLabel = (score, prefix = '') => {
    if (!scoreLabel) return;
    const summary = getScoreSummary(score);
    scoreLabel.textContent = prefix ? `${prefix}: ${summary} (${score}/100)` : `${summary} (${score}/100)`;
  };
  
  // Theme Setup
  const applyTheme = (theme) => {
    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'dark') {
      iconSun.style.display = 'none';
      iconMoon.style.display = 'block';
    } else {
      iconSun.style.display = 'block';
      iconMoon.style.display = 'none';
    }
  };
  const savedTheme = localStorage.getItem('humaniser_theme') || 'light';
  applyTheme(savedTheme);
  
  btnTheme.addEventListener('click', () => {
    document.body.classList.add('theme-transitioning');
    const newTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(newTheme);
    localStorage.setItem('humaniser_theme', newTheme);
    setTimeout(() => document.body.classList.remove('theme-transitioning'), 300);
  });
  
  // Settings Load (Defaults to sessionStorage / memory; only persists to localStorage on explicit opt-in)
  let memorySettings = { provider: 'openai', key: '', storageMode: 'session' };

  const getActiveSettings = () => {
    if (memorySettings.key) {
      return { ...memorySettings };
    }
    try {
      const sessionRaw = sessionStorage.getItem('humaniser_settings');
      if (sessionRaw) {
        const parsed = JSON.parse(sessionRaw);
        return {
          provider: parsed.provider || 'openai',
          key: parsed.key || '',
          storageMode: parsed.storageMode || 'session'
        };
      }
      const localRaw = localStorage.getItem('humaniser_settings');
      if (localRaw) {
        const parsed = JSON.parse(localRaw);
        // Migrate legacy persistent keys into sessionStorage unless user explicitly opted into 'local'
        if (parsed.storageMode !== 'local') {
          const migrated = {
            provider: parsed.provider || 'openai',
            key: parsed.key || '',
            storageMode: 'session'
          };
          sessionStorage.setItem('humaniser_settings', JSON.stringify(migrated));
          localStorage.removeItem('humaniser_settings');
          return migrated;
        }
        return {
          provider: parsed.provider || 'openai',
          key: parsed.key || '',
          storageMode: 'local'
        };
      }
    } catch (e) {
      console.warn('Humaniser: failed to read settings storage', e);
    }
    return { ...memorySettings };
  };

  const loadSettings = () => {
    const settings = getActiveSettings();
    memorySettings = { ...settings };
    if (settings.provider && selectApiProvider) selectApiProvider.value = settings.provider;
    if (settings.key && inputApiKey) inputApiKey.value = settings.key;
    if (settings.storageMode && selectApiStorageMode) selectApiStorageMode.value = settings.storageMode;
  };
  loadSettings();
  
  // Toast (uses textContent to prevent HTML/DOM-XSS injection via filenames or error messages)
  const showToast = (message, type = 'success') => {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = String(message ?? '');
    container.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('fadeOut');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  };

  // Sync scroll between textarea and highlight layer
  textarea.addEventListener('scroll', () => {
    highlightLayer.scrollTop = textarea.scrollTop;
    highlightLayer.scrollLeft = textarea.scrollLeft;
  });
  
  // Sync size/text changes
  textarea.addEventListener('input', () => {
    const text = textarea.value;
    const hasText = text.trim().length > 0;
    btnAnalyse.disabled = !hasText;
    btnQuickFix.disabled = !hasText;
    btnDeepRewrite.disabled = !hasText;
    currentAnalysis = null;
    
    // Clear highlights on edit to avoid misalignment
    clearHighlights(highlightLayer);
    if (!hasText) {
      if (scoreLabel) scoreLabel.textContent = 'Paste your text to begin';
      patternCount.textContent = '';
    }
    
    // Auto analyse debounce (+ auto-humanise when enabled)
    clearTimeout(textarea._analyseTimeout);
    textarea._analyseTimeout = setTimeout(() => {
      if (hasText) {
        performAnalysis();
        if (optAuto.checked) runQuickFix({ quiet: true });
      }
    }, optAuto.checked ? 350 : 800);
  });
  
  // Perform Analysis
  const performAnalysis = () => {
    const text = textarea.value;
    if (!text.trim()) return;
    
    currentAnalysis = analyse(text, getAnalyseOptions());
    gauge.update(currentAnalysis.score);
    updateScoreLabel(currentAnalysis.score);
    
    const s = currentAnalysis.stats;
    statWords.textContent = s.wordCount;
    statSentences.textContent = s.sentenceCount;
    statReading.textContent = s.readingLevel;
    statPassive.textContent = Math.round(s.passiveVoicePercent * 100) + '%';
    
    patternCount.textContent = `${currentAnalysis.patterns.length} patterns found`;
    
    // Update legend bar
    const legendBar = document.getElementById('legend-bar');
    const legendItems = document.getElementById('legend-items');
    if (currentAnalysis.patterns.length > 0) {
      legendBar.style.display = 'flex';
      legendItems.innerHTML = '';
      const cats = s.patternsByCategory || {};
      const categoryMeta = {
        vocabulary: { label: 'Vocabulary', color: '#E8634A' },
        phrase: { label: 'AI Phrases', color: '#9B59B6' },
        structure: { label: 'Structure', color: '#3498DB' },
        tone: { label: 'Tone', color: '#E67E22' },
        flow: { label: 'Flow', color: '#1ABC9C' },
        hedging: { label: 'Hedging', color: '#F39C12' }
      };
      for (const [cat, count] of Object.entries(cats)) {
        if (count > 0 && categoryMeta[cat]) {
          const item = document.createElement('span');
          item.className = 'legend-item';
          const dot = document.createElement('span');
          dot.className = 'legend-dot';
          dot.style.background = categoryMeta[cat].color;
          const countEl = document.createElement('span');
          countEl.className = 'legend-count';
          countEl.textContent = String(count);
          item.appendChild(dot);
          item.appendChild(document.createTextNode(`${categoryMeta[cat].label} `));
          item.appendChild(countEl);
          legendItems.appendChild(item);
        }
      }
    } else {
      legendBar.style.display = 'none';
    }
    
    highlightPatterns(highlightLayer, text, currentAnalysis.patterns);
    
    btnQuickFix.disabled = false;
    btnDeepRewrite.disabled = false;
  };
  
  btnAnalyse.addEventListener('click', performAnalysis);

  // Render output: Clean (with optional <mark>), Visual Word Diff, or Sentence AI Heatmap.
  // Built with DOM nodes (never innerHTML) so pasted text can't inject markup.
  const renderOutput = () => {
    outputText.textContent = '';
    const hasOutput = lastOutput.length > 0;

    if (hasOutput && outputViewMode === 'diff') {
      const diffTokens = computeWordLevelDiff(textarea.value, lastOutput);
      for (const tok of diffTokens) {
        if (tok.type === 'removed') {
          const del = document.createElement('del');
          del.className = 'diff-del';
          del.textContent = tok.text;
          outputText.appendChild(del);
        } else if (tok.type === 'added') {
          const ins = document.createElement('ins');
          ins.className = 'diff-ins';
          ins.textContent = tok.text;
          outputText.appendChild(ins);
        } else {
          outputText.appendChild(document.createTextNode(tok.text));
        }
      }
    } else if (hasOutput && outputViewMode === 'heatmap') {
      const heatmapItems = analyzeSentenceHeatmap(lastOutput, styleSelect.value);
      let currentPara = 0;
      heatmapItems.forEach((item, idx) => {
        if (idx > 0 && item.paragraphIndex > currentPara) {
          outputText.appendChild(document.createTextNode('\n\n'));
          currentPara = item.paragraphIndex;
        } else if (idx > 0) {
          outputText.appendChild(document.createTextNode(' '));
        }
        const span = document.createElement('span');
        span.className = 'heatmap-sent';
        span.setAttribute('data-tier', item.tier);
        span.title = `${item.reason} (${item.wordCount} words)`;
        span.appendChild(document.createTextNode(item.text));
        const badge = document.createElement('span');
        badge.className = 'heatmap-badge';
        badge.textContent = `[${item.wordCount}w]`;
        span.appendChild(badge);
        outputText.appendChild(span);
      });
    } else {
      const segments = showHighlights ? highlightChangedTerms(lastOutput, lastChangedTerms) : null;
      if (!segments) {
        outputText.textContent = lastOutput;
      } else {
        for (const seg of segments) {
          if (seg.isMatch) {
            const mark = document.createElement('mark');
            mark.className = 'change-mark';
            mark.textContent = seg.part;
            outputText.appendChild(mark);
          } else {
            outputText.appendChild(document.createTextNode(seg.part));
          }
        }
      }
    }

    btnCopy.disabled = !hasOutput;
    btnDownload.disabled = !hasOutput;
    if (btnSecondPass) btnSecondPass.disabled = !hasOutput;
    btnHighlight.disabled = !hasOutput || lastChangedTerms.length === 0 || outputViewMode !== 'clean';
  };

  // Site metrics line + Local Stylometric Heuristic Estimates under the output
  const renderMetrics = (inputText, outputStr) => {
    if (!analyzeAIProbabilities || !outputStr) {
      outputMetrics.textContent = '';
      if (detectorRadar) detectorRadar.textContent = '';
      return;
    }
    const protectCites = optProtectCitations ? optProtectCitations.checked : true;
    const style = styleSelect.value;
    const intensity = intensitySelect.value;
    const before = analyzeAIProbabilities(inputText, style, protectCites, intensity);
    const after = analyzeAIProbabilities(outputStr, style, protectCites, intensity);
    outputMetrics.textContent =
      `AI risk ${before.rawAIScore}% → ${after.rawAIScore}% · burstiness CV ${before.burstinessCV} → ${after.burstinessCV}` +
      ` · TTR ${after.lexicalDiversityTTR}% · dashes/watermarks ${before.emDashCount + before.watermarkChars} → ${after.emDashCount + after.watermarkChars}` +
      (lastProtectedCount > 0 ? ` · 🛡️ ${lastProtectedCount} protected` : '');

    if (detectorRadar && computeReadabilityAndDetectors) {
      detectorRadar.textContent = '';
      const radar = computeReadabilityAndDetectors(
        outputStr,
        after.rawAIScore,
        after.burstinessCV,
        after.lexicalDiversityTTR,
        after.emDashCount
      );
      if (radar) {
        const disclaimer = document.createElement('span');
        disclaimer.className = 'radar-disclaimer';
        disclaimer.textContent = `${radar.disclaimer || 'Local Heuristic Estimates (not third-party AI detectors)'}:`;
        detectorRadar.appendChild(disclaimer);
        for (const det of radar.detectors) {
          const pill = document.createElement('span');
          pill.className = 'radar-pill';
          if (det.humanPct < 65) pill.setAttribute('data-warn', 'true');
          pill.title = det.focus;
          pill.appendChild(document.createTextNode(`${det.name}: `));
          const strong = document.createElement('strong');
          strong.textContent = `${det.humanPct}%`;
          pill.appendChild(strong);
          detectorRadar.appendChild(pill);
        }
        const fkPill = document.createElement('span');
        fkPill.className = 'radar-pill';
        fkPill.textContent = `Readability: Grade ${radar.fkGrade} (${radar.fkLabel})`;
        detectorRadar.appendChild(fkPill);
      }
    }
  };

  const getQuickFixOptions = () => ({
    intensity: intensitySelect.value,
    useContractions: optContractions.checked,
    stripChatWrappers: optStripWrappers.checked,
    normalizeEmDashes: optEmDash.checked,
    protectAcademicCitations: optProtectCitations ? optProtectCitations.checked : true,
    englishDialect: dialectSelect ? dialectSelect.value : 'auto',
    variationSeed,
  });
  
  // Fixes
  const runQuickFix = ({ quiet = false } = {}) => {
    const input = textarea.value;
    if (!input.trim()) return;
    const analyseOpts = getAnalyseOptions();
    if (!currentAnalysis) currentAnalysis = analyse(input, analyseOpts);
    const style = styleSelect.value;
    const result = quickFix(input, currentAnalysis.patterns, style, getQuickFixOptions());
    lastOutput = result.text || '';
    lastChangedTerms = result.changedTerms || [];
    lastProtectedCount = result.protectedBlocksCount || 0;
    renderOutput();
    renderMetrics(input, lastOutput);
    btnVariation.disabled = false;
    
    const newScore = analyse(lastOutput, analyseOpts).score;
    gauge.update(newScore);
    updateScoreLabel(newScore, 'After Quick Fix');
    if (!quiet) {
      saveEntry({ originalText: input, humanisedText: lastOutput, originalScore: currentAnalysis.score, humanisedScore: newScore, mode: 'Quick Fix', style });
      const n = result.changeCount || 0;
      showToast(`Applied ${n} fix${n !== 1 ? 'es' : ''} successfully!`);
    }
  };

  btnQuickFix.addEventListener('click', () => runQuickFix());

  btnVariation.addEventListener('click', () => {
    variationSeed = (variationSeed + 1) % 4;
    btnVariation.textContent = `↻ Variation v${variationSeed + 1}`;
    runQuickFix({ quiet: true });
  });

  if (btnSecondPass) {
    btnSecondPass.addEventListener('click', () => {
      if (!lastOutput.trim()) return;
      textarea.value = lastOutput;
      variationSeed = (variationSeed + 1) % 4;
      btnVariation.textContent = `↻ Variation v${variationSeed + 1}`;
      performAnalysis();
      runQuickFix({ quiet: true });
      showToast('Applied 2nd-pass refinement!', 'info');
    });
  }

  viewTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      outputViewMode = tab.getAttribute('data-view') || 'clean';
      viewTabs.forEach((t) => {
        const isActive = t === tab;
        t.classList.toggle('active', isActive);
        t.setAttribute('aria-selected', String(isActive));
      });
      renderOutput();
    });
  });

  if (btnSample) {
    btnSample.addEventListener('click', () => {
      const style = styleSelect.value;
      const preset = PRESETS.find((p) => p.style === style) || PRESETS[0];
      if (preset && preset.sample) {
        textarea.value = preset.sample;
        performAnalysis();
        runQuickFix({ quiet: true });
        showToast(`Loaded ${preset.name} sample!`);
      }
    });
  }

  if (btnUpload && fileUpload) {
    btnUpload.addEventListener('click', () => fileUpload.click());
    fileUpload.addEventListener('change', (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        textarea.value = String(reader.result || '');
        performAnalysis();
        runQuickFix({ quiet: true });
        showToast(`Loaded ${file.name}`);
        fileUpload.value = '';
      };
      reader.readAsText(file);
    });
  }

  btnHighlight.addEventListener('click', () => {
    showHighlights = !showHighlights;
    btnHighlight.setAttribute('aria-pressed', String(showHighlights));
    btnHighlight.textContent = showHighlights ? 'Changes highlighted' : 'Highlight changes';
    renderOutput();
  });

  // Re-run automatically when an option changes and auto-humanise is on
  [styleSelect, intensitySelect, dialectSelect, optStripWrappers, optEmDash, optContractions, optProtectCitations]
    .filter(Boolean)
    .forEach((el) => {
      el.addEventListener('change', () => {
        if (!textarea.value.trim()) return;
        if (el === styleSelect || el === optProtectCitations) {
          performAnalysis();
        }
        if (optAuto.checked) runQuickFix({ quiet: true });
      });
    });
  optAuto.addEventListener('change', () => { if (optAuto.checked && textarea.value.trim()) runQuickFix({ quiet: true }); });
  
  btnDeepRewrite.addEventListener('click', async () => {
    const settings = getActiveSettings();
    if (!settings.key) {
      settingsModal.style.display = 'flex';
      return;
    }
    
    const style = document.getElementById('style-select').value;
    document.getElementById('loading-overlay').style.display = 'flex';
    try {
      const result = await deepRewrite(textarea.value, settings.key, style, settings.provider || 'openai');
      const outputStr = typeof result === 'object' ? result.text : result;
      if (result && result.error) {
        showToast(result.error, 'error');
        return;
      }
      lastOutput = outputStr || '';
      lastChangedTerms = [];
      renderOutput();
      renderMetrics(textarea.value, lastOutput);
      
      const newAnalysis = analyse(outputStr, getAnalyseOptions());
      const newScore = newAnalysis.score;
      gauge.update(newScore);
      updateScoreLabel(newScore, 'After Deep Rewrite');
      saveEntry({ originalText: textarea.value, humanisedText: outputStr, originalScore: currentAnalysis ? currentAnalysis.score : 0, humanisedScore: newScore, mode: 'Deep Rewrite', style });
      showToast('Deep rewrite complete!');
    } catch (e) {
      showToast('Error during deep rewrite: ' + (e.message || e), 'error');
    } finally {
      document.getElementById('loading-overlay').style.display = 'none';
    }
  });
  
  // Editor Actions
  btnPaste.addEventListener('click', async () => {
    try {
      const text = await navigator.clipboard.readText();
      textarea.value = text;
      textarea.dispatchEvent(new Event('input'));
    } catch (e) {
      showToast('Failed to paste from clipboard', 'error');
    }
  });
  
  btnClear.addEventListener('click', () => {
    clearTimeout(textarea._analyseTimeout);
    textarea.value = '';
    currentAnalysis = null;
    variationSeed = 0;
    btnVariation.textContent = '↻ Variation v1';
    lastOutput = '';
    lastChangedTerms = [];
    lastProtectedCount = 0;
    renderOutput();
    outputMetrics.textContent = '';
    if (detectorRadar) detectorRadar.textContent = '';
    const legendBar = document.getElementById('legend-bar');
    const legendItems = document.getElementById('legend-items');
    if (legendBar) legendBar.style.display = 'none';
    if (legendItems) legendItems.replaceChildren();
    clearHighlights(highlightLayer);
    gauge.update(0);
    btnAnalyse.disabled = true;
    btnQuickFix.disabled = true;
    btnDeepRewrite.disabled = true;
    btnVariation.disabled = true;
    statWords.textContent = '0';
    statSentences.textContent = '0';
    statReading.textContent = '--';
    statPassive.textContent = '0%';
    if (scoreLabel) scoreLabel.textContent = 'Paste your text to begin';
    patternCount.textContent = '';
  });
  
  btnCopy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(lastOutput);
      showToast('Copied to clipboard!');
    } catch {
      showToast('Failed to copy to clipboard', 'error');
    }
  });
  
  btnDownload.addEventListener('click', () => {
    const blob = new Blob([lastOutput], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'humanised-text.txt';
    a.click();
    URL.revokeObjectURL(url);
  });
  
  // Settings
  btnSettings.addEventListener('click', () => { settingsModal.style.display = 'flex'; });
  btnCloseSettings.addEventListener('click', () => { settingsModal.style.display = 'none'; });
  
  btnToggleKey.addEventListener('click', () => {
    inputApiKey.type = inputApiKey.type === 'password' ? 'text' : 'password';
  });
  
  btnSaveSettings.addEventListener('click', () => {
    const provider = selectApiProvider.value;
    const key = inputApiKey.value.trim();
    const storageMode = selectApiStorageMode ? selectApiStorageMode.value : 'session';
    memorySettings = { provider, key, storageMode };

    try {
      if (storageMode === 'memory') {
        sessionStorage.setItem('humaniser_settings', JSON.stringify({ provider, storageMode: 'memory' }));
        localStorage.removeItem('humaniser_settings');
      } else if (storageMode === 'local') {
        localStorage.setItem('humaniser_settings', JSON.stringify({ provider, key, storageMode: 'local' }));
        sessionStorage.removeItem('humaniser_settings');
      } else {
        sessionStorage.setItem('humaniser_settings', JSON.stringify({ provider, key, storageMode: 'session' }));
        localStorage.removeItem('humaniser_settings');
      }
    } catch (e) {
      console.warn('Humaniser: failed to persist settings', e);
    }

    settingsModal.style.display = 'none';
    showToast(
      storageMode === 'memory'
        ? 'Settings saved in memory only (RAM)!'
        : storageMode === 'local'
        ? 'Settings saved persistently (localStorage)!'
        : 'Settings saved for this browser session (sessionStorage)!'
    );
  });
  
  // History
  const emptyTemplate = document.getElementById('history-empty')
    ? document.getElementById('history-empty').cloneNode(true)
    : null;

  const formatTimeAgo = (timestamp) => {
    const diff = Date.now() - timestamp;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  };

  const openHistory = () => {
    const list = document.getElementById('history-list');
    const entries = getEntries();
    const emptyEl = document.getElementById('history-empty') || emptyTemplate;
    list.textContent = '';
    if (entries.length === 0) {
      if (emptyEl) list.appendChild(emptyEl.cloneNode(true));
    } else {
      entries.forEach((e) => {
        const div = document.createElement('div');
        div.className = 'history-item';
        const rawText = String(e.originalText || '');
        const preview = rawText.substring(0, 80);
        const scoreDisplay = e.humanisedScore != null ? `${e.originalScore || '?'} -> ${e.humanisedScore}` : (e.originalScore || '--');

        const header = document.createElement('div');
        header.className = 'history-item-header';
        const modeSpan = document.createElement('span');
        modeSpan.className = 'history-mode';
        modeSpan.textContent = String(e.mode || 'Unknown');
        const timeSpan = document.createElement('span');
        timeSpan.className = 'history-time';
        timeSpan.textContent = formatTimeAgo(e.timestamp);
        header.appendChild(modeSpan);
        header.appendChild(timeSpan);

        const previewDiv = document.createElement('div');
        previewDiv.className = 'history-item-preview';
        previewDiv.textContent = `${preview}${rawText.length > 80 ? '…' : ''}`;

        const footer = document.createElement('div');
        footer.className = 'history-item-footer';
        const scoreSpan = document.createElement('span');
        scoreSpan.className = 'history-score';
        scoreSpan.textContent = `Score: ${scoreDisplay}`;
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'history-delete panel-btn';
        deleteBtn.setAttribute('data-id', String(e.id || ''));
        deleteBtn.title = 'Delete';
        deleteBtn.textContent = '✕';
        footer.appendChild(scoreSpan);
        footer.appendChild(deleteBtn);

        div.appendChild(header);
        div.appendChild(previewDiv);
        div.appendChild(footer);

        deleteBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          deleteEntry(e.id);
          openHistory();
          showToast('Entry removed', 'info');
        });
        div.addEventListener('click', () => {
          clearTimeout(textarea._analyseTimeout);
          textarea.value = e.originalText || '';
          lastOutput = e.humanisedText || '';
          lastChangedTerms = [];
          const hasText = textarea.value.trim().length > 0;
          btnAnalyse.disabled = !hasText;
          btnQuickFix.disabled = !hasText;
          btnDeepRewrite.disabled = !hasText;
          if (hasText) {
            performAnalysis();
          } else {
            currentAnalysis = null;
            clearHighlights(highlightLayer);
            if (scoreLabel) scoreLabel.textContent = 'Paste your text to begin';
          }
          renderOutput();
          renderMetrics(textarea.value, lastOutput);
          closeHistory();
        });
        list.appendChild(div);
      });
    }
    historyPanel.style.display = 'block';
    requestAnimationFrame(() => historyPanel.classList.add('open'));
    historyBackdrop.style.display = 'block';
  };

  const closeHistory = () => {
    historyPanel.classList.remove('open');
    historyBackdrop.style.display = 'none';
    setTimeout(() => { historyPanel.style.display = 'none'; }, 300);
  };

  btnHistory.addEventListener('click', openHistory);
  btnCloseHistory.addEventListener('click', closeHistory);
  historyBackdrop.addEventListener('click', closeHistory);
  
  document.getElementById('btn-clear-history').addEventListener('click', () => {
    if (confirm('Clear all history?')) {
      clearHistoryAPI();
      const list = document.getElementById('history-list');
      list.textContent = '';
      if (emptyTemplate) list.appendChild(emptyTemplate.cloneNode(true));
    }
  });

  // Keyboard Shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      settingsModal.style.display = 'none';
      if (historyPanel.classList.contains('open')) {
        closeHistory();
      }
    } else if (e.ctrlKey && e.key === 'Enter') {
      if (e.shiftKey) {
        if (!btnQuickFix.disabled) btnQuickFix.click();
      } else {
        if (!btnAnalyse.disabled) btnAnalyse.click();
      }
    }
  });
})();
