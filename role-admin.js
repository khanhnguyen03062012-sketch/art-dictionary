(function () {
  'use strict';

  const STORAGE_KEY = 'artDictionaryCustomTerms';
  const PERSONAL_KEY = 'artDictionaryPersonalNotebook';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const config = window.ART_ADMIN_CONFIG || { password: 'ART2026!', sessionKey: 'artDictionaryRole' };

  function readJSON(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || 'null');
      return value ?? fallback;
    } catch (_) { return fallback; }
  }

  function categoryLabel(id) {
    const category = (window.ART_DICTIONARY_DATA?.categories || []).find((item) => item.id === id);
    return category ? category.label : 'Graphic Design';
  }

  function cleanTerm(raw, index = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const term = String(raw.term || '').trim();
    const meaning = String(raw.meaning || '').trim();
    const category = String(raw.category || 'graphic-design');
    const validCategory = (window.ART_DICTIONARY_DATA?.categories || []).some((item) => item.id === category);
    if (!term || !meaning || !validCategory) return null;
    const slug = term.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || `term-${index + 1}`;
    return {
      id: String(raw.id || `custom-${slug}-${index + 1}`),
      term,
      meaning,
      ipa: String(raw.ipa || '').trim(),
      category,
      categoryLabel: categoryLabel(category),
      visual: String(raw.visual || 'Thuật ngữ do quản trị viên bổ sung.').trim(),
      example: String(raw.example || '').trim(),
      exampleVi: String(raw.exampleVi || '').trim(),
      exampleType: 'custom',
      isCustom: true,
      createdAt: raw.createdAt || new Date().toISOString()
    };
  }

  // Load admin-created terms before the main dictionary app initializes.
  const storedTerms = readJSON(STORAGE_KEY, []);
  const customTerms = (Array.isArray(storedTerms) ? storedTerms : []).map(cleanTerm).filter(Boolean);
  if (window.ART_DICTIONARY_DATA && Array.isArray(window.ART_DICTIONARY_DATA.terms)) {
    const sourceNames = new Set(window.ART_DICTIONARY_DATA.terms.map((item) => String(item.term || '').toLocaleLowerCase('en')));
    customTerms.forEach((item) => {
      if (!sourceNames.has(item.term.toLocaleLowerCase('en'))) window.ART_DICTIONARY_DATA.terms.push(item);
    });
  }

  function saveCustomTerms() {
    const terms = window.ART_DICTIONARY_APP?.getTerms?.() || [];
    const custom = terms.filter((item) => item.isCustom).map((item) => ({ ...item }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(custom));
    return custom;
  }

  function setRole(role) {
    try { sessionStorage.setItem(config.sessionKey, role); } catch (_) { /* role choice still works without session storage */ }
    const gate = $('#role-gate');
    gate.classList.add('is-hidden');
    gate.setAttribute('aria-hidden', 'true');
    document.body.classList.toggle('is-admin', role === 'admin');
    const indicator = $('#role-indicator');
    indicator.textContent = role === 'admin' ? 'QUẢN TRỊ VIÊN' : 'HỌC SINH';
    indicator.classList.toggle('is-admin', role === 'admin');
    $('#admin-studio').hidden = role !== 'admin';
    $('#admin-nav-link').hidden = role !== 'admin';
    $('#role-switch').textContent = role === 'admin' ? 'Đổi tài khoản' : 'Đổi chế độ';
    window.dispatchEvent(new CustomEvent('art:role-changed', { detail: { role } }));
    if (role === 'admin') refreshAdminDashboard();
  }

  function showRoleGate() {
    const gate = $('#role-gate');
    gate.classList.remove('is-hidden');
    gate.setAttribute('aria-hidden', 'false');
    $('#admin-login-form').hidden = true;
    $('.role-choice-grid').hidden = false;
    $('#login-error').hidden = true;
    $('#admin-password').value = '';
    $('#admin-studio').hidden = true;
    $('#admin-nav-link').hidden = true;
    document.body.classList.remove('is-admin');
  }

  function refreshAdminDashboard() {
    const api = window.ART_DICTIONARY_APP;
    if (!api) return;
    const all = api.getTerms();
    const custom = all.filter((item) => item.isCustom);
    $('#admin-total-terms').textContent = String(all.length);
    $('#admin-custom-terms').textContent = String(custom.length);
    const learned = readJSON('artDictionaryLearned', []);
    $('#admin-learned-terms').textContent = String(Array.isArray(learned) ? learned.length : 0);
    $('#admin-library-count').textContent = `${custom.length} mục`;
    renderAdminList();
  }

  function renderAdminList() {
    const api = window.ART_DICTIONARY_APP;
    if (!api) return;
    const query = ($('#admin-library-search').value || '').trim().toLocaleLowerCase('vi');
    const filter = $('#admin-library-filter').value;
    const custom = api.getTerms().filter((item) => item.isCustom).filter((item) => {
      const matchesQuery = !query || `${item.term} ${item.meaning}`.toLocaleLowerCase('vi').includes(query);
      const matchesCategory = filter === 'all' || item.category === filter;
      return matchesQuery && matchesCategory;
    });
    $('#admin-library-count').textContent = `${custom.length} mục`;
    const list = $('#admin-word-list');
    if (!custom.length) {
      list.innerHTML = '<div class="admin-empty">Chưa có mục từ phù hợp. Hãy thêm từ mới hoặc đổi bộ lọc.</div>';
      return;
    }
    list.innerHTML = custom.map((item) => `
      <article class="admin-word-row">
        <div class="admin-word-main"><strong>${escapeHTML(item.term)}</strong><span>${escapeHTML(item.meaning)}</span><small>${escapeHTML(item.categoryLabel)}${item.ipa ? ` · ${escapeHTML(item.ipa)}` : ''}</small></div>
        <div class="admin-word-actions"><button type="button" data-admin-edit="${escapeHTML(item.id)}" aria-label="Sửa ${escapeHTML(item.term)}">Sửa</button><button type="button" class="delete-action" data-admin-delete="${escapeHTML(item.id)}" aria-label="Xóa ${escapeHTML(item.term)}">Xóa</button></div>
      </article>`).join('');
  }

  function escapeHTML(value) {
    return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function formValue(id) { return $(`#${id}`).value.trim(); }

  function clearAdminForm() {
    $('#admin-term-form').reset();
    $('#admin-edit-id').value = '';
    $('#admin-category').value = 'graphic-design';
    $('#admin-form-title').textContent = 'Thêm từ vựng mới';
    $('#admin-form-mode').textContent = 'NEW ENTRY';
    $('#admin-save-term').textContent = '＋ Thêm vào từ điển';
    $('#admin-cancel-edit').hidden = true;
    $('#admin-form-hint').textContent = 'Các mục từ mới sẽ xuất hiện ngay trong danh sách tra cứu sau khi lưu.';
  }

  function showAdminToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(showAdminToast.timeout);
    showAdminToast.timeout = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
  }

  function downloadFile(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function csvCell(value) { return `"${String(value ?? '').replace(/"/g, '""')}"`; }

  function initAdmin() {
    $('#choose-student').addEventListener('click', () => setRole('student'));
    $('#choose-admin').addEventListener('click', () => {
      $('.role-choice-grid').hidden = true;
      $('#admin-login-form').hidden = false;
      $('#admin-password').focus();
    });
    $('#back-role-choice').addEventListener('click', () => {
      $('#admin-login-form').hidden = true;
      $('.role-choice-grid').hidden = false;
      $('#login-error').hidden = true;
    });
    $('#continue-as-student').addEventListener('click', () => setRole('student'));
    $('#toggle-admin-password').addEventListener('click', () => {
      const input = $('#admin-password');
      input.type = input.type === 'password' ? 'text' : 'password';
    });
    $('#admin-login-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const entered = $('#admin-password').value;
      if (entered === config.password) {
        $('#login-error').hidden = true;
        setRole('admin');
        showAdminToast('Đăng nhập quản trị thành công.');
      } else {
        $('#login-error').hidden = false;
        $('#admin-password').select();
      }
    });
    $('#role-switch').addEventListener('click', () => {
      try { sessionStorage.removeItem(config.sessionKey); } catch (_) { /* ignore storage restrictions */ }
      showRoleGate();
    });

    $('#admin-term-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const api = window.ART_DICTIONARY_APP;
      if (!api) return showAdminToast('Ứng dụng chưa sẵn sàng. Hãy tải lại trang.');
      const editId = formValue('admin-edit-id');
      const raw = {
        term: formValue('admin-term'), meaning: formValue('admin-meaning'), category: formValue('admin-category'),
        ipa: formValue('admin-ipa'), visual: formValue('admin-visual'), example: formValue('admin-example'), exampleVi: formValue('admin-example-vi')
      };
      try {
        if (editId) api.updateCustomTerm(editId, raw);
        else api.addCustomTerm(raw);
        saveCustomTerms();
        clearAdminForm();
        refreshAdminDashboard();
        showAdminToast(editId ? 'Đã cập nhật thuật ngữ.' : 'Đã thêm thuật ngữ vào từ điển.');
      } catch (error) {
        $('#admin-form-hint').textContent = error.message;
        $('#admin-form-hint').classList.add('is-error');
      }
    });
    $('#admin-cancel-edit').addEventListener('click', clearAdminForm);
    $('#admin-word-list').addEventListener('click', (event) => {
      const edit = event.target.closest('[data-admin-edit]');
      const remove = event.target.closest('[data-admin-delete]');
      const api = window.ART_DICTIONARY_APP;
      if (edit && api) {
        const item = api.getTerms().find((term) => term.id === edit.dataset.adminEdit);
        if (!item) return;
        $('#admin-edit-id').value = item.id;
        $('#admin-term').value = item.term;
        $('#admin-meaning').value = item.meaning;
        $('#admin-category').value = item.category;
        $('#admin-ipa').value = item.ipa || '';
        $('#admin-visual').value = item.visual || '';
        $('#admin-example').value = item.example || '';
        $('#admin-example-vi').value = item.exampleVi || '';
        $('#admin-form-title').textContent = 'Chỉnh sửa từ vựng';
        $('#admin-form-mode').textContent = 'EDIT ENTRY';
        $('#admin-save-term').textContent = 'Lưu thay đổi';
        $('#admin-cancel-edit').hidden = false;
        $('#admin-form-hint').textContent = 'Bạn đang chỉnh sửa một mục từ do quản trị viên tạo.';
        $('#admin-form-hint').classList.remove('is-error');
        $('#admin-term').focus();
        $('#admin-term-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      if (remove && api) {
        const item = api.getTerms().find((term) => term.id === remove.dataset.adminDelete);
        if (!item || !window.confirm(`Xóa thuật ngữ “${item.term}”?`)) return;
        api.removeCustomTerm(item.id);
        saveCustomTerms();
        refreshAdminDashboard();
        showAdminToast(`Đã xóa “${item.term}”.`);
      }
    });
    $('#admin-library-search').addEventListener('input', renderAdminList);
    $('#admin-library-filter').addEventListener('change', renderAdminList);
    $('#admin-export-json').addEventListener('click', () => {
      const custom = (window.ART_DICTIONARY_APP?.getTerms?.() || []).filter((item) => item.isCustom);
      downloadFile('art-dictionary-custom-terms.json', JSON.stringify(custom, null, 2), 'application/json;charset=utf-8');
    });
    $('#admin-export-csv').addEventListener('click', () => {
      const custom = (window.ART_DICTIONARY_APP?.getTerms?.() || []).filter((item) => item.isCustom);
      const rows = [['English', 'Vietnamese', 'Category', 'IPA', 'Explanation', 'Example', 'Example translation'], ...custom.map((item) => [item.term, item.meaning, item.categoryLabel, item.ipa, item.visual, item.example, item.exampleVi])];
      downloadFile('art-dictionary-custom-terms.csv', '\ufeff' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
    });
    $('#admin-import-file').addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const incoming = Array.isArray(parsed) ? parsed : parsed.terms;
        if (!Array.isArray(incoming)) throw new Error('File JSON cần chứa một mảng thuật ngữ hoặc thuộc tính terms.');
        const current = (window.ART_DICTIONARY_APP?.getTerms?.() || []).filter((item) => item.isCustom);
        const merged = current.slice();
        incoming.forEach((item, index) => {
          const cleaned = cleanTerm(item, index);
          if (!cleaned) return;
          const duplicate = merged.findIndex((entry) => entry.term.toLocaleLowerCase('en') === cleaned.term.toLocaleLowerCase('en'));
          if (duplicate >= 0) merged[duplicate] = { ...cleaned, id: merged[duplicate].id };
          else merged.push({ ...cleaned, id: `custom-import-${Date.now()}-${index}` });
        });
        window.ART_DICTIONARY_APP.replaceCustomTerms(merged);
        saveCustomTerms();
        refreshAdminDashboard();
        showAdminToast(`Đã nhập dữ liệu. Kho hiện có ${merged.length} mục từ admin.`);
      } catch (error) {
        showAdminToast(`Không thể nhập file: ${error.message}`);
      } finally { event.target.value = ''; }
    });
    $('#admin-clear-custom').addEventListener('click', () => {
      const current = (window.ART_DICTIONARY_APP?.getTerms?.() || []).filter((item) => item.isCustom);
      if (!current.length) return showAdminToast('Kho từ admin đang trống.');
      if (!window.confirm(`Bạn muốn xóa toàn bộ ${current.length} mục từ do admin tạo?`)) return;
      window.ART_DICTIONARY_APP.replaceCustomTerms([]);
      saveCustomTerms();
      clearAdminForm();
      refreshAdminDashboard();
      showAdminToast('Đã xóa toàn bộ từ do admin tạo.');
    });

    initStudentTools();
    window.addEventListener('art:dictionary-ready', refreshAdminDashboard);
    let savedRole = null;
    try { savedRole = sessionStorage.getItem(config.sessionKey); } catch (_) { /* role selector will be shown */ }
    if (savedRole === 'student' || savedRole === 'admin') setRole(savedRole);
  }

  function initStudentTools() {
    const personal = readJSON(PERSONAL_KEY, []);
    let personalWords = Array.isArray(personal) ? personal : [];
    function renderNotebook() {
      $('#notebook-count').textContent = `${personalWords.length} GHI CHÚ`;
      const root = $('#personal-word-list');
      if (!personalWords.length) {
        root.innerHTML = '<p class="notebook-empty">Những từ bạn tự lưu sẽ xuất hiện ở đây.</p>';
        return;
      }
      root.innerHTML = personalWords.map((item, index) => `<article class="notebook-row"><div><strong>${escapeHTML(item.term)}</strong><span>${escapeHTML(item.meaning)}</span></div><button type="button" data-note-delete="${index}" aria-label="Xóa ${escapeHTML(item.term)}">×</button></article>`).join('');
    }
    $('#personal-word-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const term = $('#personal-word').value.trim();
      const meaning = $('#personal-meaning').value.trim();
      if (!term || !meaning) return;
      if (personalWords.some((item) => item.term.toLocaleLowerCase('en') === term.toLocaleLowerCase('en'))) {
        showAdminToast('Từ này đã có trong sổ tay của bạn.');
        return;
      }
      personalWords.unshift({ term, meaning, createdAt: new Date().toISOString() });
      localStorage.setItem(PERSONAL_KEY, JSON.stringify(personalWords));
      $('#personal-word-form').reset();
      renderNotebook();
      showAdminToast('Đã lưu vào sổ tay riêng.');
    });
    $('#personal-word-list').addEventListener('click', (event) => {
      const button = event.target.closest('[data-note-delete]');
      if (!button) return;
      personalWords.splice(Number(button.dataset.noteDelete), 1);
      localStorage.setItem(PERSONAL_KEY, JSON.stringify(personalWords));
      renderNotebook();
    });
    renderNotebook();

    const goalKey = 'artDictionaryDailyGoal';
    const todayKey = new Date().toLocaleDateString('en-CA');
    let goal = Math.max(1, Math.min(50, Number(localStorage.getItem(goalKey) || 5)));
    $('#daily-goal-input').value = String(goal);
    const dailyFill = () => {
      let record = readJSON('artDictionaryDailyLog', { date: todayKey, ids: [] });
      if (!record || record.date !== todayKey) record = { date: todayKey, ids: [] };
      const count = Array.isArray(record.ids) ? record.ids.length : 0;
      $('#daily-learned-count').textContent = String(count);
      $('#daily-progress-fill').style.width = `${Math.min(100, count / goal * 100)}%`;
      $('#daily-progress-caption').textContent = count >= goal ? 'Bạn đã hoàn thành mục tiêu hôm nay. Tuyệt lắm!' : `Còn ${goal - count} từ nữa để hoàn thành mục tiêu hôm nay.`;
      $('#daily-goal-status').textContent = count >= goal ? 'GOAL COMPLETED' : 'KEEP IT GOING';
    };
    $('#daily-goal-input').addEventListener('change', () => {
      goal = Math.max(1, Math.min(50, Number($('#daily-goal-input').value) || 5));
      $('#daily-goal-input').value = String(goal);
      localStorage.setItem(goalKey, String(goal));
      dailyFill();
    });
    window.addEventListener('art:daily-progress', dailyFill);
    dailyFill();

    let selectedMinutes = 25;
    let seconds = selectedMinutes * 60;
    let timerId = null;
    let running = false;
    function paintTimer() {
      const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
      const secs = (seconds % 60).toString().padStart(2, '0');
      $('#focus-clock').textContent = `${minutes}:${secs}`;
      $('#timer-start').textContent = running ? 'Tạm dừng' : seconds === 0 ? 'Bắt đầu lại' : 'Bắt đầu';
    }
    function stopTimer() { if (timerId) window.clearInterval(timerId); timerId = null; running = false; }
    $$('[data-timer-minutes]').forEach((button) => button.addEventListener('click', () => {
      stopTimer();
      selectedMinutes = Number(button.dataset.timerMinutes);
      seconds = selectedMinutes * 60;
      $$('[data-timer-minutes]').forEach((item) => item.classList.toggle('is-active', item === button));
      $('#timer-status').textContent = `Đã chọn phiên ${button.dataset.timerMinutes} phút.`;
      paintTimer();
    }));
    $('#timer-start').addEventListener('click', () => {
      if (running) { stopTimer(); $('#timer-status').textContent = 'Đã tạm dừng. Bạn có thể tiếp tục bất cứ lúc nào.'; paintTimer(); return; }
      if (seconds === 0) seconds = selectedMinutes * 60;
      running = true;
      $('#timer-status').textContent = 'Đang tập trung. Hãy dành thời gian cho một việc tại một thời điểm.';
      timerId = window.setInterval(() => {
        seconds = Math.max(0, seconds - 1);
        paintTimer();
        if (seconds === 0) {
          stopTimer();
          $('#timer-status').textContent = 'Hoàn thành phiên tập trung! Nghỉ ngắn trước khi bắt đầu lượt mới nhé.';
          showAdminToast('Bạn đã hoàn thành phiên tập trung.');
        }
      }, 1000);
      paintTimer();
    });
    $('#timer-reset').addEventListener('click', () => {
      stopTimer();
      selectedMinutes = Number($('.timer-presets .is-active')?.dataset.timerMinutes || 25);
      seconds = selectedMinutes * 60;
      $('#timer-status').textContent = 'Đã đặt lại bộ hẹn giờ.';
      paintTimer();
    });
    paintTimer();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAdmin, { once: true });
  else initAdmin();
})();
