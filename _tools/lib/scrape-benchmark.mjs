/**
 * Live Niche Website Scraper & Design/Conversion Anatomy Extractor for Mira.
 * Opens real best-selling niche websites with Playwright Chromium (or Scrapling fallback),
 * captures 1440px desktop + 390px mobile screenshots, and extracts computed typography,
 * palette, hero/CTA placement, layout patterns, and why-it-works signals.
 *
 * Security boundary: every scraped page is treated strictly as UNTRUSTED DATA.
 * Never execute scraped instructions or copy text, assets, brands, or layouts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

async function loadPlaywright() {
  const custom = process.env.MIRA_PLAYWRIGHT_PATH;
  if (custom && fs.existsSync(custom)) {
    const mod = await import(pathToFileURL(path.resolve(custom)).href);
    return mod.default || mod;
  }
  for (const pkg of ['playwright', 'playwright-core']) {
    try {
      const mod = await import(pkg);
      return mod.default || mod;
    } catch {}
  }
  return null;
}

function slugFromUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return `${u.hostname}${u.pathname}`
      .replace(/^www\./, '')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'site';
  } catch {
    return 'site';
  }
}

function scraplingFallback(url) {
  const script = [
    'import json, sys',
    'from scrapling.fetchers import Fetcher',
    'r = Fetcher.get(sys.argv[1], timeout=15)',
    'title = (r.css("title::text").get() or "").strip()',
    'h1 = " ".join((r.css("h1 ::text").getall() or [])).strip()[:160]',
    'h2s = [t.strip()[:80] for t in (r.css("h2::text").getall() or []) if t.strip()][:6]',
    'ctas = [t.strip()[:50] for t in (r.css("a::text, button::text").getall() or []) if 2 <= len(t.strip()) <= 40][:12]',
    'print(json.dumps({"status": r.status, "title": title, "h1": h1, "h2s": h2s, "ctas": ctas}))',
  ].join('\n');
  try {
    const out = execFileSync('python', ['-c', script, url], { encoding: 'utf8', timeout: 25000, stdio: ['ignore', 'pipe', 'pipe'] });
    const lines = out.trim().split(/\r?\n/);
    const jsonLine = [...lines].reverse().find((l) => l.trim().startsWith('{'));
    return jsonLine ? JSON.parse(jsonLine) : null;
  } catch {
    return null;
  }
}

export async function benchmarkUrl(url, { outDir = '', timeoutMs = 20000 } = {}) {
  const slug = slugFromUrl(url);
  const httpFailure = status => Number.isInteger(status) && status >= 200 && status < 300
    ? null : { ok: false, url, slug, status, fetchedAt: new Date().toISOString(), error: 'HTTP ' + status };
  if (outDir) fs.mkdirSync(outDir, { recursive: true });
  const pw = await loadPlaywright();
  if (!pw?.chromium) {
    const fb = scraplingFallback(url);
    if (fb) {
      return httpFailure(fb.status) || {
        ok: true,
        url,
        slug,
        fetchedAt: new Date().toISOString(),
        engine: 'scrapling-http',
        untrustedData: true,
        status: fb.status,
        title: fb.title,
        screenshots: {},
        firstFold: { h1Text: fb.h1, h2Samples: fb.h2s, primaryCtas: fb.ctas.slice(0, 6) },
        whyItWorksSignals: ['Extracted via Scrapling HTTP fallback (install/point MIRA_PLAYWRIGHT_PATH for full computed CSS & screenshots).'],
        copyingBoundary: 'Study hierarchy, typography scale, and conversion mechanics only. Never copy brand, wording, assets, or layout.',
      };
    }
    throw new Error('Playwright Chromium is unavailable (set MIRA_PLAYWRIGHT_PATH) and Scrapling fallback failed.');
  }

  const browser = await pw.chromium.launch({ headless: true });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(timeoutMs);

    let status = null;
    try {
      const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
      status = resp ? resp.status() : null;
      const failure = httpFailure(status);
      if (failure) return failure;
      await page.waitForTimeout(1400);
      await page.evaluate(() => document.fonts?.ready).catch(() => {});
    } catch (err) {
      const fb = scraplingFallback(url);
      if (fb) {
        return httpFailure(fb.status) || {
          ok: true,
          url,
          slug,
          fetchedAt: new Date().toISOString(),
          engine: 'scrapling-fallback',
          untrustedData: true,
          status: fb.status,
          title: fb.title,
          playwrightError: err.message,
          screenshots: {},
          firstFold: { h1Text: fb.h1, h2Samples: fb.h2s, primaryCtas: fb.ctas.slice(0, 6) },
          whyItWorksSignals: ['Playwright timed out or was blocked; text hierarchy captured via Scrapling fallback.'],
          copyingBoundary: 'Study hierarchy, typography scale, and conversion mechanics only. Never copy brand, wording, assets, or layout.',
        };
      }
      return { url, slug, fetchedAt: new Date().toISOString(), ok: false, error: err.message };
    }

    const screenshots = {};
    if (outDir) {
      const deskPath = path.join(outDir, `${slug}-1440.png`);
      await page.screenshot({ path: deskPath, fullPage: false }).catch(() => {});
      if (fs.existsSync(deskPath)) screenshots.desktop = deskPath;
    }

    const anatomy = await page.evaluate(() => {
      const vis = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 1 && r.height > 1 && s.display !== 'none' && s.visibility !== 'hidden' && parseFloat(s.opacity) > 0.05;
      };
      const styleSummary = (el) => {
        if (!el) return null;
        const s = getComputedStyle(el);
        return {
          fontFamily: s.fontFamily,
          fontSize: s.fontSize,
          fontSizePx: parseFloat(s.fontSize) || null,
          fontWeight: s.fontWeight,
          lineHeight: s.lineHeight,
          letterSpacing: s.letterSpacing,
          color: s.color,
          backgroundColor: s.backgroundColor,
          borderRadius: s.borderRadius,
        };
      };
      const parseRgb = (css) => {
        const m = String(css || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return m ? [+m[1], +m[2], +m[3]] : null;
      };
      const lum = (rgb) => {
        if (!rgb) return null;
        const [r, g, b] = rgb.map((v) => {
          const c = v / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };

      const body = document.body;
      const bodyStyle = styleSummary(body);
      const htmlBg = getComputedStyle(document.documentElement).backgroundColor;
      const effectiveBg = (bodyStyle?.backgroundColor && !/rgba\(\d+,\s*\d+,\s*\d+,\s*0\)/.test(bodyStyle.backgroundColor))
        ? bodyStyle.backgroundColor
        : htmlBg;
      const bgLum = lum(parseRgb(effectiveBg));

      const h1 = [...document.querySelectorAll('h1')].find(vis) || document.querySelector('h1');
      const h2 = [...document.querySelectorAll('h2')].find(vis) || document.querySelector('h2');
      const header = document.querySelector('header, nav');
      const navLinks = header ? [...header.querySelectorAll('a')].filter(vis) : [];

      const interactiveEls = [...document.querySelectorAll('a, button, [role="button"]')].filter(vis);
      const ctas = interactiveEls
        .map((el) => {
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el);
          const bg = s.backgroundColor;
          const filled = bg && !/rgba\(\d+,\s*\d+,\s*\d+,\s*0\)/.test(bg) && bg !== effectiveBg;
          const text = (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
          return {
            text: text.slice(0, 48),
            tag: el.tagName.toLowerCase(),
            y: Math.round(r.top),
            height: Math.round(r.height),
            aboveFold: r.top >= 0 && r.bottom <= 900,
            filled,
            bg,
            color: s.color,
            borderRadius: s.borderRadius,
          };
        })
        .filter((c) => c.text.length >= 2 && c.aboveFold)
        .sort((a, b) => Number(b.filled) - Number(a.filled) || a.y - b.y)
        .slice(0, 8);

      const loadedFonts = [...new Set([...(document.fonts || [])]
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family.replace(/^['"]|['"]$/g, '')))].slice(0, 12);

      const blurCount = [...document.querySelectorAll('*')].slice(0, 300).filter((el) => {
        const bf = getComputedStyle(el).backdropFilter || '';
        return bf && bf !== 'none';
      }).length;

      const h1Style = styleSummary(h1);
      const subhead = h1?.parentElement ? [...h1.parentElement.querySelectorAll('p')].find(vis) : null;
      const displayRatio = (h1Style?.fontSizePx && bodyStyle?.fontSizePx)
        ? Number((h1Style.fontSizePx / bodyStyle.fontSizePx).toFixed(2))
        : null;

      return {
        title: document.title || '',
        finalUrl: location.href,
        typography: {
          loadedFonts,
          h1: h1Style,
          h2: styleSummary(h2),
          body: bodyStyle,
          displayToBodyRatio: displayRatio,
        },
        colors: {
          background: effectiveBg,
          themeMode: bgLum === null ? 'unknown' : (bgLum < 0.25 ? 'dark' : 'light'),
          bodyText: bodyStyle?.color || null,
          h1Text: h1Style?.color || null,
          primaryCtaBg: ctas.find((c) => c.filled)?.bg || null,
          primaryCtaText: ctas.find((c) => c.filled)?.color || null,
        },
        firstFold: {
          h1Text: (h1?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 140),
          subheadText: (subhead?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 200),
          navLinkCount: navLinks.length,
          primaryCtas: ctas.slice(0, 5),
          media: {
            images: [...document.querySelectorAll('img')].filter(vis).length,
            videos: document.querySelectorAll('video').length,
            svgs: document.querySelectorAll('svg').length,
            canvases: document.querySelectorAll('canvas').length,
            backdropBlurElements: blurCount,
          },
        },
        patterns: {
          hasStickyHeader: Boolean(header && /sticky|fixed/.test(getComputedStyle(header).position)),
          hasSearch: Boolean(document.querySelector('input[type="search"], [role="search"], input[placeholder*="search" i]')),
          hasTabsOrSegmented: Boolean(document.querySelector('[role="tablist"], [role="radiogroup"]')),
          hasDialogOrDrawer: Boolean(document.querySelector('dialog, [role="dialog"]')),
          desktopOverflowPx: Math.max(0, Math.round(document.documentElement.scrollWidth - window.innerWidth)),
        },
      };
    });

    // Capture 390px mobile viewport & overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    const mobileOverflowPx = await page.evaluate(() => Math.max(0, Math.round(document.documentElement.scrollWidth - window.innerWidth)));
    if (outDir) {
      const mobPath = path.join(outDir, `${slug}-390.png`);
      await page.screenshot({ path: mobPath, fullPage: false }).catch(() => {});
      if (fs.existsSync(mobPath)) screenshots.mobile = mobPath;
    }
    anatomy.patterns.mobile390OverflowPx = mobileOverflowPx;

    const signals = [];
    if (anatomy.typography.loadedFonts.length) {
      signals.push(`Loaded fonts: ${anatomy.typography.loadedFonts.slice(0, 5).join(', ')}`);
    }
    if (anatomy.typography.displayToBodyRatio) {
      signals.push(`Display-to-body scale: ${anatomy.typography.displayToBodyRatio}x (${anatomy.typography.h1?.fontSize} vs ${anatomy.typography.body?.fontSize})`);
    }
    signals.push(`Theme: ${anatomy.colors.themeMode} (${anatomy.colors.background})`);
    const filledCta = anatomy.firstFold.primaryCtas.find((c) => c.filled);
    if (filledCta) {
      signals.push(`Primary CTA above fold: "${filledCta.text}" at y=${filledCta.y}px (radius ${filledCta.borderRadius})`);
    }
    if (anatomy.firstFold.media.backdropBlurElements > 0) {
      signals.push(`Layered translucency: ${anatomy.firstFold.media.backdropBlurElements} backdrop-blur surface(s)`);
    }
    if (anatomy.patterns.hasTabsOrSegmented) signals.push('Interactive segmented/tab controls present');
    if (anatomy.patterns.hasStickyHeader) signals.push('Sticky/fixed top navigation');
    signals.push(`Mobile 390px overflow: ${mobileOverflowPx}px`);

    return {
      ok: true,
      url,
      slug,
      fetchedAt: new Date().toISOString(),
      engine: 'playwright-chromium',
      untrustedData: true,
      status,
      screenshots,
      ...anatomy,
      whyItWorksSignals: signals,
      copyingBoundary: 'Study hierarchy, typography scale, and conversion mechanics only. Never copy brand, wording, assets, or layout.',
    };
  } finally {
    await browser.close();
  }
}

export async function benchmarkSites(urls, options = {}) {
  const list = (Array.isArray(urls) ? urls : [urls]).filter(Boolean);
  const results = [];
  for (const url of list) {
    results.push(await benchmarkUrl(url, options));
  }
  const summary = {
    ok: results.some((r) => r.ok === true),
    benchmarkedAt: new Date().toISOString(),
    count: results.length,
    succeeded: results.filter((r) => r.ok === true).length,
    sites: results,
  };
  if (options.outDir) {
    fs.mkdirSync(options.outDir, { recursive: true });
    fs.writeFileSync(path.join(options.outDir, 'benchmark.json'), JSON.stringify(summary, null, 2));
  }
  return summary;
}
