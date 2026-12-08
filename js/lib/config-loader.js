/**
 * Loads a persona: its JS config plus the three JSON files it points to.
 * With ?draft=1 the editor's unsaved draft (localStorage) overrides the JSON,
 * so changes can be previewed in the real experience before exporting.
 */
export const draftKey = (slug) => `qween-persona:${slug}:draft`;

export async function loadPersona(slug = 'party-girl') {
  const { default: config } = await import(`../../config/${slug}.config.js`);
  const get = (url) => fetch(url, { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.json();
  });
  const [chapters, hotspots, products] = await Promise.all([
    get(config.files.chapters),
    get(config.files.hotspots),
    get(config.files.products),
  ]);
  const data = {
    config,
    chapters: chapters.chapters,
    hotspots: hotspots.hotspots,
    products: products.products,
  };

  if (new URLSearchParams(location.search).has('draft')) {
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey(slug)) || 'null');
      if (draft) {
        if (draft.chapters) data.chapters = draft.chapters;
        if (draft.hotspots) data.hotspots = draft.hotspots;
        if (draft.products) data.products = draft.products;
        if (draft.pacing) data.config = { ...config, pacing: draft.pacing };
        data.isDraft = true;
      }
    } catch { /* ignore a corrupt draft */ }
  }
  return data;
}
