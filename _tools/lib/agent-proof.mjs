import { browserMeasurementFailures, computeReceiptSha256 } from './verify.mjs';
import { RASTER_WARNING } from './print-verify.mjs';

const empty = list => Array.isArray(list) && list.length === 0;
const clean = checks => checks?.failed === 0 && checks.passed === checks.checked &&
  Array.isArray(checks.controls) && checks.controls.length === checks.checked &&
  checks.controls.every(control => control?.ok === true);

// The caller supplies the receipt path only after a successful write or recheck.
export function agentProof(result, { command, receipt } = {}) {
  const rechecked = command === 'verify-receipt';
  const report = rechecked ? result?.receipt : result;
  // A file mismatch does not make the old, passing report evidence for the
  // current build. Keep every failure and mismatched hash, not a stale pass.
  if (rechecked && result.ok === false && result.failures?.length && empty(result.warnings) &&
      Array.isArray(result.checkedFiles) && report?.ok === true && result.failures.every(f =>
        f === 'Source file set changed.' || f.startsWith('New or changed file: '))) {
    const previous = agentProof(report, { command: report.kind ? 'verify-print' : 'verify', receipt });
    if (previous !== report) {
      // Include the old measurements for comparison without carrying a pass
      // or a current target into this failed recheck.
      const priorOnly = {};
      for (const key of ['mode', 'sha256Prefix', 'filesChecked', 'schemes', 'widths', 'interactions',
        'focusChecked', 'focusExpected', 'reducedMotionVisible', 'cssStrip320OverflowPx', 'maxOverflowPx']) {
        if (key in previous) priorOnly[key] = previous[key];
      }
      const matched = new Set(result.checkedFiles.filter(file => file.matched).map(file => file.path));
      return { ok: false, receipt, failures: result.failures, warnings: result.warnings, priorOnly,
        recorded: report.files.filter(file => !matched.has(file.path)),
        unmatched: result.checkedFiles.filter(file => !file.matched) };
    }
  }
  if (typeof receipt !== 'string' || !receipt.trim() || result?.ok !== true || report?.ok !== true ||
      report.warnings !== undefined || report.failures !== undefined ||
      !Array.isArray(report.files) || report.summary?.filesChecked !== report.files.length ||
      report.files.some(file => !file?.path || !file.sha256) ||
      typeof report.target !== 'string' || !report.target.trim() ||
      report.receiptSha256 !== computeReceiptSha256(report)) return result;
  const skipped = rechecked && report.mode === 'static' && result.warnings?.length === 1 &&
    result.warnings[0] === 'Browser verification skipped.';
  const rasterWarning = rechecked && report.kind === 'mira-print-receipt' && report.mode === 'raster' &&
    result.warnings?.length === 1 && result.warnings[0] === RASTER_WARNING;
  if (rechecked && (!empty(result.failures) || (!empty(result.warnings) && !skipped && !rasterWarning) || !Array.isArray(result.checkedFiles) ||
      result.checkedFiles.length !== report.files.length || !result.checkedFiles.every(f => f?.matched === true))) return result;

  const { mode, target, summary, browser, dimensions } = report;
  const proof = { ok: true, mode, target, filesChecked: report.files.length,
    receipt, sha256Prefix: report.receiptSha256.slice(0, 16), ...(rechecked && { rechecked }) };
  if (report.kind === 'mira-print-receipt') {
    if ((!rechecked && command !== 'verify-print') || !empty(report.findings) ||
        summary.errors !== 0 || summary.warnings !== 0 || !dimensions?.width || !dimensions.height) return result;
    if (mode === 'raster' && report.coldReadRequired?.length) {
      return { ...proof, dimensions, format: report.format, coldReadRequired: report.coldReadRequired,
        ...(rasterWarning && { warnings: result.warnings }) };
    }
    if (mode === 'html-print' && Array.isArray(report.requireText)) {
      return { ...proof, dimensions, requireText: report.requireText };
    }
    return result;
  }

  if ((!rechecked && command !== 'verify') || report.kind || report.findings !== undefined ||
      !empty(report.staticFindings) || !empty(report.copyFindings) ||
      (mode === 'rendered') !== (report.files.length === 0) ||
      summary.staticErrors !== 0 || summary.staticWarnings !== 0 || summary.copyErrors !== 0 || summary.copyWarnings !== 0 ||
      !browser || browser.browserStatus !== summary.browserStatus) return result;
  const { browserStatus, interactiveChecks, baselineSha256 } = browser;
  if (mode === 'static' && browserStatus === 'skipped' && (!rechecked || skipped) &&
      ['Static analysis only', 'skipBrowser option set'].includes(browser.reason) &&
      !browser.findings && !summary.browserErrors && !summary.browserWarnings) {
    return { ...proof, browserStatus, ...(skipped && { warnings: result.warnings }) };
  }
  if (!['full', 'rendered'].includes(mode) || browserStatus !== 'passed' ||
      summary.browserErrors !== 0 || summary.browserWarnings !== 0 || !empty(browser.findings) ||
      browser.cssStrip320OverflowPx !== 0 || browser.reducedMotionVisible !== true || !clean(interactiveChecks) ||
      browserMeasurementFailures(browser).length) return result;

  const schemes = Object.keys(browser.schemes ?? {});
  const widths = [320, 390, 768, 1440];
  const requested = browser.requestedScheme ?? 'both';
  if (!['both', 'light', 'dark'].includes(requested) ||
      schemes.join() !== (requested === 'both' ? 'light,dark' : requested)) return result;
  let interactions = 0, focusChecked = 0, focusExpected = 0;
  const ratios = { minTextRatio: null, minLargeTextRatio: null, minUiRatio: null, minFocusRatio: null };
  for (const scheme of schemes) {
    const views = browser.schemes[scheme];
    if (Object.keys(views ?? {}).join() !== widths.join()) return result;
    for (const width of widths) {
      const view = views[width];
      if (view?.width !== width || !empty(view.errors) || view.horizontalOverflowPx !== 0 ||
          !clean(view.interactiveChecks)) return result;
      for (const key of Object.keys(ratios)) {
        if (Number.isFinite(view[key])) ratios[key] = Math.min(ratios[key] ?? Infinity, view[key]);
      }
      interactions += view.interactiveChecks.checked;
      focusChecked += view.focusChecked;
      focusExpected += view.focusExpected;
    }
  }
  if (interactions !== interactiveChecks.checked) return result;
  return { ...proof, verifiedAt: report.verifiedAt, browserStatus, schemes, widths, interactions, focusChecked, focusExpected,
    reducedMotionVisible: browser.reducedMotionVisible, cssStrip320OverflowPx: browser.cssStrip320OverflowPx,
    maxOverflowPx: 0, ...ratios,
    ...(baselineSha256 && { baselineSha256 }) };
}
