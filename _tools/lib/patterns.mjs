/** Self-contained for page.evaluate. Signals for human review, never authorship claims. */
export function detectPatterns() {
  const findings = [];
  const visible = el => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const report = (el, rule, detail, fix) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    findings.push({ rule, detail, fix, x: left + scrollX, y: top + scrollY, width, height });
  };
  const headings = 'h1,h2,h3,[role="heading"]';
  for (const heading of document.querySelectorAll(headings)) {
    if (!visible(heading) || !heading.innerText.trim()) continue;
    const style = getComputedStyle(heading);
    if (['hidden', 'clip'].includes(style.overflowX) && heading.scrollWidth > heading.clientWidth + 1) {
      report(heading, 'clipped_heading',
        'Heading exceeds its clipped box by ' + (heading.scrollWidth - heading.clientWidth) + 'px.',
        'Allow wrapping or reduce the type size until the complete heading fits.');
    }
    if ([heading, ...heading.querySelectorAll('span,em,strong')].some(el => {
      const s = getComputedStyle(el);
      return visible(el) && s.backgroundClip === 'text' && s.backgroundImage.includes('gradient(');
    })) {
      report(heading, 'gradient_heading', 'A gradient fills the heading text.',
        'Check readability at the lightest stop and compare a solid brand colour.');
    }
  }

  const groups = new Set();
  const vague = new Map();
  for (const el of document.querySelectorAll('a[href],button,[role="button"],span,small,article,section,div,li')) {
    if (el.matches('a[href]') && visible(el)) {
      const label = (el.ariaLabel || el.innerText).trim().toLowerCase();
      if (/^(learn more|read more|click here|see more)$/.test(label) && !el.hasAttribute('aria-labelledby')) {
        if (!vague.has(label)) vague.set(label, new Map());
        vague.get(label).set(el.href, el);
      }
    }
    if (el.parentElement?.childElementCount >= 3) groups.add(el.parentElement);
  }
  for (const [label, links] of vague) {
    if (links.size >= 3) report(links.values().next().value, 'vague_link_labels',
      '“' + label + '” leads to ' + links.size + ' different destinations.',
      'Name each destination in the link so people can distinguish them out of context.');
  }

  for (const group of groups) {
    if (group.closest('nav,footer,[role="navigation"],[role="toolbar"],[role="group"],[role="tablist"]')) continue;
    const actions = new Map();
    let badges = 0, cards = 0;
    for (const el of group.children) {
      if (!el.matches('a[href],button:enabled,[role="button"],span,small,article,div,li,section') || !visible(el)) continue;
      const s = getComputedStyle(el);
      const filled = s.backgroundColor !== 'rgba(0, 0, 0, 0)';
      const outlined = parseFloat(s.borderTopWidth) > 0;
      if (el.matches('a[href],button:enabled,[role="button"]') && filled && parseFloat(s.paddingLeft) >= 10) {
        actions.set(s.backgroundColor, (actions.get(s.backgroundColor) || 0) + 1);
      }
      if (!filled && !outlined) continue;
      if (el.matches('small,span') && !el.closest('a,button,label') && !el.querySelector('a,button,input')
          && el.innerText.trim() && el.offsetHeight <= 40 && parseFloat(s.borderTopLeftRadius) >= el.offsetHeight / 2) badges++;
      if (el.matches('article,div,li,section') && el.querySelector(':scope > :is(h2,h3,h4)') && el.querySelector(':scope > p')
          && [...el.querySelectorAll('svg,img')].some(visible) && parseFloat(s.borderTopLeftRadius) >= 8 && parseFloat(s.paddingLeft) >= 12) cards++;
    }
    const count = Math.max(0, ...actions.values());
    if (count >= 3) report(group, 'competing_actions', count + ' adjacent actions share the same filled style.',
      'Identify the primary task and lower the emphasis of secondary actions.');
    if (badges >= 4) report(group, 'badge_cluster', badges + ' noninteractive labels use pill shapes.',
      'Keep the most informative label and try plain text for supporting details.');
    if (cards >= 3) report(group, 'repeated_feature_cards', cards + ' rounded panels repeat an image, heading and paragraph.',
      'Check whether equal emphasis helps comparison. Otherwise lead with the most useful feature.');
  }
  return findings;
}
