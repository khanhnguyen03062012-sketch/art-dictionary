(function () {
  'use strict';

  const DATA = window.ART_DICTIONARY_DATA;
  if (!DATA || !Array.isArray(DATA.terms)) {
    console.error('ART DICTIONARY: vocabulary data could not be loaded.');
    return;
  }

  const terms = DATA.terms.map((term, index) => ({ ...term, sourceIndex: index }));
  const categories = DATA.categories;
  const categoryById = Object.fromEntries(categories.map((category) => [category.id, category]));
  const VISUALS = {
    'art-elements': ['◒', '△', '⌁', '◌', '✳', '◇'],
    'graphic-design': ['Aa', '▦', '↗', '◫', 'Tt', '▧'],
    'fashion-patterns': ['✳', '❋', '◈', '⌁', '◒', '✺'],
    'art-heritage': ['⌂', '◉', '✺', '▥', '◇', '⌘']
  };

  const state = {
    query: '',
    category: 'all',
    visibleCount: 24,
    favoritesOnly: false,
    learnedOnly: false,
    sort: 'source',
    favorites: loadFavorites(),
    learned: loadLearned(),
    studyDeck: [],
    studyIndex: 0,
    quizQuestions: [],
    quizIndex: 0,
    quizScore: 0,
    quizAnswered: false,
    quizFinished: false,
    dialogRequest: 0,
    imageCache: new Map(),
    toastTimeout: null,
    qr: null,
    latestQrUrl: ''
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const wordGrid = $('#word-grid');
  const emptyState = $('#empty-state');
  const searchInput = $('#search-input');
  const dialog = $('#term-dialog');
  const dialogContent = $('#dialog-content');
  const toast = $('#toast');

  function escapeHTML(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stripMarkup(value) {
    return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function loadFavorites() {
    try {
      const saved = JSON.parse(localStorage.getItem('artDictionaryFavorites') || '[]');
      return new Set(Array.isArray(saved) ? saved.filter((item) => typeof item === 'string') : []);
    } catch (error) {
      return new Set();
    }
  }

  function loadLearned() {
    try {
      const saved = JSON.parse(localStorage.getItem('artDictionaryLearned') || '[]');
      return new Set(Array.isArray(saved) ? saved.filter((item) => typeof item === 'string') : []);
    } catch (error) {
      return new Set();
    }
  }

  function saveFavorites() {
    try {
      localStorage.setItem('artDictionaryFavorites', JSON.stringify(Array.from(state.favorites)));
    } catch (error) {
      showToast('Không thể lưu trên thiết bị này. Bạn vẫn có thể tra cứu bình thường.');
    }
    updateFavoriteUI();
  }

  function saveLearned() {
    try {
      localStorage.setItem('artDictionaryLearned', JSON.stringify(Array.from(state.learned)));
    } catch (error) {
      showToast('Không thể lưu tiến độ trên thiết bị này.');
    }
    updateLearningUI();
  }

  function updateFavoriteUI() {
    $('#favorite-count').textContent = String(state.favorites.size);
    const toggle = $('#favorites-toggle');
    toggle.classList.toggle('is-active', state.favoritesOnly);
    toggle.setAttribute('aria-pressed', String(state.favoritesOnly));
    toggle.querySelector('span').textContent = state.favoritesOnly ? '♥' : '♡';
  }

  function updateLearningUI() {
    const learnedCount = state.learned.size;
    $('#learned-count').textContent = String(learnedCount);
    $('#hero-learned-count').textContent = String(learnedCount);
    const toggle = $('#learned-toggle');
    toggle.classList.toggle('is-active', state.learnedOnly);
    toggle.setAttribute('aria-pressed', String(state.learnedOnly));
    $('#study-learned-summary').textContent = `${learnedCount} / ${terms.length}`;
    $('#study-progress-fill').style.width = `${Math.min(100, (learnedCount / Math.max(terms.length, 1)) * 100)}%`;
    if (state.studyDeck.length) {
      const progress = Math.min(100, ((state.studyIndex + 1) / state.studyDeck.length) * 100);
      $('#study-card-progress').style.width = `${progress}%`;
    }
  }

  function toggleLearned(id, forceValue) {
    const term = terms.find((item) => item.id === id);
    if (!term) return;
    const wasLearned = state.learned.has(id);
    const shouldLearn = typeof forceValue === 'boolean' ? forceValue : !wasLearned;
    if (shouldLearn) {
      state.learned.add(id);
      if (!wasLearned) trackDailyLearned(id);
      showToast(`Đã đánh dấu “${term.term}” là đã học.`);
    } else {
      state.learned.delete(id);
      untrackDailyLearned(id);
      showToast(`Đã đưa “${term.term}” trở lại danh sách cần ôn.`);
    }
    saveLearned();
    if (!$('#study-center').hidden && state.studyDeck.length) updateStudyCard();
    renderCards();
  }

  function trackDailyLearned(id) {
    const today = new Date().toLocaleDateString('en-CA');
    let record;
    try { record = JSON.parse(localStorage.getItem('artDictionaryDailyLog') || 'null'); } catch (_) { record = null; }
    if (!record || record.date !== today || !Array.isArray(record.ids)) record = { date: today, ids: [] };
    if (!record.ids.includes(id)) record.ids.push(id);
    try { localStorage.setItem('artDictionaryDailyLog', JSON.stringify(record)); } catch (_) { /* local progress is optional */ }
    window.dispatchEvent(new CustomEvent('art:daily-progress'));
  }

  function untrackDailyLearned(id) {
    const today = new Date().toLocaleDateString('en-CA');
    let record;
    try { record = JSON.parse(localStorage.getItem('artDictionaryDailyLog') || 'null'); } catch (_) { record = null; }
    if (!record || record.date !== today || !Array.isArray(record.ids)) return;
    record.ids = record.ids.filter((item) => item !== id);
    try { localStorage.setItem('artDictionaryDailyLog', JSON.stringify(record)); } catch (_) { /* local progress is optional */ }
    window.dispatchEvent(new CustomEvent('art:daily-progress'));
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(state.toastTimeout);
    state.toastTimeout = window.setTimeout(() => toast.classList.remove('is-visible'), 2500);
  }

  function getCategoryLabel(categoryId) {
    return categoryById[categoryId]?.label || 'ART DICTIONARY';
  }

  function normalizeSearchText(value) {
    return String(value ?? '').toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  }

  function getFilteredTerms() {
    const query = normalizeSearchText(state.query.trim());
    let filtered = terms.filter((term) => {
      const matchesCategory = state.category === 'all' || term.category === state.category;
      const matchesFavorite = !state.favoritesOnly || state.favorites.has(term.id);
      const matchesLearned = !state.learnedOnly || state.learned.has(term.id);
      const searchable = normalizeSearchText([term.term, term.meaning, term.ipa, term.categoryLabel, term.visual].join(' '));
      return matchesCategory && matchesFavorite && matchesLearned && (!query || searchable.includes(query));
    });

    if (state.sort === 'az') {
      filtered = filtered.slice().sort((a, b) => a.term.localeCompare(b.term, 'en', { sensitivity: 'base' }));
    } else if (state.sort === 'vi') {
      filtered = filtered.slice().sort((a, b) => a.meaning.localeCompare(b.meaning, 'vi', { sensitivity: 'base' }));
    }
    return filtered;
  }

  function visualSymbol(term) {
    const bank = VISUALS[term.category] || ['✳'];
    const itemIndex = terms.filter((candidate) => candidate.category === term.category).findIndex((candidate) => candidate.id === term.id);
    return bank[Math.max(0, itemIndex) % bank.length];
  }

  function buildCard(term, visibleIndex) {
    const saved = state.favorites.has(term.id);
    const learned = state.learned.has(term.id);
    const ipa = term.ipa ? escapeHTML(term.ipa) : 'Bấm loa để nghe phát âm';
    return `
      <article class="word-card ${learned ? 'is-learned' : ''}" data-term-card="${escapeHTML(term.id)}">
        <div class="word-card-top">
          <span class="word-category">${escapeHTML(term.categoryLabel)}</span>
          <div class="card-actions">
            <button type="button" class="icon-button audio-button" data-say="${escapeHTML(term.term)}" aria-label="Nghe phát âm ${escapeHTML(term.term)}" title="Nghe phát âm">♫</button>
            <button type="button" class="icon-button favorite-button ${saved ? 'is-saved' : ''}" data-favorite="${escapeHTML(term.id)}" aria-pressed="${saved}" aria-label="${saved ? 'Bỏ lưu' : 'Lưu'} ${escapeHTML(term.term)}" title="${saved ? 'Bỏ lưu từ này' : 'Lưu từ này'}">${saved ? '♥' : '♡'}</button>
            <button type="button" class="icon-button learned-button ${learned ? 'is-learned' : ''}" data-learned="${escapeHTML(term.id)}" aria-pressed="${learned}" aria-label="${learned ? 'Đánh dấu chưa học' : 'Đánh dấu đã học'}: ${escapeHTML(term.term)}" title="${learned ? 'Đánh dấu chưa học' : 'Đánh dấu đã học'}">${learned ? '✓' : '○'}</button>
          </div>
        </div>
        <div class="word-visual" data-category="${escapeHTML(term.category)}" aria-hidden="true">
          <span class="visual-symbol">${escapeHTML(visualSymbol(term))}</span>
          <span class="visual-label">ART TERM / ${String(visibleIndex + 1).padStart(2, '0')}</span>
        </div>
        <button type="button" class="word-term-button" data-open-term="${escapeHTML(term.id)}">${escapeHTML(term.term)}</button>
        <span class="word-ipa">${ipa}</span>
        <p class="word-meaning">${escapeHTML(term.meaning)}</p>
        <div class="word-card-bottom"><button type="button" class="detail-link" data-open-term="${escapeHTML(term.id)}">Xem chi tiết <span aria-hidden="true">↗</span></button><span class="word-index">${learned ? '✓ ĐÃ HỌC' : String(visibleIndex + 1).padStart(2, '0')}</span></div>
      </article>`;
  }

  function renderCards() {
    const filtered = getFilteredTerms();
    const visibleCount = Math.min(state.visibleCount, filtered.length);
    wordGrid.innerHTML = filtered.slice(0, visibleCount).map((term, index) => buildCard(term, index)).join('');
    wordGrid.hidden = filtered.length === 0;
    emptyState.hidden = filtered.length !== 0;
    $('#results-count').textContent = filtered.length === terms.length
      ? `Đang hiển thị ${visibleCount} / ${terms.length} mục từ trong từ điển`
      : `${filtered.length} kết quả phù hợp · đang hiển thị ${visibleCount}`;
    $('#load-more-wrap').hidden = filtered.length <= visibleCount;
    $('#load-more-info').textContent = `Đã xem ${visibleCount} / ${filtered.length} mục từ`;
    const remaining = filtered.length - visibleCount;
    $('#load-more').innerHTML = `Xem thêm ${Math.min(24, remaining)} thuật ngữ <span aria-hidden="true">↓</span>`;
    $('#all-count').textContent = String(terms.length);
    updateFavoriteUI();
    updateLearningUI();
  }

  function setCategory(category) {
    state.category = categoryById[category] ? category : 'all';
    state.visibleCount = 24;
    $$('#category-filters [data-category-filter]').forEach((button) => {
      const active = button.dataset.categoryFilter === state.category;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    renderCards();
  }

  function resetFilters() {
    state.query = '';
    state.category = 'all';
    state.visibleCount = 24;
    state.favoritesOnly = false;
    state.learnedOnly = false;
    state.sort = 'source';
    searchInput.value = '';
    $('#sort-select').value = 'source';
    setCategory('all');
    updateFavoriteUI();
  }

  function toggleFavorite(id) {
    const term = terms.find((item) => item.id === id);
    if (!term) return;
    if (state.favorites.has(id)) {
      state.favorites.delete(id);
      showToast(`Đã bỏ lưu “${term.term}”.`);
    } else {
      state.favorites.add(id);
      showToast(`Đã lưu “${term.term}” vào danh sách yêu thích.`);
    }
    saveFavorites();
    renderCards();
  }

  function sayTerm(termText) {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      showToast('Thiết bị chưa hỗ trợ đọc tự động. Hãy mở Cambridge Dictionary để nghe phát âm.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(termText);
    utterance.lang = 'en-GB';
    utterance.rate = 0.86;
    const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
    const englishVoice = voices.find((voice) => /^en-GB/i.test(voice.lang)) || voices.find((voice) => /^en/i.test(voice.lang));
    if (englishVoice) utterance.voice = englishVoice;
    utterance.onerror = () => showToast('Không phát được âm thanh trên thiết bị này. Hãy thử liên kết từ điển.');
    window.speechSynthesis.speak(utterance);
  }

  function slugForDictionary(termText) {
    return termText.toLocaleLowerCase('en').trim().replace(/\s+/g, '-');
  }

  function commonsSearchUrl(termText) {
    const query = encodeURIComponent(termText);
    return `https://commons.wikimedia.org/wiki/Special:MediaSearch?type=image&search=${query}`;
  }

  function youtubeSearchUrl(termText) {
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${termText} art education`)}`;
  }

  function openTermDialog(id) {
    const term = terms.find((item) => item.id === id);
    if (!term) return;
    const requestToken = ++state.dialogRequest;
    const saved = state.favorites.has(term.id);
    const learned = state.learned.has(term.id);
    const category = getCategoryLabel(term.category);
    const dictionaryUrl = `https://dictionary.cambridge.org/dictionary/english/${encodeURIComponent(slugForDictionary(term.term))}`;
    const commonsUrl = commonsSearchUrl(term.term);
    const exampleType = term.exampleType === 'curated' ? '' : '<span class="draft-label">Câu mẫu gợi ý · cần rà soát</span>';
    const ipaText = term.ipa ? escapeHTML(term.ipa) : 'Chưa có IPA trong danh sách ban đầu';

    dialogContent.innerHTML = `
      <div class="dialog-title-row">
        <div><h2 id="dialog-term">${escapeHTML(term.term)}</h2><p class="dialog-meaning">${escapeHTML(term.meaning)}</p><span class="dialog-category">${escapeHTML(category)}</span></div>
        <div class="dialog-actions">
          <button type="button" class="icon-button ${saved ? 'is-saved' : ''}" data-favorite="${escapeHTML(term.id)}" aria-pressed="${saved}" aria-label="${saved ? 'Bỏ lưu' : 'Lưu'} ${escapeHTML(term.term)}" title="${saved ? 'Bỏ lưu' : 'Lưu từ này'}">${saved ? '♥' : '♡'}</button>
          <button type="button" class="icon-button ${learned ? 'is-learned' : ''}" data-learned="${escapeHTML(term.id)}" aria-pressed="${learned}" aria-label="${learned ? 'Đánh dấu chưa học' : 'Đánh dấu đã học'}: ${escapeHTML(term.term)}" title="${learned ? 'Đánh dấu chưa học' : 'Đánh dấu đã học'}">${learned ? '✓' : '○'}</button>
          <button type="button" class="icon-button" data-say="${escapeHTML(term.term)}" aria-label="Nghe ${escapeHTML(term.term)}" title="Nghe phát âm">♫</button>
        </div>
      </div>
      <div class="dialog-pronunciation"><span><strong>IPA:</strong> ${ipaText}</span><a class="button button-outline" href="${dictionaryUrl}" target="_blank" rel="noopener noreferrer">Nghe trên Cambridge ↗</a></div>
      <div class="dialog-detail-grid">
        <section class="detail-box"><h3><span>✳</span> Gợi ý hình ảnh / VIDEO</h3><p>${escapeHTML(term.visual || 'Chọn hình ảnh minh họa phù hợp với thuật ngữ và bài học.')}</p></section>
        <section class="detail-box"><h3><span>“</span> Câu mẫu tiếng Anh</h3><p class="example-english">${escapeHTML(term.example)}</p><p class="example-translation">${escapeHTML(term.exampleVi)}</p>${exampleType}</section>
      </div>
      <div class="commons-heading"><h3>Hình minh họa tham khảo</h3><a href="${commonsUrl}" target="_blank" rel="noopener noreferrer">Tìm thêm trên Wikimedia Commons ↗</a></div>
      <div class="commons-results" id="commons-results" aria-live="polite"><div class="commons-loading">Đang tìm hình ảnh tham khảo công khai. Hãy kiểm tra giấy phép và thông tin tác giả trước khi sử dụng trong tài liệu hoặc lớp học.</div></div>
      <div class="dialog-footer-links"><a href="${dictionaryUrl}" target="_blank" rel="noopener noreferrer">♫ Từ điển phát âm ↗</a><a href="${youtubeSearchUrl(term.term)}" target="_blank" rel="noopener noreferrer">▶ Tìm video mẫu ↗</a></div>`;

    if (!dialog.open) dialog.showModal();
    loadCommonsImages(term, requestToken);
  }

  async function loadCommonsImages(term, requestToken) {
    const resultsContainer = $('#commons-results', dialogContent);
    if (!resultsContainer) return;
    const cacheKey = term.term.toLocaleLowerCase('en');
    if (state.imageCache.has(cacheKey)) {
      renderCommonsImages(state.imageCache.get(cacheKey), term, requestToken);
      return;
    }

    const endpoint = new URL('https://commons.wikimedia.org/w/api.php');
    endpoint.search = new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrsearch: term.term,
      gsrnamespace: '6',
      gsrlimit: '3',
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: '600',
      format: 'json',
      origin: '*'
    }).toString();

    try {
      const response = await fetch(endpoint.toString(), { method: 'GET', mode: 'cors' });
      if (!response.ok) throw new Error(`Commons returned ${response.status}`);
      const payload = await response.json();
      const pages = Object.values(payload?.query?.pages || {});
      const images = pages.map((page) => {
        const info = page.imageinfo?.[0];
        const metadata = info?.extmetadata || {};
        const shortTitle = String(page.title || '').replace(/^File:/, '').replace(/\.[^.]+$/, '');
        return {
          title: shortTitle,
          fileUrl: info?.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title || '')}`,
          thumb: info?.thumburl || info?.url || '',
          license: stripMarkup(metadata.LicenseShortName?.value || metadata.UsageTerms?.value || 'Kiểm tra trên trang tệp'),
          artist: stripMarkup(metadata.Artist?.value || metadata.Credit?.value || 'Xem thông tin tác giả trên trang gốc')
        };
      }).filter((image) => /^https:\/\//i.test(image.thumb));
      state.imageCache.set(cacheKey, images);
      renderCommonsImages(images, term, requestToken);
    } catch (error) {
      renderCommonsUnavailable(term, requestToken);
    }
  }

  function renderCommonsImages(images, term, requestToken) {
    if (requestToken !== state.dialogRequest || !dialog.open) return;
    const resultsContainer = $('#commons-results', dialogContent);
    if (!resultsContainer) return;
    if (!images.length) {
      renderCommonsUnavailable(term, requestToken);
      return;
    }
    resultsContainer.innerHTML = images.map((image) => `
      <article class="commons-image-card">
        <a href="${escapeHTML(image.fileUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Mở thông tin ảnh ${escapeHTML(image.title)}">
          <img src="${escapeHTML(image.thumb)}" alt="Hình ảnh tham khảo cho ${escapeHTML(term.term)}: ${escapeHTML(image.title)}" loading="lazy">
        </a>
        <div class="commons-image-info"><strong>${escapeHTML(image.title)}</strong><small>${escapeHTML(image.license)} · ${escapeHTML(image.artist).slice(0, 115)}</small><a href="${escapeHTML(image.fileUrl)}" target="_blank" rel="noopener noreferrer">Nguồn & giấy phép ↗</a></div>
      </article>`).join('');
  }

  function renderCommonsUnavailable(term, requestToken) {
    if (requestToken !== state.dialogRequest || !dialog.open) return;
    const resultsContainer = $('#commons-results', dialogContent);
    if (!resultsContainer) return;
    resultsContainer.innerHTML = `<div class="commons-unavailable">Không tải được ảnh tự động ở thời điểm này. Bạn vẫn có thể <a href="${commonsSearchUrl(term.term)}" target="_blank" rel="noopener noreferrer">mở trang tìm hình trên Wikimedia Commons ↗</a>. Luôn kiểm tra giấy phép, tác giả và điều kiện sử dụng của từng ảnh.</div>`;
  }

  function initTopicCards() {
    categories.forEach((category) => {
      const count = terms.filter((term) => term.category === category.id).length;
      $$(`[data-category-count="${category.id}"]`).forEach((element) => {
        element.textContent = `${count} thuật ngữ`;
      });
    });
    $('#hero-term-count').textContent = String(terms.length);
    $('#all-count').textContent = String(terms.length);
  }

  function initSearch() {
    searchInput.addEventListener('input', () => {
      state.visibleCount = 24;
      state.query = searchInput.value;
      renderCards();
    });
    $('#search-button').addEventListener('click', () => {
      state.visibleCount = 24;
      state.query = searchInput.value;
      renderCards();
      $('#dictionary').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('#category-filters').addEventListener('click', (event) => {
      const button = event.target.closest('[data-category-filter]');
      if (!button) return;
      setCategory(button.dataset.categoryFilter);
    });
    $('#sort-select').addEventListener('change', (event) => {
      state.visibleCount = 24;
      state.sort = event.target.value;
      renderCards();
    });
    $('#favorites-toggle').addEventListener('click', () => {
      state.visibleCount = 24;
      state.favoritesOnly = !state.favoritesOnly;
      updateFavoriteUI();
      renderCards();
    });
    $('#learned-toggle').addEventListener('click', () => {
      state.visibleCount = 24;
      state.learnedOnly = !state.learnedOnly;
      updateLearningUI();
      renderCards();
    });
    $('#load-more').addEventListener('click', () => {
      state.visibleCount += 24;
      renderCards();
    });
    $('#clear-filters').addEventListener('click', resetFilters);
    $('#empty-reset').addEventListener('click', resetFilters);
    $('#word-of-day-btn').addEventListener('click', () => {
      const randomTerm = terms[Math.floor(Math.random() * terms.length)];
      openTermDialog(randomTerm.id);
    });
    document.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInput.focus();
        searchInput.select();
      }
    });
  }

  function initDelegatedActions() {
    document.addEventListener('click', (event) => {
      const learnedButton = event.target.closest('[data-learned]');
      if (learnedButton) {
        event.preventDefault();
        event.stopPropagation();
        const id = learnedButton.dataset.learned;
        toggleLearned(id);
        const modalButton = $('#dialog-content [data-learned]');
        if (modalButton && modalButton.dataset.learned === id) {
          const learned = state.learned.has(id);
          modalButton.classList.toggle('is-learned', learned);
          modalButton.setAttribute('aria-pressed', String(learned));
          modalButton.setAttribute('aria-label', `${learned ? 'Đánh dấu chưa học' : 'Đánh dấu đã học'}: ${terms.find((item) => item.id === id)?.term || ''}`);
          modalButton.textContent = learned ? '✓' : '○';
        }
        return;
      }
      const favoriteButton = event.target.closest('[data-favorite]');
      if (favoriteButton) {
        event.preventDefault();
        event.stopPropagation();
        toggleFavorite(favoriteButton.dataset.favorite);
        if (dialog.open) {
          const openId = $('#dialog-content [data-favorite]')?.dataset.favorite;
          if (openId) {
            const term = terms.find((item) => item.id === openId);
            if (term) {
              const saved = state.favorites.has(openId);
              const b = $('#dialog-content [data-favorite]');
              b.classList.toggle('is-saved', saved);
              b.setAttribute('aria-pressed', String(saved));
              b.setAttribute('aria-label', `${saved ? 'Bỏ lưu' : 'Lưu'} ${term.term}`);
              b.textContent = saved ? '♥' : '♡';
            }
          }
        }
        return;
      }
      const openButton = event.target.closest('[data-open-term]');
      if (openButton) {
        event.preventDefault();
        openTermDialog(openButton.dataset.openTerm);
        return;
      }
      const sayButton = event.target.closest('[data-say]');
      if (sayButton) {
        event.preventDefault();
        event.stopPropagation();
        sayTerm(sayButton.dataset.say);
      }
      const topicCard = event.target.closest('[data-topic]');
      if (topicCard) {
        setCategory(topicCard.dataset.topic);
        window.setTimeout(() => $('#dictionary').scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
      }
    });

    $('#dialog-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
      const rect = dialog.getBoundingClientRect();
      const inDialog = rect.top <= event.clientY && event.clientY <= rect.bottom && rect.left <= event.clientX && event.clientX <= rect.right;
      if (!inDialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      state.dialogRequest += 1;
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    });
  }

  function getStudyPool() {
    const filtered = getFilteredTerms();
    if (filtered.length) return filtered.slice();
    if (state.category !== 'all') return terms.filter((term) => term.category === state.category);
    return terms.slice();
  }

  function shuffle(list) {
    const items = list.slice();
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function updateStudyCard() {
    if (!state.studyDeck.length) state.studyDeck = terms.slice();
    state.studyIndex = (state.studyIndex + state.studyDeck.length) % state.studyDeck.length;
    const term = state.studyDeck[state.studyIndex];
    $('#flashcard').classList.remove('is-flipped');
    $('#flashcard-category').textContent = `${getCategoryLabel(term.category)} · ENGLISH TERM`;
    $('#flashcard-term').textContent = term.term;
    $('#flashcard-ipa').textContent = term.ipa || 'IPA chưa có trong danh sách nguồn';
    $('#flashcard-meaning').textContent = term.meaning;
    $('#flashcard-example').textContent = term.example || 'Try using this art term in a sentence.';
    $('#flashcard-translation').textContent = term.exampleVi || 'Hãy thử dùng thuật ngữ này trong một câu.';
    $('#study-position').textContent = String(state.studyIndex + 1).padStart(2, '0');
    $('#study-total').textContent = String(state.studyDeck.length).padStart(2, '0');
    $('#study-card-progress').style.width = `${((state.studyIndex + 1) / state.studyDeck.length) * 100}%`;
    const learned = state.learned.has(term.id);
    $('#study-mark-learned').classList.toggle('is-complete', learned);
    $('#study-mark-learned').textContent = learned ? '✓ Đã ghi nhớ' : '✓ Mình đã nhớ';
    $('#flashcard-guidance').textContent = learned
      ? 'Bạn đã đánh dấu từ này là đã học. Ôn lại khi cần để củng cố trí nhớ.'
      : 'Đọc từ tiếng Anh, thử nhớ nghĩa rồi lật thẻ để tự kiểm tra.';
    updateLearningUI();
  }

  function moveStudyCard(direction) {
    if (!state.studyDeck.length) return;
    state.studyIndex = (state.studyIndex + direction + state.studyDeck.length) % state.studyDeck.length;
    updateStudyCard();
  }

  function toggleStudyCard() {
    $('#flashcard').classList.toggle('is-flipped');
  }

  function setStudyMode(mode) {
    const isQuiz = mode === 'quiz';
    $$('[data-study-mode]').forEach((button) => {
      const active = button.dataset.studyMode === mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    });
    $('#flashcards-pane').hidden = isQuiz;
    $('#quiz-pane').hidden = !isQuiz;
    if (isQuiz) startQuiz();
  }

  function startQuiz() {
    const pool = getStudyPool();
    const distinct = pool.length >= 4 ? pool : terms;
    state.quizQuestions = shuffle(distinct).slice(0, Math.min(4, distinct.length));
    if (state.quizQuestions.length < 4) {
      const addOns = shuffle(terms.filter((term) => !state.quizQuestions.some((item) => item.id === term.id)));
      state.quizQuestions = state.quizQuestions.concat(addOns.slice(0, 4 - state.quizQuestions.length));
    }
    state.quizIndex = 0;
    state.quizScore = 0;
    state.quizAnswered = false;
    state.quizFinished = false;
    $('#quiz-score').textContent = '0';
    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const questionCount = state.quizQuestions.length;
    if (state.quizIndex >= questionCount) {
      state.quizFinished = true;
      $('#quiz-question').textContent = 'Bạn đã hoàn thành thử thách!';
      $('#quiz-options').innerHTML = '';
      const message = state.quizScore === questionCount
        ? 'Xuất sắc! Bạn đã chọn đúng tất cả. Hãy tiếp tục duy trì nhịp học này nhé.'
        : `Bạn trả lời đúng ${state.quizScore}/${questionCount} câu. Làm lại một lượt nữa để củng cố từ vựng nha!`;
      $('#quiz-feedback').textContent = message;
      $('#quiz-progress-label').textContent = `Hoàn thành ${questionCount}/${questionCount}`;
      $('#quiz-next').disabled = false;
      $('#quiz-next').innerHTML = 'Chơi lại <span aria-hidden="true">↻</span>';
      return;
    }
    const correct = state.quizQuestions[state.quizIndex];
    const decoys = shuffle(terms.filter((term) => term.id !== correct.id && normalizeSearchText(term.meaning) !== normalizeSearchText(correct.meaning))).slice(0, 3);
    const options = shuffle([correct, ...decoys]);
    state.quizAnswered = false;
    $('#quiz-question').textContent = `“${correct.meaning}” trong tiếng Anh là gì?`;
    $('#quiz-options').innerHTML = options.map((option, index) => `
      <button type="button" class="quiz-option" data-quiz-option="${escapeHTML(option.id)}">
        <span class="quiz-option-letter">${String.fromCharCode(65 + index)}</span><span>${escapeHTML(option.term)}</span>
      </button>`).join('');
    $('#quiz-feedback').textContent = 'Chọn một đáp án để xem kết quả.';
    $('#quiz-feedback').className = 'quiz-feedback';
    $('#quiz-progress-label').textContent = `Câu ${state.quizIndex + 1} / ${questionCount}`;
    $('#quiz-next').disabled = true;
    $('#quiz-next').innerHTML = state.quizIndex === questionCount - 1 ? 'Xem kết quả →' : 'Câu tiếp theo →';
  }

  function answerQuiz(optionId) {
    if (state.quizAnswered || state.quizFinished) return;
    const correct = state.quizQuestions[state.quizIndex];
    const isCorrect = optionId === correct.id;
    state.quizAnswered = true;
    if (isCorrect) state.quizScore += 1;
    $('#quiz-score').textContent = String(state.quizScore);
    $$('[data-quiz-option]').forEach((button) => {
      button.disabled = true;
      if (button.dataset.quizOption === correct.id) button.classList.add('is-correct');
      else if (button.dataset.quizOption === optionId) button.classList.add('is-wrong');
    });
    $('#quiz-feedback').className = `quiz-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`;
    $('#quiz-feedback').textContent = isCorrect
      ? `Chính xác! “${correct.term}” có nghĩa là “${correct.meaning}”.`
      : `Đáp án đúng là “${correct.term}” — ${correct.meaning}. Cứ xem đây là một cơ hội ôn tập nhé.`;
    $('#quiz-next').disabled = false;
  }

  function initStudyCenter() {
    const panel = $('#study-center');
    const toggle = $('#study-toggle-btn');
    toggle.addEventListener('click', () => {
      const opening = panel.hidden;
      panel.hidden = !opening;
      toggle.setAttribute('aria-expanded', String(opening));
      toggle.innerHTML = opening ? '✦ Đóng phòng học <span aria-hidden="true">×</span>' : '✦ Mở phòng học nhanh <span aria-hidden="true">↗</span>';
      if (opening) {
        state.studyDeck = getStudyPool();
        state.studyIndex = 0;
        updateStudyCard();
        panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
    $('#flashcard').addEventListener('click', toggleStudyCard);
    $('#flashcard').addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleStudyCard();
      }
    });
    $('#study-prev').addEventListener('click', () => moveStudyCard(-1));
    $('#study-next').addEventListener('click', () => moveStudyCard(1));
    $('#study-skip').addEventListener('click', () => moveStudyCard(1));
    $('#study-mark-learned').addEventListener('click', () => {
      const term = state.studyDeck[state.studyIndex];
      if (!term) return;
      const wasLearned = state.learned.has(term.id);
      if (!wasLearned) {
        state.learned.add(term.id);
        trackDailyLearned(term.id);
        saveLearned();
        showToast(`Tốt lắm! Đã ghi nhớ “${term.term}”.`);
      } else {
        showToast(`“${term.term}” đã nằm trong danh sách đã học.`);
      }
      updateStudyCard();
      renderCards();
    });
    $$('[data-study-mode]').forEach((button) => button.addEventListener('click', () => setStudyMode(button.dataset.studyMode)));
    $('#quiz-options').addEventListener('click', (event) => {
      const option = event.target.closest('[data-quiz-option]');
      if (option) answerQuiz(option.dataset.quizOption);
    });
    $('#quiz-next').addEventListener('click', () => {
      if (state.quizFinished) {
        startQuiz();
        return;
      }
      if (!state.quizAnswered) return;
      state.quizIndex += 1;
      renderQuizQuestion();
    });
  }

  function initRevealAnimations() {
    const targets = $$('.section-heading, .topic-card, .listen-feature, .video-library, .how-step');
    targets.forEach((item) => item.classList.add('reveal-ready'));
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      targets.forEach((item) => item.classList.add('is-in-view'));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in-view');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -25px 0px' });
    targets.forEach((item) => observer.observe(item));
  }

  function initMobileMenu() {
    const button = $('#menu-toggle');
    const nav = $('#primary-nav');
    button.addEventListener('click', () => {
      const isOpen = nav.classList.toggle('is-open');
      button.setAttribute('aria-expanded', String(isOpen));
      button.setAttribute('aria-label', isOpen ? 'Đóng menu' : 'Mở menu');
    });
    nav.addEventListener('click', (event) => {
      if (event.target.closest('a')) {
        nav.classList.remove('is-open');
        button.setAttribute('aria-expanded', 'false');
        button.setAttribute('aria-label', 'Mở menu');
      }
    });
  }

  const QR_DESTINATIONS = {
    home: { label: 'TRANG CHỦ · ART DICTIONARY', hash: 'top' },
    'art-elements': { label: 'ART ELEMENTS · TỪ ĐIỂN', topic: 'art-elements', hash: 'dictionary' },
    'graphic-design': { label: 'GRAPHIC DESIGN · TỪ ĐIỂN', topic: 'graphic-design', hash: 'dictionary' },
    'fashion-patterns': { label: 'FASHION & PATTERNS · TỪ ĐIỂN', topic: 'fashion-patterns', hash: 'dictionary' },
    'art-heritage': { label: 'ART & HERITAGE · TỪ ĐIỂN', topic: 'art-heritage', hash: 'dictionary' },
    'listen-watch': { label: 'LISTEN & WATCH · HỌC QUA ÂM THANH', view: 'listen', hash: 'listen-watch' }
  };

  function makeTargetUrl() {
    const raw = $('#site-url').value.trim();
    if (!raw) throw new Error('Hãy nhập địa chỉ website đã được xuất bản.');
    let url;
    try {
      url = new URL(raw);
    } catch (error) {
      throw new Error('Địa chỉ website chưa hợp lệ. Hãy nhập URL đầy đủ, ví dụ https://tenmien.com.');
    }
    if (!['http:', 'https:'].includes(url.protocol)) {
      throw new Error('URL cần bắt đầu bằng http:// hoặc https://.');
    }
    url.search = '';
    url.hash = '';
    const choice = QR_DESTINATIONS[$('#qr-destination').value] || QR_DESTINATIONS.home;
    if (choice.topic) url.searchParams.set('topic', choice.topic);
    if (choice.view) url.searchParams.set('view', choice.view);
    url.hash = choice.hash;
    return { url: url.toString(), label: choice.label };
  }

  function resetQrPreview() {
    const root = $('#qr-code');
    root.innerHTML = '<div class="qr-placeholder"><span>QR</span><small>YOUR LINK<br>GOES HERE</small></div>';
    state.qr = null;
    state.latestQrUrl = '';
    $('#download-qr').disabled = true;
  }

  function generateQr() {
    let target;
    try {
      target = makeTargetUrl();
    } catch (error) {
      $('#qr-status').textContent = error.message;
      showToast(error.message);
      return;
    }
    const root = $('#qr-code');
    root.innerHTML = '';
    if (typeof window.QRCode !== 'function') {
      root.innerHTML = '<div class="qr-unavailable">QR library chưa tải được.<br>Kiểm tra kết nối Internet rồi thử lại.</div>';
      $('#qr-status').textContent = 'Không tải được thư viện QR từ CDN. Hãy kiểm tra kết nối Internet và tải lại trang.';
      state.latestQrUrl = target.url;
      $('#copy-qr-url').disabled = false;
      return;
    }
    try {
      state.qr = new window.QRCode(root, {
        text: target.url,
        width: 220,
        height: 220,
        colorDark: '#263d49',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.H
      });
      state.latestQrUrl = target.url;
      $('#qr-caption').textContent = target.label;
      $('#qr-status').textContent = `Đã tạo mã cho: ${target.url}`;
      $('#download-qr').disabled = false;
      showToast('Đã tạo mã QR. Hãy quét thử trước khi in.');
    } catch (error) {
      root.innerHTML = '<div class="qr-unavailable">Không thể tạo mã QR với đường dẫn này.</div>';
      $('#qr-status').textContent = 'Có lỗi khi tạo mã QR. Hãy kiểm tra URL và thử lại.';
      $('#download-qr').disabled = true;
    }
  }

  async function copyText(text) {
    if (!text) throw new Error('Chưa có liên kết để sao chép.');
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    document.body.appendChild(helper);
    helper.select();
    const success = document.execCommand('copy');
    helper.remove();
    if (!success) throw new Error('Trình duyệt không cho phép sao chép tự động. Hãy sao chép liên kết trong phần trạng thái.');
  }

  function downloadQr() {
    const root = $('#qr-code');
    const canvas = $('canvas', root);
    const image = $('img', root);
    let dataUrl = '';
    if (canvas && typeof canvas.toDataURL === 'function') {
      dataUrl = canvas.toDataURL('image/png');
    } else if (image && image.src.startsWith('data:image/')) {
      dataUrl = image.src;
    }
    if (!dataUrl) {
      showToast('Chưa có mã QR để tải. Hãy tạo mã trước.');
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = dataUrl;
    anchor.download = `art-dictionary-qr-${$('#qr-destination').value}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  function initQrStudio() {
    const siteUrl = $('#site-url');
    if (/^https?:$/.test(window.location.protocol)) {
      const current = new URL(window.location.href);
      current.search = '';
      current.hash = '';
      siteUrl.value = current.toString();
    }
    $('#generate-qr').addEventListener('click', generateQr);
    $('#download-qr').addEventListener('click', downloadQr);
    $('#qr-destination').addEventListener('change', () => {
      const choice = QR_DESTINATIONS[$('#qr-destination').value] || QR_DESTINATIONS.home;
      $('#qr-caption').textContent = choice.label;
      resetQrPreview();
      $('#qr-status').textContent = 'Đích đến đã thay đổi. Nhấn “Tạo mã QR” để cập nhật bản xem trước.';
    });
    $('#copy-qr-url').addEventListener('click', async () => {
      let value = state.latestQrUrl;
      if (!value) {
        try { value = makeTargetUrl().url; }
        catch (error) { $('#qr-status').textContent = error.message; showToast(error.message); return; }
      }
      try {
        await copyText(value);
        showToast('Đã sao chép liên kết QR.');
      } catch (error) {
        $('#qr-status').textContent = error.message;
        showToast(error.message);
      }
    });
  }

  function applyUrlState() {
    const params = new URLSearchParams(window.location.search);
    const topic = params.get('topic');
    if (topic && categoryById[topic]) setCategory(topic);
    const view = params.get('view');
    if (view === 'listen') {
      window.setTimeout(() => $('#listen-watch').scrollIntoView({ behavior: 'smooth', block: 'start' }), 180);
    } else if (window.location.hash && window.location.hash.length > 1) {
      const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (target) window.setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }), 180);
    }
  }

  function normalizeManagedTerm(raw, index = 0) {
    const termText = String(raw?.term || '').trim();
    const meaning = String(raw?.meaning || '').trim();
    const category = String(raw?.category || 'graphic-design');
    if (!termText || !meaning) throw new Error('Cần nhập đầy đủ từ tiếng Anh và nghĩa tiếng Việt.');
    if (!categoryById[category]) throw new Error('Vui lòng chọn một chủ đề hợp lệ.');
    const duplicate = terms.find((item) => item.term.toLocaleLowerCase('en') === termText.toLocaleLowerCase('en') && item.id !== raw.id);
    if (duplicate) throw new Error(`Thuật ngữ “${termText}” đã tồn tại trong từ điển.`);
    const slug = termText.toLocaleLowerCase('en').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || `entry-${index + 1}`;
    return {
      id: raw.id || `custom-${slug}-${Date.now().toString(36)}-${index}`,
      term: termText,
      meaning,
      ipa: String(raw.ipa || '').trim(),
      category,
      categoryLabel: categoryById[category].label,
      visual: String(raw.visual || 'Thuật ngữ do quản trị viên bổ sung.').trim(),
      example: String(raw.example || '').trim(),
      exampleVi: String(raw.exampleVi || '').trim(),
      exampleType: 'custom',
      isCustom: true,
      createdAt: raw.createdAt || new Date().toISOString()
    };
  }

  function refreshDictionaryAfterManage() {
    state.visibleCount = 24;
    initTopicCards();
    renderCards();
    if (state.studyDeck.length) {
      state.studyDeck = getStudyPool();
      state.studyIndex = Math.min(state.studyIndex, Math.max(0, state.studyDeck.length - 1));
      updateStudyCard();
    }
    window.dispatchEvent(new CustomEvent('art:dictionary-updated'));
  }

  function addCustomTerm(raw) {
    const item = normalizeManagedTerm(raw, terms.length);
    terms.push(item);
    refreshDictionaryAfterManage();
    return item;
  }

  function updateCustomTerm(id, raw) {
    const index = terms.findIndex((item) => item.id === id && item.isCustom);
    if (index < 0) throw new Error('Chỉ có thể chỉnh sửa mục từ do admin tạo.');
    const item = normalizeManagedTerm({ ...raw, id, createdAt: terms[index].createdAt }, index);
    terms[index] = item;
    refreshDictionaryAfterManage();
    return item;
  }

  function removeCustomTerm(id) {
    const index = terms.findIndex((item) => item.id === id && item.isCustom);
    if (index < 0) throw new Error('Không tìm thấy mục từ do admin tạo.');
    terms.splice(index, 1);
    state.favorites.delete(id);
    state.learned.delete(id);
    saveFavorites();
    saveLearned();
    refreshDictionaryAfterManage();
  }

  function replaceCustomTerms(rawTerms) {
    if (!Array.isArray(rawTerms)) throw new Error('Dữ liệu nhập cần là một danh sách thuật ngữ.');
    const baseTerms = terms.filter((item) => !item.isCustom);
    terms.splice(0, terms.length, ...baseTerms);
    const accepted = [];
    rawTerms.forEach((raw, index) => {
      try {
        const item = normalizeManagedTerm({ ...raw, id: raw.id || `custom-import-${Date.now().toString(36)}-${index}` }, index);
        terms.push(item);
        accepted.push(item);
      } catch (error) {
        // Skip invalid or duplicate rows; the admin panel can review the resulting count.
      }
    });
    const validIds = new Set(terms.map((item) => item.id));
    state.favorites = new Set(Array.from(state.favorites).filter((id) => validIds.has(id)));
    state.learned = new Set(Array.from(state.learned).filter((id) => validIds.has(id)));
    saveFavorites();
    saveLearned();
    refreshDictionaryAfterManage();
    return accepted;
  }

  function init() {
    initTopicCards();
    setCategory('all');
    initSearch();
    initStudyCenter();
    initDelegatedActions();
    initMobileMenu();
    initQrStudio();
    initRevealAnimations();
    applyUrlState();
    window.ART_DICTIONARY_APP = {
      getTerms: () => terms.map((item) => ({ ...item })),
      addCustomTerm,
      updateCustomTerm,
      removeCustomTerm,
      replaceCustomTerms,
      refresh: refreshDictionaryAfterManage
    };
    window.dispatchEvent(new CustomEvent('art:dictionary-ready'));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
