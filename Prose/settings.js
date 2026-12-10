const field = document.querySelector('input');
const statusLine = document.querySelector('output');
const remove = document.querySelector('#remove');
async function show(message) {
  await chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
  const saved = Boolean((await chrome.storage.local.get('key')).key);
  remove.hidden = !saved;
  for (const id of ['check','sample','help']) document.getElementById(id).hidden = !saved;
  field.placeholder = saved ? 'Enter a replacement key' : 'slsh_live_…';
  field.value = '';
  statusLine.textContent = message || (saved ? 'Key saved on this device.' : '');
}
document.querySelector('form').onsubmit = async event => {
  event.preventDefault();
  const key = field.value.trim();
  if (!/^[!-~]+$/.test(key)) {
    statusLine.textContent = 'Paste the key without spaces.';
    return;
  }
  try {
    await chrome.storage.local.set({key});
    await show('Saved. Refresh Gmail, open a draft and click Prose.');
  } catch { statusLine.textContent = 'Couldn’t save the key. Check Chrome storage.'; }
};
remove.onclick = async () => {
  await chrome.storage.local.remove('key');
  await show('Key removed from this profile.');
};
show();

for (const action of ['check','sample']) {
  document.getElementById(action).onclick=async ()=>{
    const buttons=document.querySelectorAll('button');
    buttons.forEach(b=>b.disabled=true);
    statusLine.textContent=action==='check'?'Checking Slashy access…':'Reviewing sample…';
    try {
      const reply=await chrome.runtime.sendMessage({type:action});
      statusLine.textContent=reply.error || (action==='check'?'Connected. Slashy confirmed access to Prose.':'Sample response — '+reply.result);
    } catch { statusLine.textContent='Refresh this settings page to reconnect to the extension.'; }
    finally { buttons.forEach(b=>b.disabled=false); }
  };
}
