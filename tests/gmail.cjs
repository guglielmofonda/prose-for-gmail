const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const ext=path.resolve(__dirname,'../Prose');
 const ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROMIUM_PATH || undefined,headless:true,channel:'chromium',args:['--disable-extensions-except='+ext,'--load-extension='+ext],viewport:{width:1250,height:770}});
 try{
 const worker=ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker',{timeout:5000});
 const id=new URL(worker.url()).host;
 await worker.evaluate(()=>{
   self.calls=[];
   chrome.runtime.sendNativeMessage=async (host,request)=>{
    if (host!=='com.guglielmofonda.prose') throw Error('bad host');
    if (request.action==='check') {
      self.checkFields=Object.keys(request).sort();
      if (self.nativeError) throw Error(self.nativeError);
      return self.code ? {status:self.code} : {ok:true};
    }
    const text=request.text;
    self.calls.push({text});
    await new Promise(resolve=>setTimeout(resolve,180));
    if(self.code)return {status:self.code};
    return {result:text.replace('I wanted to check in and see if Thursday works for you.','Does Thursday work for you?').replace('We can leverage this time to discuss next steps.','We can plan our next steps.').replace('Pay $50.','Pay $60.')};
   };
 });
 const p=await ctx.newPage();
 p.setDefaultTimeout(3500);
 p.on('pageerror',err=>console.log('page error',err.message));
 await ctx.route('https://mail.google.com/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><style>
 body{background:#f3f6fb;font:14px Arial;color:#242628}
 .compose{position:absolute;right:50px;bottom:0;background:white;width:520px;border-radius:12px 12px 0 0;box-shadow:0 4px 22px #22334422}
 header{padding:15px;background:#e5eefb;border-radius:12px 12px 0 0;font-weight:bold}
 .field{margin:0 18px;padding:12px 0;border-bottom:1px solid #eee}.Am{padding:18px;min-height:270px;line-height:1.7;outline:0}
 .gmail_signature{margin-top:18px;color:#555}.gmail_quote{display:none}
 td{padding:10px 8px;white-space:nowrap}.more{display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;width:30px;height:34px;font-size:21px}.aoO{display:inline-block;background:#0b57d0;color:white;border-radius:24px;padding:11px 23px;vertical-align:middle}
 </style><div role="dialog" class="compose"><header>New Message</header><div class="field">Sam</div><div class="field">Thursday</div>
 <div class="Am Al" role="textbox" contenteditable="true" g_editable="true"><div>Hi Sam,</div><div><br></div><div>I wanted to check in and see if Thursday works for you. We can leverage this time to discuss next steps.</div><div><br></div><div>Thanks,</div><div class="gmail_signature">Alex</div><div class="gmail_quote">Private quote</div></div>
 <table><tr><td><div role="button" class="aoO">Send</div></td><td>Aa　　 ☺　 <span class="more" role="button" aria-label="More options">⋮</span></td><td style="width:100%"></td><td>⌫</td></tr></table></div>`}));
 await p.goto('https://mail.google.com/mail/u/0/');
 const trigger=p.locator('.trigger').first(),card=p.locator('.card'),ed=p.locator('.Am').first(),click=async label=>card.getByRole('button',{name:label,exact:true}).click();
 async function checkPosition(compose) {
   const more=compose.locator('.more'), prose=compose.locator('.trigger');
   await compose.locator('.more + .prose-gmail-control').waitFor();
   assert.equal(await prose.count(),1);
   const a=await more.boundingBox(), b=await prose.boundingBox();
   assert.ok(b.x>=a.x+a.width && b.x-a.x-a.width<10);
   assert.ok(Math.abs((b.y+b.height/2)-(a.y+a.height/2))<3);
 }
 const first=p.locator('.compose').first();
 await checkPosition(first);
 await first.locator('.more').evaluate(e=>e.remove());
 await first.locator('td:first-child .trigger').waitFor();
 await first.locator('td').nth(1).evaluate(td=>td.insertAdjacentHTML('beforeend','<span class="more" role="button" data-tooltip="More options">⋮</span>'));
 await checkPosition(first);
 console.log('PASS placement and late toolbar rendering');
 await trigger.click();
 await card.getByText('Open settings').waitFor();
 await trigger.click();
 const opt=await ctx.newPage();
 opt.setDefaultTimeout(4000);
 const errors=[];
 opt.on('pageerror',error=>errors.push(error.message));
 opt.on('console',message=>{
   if (['error','warning'].includes(message.type())) errors.push(message.text());
 });
 const settingsURL='chrome-extension://'+id+'/settings.html';
 await opt.goto(settingsURL);
 assert.equal(opt.url(),settingsURL);
 assert.equal(await opt.title(),'Prose for Gmail · Settings');
 const key=opt.getByLabel('Slashy API key',{exact:true});
 const press=label=>opt.getByRole('button',{name:label,exact:true}).click();
 const account=opt.getByText('Manage API key',{exact:true});
 const gmail=opt.getByRole('link',{name:'Open Gmail'});
 await opt.getByRole('heading',{name:'Set up Prose'}).waitFor();
 assert.equal(await gmail.isVisible(),false);
 await key.fill('bad key');
 await press('Save key');
 await opt.getByRole('alert').filter({hasText:/without spaces/}).waitFor();
 await key.fill('test-only');
 await key.press('Enter');
 await opt.getByText('Key saved',{exact:true}).waitFor();
 const check=opt.getByRole('button',{name:'Try connection'});
 const copy=async()=>{
   await press('Copy context for agent');
   await opt.getByText(/Copied. Paste/).waitFor();
   return opt.evaluate(()=>window.report);
 };
 await opt.evaluate(()=>{
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.report=text}}});
 });
 assert.match(await copy(),/No connection test run/);
 await opt.evaluate(()=>{
   window.send=chrome.runtime.sendMessage;
   window.reloadExtension=chrome.runtime.reload;
   chrome.runtime.sendMessage=async()=>({ok:true});
   chrome.runtime.reload=()=>{window.requested=true};
 });
 await check.click();
 await press('Reload Prose');
 assert.equal(await opt.evaluate(()=>window.requested),true);
 await opt.evaluate(()=>{
   chrome.runtime.sendMessage=window.send;
   chrome.runtime.reload=window.reloadExtension;
 });
 await opt.reload();
 await check.waitFor();
 await check.click();
 await gmail.waitFor();
 assert.deepEqual(await worker.evaluate(()=>self.checkFields),['action','key']);
 assert.equal(await gmail.getAttribute('href'),'https://mail.google.com/');
 assert.equal(await key.isVisible(),false);
 assert.equal(await key.inputValue(),'');
 assert.equal(await opt.locator('details[open]').count(),0);
 const opening=opt.waitForEvent('popup');
 await gmail.click();
 const inbox=await opening;
 await inbox.waitForURL('https://mail.google.com/');
 await inbox.locator('.trigger').waitFor();
 await inbox.close();
 await opt.reload();
 await check.waitFor();
 await account.click();
 await press('Replace key');
 await key.fill('cancelled');
 await key.press('Escape');
 assert.equal(await key.inputValue(),'');
 assert.equal(await worker.evaluate(async ()=>(await chrome.storage.local.get('key')).key),'test-only');
 await press('Replace key');
 await key.fill('test-replacement');
 await press('Save key');
 await check.waitFor();
 assert.equal(await worker.evaluate(async ()=>(await chrome.storage.local.get('key')).key),'test-replacement');
 await opt.evaluate(()=>{
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.report=text}}});
 });
 for (const [message,code] of [
   ['Specified native messaging host not found.', 'host_missing'],
   ['Access to the specified native messaging host is forbidden.', 'host_denied'],
   ['Failed to start native messaging host.', 'host_start'],
   ['Native host has exited.', 'host_exited'],
   ['Error when communicating with the native messaging host.', 'host_io'],
   ['Unrecognized failure', 'host_unknown']
 ]) {
   await worker.evaluate(value=>self.nativeError=value+' private@example.com draft-secret', message);
   await check.click();
   await opt.getByText('Couldn’t connect',{exact:true}).waitFor();
   const report=await copy();
   assert.ok(report.includes(code) && report.includes(id) && report.includes('Helper/install.command'));
   assert.doesNotMatch(report,/test-replacement|private@example|draft-secret|test-only/);
   assert.doesNotMatch(await opt.locator('body').innerText(),/private@example|draft-secret/);
 }
 await worker.evaluate(()=>{self.nativeError=''; self.code=401});
 await check.click();
 await opt.getByText(/rejected the API key/).waitFor();
 assert.equal(await opt.locator('#badge').textContent(),'Key saved');
 await worker.evaluate(()=>self.code=0);
 await check.click();
 await opt.getByText('Connected',{exact:true}).waitFor();
 const recovered=await copy();
 assert.match(recovered,/Latest check.*ok — Helper replied/);
 assert.match(recovered,/Previous failed check.*http_401/);
 assert.deepEqual(await worker.evaluate(()=>self.calls),[]);
 await opt.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('blocked')}});
 await press('Copy context for agent');
 const manual=opt.getByLabel('Troubleshooting context');
 await manual.waitFor();
 assert.match(await manual.inputValue(),/Latest check.*ok/);
 assert.doesNotMatch(await manual.inputValue(),/test-replacement|private@example|draft-secret/);
 console.log('PASS native error classification, redacted agent report, recovery and manual copy');
 await opt.setViewportSize({width:320,height:640});
 await opt.getByText('Privacy & credits',{exact:true}).click();
 await account.click();
 assert.ok(await opt.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await press('Remove');
 await opt.getByRole('dialog').waitFor();
 await press('Cancel');
 await gmail.waitFor();
 await press('Remove');
 await press('Remove key');
 await key.waitFor();
 assert.equal(await worker.evaluate(async ()=>(await chrome.storage.local.get('key')).key),undefined);
 await key.fill('test-only');
 await press('Save key');
 await check.waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS settings setup, replacement, connection errors, no review requests, removal, narrow layout');
 await p.bringToFront(); await trigger.click();
 await card.getByText('1 of 2').waitFor();
 const calls=await worker.evaluate(()=>self.calls);
 assert.equal(calls.length,1);
 assert.equal(calls[0].text,'Hi Sam,\nI wanted to check in and see if Thursday works for you. We can leverage this time to discuss next steps.\nThanks,');
 await p.screenshot({path:path.join(__dirname,'../test-results/review.png')});
 console.log('PASS settings, request isolation, suggestions');
 await click('Insert');await card.getByText('1 of 1').waitFor();
 await click('Insert');await card.getByText(/Inserted\./).waitFor();
 assert.match(await ed.textContent(),/Does Thursday work for you\? We can plan our next steps\./);
 await ed.press(process.platform==='darwin'?'Meta+z':'Control+z');
 await p.waitForTimeout(100);
 assert.match(await ed.textContent(),/We can leverage/);
 await card.getByText(/Draft changed/).waitFor();
 await click('Review again');await click('Skip');
 await card.getByText(/Review complete/).waitFor();
 console.log('PASS insert offsets, Undo, stale review, skip');
 await trigger.click();await trigger.click();await ed.press('End');await p.keyboard.type('x');
 await card.getByText(/Draft changed/).waitFor();await p.waitForTimeout(250);
 await card.getByText(/Draft changed/).waitFor();
 await p.keyboard.press('Escape');
 await p.evaluate(()=>{const other=document.querySelector('.compose').cloneNode(true);other.querySelector('.prose-gmail-control').remove();other.style.right='680px';other.classList.add('ip');other.removeAttribute('role');other.querySelector('.aoO').outerHTML='<span>Send +</span> <span>Send ▾</span>';other.querySelector('.Am').innerHTML='<div>Pay $50.</div>';document.body.append(other)});
 await checkPosition(p.locator('.compose').nth(1));
 // Gmail's sticky reply footer places a transparent fixed layer over static controls.
 const reply=p.locator('.compose.ip');
 await reply.evaluate(node=>{
   const toolbar=node.querySelector('table');
   const r=toolbar.getBoundingClientRect();
   const layer=document.createElement('div');
   layer.className='fixed-reply-footer';
   layer.style.cssText=`position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
   toolbar.before(layer);
   node.querySelector('.more').style.cssText='position:relative;z-index:0';
 });
 const hitTest=locator=>locator.evaluate(node=>{
   const r=node.getBoundingClientRect();
   return [0.2,0.5,0.8].every(x=>document.elementFromPoint(r.x+r.width*x,r.y+r.height/2)===node);
 });
 assert.ok(await hitTest(reply.locator('.more')));
 assert.ok(await hitTest(reply.locator('.prose-gmail-control')),'Sticky reply footer intercepted Prose');
 await reply.locator('.trigger').click();await card.getByText(/matched safely/).waitFor();
 await reply.locator('.fixed-reply-footer').evaluate(node=>node.remove());
 console.log('PASS pointer clicks above Gmail fixed reply footer');
 await p.keyboard.press('Escape');
 console.log('PASS parallel drafts, changed number, typing while waiting');
 for (const code of [401,403]) {
   await worker.evaluate(n=>self.code=n,code);
   await trigger.click();await card.getByText(new RegExp(String(code))).waitFor();await p.keyboard.press('Escape');
 }
 await opt.bringToFront();
 await press('Copy context for agent');
 await manual.waitFor();
 assert.match(await manual.inputValue(),/Last failed Gmail review.*http_403/);
 assert.doesNotMatch(await manual.inputValue(),/Thursday|test-only|next steps|Hi Sam/);
 await p.bringToFront();
 await ed.evaluate(e=>e.innerHTML='<div>We can <span class="grammar">leverage this</span> time to discuss next steps.</div>');
 await worker.evaluate(()=>self.code=0);
 await trigger.click();await click('Insert');await card.getByText(/Inserted\./).waitFor();
 assert.equal((await ed.textContent()).replace(/\u00a0/g,' '),'We can plan our next steps.');
 await p.keyboard.press('Escape');
 console.log('PASS 401 vs 403, grammar spans');
 await worker.evaluate(()=>self.code=402);
 await trigger.click();await card.getByText(/more credits/).waitFor();await p.keyboard.press('Escape');
 await worker.evaluate(()=>self.code=0);
 await ed.evaluate(e=>e.innerHTML='<div>We can <b>leverage</b> this time to discuss next steps.</div>');
 await trigger.click();await card.getByText(/Formatting may change/).waitFor();await click('Insert');
 await card.getByText(/Inserted\./).waitFor();
 assert.equal((await ed.textContent()).replace(/\u00a0/g,' '),'We can plan our next steps.');
 await ed.press(process.platform==='darwin'?'Meta+z':'Control+z');assert.equal(await ed.locator('b').textContent(),'leverage');
 await p.keyboard.press('Escape');
 await ed.evaluate(e=>e.innerHTML='<div>We can leverage this time to discuss <a href="https://example.com/">next steps</a>.</div>');
 await trigger.click();await click('Insert');await card.getByText(/Inserted\./).waitFor();
 assert.equal(await ed.locator('a').textContent(),'next steps');
 assert.equal(await ed.locator('a').getAttribute('href'),'https://example.com/');
 await p.keyboard.press('Escape');
 await ed.evaluate(e=>e.innerHTML='<div>We can <a href="https://example.com/">leverage</a> this time to discuss next steps.</div>');
 await trigger.click();await click('Insert');await click('Cancel');
 assert.equal(await ed.locator('a').textContent(),'leverage');
 await click('Insert');await click('Insert anyway');await card.getByText(/Inserted\./).waitFor();
 assert.equal((await ed.textContent()).replace(/\u00a0/g,' '),'We can plan our next steps.');
 await ed.press(process.platform==='darwin'?'Meta+z':'Control+z');assert.equal(await ed.locator('a').textContent(),'leverage');
 console.log('PASS Insert across bold text, unchanged links, link confirmation, Undo');
 await p.keyboard.press('Escape');await ed.fill('');await trigger.click();await card.getByText(/few words/).waitFor();
 console.log('PASS API error, rich formatting, empty draft');
 await p.keyboard.press('Escape');
 await p.setViewportSize({width:595,height:690});
 await checkPosition(first);
 await ed.fill('We can leverage this time to discuss next steps.');
 await trigger.focus();await p.keyboard.press('Enter');await card.getByText('Insert').waitFor();
 await p.waitForTimeout(100);
 assert.equal(await card.locator('button:focus').count(),1);
 const box=await card.boundingBox();
 assert.ok(box.x>=0 && box.x+box.width<=595 && box.y>=0 && box.y+box.height<=690);
 await p.keyboard.press('Enter');await card.getByText(/Inserted\./).waitFor();
 await p.keyboard.press('Escape');await p.keyboard.press('Enter');
 await card.getByText(/No wording changes/).waitFor();
 console.log('PASS keyboard review, narrow viewport, unchanged draft');
 }finally{await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
