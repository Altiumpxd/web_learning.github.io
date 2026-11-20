/* =============================================================
 * TOEIC Squad – Frontend (HTML + JavaScript thuần)
 * Gọi backend Google Apps Script qua API_URL trong config.js
 * ============================================================= */

const S = {
  token: localStorage.getItem('ts_token') || '',
  user: JSON.parse(localStorage.getItem('ts_user') || 'null'),
  accent: localStorage.getItem('ts_accent') || 'en-US',
  vocabTopic: '',
  cleanups: []
};

const MOD = { vocab: 'Từ vựng', reading: 'Reading', listening: 'Listening', writing: 'Writing', speaking: 'Speaking' };
const TT = {
  picture_sentence: 'Câu theo từ cho trước', email: 'Trả lời e-mail', opinion: 'Bài luận nêu ý kiến',
  read_aloud: 'Đọc to đoạn văn', describe_picture: 'Mô tả tranh', respond_questions: 'Trả lời câu hỏi',
  respond_info: 'Trả lời dựa trên thông tin', express_opinion: 'Nêu ý kiến'
};
const CRIT = {
  task: 'Hoàn thành yêu cầu', grammar: 'Ngữ pháp', vocab: 'Từ vựng', organization: 'Bố cục',
  pronunciation: 'Phát âm', fluency: 'Trôi chảy', grammar_vocab: 'Ngữ pháp & từ vựng', relevance: 'Đúng trọng tâm'
};

/* ------------------------- helpers ------------------------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const short = (s, n = 140) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const formData = f => Object.fromEntries(new FormData(f).entries());
const todayStr = (add = 0) => { const d = new Date(); d.setDate(d.getDate() + add); return d.toLocaleDateString('en-CA'); };

function view(html) { $('#app').innerHTML = html; window.scrollTo(0, 0); }
function toast(msg, type = 'info') {
  const t = document.createElement('div');
  t.className = 'toast ' + type; t.textContent = msg; t.setAttribute('role', 'status');
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), 4000);
}
let loadingN = 0;
function loading(on) { loadingN = Math.max(0, loadingN + (on ? 1 : -1)); $('#loading').hidden = loadingN === 0; }
/** Bọc handler: bắt lỗi và hiện thông báo. */
function safe(fn) {
  return function (e) {
    try { const p = fn.call(this, e); if (p && p.catch) p.catch(err => toast(err.message || String(err), 'err')); }
    catch (err) { toast(err.message || String(err), 'err'); }
  };
}
function on(sel, ev, fn, root = document) { $$(sel, root).forEach(el => el.addEventListener(ev, fn)); }
function addCleanup(fn) { S.cleanups.push(fn); }
function runCleanups() {
  S.cleanups.splice(0).forEach(f => { try { f(); } catch (e) { } });
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

/* --------------------------- API --------------------------- */
async function api(action, data = {}, opt = {}) {
  if (typeof API_URL === 'undefined' || !/^https:\/\/script\.google(usercontent)?\.com\//.test(API_URL)) {
    throw new Error('Chưa dán URL Apps Script (…/exec) vào file config.js');
  }
  if (!opt.silent) loading(true);
  try {
    let res;
    try {
      res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action, token: S.token, data }) });
    } catch (e) {
      throw new Error('Không kết nối được server. Kiểm tra mạng hoặc URL trong config.js.');
    }
    let j;
    try { j = await res.json(); } catch (e) { throw new Error('Server trả về dữ liệu lạ. Kiểm tra lại bước Deploy (Who has access: Anyone).'); }
    if (!j.ok) {
      if (String(j.error).indexOf('AUTH') === 0) { clearAuth(); location.hash = '#login'; }
      throw new Error(j.error);
    }
    return j.data;
  } finally { if (!opt.silent) loading(false); }
}
function setAuth(r) {
  S.token = r.token; S.user = r.user;
  localStorage.setItem('ts_token', r.token); localStorage.setItem('ts_user', JSON.stringify(r.user));
  renderNav();
}
function setUser(u) { S.user = u; localStorage.setItem('ts_user', JSON.stringify(u)); }
function clearAuth() {
  S.token = ''; S.user = null;
  localStorage.removeItem('ts_token'); localStorage.removeItem('ts_user');
  renderNav();
}

/* ------------------------- router -------------------------- */
const ROUTES = {
  login: viewLogin, home: viewHome, vocab: viewVocab,
  reading: () => viewPractice('reading'), listening: () => viewPractice('listening'),
  dictation: viewDictation, shadowing: viewShadowing,
  writing: () => viewTasks('writing'), speaking: () => viewTasks('speaking'),
  review: viewReview, group: viewGroup, assignment: viewAssignment,
  errors: viewErrors, placement: viewPlacement, profile: viewProfile
};
function renderNav() {
  $('#nav').hidden = !S.token;
  const cur = (location.hash.slice(1).split('/')[0]) || 'home';
  $$('#nav a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + cur));
}
async function router() {
  runCleanups();
  const [name, param] = location.hash.slice(1).split('/');
  if (!S.token && name !== 'login') { location.hash = '#login'; return; }
  renderNav();
  const fn = ROUTES[name] || viewHome;
  try { await fn(param); }
  catch (e) {
    view(`<div class="card err"><b>Có lỗi:</b> ${esc(e.message)}</div><button type="button" class="btn" id="retry">Thử lại</button>`);
    $('#retry').onclick = router;
  }
}
window.addEventListener('hashchange', router);
window.addEventListener('DOMContentLoaded', router);

/* -------------------- Text-to-Speech ----------------------- */
let VOICES = [];
function loadVoices() { if ('speechSynthesis' in window) VOICES = speechSynthesis.getVoices().filter(v => /^en[-_]/i.test(v.lang)); }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
function voicesFor(accent) {
  const a = VOICES.filter(v => v.lang.replace('_', '-').toLowerCase().startsWith(accent.toLowerCase()));
  return a.length ? a : VOICES;
}
function splitLines(s) { return String(s || '').split(/\n|\s\/\s/).map(x => x.trim()).filter(Boolean); }
/** Đọc lần lượt từng dòng; dòng bắt đầu "M:" / "W:" sẽ dùng giọng khác nhau. */
function speakLines(lines, opt = {}) {
  if (!('speechSynthesis' in window)) { toast('Trình duyệt không hỗ trợ đọc văn bản (TTS). Hãy dùng Chrome hoặc Edge.', 'err'); return Promise.resolve(); }
  speechSynthesis.cancel();
  const vs = voicesFor(opt.accent || S.accent);
  return new Promise(resolve => {
    let i = 0;
    const next = () => {
      if (i >= lines.length) { resolve(); return; }
      let txt = String(lines[i++]).trim(), vi = 0;
      const m = txt.match(/^(M|W|Man|Woman|Speaker\s*\d+)\s*:\s*/i);
      if (m) { vi = /^w/i.test(m[1]) ? 1 : 0; txt = txt.slice(m[0].length); }
      if (!txt) { next(); return; }
      const u = new SpeechSynthesisUtterance(txt);
      const v = vs.length ? vs[vi % vs.length] : null;
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
      u.rate = opt.rate || 0.95;
      u.onend = () => setTimeout(next, opt.gap || 400);
      u.onerror = () => resolve();
      speechSynthesis.speak(u);
    };
    next();
  });
}
function accentSelect() {
  return `<label>Giọng đọc<select id="accent"><option value="en-US">Mỹ (US)</option><option value="en-GB">Anh (UK)</option><option value="en-AU">Úc (AU)</option></select></label>`;
}
function bindAccent() {
  const s = $('#accent'); if (!s) return;
  s.value = S.accent;
  s.onchange = () => { S.accent = s.value; localStorage.setItem('ts_accent', s.value); };
}

/* ------------------ So khớp từ (LCS) ------------------------ */
function normWords(s) { return String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean); }
function diffWords(target, said) {
  const a = normWords(target), b = normWords(said), n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const hit = new Array(n).fill(false);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { hit[i] = true; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  const score = n ? Math.round(hit.filter(Boolean).length * 100 / n) : 0;
  return { score, html: a.map((w, k) => `<span class="${hit[k] ? 'w-ok' : 'w-bad'}">${esc(w)}</span>`).join(' ') };
}

/* ---------------------- Timer ------------------------------ */
function countdown(el, secs, onEnd) {
  let left = Math.max(0, Math.floor(secs));
  const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  if (el) el.textContent = '⏱ ' + fmt(left);
  const id = setInterval(() => {
    left--;
    if (el) el.textContent = '⏱ ' + fmt(Math.max(left, 0));
    if (left <= 0) { clearInterval(id); onEnd && onEnd(); }
  }, 1000);
  const stop = () => clearInterval(id);
  addCleanup(stop);
  return stop;
}

/* ------------------ Ghi âm + Speech-to-text ----------------- */
async function startRecording(onUpdate) {
  if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('Trình duyệt không hỗ trợ ghi âm. Hãy dùng Chrome/Edge bản mới.');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t)) || '';
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  let finalText = '', interim = '', active = true, sr = null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    sr = new SR(); sr.lang = 'en-US'; sr.continuous = true; sr.interimResults = true;
    sr.onresult = e => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript + ' '; else interim += r[0].transcript;
      }
      onUpdate && onUpdate((finalText + interim).trim());
    };
    sr.onerror = () => { };
    sr.onend = () => { if (active) { try { sr.start(); } catch (e) { } } };
    try { sr.start(); } catch (e) { }
  }
  rec.start();
  return {
    stop: () => new Promise(resolve => {
      active = false;
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunks, { type: (rec.mimeType || mime || 'audio/webm') });
        setTimeout(() => resolve({ blob, transcript: (finalText + interim).trim() }), 700);
      };
      if (sr) { try { sr.stop(); } catch (e) { } }
      if (rec.state !== 'inactive') rec.stop(); else rec.onstop();
    })
  };
}
function blobToB64(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
}

/* ========================== LOGIN ========================== */
function viewLogin() {
  if (S.token) { location.hash = '#home'; return; }
  view(`<div class="auth card">
    <h2>🎯 TOEIC Squad</h2><p class="muted">Học TOEIC cùng bạn bè – miễn phí</p>
    <div class="tabs" role="tablist"><button type="button" class="tab active" data-t="login">Đăng nhập</button><button type="button" class="tab" data-t="reg">Đăng ký</button></div>
    <form id="f-login">
      <label>Tên đăng nhập<input name="username" required autocomplete="username"></label>
      <label>Mật khẩu<input name="password" type="password" required autocomplete="current-password"></label>
      <button class="btn primary">Đăng nhập</button>
    </form>
    <form id="f-reg" hidden>
      <label>Tên đăng nhập (chữ thường, số, _ .)<input name="username" required pattern="[a-zA-Z0-9_.]{3,20}" autocomplete="username"></label>
      <label>Tên hiển thị<input name="display_name" required maxlength="40"></label>
      <label>Mật khẩu (≥ 6 ký tự)<input name="password" type="password" required minlength="6" autocomplete="new-password"></label>
      <label>Mã mời nhóm<input name="invite_code" required></label>
      <button class="btn primary">Tạo tài khoản</button>
      <p class="small muted">Mật khẩu không có thời hạn – bạn chỉ cần đổi khi muốn (trong mục Hồ sơ).</p>
    </form></div>`);
  on('.tab', 'click', e => {
    const t = e.currentTarget.dataset.t;
    $$('.tab').forEach(b => b.classList.toggle('active', b === e.currentTarget));
    $('#f-login').hidden = t !== 'login'; $('#f-reg').hidden = t !== 'reg';
  });
  $('#f-login').addEventListener('submit', safe(async e => {
    e.preventDefault();
    setAuth(await api('login', formData(e.target)));
    location.hash = '#home';
  }));
  $('#f-reg').addEventListener('submit', safe(async e => {
    e.preventDefault();
    setAuth(await api('register', formData(e.target)));
    toast('Tạo tài khoản thành công! Hãy làm placement test.', 'ok');
    location.hash = '#placement';
  }));
}

/* ========================== HOME =========================== */
async function viewHome() {
  const d = await api('getDashboard');
  setUser(d.user);
  const stat = (l, v) => `<div class="stat"><span class="muted small">${l}</span><b>${v}</b></div>`;
  view(`<h2>Chào ${esc(d.user.display_name)} 👋</h2>
    ${!d.user.level ? `<div class="card warn">Bạn chưa có level. <a class="btn small primary" href="#placement">Làm placement test (15 phút)</a></div>` : ''}
    <div class="stats">${stat('🔥 Streak', d.user.streak + ' ngày')}${stat('⭐ XP hôm nay', d.xp_today)}${stat('📅 XP tuần này', d.xp_week)}${stat('🎯 Level', d.user.level || '—')}</div>
    <div class="grid2">
      <div class="card"><h3>Hôm nay cần làm</h3>
        <ul class="todo">
          <li>Từ vựng: <b>${d.due_words}</b> từ cần ôn · ${d.new_words} từ mới – <a href="#vocab">Học ngay</a></li>
          <li>Bài cần chấm giúp bạn: <b>${d.reviews}</b> – <a href="#review">Chấm bài</a></li>
          <li>Daily Speaking: ${d.checked_in ? '✅ đã check-in' : `<button type="button" class="btn small" id="btn-checkin">🎙 Check-in</button>`}</li>
        </ul>
        <h4>Bài tập được giao</h4>
        ${d.pending.length ? d.pending.map(a => `<div class="row between"><span>${esc(a.title)} <span class="tag">${MOD[a.module] || a.module}</span> <span class="small ${a.overdue ? '' : 'muted'}">${a.overdue ? '⚠️ quá hạn ' : 'hạn '}${esc(a.due_date)}</span></span><a class="btn small primary" href="#assignment/${a.assignment_id}">Làm</a></div>`).join('') : '<p class="muted">Không có bài tập nào 🎉</p>'}
      </div>
      <div class="card"><h3>Nhóm của tôi</h3>
        ${d.groups.length ? d.groups.map(g => `<div class="row between"><span><b>${esc(g.name)}</b><br><span class="small muted">📅 ${esc(g.schedule || 'Chưa có lịch')}</span></span><span>${g.meet_link ? `<a class="btn small" target="_blank" rel="noopener" href="${esc(g.meet_link)}">🎥 Họp</a> ` : ''}<a class="btn small" href="#group/${g.group_id}">Xem</a></span></div>`).join('') : '<p class="muted">Chưa ở nhóm nào. <a href="#group">Tạo / tham gia nhóm</a></p>'}
      </div>
    </div>
    <div class="card"><h3>Luyện tập</h3><div class="modules">
      <a href="#vocab">📚 Từ vựng<br><span class="small muted">Flashcard + Quiz</span></a>
      <a href="#reading">📖 Reading<br><span class="small muted">Part 5 · 6 · 7</span></a>
      <a href="#listening">🎧 Listening<br><span class="small muted">Part 1 – 4</span></a>
      <a href="#dictation">✍️ Dictation<br><span class="small muted">Nghe – chép</span></a>
      <a href="#writing">📝 Writing<br><span class="small muted">Theo đề TOEIC</span></a>
      <a href="#speaking">🎤 Speaking<br><span class="small muted">Ghi âm + chấm</span></a>
      <a href="#shadowing">🗣️ Shadowing<br><span class="small muted">Nghe – nói theo</span></a>
      <a href="#errors">❌ Sổ lỗi sai<br><span class="small muted">Ôn câu đã sai</span></a>
    </div></div>`);
  const b = $('#btn-checkin');
  if (b) b.onclick = safe(async () => { await api('checkin'); toast('Đã check-in Daily Speaking 🎙 +XP', 'ok'); viewHome(); });
}

/* ======================== VOCABULARY ======================= */
async function viewVocab() {
  const d = await api('getDueWords', { topic: S.vocabTopic, new_limit: 10 });
  const st = d.stats;
  view(`<h2>📚 Từ vựng</h2>
    <div class="stats">
      <div class="stat"><span class="muted small">Tổng số từ</span><b>${st.total}</b></div>
      <div class="stat"><span class="muted small">Đang học</span><b>${st.learning}</b></div>
      <div class="stat"><span class="muted small">Đã thuộc (hộp ≥ 4)</span><b>${st.mastered}</b></div>
      <div class="stat"><span class="muted small">Cần ôn hôm nay</span><b>${st.due_today}</b></div>
    </div>
    <div class="row"><label>Chủ đề<select id="topic"><option value="">Tất cả chủ đề</option>${d.topics.map(t => `<option ${t === S.vocabTopic ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label></div>
    <div class="tabs"><button type="button" class="tab active" data-t="flash">Flashcard</button><button type="button" class="tab" data-t="quiz">Quiz</button><button type="button" class="tab" data-t="add">Thêm từ</button></div>
    <div id="vz"></div>`);
  $('#topic').onchange = e => { S.vocabTopic = e.target.value; viewVocab(); };
  const queue = [...d.due, ...d.fresh];
  const box = $('#vz');
  const show = t => {
    $$('.tab').forEach(b => b.classList.toggle('active', b.dataset.t === t));
    if (t === 'flash') vocabFlash(box, queue.slice());
    else if (t === 'quiz') vocabQuiz(box, queue.slice(), d.pool);
    else vocabAdd(box);
  };
  on('.tab', 'click', e => show(e.currentTarget.dataset.t));
  show('flash');
}

function vocabFlash(box, queue) {
  if (!queue.length) { box.innerHTML = '<div class="card center">Không có từ cần ôn 🎉 Hãy chọn chủ đề khác, làm Quiz hoặc thêm từ mới.</div>'; return; }
  let i = 0;
  const show = () => {
    if (i >= queue.length) {
      box.innerHTML = `<div class="card center"><h3>Xong phiên ôn 🎉</h3><p class="muted">Từ đã ôn sẽ quay lại đúng ngày theo lịch Leitner.</p><button type="button" class="btn primary" id="again">Tải phiên mới</button></div>`;
      $('#again', box).onclick = () => viewVocab();
      return;
    }
    const w = queue[i];
    box.innerHTML = `<div class="card flash">
      <div class="muted small">${i + 1}/${queue.length} · ${w._again ? 'Ôn lại' : (w.box ? 'Hộp ' + w.box : 'Từ mới')} · ${esc(w.topic)} · ${esc(w.level)}</div>
      <div class="word">${esc(w.word)} <button type="button" class="icon" id="say" aria-label="Phát âm">🔊</button></div>
      <div class="muted">${esc(w.pos)}</div>
      <div id="back" hidden>
        <div class="ipa">${esc(w.ipa)}</div>
        <div class="meaning">${esc(w.meaning_vi)}</div>
        ${w.example_en ? `<div class="example">${esc(w.example_en)} <button type="button" class="icon" id="sayex" aria-label="Đọc ví dụ">🔊</button></div>` : ''}
      </div>
      <div class="actions"><button type="button" class="btn primary" id="flip">Lật thẻ</button>
        <span id="grade" hidden><button type="button" class="btn bad" id="no">😕 Quên</button> <button type="button" class="btn good" id="yes">😀 Nhớ</button></span></div>
    </div>`;
    speakLines([w.word]);
    $('#say', box).onclick = () => speakLines([w.word]);
    $('#flip', box).onclick = () => {
      $('#back', box).hidden = false; $('#grade', box).hidden = false; $('#flip', box).hidden = true;
      const ex = $('#sayex', box); if (ex) ex.onclick = () => speakLines([w.example_en]);
    };
    const grade = ok => {
      if (!w._again) api('reviewWord', { word_id: w.word_id, correct: ok }, { silent: true }).catch(e => toast(e.message, 'err'));
      if (!ok && !w._again) queue.push(Object.assign({}, w, { _again: true }));
      i++; show();
    };
    $('#no', box).onclick = () => grade(false);
    $('#yes', box).onclick = () => grade(true);
  };
  show();
}

function vocabQuiz(box, items, pool) {
  items = shuffle(items).slice(0, 15);
  if (pool.length < 4) { box.innerHTML = '<div class="card">Cần ít nhất 4 từ trong ngân hàng từ để làm quiz.</div>'; return; }
  if (!items.length) { box.innerHTML = '<div class="card center">Không có từ để quiz. Hãy chọn chủ đề khác hoặc quay lại vào ngày mai.</div>'; return; }
  let i = 0, score = 0;
  const next = () => {
    if (i >= items.length) {
      box.innerHTML = `<div class="card center"><h3>Kết quả: ${score}/${items.length}</h3><button type="button" class="btn primary" id="again">Làm lại</button></div>`;
      $('#again', box).onclick = () => viewVocab();
      return;
    }
    const w = items[i];
    const re = new RegExp('\\b' + escRe(w.word) + '\\w*', 'i');
    const types = ['meaning', 'listen'];
    if (w.example_en && re.test(w.example_en)) types.push('fill', 'fill');
    const type = types[Math.floor(Math.random() * types.length)];
    const done = ok => {
      if (ok) score++;
      api('reviewWord', { word_id: w.word_id, correct: ok }, { silent: true }).catch(e => toast(e.message, 'err'));
      $('#fb', box).innerHTML = `<p>${ok ? '✅ Chính xác!' : '❌ Chưa đúng.'} <b>${esc(w.word)}</b> ${esc(w.ipa)} – ${esc(w.meaning_vi)}</p><button type="button" class="btn primary" id="nx">Câu tiếp →</button>`;
      $('#nx', box).onclick = () => { i++; next(); };
      $('#nx', box).focus();
    };
    const head = `<div class="muted small">Câu ${i + 1}/${items.length}</div>`;
    if (type === 'listen') {
      box.innerHTML = `<div class="card">${head}<p>🎧 Nghe và gõ lại từ:</p><button type="button" class="btn" id="play">🔊 Nghe</button>
        <form id="lf" class="row"><input id="lin" autocomplete="off" placeholder="Gõ từ bạn nghe được"><button class="btn primary">Kiểm tra</button></form><div id="fb"></div></div>`;
      speakLines([w.word]);
      $('#play', box).onclick = () => speakLines([w.word]);
      $('#lf', box).addEventListener('submit', e => {
        e.preventDefault();
        if ($('#lin', box).disabled) return;
        $('#lin', box).disabled = true;
        done($('#lin', box).value.trim().toLowerCase() === w.word.toLowerCase());
      });
      $('#lin', box).focus();
      return;
    }
    const others = shuffle(pool.filter(p => p.word_id !== w.word_id && p.word.toLowerCase() !== w.word.toLowerCase())).slice(0, 3);
    const opts = shuffle([{ word_id: w.word_id, word: w.word, meaning_vi: w.meaning_vi }, ...others]);
    const q = type === 'meaning'
      ? `<p>Nghĩa của từ <b>${esc(w.word)}</b> là gì?</p>`
      : `<p>Chọn từ phù hợp điền vào chỗ trống:</p><p class="ref">${esc(w.example_en.replace(re, '_____'))}</p>`;
    box.innerHTML = `<div class="card">${head}${q}<div>${opts.map((o, k) => `<button type="button" class="btn opt-btn" data-k="${k}" style="display:block;width:100%;text-align:left;margin:6px 0">${esc(type === 'meaning' ? o.meaning_vi : o.word)}</button>`).join('')}</div><div id="fb"></div></div>`;
    on('.opt-btn', 'click', e => {
      const k = Number(e.currentTarget.dataset.k);
      $$('.opt-btn', box).forEach((b, idx) => { b.disabled = true; if (opts[idx].word_id === w.word_id) b.classList.add('good'); });
      if (opts[k].word_id !== w.word_id) e.currentTarget.classList.add('bad');
      done(opts[k].word_id === w.word_id);
    }, box);
  };
  next();
}

function vocabAdd(box) {
  box.innerHTML = `<form class="card" id="af"><h3>Thêm từ của riêng bạn</h3>
    <div class="row"><label>Từ (English)<input name="word" required></label><label>Nghĩa tiếng Việt<input name="meaning_vi" required></label></div>
    <div class="row"><label>Phiên âm<input name="ipa" placeholder="/.../"></label><label>Từ loại<input name="pos" placeholder="n / v / adj"></label><label>Chủ đề<input name="topic" placeholder="Cá nhân"></label></div>
    <label>Câu ví dụ<input name="example_en"></label>
    <button class="btn primary">Lưu từ</button></form>`;
  $('#af', box).addEventListener('submit', safe(async e => {
    e.preventDefault();
    const f = e.target;
    await api('addWord', formData(f));
    toast('Đã thêm từ vào bộ của bạn', 'ok'); f.reset();
  }));
}

/* =================== READING / LISTENING =================== */
function viewPractice(mod) {
  const parts = mod === 'reading'
    ? [[5, 'Part 5 – Câu chưa hoàn chỉnh'], [6, 'Part 6 – Hoàn thành đoạn văn'], [7, 'Part 7 – Đọc hiểu']]
    : [[1, 'Part 1 – Mô tả tranh'], [2, 'Part 2 – Hỏi đáp'], [3, 'Part 3 – Hội thoại'], [4, 'Part 4 – Bài nói ngắn']];
  view(`<h2>${mod === 'reading' ? '📖 Reading' : '🎧 Listening'}</h2>
    <form class="card" id="pf"><div class="row">
      <label>Part<select name="part"><option value="">Tất cả</option>${parts.map(p => `<option value="${p[0]}">${p[1]}</option>`).join('')}</select></label>
      <label>Level<select name="level"><option value="">Tất cả</option><option>A</option><option>B</option><option>C</option></select></label>
      <label>Số câu<input name="limit" type="number" min="1" max="50" value="10"></label>
      ${mod === 'listening' ? accentSelect() : ''}
      <label class="chk"><input type="checkbox" name="timed"> Bấm giờ như thi thật</label>
    </div><button class="btn primary">Bắt đầu</button>
    ${mod === 'listening' ? '<p class="small muted">Audio được đọc bằng giọng máy của trình duyệt (miễn phí). Chrome/Edge có nhiều giọng nhất.</p>' : ''}</form>
    <div id="quiz"></div>`);
  bindAccent();
  $('#pf').addEventListener('submit', safe(async e => {
    e.preventDefault();
    const f = formData(e.target);
    const qs = await api('getQuestions', { module: mod, part: f.part, level: f.level, limit: Number(f.limit) || 10 });
    if (!qs.length) { $('#quiz').innerHTML = '<div class="card">Chưa có câu hỏi phù hợp. Admin có thể thêm vào tab <b>Questions</b> trong Google Sheet.</div>'; return; }
    renderQuiz($('#quiz'), qs, { timed: !!f.timed, module: mod });
  }));
}

function secPerQ(q) { return q.module === 'listening' ? 35 : (q.part === 5 ? 30 : q.part === 6 ? 40 : 60); }

function renderQuiz(box, qs, opt = {}) {
  const qmap = {}, pmap = {};
  let html = '', last = null;
  qs.forEach((q, n) => {
    qmap[q.q_id] = q;
    const listen = q.module === 'listening';
    if (q.passage) {
      pmap[q.passage.passage_id] = q.passage;
      if (q.passage.passage_id !== last) {
        const p = q.passage;
        html += `<div class="card passage">${p.title ? `<div class="muted small">${esc(p.title)}</div>` : ''}
          ${p.image_url ? `<img class="pic" src="${esc(p.image_url)}" alt="Hình minh hoạ">` : ''}
          ${listen
            ? (p.audio_url ? `<audio controls src="${esc(p.audio_url)}"></audio>` : '') + (p.content ? `<button type="button" class="btn small" data-pass="${esc(p.passage_id)}">▶ Nghe</button><div class="transcript small" data-tr="${esc(p.passage_id)}" hidden>${esc(p.content)}</div>` : '')
            : `<div class="ptext">${esc(p.content)}</div>`}
        </div>`;
      }
      last = q.passage.passage_id;
    } else last = null;
    const hide = listen && (q.part === 1 || q.part === 2);
    html += `<div class="card q" data-q="${esc(q.q_id)}">
      <div class="row between"><b>Câu ${n + 1}</b><span class="tag">${listen ? 'Listening' : 'Reading'} · Part ${q.part} · ${esc(q.level)}</span></div>
      ${hide ? `<button type="button" class="btn small" data-say="${esc(q.q_id)}">▶ Nghe câu hỏi & đáp án</button>` : ''}
      <div class="qtext" ${hide ? 'hidden' : ''}>${esc(q.question)}</div>
      <div class="opts">${q.options.map((o, k) => {
        const L = 'ABCD'[k];
        return `<label class="opt" data-l="${L}"><input type="radio" name="${esc(q.q_id)}" value="${L}"><b>(${L})</b> <span class="otext" ${hide ? 'hidden' : ''}>${esc(o)}</span></label>`;
      }).join('')}</div>
      <div class="explain" hidden></div></div>`;
  });
  const total = opt.totalSec || (opt.timed ? qs.reduce((s, q) => s + secPerQ(q), 0) : 0);
  box.innerHTML = `<div class="card quizbar"><span class="timer" id="qtimer">${total ? '' : qs.length + ' câu'}</span><button type="button" class="btn primary" id="qsubmit">Nộp bài</button></div>
    <div id="qresult"></div>${html}
    <div class="row"><button type="button" class="btn primary" id="qsubmit2">Nộp bài</button></div>`;
  box.scrollIntoView({ behavior: 'smooth' });

  on('[data-pass]', 'click', e => speakLines(splitLines(pmap[e.currentTarget.dataset.pass].content)), box);
  on('[data-say]', 'click', e => {
    const q = qmap[e.currentTarget.dataset.say];
    speakLines([q.question, ...q.options.map((o, k) => `${'ABCD'[k]}. ${o}`)].filter(Boolean), { gap: 700 });
  }, box);

  let submitted = false, stopTimer = null;
  const submit = async force => {
    if (submitted) return;
    const answers = {};
    qs.forEach(q => { const c = box.querySelector(`input[name="${CSS.escape(q.q_id)}"]:checked`); answers[q.q_id] = c ? c.value : ''; });
    const blank = Object.values(answers).filter(v => !v).length;
    if (!force && blank && !confirm(`Còn ${blank} câu chưa làm. Nộp luôn?`)) return;
    submitted = true;
    if (stopTimer) stopTimer();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    try {
      const r = await api('submitAnswers', { answers, assignment_id: opt.assignment_id || '', placement: !!opt.placement, module: opt.module || qs[0].module });
      showResults(r);
    } catch (e) { submitted = false; toast(e.message, 'err'); }
  };
  const showResults = r => {
    $$('#qsubmit, #qsubmit2', box).forEach(b => b.disabled = true);
    $$('input[type=radio]', box).forEach(i => i.disabled = true);
    $$('.otext, .qtext, .transcript', box).forEach(x => x.hidden = false);
    r.results.forEach(x => {
      const el = box.querySelector(`[data-q="${CSS.escape(x.q_id)}"]`); if (!el) return;
      el.classList.add(x.correct ? 'ok' : 'bad');
      $$('.opt', el).forEach(o => {
        if (o.dataset.l === x.answer) o.classList.add('right');
        else if (o.dataset.l === x.chosen) o.classList.add('wrong');
      });
      const ex = $('.explain', el);
      ex.hidden = false;
      ex.innerHTML = `${x.correct ? '✅' : '❌'} Đáp án đúng: <b>${esc(x.answer)}</b>${x.chosen ? '' : ' (bạn bỏ trống)'}${x.explanation ? '<br>' + esc(x.explanation) : ''}`;
    });
    let extra = '';
    if (r.level) {
      extra = `<p>Level của bạn: <b style="font-size:22px">${r.level}</b> ${r.level === 'A' ? '(mới bắt đầu)' : r.level === 'B' ? '(trung cấp)' : '(khá)'}</p>`;
      if (S.user) setUser(Object.assign({}, S.user, { level: r.level }));
    }
    $('#qresult', box).innerHTML = `<div class="card ${r.score >= 70 ? 'ok' : r.score >= 40 ? 'warn' : 'err'}">
      <h3>Kết quả: ${r.correct}/${r.total} câu đúng (${r.score}%)</h3>${extra}
      <p class="small muted">Câu sai đã được lưu vào <a href="#errors">Sổ lỗi sai</a> để ôn lại.</p>
      <div class="row">${opt.onAgain ? '<button type="button" class="btn primary" id="qagain">Làm bộ khác</button>' : ''}<a class="btn" href="#home">Về trang chủ</a></div></div>`;
    const ag = $('#qagain', box); if (ag) ag.onclick = opt.onAgain;
    $('#qresult', box).scrollIntoView({ behavior: 'smooth' });
  };
  $('#qsubmit', box).onclick = () => submit(false);
  $('#qsubmit2', box).onclick = () => submit(false);
  if (total) stopTimer = countdown($('#qtimer', box), total, () => { toast('Hết giờ – tự động nộp bài', 'info'); submit(true); });
}

async function viewErrors() {
  const list = await api('getErrorLog');
  view(`<h2>❌ Sổ lỗi sai</h2>
    ${list.length ? `<div class="card row between"><span>${list.length} câu chưa làm đúng lại. Làm đúng thì câu sẽ tự rời khỏi sổ.</span><button type="button" class="btn primary" id="redo">Ôn lại tất cả</button></div>
    <div id="elist">${list.map(q => `<div class="card"><span class="tag">${MOD[q.module]} · Part ${q.part}</span> <span class="small muted">sai ${q.wrong_count} lần · lần cuối ${esc(q.last_wrong)}</span><div>${esc(short(q.question || (q.passage && q.passage.title), 160))}</div></div>`).join('')}</div>`
      : '<div class="card center">Sổ lỗi trống 🎉</div>'}
    <div id="ez"></div>`);
  const b = $('#redo');
  if (b) b.onclick = () => { $('#elist').hidden = true; b.disabled = true; renderQuiz($('#ez'), list, { onAgain: viewErrors }); };
}

async function viewPlacement() {
  view(`<h2>🧭 Placement test</h2>
    <div class="card"><p>Khoảng 20 câu Reading + Listening trong 15 phút. Kết quả xếp level <b>A</b> (mới bắt đầu) · <b>B</b> (trung cấp) · <b>C</b> (khá) để hệ thống chọn bài phù hợp. Có thể làm lại bất cứ lúc nào.</p>
    <div class="row">${accentSelect()}</div><button type="button" class="btn primary" id="pgo">Bắt đầu</button></div><div id="pz"></div>`);
  bindAccent();
  $('#pgo').onclick = safe(async e => {
    const btn = e.currentTarget; btn.disabled = true;
    try {
      const qs = await api('getPlacement');
      if (!qs.length) { $('#pz').innerHTML = '<div class="card">Chưa có câu hỏi trong hệ thống.</div>'; return; }
      renderQuiz($('#pz'), qs, { placement: true, totalSec: 900 });
    } catch (err) { btn.disabled = false; throw err; }
  });
}

/* ======================== DICTATION ======================== */
async function viewDictation() {
  const list = await api('getDictation', { limit: 10 });
  view(`<h2>✍️ Dictation – Nghe & chép</h2>
    <div class="card row">${accentSelect()}<label>Tốc độ<select id="rate"><option value="0.8">Chậm</option><option value="0.95" selected>Vừa</option><option value="1.1">Nhanh</option></select></label></div>
    <div id="dz"></div>`);
  bindAccent();
  if (!list.length) { $('#dz').innerHTML = '<div class="card">Chưa có câu luyện.</div>'; return; }
  let i = 0, total = 0;
  const rate = () => Number($('#rate').value) || 0.95;
  const show = () => {
    if (i >= list.length) {
      $('#dz').innerHTML = `<div class="card center"><h3>Độ chính xác trung bình: ${Math.round(total / list.length)}%</h3><button type="button" class="btn primary" id="again">Luyện bộ mới</button></div>`;
      api('logActivity', { kind: 'dictation', count: list.length }, { silent: true }).catch(() => { });
      $('#again').onclick = viewDictation;
      return;
    }
    const s = list[i];
    $('#dz').innerHTML = `<div class="card"><div class="muted small">Câu ${i + 1}/${list.length}</div>
      <div class="row"><button type="button" class="btn" id="play">▶ Nghe</button><button type="button" class="btn" id="slow">🐢 Nghe chậm</button></div>
      <label>Gõ lại câu bạn nghe được<textarea id="ans" rows="3"></textarea></label>
      <button type="button" class="btn primary" id="check">Kiểm tra</button><div id="res" aria-live="polite"></div></div>`;
    speakLines([s], { rate: rate() });
    $('#play').onclick = () => speakLines([s], { rate: rate() });
    $('#slow').onclick = () => speakLines([s], { rate: 0.65 });
    $('#check').onclick = () => {
      const r = diffWords(s, $('#ans').value);
      total += r.score;
      $('#check').disabled = true;
      $('#res').innerHTML = `<p><b>${r.score}%</b> chính xác <span class="small muted">(xanh = đúng, đỏ = thiếu/sai)</span></p><p class="diff">${r.html}</p><p class="small">Câu gốc: ${esc(s)}</p><button type="button" class="btn primary" id="next">Câu tiếp →</button>`;
      $('#next').onclick = () => { i++; show(); };
    };
    $('#ans').focus();
  };
  show();
}

/* ======================== SHADOWING ======================== */
async function viewShadowing() {
  const list = await api('getDictation', { limit: 8 });
  const hasSR = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  view(`<h2>🗣️ Shadowing – Nghe rồi nói theo</h2>
    ${hasSR ? '' : '<div class="card warn">Trình duyệt này không hỗ trợ nhận dạng giọng nói. Hãy dùng Chrome hoặc Edge để được chấm tự động.</div>'}
    <div class="card row">${accentSelect()}</div><div id="shz"></div>`);
  bindAccent();
  if (!list.length) { $('#shz').innerHTML = '<div class="card">Chưa có câu luyện.</div>'; return; }
  let i = 0, total = 0, rec = null;
  addCleanup(() => { if (rec) { rec.stop(); rec = null; } });
  const show = () => {
    if (i >= list.length) {
      $('#shz').innerHTML = `<div class="card center"><h3>Điểm khớp trung bình: ${Math.round(total / list.length)}%</h3><button type="button" class="btn primary" id="again">Luyện tiếp</button></div>`;
      api('logActivity', { kind: 'shadowing', count: list.length }, { silent: true }).catch(() => { });
      $('#again').onclick = viewShadowing;
      return;
    }
    const s = list[i];
    $('#shz').innerHTML = `<div class="card"><div class="muted small">Câu ${i + 1}/${list.length}</div>
      <p class="ref">${esc(s)}</p>
      <div class="row"><button type="button" class="btn" id="play">▶ Nghe mẫu</button><button type="button" class="btn primary" id="rec">🎙 Nói theo</button><button type="button" class="btn" id="stop" hidden>⏹ Dừng</button><button type="button" class="btn" id="skip">Bỏ qua</button></div>
      <div class="live" id="live" aria-live="polite"></div><div id="res"></div></div>`;
    $('#play').onclick = () => speakLines([s]);
    $('#skip').onclick = () => { i++; show(); };
    $('#rec').onclick = safe(async () => {
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      rec = await startRecording(t => { $('#live').textContent = t; });
      $('#rec').hidden = true; $('#stop').hidden = false;
      $('#live').innerHTML = '<span class="recdot"></span>Đang ghi âm…';
    });
    $('#stop').onclick = async () => {
      if (!rec) return;
      const r0 = rec; rec = null; $('#stop').hidden = true;
      const { blob, transcript } = await r0.stop();
      const d = diffWords(s, transcript);
      total += d.score;
      $('#res').innerHTML = `<audio controls src="${URL.createObjectURL(blob)}"></audio>
        <p>Máy nghe được: <i>${esc(transcript) || '(không nhận được)'}</i></p>
        <p>Độ khớp: <b>${d.score}%</b></p><p class="diff">${d.html}</p>
        <div class="row"><button type="button" class="btn" id="retry">🔁 Nói lại</button><button type="button" class="btn primary" id="next">Câu tiếp →</button></div>`;
      $('#retry').onclick = () => { total -= d.score; show(); };
      $('#next').onclick = () => { i++; show(); };
    };
  };
  show();
}

/* ==================== WRITING / SPEAKING =================== */
async function viewTasks(mod) {
  const tasks = await api('getTasks', { module: mod });
  view(`<h2>${mod === 'writing' ? '📝 Writing' : '🎤 Speaking'}</h2>
    <div class="tabs"><button type="button" class="tab active" data-t="new">Làm bài</button><button type="button" class="tab" data-t="mine">Bài của tôi</button></div>
    <div id="tz"></div>`);
  const box = $('#tz');
  const list = () => {
    box.innerHTML = tasks.length ? tasks.map(t => `<div class="card">
        <span class="tag">${TT[t.task_type] || esc(t.task_type)}</span> <span class="tag">Level ${esc(t.level)}</span>
        <p>${esc(short(t.prompt, 200))}</p>
        <button type="button" class="btn primary" data-task="${esc(t.task_id)}">Làm bài này</button></div>`).join('')
      : '<div class="card">Chưa có đề. Admin thêm đề vào tab <b>Tasks</b> trong Google Sheet.</div>';
    on('[data-task]', 'click', e => { const t = tasks.find(x => x.task_id === e.currentTarget.dataset.task); doTask(box, t, {}); }, box);
  };
  on('.tab', 'click', safe(async e => {
    const t = e.currentTarget.dataset.t;
    runCleanups();
    $$('.tab').forEach(b => b.classList.toggle('active', b.dataset.t === t));
    if (t === 'new') list(); else await renderMySubs(box, mod);
  }));
  list();
}

function doTask(box, t, opt) {
  if (!t) { box.innerHTML = '<div class="card">Không tìm thấy đề bài.</div>'; return; }
  if (t.module === 'writing') doWriting(box, t, opt); else doSpeaking(box, t, opt);
  box.scrollIntoView({ behavior: 'smooth' });
}

function doWriting(box, t, opt) {
  box.innerHTML = `<div class="card">
    <div class="row between"><span class="tag">${TT[t.task_type] || esc(t.task_type)}</span><span class="timer" id="wt"></span></div>
    ${t.image_url ? `<img class="pic" src="${esc(t.image_url)}" alt="Tranh của đề">` : ''}
    <div class="prompt">${esc(t.prompt)}</div>
    <label>Bài làm<textarea id="wtext" rows="12" spellcheck="false" placeholder="Viết bằng tiếng Anh..."></textarea></label>
    <div class="row between"><span class="muted small" id="wc"></span><button type="button" class="btn primary" id="wsub">Nộp bài</button></div>
  </div><div id="wres"></div>`;
  const ta = $('#wtext', box);
  const cnt = () => ta.value.trim().split(/\s+/).filter(Boolean).length;
  const upd = () => { $('#wc', box).textContent = cnt() + ' từ' + (t.min_words ? ` / tối thiểu ${t.min_words}` : ''); };
  ta.oninput = upd; upd();
  if (t.response_sec) countdown($('#wt', box), t.response_sec, () => toast('Hết thời gian chuẩn của đề – bạn vẫn có thể nộp bài.', 'info'));
  $('#wsub', box).onclick = safe(async e => {
    const btn = e.currentTarget;
    if (!ta.value.trim()) { toast('Bài viết đang trống', 'err'); return; }
    if (t.min_words && cnt() < t.min_words && !confirm('Bài chưa đủ số từ tối thiểu. Vẫn nộp?')) return;
    btn.disabled = true;
    try {
      const r = await api('submitTask', { task_id: t.task_id, content: ta.value, assignment_id: opt.assignment_id || '' });
      ta.disabled = true; runCleanups();
      submittedCard($('#wres', box), r);
    } catch (err) { btn.disabled = false; throw err; }
  });
}

function doSpeaking(box, t, opt) {
  const hasSR = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  box.innerHTML = `<div class="card">
    <div class="row between"><span class="tag">${TT[t.task_type] || esc(t.task_type)}</span><span class="timer big" id="st"></span></div>
    ${t.image_url ? `<img class="pic" src="${esc(t.image_url)}" alt="Tranh của đề">` : ''}
    <div class="prompt">${esc(t.prompt)}</div>
    ${t.reference_text ? `<div class="ref">${esc(t.reference_text)}</div>` : ''}
    ${hasSR ? '' : '<p class="small">⚠️ Trình duyệt này không hỗ trợ chuyển giọng nói thành chữ – vẫn ghi âm được, nhưng không có chấm tự động. Dùng Chrome/Edge để có transcript.</p>'}
    <div class="row"><button type="button" class="btn primary" id="sgo">▶ Bắt đầu (chuẩn bị ${t.prep_sec}s · nói ${t.response_sec}s)</button><button type="button" class="btn" id="sstop" hidden>⏹ Dừng sớm</button></div>
    <div id="sphase" class="muted" aria-live="polite"></div><div id="live" class="live"></div><div id="sres"></div></div>`;
  let rec = null, stopT = null;
  addCleanup(() => { if (rec) { rec.stop(); rec = null; } });
  const finish = async () => {
    if (!rec) return;
    const r0 = rec; rec = null;
    if (stopT) stopT();
    $('#sstop', box).hidden = true;
    $('#sphase', box).textContent = 'Đang xử lý…';
    const { blob, transcript } = await r0.stop();
    showResult(blob, transcript);
  };
  const startRec = async () => {
    rec = await startRecording(txt => { $('#live', box).textContent = txt; });
    $('#sphase', box).innerHTML = '<span class="recdot"></span><b>Đang ghi âm – hãy nói!</b>';
    $('#sstop', box).hidden = false;
    stopT = countdown($('#st', box), t.response_sec || 45, finish);
  };
  $('#sgo', box).onclick = safe(async () => {
    $('#sgo', box).hidden = true;
    // Xin quyền micro trước khi đếm giờ chuẩn bị
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(x => x.stop()); }
    catch (e) { $('#sgo', box).hidden = false; throw new Error('Không truy cập được micro. Hãy cho phép quyền micro trên trình duyệt.'); }
    if (t.prep_sec > 0) {
      $('#sphase', box).textContent = 'Thời gian chuẩn bị…';
      countdown($('#st', box), t.prep_sec, () => startRec().catch(e => toast(e.message, 'err')));
    } else await startRec();
  });
  $('#sstop', box).onclick = finish;
  const showResult = (blob, transcript) => {
    let auto = null, scoreHtml = '';
    if (t.reference_text && transcript) {
      const d = diffWords(t.reference_text, transcript);
      auto = d.score;
      scoreHtml = `<p>Độ khớp với văn bản: <b>${d.score}%</b></p><p class="diff">${d.html}</p>`;
    }
    $('#sphase', box).textContent = '';
    $('#sres', box).innerHTML = `<h4>Bài nói của bạn</h4><audio controls src="${URL.createObjectURL(blob)}"></audio>
      <p><b>Transcript:</b> ${transcript ? esc(transcript) : '<i>(không nhận được)</i>'}</p>${scoreHtml}
      <div class="row"><button type="button" class="btn" id="sagain">🔁 Ghi lại</button><button type="button" class="btn primary" id="ssub">Nộp bài</button></div><div id="sdone"></div>`;
    $('#sagain', box).onclick = () => doSpeaking(box, t, opt);
    $('#ssub', box).onclick = safe(async e => {
      const btn = e.currentTarget; btn.disabled = true;
      try {
        const b64 = await blobToB64(blob);
        const r = await api('submitTask', { task_id: t.task_id, content: transcript, audio_base64: b64, mime: blob.type, auto_score: auto, assignment_id: opt.assignment_id || '' });
        $('#sagain', box).disabled = true;
        submittedCard($('#sdone', box), r);
      } catch (err) { btn.disabled = false; throw err; }
    });
  };
}

function submittedCard(el, r) {
  el.innerHTML = `<div class="card ok">✅ Đã nộp bài (+XP). ${r.reviewers.length ? 'Người chấm: <b>' + r.reviewers.map(esc).join(', ') + '</b>' : 'Chưa có bạn nào trong nhóm để chấm.'}
    <div class="row"><button type="button" class="btn" id="ai">🤖 Nhận xét bằng AI</button></div><div class="ai" id="aiout" aria-live="polite"></div></div>`;
  $('#ai', el).onclick = safe(async e => {
    const btn = e.currentTarget; btn.disabled = true;
    try { const a = await api('aiFeedback', { submission_id: r.submission_id }); $('#aiout', el).innerHTML = md(a.feedback); }
    catch (err) { btn.disabled = false; throw err; }
  });
}

function scoresHtml(sc) { return Object.keys(sc || {}).map(k => `${CRIT[k] || esc(k)}: <b>${esc(sc[k])}</b>/5`).join(' · '); }

function bindAudio(box) {
  on('[data-audio]', 'click', safe(async e => {
    const btn = e.currentTarget, id = btn.dataset.audio;
    btn.disabled = true;
    try {
      const a = await api('getAudio', { submission_id: id });
      box.querySelector(`[data-aslot="${CSS.escape(id)}"]`).innerHTML = `<audio controls src="data:${esc(a.mime)};base64,${a.b64}"></audio>`;
      btn.hidden = true;
    } catch (err) { btn.disabled = false; throw err; }
  }), box);
}

async function renderMySubs(box, mod) {
  const list = await api('getMySubmissions', { module: mod });
  box.innerHTML = list.length ? list.map(s => `<div class="card">
      <div class="row between"><span class="tag">${TT[s.task_type] || ''}</span><span class="small muted">${esc(s.submitted_at)} · ${s.status === 'reviewed' ? '✅ đã chấm' : `⏳ chờ chấm (${s.pending})`}</span></div>
      <div class="prompt small muted">${esc(short(s.prompt, 160))}</div>
      ${s.content ? `<div class="content">${esc(s.content)}</div>` : ''}
      ${s.has_audio ? `<button type="button" class="btn small" data-audio="${esc(s.submission_id)}">▶ Nghe bài nói</button><div data-aslot="${esc(s.submission_id)}"></div>` : ''}
      ${s.auto_score !== '' ? `<p class="small">Độ khớp tự động: ${esc(s.auto_score)}%</p>` : ''}
      ${s.reviews.map(r => `<div class="review"><b>${esc(r.reviewer)}</b>: ${scoresHtml(r.scores)}<div>${esc(r.comment)}</div></div>`).join('')}
      ${s.ai_feedback ? `<details><summary>🤖 Nhận xét AI</summary><div class="ai">${md(s.ai_feedback)}</div></details>`
        : (s.content ? `<button type="button" class="btn small" data-ai="${esc(s.submission_id)}">🤖 Nhận xét bằng AI</button><div class="ai" data-aiout="${esc(s.submission_id)}"></div>` : '')}
    </div>`).join('') : '<div class="card">Bạn chưa nộp bài nào.</div>';
  bindAudio(box);
  on('[data-ai]', 'click', safe(async e => {
    const btn = e.currentTarget, id = btn.dataset.ai; btn.disabled = true;
    try { const a = await api('aiFeedback', { submission_id: id }); box.querySelector(`[data-aiout="${CSS.escape(id)}"]`).innerHTML = md(a.feedback); btn.hidden = true; }
    catch (err) { btn.disabled = false; throw err; }
  }), box);
}

/* ========================= REVIEW ========================== */
async function viewReview() {
  const q = await api('getReviewQueue');
  const W = ['task', 'grammar', 'vocab', 'organization'], SP = ['pronunciation', 'fluency', 'grammar_vocab', 'relevance'];
  view(`<h2>🧑‍🏫 Chấm bài cho bạn</h2>
    <p class="muted small">Chấm 1–5 cho từng tiêu chí (1 = rất yếu · 3 = đạt · 5 = rất tốt). Nhận xét nên có 1 điểm tốt + 1 điểm cần sửa cụ thể.</p>
    ${q.length ? q.map(r => `<form class="card" data-rv="${esc(r.review_id)}">
      <div class="row between"><b>${esc(r.author)}</b><span class="tag">${MOD[r.module]} · ${TT[r.task.task_type] || ''}</span></div>
      <div class="prompt small muted">${esc(r.task.prompt)}</div>
      ${r.task.reference_text ? `<div class="ref small">${esc(r.task.reference_text)}</div>` : ''}
      ${r.has_audio ? `<button type="button" class="btn small" data-audio="${esc(r.submission_id)}">▶ Nghe bài nói</button><div data-aslot="${esc(r.submission_id)}"></div>` : ''}
      ${r.content ? `<div class="content">${r.module === 'speaking' ? '<span class="small muted">Transcript máy: </span>' : ''}${esc(r.content)}</div>` : ''}
      ${r.auto_score !== '' ? `<p class="small muted">Độ khớp tự động: ${esc(r.auto_score)}%</p>` : ''}
      <div class="rubric">${(r.module === 'writing' ? W : SP).map(k => `<label>${CRIT[k]}<select name="${k}" required><option value="">–</option>${[1, 2, 3, 4, 5].map(n => `<option>${n}</option>`).join('')}</select></label>`).join('')}</div>
      <label>Nhận xét<textarea name="comment" rows="3" required></textarea></label>
      <button class="btn primary">Gửi nhận xét</button></form>`).join('')
      : '<div class="card center">Không có bài nào cần chấm 🎉</div>'}`);
  bindAudio($('#app'));
  on('form[data-rv]', 'submit', safe(async e => {
    e.preventDefault();
    const f = e.currentTarget, fd = formData(f), comment = fd.comment;
    delete fd.comment;
    const scores = {}; Object.keys(fd).forEach(k => scores[k] = Number(fd[k]));
    await api('submitReview', { review_id: f.dataset.rv, scores, comment });
    f.innerHTML = '<p>✅ Đã gửi nhận xét. Cảm ơn bạn! (+XP)</p>';
  }));
}

/* ========================= GROUPS ========================== */
async function viewGroup(gid) {
  if (!gid) {
    const gs = await api('myGroups');
    view(`<h2>👥 Nhóm học</h2>
      ${gs.length ? gs.map(g => `<a class="card link" href="#group/${esc(g.group_id)}"><b>${esc(g.name)}</b><span class="muted small">${g.my_role === 'leader' ? '⭐ Leader' : 'Thành viên'} · ${esc(g.schedule || 'Chưa có lịch')}</span></a>`).join('') : '<div class="card">Bạn chưa ở nhóm nào.</div>'}
      <div class="grid2">
        <form class="card" id="gcreate"><h3>Tạo nhóm mới</h3><label>Tên nhóm<input name="name" required maxlength="60"></label><button class="btn primary">Tạo nhóm</button></form>
        <form class="card" id="gjoin"><h3>Tham gia nhóm</h3><label>Mã mời<input name="invite_code" required></label><button class="btn primary">Tham gia</button></form>
      </div>`);
    $('#gcreate').addEventListener('submit', safe(async e => { e.preventDefault(); const r = await api('createGroup', formData(e.target)); toast('Đã tạo nhóm. Mã mời: ' + r.invite_code, 'ok'); location.hash = '#group/' + r.group_id; }));
    $('#gjoin').addEventListener('submit', safe(async e => { e.preventDefault(); const r = await api('joinGroup', formData(e.target)); toast('Đã tham gia nhóm', 'ok'); location.hash = '#group/' + r.group_id; }));
    return;
  }
  const d = await api('getGroup', { group_id: gid });
  const g = d.group, target = Number(g.weekly_target_xp) || 0;
  const pct = target ? Math.min(100, Math.round(d.team_xp_week * 100 / target)) : 0;
  const me = S.user ? d.members.find(m => m.user_id === S.user.user_id) : null;
  view(`<p><a href="#group">← Danh sách nhóm</a></p><h2>${esc(g.name)}</h2>
    <div class="grid2">
      <div class="card">
        <p>Mã mời: <b class="code">${esc(g.invite_code)}</b> <button type="button" class="btn small" id="copy">📋 Copy lời mời</button></p>
        <p>📅 Lịch học: ${esc(g.schedule || 'Chưa đặt')}</p>
        <div class="row">${g.meet_link ? `<a class="btn" target="_blank" rel="noopener" href="${esc(g.meet_link)}">🎥 Vào phòng họp</a>` : ''}
        ${me && me.checked_in ? '<span>✅ Bạn đã check-in hôm nay</span>' : '<button type="button" class="btn primary" id="checkin">🎙 Check-in Daily Speaking</button>'}</div>
      </div>
      <div class="card"><h3>🏆 Thử thách tuần</h3><p>${esc(g.weekly_goal || 'Chưa đặt mục tiêu')}</p>
        ${target ? `<div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><div style="width:${pct}%"></div></div><p class="small">${d.team_xp_week}/${target} XP (${pct}%)</p>` : `<p class="small">XP cả nhóm tuần này: <b>${d.team_xp_week}</b></p>`}
      </div>
    </div>
    <div class="card"><h3>📊 Bảng tiến độ tuần</h3><p class="small muted">Xếp theo XP tuần – ai chăm thì lên top, không phụ thuộc trình độ.</p><div class="tablewrap"><table>
      <thead><tr><th>#</th><th>Thành viên</th><th>Level</th><th>🔥 Streak</th><th>XP tuần</th><th>Từ đã thuộc</th><th>Đúng 7 ngày</th><th>Check-in</th></tr></thead>
      <tbody>${d.members.map((m, i) => `<tr><td>${i + 1}</td><td>${esc(m.name)}${m.role === 'leader' ? ' ⭐' : ''}</td><td>${esc(m.level || '—')}</td><td>${m.streak}</td><td>${m.xp_week}</td><td>${m.mastered}</td><td>${m.acc_7d === null ? '—' : m.acc_7d + '%'}</td><td>${m.checked_in ? '✅' : ''}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card"><h3>📌 Bài tập</h3>
      ${d.assignments.length ? `<div class="tablewrap"><table><thead><tr><th>Bài</th><th>Module</th><th>Hạn</th><th>Đã nộp</th><th></th></tr></thead><tbody>
        ${d.assignments.map(a => `<tr><td>${esc(a.title)}${a.mode === 'group' ? ' <span class="tag">chia việc</span>' : ''}</td><td>${MOD[a.module] || esc(a.module)}</td><td>${esc(a.due_date)}</td><td>${a.done_count}/${a.member_count}</td>
          <td class="nowrap">${a.my_done ? '✅ ' : ''}<a class="btn small ${a.my_done ? '' : 'primary'}" href="#assignment/${esc(a.assignment_id)}">${a.my_done ? 'Làm lại' : 'Làm'}</a> <button type="button" class="btn small" data-st="${esc(a.assignment_id)}">Chi tiết</button></td></tr>
          <tr hidden data-stbox="${esc(a.assignment_id)}"><td colspan="5"></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Chưa có bài tập.</p>'}
    </div>
    ${d.is_leader ? leaderForms(g) : ''}`);

  $('#copy').onclick = () => {
    const msg = `Vào ${location.origin + location.pathname} và đăng ký với mã mời ${g.invite_code} để học TOEIC cùng nhóm "${g.name}" nhé!`;
    (navigator.clipboard ? navigator.clipboard.writeText(msg) : Promise.reject()).then(() => toast('Đã copy lời mời', 'ok'), () => prompt('Copy lời mời:', msg));
  };
  const ck = $('#checkin');
  if (ck) ck.onclick = safe(async () => { await api('checkin'); toast('Đã check-in 🎙 +XP', 'ok'); viewGroup(gid); });
  on('[data-st]', 'click', safe(async e => {
    const id = e.currentTarget.dataset.st;
    const row = document.querySelector(`[data-stbox="${CSS.escape(id)}"]`);
    if (!row.hidden) { row.hidden = true; return; }
    const st = await api('getAssignmentStatus', { assignment_id: id });
    row.firstElementChild.innerHTML = `<table><thead><tr><th>Thành viên</th><th>Trạng thái</th><th>Điểm</th><th>Thời gian nộp</th></tr></thead><tbody>
      ${st.map(s => `<tr><td>${esc(s.name)}${s.part_size !== null ? ` <span class="small muted">(${s.part_size} câu)</span>` : ''}</td><td>${s.submitted ? (s.late ? '⚠️ nộp trễ' : '✅ đã nộp') : (s.late ? '❌ quá hạn' : '⏳ chưa nộp')}</td><td>${s.score !== '' ? esc(s.score) + '%' : ''}</td><td class="small">${esc(s.submitted_at)}</td></tr>`).join('')}</tbody></table>`;
    row.hidden = false;
  }));
  if (d.is_leader) bindLeader(g);
}

function leaderForms(g) {
  return `<div class="grid2">
    <form class="card" id="fassign"><h3>➕ Giao bài tập</h3>
      <label>Tiêu đề<input name="title" required placeholder="VD: Part 5 – Tuần 1"></label>
      <div class="row"><label>Module<select name="module" id="amod"><option value="reading">Reading</option><option value="listening">Listening</option><option value="writing">Writing</option><option value="speaking">Speaking</option></select></label>
      <label>Hạn nộp<input type="date" name="due_date" required value="${todayStr(3)}"></label></div>
      <div id="aqs" class="row"><label>Part<select name="part" id="apart"></select></label>
        <label>Level<select name="level"><option value="">Tất cả</option><option>A</option><option>B</option><option>C</option></select></label>
        <label>Số câu<input type="number" name="count" value="10" min="1" max="50"></label>
        <label>Cách làm<select name="mode"><option value="individual">Mỗi người làm tất cả</option><option value="group">Chia việc: mỗi người 1 phần</option></select></label></div>
      <div id="atask" class="row" hidden><label>Đề bài<select name="task_id" id="atid"></select></label></div>
      <button class="btn primary">Giao bài</button></form>
    <form class="card" id="fgroup"><h3>⚙️ Cài đặt nhóm</h3>
      <label>Tên nhóm<input name="name" value="${esc(g.name)}"></label>
      <label>Lịch học<input name="schedule" value="${esc(g.schedule)}" placeholder="VD: Thứ 3, 5, CN – 20:00"></label>
      <label>Link phòng họp (Teams / Google Meet)<input name="meet_link" type="url" value="${esc(g.meet_link)}" placeholder="https://..."></label>
      <label>Thử thách tuần<input name="weekly_goal" value="${esc(g.weekly_goal)}" placeholder="VD: Cả nhóm 1000 XP"></label>
      <label>Mục tiêu XP tuần của cả nhóm<input name="weekly_target_xp" type="number" min="0" value="${esc(g.weekly_target_xp || '')}"></label>
      <button class="btn primary">Lưu</button></form></div>`;
}

function bindLeader(g) {
  const parts = { reading: [['', 'Tất cả'], [5, 'Part 5'], [6, 'Part 6'], [7, 'Part 7']], listening: [['', 'Tất cả'], [1, 'Part 1'], [2, 'Part 2'], [3, 'Part 3'], [4, 'Part 4']] };
  const taskCache = {};
  const sync = safe(async () => {
    const m = $('#amod').value, isQ = m === 'reading' || m === 'listening';
    $('#aqs').hidden = !isQ; $('#atask').hidden = isQ;
    if (isQ) $('#apart').innerHTML = parts[m].map(p => `<option value="${p[0]}">${p[1]}</option>`).join('');
    else {
      if (!taskCache[m]) taskCache[m] = await api('getTasks', { module: m });
      $('#atid').innerHTML = taskCache[m].map(t => `<option value="${esc(t.task_id)}">${esc((TT[t.task_type] || t.task_type) + ' · ' + t.level + ' · ' + short(t.prompt, 60))}</option>`).join('');
    }
  });
  $('#amod').onchange = sync; sync();
  $('#fassign').addEventListener('submit', safe(async e => {
    e.preventDefault();
    const f = formData(e.target); f.group_id = g.group_id;
    const r = await api('createAssignment', f);
    toast(`Đã giao bài (${r.count} mục)`, 'ok');
    viewGroup(g.group_id);
  }));
  $('#fgroup').addEventListener('submit', safe(async e => {
    e.preventDefault();
    const f = formData(e.target); f.group_id = g.group_id;
    await api('updateGroup', f);
    toast('Đã lưu cài đặt nhóm', 'ok');
    viewGroup(g.group_id);
  }));
}

async function viewAssignment(id) {
  const d = await api('getAssignment', { assignment_id: id });
  const a = d.assignment;
  view(`<p><a href="#home">← Trang chủ</a></p><h2>${esc(a.title)}</h2>
    <p class="muted">${MOD[a.module] || esc(a.module)} · Hạn nộp ${esc(a.due_date)}${a.mode === 'group' ? ' · Chế độ chia việc – đây là phần của bạn' : ''}</p>
    ${d.done ? '<div class="card ok">Bạn đã nộp bài này. Có thể làm lại để luyện thêm.</div>' : ''}
    ${a.module === 'listening' ? `<div class="card row">${accentSelect()}</div>` : ''}<div id="az"></div>`);
  bindAccent();
  if (d.questions) {
    if (!d.questions.length) $('#az').innerHTML = '<div class="card">Bạn không có phần nào trong bài này (có thể bạn vào nhóm sau khi bài được giao).</div>';
    else renderQuiz($('#az'), d.questions, { assignment_id: a.assignment_id, module: a.module });
  } else doTask($('#az'), d.task, { assignment_id: a.assignment_id });
}

/* ========================= PROFILE ========================= */
async function viewProfile() {
  const d = await api('me');
  setUser(d.user);
  const u = d.user;
  view(`<h2>👤 Hồ sơ</h2>
    <div class="grid2">
      <form class="card" id="fprof"><h3>Thông tin</h3>
        <p class="small muted">Tên đăng nhập: <b>${esc(u.username)}</b> · Level: <b>${esc(u.level || '—')}</b> · Tổng XP: <b>${u.xp_total}</b> ${u.role === 'admin' ? '· <span class="tag">Admin</span>' : ''}</p>
        <label>Tên hiển thị<input name="display_name" value="${esc(u.display_name)}" maxlength="40"></label>
        <label>Điểm TOEIC mục tiêu<input name="target_score" type="number" min="10" max="990" step="5" value="${esc(u.target_score)}"></label>
        <label>Ngày thi dự kiến<input name="exam_date" type="date" value="${esc(u.exam_date)}"></label>
        <div class="row"><button class="btn primary">Lưu</button><a class="btn" href="#placement">Làm lại placement test</a></div></form>
      <form class="card" id="fpw"><h3>Đổi mật khẩu</h3>
        <p class="small muted">Mật khẩu không có thời hạn. Chỉ đổi khi bạn muốn. Bạn sẽ vẫn đăng nhập trên thiết bị này cho tới khi bấm Đăng xuất.</p>
        <label>Mật khẩu hiện tại<input name="old_password" type="password" required autocomplete="current-password"></label>
        <label>Mật khẩu mới (≥ 6 ký tự)<input name="new_password" type="password" required minlength="6" autocomplete="new-password"></label>
        <label>Nhập lại mật khẩu mới<input name="confirm" type="password" required minlength="6" autocomplete="new-password"></label>
        <button class="btn primary">Đổi mật khẩu</button></form>
    </div>
    ${u.role === 'admin' ? `<form class="card" id="freset"><h3>🔑 Admin: đặt lại mật khẩu cho bạn bị quên</h3>
      <div class="row"><label>Username<input name="username" required></label><label>Mật khẩu mới<input name="new_password" required minlength="6"></label></div>
      <button class="btn">Đặt lại</button></form>` : ''}
    <button type="button" class="btn bad" id="logout">Đăng xuất</button>`);
  $('#fprof').addEventListener('submit', safe(async e => { e.preventDefault(); setUser(await api('updateProfile', formData(e.target))); toast('Đã lưu', 'ok'); }));
  $('#fpw').addEventListener('submit', safe(async e => {
    e.preventDefault();
    const f = formData(e.target);
    if (f.new_password !== f.confirm) { toast('Mật khẩu nhập lại không khớp', 'err'); return; }
    await api('changePassword', { old_password: f.old_password, new_password: f.new_password });
    e.target.reset(); toast('Đã đổi mật khẩu', 'ok');
  }));
  const fr = $('#freset');
  if (fr) fr.addEventListener('submit', safe(async e => { e.preventDefault(); await api('adminResetPassword', formData(e.target)); e.target.reset(); toast('Đã đặt lại mật khẩu', 'ok'); }));
  $('#logout').onclick = safe(async () => {
    try { await api('logout'); } catch (e) { }
    clearAuth(); location.hash = '#login';
  });
}
