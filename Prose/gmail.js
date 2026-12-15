(() => {
  const editors = '[contenteditable="true"]:is(.Am.Al,.Am.aiL,[g_editable="true"],[role="textbox"][aria-multiline="true"])';
  const sendButtons = '.aoO[role="button"],[role="button"][data-tooltip^="Send ("],[role="button"][aria-label^="Send ("],[role="button"][aria-label="Send"]';
  const mounted = new Map();
  let current = null;
  const styles = `
    :host{all:initial;display:inline-flex;vertical-align:middle;direction:ltr;color-scheme:light}
    *{box-sizing:border-box}
    button{font:550 13px/18px Arial,sans-serif;border:none;cursor:pointer;border-radius:22px;padding:8px 13px;background:transparent;color:#21574b;white-space:nowrap}
    button:hover{background:#e6f2ee}button:focus-visible{outline:2px solid #126952;outline-offset:2px}
    /* Match Gmail’s More options button so the fixed reply footer can't intercept clicks. */
    :host(.prose-gmail-control){position:relative;z-index:0}
    .trigger{display:flex;align-items:center;gap:5px;height:34px;margin:0 3px;padding:0 9px;color:#17644f;font-size:14px}
    .trigger[aria-expanded=true]{background:#dcf3e9}
    .trigger svg{width:18px;height:18px}
    .card{position:fixed;z-index:2147483647;width:min(334px,calc(100vw - 20px));margin:0;background:#fff;color:#213a32;font:14px/1.45 Arial,sans-serif;white-space:normal;box-shadow:0 6px 30px #0a332129,0 2px 6px #0a33210c;border:1px solid #d7e3de;border-radius:16px;padding:14px 16px;overflow:auto;overflow-wrap:anywhere;text-align:left}
    header,footer,.actions{display:flex;align-items:center;gap:5px}header{margin-bottom:10px}
    strong{font:600 15px Arial;margin-right:auto}small{font:12px Arial;color:#60746e}
    .close,.arrow{font:20px/26px Arial;width:28px;height:28px;padding:0;color:#48625b}
    .type{font:600 12px Arial;color:#94600f;margin-bottom:5px}
    .old,.new{white-space:pre-wrap;unicode-bidi:plaintext}
    .old{color:#495c56;margin-bottom:12px}
    .new{padding:11px 12px;background:#ebf8f1;border-radius:10px;color:#144c3c;font-size:15px}
    footer{position:sticky;bottom:-14px;background:white;margin:0 -4px -14px;padding:14px 4px;box-shadow:0 -6px 8px #ffffffed}.actions{margin-left:auto}
    .accept{background:#14624f;color:white;font-weight:bold}.accept:hover{background:#0b4938}
    .note{color:#546860;font-size:13px;margin-top:9px}
    .busy{display:inline-block;width:12px;height:12px;border:2px solid #c0dbd0;border-top-color:#11644e;border-radius:50%;animation:spin .85s linear infinite;margin-right:7px}
    @keyframes spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.busy{animation:none}}
    @media(max-width:600px){.trigger span{display:none}}
  `;
  function el(tag,cls,text) {
    const e=document.createElement(tag);
    e.className=cls;
    if (text!=null) e.textContent=text;
    return e;
  }
  function button(label,cls,fn,title) {
    const b=el('button',cls,label);
    b.type='button';
    if (title) {b.title=title;b.setAttribute('aria-label',title);}
    b.onclick=fn;
    return b;
  }
  const moreOptions = '[aria-label="More options" i],[data-tooltip="More options" i],[title="More options" i],.wG[aria-haspopup]';
  function toolbarAnchor(editor) {
    let fallback;
    for (let p=editor.parentElement;p && p!==document.body;p=p.parentElement) {
      if (p.querySelectorAll(editors).length>1) break;
      const send=p.querySelector(sendButtons);
      if (send && !editor.contains(send)) fallback=send.closest('.btC') || send.closest('td') || send;
      // Reply toolbars can have Send & Archive in place of the usual Send button.
      const matches=[...p.querySelectorAll(moreOptions)].filter(node=>
        !editor.contains(node) && !node.closest('[contenteditable=true]') &&
        (editor.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING));
      const more=matches.findLast(node=>node.getClientRects().length) || matches.at(-1);
      if (more) return more.closest('[role=button],button') || more;
      if (p.matches('[role=dialog],.M9,.ip,form')) break;
    }
    return fallback;
  }
  function place(host,anchor) {
    if (anchor.tagName==='TD') anchor.append(host);
    else anchor.after(host);
  }
  function mount(editor,anchor) {
    const host=el('span','prose-gmail-control');
    const shadow=host.attachShadow({mode:'open'});
    const trigger=button('', 'trigger',()=>current?.editor===editor ? close() : start(editor,trigger),'Review draft with Slashy Prose');
    trigger.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="m4 17 1-4L16 2l4 4L9 17l-5 1zM13 5l4 4M4 22h15"/></svg><span>Prose</span>';
    trigger.setAttribute('aria-expanded','false');
    shadow.append(el('style','',styles),trigger);
    for (const type of ['click','keydown','mousedown','keyup']) shadow.addEventListener(type,e=>e.stopPropagation());
    place(host,anchor);
    mounted.set(editor,{host,anchor});
  }
  function scan() {
    for (const [editor,{host,anchor}] of mounted) {
      if (!editor.isConnected || !editor.matches(editors) || !host.isConnected || !anchor.isConnected) {
        if (current?.editor===editor) close();
        host.remove();mounted.delete(editor);
      }
    }
    for (const editor of document.querySelectorAll(editors)) {
      if (editor.closest('.gmail_quote,[contenteditable=true] [contenteditable=true]')) continue;
      const entry=mounted.get(editor);
      // Gmail sometimes mounts the overflow menu after the rest of the toolbar.
      if (entry && entry.anchor.matches(moreOptions) && entry.host.previousElementSibling===entry.anchor) continue;
      const anchor=toolbarAnchor(editor);
      if (!anchor || [...mounted.values()].some(other=>other!==entry && other.anchor===anchor)) continue;
      if (!entry) mount(editor,anchor);
      else if (entry.anchor!==anchor) {
        place(entry.host,anchor);
        entry.anchor=anchor;
      }
    }
    if (current && (!current.trigger.getClientRects().length || !current.editor.getClientRects().length)) close();
  }
  let pending=false;
  new MutationObserver(() => {
    if (!pending) {
      pending=true;
      setTimeout(()=>{pending=false;scan();},120);
    }
  }).observe(document.body,{childList:true,subtree:true});
  scan();

  function clearMarks() {
    CSS.highlights.delete('prose-current');CSS.highlights.delete('prose-review');
  }
  function close(focus=false) {
    if (!current) return;
    const {card,trigger,controller,watch}=current;
    current=null; controller.abort(); watch.disconnect(); card.remove();clearMarks();
    trigger.setAttribute('aria-expanded','false');
    if (focus) trigger.focus({preventScroll:true});
  }
  function position(s) {
    if (s!==current) return;
    const r=s.trigger.getBoundingClientRect(), body=s.editor.getBoundingClientRect();
    const c=s.card, w=c.offsetWidth;
    const left=body.left-w-42, right=body.right+42;
    const side=left>10 || right+w<innerWidth-10;
    c.style.maxHeight=Math.max(120,Math.min(innerHeight-20,side?480:r.top-18))+'px';
    c.style.left=Math.max(10,Math.min(innerWidth-w-10,side?(left>10?left:right):r.left-10))+'px';
    c.style.top=Math.max(10,Math.min(innerHeight-c.offsetHeight-10,r.top-c.offsetHeight+(side?34:-9)))+'px';
  }
  function focusPanel(s) {
    if (s.keyboard) (s.card.querySelector('.accept') || s.card.querySelector('.close'))?.focus({preventScroll:true});
  }
  function frame(s,count) {
    clearMarks();
    const head=el('header','');
    head.append(el('strong','','Prose'));
    if (count) head.append(el('small','',count));
    head.append(button('×','close',()=>close(true),'Close review'));
    s.card.replaceChildren(head);
    s.card.scrollTop=0;
  }
  function message(s,text,action,callback,busy=false) {
    frame(s);
    const line=el('div','',text);line.setAttribute('role','status');
    if (busy) line.prepend(el('span','busy'));
    s.card.append(line);
    if (action) {
      const footer=el('footer','');
      footer.append(button(action,'accept',callback));
      s.card.append(footer);
    }
    position(s);
    if (!busy) focusPanel(s);
  }
  function stale(s) {
    s.stale=true;
    message(s,'Draft changed. Review the latest version.','Review again',()=>start(s.editor,s.trigger));
  }
  function render(s) {
    if (!s.edits.length) {
      message(s,s.skipped?'Some changes couldn’t be matched safely. Review those passages manually.':
        s.applied?'Inserted. Use Gmail’s Undo to reverse an edit.':s.seen?'Review complete.':'No wording changes suggested.');
      return;
    }
    const snap=ProseReview.read(s.editor);
    if (snap.text!==s.text) return stale(s);
    const edit=s.edits[s.index];
    const ranges=s.edits.map(e=>snap.locate(e.start,e.end));
    const range=ranges[s.index];
    if (!range) return stale(s);
    frame(s,(s.index+1)+' of '+s.edits.length);
    const others=ranges.filter(r=>r && r!==range);
    CSS.highlights.set('prose-review',new Highlight(...others));
    CSS.highlights.set('prose-current',new Highlight(range));
    const section=el('section','');
    section.setAttribute('aria-live','polite');
    section.append(el('div','type',edit.reason),el('div','old',edit.original),el('div','new',edit.replacement));
    const foot=el('footer','');
    if (s.edits.length>1) for (const step of [-1,1]) foot.append(button(step<0?'‹':'›','arrow',()=>{
      s.index=(s.index+step+s.edits.length)%s.edits.length;render(s);
    },step<0?'Previous suggestion':'Next suggestion'));
    const actions=el('div','actions');
    actions.append(button('Skip','',()=>finish(s,false)));
    const plan=ProseReview.insertion(snap,edit);
    if (!plan) return stale(s);
    const insert=button('Insert','accept',()=>finish(s,true));
    insert.title='Replace the highlighted text in this draft';
    actions.append(insert);
    if (plan.link) section.append(el('div','note','This edit touches a link. Inserting may change or remove the link.'));
    else if (plan.mixed) section.append(el('div','note','Formatting may change within the replacement.'));
    foot.append(actions);s.card.append(section,foot);position(s);focusPanel(s);
    const rect=range.getBoundingClientRect();
    for(let p=s.editor;p && p!==document.body;p=p.parentElement) {
      if (p.scrollHeight>p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY)) {
        const box=p.getBoundingClientRect();
        if (rect.top<box.top || rect.bottom>box.bottom) p.scrollTop+=rect.top-box.top-box.height/3;
        break;
      }
    }
  }
  function finish(s,apply,confirmed=false) {
    if (s!==current || s.stale) return;
    const snap=ProseReview.read(s.editor);
    if (snap.text!==s.text) return stale(s);
    const edit=s.edits[s.index];
    if (apply) {
      const plan=ProseReview.insertion(snap,edit);
      if (!plan) return stale(s);
      if (plan.link && !confirmed) {
        const foot=s.card.querySelector('footer');
        foot.replaceChildren(button('Cancel','',()=>render(s)),button('Insert anyway','accept',()=>finish(s,true,true)));
        foot.style.justifyContent='space-between';
        const note=s.card.querySelector('.note') || el('div','note');
        note.textContent='This may change or remove a link. Insert anyway?';
        foot.before(note);
        note.setAttribute('role','alert');
        position(s);
        foot.firstChild.focus({preventScroll:true});
        return;
      }
      const {range}=plan;
      const expected=s.text.slice(0,edit.start)+edit.replacement+s.text.slice(edit.end);
      s.editor.focus({preventScroll:true});
      const selection=getSelection();
      selection.removeAllRanges();selection.addRange(range);
      // Use the browser editing transaction so Gmail receives input and native Undo.
      document.execCommand('insertText',false,plan.text);
      if (ProseReview.read(s.editor).text===s.text) {
        message(s,'Gmail didn’t insert the suggestion. Your draft is unchanged.','Back to suggestion',()=>render(s));
        return;
      }
      if (ProseReview.read(s.editor).text!==expected) return stale(s);
      s.text=expected;s.applied++;
      const delta=edit.replacement.length-edit.original.length;
      for(const next of s.edits) if(next.start>edit.start) {next.start+=delta;next.end+=delta;}
    }
    s.edits.splice(s.index,1);s.index=Math.min(s.index,s.edits.length-1);
    render(s);
  }
  async function start(editor,trigger) {
    close();
    const card=el('div','card');
    card.setAttribute('role','dialog');card.setAttribute('aria-label','Prose suggestions');
    // The panel lives outside Gmail’s clipping toolbars.
    const container=el('div','prose-gmail-panel');
    const root=container.attachShadow({mode:'open'});
    root.append(el('style','',styles),card);
    document.body.append(container);
    const controller=new AbortController(), {signal}=controller;
    signal.addEventListener('abort',()=>container.remove());
    const s=current={editor,trigger,card,controller,keyboard:trigger.matches(':focus-visible'),text:ProseReview.read(editor).text,index:0,applied:0};
    trigger.setAttribute('aria-expanded','true');
    const check=()=>{if (!s.stale && current===s && ProseReview.read(editor).text!==s.text) stale(s);};
    s.watch=new MutationObserver(check);
    s.watch.observe(editor,{subtree:true,childList:true,characterData:true});
    window.addEventListener('resize',()=>position(s),{signal});
    window.addEventListener('scroll',()=>position(s),{capture:true,signal});
    window.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}
    },{capture:true,signal});
    root.addEventListener('keydown',e=>{
      if (e.key==='Tab') {
        s.keyboard=true;
        const buttons=[...card.querySelectorAll('button')];
        const at=buttons.indexOf(root.activeElement);
        if (at===0 && e.shiftKey || at===buttons.length-1 && !e.shiftKey) {
          e.preventDefault();
          trigger.focus({preventScroll:true});
        }
      }
    });
    trigger.addEventListener('keydown',e=>{
      if (e.key==='Tab' && !e.shiftKey) {
        e.preventDefault();s.keyboard=true;card.querySelector('button')?.focus();
      }
    },{signal});
    for(const type of ['click','keydown','keyup','mousedown']) root.addEventListener(type,e=>e.stopPropagation());
    if (!chrome.runtime?.id) return message(s,'Prose was reloaded. Refresh this Gmail tab to reconnect.');
    if (!s.text.trim()) return message(s,'Write a few words, then click Prose again.','Close',()=>close(true));
    if (s.text.length>12000) return message(s,'This draft exceeds 12,000 characters. Shorten it before reviewing.');
    message(s,'Reviewing wording…',null,null,true);
    try {
      const response=await chrome.runtime.sendMessage({type:'review',text:s.text});
      if (current!==s || s.stale) return;
      if (response.error) return message(s,response.error,response.settings?'Open settings':'Try again',()=>
        response.settings?chrome.runtime.sendMessage({type:'settings'}):start(editor,trigger));
      const {edits,skipped}=ProseReview.compare(s.text,response.result);
      Object.assign(s,{edits,skipped,seen:edits.length>0});
      render(s);
    } catch {
      if (current===s && !s.stale) message(s,'Couldn’t finish this review. Refresh Gmail and try again.');
    }
  }
})();
