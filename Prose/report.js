// Build from a small set of typed facts. No free-form browser errors, page
// contents, storage dumps, request bodies, key fragments or user-specific paths.
function agentReport({saved, latest, failed, review, platform}) {
  const manifest = chrome.runtime.getManifest();
  const origin = chrome.runtime.getURL('');
  const engine = navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0] || 'unknown';
  const lines = [
    'Help me troubleshoot Prose for Gmail. Find the failing step, fix it and verify access without sending email or spending review credits.',
    'Generated (UTC): ' + new Date().toISOString(),
    'Source: https://github.com/guglielmofonda/prose-for-gmail (local build may differ)',
    'Extension: ' + manifest.version + ' (MV' + manifest.manifest_version + ') | ' + origin,
    'Engine: ' + engine + ' | Platform: ' + (platform ? platform.os + ' / ' + platform.arch : 'unknown'),
    'Browser brand and profile are not detected. Confirm the browser (Arc, Aside or Chrome) and active profile.',
    'Declared permissions: ' + manifest.permissions.join(', '),
    'Key in this profile: ' + (saved == null ? 'unknown' : saved ? 'present' : 'absent') + ' (value excluded)',
    'Browser reports online: ' + navigator.onLine + ' (connectivity hint only)',
    '',
    'Reproduce: open ' + origin + 'settings.html and click Try connection.',
    'Expected: settings.js → worker.js → ' + nativeHost + ' → GET https://api.slashy.com/v1/models → HTTP 200 with model prose.',
    'The check does not exercise a Gmail review (POST /v1/chat/completions), available credits or insertion.'
  ];
  function record(label, attempt) {
    if (!attempt) return;
    const {at, code, ms} = attempt;
    if (!Number.isSafeInteger(at) || at < 0 || at > 8640000000000000) return;
    if (typeof code !== 'string' || (code !== 'ok' && !problem(code))) return;
    const duration = Number.isSafeInteger(ms) ? ' (' + ms + ' ms)' : '';
    lines.push(label + ' at ' + new Date(at).toISOString() + duration + ': ' + code + ' — ' +
      (code === 'ok' ? 'Helper replied and Slashy listed Prose.' : problem(code)));
  }
  if (!latest) lines.push('No connection test run in this settings tab for the current key. Try connection first.');
  record('Latest check', latest);
  if (failed && failed !== latest) record('Previous failed check in this tab', failed);
  record('Last failed Gmail review in this session', review);
  lines.push('', 'Troubleshoot only the relevant layer. Keep credentials and mail private.',
    '• For a stale worker, reload Prose in the browser’s Extensions page, reopen settings and refresh Gmail. Check the loaded version and folder.',
    '• For host errors, check ~/Library/Application Support/{Arc/User Data,Aside,Google/Chrome}/NativeMessagingHosts/' + nativeHost + '.json in the active browser.',
    '  Verify name, type stdio, allowed_origins contains exactly the installed origin ' + origin + ' and path points to an executable Helper/ProseHost. Moving an unpacked folder changes its ID.',
    '  If registration is missing or stale, inspect and run ./Helper/install.command from the trusted folder containing the loaded Prose/ and Helper/. It requires swiftc. Recheck the origin and retry.',
    '• If the helper replied, check the reported status before reinstalling. Check network and timeouts, 401 key validity, 403 model access, 402 credits, 429 throttling or 5xx service errors as applicable.',
    '• If access passes, compare any review failure above. Confirm the Gmail toolbar loaded after refresh. Report what remains unverified. Never request an API key, draft, or full browser logs.');
  return lines.join('\n');
}
