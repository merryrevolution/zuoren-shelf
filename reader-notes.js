(() => {
  'use strict';
  const noteCache = new Map();
  const extraSources = {
    'jintui-text': { 'section-026': false, 'section-027': true }
  };
  const noteContainers = 'aside.footnote, aside.ocr-notes, details.book-notes';
  const inlineBlockSelector = 'p, li, blockquote, dd';
  const inlineSkipSelector = `${noteContainers}, button, a, sup, sub, code, pre, math`;
  const inlinePrefixPattern = /([（(【\[])((?:中文版|俄文版|英文版|德文版|法文版|编者|译者|作者|原|校者|出版者|编委|中译者|译|编)?注)[：:]/;
  const trailingNoteSuffix = /(?:——|--|—)\s*((?:中文版|俄文版|英文版|德文版|法文版|编者|译者|作者|原|校者|出版者|编委|中译者|译|编)?注)$/;
  const noteHeading = /^(?:原作)?(?:注释|原注|译注|编者注)[：:]?$/;
  const markerPattern = /^\s*([①-⑳]|[［\[]?原注\s*[0-9０-９]+[］\]]?|[［\[（(【][0-9０-９]+[］\]）)】]|[0-9０-９]{1,3}(?=\s|[、．:：《“「\u3400-\u9fff]|\.(?![0-9０-９]))|[*†‡])(?:[、.．:：]\s*)?\s*/;
  let epoch = 0;
  let popover = null;
  let activeTrigger = null;

  function key(value) {
    const raw = String(value).trim();
    if (/^[①-⑳]$/.test(raw)) return `circle:${raw.normalize('NFKC')}`;
    const normalized = raw.normalize('NFKC').replace(/[\[\]()【】\s]/g, '');
    if (/^原注\d+$/.test(normalized)) return `original:${normalized.slice(2)}`;
    if (/^\d+$/.test(normalized)) return `number:${normalized}`;
    return /^(?:[*†‡]|注)$/.test(normalized) ? `symbol:${normalized}` : '';
  }

  function restoreMarkup(html) {
    // Decode only bare formatting tags. Never turn escaped attributes/scripts
    // from a book into active HTML.
    return String(html).replace(/&(?:amp;)?lt;\s*(\/?)\s*(sup|sub)\s*&(?:amp;)?gt;/gi, '<$1$2>')
      .replace(/\$([^$<>]+)\$/g, (original, expression, offset, source) => {
        if (source[offset - 1] === '\\' || source[offset - 1] === '$' || source[offset + original.length] === '$') return original;
        const math = expression.trim();
        const fraction = math.match(/^\\frac\s*\{(\d+)\}\s*\{(\d+)\}$/);
        if (fraction) return `<math aria-label="${fraction[1]}/${fraction[2]}"><mfrac><mn>${fraction[1]}</mn><mn>${fraction[2]}</mn></mfrac></math>`;
        const superscript = math.match(/^\^\{(\d+)\}$/);
        if (superscript) return `<sup>${superscript[1]}</sup>`;
        if (math === '\\zeta') return 'ζ';
        const underline = math.match(/^\\underline\s*\{\\text\s*\{([^{}]*)\}\}$/);
        if (underline) return `<u>${underline[1].replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[char]))}</u>`;
        const wave = math.match(/^\\uwave\s*\{\\text\s*\{([^{}]*)\}\}$/);
        if (wave) return `<span class="math-wave">${wave[1].replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[char]))}</span>`;
        // Recognize only OCR's Chinese under-dot emphasis, not arbitrary TeX or math.
        const token = /\\underset\s*\{\s*\\cdot\s*\}\s*\{\s*([\u3400-\u9fff]+)\s*\}/g;
        if (expression.replace(token, '').trim()) return original;
        const text = Array.from(expression.matchAll(token), match => match[1]).join('');
        return text ? `<em class="source-emphasis">${text}</em>` : original;
      });
  }

  function safeHtml(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    template.content.querySelectorAll('script,style,iframe,object,embed,link,form,input,button,img').forEach((node) => node.remove());
    template.content.querySelectorAll('*').forEach((node) => {
      Array.from(node.attributes).forEach((attribute) => node.removeAttribute(attribute.name));
      if (!/^(P|BR|STRONG|B|EM|I|SPAN|BLOCKQUOTE|UL|OL|LI|SUP|SUB|HR|CODE|MATH|MFRAC|MN|MI|MO|MSUP|MSUB|MROW)$/.test(node.tagName)) node.replaceWith(...node.childNodes);
    });
    return template.innerHTML;
  }

  function withoutPrefix(node, count) {
    const copy = node.cloneNode(true);
    const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
    let text;
    while (count > 0 && (text = walker.nextNode())) {
      const removed = Math.min(count, text.nodeValue.length);
      text.nodeValue = text.nodeValue.slice(removed);
      count -= removed;
    }
    return `<p>${safeHtml(copy.innerHTML)}</p>`;
  }

  function collectDefinitions(root, startInNotes = false) {
    const definitions = [];
    let inNotes = startInNotes;
    let current = null;
    root.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,aside.footnote').forEach((node) => {
      if (node.closest('aside.footnote') && !node.matches('aside.footnote')) return;
      const text = node.textContent;
      const compact = text.replace(/\s+/g, '');
      if (noteHeading.test(compact)) { inNotes = true; current = null; return; }
      const container = node.closest(noteContainers);
      const match = text.match(markerPattern);
      if (/^H[1-6]$/.test(node.tagName) && !(inNotes && match)) { inNotes = false; current = null; return; }
      const eligible = inNotes || Boolean(container) || /——编者注|（编者注）/.test(text);
      if (eligible && match && key(match[1])) {
        current = { key: key(match[1]), html: withoutPrefix(node, match[0].length), nodes: [node], scope: node.closest('section.page') || root, container };
        definitions.push(current);
      } else if (current && (inNotes || (container && container === current.container))) {
        current.html += `<p>${safeHtml(node.innerHTML)}</p>`;
        current.nodes.push(node);
      } else current = null;
    });
    return definitions;
  }

  async function bookDefinitions(book) {
    if (noteCache.has(book.id)) return noteCache.get(book.id);
    const extra = extraSources[book.id] || {};
    const candidates = (book.sections || []).filter((section) => noteHeading.test(section.title.replace(/\s+/g, ''))
      || Object.hasOwn(extra, section.id));
    const pending = Promise.all(candidates.map(async (section) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(`${book.sectionPath}/${encodeURIComponent(section.id)}.json`, { signal: controller.signal });
        if (!response.ok) throw new Error('notes unavailable');
        const data = await response.json();
        const root = document.createElement('div');
        root.innerHTML = restoreMarkup(data.html);
        const startsInNotes = noteHeading.test(section.title.replace(/\s+/g, '')) || extra[section.id] === true;
        return collectDefinitions(root, startsInNotes).map(({ key: noteKey, html }) => ({ key: noteKey, html }));
      } finally { clearTimeout(timer); }
    })).then((groups) => ({ notes: groups.flat(), failed: false })).catch(() => {
      noteCache.delete(book.id);
      return { notes: [], failed: true };
    });
    noteCache.set(book.id, pending);
    return pending;
  }

  function close(restoreFocus = false) {
    if (popover) popover.hidden = true;
    if (activeTrigger) {
      activeTrigger.setAttribute('aria-expanded', 'false');
      if (restoreFocus && activeTrigger.isConnected) activeTrigger.focus({ preventScroll: true });
    }
    activeTrigger = null;
  }

  function clear() { epoch++; close(); }

  function show(trigger, keyboard) {
    if (activeTrigger === trigger) { close(); return; }
    close();
    if (!popover) {
      popover = document.createElement('div');
      popover.className = 'footnote-popover';
      popover.id = 'reader-note-popover';
      popover.setAttribute('role', 'dialog');
      popover.setAttribute('aria-label', '注释');
      popover.addEventListener('click', (event) => { if (event.target.closest('.footnote-close')) close(true); });
      document.body.appendChild(popover);
    }
    popover.innerHTML = `<div class="footnote-popover-copy">${trigger._noteHtml}</div><button type="button" class="footnote-close" aria-label="关闭注释">×</button>`;
    activeTrigger = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    popover.hidden = false;
    popover.scrollTop = 0;
    const anchor = trigger.getBoundingClientRect();
    const box = popover.getBoundingClientRect();
    const edge = 12;
    const left = Math.max(edge, Math.min(anchor.left, window.innerWidth - box.width - edge));
    const maxTop = Math.max(edge, window.innerHeight - box.height - edge);
    let top = anchor.bottom + 8;
    if (top > maxTop) top = anchor.top - box.height - 8;
    popover.style.left = `${left}px`;
    popover.style.top = `${Math.max(edge, Math.min(top, maxTop))}px`;
    if (keyboard) popover.querySelector('button').focus({ preventScroll: true });
  }

  function button(label, note) {
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'footnote-trigger';
    trigger.textContent = label;
    trigger.setAttribute('aria-label', `查看注释 ${label}`);
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', 'reader-note-popover');
    trigger.setAttribute('aria-expanded', 'false');
    trigger._noteHtml = note.html;
    trigger.addEventListener('click', (event) => { event.stopPropagation(); show(trigger, event.detail === 0); });
    return trigger;
  }

  function isExponent(sup) {
    if (sup.closest('math,.math,.katex,mjx-container,code,pre')) return true;
    const previous = sup.previousSibling;
    return previous?.nodeType === Node.TEXT_NODE && /(?:\b[A-Za-z]|[0-9]+|\))$/.test(previous.textContent) && /^[-+−]?\d+$/.test(sup.textContent.trim());
  }

  async function prepare(target, book) {
    const ticket = epoch;
    const external = await bookDefinitions(book);
    if (ticket !== epoch) return;
    const local = collectDefinitions(target);
    const definitionNodes = new Set(local.flatMap((note) => note.nodes));
    const consumed = new Set();
    const lookup = (marker, reference) => {
      const noteKey = key(marker);
      // Reflowed paragraphs can cross printed pages in this edition.
      // Use its authored page-scoped IDs; never guess an unresolved marker.
      if (book.id === 'socialist-political-economy-shanghai-1976' && reference.matches?.('sup')) {
        const href = reference.querySelector('a[href^="#"]')?.getAttribute('href');
        if (!href) return null;
        const id = href.slice(1);
        const exact = local.filter((note) => note.nodes.some((node) =>
          node.id === id || node.getAttribute('data-note-group') === id));
        return exact.find((note) => note.key === noteKey) || exact[0] || null;
      }
      const scope = reference.parentElement.closest('section.page') || target;
      const nearby = local.filter((note) => note.key === noteKey && note.scope === scope);
      if (nearby.length) return nearby.find((note) => reference.compareDocumentPosition(note.nodes[0]) & Node.DOCUMENT_POSITION_FOLLOWING) || nearby[0];
      const candidates = external.notes.filter((note) => note.key === noteKey);
      const unique = new Map(candidates.map((note) => [note.html, note]));
      return unique.size === 1 ? unique.values().next().value : null;
    };
    const insideDefinition = (node) => {
      for (let cur = node; cur && cur !== target; cur = cur.parentNode) {
        if (definitionNodes.has(cur)) return true;
      }
      return false;
    };
    target.querySelectorAll('sup').forEach((sup) => {
      if (insideDefinition(sup) || isExponent(sup)) return;
      const note = lookup(sup.textContent, sup);
      if (note) {
        sup.replaceWith(button(sup.textContent, note));
        (note.nodes || []).forEach((node) => consumed.add(node));
      } else if (!key(sup.textContent)) sup.replaceWith(...sup.childNodes);
    });
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (!node.parentElement.closest(`${noteContainers},sup,sub,button,a,code,pre,math`) && !insideDefinition(node)) textNodes.push(node);
    }
    textNodes.forEach((text) => {
      const matches = [...text.nodeValue.matchAll(/[［\[](?:原注\s*)?[0-9０-９]+[］\]]/g)];
      if (!matches.length) return;
      const fragment = document.createDocumentFragment();
      let offset = 0;
      let changed = false;
      matches.forEach((match) => {
        fragment.append(text.nodeValue.slice(offset, match.index));
        const note = lookup(match[0], text);
        if (note) {
          fragment.append(button(match[0], note));
          (note.nodes || []).forEach((definition) => consumed.add(definition));
          changed = true;
        } else fragment.append(match[0]);
        offset = match.index + match[0].length;
      });
      fragment.append(text.nodeValue.slice(offset));
      if (changed) text.replaceWith(fragment);
    });
    consumed.forEach((definition) => definition.remove());
    target.querySelectorAll(noteContainers).forEach((container) => {
      const body = container.cloneNode(true);
      body.querySelectorAll('summary').forEach((summary) => summary.remove());
      if (!body.textContent.trim()) container.remove();
    });
    extractPrefixInlineNotes(target);
    extractTrailingInlineNotes(target);
  }

  function escapeText(value) {
    return String(value).replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[char]));
  }

  function delimiterMatcher(openChar) {
    if (openChar === '（' || openChar === '(') {
      return { isOpen: (ch) => ch === '（' || ch === '(', isClose: (ch) => ch === '）' || ch === ')' };
    }
    if (openChar === '【') return { isOpen: (ch) => ch === '【', isClose: (ch) => ch === '】' };
    return { isOpen: (ch) => ch === '[', isClose: (ch) => ch === ']' };
  }

  function eligibleTextNodes(root, excludeBlocks = false) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const list = [];
    let current;
    while ((current = walker.nextNode())) {
      const parent = current.parentElement;
      if (!parent || parent.closest(inlineSkipSelector)) continue;
      if (excludeBlocks && parent.closest(`${inlineBlockSelector}, h1, h2, h3, h4, h5, h6`)) continue;
      if (current.nodeValue) list.push(current);
    }
    return list;
  }

  function inlineButtonLabel(qualifier) {
    return `[${qualifier}]`;
  }

  function formatInlineHtml(innerHtml, qualifier, includeQualifier) {
    const chunks = String(innerHtml).split(/<br\s*\/?>/i);
    const paragraphs = [];
    chunks.forEach((chunk) => {
      const clean = safeHtml(chunk).trim();
      if (!clean) return;
      const prefix = includeQualifier && paragraphs.length === 0 && qualifier !== '注'
        ? `<strong>${escapeText(qualifier)}：</strong>` : '';
      paragraphs.push(`<p>${prefix}${clean}</p>`);
    });
    return paragraphs.join('');
  }

  function findClosingPoint(nodes, startIndex, startOffset, matcher, initialDepth = 1, maxChars = Infinity) {
    let depth = initialDepth;
    let scanned = 0;
    for (let i = startIndex; i < nodes.length; i++) {
      const text = nodes[i].nodeValue;
      const begin = i === startIndex ? startOffset : 0;
      for (let pos = begin; pos < text.length; pos++) {
        if (++scanned > maxChars) return { node: null, offset: -1, depth };
        const ch = text[pos];
        if (matcher.isOpen(ch)) depth++;
        else if (matcher.isClose(ch)) {
          depth--;
          if (depth === 0) return { node: nodes[i], offset: pos, depth: 0 };
        }
      }
    }
    return { node: null, offset: -1, depth };
  }

  function advanceStartIndex(nodes, cursorNode, cursorOffset, scope) {
    if (!cursorNode) return { startIndex: 0, startOffset: 0 };
    if (cursorNode.nodeType === Node.TEXT_NODE && cursorNode.isConnected && scope.contains(cursorNode)) {
      return { startIndex: nodes.indexOf(cursorNode), startOffset: cursorOffset };
    }
    const nextIndex = nodes.findIndex((n) => Boolean(cursorNode.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING));
    return { startIndex: nextIndex, startOffset: 0 };
  }

  function scanPrefixInScope(scope, excludeBlocks, allowMultiP) {
    let cursorNode = null;
    let cursorOffset = 0;
    let guard = 0;
    while (guard++ < 300) {
      const nodes = eligibleTextNodes(scope, excludeBlocks);
      const { startIndex, startOffset } = advanceStartIndex(nodes, cursorNode, cursorOffset, scope);
      if (startIndex < 0) break;

      let matchNodeIndex = -1;
      let match = null;
      for (let i = startIndex; i < nodes.length; i++) {
        const offset = i === startIndex ? startOffset : 0;
        const found = nodes[i].nodeValue.slice(offset).match(inlinePrefixPattern);
        if (found) {
          matchNodeIndex = i;
          match = { index: offset + found.index, full: found[0], open: found[1], qualifier: found[2] };
          break;
        }
      }
      if (!match) break;

      const startNode = nodes[matchNodeIndex];
      const contentStart = match.index + match.full.length;
      const matcher = delimiterMatcher(match.open);
      const sameScopeEnd = findClosingPoint(nodes, matchNodeIndex, contentStart, matcher, 1, allowMultiP ? Infinity : 12000);

      if (sameScopeEnd.depth === 0) {
        const contentRange = document.createRange();
        contentRange.setStart(startNode, contentStart);
        contentRange.setEnd(sameScopeEnd.node, sameScopeEnd.offset);
        const temp = document.createElement('div');
        temp.append(contentRange.cloneContents());
        const noteHtml = formatInlineHtml(temp.innerHTML, match.qualifier, true);
        if (!noteHtml) {
          cursorNode = startNode;
          cursorOffset = contentStart;
          continue;
        }
        const fullRange = document.createRange();
        fullRange.setStart(startNode, match.index);
        fullRange.setEnd(sameScopeEnd.node, sameScopeEnd.offset + 1);
        fullRange.deleteContents();
        const trigger = button(inlineButtonLabel(match.qualifier), { html: noteHtml });
        fullRange.insertNode(trigger);
        cursorNode = trigger;
        cursorOffset = 0;
        continue;
      }

      let endBlock = null;
      let endPoint = null;
      const middleBlocks = [];
      if (allowMultiP && scope.tagName === 'P') {
        let depth = sameScopeEnd.depth;
        let totalChars = scope.textContent.length;
        let sibling = scope.nextElementSibling;
        let steps = 0;
        while (sibling && sibling.tagName === 'P' && !sibling.matches(noteContainers) && steps < 16 && totalChars < 12000) {
          totalChars += sibling.textContent.length;
          const sibNodes = eligibleTextNodes(sibling, false);
          const res = findClosingPoint(sibNodes, 0, 0, matcher, depth);
          if (res.depth === 0) {
            endBlock = sibling;
            endPoint = res;
            break;
          }
          depth = res.depth;
          middleBlocks.push(sibling);
          sibling = sibling.nextElementSibling;
          steps++;
        }
      }

      if (!endBlock || !endPoint) {
        cursorNode = startNode;
        cursorOffset = contentStart;
        continue;
      }

      const tailRange = document.createRange();
      tailRange.setStart(startNode, contentStart);
      tailRange.setEnd(scope, scope.childNodes.length);
      const tailDiv = document.createElement('div');
      tailDiv.append(tailRange.cloneContents());

      const headRange = document.createRange();
      headRange.setStart(endBlock, 0);
      headRange.setEnd(endPoint.node, endPoint.offset);
      const headDiv = document.createElement('div');
      headDiv.append(headRange.cloneContents());

      const rawSegments = [tailDiv.innerHTML, ...middleBlocks.map((el) => el.innerHTML), headDiv.innerHTML];
      const paragraphs = [];
      rawSegments.forEach((raw) => {
        const pHtml = formatInlineHtml(raw, match.qualifier, paragraphs.length === 0);
        if (pHtml) paragraphs.push(pHtml);
      });
      if (!paragraphs.length) {
        cursorNode = startNode;
        cursorOffset = contentStart;
        continue;
      }

      const afterRange = document.createRange();
      afterRange.setStart(endPoint.node, endPoint.offset + 1);
      afterRange.setEnd(endBlock, endBlock.childNodes.length);
      const trailingFragment = afterRange.extractContents();

      const removeTail = document.createRange();
      removeTail.setStart(startNode, match.index);
      removeTail.setEnd(scope, scope.childNodes.length);
      removeTail.deleteContents();

      const trigger = button(inlineButtonLabel(match.qualifier), { html: paragraphs.join('') });
      scope.append(trigger, trailingFragment);
      middleBlocks.forEach((el) => el.remove());
      endBlock.remove();
      cursorNode = trigger;
      cursorOffset = 0;
    }
  }

  function extractPrefixInlineNotes(target) {
    const blocks = Array.from(target.querySelectorAll(inlineBlockSelector));
    for (const startBlock of blocks) {
      if (!startBlock.isConnected || startBlock.closest(`${noteContainers}, code, pre, math`)) continue;
      scanPrefixInScope(startBlock, false, true);
    }
    // Also cover bare / <br>-separated prose outside <p>/<li>/<blockquote>/<dd>.
    scanPrefixInScope(target, true, false);
  }

  function hasBreakBetween(prevNode, nextNode) {
    const range = document.createRange();
    range.setStartAfter(prevNode);
    range.setEndBefore(nextNode);
    return Boolean(range.cloneContents().querySelector('br, hr, p, div, section, blockquote, li, h1, h2, h3, h4, h5, h6'));
  }

  function scanTrailingInScope(scope, excludeBlocks) {
    let cursorNode = null;
    let cursorOffset = 0;
    let guard = 0;
    while (guard++ < 300) {
      const nodes = eligibleTextNodes(scope, excludeBlocks);
      const { startIndex, startOffset } = advanceStartIndex(nodes, cursorNode, cursorOffset, scope);
      if (startIndex < 0) break;

      const stack = [];
      let matched = null;
      for (let i = startIndex; i < nodes.length && !matched; i++) {
        if (i > startIndex && excludeBlocks && hasBreakBetween(nodes[i - 1], nodes[i])) {
          stack.length = 0;
        }
        const text = nodes[i].nodeValue;
        const begin = i === startIndex ? startOffset : 0;
        for (let pos = begin; pos < text.length; pos++) {
          const ch = text[pos];
          if (ch === '（' || ch === '(') {
            stack.push({ node: nodes[i], offset: pos });
          } else if ((ch === '）' || ch === ')') && stack.length) {
            const opener = stack.pop();
            if (stack.length === 0) {
              const innerRange = document.createRange();
              innerRange.setStart(opener.node, opener.offset + 1);
              innerRange.setEnd(nodes[i], pos);
              const innerText = innerRange.toString().trim();
              const suffixMatch = innerText.length >= 4 && innerText.length <= 800 && innerText.match(trailingNoteSuffix);
              if (suffixMatch) {
                const temp = document.createElement('div');
                temp.append(innerRange.cloneContents());
                if (!temp.querySelector(inlineSkipSelector)) {
                  const noteHtml = formatInlineHtml(temp.innerHTML, suffixMatch[1], false);
                  if (noteHtml) {
                    matched = { opener, closeNode: nodes[i], closeOffset: pos, qualifier: suffixMatch[1], noteHtml };
                    break;
                  }
                }
              }
            }
          }
        }
      }
      if (!matched) break;
      const fullRange = document.createRange();
      fullRange.setStart(matched.opener.node, matched.opener.offset);
      fullRange.setEnd(matched.closeNode, matched.closeOffset + 1);
      fullRange.deleteContents();
      const trigger = button(inlineButtonLabel(matched.qualifier), { html: matched.noteHtml });
      fullRange.insertNode(trigger);
      cursorNode = trigger;
      cursorOffset = 0;
    }
  }

  function extractTrailingInlineNotes(target) {
    const blocks = Array.from(target.querySelectorAll(inlineBlockSelector));
    for (const block of blocks) {
      if (!block.isConnected || block.closest(`${noteContainers}, code, pre, math`)) continue;
      scanTrailingInScope(block, false);
    }
    scanTrailingInScope(target, true);
  }

  document.addEventListener('pointerdown', (event) => {
    if (activeTrigger && !event.target.closest('.footnote-trigger,.footnote-popover')) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && activeTrigger) {
      event.preventDefault();
      event.stopImmediatePropagation();
      close(true);
    }
  }, true);
  document.addEventListener('scroll', (event) => {
    if (activeTrigger && !(event.target instanceof Element && event.target.closest('.footnote-popover'))) close();
  }, true);
  window.addEventListener('resize', () => close());
  window.ReaderNotes = Object.freeze({ restoreMarkup, prepare, clear });
})();
