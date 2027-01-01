export function agentResearch(command, result) {
  if (command === 'benchmark' && result.sites) {
    return { ...result, sites: result.sites.map(site => {
      if (!site.ok) return site;
      const { title, typography, colors, firstFold, patterns, copyingBoundary, finalUrl, ...summary } = site;
      if (finalUrl && finalUrl !== site.url) summary.finalUrl = finalUrl;
      if (site.engine?.startsWith('scrapling')) summary.cta = firstFold.primaryCtas[0];
      return summary;
    }) };
  }
  if (command !== 'references' || !result.mobbinAndGalleries) return result;

  const { brief, contemporaryGuardrail, liveScrapingStep, mobbinAndGalleries, localLibrary,
    interactionReferences, brandDesignSystems, uiLibraries, uiSkills, ...summary } = result;
  const { stackRule, catalogMatches, recommended, directory, inspiration, ...catalog } = uiLibraries;
  const matches = new Map();
  for (const { source, title, url, thumbPath, thumbExists } of localLibrary.entries) {
    const thumb = thumbExists ? thumbPath : null;
    const key = JSON.stringify([source, url || thumb || title]);
    if (matches.has(key)) continue;
    // Keep the whole title when it is the only locator.
    const label = (url || thumb) && title?.length > 100 ? title.slice(0, 100) + '…' : title;
    matches.set(key, { source, title: label, url, thumbPath: thumb, thumbExists });
  }
  const { queryTokens, ...library } = localLibrary;
  const { howToUse, queryTokens: tokens, ...interactions } = interactionReferences;
  const { rule, ...brands } = brandDesignSystems;
  return {
    ...summary,
    mobbin: mobbinAndGalleries.mobbinMcp.queries,
    galleries: mobbinAndGalleries.galleries.map(g => g.name),
    localLibrary: { ...library, entries: [...matches.values()] },
    interactionReferences: interactions,
    brandDesignSystems: { ...brands, entries: brands.entries.map(({ brand, file, sourceUrl }) => ({ brand, file, sourceUrl })) },
    uiSkills: uiSkills.map(({ slug, url }) => ({ slug, url })),
    uiLibraries: {
      ...catalog, recommended: recommended.map(r => r.name),
      inspiration: inspiration.slice(0, 4).map(({ name, url, type }) => ({ name, url, type })),
      catalogMatches: catalogMatches.map(({ name, url, type, plainHtmlUsable, license }) =>
        ({ name, url, type, plainHtmlUsable, license })),
    },
  };
}
