import { deriveLinkLabel, normalizeSafeUrl } from './links.js';

export const TOPIC_STATUSES = ['incomplete', 'in_progress', 'complete'];

const UNIT_PREFIX_RE =
  /^(?:unit|module|mod|chapter|ch|week|part|section|sec|lecture|lec|block|theme)\s*(?:[ivxlcdm]+|\d+(?:\.\d+)?|[a-z])(?:\s*[:.\-–—]\s*|\s+|$)/i;

const INLINE_UNIT_SPLIT_RE =
  /([.;]|\s{2,})\s*((?:unit|module|chapter|week|part|section|block)\s+(?:[ivxlcdm]+|\d+)(?:\s*[:.\-–—]|\s+[a-z]))/gi;

const CHECKBOX_RE = /^\s*(?:[-*+•–—]\s*)?\[\s*([xX✓✔~-])?\s*\]\s*/;
const SYMBOL_CHECK_RE = /^\s*([☐☑✓✔])\s*/;
const LIST_MARKER_RE =
  /^\s*(?:[-*+•◦▪▫→⇒–—]+|(?:\(?\d+(?:\.\d+)*[.)]|\(?[ivxlcdm]+[.)]|\(?[a-zA-Z][.)]))\s+/i;

const STATUS_TAG_RE =
  /\s*(?:\[(complete|completed|done|in[\s_-]?progress|wip|incomplete|todo|pending)\]|\((complete|completed|done|in[\s_-]?progress|wip|incomplete|todo|pending)\))\s*$/i;

const SEPARATOR_LINE_RE = /^\s*[-=_*•·~]{3,}\s*$/;

const TRAILING_PREP_RE = /\b(?:of|for|in|on|with|using|via|from|to|between)\s+\S+/i;

const MICRO_ASPECT_WORDS = new Set([
  'definition',
  'definitions',
  'property',
  'properties',
  'example',
  'examples',
  'application',
  'applications',
  'proof',
  'proofs',
  'derivation',
  'derivations',
  'notation',
  'notations',
  'overview',
  'introduction',
  'intro',
  'summary',
  'graph',
  'graphs',
  'type',
  'types',
  'formula',
  'formulas',
  'theorem',
  'theorems',
  'concept',
  'concepts',
  'syntax',
  'semantics',
  'uses',
  'usage'
]);

const BOILERPLATE_PREFIX_RE =
  /^(?:introduction\s+to|intro\s+to|basics\s+of|fundamentals\s+of|overview\s+of|concept\s+of|concepts\s+of|review\s+of|study\s+of|understanding|principles\s+of)\s+/i;

const STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'of',
  'in',
  'on',
  'to',
  'for',
  'with',
  'by',
  'from',
  'into',
  'vs',
  'versus'
]);

function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeStatus(rawStatus) {
  const val = String(rawStatus || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (val === 'complete' || val === 'completed' || val === 'done' || val === 'x') {
    return 'complete';
  }
  if (val === 'in_progress' || val === 'progress' || val === 'wip' || val === 'active' || val === '~') {
    return 'in_progress';
  }
  return 'incomplete';
}

function extractInlineLinks(rawText) {
  const links = [];
  let text = rawText;

  // Markdown links: [Label](https://...)
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, (_, label, url) => {
    const safe = normalizeSafeUrl(url);
    if (safe) {
      links.push({
        id: createId('lnk'),
        label: deriveLinkLabel(safe, label),
        url: safe
      });
      return label.trim();
    }
    return label;
  });

  // Bare URLs optionally wrapped in (...) or [...] or preceded by separator
  text = text.replace(
    /(?:[\s|—–-]*\((https?:\/\/[^\s)]+)\)|[\s|—–-]*\[(https?:\/\/[^\s\]]+)\]|(?:^|[\s|—–-]+)(https?:\/\/[^\s)\]]+))/gi,
    (match, parenUrl, bracketUrl, bareUrl) => {
      const rawUrl = parenUrl || bracketUrl || bareUrl;
      const cleanedUrl = rawUrl.replace(/[.,;!?]+$/, '');
      const safe = normalizeSafeUrl(cleanedUrl);
      if (safe) {
        links.push({
          id: createId('lnk'),
          label: deriveLinkLabel(safe),
          url: safe
        });
        return '';
      }
      return match;
    }
  );

  text = text.replace(/\(\s*\)/g, '').replace(/\s*[|—–-]\s*$/g, '').trim();
  return { text, links };
}

function extractStatusAndMarkers(rawLine) {
  let line = rawLine;
  let status = null;

  const checkboxMatch = line.match(CHECKBOX_RE);
  if (checkboxMatch) {
    const mark = checkboxMatch[1] || '';
    if (mark === 'x' || mark === 'X' || mark === '✓' || mark === '✔') {
      status = 'complete';
    } else if (mark === '~' || mark === '-') {
      status = 'in_progress';
    } else {
      status = 'incomplete';
    }
    line = line.slice(checkboxMatch[0].length);
  } else {
    const symMatch = line.match(SYMBOL_CHECK_RE);
    if (symMatch) {
      status = symMatch[1] === '☐' ? 'incomplete' : 'complete';
      line = line.slice(symMatch[0].length);
    }
  }

  for (let i = 0; i < 2; i += 1) {
    const markerMatch = line.match(LIST_MARKER_RE);
    if (markerMatch) {
      line = line.slice(markerMatch[0].length);
    }
  }

  const tagMatch = line.match(STATUS_TAG_RE);
  if (tagMatch) {
    const rawTag = tagMatch[1] || tagMatch[2];
    const tagStatus = normalizeStatus(rawTag);
    if (!status || status === 'incomplete') {
      status = tagStatus;
    }
    line = line.slice(0, line.length - tagMatch[0].length);
  }

  return {
    text: line.trim(),
    status: status || 'incomplete',
    hadListMarker: Boolean(
      checkboxMatch || rawLine.match(LIST_MARKER_RE) || rawLine.match(SYMBOL_CHECK_RE)
    )
  };
}

function cleanTopicTitle(rawTitle) {
  return rawTitle
    .replace(/\s+/g, ' ')
    .replace(/^[:\-–—•·,;]+\s*/, '')
    .replace(/\s*[;.,]+$/, '')
    .trim();
}

function countWords(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Decides whether comma-separated segments should stay merged as one phrase
 * or split into distinct study topics.
 */
function shouldSplitCommaParts(cleanedParts, originalInput) {
  if (cleanedParts.length < 2) return false;

  const wordCounts = cleanedParts.map(countWords);
  const oneWordCount = wordCounts.filter((w) => w <= 1).length;
  const multiWordCount = wordCounts.filter((w) => w >= 2).length;
  const maxWords = Math.max(...wordCounts);
  const avgWords = wordCounts.reduce((sum, w) => sum + w, 0) / wordCounts.length;

  // Long clauses are prose sentences, not topic lists
  if (maxWords > 10 || avgWords > 6.5) return false;

  // Shared trailing prepositional qualifier ("Domain, Range, and Codomain of Functions")
  const lastPart = cleanedParts[cleanedParts.length - 1];
  const hasSharedTail =
    oneWordCount >= 1 &&
    cleanedParts.length <= 4 &&
    TRAILING_PREP_RE.test(lastPart) &&
    wordCounts[0] <= 2 &&
    multiWordCount <= 1;
  if (hasSharedTail) return false;

  // All tiny 1-word micro-nouns ("Domain, Range" / "Properties, Examples")
  if (wordCounts.every((w) => w <= 1)) return false;

  // Short paired concept list with ", and " ("Limits, Continuity, and Differentiability")
  if (
    cleanedParts.length <= 3 &&
    /,\s*(?:and|&)\s+/i.test(originalInput) &&
    maxWords <= 2 &&
    oneWordCount >= 1
  ) {
    return false;
  }

  // Natural 2-item paired phrase ("Time, and Space Complexity")
  if (cleanedParts.length === 2 && /,\s+and\s+/i.test(originalInput) && Math.min(...wordCounts) === 1) {
    return false;
  }

  // Require at least 2 multi-word segments (or 1 multi-word + multiple peers that will consolidate cleanly)
  if (multiWordCount === 0) return false;
  if (multiWordCount === 1 && oneWordCount >= 2 && cleanedParts.length <= 3) return false;

  return true;
}

function splitTopLevelDelimiters(input, { allowCommaSplit = true } = {}) {
  const parts = [];
  let current = '';
  let depthParen = 0;
  let depthBracket = 0;
  const hasStrongSep = /[;•|]/.test(input);

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '(') depthParen += 1;
    else if (ch === ')' && depthParen > 0) depthParen -= 1;
    else if (ch === '[') depthBracket += 1;
    else if (ch === ']' && depthBracket > 0) depthBracket -= 1;

    const atTop = depthParen === 0 && depthBracket === 0;
    const isStrongSep = atTop && (ch === ';' || ch === '•' || ch === '|');
    const isCommaSep = atTop && allowCommaSplit && !hasStrongSep && ch === ',';

    if (isStrongSep || isCommaSep) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) {
    parts.push(current.trim());
  }

  if (parts.length <= 1) {
    return [input.trim()];
  }

  const cleaned = parts.map((p) => p.replace(/^and\s+/i, '').trim()).filter(Boolean);
  if (!hasStrongSep && allowCommaSplit) {
    if (!shouldSplitCommaParts(cleaned, input)) {
      return [input.trim()];
    }
  }

  return cleaned;
}

/**
 * Formats a unit/module header cleanly ("Unit I: Functions & Graphs").
 */
function parseUnitHeader(rawLine) {
  const match = rawLine.match(
    /^((?:unit|module|mod|chapter|ch|week|part|section|sec|lecture|lec|block|theme)\s*(?:[ivxlcdm]+|\d+(?:\.\d+)?|[a-z]))(?:\s*([:.\-–—])\s*|\s+)(.*)$/i
  );
  if (!match) return null;

  const unitTag = match[1].replace(/\s+/g, ' ').trim();
  const sep = match[2] || '';
  const rest = (match[3] || '').trim();

  if (!rest) {
    return { label: unitTag, rest: '' };
  }

  // Handle "Unit 1: Linear Algebra - Matrix Addition, Determinants, Eigenvalues"
  // or "Unit 1: Calculus. Integration by Parts; Integration by Substitution"
  const subTitleSplit = rest.match(/^([^.:\-–—]{2,50})\s*[.:\-–—]\s+(.+)$/);
  if (subTitleSplit) {
    const subItems = splitTopLevelDelimiters(subTitleSplit[2], { allowCommaSplit: true });
    if (subItems.length > 1) {
      return {
        label: `${unitTag}: ${subTitleSplit[1].trim()}`,
        inlineTopics: subItems
      };
    }
  }

  const candidateItems = splitTopLevelDelimiters(rest, { allowCommaSplit: true });

  if (candidateItems.length > 1) {
    return {
      label: unitTag,
      inlineTopics: candidateItems
    };
  }

  const normalizedLabel = sep === ':' ? `${unitTag}: ${rest}` : `${unitTag}: ${rest}`;
  return {
    label: normalizedLabel,
    rest
  };
}

function preprocessInlineUnits(rawText) {
  // Split inline prose like "... topic. Unit II: ..." onto clean lines
  return rawText.replace(INLINE_UNIT_SPLIT_RE, '$1\n$2');
}

function parseCsvRows(text, delimiter) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.length > 0));
}

function tryParseStructuredCsv(text, filename = '') {
  const lower = filename.toLowerCase();
  const isCsvFile = lower.endsWith('.csv') || lower.endsWith('.tsv');
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2 && !isCsvFile) return null;

  const delimiter = lower.endsWith('.tsv') || lines[0]?.includes('\t') ? '\t' : ',';
  const rows = parseCsvRows(text, delimiter);
  if (rows.length === 0) return null;

  const firstRowLower = rows[0].map((c) => c.toLowerCase().trim());
  const titleIdx = firstRowLower.findIndex((c) =>
    ['topic', 'title', 'name', 'subject', 'task', 'item'].includes(c)
  );
  const hasHeader =
    titleIdx !== -1 ||
    firstRowLower.some((c) => ['status', 'section', 'unit', 'module', 'link', 'url'].includes(c));

  if (!isCsvFile && (!hasHeader || rows[0].length < 2)) {
    return null;
  }

  const startIndex = hasHeader ? 1 : 0;
  const colTitle = titleIdx !== -1 ? titleIdx : 0;
  const colSection = firstRowLower.findIndex((c) =>
    ['section', 'unit', 'module', 'category', 'chapter'].includes(c)
  );
  const colStatus = firstRowLower.findIndex((c) => ['status', 'state', 'progress'].includes(c));
  const colLink = firstRowLower.findIndex((c) => ['link', 'url', 'href', 'resource'].includes(c));
  const colNotes = firstRowLower.findIndex((c) => ['notes', 'note', 'description'].includes(c));

  const topics = [];
  for (let i = startIndex; i < rows.length; i += 1) {
    const r = rows[i];
    const rawTitle = r[colTitle] || '';
    const { text: cleanedText, links: inlineLinks } = extractInlineLinks(rawTitle);
    const title = cleanTopicTitle(cleanedText);
    if (!title) continue;

    const links = [...inlineLinks];
    if (colLink !== -1 && r[colLink]) {
      for (const piece of r[colLink].split(/[;\s]+/)) {
        const safe = normalizeSafeUrl(piece);
        if (safe) {
          links.push({ id: createId('lnk'), label: deriveLinkLabel(safe), url: safe });
        }
      }
    }

    topics.push({
      id: createId('top'),
      title,
      section: colSection !== -1 ? r[colSection] || '' : '',
      status: colStatus !== -1 ? normalizeStatus(r[colStatus]) : 'incomplete',
      links,
      notes: colNotes !== -1 ? r[colNotes] || '' : ''
    });
  }

  return topics;
}

function tryParseJson(text) {
  const trimmed = text.trim();
  if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.topics)
        ? parsed.topics
        : null;
    if (!list) return null;

    const results = [];
    for (const entry of list) {
      if (typeof entry === 'string') {
        const { text: cleaned, links } = extractInlineLinks(entry);
        const title = cleanTopicTitle(cleaned);
        if (title) {
          results.push({
            id: createId('top'),
            title,
            section: '',
            status: 'incomplete',
            links,
            notes: ''
          });
        }
      } else if (entry && typeof entry === 'object') {
        const rawTitle = entry.title || entry.topic || entry.name || '';
        const { text: cleaned, links: inlineLinks } = extractInlineLinks(String(rawTitle));
        const title = cleanTopicTitle(cleaned);
        if (!title) continue;

        const links = [...inlineLinks];
        if (Array.isArray(entry.links)) {
          for (const item of entry.links) {
            if (typeof item === 'string') {
              const safe = normalizeSafeUrl(item);
              if (safe) links.push({ id: createId('lnk'), label: deriveLinkLabel(safe), url: safe });
            } else if (item && item.url) {
              const safe = normalizeSafeUrl(item.url);
              if (safe) {
                links.push({
                  id: createId('lnk'),
                  label: deriveLinkLabel(safe, item.label),
                  url: safe
                });
              }
            }
          }
        } else if (typeof entry.url === 'string') {
          const safe = normalizeSafeUrl(entry.url);
          if (safe) links.push({ id: createId('lnk'), label: deriveLinkLabel(safe), url: safe });
        }

        results.push({
          id: createId('top'),
          title,
          section: String(entry.section || entry.category || entry.unit || '').trim(),
          status: normalizeStatus(entry.status),
          links,
          notes: String(entry.notes || '').trim()
        });
      }
    }
    return results;
  } catch {
    return null;
  }
}

function dedupeLinks(links) {
  const seen = new Set();
  const out = [];
  for (const link of links) {
    if (!seen.has(link.url)) {
      seen.add(link.url);
      out.push(link);
    }
  }
  return out;
}

function stemToken(word) {
  let w = word.toLowerCase();
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith('es') && !/(ses|xes|zes|ches|shes)$/.test(w)) {
    return w.slice(0, -1);
  }
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

function getCoreSignature(title) {
  const cleaned = title
    .toLowerCase()
    .replace(BOILERPLATE_PREFIX_RE, '')
    .replace(/\(([^)]*)\)/g, ' $1 ')
    .replace(/[^a-z0-9\s]/g, ' ');
  const tokens = cleaned
    .split(/\s+/)
    .filter((t) => t && !STOPWORDS.has(t))
    .map(stemToken);
  const numbers = cleaned.match(/\b(?:\d+|first|second|third|fourth|fifth|part\s+[a-z0-9]+)\b/gi) || [];
  return {
    tokens,
    uniqueSet: new Set(tokens),
    numbers: numbers.map((n) => n.toLowerCase()).join('|')
  };
}

function isMicroTopic(topic) {
  if (topic.links.length > 0 || topic.status !== 'incomplete') return false;
  const words = countWords(topic.title);
  return words <= 2 && topic.title.length <= 22 && !/\d/.test(topic.title);
}

function isPureAspectWord(title) {
  const words = title
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w && !STOPWORDS.has(w));
  return words.length >= 1 && words.length <= 2 && words.every((w) => MICRO_ASPECT_WORDS.has(w));
}

function joinTitlesSmart(titles) {
  if (titles.length === 1) return titles[0];
  if (titles.length === 2) return `${titles[0]} & ${titles[1]}`;
  return `${titles.slice(0, -1).join(', ')} & ${titles[titles.length - 1]}`;
}

function mergeTwoStatus(a, b) {
  const rank = { incomplete: 0, in_progress: 1, complete: 2 };
  return rank[a] >= rank[b] ? a : b;
}

/**
 * Smart post-processing pass:
 * 1. Attaches standalone aspect lines (e.g. "Properties", "Examples") onto the preceding topic.
 * 2. Merges adjacent tiny 1-2 word micro-topics in the same section (e.g. "Domain" + "Range" -> "Domain & Range").
 * 3. Merges alike / near-duplicate topics sharing identical stems or bare subset stems.
 */
function consolidateTopics(rawTopics) {
  if (rawTopics.length <= 1) return rawTopics;

  // Pass 0: Drop echoed section titles when peer topics exist in that same section
  const rawSectionCounts = new Map();
  for (const item of rawTopics) {
    if (item.section) {
      const k = item.section.toLowerCase();
      rawSectionCounts.set(k, (rawSectionCounts.get(k) || 0) + 1);
    }
  }

  const withoutSectionEchoes = rawTopics.filter((item) => {
    if (!item.section) return true;
    const count = rawSectionCounts.get(item.section.toLowerCase()) || 0;
    if (count <= 1) return true;
    const secBody = item.section.replace(UNIT_PREFIX_RE, '').trim();
    if (!secBody) return true;
    const secSig = getCoreSignature(secBody);
    const itemSig = getCoreSignature(item.title);
    const sameAsSection =
      secSig.uniqueSet.size > 0 &&
      secSig.uniqueSet.size === itemSig.uniqueSet.size &&
      [...secSig.uniqueSet].every((t) => itemSig.uniqueSet.has(t));
    return !sameAsSection;
  });

  // Pass 1: Merge generic aspect-only lines into the previous topic of the same section
  const pass1 = [];
  for (const item of withoutSectionEchoes) {
    const prev = pass1[pass1.length - 1];
    if (
      prev &&
      prev.section.toLowerCase() === item.section.toLowerCase() &&
      isPureAspectWord(item.title) &&
      !isPureAspectWord(prev.title)
    ) {
      const parenMatch = prev.title.match(/^(.*)\(([^)]+)\)$/);
      if (parenMatch) {
        prev.title = `${parenMatch[1].trim()} (${parenMatch[2].trim()}, ${item.title})`;
      } else {
        prev.title = `${prev.title} (${item.title})`;
      }
      prev.links = dedupeLinks([...prev.links, ...item.links]);
      prev.status = mergeTwoStatus(prev.status, item.status);
    } else {
      pass1.push({ ...item });
    }
  }

  // Pass 2: Group adjacent micro-topics (1-2 word fragments like "Domain" + "Range")
  const pass2 = [];
  let i = 0;
  while (i < pass1.length) {
    const current = pass1[i];
    if (isMicroTopic(current) && countWords(current.title) === 1) {
      const group = [current];
      let j = i + 1;
      while (
        j < pass1.length &&
        group.length < 3 &&
        pass1[j].section.toLowerCase() === current.section.toLowerCase() &&
        isMicroTopic(pass1[j]) &&
        countWords(pass1[j].title) <= 2
      ) {
        group.push(pass1[j]);
        j += 1;
      }

      if (group.length >= 2) {
        pass2.push({
          ...current,
          title: joinTitlesSmart(group.map((g) => g.title))
        });
        i = j;
        continue;
      }
    }
    pass2.push(current);
    i += 1;
  }

  // Pass 3: Merge alike topics (same section, identical stemmed cores or bare 1-token subset)
  const merged = [];
  for (const item of pass2) {
    const sig = getCoreSignature(item.title);
    const match = merged.find((existing) => {
      if (existing.section.toLowerCase() !== item.section.toLowerCase()) return false;
      const exSig = getCoreSignature(existing.title);
      if (exSig.numbers !== sig.numbers) return false;
      if (exSig.uniqueSet.size === 0 || sig.uniqueSet.size === 0) return false;

      // Exact same stemmed token set (e.g., "Functions and Graphs" == "Function & Graph" == "Intro to Functions and Graphs")
      if (
        exSig.uniqueSet.size === sig.uniqueSet.size &&
        [...exSig.uniqueSet].every((t) => sig.uniqueSet.has(t))
      ) {
        return true;
      }

      // Single-token bare concept absorbed into its expanded sibling (e.g. "Eigenvalues" -> "Eigenvalues & Eigenvectors")
      if (exSig.uniqueSet.size === 1 && sig.uniqueSet.size === 2) {
        const [only] = exSig.uniqueSet;
        if (sig.uniqueSet.has(only) && !item.title.toLowerCase().includes(' by ')) {
          return true;
        }
      }
      if (sig.uniqueSet.size === 1 && exSig.uniqueSet.size === 2) {
        const [only] = sig.uniqueSet;
        if (exSig.uniqueSet.has(only) && !existing.title.toLowerCase().includes(' by ')) {
          return true;
        }
      }
      return false;
    });

    if (match) {
      // Keep the cleaner/more descriptive non-boilerplate title
      const cleanMatch = match.title.replace(BOILERPLATE_PREFIX_RE, '');
      const cleanItem = item.title.replace(BOILERPLATE_PREFIX_RE, '');
      if (cleanItem.length > cleanMatch.length) {
        match.title = item.title;
      }
      match.links = dedupeLinks([...match.links, ...item.links]);
      match.status = mergeTwoStatus(match.status, item.status);
    } else {
      merged.push(item);
    }
  }

  return merged;
}

/**
 * Automatically detects individual study topics from unstructured syllabus text,
 * markdown outlines, module/unit blocks, bulleted/numbered lists, smart comma lists,
 * CSV/TSV, or JSON, then consolidates micro/alike topics.
 */
export function detectTopicsFromInput(rawInput, filename = '') {
  const input = String(rawInput || '').trim();
  if (!input) return [];

  const fromJson = tryParseJson(input);
  if (fromJson) return consolidateTopics(fromJson);

  const fromCsv = tryParseStructuredCsv(input, filename);
  if (fromCsv) return consolidateTopics(fromCsv);

  const normalizedInput = preprocessInlineUnits(input);
  const rawLines = normalizedInput.split(/\r?\n/);
  const topics = [];
  let currentSection = '';
  let pendingSection = null; // { text, level }

  const flushPendingSection = () => {
    if (pendingSection) {
      topics.push({
        id: createId('top'),
        title: pendingSection.text,
        section: '',
        status: 'incomplete',
        links: [],
        notes: ''
      });
      pendingSection = null;
    }
  };

  for (let i = 0; i < rawLines.length; i += 1) {
    const rawUntrimmed = rawLines[i];
    const currentIndent = rawUntrimmed.match(/^\s*/)[0].length;
    const rawLine = rawUntrimmed.trim();
    if (!rawLine || SEPARATOR_LINE_RE.test(rawLine)) continue;

    const nextNonEmpty =
      rawLines.slice(i + 1).find((l) => l.trim().length > 0 && !SEPARATOR_LINE_RE.test(l.trim())) || '';
    const nextIndent = nextNonEmpty ? nextNonEmpty.match(/^\s*/)[0].length : 0;

    // 1. Markdown headings (# Heading)
    const mdHeading = rawLine.match(/^(#{1,6})\s+(.+)$/);
    if (mdHeading) {
      const level = mdHeading[1].length;
      const headingText = mdHeading[2].replace(/\s*#+\s*$/, '').trim();
      if (pendingSection && level <= pendingSection.level) {
        flushPendingSection();
      } else {
        pendingSection = null;
      }
      if (headingText) {
        currentSection = headingText;
        pendingSection = { text: headingText, level };
      }
      continue;
    }

    // 2. Module / Unit / Chapter / Week detection (with :, -, ., or space separator)
    if (UNIT_PREFIX_RE.test(rawLine) && !CHECKBOX_RE.test(rawLine)) {
      const unitParsed = parseUnitHeader(rawLine);
      if (unitParsed) {
        if (unitParsed.inlineTopics && unitParsed.inlineTopics.length > 1) {
          pendingSection = null;
          currentSection = unitParsed.label;
          for (const sub of unitParsed.inlineTopics) {
            const { text: stripped, status } = extractStatusAndMarkers(sub);
            const { text: cleaned, links } = extractInlineLinks(stripped);
            const title = cleanTopicTitle(cleaned);
            if (title) {
              topics.push({
                id: createId('top'),
                title,
                section: currentSection,
                status,
                links,
                notes: ''
              });
            }
          }
          continue;
        }

        // Standalone Unit/Module header line (e.g. "Unit I Functions and Graphs" or "Module 2:")
        flushPendingSection();
        currentSection = unitParsed.label;
        pendingSection = { text: unitParsed.label, level: 99 };
        continue;
      }
    }

    // 3. Explicit colon-ending header line ("Core Topics:")
    if (rawLine.endsWith(':') && rawLine.length <= 80 && !CHECKBOX_RE.test(rawLine)) {
      flushPendingSection();
      currentSection = rawLine.slice(0, -1).trim();
      pendingSection = { text: currentSection, level: 99 };
      continue;
    }

    // 3b. Indented outline parent (e.g. "I. Operating Systems" followed by "  a) Process Scheduling")
    if (
      nextNonEmpty &&
      nextIndent >= currentIndent + 2 &&
      !CHECKBOX_RE.test(rawLine) &&
      !/https?:\/\//i.test(rawLine) &&
      splitTopLevelDelimiters(rawLine, { allowCommaSplit: true }).length === 1
    ) {
      const { text: strippedHeader } = extractStatusAndMarkers(rawLine);
      const headerTitle = cleanTopicTitle(strippedHeader);
      if (headerTitle && headerTitle.length <= 90) {
        flushPendingSection();
        currentSection = headerTitle;
        pendingSection = { text: headerTitle, level: 50 + currentIndent };
        continue;
      }
    }

    // 4. General topic line(s)
    pendingSection = null;

    let lineToProcess = rawLine;
    let lineSection = currentSection;
    const inlineColon = rawLine.match(/^([^:]{2,45}):\s+(.+)$/);
    if (inlineColon && !/^https?$/i.test(inlineColon[1].trim()) && !CHECKBOX_RE.test(rawLine)) {
      const prefixClean = inlineColon[1].replace(/^[-*•\d.)\s]+/, '').trim();
      const candidateItems = splitTopLevelDelimiters(inlineColon[2], { allowCommaSplit: true });
      const keepCombined =
        Boolean(currentSection) ||
        /^(?:properties|applications|types|examples|rules|laws|uses|definition|methods)\s+of\b/i.test(
          prefixClean
        );
      if (candidateItems.length > 1) {
        const avgSubWords =
          candidateItems.reduce((s, c) => s + countWords(c), 0) / candidateItems.length;
        if (keepCombined || avgSubWords <= 2.3) {
          lineToProcess = `${prefixClean} (${inlineColon[2].trim()})`;
        } else {
          lineSection = prefixClean;
          lineToProcess = inlineColon[2];
        }
      }
    }

    const { text: afterMarkers, status: lineStatus, hadListMarker } =
      extractStatusAndMarkers(lineToProcess);
    const { text: afterLinks, links: lineLinks } = extractInlineLinks(afterMarkers);

    const splitSegments = splitTopLevelDelimiters(afterLinks, {
      allowCommaSplit: !hadListMarker || /[;]/.test(afterLinks)
    });

    for (const segment of splitSegments) {
      const { text: segStripped, status: segStatus } = extractStatusAndMarkers(segment);
      const { text: segClean, links: segLinks } = extractInlineLinks(segStripped);
      const title = cleanTopicTitle(segClean);
      if (!title) continue;

      const mergedLinks = dedupeLinks([...(splitSegments.length === 1 ? lineLinks : []), ...segLinks]);
      topics.push({
        id: createId('top'),
        title,
        section: lineSection,
        status: segStatus !== 'incomplete' ? segStatus : lineStatus,
        links: mergedLinks,
        notes: ''
      });
    }
  }

  flushPendingSection();
  return consolidateTopics(topics);
}
