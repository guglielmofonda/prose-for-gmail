const byId = id => document.getElementById(id);
const form = document.querySelector('form');
const field = byId('key');
const dialog = document.querySelector('dialog');
let saved, latest, failed, platform, review;
chrome.runtime.getPlatformInfo().then(info => platform = info).catch(() => {});
chrome.storage.session.get('reviewFailure').then(data => review = data.reviewFailure).catch(() => {});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'session' && changes.reviewFailure) review = changes.reviewFailure.newValue;
});
let busy = false;

function setBusy(value) {
  busy = value;
  field.disabled = value;
  for (const button of document.querySelectorAll('button')) button.disabled = value;
}

function render(editing = !saved) {
  byId('loading').hidden = true;
  byId('guide').hidden = editing;
  byId('editor').hidden = !editing;
  byId('options').hidden = false;
  byId('heading').textContent = saved ? 'Replace your key' : 'Set up Prose';
  byId('intro').hidden = saved;
  byId('cancel').hidden = !saved;
  byId('account').hidden = editing;
  byId('problem').textContent = '';
  field.value = '';
  field.removeAttribute('aria-invalid');
}

function keyChanged(hasKey) {
  saved = hasKey;
  latest = failed = null;
  byId('removeError').textContent = '';
  showConnection();
  resetCopy();
  for (const details of document.querySelectorAll('details')) details.open = false;
  render();
}

async function loadSettings() {
  try {
    await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
    keyChanged(Boolean((await chrome.storage.local.get('key')).key));
  } catch {
    byId('loading').hidden = true;
    byId('guide').hidden = false;
    latest = {code:'storage', at:Date.now()};
    showConnection();
    resetCopy();
  }
}

byId('replace').onclick = () => {
  render(true);
  field.focus();
};
function cancelEdit() {
  render(false);
  byId('replace').focus();
}
byId('cancel').onclick = cancelEdit;
form.onkeydown = event => {
  if (event.key === 'Escape' && saved && !busy) cancelEdit();
};
field.oninput = () => {
  field.removeAttribute('aria-invalid');
  byId('problem').textContent = '';
};
form.onsubmit = async event => {
  event.preventDefault();
  if (busy) return;
  const key = field.value.trim();
  if (!/^[!-~]{1,1023}$/.test(key)) {
    byId('problem').textContent = 'Check the key and paste it without spaces.';
    field.setAttribute('aria-invalid', 'true');
    field.focus();
    return;
  }
  setBusy(true);
  try {
    await chrome.storage.local.set({ key });
    keyChanged(true);
    setBusy(false);
    byId('check').focus();
  } catch {
    setBusy(false);
    byId('problem').textContent = 'Couldn’t save the key. Check your browser storage and try again.';
  }
};

byId('remove').onclick = () => dialog.showModal();
byId('keep').onclick = () => dialog.close();
byId('confirm').onclick = async () => {
  dialog.close();
  setBusy(true);
  try {
    await chrome.storage.local.remove('key');
    keyChanged(false);
  } catch {
    byId('removeError').textContent = 'Couldn’t remove the key. Reload settings and try again.';
  } finally {
    setBusy(false);
    (saved ? byId('remove') : field).focus();
  }
};

function showConnection() {
  const ok = latest?.code === 'ok';
  byId('check').textContent = latest?.code === 'outdated' ? 'Reload Prose' : 'Try connection';
  byId('title').textContent = ok ? 'Prose is connected' : latest ? 'Couldn’t connect' : 'Check your connection';
  byId('badge').textContent = ok ? 'Connected' : saved ? 'Key saved' : '';
  byId('success').hidden = !ok;
  byId('connection').textContent = ok ? 'Slashy confirmed access to Prose.' :
    latest ? problem(latest.code) : 'Test access to Slashy without sending a draft or using review credits.';
  byId('connection').classList.toggle('error', Boolean(latest && !ok));
}

function resetCopy() {
  byId('manual').hidden = true;
  byId('manual').value = '';
  byId('copyStatus').textContent = 'The report excludes your API key and emails.';
}

byId('check').onclick = async () => {
  // Unpacked installs can load new settings while the old worker is still running.
  if (latest?.code === 'outdated') {
    chrome.runtime.reload();
    return;
  }
  setBusy(true);
  resetCopy();
  byId('success').hidden = true;
  byId('title').textContent = 'Checking connection…';
  byId('badge').textContent = saved ? 'Key saved' : '';
  byId('connection').classList.remove('error');
  byId('connection').textContent = 'Waiting for the Mac helper and Slashy…';
  const start = performance.now();
  let timer, code;
  try {
    const reply = await Promise.race([
      chrome.runtime.sendMessage({type:'check'}),
      new Promise(resolve => { timer = setTimeout(() => resolve({code:'timeout'}), 22000); })
    ]);
    if (reply?.code === 'timeout') code = 'timeout';
    else if (!reply) code = 'worker';
    else if (reply.version !== chrome.runtime.getManifest().version) code = 'outdated';
    else if (reply.ok === true) code = 'ok';
    else code = problem(reply.code) ? reply.code : 'host_reply';
  } catch {
    code = 'worker';
  } finally {
    clearTimeout(timer);
    latest = {code, at:Date.now(), ms:Math.round(performance.now()-start)};
    if (code !== 'ok') failed = latest;
    showConnection();
    setBusy(false);
  }
};

byId('copy').onclick = async () => {
  resetCopy();
  const report = agentReport({saved, latest, failed, review, platform});
  try {
    await navigator.clipboard.writeText(report);
    byId('copyStatus').textContent = 'Copied. Paste the report into your agent chat.';
  } catch {
    byId('copyStatus').textContent = 'Select and copy the report below, then paste it into your agent chat.';
    const manual = byId('manual');
    manual.value = report;
    manual.hidden = false;
    manual.focus();
    manual.select();
  }
};
loadSettings();
