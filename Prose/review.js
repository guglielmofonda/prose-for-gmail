// Map plain text back to Gmail without adding markup to the outgoing email.
const ProseReview = (() => {
  const excluded = '.gmail_quote,.gmail_quote_container,.gmail_attr,.gmail_signature,.gmail_extra,[data-smartmail="gmail_signature"],blockquote,[contenteditable="false"],[hidden],[aria-hidden="true"],script,style';
  const blocks = /^(DIV|P|LI|UL|OL|H[1-6]|TR|TD|PRE|SECTION)$/;
  const normalize = s => s.replace(/\u00a0/g,' ');
  function read(editor) {
    const parts = [];
    let text = '';
    function boundary() { if (text && !text.endsWith('\n')) text += '\n'; }
    function walk(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.length) {
          parts.push({node,start:text.length,end:text.length + node.length});
          text += normalize(node.data);
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.matches(excluded) || node.style.display === 'none' || node.style.visibility === 'hidden' ||
          /^(IMG|HR|BR|WBR)$/.test(node.tagName)) { boundary(); return; }
      const block = blocks.test(node.tagName);
      if (block) boundary();
      for (const child of node.childNodes) walk(child);
      if (block) boundary();
    }
    for (const child of editor.childNodes) walk(child);
    // Plain-text replies sometimes have no Gmail quote wrapper.
    const quote = text.search(/^(?:On .{1,500} wrote:|[- ]{2,}Forwarded message[- ]{2,}|> |-- $)/mi);
    if (quote >= 0) text = text.slice(0,quote);
    text = text.trimEnd();
    function locate(start,end) {
      const a = parts.find(p => p.start <= start && start < p.end);
      const b = parts.find(p => p.start < end && end <= p.end);
      if (!a || !b) return null;
      const range = new Range();
      range.setStart(a.node,start-a.start);
      range.setEnd(b.node,end-b.start);
      return normalize(range.toString()) === text.slice(start,end) ? range : null;
    }
    return {text,locate};
  }

  const segmenter = new Intl.Segmenter(undefined,{granularity:'sentence'});
  function sentences(text) {
    const items = [];
    for (const line of normalize(text).matchAll(/[^\r\n]+/g)) {
      for (const {index,segment} of segmenter.segment(line[0])) {
        const value = segment.trim();
        if (value) items.push({value,start:line.index + index + segment.indexOf(value)});
        if (items.length > 500) throw Error('Review a shorter draft.');
      }
    }
    return items;
  }
  function reason(s) {
    if (/hope (this|you)|reaching out|touch base|circle back|wanted to (?:just )?(?:let|reach|check)/i.test(s)) return 'Stock phrasing';
    if (/leverage|synerg|seamless|robust|game.chang|transformative|cutting.edge|unlock|delve/i.test(s)) return 'Buzzwords';
    if (/furthermore|moreover|in conclusion|worth noting|important to note|that being said/i.test(s)) return 'Formal transition';
    return 'Simpler wording';
  }
  // Anchor unchanged sentences. Never guess which paragraph a moved passage belongs to.
  function compare(text,rewrite) {
    const a = sentences(text), b = sentences(rewrite);
    const rows = Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
    for (let i=a.length-1;i>=0;i--) for (let j=b.length-1;j>=0;j--)
      rows[i][j] = a[i].value === b[j].value ? 1+rows[i+1][j+1] : Math.max(rows[i+1][j],rows[i][j+1]);
    const edits = [];
    let i=0,j=0,skipped=false;
    function add(group,replacement) {
      const first=group[0], last=group.at(-1);
      if (!first || !replacement) { skipped=true; return; }
      const start=first.start, end=last.start+last.value.length, original=text.slice(start,end);
      const facts = s => (s.match(/https?:\/\/\S+|[\w.+-]+@[\w.-]+|\d+(?:[.,:]\d+)*/gi)||[]).join('|');
      if (original.includes('\n') || facts(original)!==facts(replacement) || replacement.length > original.length*3+40) {
        skipped=true; return;
      }
      if (original !== replacement) edits.push({start,end,original,replacement,reason:reason(original)});
    }
    while (i<a.length || j<b.length) {
      if (i<a.length && j<b.length && a[i].value===b[j].value) {i++; j++; continue;}
      const left=i, right=j;
      while ((i<a.length || j<b.length) && a[i]?.value !== b[j]?.value) {
        if (j===b.length || (i<a.length && rows[i+1][j]>=rows[i][j+1])) i++;
        else j++;
      }
      if (i-left === j-right) {
        for (let k=left;k<i;k++) add([a[k]],b[right+k-left].value);
      } else add(a.slice(left,i),b.slice(right,j).map(x=>x.value).join(' '));
    }
    return {edits,skipped};
  }
  function uniformStyle(range) {
    if (!range) return false;
    const start=range.startContainer.parentElement, end=range.endContainer.parentElement;
    if (start.closest('a,code,pre') || end.closest('a,code,pre')) return false;
    if (range.startContainer===range.endContainer) return true;
    // Gmail grammar suggestions can split otherwise plain text into inline spans.
    const fragment=range.cloneContents();
    if (fragment.querySelector(':not(span):not(mark):not(u),[contenteditable=false]')) return false;
    const base=getComputedStyle(start);
    const fields=['fontFamily','fontSize','fontWeight','fontStyle','color','verticalAlign'];
    const sameStyle=node=>{
      const style=getComputedStyle(node);
      return fields.every(field=>style[field]===base[field]);
    };
    if (!sameStyle(end)) return false;
    const walker=document.createTreeWalker(range.commonAncestorContainer,NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node=walker.currentNode;
      if (range.intersectsNode(node) && !sameStyle(node.parentElement)) return false;
    }
    return true;
  }
  // Leave matching words on either side in their original Gmail nodes.
  function insertion(snapshot,edit) {
    const tokens=s=>s.match(/\s+|[\p{L}\p{M}\p{N}_]+|[^\s\p{L}\p{M}\p{N}_]+/gu) || [];
    const before=tokens(edit.original), after=tokens(edit.replacement);
    let head=0,tail=0,left=0,right=0;
    const limit=Math.min(before.length,after.length);
    while (head<limit && before[head]===after[head]) left+=before[head++].length;
    while (head+tail<limit && before.at(-1-tail)===after.at(-1-tail))
      right+=before.at(-1-tail++).length;
    // A pure addition or deletion needs a nonempty selection for insertText.
    if (head+tail===limit) {left=0;right=0;}
    const range=snapshot.locate(edit.start+left,edit.end-right);
    if (!range) return null;
    const link=range.startContainer.parentElement.closest('a') ||
      range.endContainer.parentElement.closest('a') || range.cloneContents().querySelector('a');
    return {range, text:edit.replacement.slice(left,edit.replacement.length-right),
      link:Boolean(link),mixed:!uniformStyle(range)};
  }
  return {read,compare,insertion};
})();
