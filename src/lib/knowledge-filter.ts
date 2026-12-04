const KNOWLEDGE_CATEGORIES = new Set(['concept', 'algorithm', 'protocol', 'model', 'struct', 'threat', 'defense']);

export function readKnowledgeCategory(search: string) {
  const value = new URLSearchParams(search).get('category')?.trim() ?? '';
  return KNOWLEDGE_CATEGORIES.has(value) ? value : '';
}
export function matchesKnowledgeCategory(categories: readonly string[], category: string) {
  return !category || categories.includes(category);
}
export function writeKnowledgeCategory(href: string, category: string) {
  const url = new URL(href);
  url.searchParams.delete('tag');
  url.searchParams.delete('category');
  if (category) url.searchParams.set('category', category);
  return `${url.pathname}${url.search}${url.hash}`;
}

// Preserve exact labels, including unknown URL labels (which match no entry).
export function readKnowledgeFilter(search: string) {
  return new Set(new URLSearchParams(search).getAll('tag').flatMap((value) => value.split(',')).filter(Boolean));
}
export function matchesKnowledgeTags(tags: readonly string[], selected: ReadonlySet<string>) {
  return [...selected].every((name) => tags.includes(name));
}
export function writeKnowledgeFilter(href: string, selected: ReadonlySet<string>) {
  const url = new URL(href);
  url.searchParams.delete('tag');
  if (selected.size) url.searchParams.set('tag', [...selected].join(','));
  return `${url.pathname}${url.search}${url.hash}`;
}
