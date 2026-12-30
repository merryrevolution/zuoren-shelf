(() => {
  const shelf = document.querySelector('#shelf');
  const bookList = document.querySelector('#book-list');
  const authorIndexNav = document.querySelector('#author-index');
  const authorView = document.querySelector('#author-view');
  const authorTitle = document.querySelector('#author-title');
  const authorBio = document.querySelector('#author-bio');
  const authorPortrait = document.querySelector('#author-profile-portrait');
  let authorProfiles = {};
  const authorSummary = document.querySelector('#author-summary');
  const authorFeaturedList = document.querySelector('#author-featured-list');
  const authorFeaturedCount = document.querySelector('#author-featured-count');
  const authorFeaturedEmpty = document.querySelector('#author-featured-empty');
  const authorReferencesGroup = document.querySelector('#author-references-group');
  const authorReferences = document.querySelector('#author-references');
  const authorReferencesCount = document.querySelector('#author-references-count');
  const authorReferencesEmpty = document.querySelector('#author-references-empty');
  const authorClearFilters = document.querySelector('#author-clear-filters');
  const authorBack = document.querySelector('#author-back');
  const bookSearch = document.querySelector('#book-search');
  const bookSearchLabel = document.querySelector('label[for="book-search"]');
  const shelfCount = document.querySelector('#shelf-count');
  const categoryFilters = document.querySelector('#category-filters');
  const reader = document.querySelector('#reader');
  const desktopReader = document.querySelector('#desktop-reader');
  const mobileReader = document.querySelector('#mobile-reader');
  const desktopToc = document.querySelector('#desktop-toc');
  const desktopTocPanel = document.querySelector('#desktop-toc-panel');
  const desktopTocToggle = document.querySelector('#desktop-toc-toggle-button');
  const mobileToc = document.querySelector('#mobile-toc');
  const desktopContent = document.querySelector('#desktop-content');
  const mobileContent = document.querySelector('#mobile-content');
  const mobileViewport = document.querySelector('#mobile-reading-viewport');
  const mobileTocPanel = document.querySelector('#mobile-toc-panel');
  const mobileTocBackdrop = document.querySelector('#mobile-toc-backdrop');
  const mobileTocToggle = document.querySelector('#mobile-toc-toggle-button');
  const mobileTocClose = document.querySelector('#mobile-toc-close-button');
  const mobileBack = document.querySelector('#mobile-back-button');
  const desktopBack = document.querySelector('#back-button');
  const desktopPrevChapter = document.querySelector('#prev-button');
  const desktopNextChapter = document.querySelector('#next-button');
  const desktopShareButton = document.querySelector('#desktop-share-button');
  const mobileShareButton = document.querySelector('#mobile-share-button');
  const desktopDownloadButton = document.querySelector('#desktop-download-button');
  const mobileDownloadButton = document.querySelector('#mobile-download-button');
  const shareStatus = document.querySelector('#share-status');
  const shareDialog = document.querySelector('#share-dialog');
  const shareUrlInput = document.querySelector('#share-url');
  const shareCopyRetry = document.querySelector('#share-copy-retry');
  const downloadDialog = document.querySelector('#download-dialog');
  const downloadDialogTitle = document.querySelector('#download-dialog-title');
  const downloadDialogMeta = document.querySelector('#download-dialog-meta');
  const downloadDialogList = document.querySelector('#download-dialog-list');
  const downloadDialogNote = document.querySelector('#download-dialog-note');
  const routeNotice = document.querySelector('#route-notice');
  const modeQuery = window.matchMedia('(max-width: 700px)');
  const colorQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const metaDescription = document.querySelector('meta[name="description"]');
  const openGraphTitle = document.querySelector('meta[property="og:title"]');
  const openGraphDescription = document.querySelector('meta[property="og:description"]');
  const openGraphUrl = document.querySelector('meta[property="og:url"]');
  const canonicalLink = document.querySelector('link[rel="canonical"]');
  const homeTitle = document.title;
  const homeDescription = metaDescription?.content || '';
  const homeCanonical = canonicalLink?.href || window.location.href;

  function syncBrowserThemeColor() {
    themeColor.content = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
  }
  colorQuery.addEventListener('change', syncBrowserThemeColor);
  syncBrowserThemeColor();

  let books = [];
  let shelfBooks = [];
  let authorIndex = [];
  let authorIndexLoaded = false;
  let authorIndexPromise = null;
  let bookMetaById = {};
  const bookManifestCache = new Map();
  let categories = [];
  let searchDebounceTimer = null;
  let downloadManifest = {};
  let activeAuthor = null;
  let activeCategory = 'all';
  let currentBook = null;
  let current = 0;
  let readerMode = 'desktop';
  let renderToken = 0;
  let hideChromeTimer = null;
  let rendering = false;
  let lastPosition = null;
  let progressFrame = null;
  let progressTimer = null;
  let currentRouteKey = null;
  let shareStatusTimer = null;
  const routePositionPrefix = 'reading-desk:route-position:v1:';
  const progressPrefix = 'reading-desk:progress:v1:';
  const activeBookKey = 'reading-desk:active-book:v1';
  const fontPreferenceKey = 'reading-desk:font-family:v1';
  const sizePreferenceKey = 'reading-desk:font-size:v1';
  const spacingPreferenceKey = 'reading-desk:line-spacing:v1';
  const themePreferenceKey = 'reading-desk:theme:v1';
  let fontChoiceToken = 0;
  const blockSelector = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,summary,img';
  const sectionCache = new Map();

  window.bookCategoryById = Object.freeze({});

  const escapeText = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const isMobileReader = () => modeQuery.matches;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function siteBaseUrl() {
    const url = new URL('.', window.location.href);
    url.search = '';
    url.hash = '';
    return url;
  }

  function bookReaderUrl(book) {
    const firstSectionId = book.firstSectionId || book.sections?.find((section) => section.readerHidden !== true)?.id;
    const url = siteBaseUrl();
    url.searchParams.set('book', book.id);
    if (firstSectionId) url.searchParams.set('section', firstSectionId);
    return url.href;
  }

  function sectionReaderUrl(book, section) {
    const url = siteBaseUrl();
    url.searchParams.set('book', book.id);
    url.searchParams.set('section', section.id);
    return url.href;
  }

  function authorReaderUrl(author) {
    const url = siteBaseUrl();
    url.searchParams.set('author', author.id);
    return url.href;
  }

  function syncRouteMetadata() {
    let title = homeTitle;
    let description = homeDescription;
    let canonical = homeCanonical;
    if (currentBook) {
      const section = currentBook.type === 'scan' ? null : currentBook.sections[current];
      const sectionTitle = section?.title || (currentBook.type === 'scan' ? `第 ${current + 1} 页` : '在线阅读');
      title = `${sectionTitle}｜${currentBook.title}｜左人书架`;
      description = `在线阅读《${currentBook.title}》${sectionTitle}。作者/编者：${currentBook.author}。左人书架提供中文阅读版和可分享的章节链接。`;
      canonical = section ? sectionReaderUrl(currentBook, section) : bookReaderUrl(currentBook);
    } else if (activeAuthor) {
      const count = (activeAuthor.featuredWorks || []).length;
      title = `${activeAuthor.name}作品与文章｜左人书架`;
      description = `左人书架收录${activeAuthor.name}的中文著作与文章，列出 ${count} 项作品入口和对应在线阅读链接。`;
      canonical = authorReaderUrl(activeAuthor);
    }
    document.title = title;
    if (metaDescription) metaDescription.content = description;
    if (openGraphTitle) openGraphTitle.content = title;
    if (openGraphDescription) openGraphDescription.content = description;
    if (openGraphUrl) openGraphUrl.content = canonical;
    if (canonicalLink) canonicalLink.href = canonical;
  }

  function shouldInterceptLink(event) {
    return event.button === 0 && !event.defaultPrevented
      && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  }

  function readerSectionEntries(book) {
    return book.type === 'scan' ? [] : (book.sections || [])
      .map((section, index) => ({ section, index }))
      .filter(({ section }) => section.readerHidden !== true);
  }

  function visibleSectionIndex(book, requestedIndex) {
    if (book.type === 'scan') return clamp(requestedIndex, 0, book.pageCount - 1);
    const entries = readerSectionEntries(book);
    if (!entries.length) return -1;
    const exact = entries.find((entry) => entry.index === requestedIndex);
    if (exact) return exact.index;
    return entries.find((entry) => entry.index > requestedIndex)?.index
      ?? entries.filter((entry) => entry.index < requestedIndex).at(-1)?.index
      ?? entries[0].index;
  }

  function visibleSectionPosition(book, index) {
    if (book.type === 'scan') return { position: index, total: book.pageCount };
    const entries = readerSectionEntries(book);
    const position = entries.findIndex((entry) => entry.index === index);
    return { position: Math.max(0, position), total: entries.length };
  }

  function adjacentSectionIndex(book, index, direction) {
    if (book.type === 'scan') return clamp(index + direction, 0, book.pageCount - 1);
    const entries = readerSectionEntries(book);
    if (!entries.length) return -1;
    const position = entries.findIndex((entry) => entry.index === index);
    return entries[clamp(position + direction, 0, entries.length - 1)]?.index ?? index;
  }

  function historyStateObject() {
    const state = window.history.state;
    return state && typeof state === 'object' && !Array.isArray(state) ? { ...state } : {};
  }

  function newRouteKey() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }

  function ensureRouteKey() {
    const state = historyStateObject();
    if (state.zuorenRouteKey) {
      currentRouteKey = state.zuorenRouteKey;
      return currentRouteKey;
    }
    currentRouteKey = newRouteKey();
    window.history.replaceState({ ...state, zuorenRouteKey: currentRouteKey }, '', window.location.href);
    return currentRouteKey;
  }

  function writeReaderLocation(historyMode = 'replace') {
    if (!currentBook) return;
    const url = new URL(window.location.href);
    url.searchParams.set('book', currentBook.id);
    const sectionId = currentBook.type === 'scan'
      ? String(current + 1)
      : currentBook.sections[current]?.id;
    if (sectionId) url.searchParams.set('section', sectionId);
    else url.searchParams.delete('section');
    if (activeAuthor) url.searchParams.set('author', activeAuthor.id);
    else url.searchParams.delete('author');
    const state = historyStateObject();
    currentRouteKey = historyMode === 'push' || !state.zuorenRouteKey
      ? newRouteKey() : state.zuorenRouteKey;
    const nextState = { ...state, zuorenRouteKey: currentRouteKey };
    if (historyMode === 'push') window.history.pushState(nextState, '', url);
    else window.history.replaceState(nextState, '', url);
  }

  function writeShelfLocation() {
    const url = new URL(window.location.href);
    url.searchParams.delete('book');
    url.searchParams.delete('section');
    const state = historyStateObject();
    currentRouteKey = newRouteKey();
    window.history.replaceState({ ...state, zuorenRouteKey: currentRouteKey }, '', url);
  }

  function routePositionFor(routeKey, book, sectionId) {
    if (!routeKey) return null;
    try {
      const saved = JSON.parse(sessionStorage.getItem(routePositionPrefix + routeKey));
      if (saved?.bookId !== book.id || saved?.sectionId !== sectionId) return null;
      return saved.position || null;
    } catch { return null; }
  }

  function persistRoutePosition() {
    if (!currentBook || !currentRouteKey || !lastPosition) return;
    const sectionId = currentBook.type === 'scan' ? String(current + 1) : currentBook.sections[current]?.id;
    try {
      sessionStorage.setItem(routePositionPrefix + currentRouteKey, JSON.stringify({
        bookId: currentBook.id, sectionId, position: lastPosition
      }));
    } catch { /* Sharing and reading still work if this tab cannot store its position. */ }
  }

  function showRouteNotice(message) {
    routeNotice.textContent = message || '';
    routeNotice.hidden = !message;
  }

  function clearReaderForLocationChange() {
    if (!reader.classList.contains('is-hidden')) {
      rememberPosition();
      persistProgress();
      ReaderNotes.clear();
      ++renderToken;
      rendering = false;
      closeToc(false);
      writeStored(activeBookKey, null);
    }
    currentBook = null;
    reader.classList.add('is-hidden');
    shelf.classList.remove('is-hidden');
    document.body.classList.remove('book-open', 'mobile-reader-open', 'mobile-toc-open');
    setMobileChrome(false);
  }

  async function loadAuthorIndex() {
    if (authorIndexLoaded) return;
    if (!authorIndexPromise) {
      authorIndexPromise = fetch('author-index.json').then(async (res) => {
        if (!res.ok) throw new Error('author index unavailable');
        const data = await res.json();
        authorProfiles = data.authorProfiles && typeof data.authorProfiles === 'object' ? data.authorProfiles : {};
        authorIndex = Array.isArray(data.authorIndex) ? data.authorIndex : [];
        bookMetaById = data.bookMetaById && typeof data.bookMetaById === 'object' ? data.bookMetaById : {};
        authorIndexLoaded = true;
      }).catch((err) => {
        authorIndexPromise = null;
        throw err;
      });
    }
    return authorIndexPromise;
  }

  async function loadBookManifest(bookId) {
    if (!bookId) return null;
    if (bookManifestCache.has(bookId)) return bookManifestCache.get(bookId);
    const promise = fetch(`books/${encodeURIComponent(bookId)}/manifest.json`).then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.id) bookMetaById[data.id] = data;
      return data;
    }).catch(() => {
      bookManifestCache.delete(bookId);
      return null;
    });
    bookManifestCache.set(bookId, promise);
    return promise;
  }

  function findBookMeta(bookId) {
    return bookMetaById[bookId] || books.find((item) => item.id === bookId) || null;
  }

  async function applyLocation({ initial = false, state = window.history.state } = {}) {
    const params = new URLSearchParams(window.location.search);
    const requestedAuthor = params.get('author');
    const requestedBookId = params.get('book');
    const requestedSectionId = params.get('section');
    if (requestedAuthor) {
      try { await loadAuthorIndex(); } catch { /* Author view gracefully falls back if unavailable. */ }
    }
    activeAuthor = requestedAuthor ? (authorIndex.find((entry) => entry.id === requestedAuthor) || null) : null;
    if (activeAuthor?.id === 'mao') {
      try { await loadBookManifest('mao-selected'); } catch { /* Rendered empty state handles failure. */ }
    }
    showRouteNotice('');
    if (!initial && currentBook && !reader.classList.contains('is-hidden')) {
      rememberPosition();
      persistProgress();
    }
    const routeState = state && typeof state === 'object' ? state : {};
    const nextRouteKey = routeState.zuorenRouteKey || null;

    if (params.has('book')) {
      const requestedBook = requestedBookId ? await loadBookManifest(requestedBookId) : null;
      const sectionExists = requestedBook?.type === 'scan'
        ? true
        : requestedBook?.sections?.some((section) => section.id === requestedSectionId);
      if (!requestedBook) {
        clearReaderForLocationChange();
        currentRouteKey = nextRouteKey;
        if (!currentRouteKey) ensureRouteKey();
        renderShelf();
        writeShelfLocation();
        showRouteNotice('链接中的书籍标识无效，已返回书架。');
        return;
      }
      if (requestedBook.type !== 'scan' && !readerSectionEntries(requestedBook).length) {
        currentRouteKey = nextRouteKey;
        if (!currentRouteKey) ensureRouteKey();
        renderShelf();
        await openReader(requestedBook, requestedSectionId, { historyMode: 'none' });
        return;
      }
      if (requestedBook.type !== 'scan' && (!requestedSectionId || !sectionExists)) {
        clearReaderForLocationChange();
        currentRouteKey = nextRouteKey;
        if (!currentRouteKey) ensureRouteKey();
        renderShelf();
        writeShelfLocation();
        showRouteNotice('链接中的章节标识无效，已返回书架。');
        return;
      }
      currentRouteKey = nextRouteKey;
      if (!currentRouteKey) ensureRouteKey();
      renderShelf();
      const requestedSection = requestedBook.type === 'scan'
        ? null : requestedBook.sections.find((section) => section.id === requestedSectionId);
      const position = requestedSection?.readerHidden
        ? null : routePositionFor(currentRouteKey, requestedBook, requestedSectionId);
      if (requestedSection?.readerHidden) {
        showRouteNotice(`《${requestedBook.title}》的原书目录页已隐藏，已跳到正文。`);
      }
      await openReader(requestedBook, requestedSectionId, { historyMode: 'none', position });
      return;
    }

    clearReaderForLocationChange();
    currentRouteKey = nextRouteKey;
    if (!currentRouteKey) ensureRouteKey();
    renderShelf();
    if (initial && !params.has('author')) {
      const activeBook = readStored(activeBookKey);
      if (activeBook && findBookMeta(activeBook)) {
        await openReader(activeBook, null, { historyMode: 'replace' });
      }
    }
  }

  async function loadBooks() {
    const [response, manifest] = await Promise.all([
      fetch('shelf-index.json'),
      fetch('downloads-manifest.json').then((res) => (res.ok ? res.json() : null)).catch(() => null)
    ]);
    if (!response.ok) throw new Error('books unavailable');
    const data = await response.json();
    categories = Array.isArray(data.categories) ? data.categories : [];
    window.bookCategoryById = Object.freeze(data.bookCategoryById && typeof data.bookCategoryById === 'object' ? data.bookCategoryById : {});
    shelfBooks = Array.isArray(data.books) ? data.books : [];
    books = shelfBooks;
    shelfBooks.forEach((book) => { bookMetaById[book.id] = book; });
    downloadManifest = manifest?.books && typeof manifest.books === 'object' ? manifest.books : {};
    renderCategoryFilters();
    await applyLocation({ initial: true });
  }

  function renderCategoryFilters() {
    categoryFilters.innerHTML = categories.map((category) => {
      const count = category.id === 'all'
        ? shelfBooks.length
        : shelfBooks.filter((book) => window.bookCategoryById[book.id] === category.id).length;
      return `<button class="category-filter" type="button" data-category="${category.id}" aria-pressed="${category.id === activeCategory}">${category.label}<span aria-hidden="true">${count}</span></button>`;
    }).join('');
  }
  categoryFilters.addEventListener('click', (event) => {
    const button = event.target.closest('[data-category]');
    if (!button) return;
    activeCategory = button.dataset.category;
    categoryFilters.querySelectorAll('[data-category]').forEach((filter) => {
      filter.setAttribute('aria-pressed', String(filter.dataset.category === activeCategory));
    });
    renderShelf();
  });


  function filteredBooks(ids, terms) {
    const source = ids === null ? shelfBooks : ids.map((id) => findBookMeta(id)).filter(Boolean);
    return source.map((book, index) => ({ book, index, saved: readProgress(book) }))
      .filter(({ book }) => ids !== null || !book.authorOnly)
      .filter(({ book }) => activeCategory === 'all' || window.bookCategoryById[book.id] === activeCategory)
      .filter(({ book }) => terms.every((term) => `${book.title} ${book.author}`.toLocaleLowerCase().includes(term)))
      .sort((a, b) => Number(Boolean(b.saved)) - Number(Boolean(a.saved)) || a.index - b.index);
  }

  function formatFileSize(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function sanitizeFilename(name) {
    return String(name || 'book').replace(/[\\/:*?"<>|]/g, (c) => ({
      '\\': '＼', '/': '／', ':': '：', '*': '＊', '?': '？', '"': '＂', '<': '＜', '>': '＞', '|': '｜'
    }[c])).trim() || 'book';
  }

  function bookHasDownload(book) {
    if (!book) return false;
    return (Array.isArray(downloadManifest[book.id]) && downloadManifest[book.id].length > 0) || book.type !== 'scan';
  }

  function renderBookCards(target, items) {
    target.innerHTML = items.length ? items.map(({ book, saved }) => {
      const downloadBtn = bookHasDownload(book)
        ? `<button class="download-button" type="button" data-download-book="${escapeText(book.id)}" aria-label="下载《${escapeText(book.title)}》">下载</button>`
        : '';
      return `<article class="book-card ${saved ? 'ready' : ''}"><div class="book-face"><h2>${escapeText(book.title)}</h2><p class="book-byline">${escapeText(book.author)}</p></div><div class="book-foot">${downloadBtn}<a class="open-button" href="${escapeText(bookReaderUrl(book))}" data-book-id="${escapeText(book.id)}" aria-label="${saved ? '继续阅读' : '开始阅读'}《${escapeText(book.title)}》">${saved ? '继续阅读' : '开始阅读'}</a></div></article>`;
    }).join('') : '';
  }

  function handleBookCardClick(event) {
    const downloadButton = event.target.closest('[data-download-book]');
    if (downloadButton) {
      const bookId = downloadButton.dataset.downloadBook;
      const meta = findBookMeta(bookId);
      if (meta) openDownloadDialog(meta);
      return;
    }
    const link = event.target.closest('[data-book-id]');
    if (!link || !shouldInterceptLink(event)) return;
    event.preventDefault();
    openReader(link.dataset.bookId);
  }
  bookList.addEventListener('click', handleBookCardClick);
  authorReferences.addEventListener('click', handleBookCardClick);

  function authorWorkLink(work, label, attributes = '') {
    const book = findBookMeta(work.bookId);
    if (book && work.sectionId) {
      const sectionOk = !Array.isArray(book.sections)
        || book.sections.some((item) => item.id === work.sectionId && item.readerHidden !== true);
      if (sectionOk) {
        const url = new URL(window.location.href);
        url.searchParams.set('author', activeAuthor.id);
        url.searchParams.set('book', book.id);
        url.searchParams.set('section', work.sectionId);
        return `<a href="${escapeText(`${url.pathname}${url.search}`)}"${attributes}>${escapeText(label)}</a>`;
      }
    }
    if (work.url) return `<a href="${escapeText(work.url)}" target="_blank" rel="noopener noreferrer"${attributes}>${escapeText(label)}</a>`;
    return `<span>${escapeText(label)}</span>`;
  }

  function renderAuthorFeaturedWorks(entry, terms) {
    const authorCategory = { marx: 'classics', engels: 'classics', lenin: 'classics', stalin: 'classics', mao: 'classics' }[entry.id];
    if (entry.id === 'mao') return renderMaoWorks(entry, terms);
    document.querySelector('#author-featured-title').firstChild.nodeValue = '作品与文章 · 按时间排列 ';
    const allFeaturedWorks = entry.featuredWorks || [];
    const groupTitles = new Map();
    allFeaturedWorks.forEach((work) => {
      const group = typeof work.dedupeGroup === 'string' ? work.dedupeGroup.trim() : '';
      if (!group) return;
      const titles = groupTitles.get(group) || [];
      titles.push(work.title, ...(work.searchAliases || []));
      groupTitles.set(group, titles);
    });
    const featuredWorks = allFeaturedWorks
      .filter((work) => {
        const inCategory = activeCategory === 'all' || authorCategory === activeCategory;
        const group = typeof work.dedupeGroup === 'string' ? work.dedupeGroup.trim() : '';
        const searchableTitles = group ? groupTitles.get(group) : [work.title, ...(work.searchAliases || [])];
        return inCategory && terms.every((term) => searchableTitles.some((title) => title.toLocaleLowerCase().includes(term)));
      })
      .sort((a, b) => {
        const yearA = Number(a.sortYear || String(a.year || '').match(/\d{4}/)?.[0] || Infinity);
        const yearB = Number(b.sortYear || String(b.year || '').match(/\d{4}/)?.[0] || Infinity);
        return yearA - yearB;
      });
    const uniqueWorks = dedupeAuthorWorks(featuredWorks);
    authorFeaturedCount.textContent = `（${uniqueWorks.length}）`;
    authorFeaturedEmpty.classList.toggle('is-hidden', uniqueWorks.length > 0);
    authorFeaturedEmpty.textContent = (entry.featuredWorks || []).length
      ? '当前搜索和分类没有匹配的作品。'
      : '暂未收录可在线阅读的作品。';
    authorFeaturedList.innerHTML = uniqueWorks.map((work) => {
      const year = work.year ? `<span class="featured-year">${escapeText(work.year)}</span>` : '';
      const priority = work.recommendation ? ` aria-label="重点篇目：${escapeText(work.title)}"` : '';
      return `<li${work.recommendation ? ' class="is-priority"' : ''}>${year}<div class="featured-work">${authorWorkLink(work, work.title, priority)}</div></li>`;
    }).join('');
    return uniqueWorks.length;
  }

  function dedupeAuthorWorks(works) {
    const positions = new Map();
    const visible = [];
    works.forEach((work) => {
      const group = typeof work.dedupeGroup === 'string' ? work.dedupeGroup.trim() : '';
      const key = group
        ? `group:${group}`
        : `${work.bookId || work.url}|${work.title.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu, '')}`;
      const existingIndex = positions.get(key);
      if (existingIndex === undefined) {
        positions.set(key, visible.length);
        visible.push(work);
      } else if (work.recommendation && !visible[existingIndex].recommendation) {
        visible[existingIndex] = work;
      }
    });
    return visible;
  }

  function renderMaoWorks(entry, terms) {
    const selectedPromise = bookManifestCache.get('mao-selected');
    let selected = null;
    if (selectedPromise) {
      // If still a Promise, trigger a rerender once resolved
      selectedPromise.then((data) => {
        if (data && activeAuthor?.id === 'mao' && !authorFeaturedList.children.length) renderShelf();
      });
    }
    selected = bookMetaById['mao-selected']?.sections ? bookMetaById['mao-selected'] : null;
    if (!selected) {
      loadBookManifest('mao-selected').then((data) => {
        if (!data) return;
        bookMetaById['mao-selected'] = data;
        if (activeAuthor?.id === 'mao') renderShelf();
      });
      authorFeaturedCount.textContent = '（…）';
      authorFeaturedList.innerHTML = '';
      return 0;
    }
    const normalizeTitle = (title) => title.normalize('NFKC').replace(/刘易斯/g, '路易斯').replace(/[\s\p{P}\p{S}]/gu, '');
    const bySection = new Map((entry.featuredWorks || []).filter((work) => work.bookId === selected.id).map((work) => [work.sectionId, work]));
    const selectedTitles = new Set(selected.sections.filter((section) => section.level === 2).map((section) => normalizeTitle(section.title)));
    const isOtherEditionOfSelected = (work) => {
      if (work.bookId === selected.id) return false;
      const title = work.title.normalize('NFKC');
      const unabridged = /^〔未删节本〕/.test(title);
      const suffix = /[（(](?:原始版本|原版|讲话稿|异译本|异译|繁体(?:版)?|译本|版本[一-三\d]?|修订(?:本|版)|删节(?:本|版)|手稿|原稿)[）)]$/;
      const explicitEdition = unabridged || suffix.test(title);
      const candidates = [title.replace(/^〔未删节本〕/, '').replace(suffix, '')];
      if (unabridged) {
        const baseTitle = candidates[0].split(/[—–―]/, 1)[0];
        candidates.push(baseTitle, baseTitle.replace(/与/g, '和'));
      }
      return candidates.some((candidate) => selectedTitles.has(normalizeTitle(candidate))) || (explicitEdition && candidates.some((candidate) => selectedTitles.has(normalizeTitle(candidate.replace(/与/g, '和')))));
    };
    const groups = [];
    for (const section of selected.sections) {
      if (section.level === 0 && /^第[一二三四五六七]卷/.test(section.title)) groups.push({ title: section.title, works: [] });
      else if (section.level === 2 && groups.length) {
        const original = bySection.get(section.id);
        groups[groups.length - 1].works.push({ ...original, title: section.title, bookId: selected.id, sectionId: section.id });
      }
    }
    const extras = (entry.featuredWorks || []).filter((work) => work.bookId !== selected.id && !isOtherEditionOfSelected(work));
    groups.push({ title: '选集外文章', works: extras });
    let count = 0;
    const html = groups.map((group) => {
      const works = group.works.filter((work) => {
        const titles = [work.title, ...(work.searchAliases || [])];
        return terms.every((term) => titles.some((title) => title.toLocaleLowerCase().includes(term)));
      });
      if (!works.length) return '';
      count += works.length;
      const rows = works.map((work) => {
        const year = work.year ? `<span class="featured-year">${escapeText(work.year)}</span>` : '<span></span>';
        const priorityClass = work.recommendation ? ' class="is-priority"' : '';
        const priority = work.recommendation ? ` aria-label="重点篇目：${escapeText(work.title)}"` : '';
        return `<li${priorityClass}>${year}<div class="featured-work">${authorWorkLink(work, work.title, priority)}</div></li>`;
      }).join('');
      return `<li class="author-volume"><h4>${escapeText(group.title)}</h4></li>${rows}`;
    }).join('');
    document.querySelector('#author-featured-title').firstChild.nodeValue = '作品与文章 · 按选集排列 ';
    authorFeaturedList.innerHTML = html;
    authorFeaturedCount.textContent = `（${count}）`;
    authorFeaturedEmpty.classList.toggle('is-hidden', count > 0);
    authorFeaturedEmpty.textContent = '当前搜索没有匹配的作品。';
    return count;
  }

  function renderShelf() {
    const terms = bookSearch.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const filterActive = terms.length > 0 || activeCategory !== 'all';
    const entry = activeAuthor;
    authorIndexNav.hidden = Boolean(entry) || activeCategory !== 'all';
    categoryFilters.hidden = Boolean(entry);
    document.body.classList.toggle('author-page', Boolean(entry));
    bookSearch.placeholder = entry ? '搜索作品或文章' : '书名或作者';
    bookSearchLabel.textContent = entry ? `搜索${entry.name}的作品` : '找一本书';
    bookList.classList.toggle('is-hidden', Boolean(entry));
    authorView.classList.toggle('is-hidden', !entry);
    if (!entry) {
      const visible = filteredBooks(null, terms);
      shelfCount.textContent = filterActive ? `找到 ${visible.length} 本` : `共 ${shelfBooks.length} 本`;
      if (visible.length) renderBookCards(bookList, visible);
      else bookList.innerHTML = '<p class="shelf-empty">没有找到这本书，试试书名中的其他字或作者名。</p>';
      syncRouteMetadata();
      return;
    }

    const references = filteredBooks(entry.referenceIds, terms);
    authorTitle.textContent = entry.name;
    authorBio.textContent = authorProfiles[entry.id] || '';
    authorPortrait.className = `author-portrait author-profile-portrait portrait-${entry.id}`;
    const authoredCount = entry.id === 'mao' ? (entry.featuredWorks || []).length : dedupeAuthorWorks(entry.featuredWorks || []).length;
    authorSummary.textContent = entry.id === 'mao'
      ? '先按本地《毛泽东选集》的卷次和篇目排列，再列出选集外文章与其他版本。第六、七卷为静火版。'
      : `本地收录 ${authoredCount} 项作品与文章，按写作或发表时间排列。`;
    authorReferencesCount.textContent = `（${references.length}）`;
    const visibleWorks = renderAuthorFeaturedWorks(entry, terms);
    authorReferencesGroup.classList.toggle('is-hidden', entry.referenceIds.length === 0);
    authorClearFilters.classList.toggle('is-hidden', !filterActive);
    authorReferencesEmpty.classList.toggle('is-hidden', entry.referenceIds.length === 0 || references.length > 0);
    authorReferencesEmpty.textContent = '当前搜索和分类没有匹配的相关书目。';
    shelfCount.textContent = filterActive
      ? `筛选结果：${visibleWorks} 项作品，${references.length} 项相关书目`
      : `${entry.name}：${entry.id === 'mao' ? visibleWorks : authoredCount} 项作品，${references.length} 项相关书目`;
    if (entry.referenceIds.length) renderBookCards(authorReferences, references);
    syncRouteMetadata();
  }

  function renderToc() {
    if (!currentBook) return;
    const visibleSections = currentBook.type === 'scan' ? [] : readerSectionEntries(currentBook);
    const tocSections = visibleSections.filter(({ section }) => !/^注释$/.test(section.title.trim()));
    const hasToc = currentBook.type === 'scan' || tocSections.length > 1;
    desktopTocPanel.hidden = !hasToc;
    desktopTocToggle.hidden = !hasToc;
    mobileTocToggle.hidden = !hasToc;
    desktopReader.classList.toggle('toc-unneeded', !hasToc);
    const numbering = [];
    const html = currentBook.type === 'scan'
      ? '<p class="toc-hint">使用下方章节按钮翻页</p>'
      : visibleSections.map(({ section, index }, visibleIndex) => {
        let level = clamp(Number(section.level) || 0, 0, 4);
        if (section.chapter) level = Math.max(level, 1);
        const newChapter = section.chapter && section.chapter !== visibleSections[visibleIndex - 1]?.section.chapter;
        let chapterHeading = '';
        if (newChapter) {
          numbering.length = Math.min(numbering.length, 1);
          if (!numbering.length) numbering.push(0);
          numbering[0]++;
          chapterHeading = `<h3 class="toc-group">${numbering[0]}. ${escapeText(section.chapter)}</h3>`;
        }
        while (numbering.length <= level) numbering.push(0);
        numbering.length = level + 1;
        numbering[level]++;
        for (let parent = 0; parent < level; parent++) numbering[parent] ||= 1;
        const number = numbering.slice(0, level + 1).join('.');
        const currentAttribute = index === current ? ' aria-current="page"' : '';
        return `${chapterHeading}<a class="toc-link ${index === current ? 'active' : ''}" href="${escapeText(sectionReaderUrl(currentBook, section))}" data-index="${index}" data-level="${level}"${currentAttribute}>${number}. ${escapeText(section.title)}</a>`;
      }).join('');
    desktopToc.innerHTML = html;
    mobileToc.innerHTML = html;
  }

  function syncActiveTocLink() {
    [desktopToc, mobileToc].forEach((nav) => {
      nav.querySelectorAll('.toc-link.active').forEach((el) => {
        el.classList.remove('active');
        el.removeAttribute('aria-current');
      });
      const active = nav.querySelector(`.toc-link[data-index="${current}"]`);
      if (active) {
        active.classList.add('active');
        active.setAttribute('aria-current', 'page');
      }
    });
  }

  function handleTocClick(event) {
    const link = event.target.closest('.toc-link');
    if (!link || !shouldInterceptLink(event)) return;
    event.preventDefault();
    closeToc(false);
    openSection(Number(link.dataset.index));
  }
  desktopToc.addEventListener('click', handleTocClick);
  mobileToc.addEventListener('click', handleTocClick);

  function setTocOpen(open, returnFocus = true) {
    const wasOpen = mobileTocPanel.classList.contains('is-open');
    if (open && readerMode !== 'mobile') return;
    if (open && !wasOpen) {
      rememberPosition();
      persistProgress();
    }
    mobileTocPanel.inert = !open;
    mobileViewport.inert = open;
    mobileReader.querySelector('.mobile-reader-head').inert = open;
    mobileTocPanel.setAttribute('aria-hidden', String(!open));
    if (open) mobileTocPanel.setAttribute('aria-modal', 'true');
    else mobileTocPanel.removeAttribute('aria-modal');
    mobileTocPanel.classList.toggle('is-open', open);
    mobileTocBackdrop.classList.toggle('is-open', open);
    mobileTocToggle.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('mobile-toc-open', open);
    if (open) {
      setMobileChrome(false);
      const active = mobileToc.querySelector('.active') || mobileTocClose;
      active.focus({ preventScroll: true });
      const rect = active.getBoundingClientRect();
      window.scrollTo({ top: Math.max(0, window.scrollY + rect.top + rect.height / 2 - window.innerHeight / 2), behavior: 'instant' });
    } else if (wasOpen) {
      if (readerMode === 'mobile') restorePosition(readerMode, lastPosition);
      if (returnFocus && readerMode === 'mobile') {
        setMobileChrome(true, true);
        mobileTocToggle.focus({ preventScroll: true });
      } else if (mobileTocPanel.contains(document.activeElement)) {
        document.activeElement.blur();
      }
    }
  }

  function closeToc(returnFocus = true) { setTocOpen(false, returnFocus); }

  function setDesktopTocCollapsed(collapsed) {
    desktopReader.classList.toggle('toc-collapsed', collapsed);
    desktopTocPanel.setAttribute('aria-hidden', String(collapsed));
    desktopTocPanel.inert = collapsed;
    desktopTocToggle.setAttribute('aria-expanded', String(!collapsed));
    desktopTocToggle.textContent = collapsed ? '展开目录' : '收起目录';
    writeStored('reading-desk:desktop-toc-collapsed:v1', collapsed);
  }

  function setMobileChrome(visible, autoHide = false) {
    mobileReader.classList.toggle('chrome-visible', visible);
    mobileReader.setAttribute('aria-label', visible ? '阅读控件已显示' : '阅读控件已隐藏');
    if (hideChromeTimer) window.clearTimeout(hideChromeTimer);
    if (visible && autoHide && isMobileReader()) hideChromeTimer = window.setTimeout(() => {
      if (!mobileTocPanel.classList.contains('is-open') && !mobileReader.querySelector('.settings[open]') && !mobileReader.querySelector('.mobile-reader-head :focus-visible')) setMobileChrome(false);
    }, 5000);
  }

  function syncBookMeta() {
    const total = currentBook.type === 'scan' ? currentBook.pageCount : visibleSectionPosition(currentBook, current).total;
    document.querySelector('#section-count').textContent = currentBook.type === 'scan'
      ? `${total} 页`
      : total === 0 ? '0 个可读章节' : `${total} 个阅读单元`;
    document.querySelector('#book-title').textContent = currentBook.title;
    document.querySelector('#book-author').textContent = currentBook.author;
    document.querySelector('#mobile-book-title').textContent = currentBook.title;
    const { position, total: visibleTotal } = currentBook.type === 'scan'
      ? { position: current, total }
      : visibleSectionPosition(currentBook, current);
    if (visibleTotal === 0) document.querySelector('#reading-position').textContent = '0 / 0';
    document.querySelector('#mobile-reading-position').textContent = `${position + 1} / ${visibleTotal}`;
    desktopPrevChapter.disabled = visibleTotal === 0 || position === 0;
    desktopNextChapter.disabled = visibleTotal === 0 || position === visibleTotal - 1;
    desktopShareButton.disabled = visibleTotal === 0;
    mobileShareButton.disabled = visibleTotal === 0;
    const canDownload = bookHasDownload(currentBook);
    desktopDownloadButton.hidden = !canDownload;
    mobileDownloadButton.hidden = !canDownload;
  }

  function syncSectionMeta() {
    if (current < 0) return;
    const title = currentBook.type === 'scan' ? `第 ${current + 1} 页` : currentBook.sections[current].title;
    document.querySelector('#section-title').textContent = title;
    document.querySelector('#mobile-section-title').textContent = title;
    const bodyIncludesTitle = currentBook.type !== 'scan' && currentBook.sections[current].bodyIncludesTitle === true;
    document.querySelector('#section-title').classList.toggle('is-hidden', bodyIncludesTitle);
    document.querySelector('#mobile-section-title').classList.toggle('is-hidden', bodyIncludesTitle);
    const { position, total } = visibleSectionPosition(currentBook, current);
    document.querySelector('#reading-position').textContent = `${position + 1} / ${total}`;
    document.querySelector('#desktop-scan-summary').classList.toggle('is-hidden', currentBook.type !== 'scan');
    document.querySelector('#mobile-scan-summary').classList.toggle('is-hidden', currentBook.type !== 'scan');
  }

  function readStored(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }

  function writeStored(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {
      document.querySelector('#progress-notice').hidden = false;
    }
  }

  function applyReadingFont(font, persist = false) {
    const legacyFont = font === 'song' ? 'source-han' : font;
    const allowed = ['system', 'source-han', 'fangsong', 'hanyi-shufang'];
    const selected = allowed.includes(legacyFont) ? legacyFont : 'hanyi-shufang';
    document.documentElement.dataset.readingFont = selected;
    document.querySelectorAll('button[data-reading-font]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.readingFont === selected));
    });
    if (persist) {
      try { localStorage.setItem(fontPreferenceKey, JSON.stringify(selected)); } catch { /* The current choice still applies for this visit. */ }
    }
  }

  function readingFontReady(font = document.documentElement.dataset.readingFont) {
    const families = { 'source-han': 'Source Han Serif SC Web', fangsong: 'Zhaoye FangSong', 'hanyi-shufang': 'Hanyi Shufang Local First' };
    const family = families[font];
    if (!family || !document.fonts?.load) return Promise.resolve(true);
    return document.fonts.load(`16px "${family}"`, '阅读字体测试')
      .then((faces) => faces.some((face) => face.status === 'loaded'))
      .catch(() => false);
  }

  function setPressed(selector, value, attribute) {
    document.querySelectorAll(selector).forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset[attribute] === value));
    });
  }

  function applyReadingSize(size, persist = false) {
    const sizes = { small: '1rem', medium: 'clamp(1.08rem, 1.8vw, 1.24rem)', large: 'clamp(1.28rem, 2.2vw, 1.5rem)' };
    const selected = Object.prototype.hasOwnProperty.call(sizes, size) ? size : 'medium';
    document.documentElement.style.setProperty('--reading-size', sizes[selected]);
    setPressed('button[data-size]', selected, 'size');
    if (persist) {
      try { localStorage.setItem(sizePreferenceKey, JSON.stringify(selected)); } catch { /* The current choice still applies for this visit. */ }
    }
  }

  function applyLineSpacing(spacing, persist = false) {
    const values = { tight: '1.75', normal: '2', wide: '2.25' };
    const selected = Object.prototype.hasOwnProperty.call(values, spacing) ? spacing : 'normal';
    document.documentElement.style.setProperty('--reading-leading', values[selected]);
    setPressed('button[data-spacing]', selected, 'spacing');
    if (persist) {
      try { localStorage.setItem(spacingPreferenceKey, JSON.stringify(selected)); } catch { /* The current choice still applies for this visit. */ }
    }
  }

  function applyTheme(theme, persist = false) {
    const selected = ['system', 'light', 'dark'].includes(theme) ? theme : 'system';
    if (selected === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = selected;
    setPressed('button[data-theme-choice]', selected, 'themeChoice');
    syncBrowserThemeColor();
    if (persist) {
      try { localStorage.setItem(themePreferenceKey, JSON.stringify(selected)); } catch { /* The current choice still applies for this visit. */ }
    }
  }

  applyTheme(readStored(themePreferenceKey));
  document.querySelectorAll('button[data-theme-choice]').forEach(button => button.addEventListener('click', () => applyTheme(button.dataset.themeChoice, true)));
  applyReadingFont(readStored(fontPreferenceKey));
  applyReadingSize(readStored(sizePreferenceKey));
  applyLineSpacing(readStored(spacingPreferenceKey));

  function sectionIdentity(book, index) {
    return book.type === 'scan' ? String(index) : book.sections[index].id;
  }

  function readProgress(book) {
    const saved = readStored(progressPrefix + book.id);
    if (!saved || saved.version !== 1 || typeof saved.sectionId !== 'string') return null;
    if (saved.source !== (book.sectionPath || book.pagePath)) return null;
    if (!Array.isArray(book.sections) && book.type !== 'scan') {
      return { ...saved, index: 0 };
    }
    const sectionId = book.type === 'scan' ? saved.sectionId : (book.progressAliases?.[saved.sectionId] || saved.sectionId);
    const index = book.type === 'scan' ? Number(sectionId) : book.sections.findIndex((s) => s.id === sectionId);
    const total = book.type === 'scan' ? book.pageCount : book.sections.length;
    if (!Number.isInteger(index) || index < 0 || index >= total) return null;
    return { ...saved, sectionId, index };
  }

  function contentFor(mode) { return mode === 'mobile' ? mobileContent : desktopContent; }

  function renderEmptyBookState() {
    ++renderToken;
    rendering = false;
    ReaderNotes.clear();
    document.querySelector('#section-title').classList.add('is-hidden');
    document.querySelector('#mobile-section-title').classList.add('is-hidden');
    document.querySelector('#section-title').textContent = '无可读章节';
    document.querySelector('#mobile-section-title').textContent = '无可读章节';
    const message = '<p class="empty-book-state" role="status">本书当前没有可阅读的正文内容。你可以返回书架选择其他书籍。</p>';
    [desktopContent, mobileContent].forEach((target) => {
      target.innerHTML = message;
      target.setAttribute('aria-busy', 'false');
    });
  }

  function readingTop(mode) {
    return mode === 'mobile' ? 12
      : document.querySelector('.topbar').getBoundingClientRect().bottom + desktopReader.querySelector('.reader-head').getBoundingClientRect().height + 12;
  }

  function sectionStart(mode) {
    if (mode === 'mobile') return 0;
    const title = document.querySelector('#section-title');
    const first = title.classList.contains('is-hidden') ? desktopContent : title;
    return Math.max(0, document.scrollingElement.scrollTop + first.getBoundingClientRect().top - readingTop(mode));
  }

  function readableBlock(el) {
    if (!el.getClientRects().length) return false;
    // Closed details descendants can have layout rectangles without being painted.
    for (let node = el.parentElement; node; node = node.parentElement) {
      if (node.tagName === 'DETAILS' && !node.open && !node.querySelector(':scope > summary')?.contains(el)) return false;
    }
    return true;
  }

  function capturePosition(mode = readerMode) {
    const content = contentFor(mode);
    const viewport = document.scrollingElement;
    const blocks = Array.from(content.querySelectorAll(blockSelector));
    const top = readingTop(mode);
    const block = blocks.findIndex((el) => readableBlock(el) && el.getBoundingClientRect().bottom > top);
    const rect = blocks[block]?.getBoundingClientRect();
    const max = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    return {
      atStart: viewport.scrollTop <= sectionStart(mode) + 2,
      block,
      fraction: rect ? clamp((top - rect.top) / Math.max(1, rect.height), 0, 1) : 0,
      gap: rect ? clamp(rect.top - top, 0, viewport.clientHeight) : 0,
      ratio: max ? clamp(viewport.scrollTop / max, 0, 1) : 0,
      openNotes: Array.from(content.querySelectorAll('details')).flatMap((el, i) => el.open ? [i] : [])
    };
  }

  function persistProgress() {
    window.clearTimeout(progressTimer);
    if (!currentBook || current < 0 || !lastPosition || reader.classList.contains('is-hidden')) return;
    persistRoutePosition();
    writeStored(progressPrefix + currentBook.id, {
      version: 1, source: currentBook.sectionPath || currentBook.pagePath,
      sectionId: sectionIdentity(currentBook, current), position: lastPosition
    });
  }

  function rememberPosition() {
    if (rendering || !currentBook || current < 0 || reader.classList.contains('is-hidden')) return;
    if (mobileTocPanel.classList.contains('is-open')) return;
    // A breakpoint event may arrive after CSS has already hidden the old surface.
    if ((isMobileReader() ? 'mobile' : 'desktop') !== readerMode) return;
    lastPosition = capturePosition();
  }

  function queueProgress() {
    if (progressFrame != null) return;
    progressFrame = requestAnimationFrame(() => {
      progressFrame = null;
      rememberPosition();
      window.clearTimeout(progressTimer);
      progressTimer = window.setTimeout(persistProgress, 250);
    });
  }

  function restorePosition(mode, saved) {
    const viewport = document.scrollingElement;
    let top = sectionStart(mode);
    if (saved && !saved.atStart) {
      const blocks = contentFor(mode).querySelectorAll(blockSelector);
      const block = Number.isInteger(saved.block) ? blocks[saved.block] : null;
      if (block && readableBlock(block)) {
        const rect = block.getBoundingClientRect();
        const fraction = Number.isFinite(saved.fraction) ? clamp(saved.fraction, 0, 1) : 0;
        const gap = Number.isFinite(saved.gap) ? clamp(saved.gap, 0, viewport.clientHeight) : 0;
        top = viewport.scrollTop + rect.top + fraction * rect.height - readingTop(mode) - gap;
      } else if (Number.isFinite(saved.ratio)) {
        top = clamp(saved.ratio, 0, 1) * Math.max(0, viewport.scrollHeight - viewport.clientHeight);
      }
    }
    window.scrollTo({ top, behavior: 'instant' });
  }

  function sectionCacheKey(section, book = currentBook) { return `${book.id}:${section.id}`; }

  async function getSectionHtml(section, book = currentBook) {
    const key = sectionCacheKey(section, book);
    if (!sectionCache.has(key)) {
      const response = await fetch(`${book.sectionPath}/${encodeURIComponent(section.id)}.json`);
      if (!response.ok) throw new Error('section unavailable');
      const data = await response.json();
      sectionCache.set(key, data.html);
    }
    return sectionCache.get(key);
  }

  function scanHtml(book, page) {
    const pageNumber = String(page + 1).padStart(3, '0');
    return `<div class="scan-frame"><img class="scan-page" src="${book.pagePath.replace('{page}', pageNumber)}" alt="${escapeText(book.title)} 第 ${page + 1} 页" /></div>`;
  }

  function wrapTables(target) {
    target.querySelectorAll('table').forEach((table) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'table-scroll';
      wrapper.setAttribute('role', 'region');
      wrapper.setAttribute('aria-label', '可横向滚动的表格');
      wrapper.setAttribute('tabindex', '0');
      table.parentNode.insertBefore(wrapper, table);
      wrapper.appendChild(table);
    });
  }


  function updateScanSummary() {
    if (!currentBook || currentBook.type !== 'scan') return;
    const text = `当前第 ${current + 1} 页，共 ${currentBook.pageCount} 页`;
    document.querySelector('#desktop-scan-summary').textContent = text;
    document.querySelector('#mobile-scan-summary').textContent = text;
  }

  async function renderSection(mode, saved = null, direction = 0) {
    if (current < 0) {
      renderEmptyBookState();
      return;
    }
    const token = ++renderToken;
    rendering = true;
    const target = contentFor(mode);
    target.classList.remove('page-turn-next', 'page-turn-prev');
    syncSectionMeta();
    updateScanSummary();
    ReaderNotes.clear();
    target.setAttribute('aria-busy', 'true');
    target.innerHTML = '<p class="loading-copy" role="status">正在打开这一节……</p>';
    try {
      const html = currentBook.type === 'scan' ? scanHtml(currentBook, current) : await getSectionHtml(currentBook.sections[current]);
      if (token !== renderToken) return;
      target.innerHTML = ReaderNotes.restoreMarkup(html);
      wrapTables(target);
      if (currentBook.type !== 'scan') await ReaderNotes.prepare(target, currentBook);
      if (token !== renderToken) return;
      // Some editions repeat the section title as their first content block.
      // Keep the source text and its anchors; hide only the generated title.
      let firstBlock = Array.from(target.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,blockquote'))
        .find((el) => !el.classList.contains('page-marker') && el.textContent.trim());
      const visibleHeadingText = (element) => {
        const copy = element.cloneNode(true);
        copy.querySelectorAll('sup').forEach((sup) => sup.remove());
        return copy.textContent;
      };
      const sectionTitle = currentBook.sections?.[current]?.title || '';
      const duplicateHeading = Boolean(firstBlock && ReaderHeadingMatcher.isDuplicateFirstTitle(
        sectionTitle, visibleHeadingText(firstBlock), firstBlock.tagName
      ));
      let duplicateHeadingSegments = [];
      if (!duplicateHeading && firstBlock && /^H[1-6]$/.test(firstBlock.tagName)) {
        const firstPage = firstBlock.closest('.page');
        const sourceBlocks = Array.from(target.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,blockquote'));
        const firstIndex = sourceBlocks.indexOf(firstBlock);
        const segments = [firstBlock];
        const texts = [visibleHeadingText(firstBlock)];
        for (const next of sourceBlocks.slice(firstIndex + 1)) {
          if (!/^H[1-6]$/.test(next.tagName) || (firstPage && next.closest('.page') !== firstPage) || segments.length >= 4) break;
          if ([...segments, next].some((heading) => heading.querySelector('a,button,details,input,select,textarea,[tabindex]'))) break;
          segments.push(next);
          texts.push(visibleHeadingText(next));
          if (ReaderHeadingMatcher.isDuplicateHeadingSequence(sectionTitle, texts, firstBlock.tagName)) {
            duplicateHeadingSegments = segments.slice();
            break;
          }
        }
      }
      if (duplicateHeading) {
        document.querySelector(mode === 'mobile' ? '#mobile-section-title' : '#section-title').classList.add('is-hidden');
        if (firstBlock.tagName === 'P') {
          const heading = document.createElement('h2');
          Array.from(firstBlock.attributes).forEach(({ name, value }) => heading.setAttribute(name, value));
          heading.classList.add('chapter-heading');
          heading.append(...firstBlock.childNodes);
          firstBlock.replaceWith(heading);
          firstBlock = heading;
        } else firstBlock.classList.add('chapter-heading');
      }
      if (duplicateHeadingSegments.length) duplicateHeadingSegments.forEach((heading) => {
        heading.classList.add('duplicate-chapter-title-segment');
        heading.setAttribute('aria-hidden', 'true');
      });
      // Treat source headings as children of the reader's generated section title.
      let previousHeadingLevel = 2;
      target.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((heading) => {
        const sourceLevel = Number(heading.tagName.slice(1));
        const level = duplicateHeading && heading === firstBlock
          ? 2
          : Math.max(3, Math.min(sourceLevel, previousHeadingLevel + 1));
        if (level !== sourceLevel) {
          const replacement = document.createElement(`h${level}`);
          Array.from(heading.attributes).forEach(({ name, value }) => replacement.setAttribute(name, value));
          const computed = getComputedStyle(heading);
          replacement.style.fontSize = computed.fontSize;
          replacement.style.marginBlockStart = computed.marginBlockStart;
          replacement.style.marginBlockEnd = computed.marginBlockEnd;
          replacement.style.lineHeight = computed.lineHeight;
          replacement.append(...heading.childNodes);
          heading.replaceWith(replacement);
        }
        previousHeadingLevel = level;
      });
      const notes = target.querySelectorAll('details');
      if (Array.isArray(saved?.openNotes)) saved.openNotes.forEach((i) => {
        if (Number.isInteger(i) && notes[i]) notes[i].open = true;
      });
      await Promise.all(Array.from(target.querySelectorAll('img')).map((img) => img.decode().catch(() => {})));
      if (direction) target.classList.add(direction > 0 ? 'page-turn-next' : 'page-turn-prev');
      requestAnimationFrame(() => {
        if (token !== renderToken || reader.classList.contains('is-hidden')) return;
        restorePosition(mode, saved);
        const restoredTop = document.scrollingElement.scrollTop;
        const bookAtRender = currentBook;
        const sectionAtRender = current;
        rendering = false;
        target.setAttribute('aria-busy', 'false');
        target.focus({ preventScroll: true });
        rememberPosition();
        persistProgress();
        if (saved && !saved.atStart && document.fonts?.ready && document.fonts.status !== 'loaded') {
          document.fonts.ready.then(() => {
            if (token !== renderToken || rendering || currentBook !== bookAtRender || current !== sectionAtRender
                || readerMode !== mode || reader.classList.contains('is-hidden')
                || mobileTocPanel.classList.contains('is-open')) return;
            if (Math.abs(document.scrollingElement.scrollTop - restoredTop) > 6) return;
            restorePosition(mode, saved);
            rememberPosition();
            persistProgress();
          }).catch(() => {});
        }
      });
    } catch {
      if (token === renderToken) {
        target.setAttribute('aria-busy', 'false');
        target.innerHTML = '<p class="loading-copy" role="status">这一节暂时无法打开，请点击目录后重试。</p>';
      }
    }
  }

  function activateReaderMode(force = false, saved = null) {
    if (!currentBook) return;
    const nextMode = isMobileReader() ? 'mobile' : 'desktop';
    if (!force && nextMode === readerMode) {
      return;
    }
    readerMode = nextMode;
    desktopReader.hidden = nextMode === 'mobile';
    mobileReader.hidden = nextMode !== 'mobile';
    document.body.classList.toggle('mobile-reader-open', nextMode === 'mobile');
    closeToc(false);
    setMobileChrome(false);
    renderSection(nextMode, saved);
  }

  function openSection(index) {
    if (!currentBook || current < 0) return;
    rememberPosition();
    persistProgress();
    const previousPosition = visibleSectionPosition(currentBook, current).position;
    const total = currentBook.type === 'scan' ? currentBook.pageCount : currentBook.sections.length;
    current = currentBook.type === 'scan'
      ? clamp(index, 0, total - 1)
      : visibleSectionIndex(currentBook, index);
    rendering = true;
    lastPosition = { atStart: true };
    writeReaderLocation('replace');
    syncRouteMetadata();
    persistProgress();
    syncActiveTocLink();
    syncBookMeta();
    const nextPosition = visibleSectionPosition(currentBook, current).position;
    renderSection(readerMode, null, Math.sign(nextPosition - previousPosition));
  }

  async function openReader(bookOrId, sectionId = null, { historyMode = 'push', position = null } = {}) {
    const resolved = typeof bookOrId === 'string'
      ? await loadBookManifest(bookOrId)
      : (Array.isArray(bookOrId?.sections) || bookOrId?.type === 'scan' ? bookOrId : await loadBookManifest(bookOrId?.id));
    if (!resolved) {
      showRouteNotice('这本书暂时无法打开，请稍后重试。');
      return;
    }
    bookMetaById[resolved.id] = resolved;
    currentBook = resolved;
    const saved = readProgress(currentBook);
    const requestedSectionIndex = sectionId && currentBook.type !== 'scan'
      ? currentBook.sections.findIndex((section) => section.id === sectionId)
      : -1;
    const requestedIndex = requestedSectionIndex >= 0 ? requestedSectionIndex : saved ? saved.index : 0;
    current = currentBook.type === 'scan' ? requestedIndex : visibleSectionIndex(currentBook, requestedIndex);
    const savedPosition = saved?.index === current ? saved.position : null;
    lastPosition = position || savedPosition || { atStart: true };
    rendering = true;
    if (historyMode === 'none') {
      ensureRouteKey();
      if (sectionId && currentBook.sections[current]?.id !== sectionId) writeReaderLocation('replace');
    }
    else writeReaderLocation(historyMode);
    syncRouteMetadata();
    writeStored(activeBookKey, currentBook.id);
    shelf.classList.add('is-hidden');
    reader.classList.remove('is-hidden');
    document.body.classList.add('book-open');
    renderToc();
    syncBookMeta();
    activateReaderMode(true, lastPosition);
  }

  function closeReader() {
    ReaderNotes.clear();
    rememberPosition();
    persistProgress();
    ++renderToken;
    rendering = false;
    closeToc(false);
    writeStored(activeBookKey, null);
    writeShelfLocation();
    reader.classList.add('is-hidden');
    shelf.classList.remove('is-hidden');
    document.body.classList.remove('book-open', 'mobile-reader-open', 'mobile-toc-open');
    setMobileChrome(false);
    const closedBookId = currentBook?.id;
    currentBook = null;
    renderShelf();
    syncRouteMetadata();
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (closedBookId) shelf.querySelector(`[data-book-id="${CSS.escape(closedBookId)}"]`)?.focus({ preventScroll: true });
  }

  function htmlToMarkdown(html) {
    const root = document.createElement('div');
    root.innerHTML = html;
    root.querySelectorAll('.page-marker').forEach((el) => el.remove());
    const inlineText = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent;
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const tag = node.tagName.toLowerCase();
      if (tag === 'br') return '\n';
      if (tag === 'img') {
        const src = node.getAttribute('src') || '';
        const alt = node.getAttribute('alt') || '';
        return src ? `![${alt}](${src})` : '';
      }
      const inner = Array.from(node.childNodes).map(inlineText).join('');
      if (tag === 'sup') return inner ? `^(${inner})` : '';
      if (tag === 'strong' || tag === 'b') return inner ? `**${inner}**` : '';
      if (tag === 'em' || tag === 'i') return inner ? `*${inner}*` : '';
      return inner;
    };
    const blocks = [];
    const walkBlock = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const t = node.textContent.trim();
        if (t) blocks.push(t);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const tag = node.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) {
        const level = Number(tag.slice(1));
        const text = inlineText(node).trim();
        if (text) blocks.push(`${'#'.repeat(Math.min(6, level + 1))} ${text}`);
        return;
      }
      if (tag === 'blockquote') {
        const lines = inlineText(node).trim().split(/\n+/).map((l) => `> ${l.trim()}`).join('\n');
        if (lines) blocks.push(lines);
        return;
      }
      if (tag === 'ul' || tag === 'ol') {
        const items = Array.from(node.children).map((li, i) => {
          const prefix = tag === 'ol' ? `${i + 1}. ` : '- ';
          return prefix + inlineText(li).trim();
        }).filter(Boolean).join('\n');
        if (items) blocks.push(items);
        return;
      }
      if (tag === 'p' || tag === 'li' || tag === 'figcaption') {
        const text = inlineText(node).trim();
        if (text) blocks.push(text);
        return;
      }
      if (tag === 'section' || tag === 'div' || tag === 'article' || tag === 'figure' || tag === 'aside' || tag === 'details') {
        Array.from(node.childNodes).forEach(walkBlock);
        return;
      }
      const fallback = inlineText(node).trim();
      if (fallback) blocks.push(fallback);
    };
    Array.from(root.childNodes).forEach(walkBlock);
    return blocks.join('\n\n');
  }

  async function exportBookAsMarkdown(bookOrMeta, button) {
    const book = Array.isArray(bookOrMeta?.sections) ? bookOrMeta : await loadBookManifest(bookOrMeta?.id);
    if (!book) {
      downloadDialogNote.textContent = '无法加载本书目录，请稍后重试。';
      downloadDialogNote.hidden = false;
      return;
    }
    const entries = readerSectionEntries(book);
    if (!entries.length) {
      downloadDialogNote.textContent = '本书暂无可导出的文本章节。';
      downloadDialogNote.hidden = false;
      return;
    }
    const prevLabel = button.textContent;
    button.disabled = true;
    button.textContent = `正在生成（0 / ${entries.length}）…`;
    downloadDialogNote.textContent = '正在汇总本书章节，请稍候…';
    downloadDialogNote.hidden = false;
    try {
      const parts = [`# ${book.title}`, `作者/编者：${book.author}`];
      const sectionMds = new Array(entries.length);
      const batchSize = 6;
      let done = 0;
      for (let start = 0; start < entries.length; start += batchSize) {
        const slice = entries.slice(start, start + batchSize);
        await Promise.all(slice.map(async ({ section }, offset) => {
          const rawHtml = await getSectionHtml(section, book);
          sectionMds[start + offset] = `## ${section.title}\n\n${htmlToMarkdown(rawHtml)}`;
          done++;
        }));
        button.textContent = `正在生成（${done} / ${entries.length}）…`;
      }
      parts.push(...sectionMds);
      const filename = `${sanitizeFilename(book.title)}.md`;
      const blob = new Blob([parts.join('\n\n') + '\n'], { type: 'text/markdown;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
      downloadDialogNote.textContent = `已生成并开始下载《${filename}》。`;
    } catch {
      downloadDialogNote.textContent = '生成 Markdown 失败，请检查网络后重试。';
    } finally {
      button.disabled = false;
      button.textContent = prevLabel;
    }
  }

  function openDownloadDialog(book) {
    if (!book) return;
    const entries = downloadManifest[book.id];
    downloadDialogTitle.textContent = `下载《${book.title}》`;
    downloadDialogMeta.textContent = book.author ? `作者/编者：${book.author}` : '';
    downloadDialogMeta.hidden = !book.author;

    if (Array.isArray(entries) && entries.length > 0) {
      downloadDialogList.innerHTML = entries.map((item) => `
        <div class="download-row">
          <span class="download-row-label">${escapeText(item.label || '全册')}</span>
          <div class="download-row-actions">
            <a class="download-action" href="${escapeText(encodeURI(item.md))}" download="${escapeText(item.mdName)}">Markdown (.md)<span class="download-size">${escapeText(formatFileSize(item.mdSize))}</span></a>
            <a class="download-action primary" href="${escapeText(encodeURI(item.pdf))}" download="${escapeText(item.pdfName)}">PDF 版<span class="download-size">${escapeText(formatFileSize(item.pdfSize))}</span></a>
          </div>
        </div>
      `).join('');
      downloadDialogNote.textContent = '';
      downloadDialogNote.hidden = true;
    } else if (book.type !== 'scan') {
      downloadDialogList.innerHTML = `
        <div class="download-row">
          <span class="download-row-label">全书文本</span>
          <div class="download-row-actions">
            <button type="button" class="download-action primary" data-generate-md>生成并下载 Markdown (.md)</button>
          </div>
        </div>
      `;
      downloadDialogNote.textContent = '';
      downloadDialogNote.hidden = true;
      downloadDialogList.querySelector('[data-generate-md]')?.addEventListener('click', (event) => {
        exportBookAsMarkdown(book, event.currentTarget);
      });
    } else {
      downloadDialogList.innerHTML = '';
      downloadDialogNote.textContent = '本书暂未提供下载文件。';
      downloadDialogNote.hidden = false;
    }

    if (!downloadDialog.open) downloadDialog.showModal();
  }

  function readerShareUrl() {
    if (!currentBook || current < 0) return '';
    const url = new URL(window.location.href);
    url.searchParams.set('book', currentBook.id);
    url.searchParams.set('section', currentBook.type === 'scan'
      ? String(current + 1)
      : currentBook.sections[current]?.id || '');
    if (activeAuthor) url.searchParams.set('author', activeAuthor.id);
    else url.searchParams.delete('author');
    return url.href;
  }

  function announceShareStatus(message) {
    shareStatus.textContent = message;
    shareStatus.hidden = !message;
    window.clearTimeout(shareStatusTimer);
    if (message) shareStatusTimer = window.setTimeout(() => { shareStatus.hidden = true; }, 5000);
  }

  function showShareFallback(url) {
    shareUrlInput.value = url;
    document.querySelector('#share-dialog-help').textContent = '自动复制失败。链接已选中，可手动复制。';
    if (!shareDialog.open) shareDialog.showModal();
    requestAnimationFrame(() => {
      shareUrlInput.focus();
      shareUrlInput.select();
    });
    announceShareStatus('无法自动复制，请复制弹窗中已选中的链接。');
  }

  async function copyReaderLink() {
    const url = readerShareUrl();
    if (!url) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(url);
      if (shareDialog.open) shareDialog.close();
      announceShareStatus('阅读链接已复制。');
    } catch {
      showShareFallback(url);
    }
  }

  document.querySelectorAll('[data-size]').forEach((button) => button.addEventListener('click', () => {
    rememberPosition();
    applyReadingSize(button.dataset.size, true);
    if (currentBook && !rendering && !reader.classList.contains('is-hidden')) {
      restorePosition(readerMode, lastPosition);
      rememberPosition();
      persistProgress();
    }
  }));
  document.querySelectorAll('[data-spacing]').forEach((button) => button.addEventListener('click', () => {
    rememberPosition();
    applyLineSpacing(button.dataset.spacing, true);
    if (currentBook && !rendering && !reader.classList.contains('is-hidden')) {
      restorePosition(readerMode, lastPosition);
      rememberPosition();
      persistProgress();
    }
  }));
  document.querySelectorAll('button[data-reading-font]').forEach((button) => button.addEventListener('click', () => {
    const choice = ++fontChoiceToken;
    const bookAtChoice = currentBook;
    const sectionAtChoice = current;
    const font = button.dataset.readingFont;
    rememberPosition();
    const position = lastPosition;
    applyReadingFont(font, true);
    document.querySelectorAll('.font-load-status').forEach((status) => {
      status.textContent = font === 'system' ? '' : '正在加载字体，正文仍可继续阅读。';
    });
    if (currentBook && !rendering && !reader.classList.contains('is-hidden')) {
      restorePosition(readerMode, position);
      rememberPosition();
      persistProgress();
    }
    const positionAfterChoice = lastPosition;
    if (font !== 'system') readingFontReady(font).then((loaded) => {
      if (choice !== fontChoiceToken || document.documentElement.dataset.readingFont !== font) return;
      document.querySelectorAll('.font-load-status').forEach((status) => {
        status.textContent = loaded ? '' : '字体未能载入，正文继续使用后备字体。';
      });
      if (loaded && currentBook === bookAtChoice && current === sectionAtChoice
          && lastPosition === positionAfterChoice && !rendering && !reader.classList.contains('is-hidden')) {
        restorePosition(readerMode, position);
        rememberPosition();
        persistProgress();
      }
    });
    const details = button.closest('details');
    if (details && font === 'system') {
      details.open = false;
      details.querySelector('summary')?.focus({ preventScroll: true });
    }
  }));
  mobileReader.querySelector('.mobile-font-settings').addEventListener('toggle', (event) => {
    if (readerMode === 'mobile') setMobileChrome(true, !event.target.open);
  });

  mobileTocToggle.addEventListener('click', (event) => { event.stopPropagation(); setTocOpen(!mobileTocPanel.classList.contains('is-open')); });
  setDesktopTocCollapsed(readStored('reading-desk:desktop-toc-collapsed:v1') === true);
  desktopTocToggle.addEventListener('click', () => {
    setDesktopTocCollapsed(!desktopReader.classList.contains('toc-collapsed'));
  });
  mobileTocClose.addEventListener('click', (event) => { event.stopPropagation(); closeToc(); });
  mobileTocBackdrop.addEventListener('click', () => closeToc());
  desktopPrevChapter.addEventListener('click', () => openSection(adjacentSectionIndex(currentBook, current, -1)));
  desktopNextChapter.addEventListener('click', () => openSection(adjacentSectionIndex(currentBook, current, 1)));
  desktopBack.addEventListener('click', closeReader);
  mobileBack.addEventListener('click', (event) => { event.stopPropagation(); closeReader(); });
  desktopShareButton.addEventListener('click', copyReaderLink);
  mobileShareButton.addEventListener('click', copyReaderLink);
  desktopDownloadButton.addEventListener('click', () => { if (currentBook) openDownloadDialog(currentBook); });
  mobileDownloadButton.addEventListener('click', (event) => { event.stopPropagation(); if (currentBook) openDownloadDialog(currentBook); });
  shareCopyRetry.addEventListener('click', copyReaderLink);
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutsideDialog = (event, dialog) => {
      const r = dialog.getBoundingClientRect();
      return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (event) => { pressedOutside = isOutsideDialog(event, dialog); });
      dialog.addEventListener('pointerup', (event) => { if (pressedOutside && isOutsideDialog(event, dialog)) dialog.close(); });
    });
  }
  window.addEventListener('popstate', (event) => {
    if (shelfBooks.length) applyLocation({ state: event.state });
  });

  mobileViewport.addEventListener('click', (event) => {
    if (event.target.closest('button, details, summary, a, input, select')) return;
    setMobileChrome(!mobileReader.classList.contains('chrome-visible'), true);
  });

  window.addEventListener('scroll', queueProgress, { passive: true });
  // Ordinary resize/URL-bar changes never replace content or dismiss the drawer.
  window.addEventListener('resize', queueProgress, { passive: true });
  desktopContent.addEventListener('toggle', queueProgress, true);
  mobileContent.addEventListener('toggle', queueProgress, true);
  modeQuery.addEventListener('change', () => {
    if (reader.classList.contains('is-hidden')) return;
    // Layout is already switched here; use the last visible position, but read
    // disclosure state directly because a pending toggle event may not have run.
    lastPosition = {
      ...lastPosition,
      openNotes: Array.from(contentFor(readerMode).querySelectorAll('details')).flatMap((el, i) => el.open ? [i] : [])
    };
    persistProgress();
    activateReaderMode(false, lastPosition);
  });
  document.addEventListener('keydown', (event) => {
    if (reader.classList.contains('is-hidden')) return;
    const tocOpen = mobileTocPanel.classList.contains('is-open');
    if (event.key === 'Escape') {
      if (shareDialog.open || downloadDialog.open) return;
      event.preventDefault();
      if (tocOpen) closeToc();
      else {
        const settings = reader.querySelector('.settings[open]');
        if (settings) {
          settings.open = false;
          settings.querySelector('summary')?.focus({ preventScroll: true });
        } else setMobileChrome(false);
      }
    }
    if (event.key === 'Tab' && tocOpen) {
      const focusable = Array.from(mobileTocPanel.querySelectorAll('button:not([disabled]), a[href]'));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !mobileTocPanel.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !mobileTocPanel.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    }
  });

  // Keyboard users can reveal the same minimal controls without a pointer tap.
  mobileViewport.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' && !mobileReader.classList.contains('chrome-visible')) {
      event.preventDefault();
      setMobileChrome(true);
      (event.shiftKey ? mobileTocToggle : mobileBack).focus({ preventScroll: true });
    }
  });
  function flushProgress() { rememberPosition(); persistProgress(); }
  function registerFontCacheWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
    const register = () => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }
  window.addEventListener('pagehide', flushProgress);
  window.addEventListener('beforeunload', flushProgress);
  if ('onscrollend' in window) window.addEventListener('scrollend', flushProgress, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushProgress();
  });
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  registerFontCacheWorker();

  bookSearch.addEventListener('input', () => {
    window.clearTimeout(searchDebounceTimer);
    searchDebounceTimer = window.setTimeout(renderShelf, 120);
  });
  authorBack.addEventListener('click', () => writeStored(activeBookKey, null));
  authorClearFilters.addEventListener('click', () => {
    bookSearch.value = '';
    activeCategory = 'all';
    categoryFilters.querySelectorAll('[data-category]').forEach((filter) => {
      filter.setAttribute('aria-pressed', String(filter.dataset.category === 'all'));
    });
    renderShelf();
  });
  loadBooks().catch(() => { bookList.innerHTML = '<div class="loading-card">暂时无法打开书架，请稍后重试。</div>'; });
})();
