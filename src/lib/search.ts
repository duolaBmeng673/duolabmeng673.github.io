import type { KnowledgeCategory } from './knowledge-tags';
export type SearchRecord = {
  title: string; shortTitle: string | null; subtitle: string | null; description: string;
  category: string; subcategory: string; series: string; tags: string[]; date: string; href: string; searchText: string; body: string;
  knowledgeTags?: { name: string; category: KnowledgeCategory }[];
};
const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase();
const termsOf = (query: string) => [...new Set(normalize(query).trim().split(/\s+/).filter(Boolean))];

function getRecordTags(record: SearchRecord) {
  const knowledgeTags = [...new Set((record.knowledgeTags ?? []).map((tag) => normalize(tag.name).trim()).filter(Boolean))];
  const frontmatterTags = [...new Set((record.tags ?? []).map((tag) => normalize(tag).trim()).filter(Boolean))];
  const allTags = [...new Set([...knowledgeTags, ...frontmatterTags])];
  return { knowledgeTags, allTags };
}

function tagPriorityScore(record: SearchRecord, normalizedQuery: string, terms: string[]) {
  const { knowledgeTags, allTags } = getRecordTags(record);
  if (!allTags.length) return 0;

  if (allTags.some((tag) => tag === normalizedQuery)) {
    return 100000 + (knowledgeTags.some((tag) => tag === normalizedQuery) ? 5000 : 0);
  }
  if (allTags.some((tag) => tag.includes(normalizedQuery))) {
    return 60000 + (knowledgeTags.some((tag) => tag.includes(normalizedQuery)) ? 3000 : 0);
  }
  if (allTags.some((tag) => terms.every((term) => tag.includes(term)))) {
    return 45000 + (knowledgeTags.some((tag) => terms.every((term) => tag.includes(term))) ? 2500 : 0);
  }
  if (terms.every((term) => allTags.some((tag) => tag.includes(term)))) {
    return 30000 + (terms.every((term) => knowledgeTags.some((tag) => tag.includes(term))) ? 2000 : 0);
  }

  let partial = 0;
  for (const term of terms) {
    if (allTags.some((tag) => tag === term)) {
      partial += 12000 + (knowledgeTags.some((tag) => tag === term) ? 1000 : 0);
    } else if (allTags.some((tag) => tag.includes(term))) {
      partial += 7000 + (knowledgeTags.some((tag) => tag.includes(term)) ? 500 : 0);
    }
  }
  return partial;
}

export function matchesQuery(record: SearchRecord, query: string) {
  const { allTags } = getRecordTags(record);
  const text = normalize(`${record.searchText} ${allTags.join(' ')} ${record.body ?? ''}`);
  return termsOf(query).every((term) => text.includes(term));
}

export function searchScore(record: SearchRecord, query: string) {
  const normalizedQuery = normalize(query).trim();
  const terms = termsOf(query);
  if (!terms.length) return 0;
  if (!matchesQuery(record, query)) return -1;
  const title = normalize([record.title, record.shortTitle, record.subtitle].filter(Boolean).join(' '));
  const taxonomy = normalize([record.category, record.subcategory, record.series].join(' '));
  const description = normalize(record.description);
  let score = tagPriorityScore(record, normalizedQuery, terms);
  if (normalize(record.title) === normalizedQuery) score += 500;
  if (title.includes(normalizedQuery)) score += 150;
  for (const term of terms) score += title.includes(term) ? 100 : taxonomy.includes(term) ? 40 : description.includes(term) ? 20 : 2;
  return score;
}

export function searchSnippet(record: SearchRecord, query: string) {
  const body = record.body ?? '';
  const offsets = termsOf(query).map((term) => normalize(body).indexOf(term)).filter((i) => i >= 0);
  if (!offsets.length) return record.description;
  const start = Math.max(0, Math.min(...offsets) - 35);
  return `${start ? '…' : ''}${body.slice(start, start + 150)}${start + 150 < body.length ? '…' : ''}`;
}

export function rankSearch<T extends SearchRecord>(records: T[], query: string) {
  return records.map((record) => ({ record, score: searchScore(record, query) }))
    .filter(({ score }) => score >= 0)
    .sort((a, b) => b.score - a.score || b.record.date.localeCompare(a.record.date) || a.record.href.localeCompare(b.record.href))
    .map(({ record }) => record);
}

let pending: Promise<SearchRecord[]> | undefined;
export function loadSearchIndex() {
  pending ??= fetch('/search-index.json').then(async (response) => {
    if (!response.ok) throw new Error('Search index unavailable');
    return await response.json() as SearchRecord[];
  }).catch((error) => { pending = undefined; throw error; });
  return pending;
}
