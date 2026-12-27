import type { Collection, Editorial, Member } from './organization';

type Candidate = { id: string; title: string; format: string; filename?: string; folder?: string; metadata?: Editorial };
type SuggestionSource = 'metadata' | 'filename' | 'folder';
type Evidence = { name: string; issue: string; signature: string; source: SuggestionSource };
export type SeriesSuggestion = { title: string; signature: string; members: Member[]; id?: string; source: SuggestionSource };

export function editorialSearch(value: string) {
  return value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const numbered = /^(.*?)[\s_.–—-]*(?:#\s*|(?:issue|edi[cç][aã]o|cap[ií]tulo|chapter|ch\.?|vol\.?|volume|tomo)[\s_.#-]+)(\d+(?:[.,]\d+)?)(?:\s*[-–—:]\s*.+)?$/iu;
// "Guerra Secreta 001", "Guerras Secretas 03 de 09": o número final basta porque a sugestão exige duas edições com o mesmo nome.
const trailing = /^(.*?\p{L}.*?)[\s_.–—-]+(\d{1,3})(?:\s*(?:de|of)\s*\d{1,3})?$/iu;
const scanNotes = /(?:\s*(?:\([^()]*\)|\[[^[\]]*\]))+$/u;
const sequenceNumber = /^\d+(?:[.,]\d+)?$/;
const special = /^(.*?)[\s_.–—-]+((?:anual|annual|especial|special|extra)(?:\s*#?\s*\d+)?)$/iu;

export function seriesEvidence(candidate: Candidate): Evidence | undefined {
  const metadata = candidate.metadata;
  const filename = candidate.filename?.replace(/\.(?:pdf|epub|cbr|cbz)$/i, '') || candidate.title;
  const pleasant = filename.replaceAll('_', ' ').replace(scanNotes, '').trim() || filename;
  const parsed = pleasant.match(numbered) ?? candidate.title.match(numbered) ?? pleasant.match(special) ?? pleasant.match(trailing);
  const bare = pleasant.match(/^(\d+(?:[.,]\d+)?)(?:\s+[-–—]\s+.+)?$/);
  if (metadata?.series && parsed?.[1] && editorialSearch(metadata.series) !== editorialSearch(parsed[1])) return;
  if (!metadata?.series && !parsed && bare && metadata?.title && editorialSearch(metadata.title) !== editorialSearch(pleasant)
    && !editorialSearch(metadata.title).startsWith(editorialSearch(candidate.folder ?? '') + ' ')) return;
  const name = metadata?.series?.trim() || parsed?.[1].trim().replace(/[\s._-]+$/, '') || (bare && candidate.folder?.trim());
  const issue = metadata?.issue?.trim() || parsed?.[2] || bare?.[1];
  if (!name || !issue || (!sequenceNumber.test(issue) && !special.test('série ' + issue))) return;
  const source = metadata?.series && metadata.issue ? 'metadata' : parsed ? 'filename' : 'folder';
  const formatFamily = candidate.format.toLowerCase() === 'epub' ? 'epub' : 'fixed';
  const signature = [editorialSearch(name), editorialSearch(metadata?.run ?? ''),
    editorialSearch(metadata?.language ?? ''), formatFamily].join('|');
  return { name, issue, signature, source };
}

const issueValue = (issue: string) => Number(issue.replace(',', '.'));
const issueIdentity = (issue: string) => sequenceNumber.test(issue) ? '#' + issueValue(issue) : editorialSearch(issue);
export function compareIssues(a: string, b: string) {
  if (sequenceNumber.test(a) && sequenceNumber.test(b)) return issueValue(a) - issueValue(b);
  if (sequenceNumber.test(a)) return -1;
  if (sequenceNumber.test(b)) return 1;
  return a.localeCompare(b, 'pt-BR', { numeric: true, sensitivity: 'base' });
}

export function suggestSeries(candidates: Candidate[], groups: Collection[], imported?: ReadonlySet<string>): SeriesSuggestion[] {
  const series = groups.filter(({ kind }) => kind === 'series');
  const assigned = new Set(series.flatMap(({ members }) => members.map(({ work }) => work)));
  const evidenceById = new Map(candidates.flatMap((candidate) => {
    const evidence = seriesEvidence(candidate);
    return evidence ? [[candidate.id, evidence] as const] : [];
  }));
  const byKey = new Map<string, { evidence: Evidence; work: string; publisher: string }[]>();
  for (const candidate of candidates) {
    const evidence = evidenceById.get(candidate.id);
    if (!evidence || assigned.has(candidate.id)) continue;
    const items = byKey.get(evidence.signature) ?? [];
    items.push({ evidence, work: candidate.id, publisher: editorialSearch(candidate.metadata?.publisher ?? '') });
    byKey.set(evidence.signature, items);
  }
  const result: SeriesSuggestion[] = [];
  for (const [signature, items] of byKey) {
    if (imported && !items.some(({ work }) => imported.has(work))) continue;
    const matches = series.filter((group) => {
      if (group.signature && group.signature !== signature) return false;
      const known = group.members.flatMap(({ work }) => {
        const evidence = evidenceById.get(work);
        return evidence ? [evidence.signature] : [];
      });
      return known.length > 0 && known.every((key) => key === signature);
    });
    if (matches.length > 1) continue;
    const existing = matches[0];
    const issueNumbers = new Set((existing?.members ?? []).flatMap(({ work, issue }) => {
      const known = issue ?? evidenceById.get(work)?.issue;
      return known ? [issueIdentity(known)] : [];
    }));
    const counts = new Map<string, number>();
    for (const { evidence } of items) {
      const value = issueIdentity(evidence.issue);
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    const publishers = new Set([editorialSearch(existing?.publisher ?? ''), ...items.map(({ publisher }) => publisher)].filter(Boolean));
    if (publishers.size > 1 || (!existing && [...counts.values()].some((count) => count > 1))) continue;
    const members = items.filter(({ evidence }) => {
      const number = issueIdentity(evidence.issue);
      return counts.get(number) === 1 && !issueNumbers.has(number);
    }).sort((a, b) => compareIssues(a.evidence.issue, b.evidence.issue));
    if ((!existing && members.length < 2) || (existing && members.length === 0)) continue;
    result.push({ id: existing?.id, title: existing?.title ?? members[0].evidence.name, signature,
      source: members.every(({ evidence }) => evidence.source === 'metadata') ? 'metadata'
        : members.some(({ evidence }) => evidence.source === 'folder') ? 'folder' : 'filename',
      members: members.map(({ work, evidence }) => ({ work, issue: evidence.issue })) });
  }
  return result;
}
