// Shared by the settings page and service worker. Only fixed labels and numeric
// HTTP statuses are eligible for the report. Never include a raw exception.
const nativeHost = 'com.guglielmofonda.prose';
const problems = {
  no_key: 'Add a Slashy API key to this browser profile.',
  storage: 'Couldn’t read extension storage. Reload Prose and try again.',
  worker: 'The extension didn’t respond. Reload Prose in Extensions, then reopen settings.',
  outdated: 'An older version is still running. Reload Prose, then reopen settings and refresh Gmail.',
  timeout: 'The connection check took too long. Try again.',
  host_missing: 'Your browser couldn’t find the Mac helper. Check that you installed it from the same folder as Prose.',
  host_denied: 'Your browser blocked access to the Mac helper. The extension folder may have changed.',
  host_start: 'Your browser found the Mac helper but couldn’t start it.',
  host_exited: 'The Mac helper closed before replying.',
  host_io: 'Your browser lost contact with the Mac helper.',
  host_unknown: 'The browser couldn’t reach the Mac helper. Try again or copy the details for an agent.',
  host_reply: 'The Mac helper returned an unexpected response.',
  helper_key: 'The Mac helper couldn’t use this key. Check your saved key.',
  api_timeout: 'The Mac helper reached its time limit waiting for Slashy.',
  api_network: 'The Mac helper couldn’t complete the Slashy request. Check your connection.',
  api_reply: 'The Mac helper couldn’t read the Slashy response.',
  model: 'Slashy didn’t list Prose for this account. Check your model access.',
  incomplete: 'Slashy returned an incomplete review. Try a shorter draft.',
  http_401: 'Slashy rejected the API key (401). Check or replace it in settings.',
  http_402: 'Your Slashy account needs more credits (402).',
  http_403: 'Slashy denied this request (403). Check Prose model access.',
  http_429: 'Slashy rate limit reached (429). Wait before trying again.'
};

function problem(code) {
  if (Object.hasOwn(problems, code)) return problems[code];
  if (/^http_[1-5]\d\d$/.test(code)) return 'Slashy returned HTTP ' + code.slice(5) + '. Try again later.';
}

function nativeFailure(message) {
  if (/not found|not registered/i.test(message)) return 'host_missing';
  if (/forbidden|not allowed|access denied/i.test(message)) return 'host_denied';
  if (/failed to start|could not start/i.test(message)) return 'host_start';
  if (/exited/i.test(message)) return 'host_exited';
  if (/communicat|disconnected|broken pipe/i.test(message)) return 'host_io';
  return 'host_unknown';
}

function helperFailure(response) {
  if (Number.isInteger(response?.status) && response.status >= 100 && response.status <= 599)
    return 'http_' + response.status;
  // Match messages from existing Swift installations without requiring a reinstall.
  switch (response?.error) {
    case 'Check your Slashy API key.': return 'helper_key';
    case 'Slashy timed out. Try again.': return 'api_timeout';
    case 'The Mac helper couldn’t complete the Slashy request. Check your connection.': return 'api_network';
    case 'Slashy did not list Prose for this account.': return 'model';
    case 'Missing Slashy response.':
    case 'Unexpected Slashy response.': return 'api_reply';
    case 'Slashy returned an incomplete review. Try a shorter draft.': return 'incomplete';
    default: return 'host_reply';
  }
}
