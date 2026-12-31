// Run in Chromium so nested @layer/@supports blocks use the browser's CSS parser.
export function stripResponsiveRules(css) {
  function strip(sheet) {
    for (let i = sheet.cssRules.length - 1; i >= 0; i--) {
      const rule = sheet.cssRules[i];
      if (rule instanceof CSSMediaRule || rule instanceof CSSContainerRule) sheet.deleteRule(i);
      else if (rule.cssRules) strip(rule);
    }
  }
  if (typeof css === 'string') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    strip(sheet);
    return [...sheet.cssRules].map(rule => rule.cssText).join('\n');
  }
  const inaccessible = [];
  for (const sheet of document.styleSheets) {
    const media = sheet.media.mediaText.toLowerCase();
    if (media && media !== 'all' && media !== 'screen') sheet.disabled = true;
    if (sheet.disabled) continue;
    try { strip(sheet); } catch { inaccessible.push(sheet.href); }
  }
  return inaccessible;
}

// Keep the decoded pixels in the page instead of copying them back through Node.
export function screenshotPixels(page, shots) {
  return page.evaluateHandle(async images => {
    const canvas = document.createElementNS('http://www.w3.org/1999/xhtml', 'canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    async function decode(data) {
      // Decode in memory so a site's image policy cannot block our own screenshots.
      const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(data) : Uint8Array.from(atob(data), c => c.charCodeAt(0));
      const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);
      img.close();
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    const pixels = [];
    for (const image of images) pixels.push(image ? await decode(image) : null);
    const { width, height } = canvas;
    canvas.width = canvas.height = 1;
    return { pixels, width, height, decode };
  }, shots);
}

// Chromium supplies both the CSS color conversion and the pixels behind glyphs.
export async function inspectPage(page, touch, { auditOnly = false } = {}) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const shot = async color => (await page.screenshot({
    fullPage: true, animations: 'disabled', scale: 'css',
    style: '* { -webkit-text-fill-color:' + color + ' !important; text-shadow:none !important; transition:none !important }',
  })).toString('base64');
  const background = await shot('transparent');
  // Two masks keep white text on white detectable without sampling empty parts of the line.
  const black = await shot('black'), white = await shot('white');
  const shots = await screenshotPixels(page, [background, black, white]);
  const inspection = await page.evaluateHandle(({ shots, touch, auditOnly }) => {
    const { pixels: [bg, dark, light], width, height, decode } = shots;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    function rgba(css) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      return ctx.getImageData(0, 0, 1, 1).data;
    }
    const linear = c => c <= 10.31475 ? c / 3294.6 : ((c / 255 + .055) / 1.055) ** 2.4;
    const lum = (r,g,b) => .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b);
    const ratio = (a,b) => (Math.max(a,b) + .05) / (Math.min(a,b) + .05);
    const trunc = n => Number.isFinite(n) ? Math.floor(n * 100) / 100 : null;
    const offset = (x,y) => 4 * (Math.floor(y) * width + Math.floor(x));
    const annotations = [];
    const issues = [], headings = [], wiring = [];
    let body = Infinity, ui = Infinity, large = Infinity, samples = 0;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walker.nextNode()) {
      const node = walker.currentNode, el = node.parentElement;
      const text = node.textContent.trim().slice(0, 45);
      if (!text || !el.checkVisibility({ opacityProperty:true, visibilityProperty:true }) || el.closest('svg,option')) continue;
      const st = getComputedStyle(el), size = parseFloat(st.fontSize);
      // A transparent fill reveals the background artwork, not a solid text colour.
      if (auditOnly && st.backgroundClip === 'text') continue;
      const big = size >= 24 || (size >= 18.66 && Number(st.fontWeight) >= 700);
      const [r,g,b,a] = rgba(st.webkitTextFillColor || st.color);
      let alpha = a / 255;
      for (let parent = el; parent; parent = parent.parentElement) alpha *= Number(getComputedStyle(parent).opacity);
      let worst = Infinity, n = 0, sum = 0, square = 0, warmth = 0;
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        for (let y = Math.max(0, Math.floor(rect.top + scrollY)); y < Math.min(height, rect.bottom + scrollY); y++) {
          for (let x = Math.max(0, Math.floor(rect.left + scrollX)); x < Math.min(width, rect.right + scrollX); x++) {
            const i = offset(x,y);
            if (light[i] - dark[i] < 8) continue;
            const R = bg[i], G = bg[i+1], B = bg[i+2];
            const Y = lum(R,G,B);
            const fg = lum(R+(r-R)*alpha, G+(g-G)*alpha, B+(b-B)*alpha);
            worst = Math.min(worst, ratio(fg,Y));
            if (el.closest('h1')) {
              const f = t => t > 216/24389 ? Math.cbrt(t) : (24389/27*t+16)/116;
              const L = 116*f(Y)-16;
              sum += L;
              square += L*L;
              warmth += 200*(f(Y)-f((.01933*linear(R)+.119192*linear(G)+.950304*linear(B))/1.08883));
            }
            n++;
          }
        }
      }
      if (!n) continue;
      // L* spread is a review cue. A busy backdrop can pass the minimum ratio.
      const heading = el.closest('h1');
      const lightnessSD = heading ? Math.sqrt(Math.max(0, square/n-(sum/n)**2)) : 0;
      const busy = lightnessSD >= 20;
      if (auditOnly) {
        const rect = range.getBoundingClientRect();
        const bounds = { x: rect.x + scrollX, y: rect.y + scrollY, width: rect.width, height: rect.height };
        if (busy) annotations.push({ ...bounds, rule: 'busy_heading', detail: 'High background variation behind ' + text,
          fix: 'Check reading at actual size. Move the heading to a calmer area or add a solid backing.' });
        if (size < 12) annotations.push({ ...bounds, rule: 'tiny_text', detail: text + ' at ' + size + 'px',
          fix: 'Review readability and increase the text size where possible.' });
        const minimum = big ? 3 : 4.5;
        if (worst < minimum && !el.closest(':disabled,[aria-disabled="true"]')) annotations.push({ ...bounds, rule: 'wcag_contrast_failure',
          detail: text + ' at ' + trunc(worst) + ':1', fix: 'Increase contrast to at least ' + minimum + ':1.' });
        continue;
      }
      samples += n;
      if (heading) headings.push({ text, lightnessSD, meanLabB: warmth/n });
      if (busy) issues.push(['busy_heading', 'Check readability over the varied background behind ' + text, 'warn']);
      if (big) large = Math.min(large, worst);
      else body = Math.min(body, worst);
      if (worst < (big ? 3 : 4.5)) issues.push(['wcag_contrast_failure', text + ' at ' + trunc(worst) + ':1']);
    }
    if (auditOnly) {
      const box = el => {
        if (!el?.checkVisibility({ opacityProperty:true, visibilityProperty:true }) || el.closest('[inert]')) return;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 1 || rect.height <= 1) return;
        // checkVisibility still reports boxes outside a collapsed container.
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const { overflowX, overflowY } = getComputedStyle(p);
          if (overflowX === 'visible' && overflowY === 'visible') continue;
          const clip = p.getBoundingClientRect();
          if (overflowX !== 'visible' && (!clip.width || rect.right <= clip.left || rect.left >= clip.right)) return;
          if (overflowY !== 'visible' && (!clip.height || rect.bottom <= clip.top || rect.top >= clip.bottom)) return;
        }
        return rect;
      };
      const note = (rect, rule, detail, fix) => annotations.push({ rule, detail, fix,
        x: rect.x + scrollX, y: rect.y + scrollY, width: rect.width, height: rect.height });

      // Index the preceding control within four pixels of its column's left edge.
      const columns = new Map();
      const textField = el => el && /^(text|email|tel|url|search|password|number|textarea)$/.test(el.type);
      for (const el of document.querySelectorAll('input,textarea,label[for]')) {
        const rect = box(el);
        if (!rect) continue;
        if (textField(el)) {
          const x = Math.round(rect.left), entry = { form:el.form, rect };
          for (let i = x - 4; i <= x + 4; i++) columns.set(i, entry);
          continue;
        }
        const field = el.control;
        if (!textField(field) || el.closest('form') !== field.form || !el.innerText.trim()) continue;
        const own = box(field);
        if (!own || Math.abs(own.left - rect.left) > 4) continue;
        const prev = columns.get(Math.round(own.left));
        if (!prev || prev.form !== field.form) continue;
        const overlap = Math.min(prev.rect.right, own.right) - Math.max(prev.rect.left, own.left);
        if (overlap < Math.min(prev.rect.width, own.width) / 2) continue;
        const above = rect.top - prev.rect.bottom, below = own.top - rect.bottom;
        if (above >= 0 && above <= 12 && below >= 16 && below - above >= 12)
          note(rect, 'label_proximity', `${el.innerText.trim().slice(0,45)} is ${Math.round(above)}px from the previous field and ${Math.round(below)}px from its own.`,
            'Move the label closer to its field and put more space between field groups.');
      }

      // Compare adjacent siblings only. A second visible action makes the match ambiguous.
      const cards = new Map();
      for (const el of document.querySelectorAll('button,a[href],[role="button"],[role="link"]')) {
        const card = el.closest('article,.card,[data-card]');
        if (!card) continue;
        const action = box(el);
        if (!action) continue;
        if (cards.has(card)) { cards.set(card, null); continue; }
        const slot = el.parentElement === card ? el : el.parentElement;
        if (slot.parentElement !== card) { cards.set(card, null); continue; }
        const content = slot.previousElementSibling, copy = box(content), shell = box(card);
        const caption = el.innerText?.trim();
        cards.set(card, null);
        if (!shell || !caption || !copy || copy.bottom > action.top || !content.innerText?.trim()) continue;
        cards.set(card, { shell, action, copy, caption, tag:el.tagName, slot:slot.tagName, content:content.tagName });
      }
      for (const [card, item] of cards) {
        const sibling = card.previousElementSibling, prev = cards.get(sibling);
        if (!item || !prev || card.tagName !== sibling.tagName || item.slot !== prev.slot ||
            item.tag !== prev.tag || item.content !== prev.content) continue;
        const peers = card.matches('.card,[data-card]') && sibling.matches('.card,[data-card]');
        if (!peers && card.className !== sibling.className) continue;
        if (item.caption !== prev.caption && !peers && !card.parentElement.matches('.card-row')) continue;
        const { shell, action, copy } = item;
        const drift = action.bottom - prev.action.bottom;
        if (Math.abs(drift) < 16 || Math.abs(shell.top - prev.shell.top) > 4 || Math.abs(shell.bottom - prev.shell.bottom) > 4 ||
            Math.abs(shell.width - prev.shell.width) > shell.width * .1 ||
            (shell.left < prev.shell.right && prev.shell.left < shell.right) ||
            Math.abs(action.height - prev.action.height) > 4 || Math.abs(action.width - prev.action.width) > 4 ||
            Math.abs((action.left - shell.left) - (prev.action.left - prev.shell.left)) > 4) continue;
        // Require the content height, not different padding or placement, to explain the offset.
        if (Math.abs(copy.top - prev.copy.top) <= 4 && Math.abs(copy.height - prev.copy.height - drift) <= 4)
          note(action, 'card_action_drift', `“${item.caption.slice(0,45)}” differs from the adjacent action by ${Math.round(Math.abs(drift))}px vertically.`,
            'If these cards are meant for comparison, use a column flex layout and set margin-top: auto on the action or its wrapper.');
      }
      return annotations;
    }
    if (!samples) issues.push(['contrast_unmeasured','No visible text sampled.']);
    const selector = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[tabindex]';
    const modal = document.querySelector('dialog:modal,[aria-modal=true]:not([hidden])');
    const pending = new Map(), radios = new Map(), roving = new Map();
    for (const group of (modal || document).querySelectorAll('[role=radiogroup]')) {
      const items = [...group.querySelectorAll('[role=radio]:not(:disabled,[aria-disabled=true])')];
      const stops = items.filter(el => el.tabIndex >= 0);
      if (items.length < 2) continue;
      if (stops.length !== 1 || items.some(el => el.getAttribute('aria-checked') !== String(el === stops[0]))) {
        issues.push(['focus_unreachable', 'Radio group requires one selected tab stop.']);
      } else {
        for (const item of items) roving.set(item, items);
      }
    }
    for (const el of (modal || document).querySelectorAll(selector)) {
      const rect = el.getBoundingClientRect(), st = getComputedStyle(el);
      if (!rect.width || !rect.height || !el.checkVisibility({ opacityProperty:true, visibilityProperty:true })) continue;
      const fullLabel = (el.getAttribute('aria-label') || el.textContent || el.name || el.tagName).trim().replace(/\s+/g, ' ');
      const label = fullLabel.slice(0, 45);
      const disabled = el.matches(':disabled') || !!el.closest('[inert],[aria-disabled="true" i]');
      wiring.push([el.localName, fullLabel, el.getAttribute('href') || el.type || '', disabled]);
      if (el.matches(':disabled') || el.closest('[inert]')) continue;
      if (el.tabIndex < 0 && (!el.matches('a[href],button,input,select,textarea,summary,[role=button],[role=link]') ||
          el.closest('[role=tablist],[role=grid],[role=toolbar],[role=menu]'))) continue;
      if (roving.has(el)) {
        if (el.tabIndex >= 0) pending.set(el, label);
      } else if (el.type === 'radio' && el.name) {
        const key = [...document.forms].indexOf(el.form) + ':' + el.name;
        if (!radios.has(key) || el.checked) {
          pending.delete(radios.get(key));
          radios.set(key, el);
          pending.set(el, label);
        }
      } else pending.set(el, label);
      if (el.matches('a') && st.display === 'inline' && el.closest('p,li')) continue;
      const size = Math.min(rect.width, rect.height);
      if (size < 24) issues.push(['wcag_target_size_minimum',label + ' below 24px']);
      else if (size < 44 && touch) issues.push(['touch_target_below_44px',label,'warn']);
      // Compare boundary and fill with the adjacent surface. Text-only buttons rely on their label.
      const x = rect.left + rect.width/2, y = rect.top;
      if (x < 0 || x >= width || y < 1 || y+rect.height >= height) continue;
      const pixel = dy => { const i = offset(x,y+dy); return lum(bg[i],bg[i+1],bg[i+2]); };
      const surface = pixel(-1);
      const edge = Math.max(...[0,1,2,3].map(d => ratio(surface,pixel(d))));
      if (edge >= 3 || el.matches('input:not([type=range],[type=checkbox],[type=radio],[type=file],[type=color]),textarea,select')) {
        ui = Math.min(ui, edge);
        if (edge < 3) issues.push(['wcag_contrast_failure',label + ' boundary at ' + trunc(edge) + ':1']);
      }
    }
    const seen = new Set();
    function focusState() {
      const el = document.activeElement;
      if (el === document.body || seen.has(el)) return null;
      seen.add(el);
      const { left, top, right, bottom } = el.getBoundingClientRect();
      const x = Math.max(0, Math.floor(left) - 10), y = Math.max(0, Math.floor(top) - 10);
      const clip = { x, y, width:Math.min(innerWidth, Math.ceil(right) + 10) - x,
        height:Math.min(innerHeight, Math.ceil(bottom) + 10) - y };
      const group = roving.get(el);
      const radio = group && { index: group.indexOf(el), count:group.length };
      return { label: pending.get(el), clip, radio, escaped: !!modal && !modal.contains(el) };
    }
    function selected(index) {
      const active = document.activeElement;
      const items = roving.get(active);
      return items?.[index] === active && items.every(el =>
        (el.tabIndex === 0) === (el === active) && el.getAttribute('aria-checked') === String(el === active));
    }
    // Compare the same pixels before and after blur. Static shadows or invisible outlines cannot count.
    async function focusRatio(focused, blurred) {
      const a = await decode(focused), b = await decode(blurred);
      let best = 1, changed = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (a[i] === b[i] && a[i+1] === b[i+1] && a[i+2] === b[i+2]) continue;
        const contrast = ratio(lum(a[i],a[i+1],a[i+2]), lum(b[i],b[i+1],b[i+2]));
        if (contrast >= 3) changed++;
        best = Math.max(best, contrast);
      }
      return changed >= 4 ? trunc(best) : 1;
    }
    return { focusState, focusRatio, pending, selected, report: {
      issues, wiring, headings, samples, minTextRatio:trunc(body), minLargeTextRatio:trunc(large),
      minUiRatio:trunc(ui), horizontalOverflowPx:Math.max(0,document.documentElement.scrollWidth-innerWidth),
      focusExpected:pending.size, focusChecked:0, minFocusRatio:null,
    } };
  }, { shots, touch, auditOnly }).finally(() => shots.dispose());
  if (auditOnly) {
    try { return await inspection.jsonValue(); }
    finally { await inspection.dispose(); }
  }
  const report = await inspection.evaluate(s => s.report);
  if (report.horizontalOverflowPx) report.issues.push(['viewport_horizontal_overflow', report.horizontalOverflowPx + 'px']);
  for (let i = 0; i <= report.wiring.length; i++) {
    await page.keyboard.press('Tab');
    const state = await inspection.evaluate(s => s.focusState());
    if (!state) break;
    if (state.escaped) report.issues.push(['focus_escaped_modal', 'Focus left the open dialog.']);
    if (state.label === undefined) continue;
    const { clip, label, radio } = state;
    if (clip.width <= 0 || clip.height <= 0) continue;
    if (radio) {
      const last = radio.index === radio.count - 1;
      await page.keyboard.press(last ? 'ArrowLeft' : 'ArrowRight');
      const moved = await inspection.evaluate((s, i) => s.selected(i), radio.index + (last ? -1 : 1));
      await page.keyboard.press(last ? 'ArrowRight' : 'ArrowLeft');
      if (!moved || !await inspection.evaluate((s, i) => s.selected(i), radio.index)) {
        report.issues.push(['focus_unreachable', label + ' radio arrows must move focus and selection.']);
      }
    }
    // An outline painting over adjacent text must not borrow the text's contrast.
    const capture = async () => (await page.screenshot({ clip, animations:'disabled', scale:'css',
      style:'* { -webkit-text-fill-color:transparent !important; text-shadow:none !important }',
    })).toString('base64');
    const focused = await capture();
    await inspection.evaluate(s => {
      s.pending.delete(document.activeElement);
      document.activeElement.blur();
    });
    const contrast = await inspection.evaluate((s, pair) => s.focusRatio(...pair), [focused, await capture()]);
    report.focusChecked++;
    report.minFocusRatio = Math.min(report.minFocusRatio ?? 21, contrast);
    if (contrast < 3) report.issues.push(['focus_invisible', label]);
  }
  const missed = await inspection.evaluate(s => [...s.pending.values()]);
  for (const label of missed) report.issues.push(['focus_unreachable', label]);
  await inspection.dispose();

  const interactive = await inspectInteractiveControls(page);
  report.media = interactive.media;
  for (const issue of interactive.issues) report.issues.push(issue);
  report.interactiveChecks = {
    checked: interactive.checked,
    passed: interactive.passed,
    failed: interactive.failed,
    controls: interactive.controls,
  };
  return report;
}

// Non-destructively activate tabs, ARIA radios, aria-pressed toggles, and <details>/<summary>
// to catch dead/no-op placebo controls while restoring initial page state.
export async function inspectInteractiveControls(page) {
  const handle = await page.evaluateHandle(async () => {
    const root = document.querySelector('dialog:modal,[aria-modal=true]:not([hidden])') || document;
    const initialUrl = location.href;
    const saved = {
      open: window.open,
      alert: window.alert,
      confirm: window.confirm,
      prompt: window.prompt,
    };
    window.open = () => null;
    window.alert = () => {};
    window.confirm = () => false;
    window.prompt = () => null;

    const blockSubmit = e => e.preventDefault();
    const blockExternalNav = e => {
      if (e.defaultPrevented) return;
      const link = e.target?.closest?.('a[href]');
      if (!link) return;
      const raw = (link.getAttribute('href') || '').trim();
      if (!raw || raw.startsWith('#')) return;
      e.preventDefault();
    };
    window.addEventListener('submit', blockSubmit, true);
    window.addEventListener('click', blockExternalNav, false);

    if (document.activeElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }

    const flush = () => new Promise(resolve => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      setTimeout(finish, 45);
      requestAnimationFrame(() => setTimeout(finish, 15));
    });

    function getLabel(el) {
      const ids = el.getAttribute('aria-labelledby');
      const fromIds = ids
        ? ids.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ').trim()
        : '';
      return (el.getAttribute('aria-label') || fromIds || el.textContent || el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('name') || el.id || el.localName)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 45) || el.localName;
    }

    function isTestable(el) {
      if (!el || el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true') return false;
      if (el.closest('[inert],[aria-hidden="true"]')) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    }

    // Keep URLs and data payloads in the page. Source numbers are local to this viewport.
    const sources = new Map(), broken = new Set();
    function imageFormat(src) {
      const format = /^data:/i.test(src)
        ? /^data:image\/(svg\+xml|jpe?g|png|gif|webp|avif|bmp|ico)(?=[;,])/i.exec(src)?.[1]
        : /\.(svg|jpe?g|png|gif|webp|avif|bmp|ico)$/i.exec(src.split(/[?#]/, 1)[0])?.[1];
      return format?.toLowerCase().replace('svg+xml', 'svg').replace(/^jpg$/, 'jpeg') || 'unknown';
    }

    async function visibleMedia() {
      const entries = new Map();
      for (const el of document.querySelectorAll('img, svg, canvas')) {
        if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        const { width, height } = el.getBoundingClientRect();
        if (!width || !height) continue;
        const item = { kind: el.localName, width: Math.round(width), height: Math.round(height) };
        if (el instanceof HTMLImageElement) {
          const { currentSrc, naturalWidth, naturalHeight, complete } = el;
          const src = currentSrc || el.src;
          if (src && !sources.has(src)) sources.set(src, sources.size + 1);
          Object.assign(item, { sourceId: sources.get(src) ?? null, format: imageFormat(src),
            naturalWidth, naturalHeight, complete, broken: false });
          // Empty slots, pending lazy loads and valid zero-size SVGs aren't broken images.
          if (currentSrc && complete && !naturalWidth) {
            try { await el.decode(); } catch {
              if (el.currentSrc === currentSrc && el.complete) {
                item.broken = true;
                broken.add(item.sourceId);
              }
            }
          }
        }
        const key = JSON.stringify(item);
        if (!entries.has(key)) entries.set(key, { ...item, count: 0 });
        entries.get(key).count++;
      }
      return entries;
    }
    const media = [...(await visibleMedia()).values()];

    const allDetails = [...root.querySelectorAll('details')];
    const allTabs = [...root.querySelectorAll('[role="tab"]')];
    const allRadios = [...root.querySelectorAll('[role="radio"]')];
    const allToggles = [...root.querySelectorAll('[aria-pressed]')];

    const claimed = new Set();
    const tasks = [];
    const groupMutated = new Map();
    let nextGroupId = 1;

    // 1. <details>/<summary>
    allDetails.forEach((details, index) => {
      const summary = details.querySelector(':scope > summary') || details;
      if (!isTestable(summary)) return;
      claimed.add(details);
      claimed.add(summary);
      tasks.push({
        kind: 'details',
        label: getLabel(summary),
        el: summary,
        details,
        selector: 'details',
        index,
        initialOpen: Boolean(details.open),
        groupId: null,
        isRestoreTarget: false,
      });
    });

    // 2. [role="tab"] grouped by tablist
    function enqueueComposite(list, kind, groupRole, stateAttr) {
      const groups = new Map();
      list.forEach((el, index) => {
        if (claimed.has(el) || !isTestable(el)) return;
        claimed.add(el);
        const container = el.closest(`[role="${groupRole}"]`) || Symbol(kind);
        if (!groups.has(container)) groups.set(container, []);
        groups.get(container).push({ el, index, container: container instanceof Element ? container : null });
      });

      for (const items of groups.values()) {
        const selected = items.filter(x => x.el.getAttribute(stateAttr) === 'true');
        if (items.length === 1 && selected.length === 1) {
          const ctrlId = items[0].el.getAttribute('aria-controls');
          const panel = ctrlId ? document.getElementById(ctrlId) : null;
          if (!ctrlId || (panel && panel.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) {
            continue;
          }
        }
        const groupId = nextGroupId++;
        groupMutated.set(groupId, false);
        const ordered = selected.length === 1 && items.length > 1
          ? [...items.filter(x => x !== selected[0]), { ...selected[0], isRestoreTarget: true }]
          : items.map(x => ({ ...x, isRestoreTarget: false }));
        for (const item of ordered) {
          tasks.push({
            kind,
            label: getLabel(item.el),
            el: item.el,
            selector: kind === 'tab' ? '[role="tab"]' : '[role="radio"]',
            index: item.index,
            container: item.container,
            stateAttr,
            groupId,
            isRestoreTarget: Boolean(item.isRestoreTarget),
          });
        }
      }
    }

    enqueueComposite(allTabs, 'tab', 'tablist', 'aria-selected');
    enqueueComposite(allRadios, 'radio', 'radiogroup', 'aria-checked');

    // 3. [aria-pressed] toggle buttons
    allToggles.forEach((el, index) => {
      if (claimed.has(el) || !isTestable(el)) return;
      claimed.add(el);
      tasks.push({
        kind: 'toggle',
        label: getLabel(el),
        el,
        selector: '[aria-pressed]',
        index,
        groupId: null,
        isRestoreTarget: false,
      });
    });

    // Fill fields before testing the form action. A search must affect results itself.
    const fields = 'input:not([type=hidden],[type=submit],[type=button],[type=reset],[type=file]), textarea, select';
    root.querySelectorAll(fields).forEach((el, index) => {
      if (claimed.has(el) || !isTestable(el) || el.readOnly) return;
      claimed.add(el);
      tasks.push({ kind: 'input', label: getLabel(el), el, selector: fields, index, groupId: null });
    });
    const buttons = 'button, [role="button"], input[type=submit], input[type=button], input[type=reset]';
    root.querySelectorAll(buttons).forEach((el, index) => {
      if (claimed.has(el) || !isTestable(el)) return;
      tasks.push({ kind: 'button', label: getLabel(el), el, selector: buttons, index, groupId: null });
    });

    function resolveEl(task) {
      if (task.kind === 'details') {
        const d = task.details?.isConnected ? task.details : root.querySelectorAll('details')[task.index];
        return d ? (d.querySelector(':scope > summary') || d) : null;
      }
      return task.el?.isConnected ? task.el : root.querySelectorAll(task.selector)[task.index] || null;
    }

    function resolveDetails(task) {
      return task.details?.isConnected ? task.details : root.querySelectorAll('details')[task.index] || null;
    }

    function isQueryControl(task) {
      return task.el.type === 'search' || task.el.role === 'searchbox' ||
        /\b(search|filter|sort)\b/i.test(task.label);
    }

    // Measure the controlled content, excluding notifications and the control's own feedback.
    function contentState(task, el) {
      const ids = task.el.getAttribute('aria-controls')?.trim();
      const results = 'li, tr, [role="row"], [role="listitem"], article, [data-result], .result, .row';
      const query = isQueryControl(task);
      const targets = ids ? ids.split(/\s+/).map(id => document.getElementById(id)).filter(Boolean)
        : task.kind === 'tab' ? [...root.querySelectorAll('[role="tabpanel"]')]
        : query && root.querySelector(results) ? [...root.querySelectorAll(results)] : [document.body];
      const parts = [];
      for (const target of targets) {
        for (const node of [target, ...target.querySelectorAll('*')]) {
          if (el?.contains(node) || node.closest('[role=status],[role=alert],.toast,#toast,[data-toast]') ||
              !node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
          const text = [...node.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.data.trim()).join('');
          if (text || node.matches('img, video, output, dialog, [role=tabpanel], svg, use')) {
            parts.push([node.localName, text, node.getAttribute('src'), node.getAttribute('href')]);
          }
        }
      }
      // A radio or pressed toggle can itself be the stored choice.
      if (!ids && !query && (task.kind === 'radio' || task.kind === 'toggle')) {
        parts.push(el?.getAttribute(task.stateAttr || 'aria-pressed'));
      }
      return JSON.stringify(parts);
    }

    function captureDetailsState(detailsEl, summaryEl) {
      if (!detailsEl) return null;
      const open = Boolean(detailsEl.open);
      const ariaExpanded = summaryEl?.getAttribute('aria-expanded') ?? '';
      let visDesc = 0;
      for (const n of detailsEl.querySelectorAll('*')) {
        if (summaryEl && (n === summaryEl || summaryEl.contains(n))) continue;
        if (n.checkVisibility({ opacityProperty: true, visibilityProperty: true })) visDesc++;
      }
      const sumText = (summaryEl?.innerText || '').replace(/\s+/g, ' ').trim();
      const fullText = (detailsEl.innerText || '').replace(/\s+/g, ' ').trim();
      const nonSummaryText = fullText.startsWith(sumText) ? fullText.slice(sumText.length).trim() : fullText;
      const range = document.createRange();
      const rects = [];
      for (const child of detailsEl.childNodes) {
        if (child === summaryEl) continue;
        range.selectNode(child);
        for (const r of range.getClientRects()) {
          if (r.width > 0.5 && r.height > 0.5) rects.push(`${Math.round(r.width)}x${Math.round(r.height)}`);
        }
      }
      return { open, ariaExpanded, visDesc, nonSummaryText, rectSig: rects.join(',') };
    }

    async function takeBaseline(task) {
      if (document.activeElement && document.activeElement !== document.body) {
        document.activeElement.blur();
      }
      const el = resolveEl(task);
      const detailsEl = task.kind === 'details' ? resolveDetails(task) : null;
      return {
        media: await visibleMedia(),
        content: contentState(task, el),
        details: detailsEl ? captureDetailsState(detailsEl, el) : null,
      };
    }

    function mediaDifference(a, b) {
      const changes = [];
      for (const [key, item] of a) {
        const count = item.count - (b.get(key)?.count ?? 0);
        if (count > 0) changes.push({ ...item, count });
      }
      return changes;
    }

    async function checkMutation(task, before) {
      const after = await visibleMedia();
      const added = mediaDifference(after, before.media), removed = mediaDifference(before.media, after);
      if (added.length || removed.length) task.mediaChanges = { added, removed };
      const el = resolveEl(task);
      if (task.kind === 'details') {
        const detailsEl = resolveDetails(task);
        const det = detailsEl ? captureDetailsState(detailsEl, el) : null;
        if (before.details && det && before.details.open !== det.open) {
          return det.visDesc !== before.details.visDesc ||
            det.nonSummaryText !== before.details.nonSummaryText ||
            det.rectSig !== before.details.rectSig;
        }
        return false;
      }
      return contentState(task, el) !== before.content;
    }

    async function exerciseField(task, el, before) {
      const choice = ['checkbox', 'radio'].includes(el.type);
      const initial = choice ? el.checked : el.value;
      if (choice) el.click();
      else {
        if (el.localName === 'select') {
          const option = [...el.options].find(o => !o.disabled && !o.selected);
          if (option) el.value = option.value;
        } else {
          const values = { email: 'test@example.test', number: '2', date: '2026-01-02', url: 'https://example.test' };
          el.value = values[el.type] || 'mira-no-match';
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await flush();
      const search = isQueryControl(task);
      const formField = !search && !el.hasAttribute('aria-controls') && el.form?.querySelector(':is(button, input)[type=submit], button:not([type])');
      if (!formField && !await checkMutation(task, before)) await new Promise(resolve => setTimeout(resolve, 350));
      const ok = await checkMutation(task, before) || Boolean(formField && initial !== (choice ? el.checked : el.value));
      if (search && !choice) {
        el.value = initial;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        await flush();
      }
      return { done: true, ok, kind: task.kind, label: task.label };
    }

    function dispatchPointerPress(el) {
      const opts = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, buttons: 1 };
      el.dispatchEvent(new PointerEvent('pointerdown', opts));
      el.dispatchEvent(new MouseEvent('mousedown', opts));
      el.dispatchEvent(new PointerEvent('pointerup', { ...opts, buttons: 0 }));
      el.dispatchEvent(new MouseEvent('mouseup', { ...opts, buttons: 0 }));
    }

    async function restoreAfterPointer(task, method) {
      if (task.kind === 'toggle') {
        const live = resolveEl(task);
        if (live && !live.matches(':disabled') && live.getAttribute('aria-disabled') !== 'true') {
          if (method === 'pointer') dispatchPointerPress(live);
          else live.click();
          await flush();
        }
      } else if (task.kind === 'details') {
        const det = resolveDetails(task);
        const sum = resolveEl(task);
        if (det && sum && Boolean(det.open) !== task.initialOpen) {
          sum.click();
          await flush();
        }
      }
      if (document.activeElement && document.activeElement !== document.body) {
        document.activeElement.blur();
      }
    }

    async function tryPointer(index) {
      const task = tasks[index];
      if (task.isRestoreTarget && !groupMutated.get(task.groupId)) {
        return { skipped: true };
      }
      const el = resolveEl(task);
      if (!el || !isTestable(el)) {
        return { skipped: true };
      }
      const before = await takeBaseline(task);
      task.before = before;
      if (task.kind === 'input') return exerciseField(task, el, before);

      el.click();
      await flush();
      if (await checkMutation(task, before)) {
        if (task.groupId !== null) groupMutated.set(task.groupId, true);
        await restoreAfterPointer(task, 'click');
        return { done: true, ok: true, kind: task.kind, label: task.label };
      }

      const live = resolveEl(task);
      if (live) {
        dispatchPointerPress(live);
        await flush();
        if (await checkMutation(task, before)) {
          if (task.groupId !== null) groupMutated.set(task.groupId, true);
          await restoreAfterPointer(task, 'pointer');
          return { done: true, ok: true, kind: task.kind, label: task.label };
        }
      }

      if (task.kind === 'tab' || task.kind === 'radio') {
        const scope = task.container?.isConnected ? task.container : root;
        const items = [...scope.querySelectorAll(task.selector)].filter(isTestable);
        const target = resolveEl(task);
        const targetIdx = items.indexOf(target);
        const active = items.find(x => x.getAttribute(task.stateAttr) === 'true') ||
          items.find(x => x.tabIndex >= 0) ||
          target;
        const activeIdx = items.indexOf(active);
        if (active) active.focus();
        const delta = targetIdx >= 0 && activeIdx >= 0 ? targetIdx - activeIdx : 0;
        const vertical = task.container?.getAttribute('aria-orientation') === 'vertical';
        const keys = delta > 0
          ? Array(delta).fill(vertical ? 'ArrowDown' : 'ArrowRight')
          : delta < 0
            ? Array(-delta).fill(vertical ? 'ArrowUp' : 'ArrowLeft')
            : ['Space'];
        const altKeys = delta > 0
          ? Array(delta).fill(vertical ? 'ArrowRight' : 'ArrowDown')
          : delta < 0
            ? Array(-delta).fill(vertical ? 'ArrowLeft' : 'ArrowUp')
            : ['Enter'];
        task.activeForAlt = active;
        return { done: false, keys, altKeys, kind: task.kind, label: task.label };
      }

      if (document.activeElement && document.activeElement !== document.body) {
        document.activeElement.blur();
      }
      return { done: true, ok: false, kind: task.kind, label: task.label };
    }

    async function checkAfterKeys(index, focusTargetForManual = false, refocusAlt = false) {
      const task = tasks[index];
      await flush();
      if (await checkMutation(task, task.before)) {
        if (task.groupId !== null) groupMutated.set(task.groupId, true);
        return { mutated: true, kind: task.kind, label: task.label };
      }
      if (focusTargetForManual) {
        const target = resolveEl(task);
        if (target) target.focus();
      } else if (refocusAlt && task.activeForAlt?.isConnected) {
        task.activeForAlt.focus();
      }
      return { mutated: false, kind: task.kind, label: task.label };
    }

    function cleanup() {
      window.removeEventListener('submit', blockSubmit, true);
      window.removeEventListener('click', blockExternalNav, false);
      window.open = saved.open;
      window.alert = saved.alert;
      window.confirm = saved.confirm;
      window.prompt = saved.prompt;
      if (location.href !== initialUrl && location.origin === new URL(initialUrl).origin) {
        try { history.replaceState(null, '', initialUrl); } catch {}
      }
      if (document.activeElement && document.activeElement !== document.body) {
        document.activeElement.blur();
      }
    }

    const evidence = () => ({ media, broken: [...broken], changes: tasks.filter(t => t.before).map(t => t.mediaChanges) });
    return { count: tasks.length, tryPointer, checkAfterKeys, cleanup, evidence };
  });

  const controls = [];
  const issues = [];
  let evidence;
  try {
    const count = await handle.evaluate(s => s.count);
    for (let i = 0; i < count; i++) {
      const step = await handle.evaluate((s, idx) => s.tryPointer(idx), i);
      if (step.skipped) continue;
      if (step.done) {
        controls.push({ kind: step.kind, label: step.label, ok: step.ok });
        if (!step.ok) {
          issues.push(['placebo_control', `${step.kind} "${step.label}" did not mutate visible DOM or ARIA state when activated.`]);
        }
        continue;
      }

      let passed = false;
      for (const k of step.keys) await page.keyboard.press(k);
      let kb = await handle.evaluate((s, idx) => s.checkAfterKeys(idx, true, false), i);
      if (kb.mutated) {
        passed = true;
      } else {
        for (const key of ['Space', 'Enter']) {
          await page.keyboard.press(key);
          kb = await handle.evaluate((s, [idx, refocus]) => s.checkAfterKeys(idx, false, refocus), [i, key === 'Enter']);
          if (kb.mutated) { passed = true; break; }
        }
        if (!passed && step.altKeys?.length) {
          for (const k of step.altKeys) await page.keyboard.press(k);
          kb = await handle.evaluate((s, idx) => s.checkAfterKeys(idx, false, false), i);
          if (kb.mutated) passed = true;
        }
      }

      controls.push({ kind: step.kind, label: step.label, ok: passed });
      if (!passed) {
        issues.push(['placebo_control', `${step.kind} "${step.label}" did not mutate visible DOM or ARIA state when activated.`]);
      }
    }
    evidence = await handle.evaluate(s => s.evidence());
    evidence.changes.forEach((changes, i) => {
      if (changes) controls[i].mediaChanges = changes;
    });
    for (const id of evidence.broken) issues.push(['broken_image', 'Visible image source ' + id + ' failed to decode.']);
  } finally {
    await handle.evaluate(s => s.cleanup()).catch(() => {});
    await handle.dispose();
  }

  const passed = controls.filter(c => c.ok).length;
  const failed = controls.length - passed;
  return { checked: controls.length, passed, failed, controls, issues, media: evidence.media };
}

