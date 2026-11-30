import type { Collection, Editorial, Member } from './organization';

type Candidate = { id: string; title: string; format: string; filename?: string; metadata?: Editorial };
type Evidence = { name: string; issue: string; signature: string; identity: string; source: 'metadata' | 'filename' };
export type SeriesSuggestion = { title: string; signature: string; members: Member[]; id?: string; source: 'metadata' | 'filename' };

export function editorialSearch(value: string) {
  return value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const numbered = /^(.*?)[\s_.–—-]*(?:#\s*|(?:issue|edi[cç][aã]o|cap[ií]tulo|chapter|ch\.?|vol\.?|volume|tomo)[\s_.#-]+)(\d+(?:[.,]\d+)?)(?:\s*[-–—:]\s*.+)?$/iu;
const sequenceNumber = /^\d+(?:[.,]\d+)?$/;

export function seriesEvidence(candidate: Candidate): Evidence | undefined {
  const metadata = candidate.metadata;
  const filename = candidate.filename?.replace(/\.(?:pdf|epub|cbr|cbz)$/i, '') || candidate.title;
  const parsed = filename.replaceAll('_', ' ').match(numbered) ?? candidate.title.match(numbered);
  const name = metadata?.series?.trim() || parsed?.[1].trim().replace(/[\s._-]+$/, '');
  const issue = metadata?.issue?.trim() || parsed?.[2];
  if (!name || !issue || !sequenceNumber.test(issue)) return;
  const identity = [editorialSearch(name), editorialSearch(metadata?.run ?? ''),
    editorialSearch(metadata?.language ?? '')].join('|');
  return { name, issue, identity, signature: identity, source: metadata?.series && metadata.issue ? 'metadata' : 'filename' };
}

const issueValue = (issue: string) => Number(issue.replace(',', '.'));
export function compareIssues(a: string, b: string) { return issueValue(a) - issueValue(b); }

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
    const matches = series.filter((group) => group.signature === signature ||
      (!group.signature && group.members.some(({ work }) => evidenceById.get(work)?.signature === signature)));
    if (matches.length > 1) continue;
    const existing = matches[0];
    const issueNumbers = new Set((existing?.members ?? []).flatMap(({ work, issue }) => {
      const known = issue ?? evidenceById.get(work)?.issue;
      return known && sequenceNumber.test(known) ? [issueValue(known)] : [];
    }));
    const counts = new Map<number, number>();
    for (const { evidence } of items) {
      const value = issueValue(evidence.issue);
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    const publishers = new Set([editorialSearch(existing?.publisher ?? ''), ...items.map(({ publisher }) => publisher)].filter(Boolean));
    if (publishers.size > 1) continue;
    const members = items.filter(({ evidence }) => {
      const number = issueValue(evidence.issue);
      return counts.get(number) === 1 && !issueNumbers.has(number);
    }).sort((a, b) => compareIssues(a.evidence.issue, b.evidence.issue));
    if (!existing && members.length < 2 || existing && members.length === 0) continue;
    result.push({ id: existing?.id, title: existing?.title ?? members[0].evidence.name, signature,
      source: members.every(({ evidence }) => evidence.source === 'metadata') ? 'metadata' : 'filename',
      members: members.map(({ work, evidence }) => ({ work, issue: evidence.issue })) });
  }
  return result;
}
