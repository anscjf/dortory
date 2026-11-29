// Keep the support finder and official-evidence search on the same reviewed sources.
// This builds an in-memory corpus; the existing housing corpus remains untouched.
export function extendSupportKnowledge(base, catalog) {
  const sources = { ...base.sources };
  const chunks = base.chunks.filter((chunk) => !chunk.source.startsWith("support-"));
  for (const source of catalog.sources) {
    const id = `support-${source.id}`;
    sources[id] = {
      id, title: source.title, publisher: source.publisher,
      date: source.publishedAt || source.dateLabel || `게시일 미표기 · ${source.checkedAt} 확인`,
      url: source.url, kind: source.kind,
    };
    chunks.push({
      id: `${id}-summary`, source: id, locator: source.locator || "공식 안내 본문",
      title: source.title, text: source.summary.ko, vi: source.summary.vi,
      tags: ["서천 외국인 주민 지원 상담", source.tags || "", source.summary.en || ""].join(" "),
    });
  }
  return {
    ...base,
    as_of: [base.as_of, catalog.checkedAt].sort().at(-1),
    sources, chunks,
    counts: { ...base.counts, support_sources: catalog.sources.length },
  };
}
