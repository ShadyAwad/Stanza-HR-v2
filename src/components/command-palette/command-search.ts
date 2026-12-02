import type { StanzaCommand } from './command-palette-types';

const COMBINING_MARKS = /[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]/g;

export function normaliseCommandSearchText(value: string) {
  return value
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(/ـ/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function isSubsequence(needle: string, haystack: string) {
  let index = 0;
  for (const character of haystack) {
    if (character === needle[index]) index += 1;
    if (index === needle.length) return true;
  }
  return false;
}

function scoreValue(value: string, query: string) {
  if (!value || !query) return 0;
  if (value === query) return 1_000;
  if (value.startsWith(query)) return 850 - Math.min(100, value.length - query.length);
  if (value.split(' ').some((token) => token.startsWith(query))) return 700;
  const substringIndex = value.indexOf(query);
  if (substringIndex >= 0) return 550 - Math.min(100, substringIndex);
  if (query.length >= 2 && isSubsequence(query, value)) return 250;
  return 0;
}

type Options = {recentCommandIds?: readonly string[]; currentContextId?: string};
const index = new WeakMap<StanzaCommand, {aliases: string[]; compact: string[]; description: string}>();
function documentFor(command: StanzaCommand) {
  let doc = index.get(command);
  if (!doc) {
    const aliases = [...new Set([command.label, ...command.keywords].map(normaliseCommandSearchText))];
    doc = {aliases, compact: aliases.map(value => value.replaceAll(' ', '')), description: normaliseCommandSearchText(command.description)};
    index.set(command, doc);
  }
  return doc;
}

function prepare(query: string) {
  const q = normaliseCommandSearchText(query);
  const framed = q.replace(/^(?:(?:please|could you|can you) )?(?:take me to|bring up|where can i (?:see|find)|where (?:are|is)|where do i|i want to (?:see|open)|show(?: me)?|open|find|go to|view) /, '')
    .replace(/^(?:افتح|اعرض|اظهر|اين اجد|فين الاقي) /, '').replace(/ (?:please|this week)$/, '');
  const subject = framed.replace(/^(?:my|the|our) /, '');
  return {q, framed, subject, compact: q.replaceAll(' ', ''), compactSubject: subject.replaceAll(' ', '')};
}

function singleTypo(a: string, b: string) {
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i+1] && a[i+1] === b[i] && a.slice(i+2) === b.slice(i+2));
}

function match(command: StanzaCommand, query: ReturnType<typeof prepare>, options: Options) {
  const doc = documentFor(command);
  const {q, framed, subject, compact, compactSubject} = query;
  let best = q ? 0 : 700;
  for (const [i, field] of doc.aliases.entries()) {
    if (!q) break;
    let score = 0;
    if (field === q) score = i === 0 ? 1020 : 1000;
    else if (doc.compact[i] === compact) score = 970;
    else if (field === framed) score = 930;
    else if (framed !== subject && field.startsWith('my ') && singleTypo(framed, field)) score = 910;
    else if (subject && doc.compact[i] === compactSubject) score = 900;
    else if (q.length >= 3 && (field.startsWith(q) || field.split(' ').some(token => token.startsWith(q)))) score = 740;
    else if (singleTypo(subject, field)) score = 680;
    else score = Math.min(300, scoreValue(field, q));
    best = Math.max(best, score);
  }
  if (!best && q) best = Math.max(0, Math.min(190, scoreValue(doc.description,q) - 100));
  const recent = options.recentCommandIds?.indexOf(command.id) ?? -1;
  const boost = (recent >= 0 ? Math.max(1,24 - 3*recent) : 0) + (options.currentContextId && options.currentContextId === command.contextId ? 12 : 0);
  return {command, score: best ? best * 1000 + boost : -Infinity, confidence: best >= 970 ? 'exact' : best >= 680 ? 'strong' : 'weak'};
}

export function scoreCommand(command: StanzaCommand, query: string, options: Options = {}) {
  return match(command, prepare(query), options).score;
}

export function rankCommandMatches(commands: readonly StanzaCommand[], query: string, options: Options = {}) {
  const prepared = prepare(query);
  if (query.trim() && !prepared.q) return [];
  return commands.map((command, registryIndex) => ({...match(command, prepared, options), registryIndex}))
    .filter(result => Number.isFinite(result.score)).sort((a,b) => b.score - a.score || a.registryIndex - b.registryIndex);
}

export function searchCommands(commands: readonly StanzaCommand[], query: string, options: Options = {}) {
  return rankCommandMatches(commands, query, options).map(result => result.command);
}

export function arbitrateLocalCommands(commands: readonly StanzaCommand[], query: string, options: Options = {}) {
  const ranked = rankCommandMatches(commands, query, options);
  const best = ranked[0];
  const confidence = best?.confidence ?? 'weak';
  // Keep ties for ambiguous queries. A personal view outranks general module suggestions.
  const tier = (score: number) => Math.floor(score / 1000);
  const accepted = confidence === 'weak' ? [] : ranked.filter(result =>
    result.confidence === confidence && (!query.trim() || tier(result.score) === tier(best.score)));
  return {ranked, commands: accepted.map(result => result.command), confidence,
    shouldResolve: Boolean(query.trim()) && !accepted.length};
}
