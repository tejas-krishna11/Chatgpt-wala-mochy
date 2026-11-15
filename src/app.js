const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const iconPaths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  library: '<path d="M4 4v16M9 4v16M14 4v16M19 4v16"/><path d="M2 4h19M2 20h19"/>',
  listMusic: '<path d="M4 6h11M4 11h11M4 16h7"/><path d="M19 5v11.5a2.5 2.5 0 1 1-2-2.45V7l5-1v8.5a2.5 2.5 0 1 1-2-2.45"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5"/><path d="M4 18v3h16v-3"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 3v2m9 7h-2M12 21v-2M3 12h2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.8 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.8-1l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.8-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.8 1l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z"/>',
  sunMoon: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
  skipBack: '<path d="M5 5v14M19 5l-10 7 10 7z"/>',
  skipForward: '<path d="M19 5v14M5 5l10 7-10 7z"/>',
  play: '<path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" stroke="none"/>',
  mic2: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3m-4 0h8"/>',
  volume: '<path d="M4 10v4h4l5 4V6l-5 4z"/><path d="M17 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/>',
  maximize2: '<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3"/>',
};

function paintIcons() {
  $$('[data-icon]').forEach((node) => {
    const key = node.dataset.icon;
    if (iconPaths[key]) node.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${iconPaths[key]}</svg>`;
  });
}

const welcomeWords = [
  'WELCOME', 'SELAMAT DATANG', 'ようこそ', '欢迎', '환영합니다',
  'BIENVENIDO', 'BIENVENUE', 'WILLKOMMEN', 'BENVENUTO', 'BEM-VINDO',
  'ДОБРО ПОЖАЛОВАТЬ', 'أهلاً وسهلاً', 'स्वागत है', 'ยินดีต้อนรับ',
  'CHÀO MỪNG', 'HOŞ GELDİNİZ', 'WELKOM', 'SUGENG RAWUH', 'MABUHAY', 'ΚΑΛΩΣ ΗΡΘΑΤΕ'
];

function buildWelcomeRows() {
  const host = $('#welcome-words');
  const width = window.innerWidth;
  const height = window.innerHeight;
  const unit = width / height < 0.9
    ? clamp(Math.min(width / 393, height / 820), .8, 1.9)
    : clamp(Math.min(width / 900, height / 520), .7, 1.8);
  const fontSize = 128 * unit;
  const top = width / height < .9 ? height * .235 : height * .06;
  const pitch = fontSize * .92;
  const rowCount = Math.max(1, Math.ceil((height - top) / pitch));
  host.innerHTML = '';

  for (let row = 0; row < rowCount; row += 1) {
    const order = Array.from({ length: welcomeWords.length }, (_, i) => welcomeWords[(i + row * 7) % welcomeWords.length]);
    const rowEl = document.createElement('div');
    rowEl.className = `word-row${row % 2 ? ' reverse' : ''}`;
    rowEl.style.top = `${top + row * pitch}px`;
    const track = document.createElement('div');
    track.className = 'word-track';
    const doubled = [...order, ...order];
    doubled.forEach((word) => {
      const span = document.createElement('span');
      span.textContent = word;
      track.appendChild(span);
    });
    rowEl.appendChild(track);
    host.appendChild(rowEl);
    requestAnimationFrame(() => {
      const stripWidth = track.scrollWidth / 2;
      const speed = fontSize * .18;
      rowEl.style.setProperty('--duration', `${Math.max(130, stripWidth / speed)}s`);
    });
  }
  document.documentElement.style.setProperty('--words-size', `${fontSize}px`);
}

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

function layoutWelcome() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const shape = 1149 / 1858;
  const portrait = w / h < .9;
  let titleLeft, titleTop, girlLeft, girlTop, girlWidth, unit, wordsTop, fadeHeight;

  if (portrait) {
    unit = clamp(Math.min(w / 393, h / 820), .8, 1.9);
    titleTop = Math.max(64, 76 * unit);
    girlTop = Math.max(titleTop + 98 * unit, h * .25);
    const girlHeight = Math.min(w * 1.08 / shape, (h - girlTop) * 1.12);
    girlWidth = girlHeight * shape;
    girlLeft = w * .985 - girlWidth * .965;
    titleLeft = Math.max(24, 36 * unit);
    wordsTop = h * .235;
    fadeHeight = h * .3;
    $('#welcome-bottom').style.bottom = `${30 * unit}px`;
  } else {
    unit = clamp(Math.min(w / 900, h / 520), .7, 1.8);
    girlWidth = Math.min(h * 1.16 * shape, w * .62);
    girlLeft = Math.max(w * .975 - girlWidth * .965, w * .4);
    girlTop = Math.max(8, h * .02);
    titleLeft = 48 * unit;
    titleTop = Math.max(56, h * .16);
    wordsTop = h * .06;
    fadeHeight = h * .26;
    $('#welcome-bottom').style.bottom = `${28 * unit}px`;
  }

  const vars = {
    '--title-left': `${titleLeft}px`, '--title-top': `${titleTop}px`,
    '--girl-left': `${girlLeft}px`, '--girl-top': `${girlTop}px`, '--girl-width': `${girlWidth}px`,
    '--kicker-size': `${26 * unit}px`, '--brand-size': `${58 * unit}px`,
    '--closer-size': `${23 * unit}px`, '--instruction-size': `${14 * unit}px`,
    '--dot-space': `${17.5 * unit}px`, '--fade-height': `${fadeHeight}px`,
    '--words-size': `${128 * unit}px`,
  };
  Object.entries(vars).forEach(([key, value]) => document.documentElement.style.setProperty(key, value));
  const title = $('#welcome-title');
  title.style.left = `${titleLeft}px`;
  title.style.top = `${titleTop}px`;
  $('#welcome-bottom').style.left = `${titleLeft}px`;
  $('#welcome-character-wrap').style.left = `${girlLeft}px`;
  $('#welcome-character-wrap').style.top = `${girlTop}px`;
  $('#welcome-character-wrap').style.width = `${girlWidth}px`;
  $('#girl-art').style.setProperty('--girl-width', `${girlWidth}px`);
  $('#welcome-bottom').style.setProperty('--closer-size', `${23 * unit}px`);
  $('#welcome-bottom').style.setProperty('--instruction-size', `${14 * unit}px`);
  buildWelcomeRows();
}

const welcomeScreen = $('#welcome-screen');
const appShell = $('#app-shell');
const pageLabels = {
  home: 'Home', search: 'Search', library: 'Library', playlists: 'Playlists',
  downloads: 'Downloads', artists: 'Artists', albums: 'Albums', settings: 'Settings'
};
let toastTimer;

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}

function openApp() {
  if (welcomeScreen.classList.contains('exiting') || welcomeScreen.style.display === 'none') return;
  localStorage.setItem('mochyWelcomeDone', '1');
  welcomeScreen.classList.add('exiting');
  appShell.classList.add('visible');
  appShell.setAttribute('aria-hidden', 'false');
  setTimeout(() => { welcomeScreen.style.display = 'none'; }, 520);
}

function replayWelcome() {
  $('#full-player-overlay').classList.remove('open');
  welcomeScreen.style.display = 'block';
  welcomeScreen.classList.remove('exiting');
  appShell.classList.remove('visible');
  appShell.setAttribute('aria-hidden', 'true');
  layoutWelcome();
}

function showPage(page) {
  if (!pageLabels[page]) return;
  $$('[data-page-view]').forEach((view) => view.classList.toggle('active', view.dataset.pageView === page));
  $$('.nav-item[data-page]').forEach((item) => {
    const active = item.dataset.page === page;
    item.classList.toggle('active', active);
    const indicator = $('.nav-indicator', item);
    if (indicator) indicator.remove();
    if (active) item.insertAdjacentHTML('beforeend', '<span class="nav-indicator"></span>');
  });
  $('#current-section').textContent = pageLabels[page];
  $('#page-scroll').scrollTop = 0;
}

function openSearchWith(term = '') {
  openApp();
  showPage('search');
  $('#global-search').value = term;
  $('#page-search').value = term;
  updateSearchMessage(term);
  setTimeout(() => $('#page-search').focus(), 160);
}

function updateSearchMessage(term) {
  const result = $('#search-result');
  if (!result) return;
  if (term.trim()) {
    result.querySelector('strong').textContent = `Ready to search for “${term.trim()}”`;
    result.querySelector('p').textContent = 'The search screen is connected. Online providers and indexed local tracks will be wired up in a later phase.';
  } else {
    result.querySelector('strong').textContent = 'Your search space is ready';
    result.querySelector('p').textContent = 'Type a song, artist or album above. Search connections will be added after the desktop foundation.';
  }
}

function setTheme(theme) {
  document.body.dataset.theme = theme;
  localStorage.setItem('mochyTheme', theme);
}

function toggleTheme() {
  setTheme(document.body.dataset.theme === 'light' ? 'dark' : 'light');
  showToast(`${document.body.dataset.theme === 'light' ? 'Light' : 'Dark'} theme enabled.`);
}

function toggleFullPlayer(open) {
  const overlay = $('#full-player-overlay');
  overlay.classList.toggle('open', open);
  overlay.setAttribute('aria-hidden', String(!open));
}

function playbackNotice() {
  showToast('The player interface is ready. Audio playback is part of Phase 2.');
}

function bindEvents() {
  welcomeScreen.addEventListener('click', (event) => {
    if (event.target.closest('.window-controls')) return;
    openApp();
  });
  document.addEventListener('keydown', (event) => {
    const inInput = ['INPUT','TEXTAREA'].includes(document.activeElement?.tagName);
    if (welcomeScreen.style.display !== 'none' && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault(); openApp(); return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault(); openSearchWith(); return;
    }
    if (event.key === 'Escape') toggleFullPlayer(false);
    if (event.code === 'Space' && !inInput && appShell.classList.contains('visible')) {
      event.preventDefault(); playbackNotice();
    }
  });

  $$('.nav-item[data-page]').forEach((item) => item.addEventListener('click', () => showPage(item.dataset.page)));
  $$('[data-go]').forEach((item) => item.addEventListener('click', () => showPage(item.dataset.go)));
  $$('.search-category').forEach((item) => item.addEventListener('click', () => openSearchWith(item.dataset.searchTerm)));

  $('#global-search').addEventListener('focus', () => showPage('search'));
  $('#global-search').addEventListener('input', (event) => {
    showPage('search');
    $('#page-search').value = event.target.value;
    updateSearchMessage(event.target.value);
  });
  $('#global-search').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') openSearchWith(event.currentTarget.value);
  });
  $('#page-search').addEventListener('input', (event) => {
    $('#global-search').value = event.target.value;
    updateSearchMessage(event.target.value);
  });
  $('#page-search').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') updateSearchMessage(event.currentTarget.value);
  });

  $('#theme-toggle').addEventListener('click', toggleTheme);
  $('#settings-theme').addEventListener('click', toggleTheme);
  $('#replay-welcome').addEventListener('click', replayWelcome);
  $('#play-toggle').addEventListener('click', playbackNotice);
  $('#full-play-toggle').addEventListener('click', playbackNotice);
  $('#open-full-player').addEventListener('click', () => toggleFullPlayer(true));
  $('#expand-player').addEventListener('click', () => toggleFullPlayer(true));
  $('#close-full-player').addEventListener('click', () => toggleFullPlayer(false));

  $('#choose-folder').addEventListener('click', async () => {
    if (!window.mochyDesktop?.chooseMusicFolder) {
      showToast('Folder selection is available in the Windows desktop build.');
      return;
    }
    try {
      const folder = await window.mochyDesktop.chooseMusicFolder();
      if (!folder) return;
      $('#selected-folder').textContent = `Selected: ${folder}`;
      showToast('Folder selected. Music indexing is the next phase.');
    } catch (error) {
      showToast('Could not open the folder picker. Please try again.');
    }
  });

  $$('[data-window]').forEach((button) => button.addEventListener('click', (event) => {
    event.stopPropagation();
    const api = window.mochyDesktop;
    if (!api) { showToast('Window controls are available in the desktop app.'); return; }
    if (button.dataset.window === 'minimize') api.minimize();
    if (button.dataset.window === 'maximize') api.toggleMaximize();
    if (button.dataset.window === 'close') api.close();
  }));

  document.querySelectorAll('button').forEach((button) => {
    if (button.classList.contains('disabled')) button.addEventListener('click', (e) => { e.preventDefault(); showToast('This control will be connected in a later phase.'); });
  });
}

function initialise() {
  paintIcons();
  bindEvents();
  const preferredTheme = localStorage.getItem('mochyTheme');
  if (preferredTheme === 'light' || preferredTheme === 'dark') setTheme(preferredTheme);
  layoutWelcome();
  window.addEventListener('resize', layoutWelcome);
  const forceWelcome = new URLSearchParams(location.search).get('welcome') === '1';
  if (localStorage.getItem('mochyWelcomeDone') === '1' && !forceWelcome) {
    welcomeScreen.style.display = 'none';
    appShell.classList.add('visible');
    appShell.setAttribute('aria-hidden', 'false');
  }
}

initialise();
