'use strict';

const appRoot = document.getElementById('app');
const audio = document.getElementById('audio');
const toastNode = document.getElementById('toast');

let appState = null;
let appVersion = '8.4.2';
let library = [];
let remoteResults = [];
let homeResults = [];
let homeFeedLoaded = false;
let isHomeLoading = false;
let onlineQuery = '';
let remoteArtistBio = '';
let remoteArtistName = '';
let remoteArtistAlbums = [];
let remoteArtistSubscribers = '';
let remoteArtistMonthlyListeners = '';
let isOnlineSearching = false;
let currentTrack = null;
let playbackRequestId = 0;
let lyricsRequestId = 0;
let queue = [];
let queueIndex = -1;
let currentView = 'home';
let selectedPlaylistId = null;
let searchTerm = '';
let lyricTrackId = null;
let lyricEntries = [];
let lyricPlainText = '';
let lyricProviderName = '';
let libraryTab = 'songs';
let selectedAlbumKey = null;
let selectedArtistName = null;
let selectedTrackDetailId = null;
let selectedAutoPlaylist = 'recent';
let selectedGenreName = null;
let onlineKind = 'song';
let onlineCatalogResults = [];
let pendingLastFmToken = null;
let currentTrackStartedAt = 0;
let pausedByMute = false;
let currentTrackPlayedSeconds = 0;
let lastPlaybackTick = null;
let lastStatsSaveAt = Date.now();
let scrobbledTrackId = null;
let queueOpen = false;
let sleepTimerInterval = null;
let transitionFadeTimer = null;
let transitionFadeStarted = false;
let silenceStartAt = 0;
let analyserNode = null;
let replayGainNode = null;
let autoSkipErrorTimer = null;
let visualizerFrame = 0;
let isScanning = false;
let isFetchingLyrics = false;
let toastTimer = null;
let pendingSource = 'library';
let audioContext = null;
let mediaSource = null;
let equalizerNodes = [];
let eqEnabled = false;
let eqValues = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
let eqSaveTimer = null;

const fallbackCover = (seed = '') => {
  const palettes = [
    ['#9db89d', '#27332a'], ['#b6a0c8', '#36283d'], ['#d49b7c', '#4a3028'],
    ['#7da0b6', '#202f3a'], ['#d0b66e', '#40391f'], ['#9c9fa8', '#2d3038']
  ];
  let hash = 0;
  for (const ch of String(seed)) hash = ((hash << 5) - hash + ch.charCodeAt(0)) | 0;
  const [a, b] = palettes[Math.abs(hash) % palettes.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="360" height="360" rx="30" fill="url(#g)"/><circle cx="180" cy="180" r="96" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="5"/><circle cx="180" cy="180" r="66" fill="none" stroke="rgba(255,255,255,.42)" stroke-width="3"/><circle cx="180" cy="180" r="18" fill="rgba(255,255,255,.86)"/><path d="M30 300 Q180 220 330 300" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="8"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
function fmtTime(seconds) {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n < 0) return '0:00';
  const s = Math.floor(n);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function fmtCount(n, singular, plural = `${singular}s`) {
  return `${n} ${n === 1 ? singular : plural}`;
}
function trackCover(track) { return track?.artwork || fallbackCover(track?.id || track?.title || 'mochy'); }
function getTrack(id) { return library.find(track => track.id === id) || appState?.remoteTracks?.find(track => track.id === id) || remoteResults.find(track => track.id === id) || null; }
function rememberRemoteTracks(tracks) {
  if (!Array.isArray(appState.remoteTracks)) appState.remoteTracks = [];
  const map = new Map(appState.remoteTracks.map(track => [track.id, track]));
  for (const track of tracks || []) { if (track?.provider === 'youtubeMusic' && track.id) map.set(track.id, track); }
  appState.remoteTracks = [...map.values()].slice(-500);
}
function isLiked(id) { return appState.liked.includes(id); }
function toast(message) {
  toastNode.textContent = message;
  toastNode.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastNode.classList.remove('visible'), 2300);
}
function safeCall(fn, fallback = null) { return Promise.resolve().then(fn).catch(error => { console.error(error); toast(error?.message || 'Something went wrong.'); return fallback; }); }

function normalizeState(state) {
  const base = {
    welcomeSeen: false, musicFolders: [], importedFiles: [], remoteTracks: [], liked: [], playlists: [],
    history: [], theme: 'dark', volume: 0.8, repeatMode: 'off', shuffle: false,
    playbackRate: 1, sleepTimerDeadline: null, playerStyle: 'mochy', accent: '#a7c8a5', pureBlack: false,
    librarySort: 'artist', libraryFilter: 'all', playCounts: {}, playEvents: [], playlistMeta: {},
    artistFavourites: [], albumFavourites: [], trackEdits: {}, queueTrackIds: [], queueIndex: -1, equalizer: [0,0,0,0,0,0,0,0,0,0], equalizerEnabled: false, lyricsOffset: 0, lyricsScale: 1,
    lyricsProviderOrder: ['SimpMusic','YouLyPlus','Better Lyrics','lrc.red','Paxsenix','KuGou','NetEase','Deezer','QQ Music','LRCLIB'],
    recentSearches: [], username: '', profileImage: '', listeningMinutes: 0, skipSilence: false, pauseListenHistory: false, pauseSearchHistory: false, autoSkipNextOnError: false, pauseOnMute: false, skipSilenceInstant: false, rememberShuffleAndRepeat: true,
    normalizeAudio: false, crossfadeSeconds: 0, autoPlay: false, hideExplicit: false, hideVideoSongs: false, offlineMode: false,
    contentLanguage: 'en', contentCountry: 'IN', playbackQuality: 'auto', autoPlaylists: true, visualizer: true,
    densityScale: 'native', gridItemSize: 'medium', defaultOpenTab: 'home', hidePlayerThumbnail: false, persistentQueue: true, shufflePlaylistFirst: false, showFormatBadge: true, showFormatSampleRate: false, showArtistDescription: true,
    lastFmSessionKey: '', lastFmUsername: '', lastFmApiKey: '', lastFmSharedSecret: ''
  };
  return { ...base, ...(state || {}), densityScale: ['native','compact','very-compact'].includes(state?.densityScale) ? state.densityScale : 'native', gridItemSize: ['small','medium','large'].includes(state?.gridItemSize) ? state.gridItemSize : 'medium', defaultOpenTab: ['home','library','discover','playlists','liked','albums','artists','history','stats'].includes(state?.defaultOpenTab) ? state.defaultOpenTab : 'home', musicFolders: Array.isArray(state?.musicFolders) ? state.musicFolders : [],
    importedFiles: Array.isArray(state?.importedFiles) ? state.importedFiles : [],
    remoteTracks: Array.isArray(state?.remoteTracks) ? state.remoteTracks : [],
    liked: Array.isArray(state?.liked) ? state.liked : [], playlists: Array.isArray(state?.playlists) ? state.playlists : [],
    history: Array.isArray(state?.history) ? state.history : [], theme: state?.theme === 'light' ? 'light' : 'dark',
    playCounts: state?.playCounts && typeof state.playCounts === 'object' ? state.playCounts : {},
    playEvents: Array.isArray(state?.playEvents) ? state.playEvents : [],
    trackEdits: state?.trackEdits && typeof state.trackEdits === 'object' ? state.trackEdits : {},
    playlistMeta: state?.playlistMeta && typeof state.playlistMeta === 'object' ? state.playlistMeta : {},
    artistFavourites: Array.isArray(state?.artistFavourites) ? state.artistFavourites : [],
    albumFavourites: Array.isArray(state?.albumFavourites) ? state.albumFavourites : [],
    queueTrackIds: Array.isArray(state?.queueTrackIds) ? state.queueTrackIds.filter(v => typeof v === 'string').slice(0,10000) : [],
    queueIndex: Number.isInteger(state?.queueIndex) ? Math.max(-1, Math.min(9999,state.queueIndex)) : -1,
    equalizer: Array.isArray(state?.equalizer) ? Array.from({length:10},(_,i)=>Math.max(-12,Math.min(12,Number(state.equalizer[i])||0))) : [0,0,0,0,0,0,0,0,0,0],
    equalizerEnabled: Boolean(state?.equalizerEnabled),
    recentSearches: Array.isArray(state?.recentSearches) ? state.recentSearches : [],
    lyricsProviderOrder: Array.isArray(state?.lyricsProviderOrder) ? state.lyricsProviderOrder : ['SimpMusic','YouLyPlus','Better Lyrics','lrc.red','Paxsenix','KuGou','NetEase','Deezer','QQ Music','LRCLIB'], pauseListenHistory: Boolean(state?.pauseListenHistory), pauseSearchHistory: Boolean(state?.pauseSearchHistory), autoSkipNextOnError: Boolean(state?.autoSkipNextOnError) };
}
async function saveState() {
  try { if(appState){ appState.queueTrackIds=appState.persistentQueue===false?[]:queue.map(track=>track?.id).filter(Boolean).slice(0,10000); appState.queueIndex=appState.persistentQueue===false?-1:queueIndex; appState.equalizer=[...eqValues]; appState.equalizerEnabled=Boolean(eqEnabled); } await window.mochy.saveState(appState); }
  catch (error) { console.error(error); toast('Could not save settings.'); }
}

async function boot() {
  try {
    const initial = await window.mochy.initial();
    appState = normalizeState(initial.state);
    if (!appState.rememberShuffleAndRepeat) { appState.shuffle = false; appState.repeatMode = 'off'; }
    eqValues = [...appState.equalizer]; eqEnabled = Boolean(appState.equalizerEnabled);
    appVersion = initial.version || '8.4.2';
    audio.volume = Number(appState.volume ?? 0.8);
    applyTheme();
    if(appState.sleepTimerDeadline){sleepTimerInterval=setInterval(()=>{if(appState?.sleepTimerDeadline&&Date.now()>=appState.sleepTimerDeadline){audio.pause();appState.sleepTimerDeadline=null;clearInterval(sleepTimerInterval);toast('Sleep timer ended.');saveState();}},1000);}
    if (!appState.welcomeSeen) {
      renderWelcome();
      return;
    }
    currentView = appState.defaultOpenTab || 'home';
    if (currentView === 'discover' && appState.offlineMode) currentView = 'library';
    renderApp();
    if (currentView === 'discover' && !homeFeedLoaded) loadOnlineHome();
    if (appState.musicFolders.length || appState.importedFiles.length) {
      toast('Scanning your music library…');
      await rescanLibrary(false);
    }
    queue = appState.persistentQueue===false ? [] : (appState.queueTrackIds||[]).map(id=>getTrack(id)).filter(Boolean);
    queueIndex = queue.length ? Math.max(0,Math.min(queue.length-1,appState.queueIndex)) : -1;
    if(currentView==='queue') renderContent();
  } catch (error) {
    console.error(error);
    appRoot.innerHTML = `<div class="empty-state"><h2>Mochy couldn't start</h2><p>${esc(error.message || 'Unable to load local settings.')}</p><button class="primary-button" data-action="retry">Try again</button></div>`;
  }
}

function renderWelcome() {
  document.body.className = 'theme-dark';
  appRoot.innerHTML = `
    <section class="welcome-screen" id="welcome-screen" aria-label="Welcome to Mochy Music">
      <div class="welcome-dots"></div>
      <div class="welcome-words" aria-hidden="true">
        <span>WELCOME　BIENVENUE　ようこそ　BIENVENIDO　欢迎　WELCOME　</span>
        <span>WILLKOMMEN　स्वागत है　환영합니다　BENVENUTO　WELCOME　</span>
        <span>ようこそ　BIENVENUE　WELCOME　BIENVENIDO　欢迎　</span>
        <span>WELCOME　WILLKOMMEN　स्वागत है　환영합니다　</span>
      </div>
      <div class="welcome-top">
        <div class="welcome-kicker">Welcome to</div>
        <div class="welcome-title">mochy!</div>
      </div>
      <img class="welcome-girl" src="../assets/welcome-girl.png" alt="Mochy welcome illustration">
      <div class="welcome-tagline">
        <strong>Let's listen.</strong>
        <span>Your music, your library, your way. Click anywhere to continue.</span>
      </div>
      <div class="welcome-continue">CLICK ANYWHERE TO CONTINUE　↗</div>
    </section>`;
  const screen = document.getElementById('welcome-screen');
  screen.addEventListener('click', async () => {
    appState.welcomeSeen = true;
    await saveState();
    renderApp();
    if (!appState.musicFolders.length && !appState.importedFiles.length) {
      setTimeout(() => showWelcomeActions(), 180);
    }
  }, { once: true });
}
function showWelcomeActions() {
  showModal('Start your music library', `
    <p>Mochy keeps your music library on this PC. Choose a folder containing your audio files, or add individual tracks.</p>
    <p>Supported local formats include MP3, M4A/AAC, FLAC, WAV, OGG/Opus, WMA, AIFF and several other common formats. Playback support depends on the audio codec available in Windows/Electron.</p>`, [
    { label: 'Add music folder', primary: true, action: async () => { closeModal(); await addMusicFolder(); } },
    { label: 'Add files', action: async () => { closeModal(); await addMusicFiles(); } },
    { label: 'Later', action: closeModal }
  ]);
}

function navButton(view, icon, label, active = false) {
  return `<button class="nav-item ${active ? 'active' : ''}" data-nav="${view}"><span class="nav-icon">${icon}</span><span>${label}</span></button>`;
}
function pageName(view) {
  if (view === 'home') return 'Home';
  if (view === 'search') return 'Search';
  if (view === 'discover') return 'Online Music';
  if (view === 'library') return 'Your Library';
  if (view === 'liked') return 'Liked Songs';
  if (view === 'playlists') return 'Playlists';
  if (view === 'settings') return 'Settings';
  if (view === 'lyrics') return 'Lyrics';
  if (view === 'albums') return 'Albums';
  if (view === 'artists') return 'Artists';
  if (view === 'genres') return 'Genres';
  if (view === 'genre-detail') return selectedGenreName || 'Genre';
  if (view === 'album-detail') return selectedAlbumKey?.split('\u0000')[0] || 'Album';
  if (view === 'artist-detail') return selectedArtistName || 'Artist';
  if (view === 'history') return 'Listening history';
  if (view === 'stats') return 'Listening stats';
  if (view === 'profile') return 'Your profile';
  if (view === 'queue') return 'Play queue';
  if (view === 'auto-playlists') return 'Smart playlists';
  if (view === 'playlist') return appState.playlists.find(p => p.id === selectedPlaylistId)?.name || 'Playlist';
  return 'Mochy';
}
function renderApp() {
  if (!appState) return;
  document.body.className = appState.theme === 'light' ? 'theme-light' : 'theme-dark';
  appRoot.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark"><img src="../assets/icon.png" alt=""></div>
          <div class="brand-copy"><div class="brand-name">mochy</div><div class="brand-edition">windows edition</div></div>
        </div>
        <div class="nav-group">
          <div class="nav-label">Discover</div>
          ${navButton('home', '⌂', 'Home', currentView === 'home')}
          ${navButton('discover', '◎', 'Online Music', currentView === 'discover')}
          ${navButton('search', '⌕', 'Search', currentView === 'search')}
        </div>
        <div class="nav-group">
          <div class="nav-label">Your collection</div>
          ${navButton('library', '▤', 'Your Library', currentView === 'library')}
          ${navButton('liked', '♥', 'Liked Songs', currentView === 'liked')}
          ${navButton('playlists', '▧', 'Playlists', currentView === 'playlists' || currentView === 'playlist')}
          ${navButton('albums', '▣', 'Albums', currentView === 'albums' || currentView === 'album-detail')}
          ${navButton('artists', '♙', 'Artists', currentView === 'artists' || currentView === 'artist-detail')}
          ${navButton('genres', '♫', 'Genres', currentView === 'genres' || currentView === 'genre-detail')}
          ${navButton('auto-playlists', '✧', 'Smart playlists', currentView === 'auto-playlists')}
          ${navButton('history', '◷', 'History', currentView === 'history')}
          ${navButton('stats', '▥', 'Listening stats', currentView === 'stats')}
        </div>
        <div class="sidebar-spacer"></div>
        <div class="sidebar-note">
          <strong>Your music stays yours.</strong>
          <p>Your library, playlists and settings are stored locally on this PC.</p>
          <button data-action="add-folder">＋ Add music folder</button>
          <button class="profile-shortcut" data-nav="profile">◉ ${esc(appState.username || 'Set up profile')}</button>
        </div>
        <div class="sidebar-footer">Mochy Music ${esc(appVersion)} · Windows</div>
      </aside>
      <header class="topbar">
        <div class="topbar-left"><span class="crumb">mochy</span><span class="crumb">/</span><span class="topbar-title">${esc(pageName(currentView))}</span></div>
        <div class="topbar-right">
          <label class="searchbar"><span>⌕</span><input id="global-search" type="search" placeholder="Search your music" value="${esc(searchTerm)}" autocomplete="off"></label>
          <button class="icon-button" data-action="open-lyrics" title="Lyrics">♫</button>
          <button class="icon-button" data-nav="settings" title="Settings">⚙</button>
        </div>
      </header>
      <main class="content" id="content"></main>
      <footer class="mini-player" id="mini-player"></footer>
    </div>`;
  renderContent();
  renderMiniPlayer();
}

function setView(view, playlistId = null) {
  if(view==='discover' && appState?.offlineMode){toast('Offline mode is enabled. Turn it off in Settings to use online discovery.');view='library';}
  currentView = view;
  selectedPlaylistId = playlistId;
  if (view !== 'search') searchTerm = '';
  renderApp();
  if (view === 'discover' && !homeFeedLoaded && !isHomeLoading && !remoteResults.length) loadOnlineHome();
}

function pageHeading(kicker, title, subtitle, actions = '') {
  return `<div class="page-heading"><div><div class="eyebrow">${esc(kicker)}</div><h1>${esc(title)}</h1><p class="page-subtitle">${esc(subtitle)}</p></div><div class="heading-actions">${actions}</div></div>`;
}

function renderContent() {
  const node = document.getElementById('content');
  if (!node) return;
  if (currentView === 'home') node.innerHTML = renderHome();
  else if (currentView === 'search') node.innerHTML = renderSearch();
  else if (currentView === 'discover') node.innerHTML = renderDiscover();
  else if (currentView === 'library') node.innerHTML = renderLibrary();
  else if (currentView === 'liked') node.innerHTML = renderLiked();
  else if (currentView === 'playlists') node.innerHTML = renderPlaylists();
  else if (currentView === 'playlist') node.innerHTML = renderPlaylist();
  else if (currentView === 'settings') node.innerHTML = renderSettings();
  else if (currentView === 'lyrics') node.innerHTML = renderLyrics();
  else if (currentView === 'albums') node.innerHTML = renderAlbums();
  else if (currentView === 'artists') node.innerHTML = renderArtists();
  else if (currentView === 'genres') node.innerHTML = renderGenres();
  else if (currentView === 'genre-detail') node.innerHTML = renderGenreDetail();
  else if (currentView === 'album-detail') node.innerHTML = renderAlbumDetail();
  else if (currentView === 'artist-detail') node.innerHTML = renderArtistDetail();
  else if (currentView === 'history') node.innerHTML = renderHistory();
  else if (currentView === 'stats') node.innerHTML = renderStats();
  else if (currentView === 'profile') node.innerHTML = renderProfile();
  else if (currentView === 'queue') node.innerHTML = renderQueue();
  else if (currentView === 'auto-playlists') node.innerHTML = renderAutoPlaylists();
  else node.innerHTML = renderHome();
  attachContentListeners();
}

function renderHome() {
  const count = library.length;
  const likedCount = appState.liked.filter(id => getTrack(id)).length;
  const recent = appState.history.map(id => getTrack(id)).filter(Boolean).slice(0, 10);
  const quickPicks = library.slice(0, 8);
  return `<div class="content-inner">
    <section class="hero">
      <div class="hero-copy">
        <div class="eyebrow">YOUR MUSIC SPACE</div>
        <h1>Every track.<br>Right where it belongs.</h1>
        <p>Bring your local music together, build your own playlists and enjoy a player that keeps the focus on your collection.</p>
        <button class="primary-button" data-action="add-folder">＋ Add your music</button>
      </div>
      <div class="hero-art"></div>
    </section>
    <section class="section">
      <div class="section-head"><h2>Jump back in</h2><button class="text-button" data-nav="library">View library →</button></div>
      <div class="quick-grid">
        <button class="quick-card" data-nav="library"><span class="quick-icon">♫</span><span><strong>Your Library</strong><small>${fmtCount(count, 'track')}</small></span></button>
        <button class="quick-card" data-nav="discover"><span class="quick-icon">◎</span><span><strong>Online Music</strong><small>YouTube Music search</small></span></button>
        <button class="quick-card" data-nav="liked"><span class="quick-icon">♥</span><span><strong>Liked Songs</strong><small>${fmtCount(likedCount, 'track')}</small></span></button>
        <button class="quick-card" data-nav="playlists"><span class="quick-icon">▧</span><span><strong>Playlists</strong><small>${fmtCount(appState.playlists.length, 'playlist')}</small></span></button>
        <button class="quick-card" data-action="import-m3u"><span class="quick-icon">⇧</span><span><strong>Import playlist</strong><small>Bring an M3U playlist</small></span></button>
      </div>
    </section>
    ${recent.length ? `<section class="section"><div class="section-head"><h2>Recently played</h2><button class="text-button" data-nav="library">Open library →</button></div>${renderAlbumCards(recent.slice(0,5))}</section>` : ''}
    <section class="section"><div class="section-head"><h2>${count ? 'In your library' : 'Make it yours'}</h2><span class="track-count">${count ? `${count} tracks scanned` : 'Your collection starts here'}</span></div>
      ${count ? renderAlbumCards(quickPicks.slice(0,5)) : renderEmpty('Your library is waiting', 'Choose a folder or add audio files to get your local music into Mochy. Your files are never moved or uploaded.', '＋ Add music folder', 'add-folder')}
    </section>
  </div>`;
}

function renderAlbumCards(tracks) {
  if (!tracks.length) return '';
  return `<div class="album-grid">${tracks.map(track => `<button class="album-card" data-action="play" data-track="${encodeURIComponent(track.id)}" data-source="library">
    <img class="album-cover" src="${trackCover(track)}" alt="" loading="lazy">
    <span class="album-title">${esc(track.title)}</span><span class="album-artist">${esc(track.artist)}</span>
  </button>`).join('')}</div>`;
}

function renderEmpty(title, description, buttonText, action) {
  return `<div class="empty-state"><div class="empty-icon">♫</div><h2>${esc(title)}</h2><p>${esc(description)}</p><button class="primary-button" data-action="${action}">${esc(buttonText)}</button></div>`;
}

function renderSearch() {
  const matches = filterLibrary(searchTerm);
  return `<div class="content-inner">
    ${pageHeading('FIND SOMETHING', 'Search your music', 'Search the tracks stored on this PC. Use the global search field above or type below.')}
    <div class="searchbar" style="width:100%;height:48px;margin-bottom:20px"><span>⌕</span><input id="page-search" type="search" placeholder="Track, artist or album" value="${esc(searchTerm)}" autocomplete="off"></div>
    <div id="search-results">${searchResults(matches)}</div>
  </div>`;
}
function renderDiscover() {
  const status = isOnlineSearching ? '<span class="track-count">Searching YouTube Music…</span>' : isHomeLoading ? '<span class="track-count">Loading your discovery feed…</span>' : '<span class="track-count">Search public YouTube Music catalogue</span>';
  return `<div class="content-inner">
    ${pageHeading('DISCOVER', 'Online Music', 'Search YouTube Music, stream tracks, browse its discovery feed, and save music into your playlists.', `${homeResults.length || remoteResults.length ? '<button class="secondary-button" data-action="refresh-online-home">Refresh feed</button>' : ''}<button class="secondary-button" data-action="import-youtube-playlist">Import public playlist</button>`)}
    <div class="online-searchbar"><span>⌕</span><select id="online-kind" data-online-kind><option value="song" ${onlineKind==='song'?'selected':''}>Songs</option><option value="album" ${onlineKind==='album'?'selected':''}>Albums</option><option value="artist" ${onlineKind==='artist'?'selected':''}>Artists</option><option value="playlist" ${onlineKind==='playlist'?'selected':''}>Playlists</option></select><input id="online-search" type="search" value="${esc(onlineQuery)}" placeholder="Search songs, artists or albums" autocomplete="off"><button class="primary-button" data-action="search-online" ${isOnlineSearching ? 'disabled' : ''}>Search</button></div>
    <div class="online-search-meta">${status}<span>Powered by YouTube Music · anonymous discovery</span></div>
    ${appState.recentSearches?.length ? `<div class="recent-searches"><span class="track-count">Recent searches</span>${appState.recentSearches.slice(0,8).map(q=>`<button class="text-button" data-action="search-history" data-query="${esc(q)}">${esc(q)}</button>`).join('')}</div>` : ''}
    <div id="online-results">${renderOnlineResults()}</div>
    <p class="service-note">Online streams are fetched on demand. Availability, playback and quality depend on YouTube's service, region and player changes.</p>
  </div>`;
}
function renderOnlineResults() {
  const visibleOnlineResults=filterVisibleTracks(remoteResults);
  const subscriberLabel=remoteArtistSubscribers?(/[a-z]/i.test(remoteArtistSubscribers)&&! /^[\d.,\s]+[kmb]?$/i.test(remoteArtistSubscribers.trim())?remoteArtistSubscribers:`${remoteArtistSubscribers} subscribers`):'';
  const monthlyLabel=remoteArtistMonthlyListeners?(remoteArtistMonthlyListeners.replace(/[^a-z]/ig,'').length>2?remoteArtistMonthlyListeners:`${remoteArtistMonthlyListeners} monthly listeners`):'';
  const artistMeta=[appState.showArtistSubscriberCount!==false?subscriberLabel:'',appState.showMonthlyListeners!==false?monthlyLabel:''].filter(Boolean).join(' · ');
  const artistDescription=remoteArtistBio&&appState.showArtistDescription!==false?`<p class="page-subtitle">${esc(remoteArtistBio)}</p>`:'';
  const artistSummary=(artistDescription||artistMeta||remoteArtistAlbums.length)?`<section class="section"><div class="eyebrow">ARTIST PROFILE</div><h2>${esc(remoteArtistName)}</h2>${artistDescription}${artistMeta?`<p class="page-subtitle">${artistMeta}</p>`:''}${remoteArtistAlbums.length?`<h3 class="section-title">Albums</h3><div class="album-grid">${remoteArtistAlbums.map(album=>`<button class="album-card" data-action="open-online-catalog" data-kind="album" data-id="${esc(album.id)}"><img class="album-cover" src="${esc(album.artwork||fallbackCover(album.id))}" alt=""><span class="album-title">${esc(album.title)}</span><span class="album-artist">${esc(album.artist||remoteArtistName)}</span></button>`).join('')}</div>`:''}</section>`:'';
  if (remoteCatalogResults.length) return `<div class="library-toolbar"><span class="track-count">${fmtCount(remoteCatalogResults.length,'result')} · ${esc(onlineKind)}s</span></div><div class="album-grid">${remoteCatalogResults.map(item=>`<button class="album-card" data-action="open-online-catalog" data-id="${esc(item.id||'')}" data-kind="${esc(item.kind||onlineKind)}"><img class="album-cover" src="${esc(item.artwork||fallbackCover(item.id||item.title))}" alt=""><span class="album-title">${esc(item.title)}</span><span class="album-artist">${esc(item.artist||item.subtitle||item.count||'')}</span></button>`).join('')}</div>`;
  if (isOnlineSearching && !remoteResults.length) return '<div class="empty-state"><h2>Searching…</h2><p>Contacting YouTube Music.</p></div>';
  if (!visibleOnlineResults.length && homeResults.length) return `<div class="library-toolbar"><span class="track-count">YouTube Music discovery · ${fmtCount(homeResults.length, 'track')}</span><span><button class="text-button" data-action="play-all-online">Play all →</button> <button class="text-button" data-action="refresh-online-home">Refresh feed ↻</button></span></div>${renderTrackTable(homeResults, 'online')}`;
  if (!visibleOnlineResults.length && isHomeLoading) return '<div class="empty-state"><h2>Loading recommendations…</h2><p>Contacting YouTube Music.</p></div>';
  if (!visibleOnlineResults.length) return '<div class="empty-state"><div class="empty-icon">◎</div><h2>Find something to listen to</h2><p>Search by track name, artist or album. Results can be played, liked, queued and added to playlists.</p><button class="secondary-button" data-action="refresh-online-home">Load discovery feed</button></div>';
  return `${artistSummary}<div class="library-toolbar"><span class="track-count">${fmtCount(visibleOnlineResults.length, 'result')}</span><button class="text-button" data-action="play-all-online">Play all →</button></div>
    <table class="track-table"><thead><tr><th>#</th><th>Title</th><th>Album</th><th>Source</th><th>Duration</th></tr></thead><tbody>
    ${visibleOnlineResults.map((track, i) => `<tr class="${currentTrack?.id === track.id ? 'playing' : ''}">
      <td><button class="row-action track-num" data-action="play" data-track="${encodeURIComponent(track.id)}" data-source="online">${currentTrack?.id === track.id && !audio.paused ? '♫' : String(i + 1).padStart(2,'0')}</button></td>
      <td><div class="track-main"><img class="track-cover" src="${trackCover(track)}" alt=""><span class="track-meta"><span class="track-name">${esc(track.title)}</span><span class="track-sub">${esc(track.artist)}</span></span></div></td>
      <td>${esc(track.album || 'YouTube Music')}</td><td>YouTube Music</td><td><span>${fmtTime(track.duration)}</span><span class="row-actions">
        <button class="row-action ${isLiked(track.id) ? 'liked' : ''}" data-action="like" data-track="${encodeURIComponent(track.id)}" title="Like">${isLiked(track.id) ? '♥' : '♡'}</button>
        <button class="row-action" data-action="add-queue" data-track="${encodeURIComponent(track.id)}" title="Add to queue">＋</button>
        <button class="row-action" data-action="add-playlist" data-track="${encodeURIComponent(track.id)}" title="Add to playlist">⋯</button>
        <button class="row-action" data-action="track-details" data-track="${encodeURIComponent(track.id)}" title="Track details">ⓘ</button>
      </span></td></tr>`).join('')}
    </tbody></table>`;
}
async function loadOnlineHome(force = false) {
  if (isHomeLoading || (homeFeedLoaded && !force)) return;
  isHomeLoading = true;
  if (currentView === 'discover') renderContent();
  try {
    homeResults = await window.mochy.getYouTubeMusicHome();
    rememberRemoteTracks(homeResults);
    homeFeedLoaded = true;
    await saveState();
  } catch (error) {
    homeFeedLoaded = false;
    toast(error?.message || 'YouTube Music discovery feed is unavailable.');
  } finally {
    isHomeLoading = false;
    if (currentView === 'discover' && !remoteResults.length) renderContent();
  }
}

async function searchOnline() {
  const input = document.getElementById('online-search');
  onlineQuery = String(input?.value || onlineQuery).trim();
  if (!onlineQuery) { toast('Enter a song, artist or album to search.'); return; }
  if (!appState.pauseSearchHistory) { appState.recentSearches=[onlineQuery,...(appState.recentSearches||[]).filter(q=>q.toLowerCase()!==onlineQuery.toLowerCase())].slice(0,30); await saveState(); }
  isOnlineSearching = true;
  remoteResults = [];
  remoteCatalogResults = [];
  remoteArtistBio = ''; remoteArtistName = ''; remoteArtistAlbums = [];
  homeResults = [];
  renderContent();
  try {
    if (onlineKind === 'song') {
      remoteCatalogResults = [];
      remoteResults = await window.mochy.searchYouTubeMusic(onlineQuery);
      rememberRemoteTracks(remoteResults);
      await saveState();
      if (!remoteResults.length) toast('No matching YouTube Music songs found.');
    } else {
      remoteResults = [];
      remoteCatalogResults = await window.mochy.searchYouTubeCatalog(onlineQuery, onlineKind);
      if (!remoteCatalogResults.length) toast(`No ${onlineKind} results found.`);
    }
  } catch (error) {
    toast(error?.message || 'YouTube Music search failed.');
  } finally {
    isOnlineSearching = false;
    if (currentView === 'discover') renderContent();
  }
}
async function importYouTubePlaylist() {
  const input = prompt('Paste a public YouTube Music playlist link or playlist ID:');
  if (!input?.trim()) return;
  const result = await window.mochy.loadYouTubeMusicPlaylist(input.trim());
  if (!result.tracks?.length) { toast('No public songs were found in that playlist.'); return; }
  rememberRemoteTracks(result.tracks);
  const id = `playlist-yt-${Date.now()}`;
  appState.playlists.push({ id, name: String(result.name || 'YouTube Music playlist').slice(0, 80), tracks: result.tracks.map(track => track.id) });
  await saveState();
  setView('playlist', id);
  toast(`Imported ${result.tracks.length} songs from YouTube Music.`);
}

function searchResults(matches) {
  if (!searchTerm.trim()) return library.length ? `<p class="page-subtitle">Start typing to filter ${library.length} tracks.</p>` : renderEmpty('No music to search yet', 'Add a local music folder and Mochy will index your tracks.', 'Add music folder', 'add-folder');
  return matches.length ? `<div class="library-toolbar"><span class="track-count">${fmtCount(matches.length, 'result')}</span><button class="text-button" data-action="play-all-search">Play all →</button></div>${renderTrackTable(matches, 'search')}` : `<div class="empty-state"><div class="empty-icon">⌕</div><h2>No matches found</h2><p>Try another title, artist or album name.</p></div>`;
}
function filterLibrary(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return library;
  return library.filter(t => `${t.title} ${t.artist} ${t.album} ${t.genre}`.toLowerCase().includes(q));
}

function renderLibrary() {
  const tabs = [['songs','Songs'],['albums','Albums'],['artists','Artists'],['recent','Recently added'],['imported','Imported'],['most','Most played']];
  let content = '';
  if (libraryTab === 'albums') content = renderGroupCards(groupTracks(library, 'album'), 'album');
  else if (libraryTab === 'artists') content = renderGroupCards(groupTracks(library, 'artist'), 'artist');
  else if (libraryTab === 'recent') content = renderTrackTable([...library].sort((a,b) => Number(b.modifiedAt||0)-Number(a.modifiedAt||0)), 'library');
  else if (libraryTab === 'imported') content = renderTrackTable(library.filter(t => appState.importedFiles.includes(t.filePath)), 'library');
  else if (libraryTab === 'most') content = renderTrackTable([...library].sort((a,b) => Number(appState.playCounts[b.id]||0)-Number(appState.playCounts[a.id]||0)), 'library');
  else content = renderTrackTable(sortedLibrary(library), 'library');
  return `<div class="content-inner">${pageHeading('YOUR COLLECTION', 'Your Library', `${fmtCount(library.length, 'local track')} across your folders.`, `<button class="secondary-button" data-action="rescan">↻ Rescan</button><button class="primary-button" data-action="add-folder">＋ Add folder</button>`)}
    <div class="tab-strip">${tabs.map(([id,label]) => `<button class="tab-chip ${libraryTab===id?'active':''}" data-action="library-tab" data-tab="${id}">${label}</button>`).join('')}</div>
    ${library.length ? `<div class="library-toolbar"><span class="track-count">${fmtCount(library.length, 'track')} · ${esc(libraryTab)}</span><button class="text-button" data-action="play-all-library">Play all →</button></div>${content}` : renderEmpty('Your library is empty', 'Add a folder that contains music, or pick individual audio files. Mochy reads tags and artwork without moving your files.', '＋ Add music folder', 'add-folder')}
  </div>`;
}
function sortedLibrary(tracks) {
  const key = appState.librarySort || 'artist';
  const sorted = [...tracks];
  const sorters = {
    artist: (a,b) => `${a.artist} ${a.album} ${a.title}`.localeCompare(`${b.artist} ${b.album} ${b.title}`),
    title: (a,b) => a.title.localeCompare(b.title), album: (a,b) => `${a.album} ${a.trackNo||0}`.localeCompare(`${b.album} ${b.trackNo||0}`),
    added: (a,b) => Number(b.modifiedAt||0)-Number(a.modifiedAt||0), plays: (a,b) => Number(appState.playCounts[b.id]||0)-Number(appState.playCounts[a.id]||0), duration: (a,b) => Number(a.duration||0)-Number(b.duration||0)
  };
  return sorted.sort(sorters[key] || sorters.artist);
}
function groupTracks(tracks, field) {
  const groups = new Map();
  for (const track of tracks) {
    const name = String(track[field] || (field==='artist'?'Unknown artist':'Unknown album'));
    const key = field === 'album' ? `${name}\u0000${track.artist || ''}` : name;
    if (!groups.has(key)) groups.set(key, { key, name, artist: track.artist || '', tracks: [], artwork: track.artwork || null });
    groups.get(key).tracks.push(track);
    if (!groups.get(key).artwork && track.artwork) groups.get(key).artwork = track.artwork;
  }
  return [...groups.values()].sort((a,b) => a.name.localeCompare(b.name));
}
function renderGroupCards(groups, kind) {
  if (!groups.length) return '<div class="empty-state"><h2>Nothing here yet</h2><p>Once your music is scanned, Mochy groups it automatically.</p></div>';
  return `<div class="album-grid">${groups.map(group => `<button class="album-card" data-action="open-${kind}" data-group="${encodeURIComponent(group.key)}"><img class="album-cover" src="${group.artwork || fallbackCover(group.key)}" alt=""><span class="album-title">${esc(group.name)}</span><span class="album-artist">${kind==='album'?esc(group.artist):fmtCount(group.tracks.length,'track')}</span></button>`).join('')}</div>`;
}
function renderAlbums() { const groups=groupTracks(library,'album'); const saved=groups.filter(g=>appState.albumFavourites.includes(g.key)); return `<div class="content-inner">${pageHeading('YOUR COLLECTION','Albums','Albums grouped from your local music tags.')}${saved.length?`<section class="section"><div class="section-head"><h2>Saved albums</h2><span class="track-count">${saved.length}</span></div>${renderGroupCards(saved,'album')}</section>`:''}<section class="section"><div class="section-head"><h2>All albums</h2><span class="track-count">${groups.length}</span></div>${renderGroupCards(groups,'album')}</section></div>`; }
function renderArtists() { return `<div class="content-inner">${pageHeading('YOUR COLLECTION','Artists','Artists grouped from your local music tags.')}${renderGroupCards(groupTracks(library,'artist'),'artist')}</div>`; }
function renderGenres() {
  const map=new Map(); for(const track of library){ for(const raw of String(track.genre||'').split(/[;,/]/)){const name=raw.trim();if(name){if(!map.has(name))map.set(name,[]);map.get(name).push(track);}}}
  const groups=[...map.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
  return `<div class="content-inner">${pageHeading('YOUR COLLECTION','Genres','Browse music by genre tags embedded in your local files.')}<div class="smart-grid">${groups.map(([name,tracks])=>`<button class="smart-card" data-action="open-genre" data-genre="${encodeURIComponent(name)}"><strong>${esc(name)}</strong><small>Local genre collection</small><span>${fmtCount(tracks.length,'track')}</span></button>`).join('')}</div>${groups.length?'':'<div class="empty-state"><h2>No genre tags found</h2><p>Add music with genre metadata or edit its Mochy tags from Track details.</p></div>'}</div>`;
}
function renderGenreDetail() { const tracks=library.filter(t=>String(t.genre||'').split(/[;,/]/).map(v=>v.trim()).includes(selectedGenreName)); return `<div class="content-inner">${pageHeading('GENRE',selectedGenreName||'Genre',fmtCount(tracks.length,'track'),'<button class="primary-button" data-action="play-all-detail">▶ Play genre</button>')}${renderTrackTable(tracks,'genre-detail')}</div>`; }
function renderAlbumDetail() {
  if (!selectedAlbumKey) return renderAlbums();
  const [album, artist] = selectedAlbumKey.split('\u0000');
  const tracks = library.filter(t => (t.album||'Unknown album')===album && (t.artist||'')===artist).sort((a,b)=>Number(a.trackNo||0)-Number(b.trackNo||0));
  const saved=appState.albumFavourites.includes(selectedAlbumKey);
  return `<div class="content-inner"><div class="detail-hero"><img src="${trackCover(tracks[0]||{})}" alt=""><div><div class="eyebrow">ALBUM</div><h1>${esc(album)}</h1><p>${esc(artist)} · ${fmtCount(tracks.length,'track')}</p><button class="primary-button" data-action="play-all-detail">▶ Play album</button> <button class="secondary-button" data-action="toggle-album-favorite">${saved?'♥ Saved album':'♡ Save album'}</button></div></div>${renderTrackTable(tracks,'album-detail')}</div>`;
}
function renderArtistDetail() {
  const tracks = library.filter(t => (t.artist||'Unknown artist')===selectedArtistName);
  const albums = groupTracks(tracks,'album');
  return `<div class="content-inner"><div class="detail-hero"><img src="${trackCover(tracks[0]||{})}" alt=""><div><div class="eyebrow">ARTIST</div><h1>${esc(selectedArtistName||'Artist')}</h1><p>${fmtCount(tracks.length,'track')} · ${fmtCount(albums.length,'album')}</p><button class="primary-button" data-action="play-all-detail">▶ Play artist</button><button class="secondary-button" data-action="toggle-artist-favorite">${appState.artistFavourites.includes(selectedArtistName)?'♥ Following':'♡ Follow'}</button></div></div><h2 class="section-title">Albums</h2>${renderGroupCards(albums,'album')}<h2 class="section-title">Songs</h2>${renderTrackTable(sortedLibrary(tracks),'artist-detail')}</div>`;
}
function renderLiked() {
  const liked = appState.liked.map(id => getTrack(id)).filter(Boolean);
  return `<div class="content-inner">${pageHeading('YOUR COLLECTION', 'Liked Songs', `${liked.length} tracks you have saved.`)}
    ${liked.length ? `<div class="library-toolbar"><span class="track-count">${fmtCount(liked.length, 'track')}</span><button class="text-button" data-action="play-all-liked">Play all →</button></div>${renderTrackTable(liked, 'liked')}` : renderEmpty('No liked songs yet', 'Press the heart beside any track to keep it here.', 'Browse your library', 'go-library')}
  </div>`;
}
function filterVisibleTracks(tracks) {
  return (tracks||[]).filter(track => !track.likelyShort && !(appState?.hideExplicit && track.explicit) && !(appState?.hideVideoSongs && track.videoSong));
}
function renderTrackTable(tracks, source) {
  const visibleTracks = filterVisibleTracks(tracks);
  if (!visibleTracks.length) return '';
  tracks = visibleTracks;
  return `<table class="track-table"><thead><tr><th>#</th><th>Title</th><th>Album</th><th>Format</th><th>Duration</th></tr></thead><tbody>
    ${tracks.map((track, i) => `<tr class="${currentTrack?.id === track.id ? 'playing' : ''}">
      <td><button class="row-action track-num" data-action="play" data-track="${encodeURIComponent(track.id)}" data-source="${esc(source)}">${currentTrack?.id === track.id && !audio.paused ? '♫' : String(i + 1).padStart(2,'0')}</button></td>
      <td><div class="track-main"><img class="track-cover" src="${trackCover(track)}" alt=""><span class="track-meta"><span class="track-name">${esc(track.title)}</span><span class="track-sub">${esc(track.artist)}</span></span></div></td>
      <td title="${esc(track.album)}">${esc(track.album)}</td><td>${appState.showFormatBadge!==false?esc(track.codec || track.extension || 'Audio'):''}${appState.showFormatSampleRate&&track.sampleRate?` <small class="format-rate">${(Number(track.sampleRate)/1000).toFixed(1)} kHz${track.bitrate?` · ${Math.round(track.bitrate/1000)} kbps`:''}</small>`:''}</td>
      <td><span>${fmtTime(track.duration)}</span><span class="row-actions">
        <button class="row-action ${isLiked(track.id) ? 'liked' : ''}" data-action="like" data-track="${encodeURIComponent(track.id)}" title="${isLiked(track.id) ? 'Unlike' : 'Like'}">${isLiked(track.id) ? '♥' : '♡'}</button>
        <button class="row-action" data-action="add-queue" data-track="${encodeURIComponent(track.id)}" title="Add to queue">＋</button>
        <button class="row-action" data-action="add-playlist" data-track="${encodeURIComponent(track.id)}" title="Add to playlist">⋯</button>
        <button class="row-action" data-action="track-details" data-track="${encodeURIComponent(track.id)}" title="Track details">ⓘ</button>
      </span></td>
    </tr>`).join('')}
  </tbody></table>`;
}

function renderPlaylists() {
  const auto = `<button class="playlist-card" data-nav="auto-playlists"><span class="playlist-art">✧</span><span><strong>Smart playlists</strong><small>Auto-updating collections</small></span></button>`;
  return `<div class="content-inner">${pageHeading('YOUR COLLECTION', 'Playlists', 'Your collections, imports and automatic mixes.', '<button class="secondary-button" data-action="import-m3u">Import M3U</button><button class="secondary-button" data-action="import-youtube-playlist">Import YouTube Music</button><button class="secondary-button" data-action="import-provider-csv">Import Spotify / Apple / TIDAL CSV</button><button class="secondary-button" data-action="import-public-link">Import service link</button><button class="primary-button" data-action="create-playlist">＋ New playlist</button>')}
    <div class="playlist-grid">${auto}${appState.playlists.map(p => { const meta = appState.playlistMeta[p.id]||{}; return `<button class="playlist-card" data-action="open-playlist" data-playlist="${esc(p.id)}"><span class="playlist-art" style="${meta.cover?'background-image:url('+esc(meta.cover)+')':''}">♫</span><span><strong>${esc(p.name)}</strong><small>${fmtCount((p.tracks || []).filter(id => getTrack(id)).length, 'track')}${meta.description?' · '+esc(meta.description.slice(0,36)):''}</small></span></button>`; }).join('')}</div>
    ${!appState.playlists.length ? renderEmpty('No playlists yet', 'Create your first playlist, then add tracks from your library.', '＋ Create playlist', 'create-playlist') : ''}
  </div>`;
}
function renderPlaylist() {
  const playlist = appState.playlists.find(p => p.id === selectedPlaylistId);
  if (!playlist) return renderPlaylists();
  const tracks = (playlist.tracks || []).map(id => getTrack(id)).filter(Boolean);
  const meta = appState.playlistMeta[playlist.id] || {};
  const actions = `<button class="secondary-button" data-action="playlist-cover" data-playlist="${esc(playlist.id)}">Change cover</button><button class="secondary-button" data-action="edit-playlist" data-playlist="${esc(playlist.id)}">Edit details</button><button class="secondary-button" data-action="export-playlist" data-playlist="${esc(playlist.id)}">Export M3U</button><button class="secondary-button" data-action="delete-playlist" data-playlist="${esc(playlist.id)}">Delete</button><button class="primary-button" data-action="play-playlist" data-playlist="${esc(playlist.id)}">▶ Play</button>`;
  return `<div class="content-inner">${pageHeading('PLAYLIST', playlist.name, meta.description || `${tracks.length} tracks in this playlist.`, actions)}
    ${meta.cover?`<img class="playlist-cover-large" src="${meta.cover}" alt="Playlist cover">`:''}${meta.description ? `<p class="playlist-description">${esc(meta.description)}</p>`:''}
    ${tracks.length ? renderTrackTable(tracks, `playlist:${playlist.id}`) : renderEmpty('This playlist is empty', 'Add tracks from Your Library using the plus/heart actions beside a song.', 'Browse your library', 'go-library')}
  </div>`;
}
function renderSettings() {
  const folders = appState.musicFolders.length ? appState.musicFolders.map(folder => `<div class="folder-pill"><code title="${esc(folder)}">${esc(folder)}</code><button class="row-action" data-action="remove-folder" data-folder="${encodeURIComponent(folder)}">×</button></div>`).join('') : '<div class="folder-pill"><code>No folders added yet</code></div>';
  return `<div class="content-inner">${pageHeading('PREFERENCES', 'Settings', 'Desktop controls for Mochy Music 8.4.2.')}
    <div class="settings-grid">
      <section class="settings-card"><h3>Appearance & player</h3><p>Theme, accent, density and player style.</p>
        <div class="setting-row"><div><strong>Light theme</strong><small>Use a brighter interface</small></div><input class="toggle" type="checkbox" data-setting="theme" ${appState.theme==='light'?'checked':''}></div>
        <div class="setting-row"><div><strong>Pure black background</strong><small>OLED-style black canvas</small></div><input class="toggle" type="checkbox" data-setting="pureBlack" ${appState.pureBlack?'checked':''}></div>
        <div class="setting-row"><div><strong>Accent colour</strong><small>Player and highlight colour</small></div><input type="color" value="${esc(appState.accent||'#a7c8a5')}" data-setting="accent"></div>
        <div class="setting-row"><div><strong>Player style</strong><small>Switch the full player presentation</small></div><select data-setting="playerStyle"><option value="mochy" ${appState.playerStyle==='mochy'?'selected':''}>Mochy</option><option value="ipod" ${appState.playerStyle==='ipod'?'selected':''}>iPod</option><option value="studio" ${appState.playerStyle==='studio'?'selected':''}>Studio</option><option value="bedside" ${appState.playerStyle==='bedside'?'selected':''}>Bedside</option></select></div>
        <div class="setting-row"><div><strong>Interface density</strong><small>Scale spacing for compact or spacious layouts</small></div><select data-setting="densityScale"><option value="native" ${appState.densityScale==='native'?'selected':''}>Native</option><option value="compact" ${appState.densityScale==='compact'?'selected':''}>Compact</option><option value="very-compact" ${appState.densityScale==='very-compact'?'selected':''}>Very compact</option></select></div>
        <div class="setting-row"><div><strong>Album grid size</strong><small>Choose how many cover tiles appear across</small></div><select data-setting="gridItemSize"><option value="small" ${appState.gridItemSize==='small'?'selected':''}>Small</option><option value="medium" ${appState.gridItemSize==='medium'?'selected':''}>Medium</option><option value="large" ${appState.gridItemSize==='large'?'selected':''}>Large</option></select></div>
        <div class="setting-row"><div><strong>Hide mini-player artwork</strong><small>Use a compact text-only now-playing strip</small></div><input class="toggle" type="checkbox" data-setting="hidePlayerThumbnail" ${appState.hidePlayerThumbnail?'checked':''}></div>
        <div class="setting-row"><div><strong>Default startup page</strong><small>Open this section when Mochy starts</small></div><select data-setting="defaultOpenTab">${[['home','Home'],['library','Your Library'],['discover','Online Music'],['playlists','Playlists'],['liked','Liked Songs'],['albums','Albums'],['artists','Artists'],['history','History'],['stats','Listening stats']].map(([v,l])=>`<option value="${v}" ${appState.defaultOpenTab===v?'selected':''}>${l}</option>`).join('')}</select></div>
      </section>
      <section class="settings-card"><h3>Playback & audio lab</h3><p>Playback behaviour, transitions and desktop output.</p>
        <div class="setting-row"><div><strong>Default volume</strong><small>Saved between sessions</small></div><input type="range" min="0" max="1" step="0.01" value="${Number(appState.volume??.8)}" data-setting="volume"></div>
        <div class="setting-row"><div><strong>Playback speed</strong><small>${Number(appState.playbackRate||1).toFixed(2)}×</small></div><select data-setting="playbackRate">${[0.5,0.75,0.9,1,1.1,1.25,1.5,1.75,2].map(v=>`<option value="${v}" ${Number(appState.playbackRate||1)===v?'selected':''}>${v}×</option>`).join('')}</select></div>
        <div class="setting-row"><div><strong>Skip silence</strong><small>Detect long quiet gaps while playing</small></div><input class="toggle" type="checkbox" data-setting="skipSilence" ${appState.skipSilence?'checked':''}></div>
        <div class="setting-row"><div><strong>Instant silence skip</strong><small>Use a shorter quiet-gap threshold when Skip silence is enabled</small></div><input class="toggle" type="checkbox" data-setting="skipSilenceInstant" ${appState.skipSilenceInstant?'checked':''}></div>
        <div class="setting-row"><div><strong>Pause when muted</strong><small>Pause at zero volume or mute; resume when audio is unmuted</small></div><input class="toggle" type="checkbox" data-setting="pauseOnMute" ${appState.pauseOnMute?'checked':''}></div>
        <div class="setting-row"><div><strong>Remember shuffle and repeat</strong><small>Restore the last shuffle/repeat mode after restarting</small></div><input class="toggle" type="checkbox" data-setting="rememberShuffleAndRepeat" ${appState.rememberShuffleAndRepeat!==false?'checked':''}></div>
        <div class="setting-row"><div><strong>ReplayGain normalization</strong><small>Apply track gain metadata when it exists; tracks without tags are unchanged</small></div><input class="toggle" type="checkbox" data-setting="normalizeAudio" ${appState.normalizeAudio?'checked':''}></div>
        <div class="setting-row"><div><strong>Crossfade</strong><small>Fade out/in between tracks</small></div><select data-setting="crossfadeSeconds">${[0,2,3,5,8,10,12].map(v=>`<option value="${v}" ${Number(appState.crossfadeSeconds||0)===v?'selected':''}>${v===0?'Off':v+' seconds'}</option>`).join('')}</select></div>
        <div class="setting-row"><div><strong>Auto-play next</strong><small>Continue with similar local or online tracks when the queue ends</small></div><input class="toggle" type="checkbox" data-setting="autoPlay" ${appState.autoPlay?'checked':''}></div>
        <div class="setting-row"><div><strong>Skip unavailable tracks</strong><small>Automatically move to the next track after a decoding or stream error</small></div><input class="toggle" type="checkbox" data-setting="autoSkipNextOnError" ${appState.autoSkipNextOnError?'checked':''}></div>
        <div class="setting-row"><div><strong>Equalizer</strong><small>10-band parametric EQ with presets</small></div><button class="secondary-button" data-action="equalizer">Open EQ</button></div>
        <div class="setting-row"><div><strong>Available audio outputs</strong><small>Choose a Windows playback device where supported</small></div><button class="secondary-button" data-action="audio-output">Choose</button></div>
      </section>
      <section class="settings-card"><h3>Library & organization</h3><p>Folders, sorting, auto playlists and local files.</p>
        <div class="setting-row"><div><strong>Library sort</strong><small>Default sort order</small></div><select data-setting="librarySort"><option value="artist" ${appState.librarySort==='artist'?'selected':''}>Artist</option><option value="title" ${appState.librarySort==='title'?'selected':''}>Title</option><option value="album" ${appState.librarySort==='album'?'selected':''}>Album</option><option value="added" ${appState.librarySort==='added'?'selected':''}>Recently added</option><option value="plays" ${appState.librarySort==='plays'?'selected':''}>Most played</option><option value="duration" ${appState.librarySort==='duration'?'selected':''}>Duration</option></select></div>
        <div class="setting-row"><div><strong>Smart playlists</strong><small>Generate recent, most-played and discovery mixes</small></div><input class="toggle" type="checkbox" data-setting="autoPlaylists" ${appState.autoPlaylists?'checked':''}></div>
        <div class="setting-row"><div><strong>Remember play queue</strong><small>Restore the queue when Mochy is opened again</small></div><input class="toggle" type="checkbox" data-setting="persistentQueue" ${appState.persistentQueue!==false?'checked':''}></div>
        <div class="setting-row"><div><strong>Shuffle playlist on start</strong><small>Start playlists in a shuffled order</small></div><input class="toggle" type="checkbox" data-setting="shufflePlaylistFirst" ${appState.shufflePlaylistFirst?'checked':''}></div>
        <div class="setting-row"><div><strong>Show audio format badge</strong><small>Display codec or container in track lists</small></div><input class="toggle" type="checkbox" data-setting="showFormatBadge" ${appState.showFormatBadge!==false?'checked':''}></div>
        <div class="setting-row"><div><strong>Show sample rate and bitrate</strong><small>Display local file technical audio details where available</small></div><input class="toggle" type="checkbox" data-setting="showFormatSampleRate" ${appState.showFormatSampleRate?'checked':''}></div>
        <div class="setting-row"><div><strong>Add a music folder</strong><small>Scan another folder on this PC</small></div><button class="secondary-button" data-action="add-folder">Choose</button></div>
        <div class="setting-row"><div><strong>Add individual files</strong><small>Index audio from anywhere</small></div><button class="secondary-button" data-action="add-files">Choose</button></div>
        <div class="setting-row"><div><strong>Rescan library</strong><small>Refresh tags, artwork and sidecar lyrics</small></div><button class="secondary-button" data-action="rescan">Rescan</button></div>
        <div class="folder-list">${folders}</div>
      </section>
      <section class="settings-card"><h3>Lyrics</h3><p>Timed lyrics, timing offset, display scale and local files.</p>
        <div class="setting-row"><div><strong>Lyrics timing offset</strong><small>${Number(appState.lyricsOffset||0).toFixed(2)} seconds</small></div><input type="range" min="-5" max="5" step="0.05" value="${Number(appState.lyricsOffset||0)}" data-setting="lyricsOffset"></div>
        <div class="setting-row"><div><strong>Lyrics text size</strong><small>${Math.round(Number(appState.lyricsScale||1)*100)}%</small></div><input type="range" min="0.75" max="1.5" step="0.05" value="${Number(appState.lyricsScale||1)}" data-setting="lyricsScale"></div>
        <div class="setting-row"><div><strong>Load local lyrics</strong><small>Open .LRC or .TXT file</small></div><button class="secondary-button" data-action="load-lyrics">Open</button></div>
        <div class="setting-row"><div><strong>Lyrics provider chain</strong><small>SimpMusic, YouLyPlus, Better Lyrics, lrc.red, Paxsenix, KuGou, NetEase, Deezer, QQ Music and LRCLIB</small></div><span class="track-count">10 providers</span></div>
      </section>
      <section class="settings-card"><h3>Discovery & privacy</h3><p>Online region, data use and local history controls.</p>
        <div class="setting-row"><div><strong>Content region</strong><small>Used for YouTube Music discovery</small></div><input class="inline-input small-setting-input" maxlength="2" value="${esc(appState.contentCountry||'IN')}" data-setting="contentCountry"></div>
        <div class="setting-row"><div><strong>Content language</strong><small>Language preference for online discovery</small></div><input class="inline-input small-setting-input" maxlength="8" value="${esc(appState.contentLanguage||'en')}" data-setting="contentLanguage"></div>
        <div class="setting-row"><div><strong>Streaming quality</strong><small>Preferred audio format selection</small></div><select data-setting="playbackQuality"><option value="auto" ${appState.playbackQuality==='auto'?'selected':''}>Auto (best available)</option><option value="high" ${appState.playbackQuality==='high'?'selected':''}>High</option><option value="medium" ${appState.playbackQuality==='medium'?'selected':''}>Medium (data saver)</option><option value="low" ${appState.playbackQuality==='low'?'selected':''}>Low (data saver)</option></select></div>
        <div class="setting-row"><div><strong>Offline mode</strong><small>Hide online discovery while keeping local files</small></div><input class="toggle" type="checkbox" data-setting="offlineMode" ${appState.offlineMode?'checked':''}></div>
        <div class="setting-row"><div><strong>Hide explicit tracks</strong><small>Hide YouTube Music tracks carrying its explicit badge</small></div><input class="toggle" type="checkbox" data-setting="hideExplicit" ${appState.hideExplicit?'checked':''}></div>
        <div class="setting-row"><div><strong>Hide video songs</strong><small>Prefer official audio uploads over music-video versions</small></div><input class="toggle" type="checkbox" data-setting="hideVideoSongs" ${appState.hideVideoSongs?'checked':''}></div>
        <div class="setting-row"><div><strong>Show artist descriptions</strong><small>Show YouTube Music artist biographies when available</small></div><input class="toggle" type="checkbox" data-setting="showArtistDescription" ${appState.showArtistDescription!==false?'checked':''}></div>
        <div class="setting-row"><div><strong>Show artist subscriber count</strong><small>Display the count provided by YouTube Music, when available</small></div><input class="toggle" type="checkbox" data-setting="showArtistSubscriberCount" ${appState.showArtistSubscriberCount!==false?'checked':''}></div>
        <div class="setting-row"><div><strong>Show monthly listeners</strong><small>Fetch Last.fm artist listener stats using your API key</small></div><input class="toggle" type="checkbox" data-setting="showMonthlyListeners" ${appState.showMonthlyListeners!==false?'checked':''}></div>
        <div class="setting-row"><div><strong>Pause listening history</strong><small>Do not save plays or listening-time statistics while enabled</small></div><input class="toggle" type="checkbox" data-setting="pauseListenHistory" ${appState.pauseListenHistory?'checked':''}></div>
        <div class="setting-row"><div><strong>Pause search history</strong><small>Do not save new YouTube Music search terms</small></div><input class="toggle" type="checkbox" data-setting="pauseSearchHistory" ${appState.pauseSearchHistory?'checked':''}></div>
        <div class="setting-row"><div><strong>Clear listening history</strong><small>Remove local playback events</small></div><button class="secondary-button" data-action="clear-history">Clear</button></div>
        <div class="setting-row"><div><strong>Clear search history</strong><small>Remove saved online search terms</small></div><button class="secondary-button" data-action="clear-search-history">Clear</button></div>
      </section>
      <section class="settings-card"><h3>Profile & integrations</h3><p>Local Mochy profile and optional Last.fm scrobbling. Requires your own Last.fm API key and shared secret.</p>
        <div class="setting-row"><div><strong>Edit profile</strong><small>Name, avatar and listening card</small></div><button class="secondary-button" data-nav="profile">Open</button></div>
        <div class="setting-row"><div><strong>Last.fm username</strong><small>For scrobbling authentication</small></div><input class="inline-input small-setting-input" value="${esc(appState.lastFmUsername||'')}" data-setting="lastFmUsername"></div>
        <div class="setting-row"><div><strong>Last.fm API key</strong><small>Create an API key in your Last.fm account</small></div><input class="inline-input small-setting-input" value="${esc(appState.lastFmApiKey||'')}" data-setting="lastFmApiKey"></div>
        <div class="setting-row"><div><strong>Last.fm shared secret</strong><small>Encrypted with Windows secure storage when available</small></div><input type="password" class="inline-input small-setting-input" value="${esc(appState.lastFmSharedSecret||'')}" data-setting="lastFmSharedSecret"></div>
        <div class="setting-row"><div><strong>Last.fm account</strong><small>${appState.lastFmSessionKey?'Connected as '+esc(appState.lastFmUsername||'Last.fm user'):'Not connected'} · ${pendingLastFmToken?'Browser approval pending — click to finish':'Authorize in browser, then return here'}</small></div><button class="secondary-button" data-action="lastfm-auth">${pendingLastFmToken?'I approved — finish':'Connect'}</button></div>
        <div class="setting-row"><div><strong>Import recent Last.fm tracks</strong><small>Match your public listening history to YouTube Music and save it as a playlist</small></div><button class="secondary-button" data-action="lastfm-import-recent">Import</button></div>
      </section>
      <section class="settings-card"><h3>Backup, transfer & about</h3><p>Export all Mochy preferences, playlists and profile data.</p>
        <div class="setting-row"><div><strong>Export backup</strong><small>Save playlists and settings to JSON</small></div><button class="secondary-button" data-action="export-backup">Export</button></div>
        <div class="setting-row"><div><strong>Import backup</strong><small>Restore a desktop backup</small></div><button class="secondary-button" data-action="import-backup">Import</button></div>
        <div class="setting-row"><div><strong>Import playlist</strong><small>M3U / M3U8, Spotify / Apple / TIDAL CSV, and public Spotify / Apple / Deezer / YouTube Music links</small></div><button class="secondary-button" data-action="import-m3u">M3U</button><button class="secondary-button" data-action="import-provider-csv">CSV</button><button class="secondary-button" data-action="import-public-link">Link</button></div>
        <div class="setting-row"><div><strong>Version</strong><small>Windows desktop target for upstream ${esc(appVersion)}</small></div><span class="track-count">${esc(appVersion)}</span></div>
        <div class="setting-row"><div><strong>License</strong><small>GNU GPL-3.0</small></div><button class="text-button" data-action="license">Details ↗</button></div>
      </section>
    </div>
  </div>`;
}
function renderLyrics() {
  if (!currentTrack) return `<div class="content-inner">${pageHeading('NOW PLAYING','Lyrics','Start a track to look up its lyrics.')}${renderEmpty('Nothing is playing','Choose a track from your library first.','Open library','go-library')}</div>`;
  const lyricsReady = lyricTrackId === currentTrack.id;
  const offset = Number(appState.lyricsOffset||0);
  const lines = lyricEntries.length ? `<div class="lyrics-lines" id="lyrics-lines">${lyricEntries.map((entry,i)=>`<button class="lyric-line" data-lyric-index="${i}" data-lyric-time="${Math.max(0,entry.time-offset)}">${esc(entry.text)}</button>`).join('')}</div>` : lyricPlainText ? `<div class="lyric-plain">${esc(lyricPlainText)}</div>` : `<div class="empty-state"><div class="empty-icon">♫</div><h2>${isFetchingLyrics?'Finding lyrics…':'Lyrics are not loaded'}</h2><p>Look up synchronized lyrics, load a local LRC file or edit the timing.</p><button class="primary-button" data-action="fetch-lyrics">${isFetchingLyrics?'Searching…':'Find lyrics'}</button></div>`;
  return `<div class="content-inner"><div class="lyrics-toolbar"><button class="secondary-button" data-action="lyrics-offset-minus">− 0.1s</button><span>Offset ${offset.toFixed(2)}s · ${esc(lyricProviderName||'Local / online')}</span><button class="secondary-button" data-action="lyrics-offset-plus">+ 0.1s</button><button class="secondary-button" data-action="lyrics-customize">Aa</button><button class="secondary-button" data-action="load-lyrics">Open LRC</button><button class="secondary-button" data-action="save-lyrics">Save LRC</button>${currentTrack.filePath?'<button class="secondary-button" data-action="save-lyrics-sidecar">Save beside track</button>':''}<button class="secondary-button" data-action="edit-lyrics">Edit</button><button class="secondary-button" data-action="share-lyrics">Copy</button><button class="secondary-button" data-action="fetch-lyrics">Refresh</button></div><div class="lyrics-panel" style="--lyrics-scale:${Number(appState.lyricsScale||1)}">
    <img class="lyrics-cover" src="${trackCover(currentTrack)}" alt=""><div class="lyrics-title">${esc(currentTrack.title)}</div><div class="lyrics-artist">${esc(currentTrack.artist)}</div>
    ${lyricsReady && lyricEntries.length===0 && !lyricPlainText && isFetchingLyrics?'<p class="page-subtitle">Looking up lyrics from the provider chain…</p>':''}${lines}
    ${lyricsReady && lyricEntries.length===0 && !lyricPlainText && !isFetchingLyrics?'<button class="secondary-button" data-action="fetch-lyrics">Try again</button>':''}
  </div></div>`;
}
function smartPlaylistTracks(kind) {
  const tracks = [...library];
  if (kind === 'recent') return tracks.sort((a,b)=>Number(b.modifiedAt||0)-Number(a.modifiedAt||0)).slice(0,100);
  if (kind === 'most') return tracks.sort((a,b)=>Number(appState.playCounts[b.id]||0)-Number(appState.playCounts[a.id]||0)).filter(t=>Number(appState.playCounts[t.id]||0)>0).slice(0,100);
  if (kind === 'liked') return appState.liked.map(id=>getTrack(id)).filter(Boolean);
  if (kind === 'long') return tracks.sort((a,b)=>Number(b.duration||0)-Number(a.duration||0)).slice(0,100);
  if (kind === 'unplayed') return tracks.filter(t=>!Number(appState.playCounts[t.id]||0)).slice(0,100);
  if (kind === 'recently-played') return (appState.playEvents||[]).slice().sort((a,b)=>b.at-a.at).map(e=>getTrack(e.id)).filter(Boolean).filter((t,i,a)=>a.findIndex(x=>x.id===t.id)===i).slice(0,100);
  return tracks;
}
function renderAutoPlaylists() {
  const defs=[['recent','Recently added','Tracks added or modified most recently'],['recently-played','Recently played','Your last played tracks without duplicates'],['most','Most played','Your personal all-time favourites'],['liked','Liked songs','Everything you have liked'],['long','Long listens','The longest tracks in your library'],['unplayed','Never played','Tracks you have not started yet']];
  const active=selectedAutoPlaylist||'recent'; const list=smartPlaylistTracks(active);
  return `<div class="content-inner">${pageHeading('YOUR COLLECTION','Smart playlists','Automatic collections generated from your listening activity and local tags.')}
    <div class="smart-grid">${defs.map(([id,name,desc])=>`<button class="smart-card ${active===id?'active':''}" data-action="select-smart" data-smart="${id}"><strong>${name}</strong><small>${desc}</small><span>${fmtCount(smartPlaylistTracks(id).length,'track')}</span></button>`).join('')}</div>
    <div class="library-toolbar"><span class="track-count">${fmtCount(list.length,'track')} · ${esc(defs.find(x=>x[0]===active)?.[1]||'Smart playlist')}</span><button class="text-button" data-action="play-smart" data-smart="${active}">Play all →</button></div>${renderTrackTable(list,`smart:${active}`)}</div>`;
}
function renderHistory() {
  const events=(appState.playEvents||[]).slice().sort((a,b)=>b.at-a.at).slice(0,300);
  const tracks=events.map(e=>getTrack(e.id)).filter(Boolean);
  return `<div class="content-inner">${pageHeading('YOUR LISTENING','History','Recent listening activity on this PC.','<button class="secondary-button" data-action="clear-history">Clear history</button>')}
    ${tracks.length?`<div class="library-toolbar"><span class="track-count">${fmtCount(events.length,'play event')}</span><button class="text-button" data-action="play-history-all">Play history →</button></div>${renderTrackTable(tracks,'history')}`:renderEmpty('Nothing played yet','Your listening history will appear here when you start playing music.','Open library','go-library')}</div>`;
}
function renderStats() {
  const events=appState.playEvents||[]; const plays=events.length; const mins=Math.round(Number(appState.listeningMinutes||0));
  const most=Object.entries(appState.playCounts||{}).sort((a,b)=>Number(b[1])-Number(a[1])).slice(0,5).map(([id])=>getTrack(id)).filter(Boolean);
  const today=events.filter(e=>new Date(e.at).toDateString()===new Date().toDateString()).length;
  const week=events.filter(e=>Date.now()-e.at<7*86400000).length;
  const unique=new Set(events.map(e=>e.id)).size;
  const artistCounts=new Map(); for(const event of events){const track=getTrack(event.id);if(track?.artist)artistCounts.set(track.artist,(artistCounts.get(track.artist)||0)+1);}
  const topArtists=[...artistCounts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5);
  const genreCounts=new Map(); for(const event of events){const track=getTrack(event.id);if(track?.genre){const genre=String(track.genre).split(/[;,/]/)[0].trim();if(genre)genreCounts.set(genre,(genreCounts.get(genre)||0)+1);}}
  const topGenres=[...genreCounts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5);
  return `<div class="content-inner">${pageHeading('YOUR LISTENING','Listening stats','A personal recap calculated from playback on this PC.')}
    <div class="stats-grid"><div class="stat-card"><span>Total plays</span><strong>${plays.toLocaleString()}</strong></div><div class="stat-card"><span>Listening time</span><strong>${mins<60?mins+' min':Math.floor(mins/60)+' h '+mins%60+' min'}</strong></div><div class="stat-card"><span>Unique tracks</span><strong>${unique.toLocaleString()}</strong></div><div class="stat-card"><span>Today</span><strong>${today}</strong></div><div class="stat-card"><span>Last 7 days</span><strong>${week}</strong></div><div class="stat-card"><span>Library size</span><strong>${library.length}</strong></div></div>
    <section class="section"><div class="section-head"><h2>Most played</h2><span class="track-count">All time</span></div>${most.length?renderTrackTable(most,'stats'):renderEmpty('Not enough listening data','Play a few songs and your top tracks will appear here.','Open library','go-library')}</section>
    <div class="stats-columns"><section class="section"><div class="section-head"><h2>Top artists</h2><span class="track-count">This history</span></div>${topArtists.length?topArtists.map(([name,count])=>`<div class="stat-list-row"><strong>${esc(name)}</strong><span>${count} plays</span></div>`).join(''):'<p class="service-note">Artist recap will appear as you listen.</p>'}</section><section class="section"><div class="section-head"><h2>Top genres</h2><span class="track-count">From local tags</span></div>${topGenres.length?topGenres.map(([name,count])=>`<div class="stat-list-row"><strong>${esc(name)}</strong><span>${count} plays</span></div>`).join(''):'<p class="service-note">Genre recap needs tagged music.</p>'}</section></div>
    <p class="service-note">Stats are stored locally. They do not include listening from other apps or devices.</p></div>`;
}
function renderProfile() {
  const total=Number(appState.listeningMinutes||0); const joined=appState.profileJoinedAt?new Date(appState.profileJoinedAt).toLocaleDateString():'This PC';
  return `<div class="content-inner">${pageHeading('MOCHY PROFILE','Your profile','A local listening profile for this Windows installation.')}
    <div class="profile-card"><button class="profile-avatar" data-action="choose-profile-image">${appState.profileImage?`<img src="${appState.profileImage}" alt="Profile">`:'<span>＋</span>'}</button><div class="profile-copy"><label for="profile-name">Display name</label><input class="inline-input" id="profile-name" maxlength="80" placeholder="Your name" value="${esc(appState.username||'')}"/><button class="primary-button" data-action="save-profile">Save profile</button><small>Created on ${esc(joined)} · ${total.toFixed(1)} minutes listened</small></div></div>
    <div class="stats-grid"><div class="stat-card"><span>Tracks played</span><strong>${(appState.playEvents||[]).length}</strong></div><div class="stat-card"><span>Playlists</span><strong>${appState.playlists.length}</strong></div><div class="stat-card"><span>Liked tracks</span><strong>${appState.liked.length}</strong></div><div class="stat-card"><span>Followed artists</span><strong>${appState.artistFavourites.length}</strong></div></div></div>`;
}
function renderQueue() {
  const tracks=queue.map(t=>t).filter(Boolean);
  return `<div class="content-inner">${pageHeading('NOW PLAYING','Play queue',`${tracks.length} tracks in the current queue.`, '<button class="secondary-button" data-action="clear-queue">Clear queue</button>')}
    ${tracks.length?`<div class="library-toolbar"><span class="track-count">Playing ${queueIndex+1} of ${tracks.length}</span><button class="text-button" data-action="shuffle-queue">Shuffle queue</button></div><table class="track-table"><thead><tr><th>#</th><th>Track</th><th>Album</th><th>Duration</th></tr></thead><tbody>${tracks.map((t,i)=>`<tr class="${i===queueIndex?'playing':''}"><td><button class="row-action track-num" data-action="play-queue-index" data-index="${i}">${i===queueIndex?'♫':i+1}</button></td><td><div class="track-main"><img class="track-cover" src="${trackCover(t)}"><span class="track-meta"><span class="track-name">${esc(t.title)}</span><span class="track-sub">${esc(t.artist)}</span></span></div></td><td>${esc(t.album||'')}</td><td>${fmtTime(t.duration)} <button class="row-action" data-action="remove-queue" data-index="${i}">×</button></td></tr>`).join('')}</tbody></table>`:renderEmpty('Queue is empty','Play a track or add songs to the queue.','Browse music','go-library')}</div>`;
}
function showTrackDetails(track) {
  const body=`<div class="detail-fields"><div><span>Artist</span><strong>${esc(track.artist||'Unknown artist')}</strong></div><div><span>Album</span><strong>${esc(track.album||'Unknown album')}</strong></div><div><span>Genre</span><strong>${esc(track.genre||'—')}</strong></div><div><span>Year</span><strong>${esc(track.year||'—')}</strong></div><div><span>Duration</span><strong>${fmtTime(track.duration)}</strong></div><div><span>Format</span><strong>${esc(track.codec||track.extension||'—')}</strong></div><div><span>Bitrate</span><strong>${track.bitrate?Math.round(track.bitrate/1000)+' kbps':'—'}</strong></div><div><span>Sample rate</span><strong>${track.sampleRate?Math.round(track.sampleRate)+' Hz':'—'}</strong></div><div><span>File size</span><strong>${track.size?`${(track.size/1048576).toFixed(1)} MB`:'Online stream'}</strong></div></div>${track.filePath?`<p class="service-note">${esc(track.filePath)}</p>`:''}`;
  showModal('Track details',body,[...(track.filePath?[{label:'Change embedded cover',action:async()=>{closeModal();const result=await window.mochy.writeTrackCover({filePath:track.filePath});if(result){toast('Embedded cover updated. A backup was created.');await rescanLibrary(false);}}}]:[]),{label:'Edit Mochy tags',action:async()=>{closeModal();editTrackTags(track);}},{label:'Show in folder',action:async()=>{closeModal();if(track.filePath)await window.mochy.showInFolder(track.filePath);}},{label:'Open lyrics',primary:true,action:async()=>{closeModal();setView('lyrics');if(lyricTrackId!==track.id)fetchLyrics();}}]);
}
function renderFullPlayer() {
  if (!currentTrack) { toast('Nothing is playing.'); return; }
  const style=appState.playerStyle||'mochy';
  showModal(`Now playing · ${style}`,`<div class="full-player style-${esc(style)}"><img src="${trackCover(currentTrack)}" alt=""><div class="lyrics-title">${esc(currentTrack.title)}</div><div class="lyrics-artist">${esc(currentTrack.artist)}</div><div class="control-buttons"><button class="control-btn" data-action="previous">◂◂</button><button class="control-btn big" data-action="play-toggle">${audio.paused?'▶':'Ⅱ'}</button><button class="control-btn" data-action="next">▸▸</button></div><div class="progress-row"><span>${fmtTime(audio.currentTime)}</span><input class="progress-range" type="range" min="0" max="${Math.max(1,audio.duration||currentTrack.duration)}" value="${audio.currentTime||0}" data-full-seek><span>${fmtTime(audio.duration||currentTrack.duration)}</span></div><canvas id="visualizer-canvas" width="620" height="80"></canvas></div>`,[{label:'Queue',action:()=>{closeModal();setView('queue');}},{label:'Lyrics',action:()=>{closeModal();setView('lyrics');if(lyricTrackId!==currentTrack.id)fetchLyrics();}},{label:'Close',primary:true,action:closeModal}]);
  drawVisualizer();
}
function drawVisualizer() {
  cancelAnimationFrame(visualizerFrame);
  const canvas=document.getElementById('visualizer-canvas'); if(!canvas||!appState.visualizer)return;
  const ctx=canvas.getContext('2d');
  const draw=()=>{ if(!canvas.isConnected)return; const width=canvas.width,height=canvas.height;ctx.clearRect(0,0,width,height);if(analyserNode){const data=new Uint8Array(analyserNode.frequencyBinCount);analyserNode.getByteFrequencyData(data);const count=40;for(let i=0;i<count;i++){const value=data[Math.floor(i*data.length/count)]/255;const bar=Math.max(2,value*height*.88);ctx.fillStyle=getComputedStyle(document.body).getPropertyValue('--accent').trim()||'#a7c8a5';ctx.fillRect(i*(width/count)+2,(height-bar)/2,width/count-4,bar);}} visualizerFrame=requestAnimationFrame(draw);};draw();
}
function applyTheme() {
  document.body.className = appState.theme==='light'?'theme-light':'theme-dark';
  document.body.classList.toggle('pure-black',Boolean(appState.pureBlack));
  document.body.style.setProperty('--accent',appState.accent||'#a7c8a5');
  document.body.dataset.playerStyle=appState.playerStyle||'mochy';
  document.body.dataset.density=appState.densityScale||'native';
  document.body.dataset.gridSize=appState.gridItemSize||'medium';
  document.body.classList.toggle('hide-player-thumbnail',Boolean(appState.hidePlayerThumbnail));
}
function applySetting(key,value,isBoolean=false,save=true) {
  const boolKeys=new Set(['pureBlack','skipSilence','normalizeAudio','autoPlay','autoSkipNextOnError','pauseListenHistory','pauseSearchHistory','hideExplicit','hideVideoSongs','offlineMode','autoPlaylists','visualizer','hidePlayerThumbnail','persistentQueue','shufflePlaylistFirst','showFormatBadge','showFormatSampleRate','showArtistDescription','showArtistSubscriberCount','showMonthlyListeners','pauseOnMute','skipSilenceInstant','rememberShuffleAndRepeat']);
  const numberKeys=new Set(['playbackRate','crossfadeSeconds','lyricsOffset','lyricsScale','volume']);
  if(boolKeys.has(key))appState[key]=Boolean(isBoolean?value:value==='true'||value===true);
  else if(numberKeys.has(key))appState[key]=Number(value);
  else appState[key]=String(value);
  if(key==='playbackRate'){audio.playbackRate=appState.playbackRate;}
  if(key==='volume'){audio.volume=Math.min(1,Math.max(0,appState.volume));handleMuteVolumeChange();}
  if(key==='pauseOnMute')handleMuteVolumeChange();
  if(key==='normalizeAudio') applyReplayGain(currentTrack);
  if(key==='contentCountry' || key==='contentLanguage'){window.mochy.configureYouTubeMusic({country:appState.contentCountry,language:appState.contentLanguage}).catch(e=>toast(e.message||'Could not update online region.'));}
  if(key==='playbackQuality') toast(`Streaming quality · ${appState.playbackQuality}`);
  if(['theme','pureBlack','accent','playerStyle','densityScale','gridItemSize','hidePlayerThumbnail'].includes(key))applyTheme();
  if(key==='hidePlayerThumbnail')renderMiniPlayer();
  if(key==='persistentQueue'&&!appState.persistentQueue){appState.queueTrackIds=[];appState.queueIndex=-1;}
  if(key==='defaultOpenTab')toast(`Startup page · ${appState.defaultOpenTab}`);
  if(save)saveState();
  if(['librarySort','autoPlaylists','hideExplicit','hideVideoSongs','offlineMode','playbackQuality','showFormatBadge','showFormatSampleRate','showArtistDescription','showArtistSubscriberCount','showMonthlyListeners'].includes(key) && ['library','albums','artists','auto-playlists','discover','home'].includes(currentView))renderContent();
  if(key==='lyricsOffset'||key==='lyricsScale'){if(currentView==='lyrics')renderContent();}
}
async function chooseAudioOutput() {
  try {
    if(!navigator.mediaDevices?.enumerateDevices){toast('Audio output selection is not supported by this Windows audio runtime.');return;}
    let devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audiooutput');
    if(navigator.mediaDevices.selectAudioOutput){const chosen=await navigator.mediaDevices.selectAudioOutput();if(chosen?.deviceId&&audio.setSinkId){await audio.setSinkId(chosen.deviceId);toast(`Output changed to ${chosen.label||'selected device'}`);return;}}
    if(!devices.length){toast('No audio output devices were reported by Windows.');return;}
    showModal('Audio output',`<p>Select an output device. Windows may require a click before labels become visible.</p><select id="audio-output-select" class="inline-input">${devices.map((d,i)=>`<option value="${esc(d.deviceId)}">${esc(d.label||`Output ${i+1}`)}</option>`).join('')}</select>`,[{label:'Apply',primary:true,action:async()=>{const id=document.getElementById('audio-output-select')?.value;if(id&&audio.setSinkId){await audio.setSinkId(id);toast('Audio output changed.');}else toast('This runtime cannot switch audio outputs.');closeModal();}},{label:'Cancel',action:closeModal}]);
  } catch(error){toast(error.message||'Could not change the audio output.');}
}
function configureSleepTimer() {
  const value=prompt('Stop playback after how many minutes? Enter 0 to cancel.', '30');
  if(value===null)return;const minutes=Math.max(0,Math.min(720,Number(value)||0));
  if(!minutes){appState.sleepTimerDeadline=null;clearInterval(sleepTimerInterval);toast('Sleep timer cancelled.');}
  else{appState.sleepTimerDeadline=Date.now()+minutes*60000;clearInterval(sleepTimerInterval);sleepTimerInterval=setInterval(()=>{if(appState?.sleepTimerDeadline&&Date.now()>=appState.sleepTimerDeadline){audio.pause();appState.sleepTimerDeadline=null;clearInterval(sleepTimerInterval);toast('Sleep timer ended.');saveState();}},1000);toast(`Sleep timer set · ${minutes} minutes`);}
  saveState();
}
function applyTimeBasedPlaybackFeatures() {
  if(!appState||audio.paused||!currentTrack)return;
  if(appState.sleepTimerDeadline&&Date.now()>=appState.sleepTimerDeadline){audio.pause();appState.sleepTimerDeadline=null;saveState();toast('Sleep timer ended.');}
  if(appState.skipSilence&&analyserNode&&audio.currentTime>2&&audio.currentTime<(audio.duration||Infinity)-1){
    const values=new Uint8Array(analyserNode.fftSize);analyserNode.getByteTimeDomainData(values);let sum=0;for(const v of values){const x=(v-128)/128;sum+=x*x;}const rms=Math.sqrt(sum/values.length);
    if(rms<0.006){if(!silenceStartAt)silenceStartAt=Date.now();else if(Date.now()-silenceStartAt>(appState.skipSilenceInstant?750:2200)){audio.currentTime=Math.min(audio.duration-0.3,audio.currentTime+(appState.skipSilenceInstant?1.2:0.8));silenceStartAt=0;}}else silenceStartAt=0;
  }
  const fade=Number(appState.crossfadeSeconds||0);
  if(fade>0&&!transitionFadeStarted&&Number.isFinite(audio.duration)&&audio.duration-audio.currentTime<=fade&&audio.duration>fade+2&&queue.length>1){
    transitionFadeStarted=true;const started=performance.now(),base=Number(appState.volume??.8);clearInterval(transitionFadeTimer);
    transitionFadeTimer=setInterval(()=>{const progress=Math.min(1,(performance.now()-started)/(fade*1000));audio.volume=base*(1-progress);if(progress>=1){clearInterval(transitionFadeTimer);audio.volume=base;playNext(true);}},50);
  }
}

function attachContentListeners() {
  const onlineSearch = document.getElementById('online-search');
  if (onlineSearch) onlineSearch.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); searchOnline(); } });
  const pageSearch = document.getElementById('page-search');
  if (pageSearch) pageSearch.addEventListener('input', () => {
    searchTerm = pageSearch.value;
    const target = document.getElementById('search-results');
    if (target) target.innerHTML = searchResults(filterLibrary(searchTerm));
  });
}

function sourceList(source) {
  if (source === 'online') return filterVisibleTracks([...(remoteResults.length ? remoteResults : homeResults)]);
  if (source === 'liked') return filterVisibleTracks(appState.liked.map(id => getTrack(id)).filter(Boolean));
  if (source === 'search') return filterLibrary(searchTerm);
  if (source === 'history') return (appState.playEvents||[]).slice().sort((a,b)=>b.at-a.at).map(ev=>getTrack(ev.id)).filter(Boolean);
  if (source === 'album-detail') return selectedAlbumKey ? library.filter(t=>(t.album+'\u0000'+(t.artist||''))===selectedAlbumKey) : [];
  if (source === 'artist-detail') return library.filter(t=>t.artist===selectedArtistName);
  if (source === 'genre-detail') return library.filter(t=>String(t.genre||'').split(/[;,/]/).map(v=>v.trim()).includes(selectedGenreName));
  if (source.startsWith('playlist:')) {
    const id = source.slice('playlist:'.length);
    const p = appState.playlists.find(item => item.id === id);
    return filterVisibleTracks((p?.tracks || []).map(trackId => getTrack(trackId)).filter(Boolean));
  }
  return library;
}

async function rescanLibrary(showMessage = true) {
  if (isScanning) return;
  isScanning = true;
  const paths = [...appState.musicFolders, ...appState.importedFiles];
  try {
    const result = await window.mochy.scanPaths(paths);
    const oldIds = new Set(library.map(t => t.id));
    library = result.map(track => ({ ...track, ...(appState.trackEdits?.[track.id] || {}) }));
    if (currentTrack && !getTrack(currentTrack.id)) {
      // keep the current audio source alive if its file is temporarily outside the active scan roots
      library.push(currentTrack);
    }
    if (showMessage) toast(`Library updated · ${library.length} tracks`);
    if (currentView === 'home' || currentView === 'library' || currentView === 'liked' || currentView === 'search' || currentView === 'playlists' || currentView === 'playlist') renderContent();
    renderMiniPlayer();
  } catch (error) {
    console.error(error);
    toast('Could not scan the selected music paths.');
  } finally { isScanning = false; }
}

async function addMusicFolder() {
  const folder = await window.mochy.chooseFolder();
  if (!folder) return;
  if (!appState.musicFolders.includes(folder)) appState.musicFolders.push(folder);
  await saveState();
  toast('Scanning folder…');
  await rescanLibrary(true);
}
async function addMusicFiles() {
  const files = await window.mochy.chooseFiles();
  if (!files?.length) return;
  const known = new Set([...appState.importedFiles, ...library.map(t => t.id)]);
  const fresh = files.filter(file => !known.has(file));
  appState.importedFiles.push(...fresh);
  await saveState();
  toast('Reading audio tags…');
  await rescanLibrary(true);
}

function updateCurrentUI() {
  renderMiniPlayer();
  if (currentView === 'lyrics') updateLyricsHighlight();
  document.querySelectorAll('.track-table tr').forEach(row => {
    const button = row.querySelector('[data-action="play"]');
    if (!button) return;
    const id = decodeURIComponent(button.dataset.track || '');
    row.classList.toggle('playing', currentTrack?.id === id);
    if (currentTrack?.id === id) button.textContent = audio.paused ? 'Ⅱ' : '♫';
  });
}

async function playTrack(id, source = 'library') {
  const track = getTrack(id);
  if (!track) { toast('That track is no longer available. Rescan your library.'); return; }
  const list = sourceList(source);
  queue = list.length ? [...list] : [...library];
  queueIndex = queue.findIndex(item => item.id === id);
  if (queueIndex < 0) { queue.push(track); queueIndex = queue.length - 1; }
  if(appState.shufflePlaylistFirst && source.startsWith('playlist:')) { const active=track; queue=queue.slice().sort(()=>Math.random()-.5); queueIndex=queue.findIndex(item=>item.id===active.id); }
  await loadQueueTrack(queueIndex);
}
async function loadQueueTrack(index, transition = false) {
  if (!queue.length) return;
  const requestId = ++playbackRequestId;
  queueIndex = (index + queue.length) % queue.length;
  const track = queue[queueIndex];
  if (!track || (!track.fileUrl && track.provider !== 'youtubeMusic')) { toast('This track is not available.'); return; }
  currentTrack = track;
  currentTrackPlayedSeconds = 0; currentTrackStartedAt = 0; lastPlaybackTick = null; scrobbledTrackId = null;
  audio.pause();
  lyricsRequestId++;
  isFetchingLyrics = false;
  lyricTrackId = null;
  lyricEntries = [];
  lyricPlainText = '';
  updateCurrentUI();

  if (track.provider === 'youtubeMusic') {
    audio.removeAttribute('src');
    audio.load();
    rememberRemoteTracks([track]);
    await saveState();
    if (requestId !== playbackRequestId) return;
    try {
      toast('Connecting to YouTube Music…');
      const stream = await window.mochy.resolveYouTubeMusicStream(track.videoId || track.id.slice(3), appState.playbackQuality || 'auto');
      if (requestId !== playbackRequestId) return;
      audio.src = stream.url;
    } catch (error) {
      if (requestId !== playbackRequestId) return;
      handlePlaybackFailure(track, error?.message || 'Could not resolve the YouTube Music stream.');
      updateCurrentUI();
      return;
    }
  } else {
    audio.src = track.fileUrl;
  }
  if (requestId !== playbackRequestId) return;
  audio.playbackRate = Number(appState.playbackRate || 1);
  audio.volume = Number(appState.volume ?? .8);
  ensureAudioGraph();
  applyReplayGain(track);
  if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album || 'Mochy Music',
        artwork: [{ src: trackCover(track), sizes: '512x512', type: 'image/png' }]
      });
      navigator.mediaSession.setActionHandler('play', () => audio.play().catch(() => {}));
      navigator.mediaSession.setActionHandler('pause', () => audio.pause());
      navigator.mediaSession.setActionHandler('previoustrack', playPrevious);
      navigator.mediaSession.setActionHandler('nexttrack', playNext);
      navigator.mediaSession.setActionHandler('seekbackward', details => { audio.currentTime = Math.max(0, audio.currentTime - (details.seekOffset || 10)); });
      navigator.mediaSession.setActionHandler('seekforward', details => { audio.currentTime = Math.min(audio.duration || currentTrack.duration, audio.currentTime + (details.seekOffset || 10)); });
    } catch (error) { console.debug('Windows media session metadata is unavailable', error); }
  }
  try {
    await audio.play();
    currentTrackStartedAt = Math.floor(Date.now() / 1000);
    void updateLastFmNowPlaying(track);
    if (transition) { const start=performance.now(); const target=Number(appState.volume??.8); const fadeMs=Math.max(200,Number(appState.crossfadeSeconds||2)*1000); const ramp=()=>{if(requestId!==playbackRequestId)return;const progress=Math.min(1,(performance.now()-start)/fadeMs);audio.volume=target*progress;if(progress<1)requestAnimationFrame(ramp);};requestAnimationFrame(ramp); }
    if (requestId !== playbackRequestId) return;
    if (!appState.pauseListenHistory) {
      appState.history = [track.id, ...appState.history.filter(id => id !== track.id)].slice(0, 300);
      appState.playCounts[track.id] = Number(appState.playCounts[track.id]||0) + 1;
      appState.playEvents = [...(appState.playEvents||[]), { id:track.id, at:Date.now(), duration:Number(track.duration||0) }].slice(-5000);
    }
    await saveState();
    transitionFadeStarted = false;
    audio.playbackRate = Number(appState.playbackRate || 1);
    updateCurrentUI();
    if (currentView === 'lyrics') fetchLyrics();
  } catch (error) {
    if (requestId !== playbackRequestId) return;
    console.warn('Playback failed', error);
    handlePlaybackFailure(track, 'This format or file could not be played by the Windows audio engine.');
    updateCurrentUI();
  }
}

function setMutedState(muted) {
  audio.muted = Boolean(muted);
  if (appState?.pauseOnMute) {
    if ((audio.muted || audio.volume <= 0) && !audio.paused) { pausedByMute = true; audio.pause(); }
    else if (!audio.muted && audio.volume > 0 && pausedByMute) { pausedByMute = false; audio.play().catch(() => toast('Playback could not resume after unmuting.')); }
  }
  toast(audio.muted ? 'Muted' : 'Unmuted');
}
function handleMuteVolumeChange() {
  if (!appState?.pauseOnMute) return;
  if ((audio.muted || audio.volume <= 0) && !audio.paused) { pausedByMute = true; audio.pause(); }
  else if (!audio.muted && audio.volume > 0 && pausedByMute) { pausedByMute = false; audio.play().catch(() => {}); }
}
function togglePlayback() {
  if (!currentTrack) {
    if(queue.length){loadQueueTrack(queueIndex>=0?queueIndex:0);return;}
    if (library.length) playTrack(library[0].id, 'library');
    else if (appState.remoteTracks?.length) playTrack(appState.remoteTracks[0].id, 'online');
    else toast('Add local music or discover a song online first.');
    return;
  }
  if (audio.paused) audio.play().then(updateCurrentUI).catch(() => toast('Playback could not start.'));
  else { audio.pause(); updateCurrentUI(); }
}
function playNext(transition = false) {
  if (!queue.length) return;
  let nextIndex;
  if (appState.shuffle && queue.length > 1) {
    do { nextIndex = Math.floor(Math.random() * queue.length); } while (nextIndex === queueIndex);
  } else nextIndex = queueIndex + 1;
  if (nextIndex >= queue.length) {
    if (appState.repeatMode === 'all') nextIndex = 0;
    else if (appState.autoPlay && currentTrack) { continueAutoPlay(transition); return; }
    else { audio.pause(); audio.currentTime = 0; updateCurrentUI(); return; }
  }
  loadQueueTrack(nextIndex, transition);
}
async function continueAutoPlay(transition=false) {
  const seed=currentTrack; if(!seed)return;
  const seen=new Set([...appState.history,...queue.map(t=>t.id)]);
  let candidates=library.filter(t=>t.id!==seed.id&&!seen.has(t.id)&&seed.artist&&t.artist===seed.artist);
  if(!candidates.length && seed.provider==='youtubeMusic' && !appState.offlineMode){
    try{candidates=(await window.mochy.searchYouTubeMusic(`${seed.artist} ${seed.title} similar songs`)).filter(t=>!seen.has(t.id)).slice(0,20);rememberRemoteTracks(candidates);}catch(error){console.warn('Auto-play discovery failed',error);}
  }
  if(!candidates.length){audio.pause();audio.currentTime=0;updateCurrentUI();toast('No similar tracks were found for auto-play.');return;}
  queue=[seed,...candidates];queueIndex=0;await saveState();await loadQueueTrack(1,transition);
}
function playPrevious() {
  if (!queue.length) return;
  if (audio.currentTime > 4) { audio.currentTime = 0; return; }
  let prev = queueIndex - 1;
  if (prev < 0) prev = appState.repeatMode === 'all' ? queue.length - 1 : 0;
  loadQueueTrack(prev);
}
function renderMiniPlayer() {
  const node = document.getElementById('mini-player');
  if (!node) return;
  if (!currentTrack) {
    node.innerHTML = `<div class="mini-track"><div class="track-cover mini-placeholder" style="display:${appState.hidePlayerThumbnail?'none':'grid'};place-items:center;color:var(--muted)">♫</div><div class="mini-track-copy"><strong>Mochy Music</strong><small>Choose something to play</small></div></div>
      <div class="player-controls"><div class="control-buttons"><button class="control-btn" disabled>‹</button><button class="control-btn big" data-action="play-toggle">▶</button><button class="control-btn" disabled>›</button></div><div class="player-empty">Your local music player</div></div><div class="player-extras"><button class="control-btn" data-nav="library">▤</button></div>`;
    return;
  }
  const duration = Number(audio.duration || currentTrack.duration || 0);
  const current = Number(audio.currentTime || 0);
  node.innerHTML = `<div class="mini-track">
      ${appState.hidePlayerThumbnail?'':`<img src="${trackCover(currentTrack)}" alt="">`}
      <div class="mini-track-copy"><strong>${esc(currentTrack.title)}</strong><small>${esc(currentTrack.artist)}</small></div>
      <button class="row-action ${isLiked(currentTrack.id) ? 'liked' : ''}" data-action="like" data-track="${encodeURIComponent(currentTrack.id)}" title="Like">${isLiked(currentTrack.id) ? '♥' : '♡'}</button>
    </div>
    <div class="player-controls"><div class="control-buttons">
      <button class="control-btn ${appState.shuffle ? 'active' : ''}" data-action="shuffle" title="Shuffle">⤨</button>
      <button class="control-btn" data-action="previous" title="Previous">◂◂</button>
      <button class="control-btn big" data-action="play-toggle" title="Play/Pause">${audio.paused ? '▶' : 'Ⅱ'}</button>
      <button class="control-btn" data-action="next" title="Next">▸▸</button>
      <button class="control-btn ${appState.repeatMode !== 'off' ? 'active' : ''}" data-action="repeat" title="Repeat">${appState.repeatMode === 'one' ? '↻¹' : '↻'}</button>
    </div><div class="progress-row"><span id="current-time">${fmtTime(current)}</span><input id="seek-range" class="progress-range" type="range" min="0" max="${Math.max(1,duration)}" step="0.1" value="${current}"><span id="total-time">${fmtTime(duration)}</span></div></div>
    <div class="player-extras"><button class="control-btn" data-action="open-lyrics" title="Lyrics">♫</button><button class="control-btn" data-action="equalizer" title="Equalizer">☷</button><button class="control-btn" data-action="open-queue" title="Queue">≡</button><button class="control-btn" data-action="sleep-timer" title="Sleep timer">◷</button><button class="control-btn" data-action="open-player" title="Full player">⤢</button><span>◖</span><input class="volume-range" type="range" min="0" max="1" step="0.01" value="${audio.volume}" data-setting="volume" aria-label="Volume"></div>`;
}

function toggleLike(id) {
  if (isLiked(id)) appState.liked = appState.liked.filter(item => item !== id);
  else appState.liked.unshift(id);
  saveState();
  if (currentView === 'liked' || currentView === 'library' || currentView === 'home') renderContent();
  renderMiniPlayer();
}
async function addToQueue(id) {
  const track = getTrack(id);
  if (!track) return;
  queue.push(track);
  await saveState();
  toast(`Added to queue · ${track.title}`);
}
function createPlaylist() {
  const name = prompt('Name your playlist');
  if (!name || !name.trim()) return;
  const id = `playlist-${Date.now()}-${Math.random().toString(16).slice(2,7)}`;
  appState.playlists.push({ id, name: name.trim().slice(0,80), tracks: [] });
  saveState();
  selectedPlaylistId = id;
  currentView = 'playlist';
  renderApp();
}
function addTrackToPlaylist(id) {
  const track = getTrack(id);
  if (!track) return;
  if (!appState.playlists.length) {
    const name = prompt('Create a playlist first. What should it be called?');
    if (!name?.trim()) return;
    const newId = `playlist-${Date.now()}`;
    appState.playlists.push({ id: newId, name: name.trim().slice(0,80), tracks: [id] });
    saveState(); toast(`Created playlist · ${name.trim()}`); return;
  }
  const menu = appState.playlists.map((p, i) => `${i + 1}. ${p.name}`).join('\n');
  const chosen = prompt(`Add “${track.title}” to which playlist? Enter a number:\n${menu}`);
  const index = Number(chosen) - 1;
  const playlist = appState.playlists[index];
  if (!playlist) return;
  playlist.tracks = Array.isArray(playlist.tracks) ? playlist.tracks : [];
  if (!playlist.tracks.includes(id)) playlist.tracks.push(id);
  saveState(); toast(`Added to ${playlist.name}`);
  if (currentView === 'playlist' && selectedPlaylistId === playlist.id) renderContent();
}

function showModal(title, body, actions = []) {
  closeModal();
  const node = document.createElement('div');
  node.className = 'modal-backdrop';
  node.id = 'active-modal';
  node.innerHTML = `<section class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>${esc(title)}</h2><button class="modal-close" data-modal-close>×</button></div><div class="modal-body">${body}</div><div class="modal-actions">${actions.map((a, i) => `<button class="${a.primary ? 'primary-button' : 'secondary-button'}" data-modal-action="${i}">${esc(a.label)}</button>`).join('')}</div></section>`;
  node.addEventListener('click', event => { if (event.target === node || event.target.closest('[data-modal-close]')) closeModal(); });
  node.querySelectorAll('[data-modal-action]').forEach(button => button.addEventListener('click', async () => {
    const action = actions[Number(button.dataset.modalAction)]?.action;
    if (action) await safeCall(action);
  }));
  document.body.appendChild(node);
}
function closeModal() { document.getElementById('active-modal')?.remove(); }
const EQ_BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const EQ_LABELS = ['31 Hz','62 Hz','125 Hz','250 Hz','500 Hz','1 kHz','2 kHz','4 kHz','8 kHz','16 kHz'];
const EQ_PRESETS = {
  Flat: [0,0,0,0,0,0,0,0,0,0],
  Bass: [5,4,3,2,0,-1,-1,0,1,1],
  Treble: [-1,-1,0,0,0,1,2,3,4,5],
  Rock: [4,3,1,-1,-2,1,3,4,4,3],
  Pop: [-1,1,3,4,2,0,1,2,2,1],
  Classical: [3,2,1,0,-1,-1,0,1,2,3],
  Vocal: [-2,-1,0,2,4,4,3,1,0,-1]
};
function showEqualizer() {
  const presetOptions=Object.keys(EQ_PRESETS).map(name=>`<option value="${name}">${name}</option>`).join('');
  showModal('10-band Equalizer', `<div class="setting-row"><div><strong>Preset</strong><small>Choose a sound profile, then fine-tune every band</small></div><select id="eq-preset">${presetOptions}</select></div><p>Adjust ten frequency bands from 31 Hz to 16 kHz. Values are saved with your Windows profile.</p>${EQ_BANDS.map((freq, i) => `<div class="range-row"><label>${EQ_LABELS[i]}</label><input type="range" min="-12" max="12" step="1" value="${eqValues[i]}" data-eq="${i}"><span id="eq-value-${i}">${eqValues[i]} dB</span></div>`).join('')}<div class="range-row"><label>Enable</label><input type="checkbox" id="eq-enabled" ${eqEnabled ? 'checked' : ''}><span>On / Off</span></div>`, [{ label: 'Close', primary: true, action: closeModal }]);
  document.querySelectorAll('[data-eq]').forEach(input => input.addEventListener('input', () => {
    const index = Number(input.dataset.eq); const value = Number(input.value);
    document.getElementById(`eq-value-${index}`).textContent = `${value} dB`;
    setEqBand(index, value);
  }));
  document.getElementById('eq-preset')?.addEventListener('change', event=>{
    eqValues=[...EQ_PRESETS[event.target.value]];
    document.querySelectorAll('[data-eq]').forEach(input=>{const i=Number(input.dataset.eq);input.value=eqValues[i];document.getElementById(`eq-value-${i}`).textContent=`${eqValues[i]} dB`;});
    applyAllEqBands(); saveState();
  });
  document.getElementById('eq-enabled')?.addEventListener('change', event => { eqEnabled = event.target.checked; setEqEnabled(eqEnabled); saveState(); });
}
function ensureAudioGraph() {
  if (audioContext) return true;
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return false;
    audioContext = new Context();
    mediaSource = audioContext.createMediaElementSource(audio);
    let previous = mediaSource;
    equalizerNodes = EQ_BANDS.map(frequency => {
      const filter = audioContext.createBiquadFilter();
      filter.type = frequency <= 62 ? 'lowshelf' : frequency >= 8000 ? 'highshelf' : 'peaking';
      filter.frequency.value = frequency;
      filter.Q.value = frequency <= 62 || frequency >= 8000 ? 0.707 : 1.1;
      previous.connect(filter); previous = filter; return filter;
    });
    analyserNode = audioContext.createAnalyser(); analyserNode.fftSize = 1024; previous.connect(analyserNode);
    replayGainNode = audioContext.createGain(); analyserNode.connect(replayGainNode); replayGainNode.connect(audioContext.destination);
    applyAllEqBands();
    return true;
  } catch (error) {
    console.warn('EQ unavailable', error);
    if (mediaSource && audioContext) { try { mediaSource.connect(audioContext.destination); } catch { /* already connected */ } }
    return false;
  }
}
function applyReplayGain(track) {
  if (!replayGainNode || !audioContext) return;
  let gainDb = appState?.normalizeAudio ? Number(track?.replayGainDb ?? track?.albumGainDb ?? 0) : 0;
  if (!Number.isFinite(gainDb)) gainDb = 0;
  let linear = Math.pow(10, Math.max(-18, Math.min(12, gainDb)) / 20);
  const peak = Number(track?.replayGainPeak || 0);
  if (peak > 0) linear = Math.min(linear, 0.98 / peak);
  replayGainNode.gain.setTargetAtTime(Math.max(0.05, Math.min(4, linear)), audioContext.currentTime, .12);
}
function applyAllEqBands() {
  if (!ensureAudioGraph()) return;
  equalizerNodes.forEach((node,index)=>node.gain.setTargetAtTime(eqEnabled?eqValues[index]:0,audioContext.currentTime,.05));
  if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
}
function setEqBand(index, db) {
  eqValues[index] = Math.max(-12,Math.min(12,Number(db)||0));
  if (!ensureAudioGraph()) return;
  const filter = equalizerNodes[index];
  if (filter) filter.gain.setTargetAtTime(eqEnabled ? eqValues[index] : 0, audioContext.currentTime, .04);
  if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
  appState.equalizer=[...eqValues];
  clearTimeout(eqSaveTimer); eqSaveTimer=setTimeout(()=>saveState(),350);
}
function setEqEnabled(enabled) {
  eqEnabled = Boolean(enabled); appState.equalizerEnabled=eqEnabled;
  if (!ensureAudioGraph()) { toast('Equalizer is not supported for this audio stream.'); return; }
  applyAllEqBands();
}

async function fetchLyrics() {
  if (!currentTrack) return;
  const requestId = ++lyricsRequestId;
  const targetTrack = currentTrack;
  lyricTrackId = targetTrack.id;
  lyricEntries = [];
  lyricPlainText = '';
  isFetchingLyrics = true;
  if (currentView === 'lyrics') renderContent();
  try {
    const data = targetTrack.lyricsText?.trim() ? { lyrics: targetTrack.lyricsText, provider: 'Embedded / sidecar' } : await window.mochy.lookupLyrics(targetTrack);
    if (requestId !== lyricsRequestId || currentTrack?.id !== targetTrack.id) return;
    const lyrics = String(data?.lyrics || '');
    lyricProviderName = data?.provider || 'Online provider';
    lyricEntries = parseLrc(lyrics);
    if (!lyricEntries.length) lyricPlainText = lyrics.replace(/\[(?:\d{1,2}:)?\d{1,2}:\d{2}(?:\.\d+)?\]|<(?:\d{1,2}:)?\d{1,2}:\d{2}(?:\.\d+)?\s*>/g, '').replace(/\{(?:bg|agent:[^}]+)\}/g, '').trim();
    if (!lyricEntries.length && !lyricPlainText) throw new Error('The lyrics provider returned empty content.');
    toast(`Lyrics loaded · ${data.provider || 'online provider'}`);
  } catch (error) {
    if (requestId !== lyricsRequestId || currentTrack?.id !== targetTrack.id) return;
    lyricPlainText = '';
    toast(error.message || 'Lyrics lookup failed.');
  } finally {
    if (requestId === lyricsRequestId) {
      isFetchingLyrics = false;
      if (currentView === 'lyrics' && currentTrack?.id === targetTrack.id) renderContent();
    }
  }
}

function parseLrc(text) {
  const entries = [];
  for (const line of String(text).split(/\r?\n/)) {
    const matches = [...line.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
    const lyric = line.replace(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g, '').replace(/<(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?>/g, '').replace(/\{(?:bg|agent:[^}]+)\}/g, '').trim();
    if (!lyric || !matches.length) continue;
    for (const match of matches) {
      const fraction = Number(`0.${match[3] || '0'}`);
      entries.push({ time: Number(match[1]) * 60 + Number(match[2]) + fraction, text: lyric });
    }
  }
  return entries.sort((a,b) => a.time - b.time);
}
function updateLyricsHighlight() {
  if (!lyricEntries.length || currentView !== 'lyrics') return;
  const time = (audio.currentTime || 0) + Number(appState?.lyricsOffset || 0);
  let active = -1;
  for (let i = 0; i < lyricEntries.length; i++) {
    if (lyricEntries[i].time <= time) active = i; else break;
  }
  document.querySelectorAll('[data-lyric-index]').forEach(node => {
    const index = Number(node.dataset.lyricIndex);
    node.classList.toggle('active', index === active);
    if (index === active) node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}

async function importM3u() {
  try {
    const result = await window.mochy.openM3u();
    if (!result) return;
    const fresh = result.tracks.filter(track => !library.some(item => item.id === track.id));
    appState.importedFiles.push(...fresh.map(track => track.filePath));
    const id = `playlist-${Date.now()}`;
    appState.playlists.push({ id, name: result.name || 'Imported playlist', tracks: result.tracks.map(t => t.id) });
    await saveState();
    library.push(...fresh);
    toast(`Imported playlist · ${result.tracks.length} tracks`);
    setView('playlist', id);
  } catch (error) { toast(error.message || 'Could not import playlist.'); }
}
async function exportBackup() {
  const path = await window.mochy.exportBackup(appState);
  if (path) toast('Backup exported successfully.');
}
async function importBackup() {
  const restored = await window.mochy.importBackup();
  if (!restored) return;
  appState = normalizeState(restored);
  await saveState();
  await rescanLibrary(false);
  setView('home');
  toast('Backup restored.');
}

function lastFmCredentials() {
  return {
    apiKey: String(appState?.lastFmApiKey || '').trim(),
    sharedSecret: String(appState?.lastFmSharedSecret || '').trim(),
    sessionKey: String(appState?.lastFmSessionKey || '').trim()
  };
}
async function startLastFmAuth() {
  const credentials = lastFmCredentials();
  if (!credentials.apiKey || !credentials.sharedSecret) {
    toast('Enter your Last.fm API key and shared secret in Settings first.');
    return;
  }
  if (pendingLastFmToken) {
    const session = await window.mochy.lastFmFinishAuth({ ...credentials, token: pendingLastFmToken });
    appState.lastFmSessionKey = session.sessionKey;
    appState.lastFmUsername = session.username;
    pendingLastFmToken = null;
    await saveState();
    renderContent();
    toast(`Last.fm connected as ${session.username}.`);
    return;
  }
  const result = await window.mochy.lastFmBeginAuth(credentials);
  pendingLastFmToken = result?.token || null;
  renderContent();
  toast('Last.fm browser opened. Approve Mochy there, return here, then click “I approved — finish”.');
}
async function updateLastFmNowPlaying(track) {
  const credentials = lastFmCredentials();
  if (!credentials.apiKey || !credentials.sharedSecret || !credentials.sessionKey) return;
  try {
    await window.mochy.lastFmNowPlaying({ ...credentials, track });
  } catch (error) { console.warn('[Mochy] Last.fm Now Playing failed:', error?.message || error); }
}
async function sendLastFmScrobble(track, timestamp) {
  const credentials = lastFmCredentials();
  if (!credentials.apiKey || !credentials.sharedSecret || !credentials.sessionKey || !track || Number(track.duration) <= 30) return;
  try {
    await window.mochy.lastFmScrobble({ ...credentials, track, timestamp });
    toast('Track scrobbled to Last.fm.');
  } catch (error) { console.warn('[Mochy] Last.fm scrobble failed:', error?.message || error); }
}
function handlePlaybackFailure(track, message) {
  toast(message);
  if (appState?.autoSkipNextOnError && queue.length > 1 && track && currentTrack?.id === track.id) {
    clearTimeout(autoSkipErrorTimer);
    autoSkipErrorTimer=setTimeout(()=>{ if(currentTrack?.id===track.id && !audio.paused) playNext(); else if(currentTrack?.id===track.id) playNext(); }, 1400);
  }
}
function updateListeningAccounting() {
  if (audio.paused || !currentTrack) { lastPlaybackTick = null; return; }
  const now = Date.now();
  if (lastPlaybackTick !== null) {
    const delta = Math.max(0, Math.min(3, (now - lastPlaybackTick) / 1000));
    currentTrackPlayedSeconds += delta;
    if (!appState.pauseListenHistory) appState.listeningMinutes = Number(appState.listeningMinutes || 0) + delta / 60;
    if (now - lastStatsSaveAt >= 30000) { lastStatsSaveAt = now; saveState(); }
  }
  lastPlaybackTick = now;
  const duration = Number(currentTrack.duration || audio.duration || 0);
  const threshold = Math.min(duration / 2, 240);
  if (duration > 30 && threshold > 0 && currentTrackPlayedSeconds >= threshold && scrobbledTrackId !== currentTrack.id) {
    scrobbledTrackId = currentTrack.id;
    void sendLastFmScrobble(currentTrack, currentTrackStartedAt || Math.floor(Date.now() / 1000));
  }
}
function normalizeForMatch(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}
function tokenScore(a, b) {
  const left = new Set(normalizeForMatch(a).split(/\s+/).filter(Boolean));
  const right = new Set(normalizeForMatch(b).split(/\s+/).filter(Boolean));
  if (!left.size || !right.size) return 0;
  let common = 0;
  for (const token of left) if (right.has(token)) common++;
  return common / new Set([...left, ...right]).size;
}
function catalogueMatchScore(candidate, item) {
  const titleA = normalizeForMatch(candidate.title), titleB = normalizeForMatch(item.title);
  const title = titleA === titleB ? 1 : (titleA.includes(titleB) || titleB.includes(titleA) ? 0.8 : tokenScore(titleA, titleB));
  const artistA = normalizeForMatch(candidate.artist), artistB = normalizeForMatch(item.artist);
  const artist = artistA === artistB ? 1 : (artistA.includes(artistB) || artistB.includes(artistA) ? 0.8 : tokenScore(artistA, artistB));
  return title * 0.72 + artist * 0.28;
}
async function resolveRowsToYouTubePlaylist(items, name, sourceName) {
  const input = (items || []).slice(0, 500);
  const resolved = new Array(input.length).fill(null);
  let cursor = 0, completed = 0;
  async function worker() {
    while (cursor < input.length) {
      const index = cursor++;
      const item = input[index];
      try {
        const matches = await window.mochy.searchYouTubeMusic(`${item.title} ${item.artist}`);
        const ranked = (matches || []).map(track => ({ track, score: catalogueMatchScore(track, item) })).sort((a,b)=>b.score-a.score);
        if (ranked[0] && ranked[0].score >= 0.48) resolved[index] = ranked[0].track;
      } catch (error) { console.warn('Playlist match failed:', item.title, error?.message || error); }
      completed++;
      if (completed % 10 === 0 || completed === input.length) toast(`Matching ${sourceName} playlist · ${completed}/${input.length}`);
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, input.length) }, worker));
  const tracks = resolved.filter(Boolean);
  if (!tracks.length) { toast('No tracks could be matched to YouTube Music.'); return; }
  rememberRemoteTracks(tracks);
  const id = `playlist-import-${Date.now()}`;
  appState.playlists.push({ id, name: String(name || `${sourceName} import`).slice(0, 80), tracks: tracks.map(track => track.id) });
  appState.playlistMeta[id] = { source: sourceName, description: `${tracks.length} of ${input.length} tracks matched from ${sourceName}` };
  await saveState();
  setView('playlist', id);
  toast(`Imported ${tracks.length}/${input.length} tracks from ${sourceName}.`);
}

async function importPublicPlaylistLink() {
  const link=prompt('Paste a public Spotify, Apple Music, Deezer or YouTube Music playlist/album link:');
  if(!link?.trim())return;
  const result=await window.mochy.importPublicPlaylistLink(link.trim());
  for(const warning of result.warnings||[])toast(warning);
  if(Array.isArray(result.tracks)&&result.tracks.length){
    rememberRemoteTracks(result.tracks);
    const id=`playlist-link-${Date.now()}`;
    appState.playlists.push({id,name:String(result.name||'Imported playlist').slice(0,80),tracks:result.tracks.map(track=>track.id)});
    appState.playlistMeta[id]={source:result.provider||'YouTube Music',description:`${result.tracks.length} tracks imported from ${result.provider||'YouTube Music'} link`,cover:result.cover||''};
    await saveState();setView('playlist',id);toast(`Imported ${result.tracks.length} tracks from ${result.provider||'YouTube Music'}.`);return;
  }
  await resolveRowsToYouTubePlaylist(result.items||[],result.name,result.provider||'Music link');
  const created=appState.playlists.at(-1);
  if(created&&result.cover){appState.playlistMeta[created.id]={...(appState.playlistMeta[created.id]||{}),cover:result.cover,source:result.provider||'Music link'};await saveState();}
}

async function importProviderCsv() {
  const result = await window.mochy.openPlaylistCsv();
  if (!result) return;
  await resolveRowsToYouTubePlaylist(result.items, result.name, 'Spotify / Apple Music / TIDAL CSV');
}
async function importLastFmRecent() {
  const credentials = lastFmCredentials();
  const username = String(appState.lastFmUsername || '').trim();
  if (!credentials.apiKey || !username) { toast('Enter your Last.fm API key and username in Settings first.'); return; }
  const recent = await window.mochy.lastFmRecentTracks({ apiKey: credentials.apiKey, username, limit: 100 });
  const items = recent.filter(track => track.title && track.artist && !track.nowPlaying).map(track => ({ title: track.title, artist: track.artist, album: track.album }));
  if (!items.length) { toast('No recent Last.fm tracks were returned.'); return; }
  await resolveRowsToYouTubePlaylist(items, `${username} · Last.fm recent`, 'Last.fm');
}
async function editTrackTags(track) {
  const current = { title:track.title||'', artist:track.artist||'', album:track.album||'', genre:track.genre||'', year:track.year||'' };
  const title = prompt('Title', current.title); if (title === null) return;
  const artist = prompt('Artist', current.artist); if (artist === null) return;
  const album = prompt('Album', current.album); if (album === null) return;
  const genre = prompt('Genre', current.genre); if (genre === null) return;
  const yearText = prompt('Year', String(current.year)); if (yearText === null) return;
  const edit = { title:String(title).trim().slice(0,200), artist:String(artist).trim().slice(0,200), album:String(album).trim().slice(0,200), genre:String(genre).trim().slice(0,100), year:Math.max(0,Math.min(9999,Number(yearText)||0)) };
  if (track.filePath) {
    const result = await window.mochy.writeTrackTags({ filePath:track.filePath, tags:edit });
    toast(`Audio tags written to file · backup saved · ${result.format}`);
  } else toast('Online track metadata is saved only in your Mochy library.');
  appState.trackEdits = appState.trackEdits || {};
  appState.trackEdits[track.id] = edit;
  library = library.map(item => item.id === track.id ? { ...item, ...edit } : item);
  appState.remoteTracks = appState.remoteTracks.map(item => item.id === track.id ? { ...item, ...edit } : item);
  if (currentTrack?.id === track.id) currentTrack = { ...currentTrack, ...edit };
  await saveState();
  closeModal();
  renderContent();
  updateCurrentUI();
}

async function handleAction(actionNode) {
  const action = actionNode.dataset.action;
  const id = actionNode.dataset.track ? decodeURIComponent(actionNode.dataset.track) : null;
  const source = actionNode.dataset.source || 'library';
  switch (action) {
    case 'library-tab': libraryTab = actionNode.dataset.tab || 'songs'; renderContent(); break;
    case 'open-album': selectedAlbumKey = decodeURIComponent(actionNode.dataset.group||''); setView('album-detail'); break;
    case 'open-artist': selectedArtistName = decodeURIComponent(actionNode.dataset.group||''); setView('artist-detail'); break;
    case 'open-genre': selectedGenreName=decodeURIComponent(actionNode.dataset.genre||''); setView('genre-detail'); break;
    case 'play-all-detail': { const tracks = currentView==='album-detail' ? library.filter(t => (t.album+'\u0000'+(t.artist||''))===selectedAlbumKey) : currentView==='genre-detail' ? sourceList('genre-detail') : library.filter(t=>t.artist===selectedArtistName); if(tracks.length){queue=tracks;queueIndex=0;await loadQueueTrack(0);} break; }
    case 'toggle-artist-favorite': { const name=selectedArtistName; appState.artistFavourites=appState.artistFavourites.includes(name)?appState.artistFavourites.filter(v=>v!==name):[...appState.artistFavourites,name]; await saveState(); renderContent(); break; }
    case 'toggle-album-favorite': { const key=selectedAlbumKey; appState.albumFavourites=appState.albumFavourites.includes(key)?appState.albumFavourites.filter(v=>v!==key):[...appState.albumFavourites,key]; await saveState(); renderContent(); break; }
    case 'open-history': setView('history'); break;
    case 'open-player': renderFullPlayer(); break;
    case 'open-queue': setView('queue'); break;
    case 'select-smart': selectedAutoPlaylist=actionNode.dataset.smart||'recent'; renderContent(); break;
    case 'play-history-all': { const list=sourceList('history');if(list.length){queue=list;queueIndex=0;await loadQueueTrack(0);}break; }
    case 'play-queue-index': { const index=Number(actionNode.dataset.index);if(Number.isInteger(index)&&index>=0&&index<queue.length)await loadQueueTrack(index);break; }
    case 'remove-queue': {const index=Number(actionNode.dataset.index);if(Number.isInteger(index)&&index>=0&&index<queue.length){queue.splice(index,1);if(index<queueIndex)queueIndex--;else if(index===queueIndex){if(queue.length)await loadQueueTrack(Math.min(index,queue.length-1));else{audio.pause();currentTrack=null;queueIndex=-1;}}await saveState();renderContent();}break;}
    case 'clear-queue': queue=[];queueIndex=-1;audio.pause();currentTrack=null;await saveState();updateCurrentUI();renderContent();break;
    case 'shuffle-queue': {const current=queue[queueIndex];const rest=queue.filter((_,i)=>i!==queueIndex).sort(()=>Math.random()-.5);queue=current?[current,...rest]:rest;queueIndex=current?0:-1;await saveState();renderContent();break;}
    case 'play-from-history': { const id2=actionNode.dataset.track?decodeURIComponent(actionNode.dataset.track):null; if(id2) await playTrack(id2,'history'); break; }
    case 'create-auto-playlist': { selectedAutoPlaylist=actionNode.dataset.smart||'recent'; setView('auto-playlists'); break; }
    case 'play-smart': { const list=smartPlaylistTracks(actionNode.dataset.smart||selectedAutoPlaylist); if(list.length){queue=list;queueIndex=0;await loadQueueTrack(0);} break; }
    case 'playlist-cover': { const p=appState.playlists.find(v=>v.id===actionNode.dataset.playlist);if(!p)break;const image=await window.mochy.chooseProfileImage();if(image){appState.playlistMeta[p.id]={...(appState.playlistMeta[p.id]||{}),cover:image};await saveState();renderContent();toast('Playlist cover updated.');}break;}
    case 'edit-playlist': { const p=appState.playlists.find(v=>v.id===actionNode.dataset.playlist); if(!p)break; const meta=appState.playlistMeta[p.id]||{}; const name=prompt('Playlist name',p.name); if(name===null)break; const description=prompt('Playlist description',meta.description||'')??meta.description??''; p.name=String(name).trim().slice(0,80)||p.name; appState.playlistMeta[p.id]={...meta,description:String(description).slice(0,500)}; await saveState(); renderContent(); break; }
    case 'export-playlist': { const p=appState.playlists.find(v=>v.id===actionNode.dataset.playlist); if(!p)break; const tracks=(p.tracks||[]).map(id=>getTrack(id)).filter(Boolean); const path=await window.mochy.saveM3u({name:p.name,tracks}); if(path)toast('Playlist exported.'); break; }
    case 'move-track-up': case 'move-track-down': case 'remove-from-playlist': { const p=appState.playlists.find(v=>v.id===actionNode.dataset.playlist); if(!p)break; const ix=p.tracks.indexOf(id); if(ix<0)break; if(action==='remove-from-playlist')p.tracks.splice(ix,1); else { const to=action==='move-track-up'?ix-1:ix+1; if(to>=0&&to<p.tracks.length)[p.tracks[ix],p.tracks[to]]=[p.tracks[to],p.tracks[ix]]; } await saveState(); renderContent(); break; }
    case 'track-details': { const t=getTrack(id); if(!t)break; showTrackDetails(t); break; }
    case 'load-lyrics': { const item=await window.mochy.openLyrics(); if(!item)break; lyricTrackId=currentTrack?.id||'manual'; lyricProviderName='Local file'; const parsed=parseLrc(item.text); lyricEntries=parsed; lyricPlainText=parsed.length?'':item.text; renderContent(); toast('Local lyrics loaded.'); break; }
    case 'save-lyrics': { if(!lyricEntries.length&&!lyricPlainText){toast('No lyrics to save.');break;} const text=lyricEntries.length?lyricEntries.map(e=>`[${String(Math.floor(e.time/60)).padStart(2,'0')}:${(e.time%60).toFixed(2).padStart(5,'0')}]${e.text}`).join('\n'):lyricPlainText; const path=await window.mochy.saveLyrics({name:currentTrack?.title||'Mochy-Lyrics',text}); if(path)toast('Lyrics saved.'); break; }
    case 'lyrics-offset-minus': appState.lyricsOffset=Math.max(-10,Number((Number(appState.lyricsOffset||0)-.1).toFixed(2))); await saveState(); renderContent(); updateLyricsHighlight(); break;
    case 'lyrics-offset-plus': appState.lyricsOffset=Math.min(10,Number((Number(appState.lyricsOffset||0)+.1).toFixed(2))); await saveState(); renderContent(); updateLyricsHighlight(); break;
    case 'lyrics-customize': { const size=prompt('Lyrics size (75–150%)',String(Math.round(Number(appState.lyricsScale||1)*100))); if(size!==null){appState.lyricsScale=Math.min(1.5,Math.max(.75,Number(size)/100||1));await saveState();renderContent();} break; }
    case 'share-lyrics': { const text=lyricEntries.length?lyricEntries.map(e=>e.text).join('\n'):lyricPlainText; if(!text){toast('No lyrics to copy.');break;} try{await navigator.clipboard.writeText(`${currentTrack?.title||''} — ${currentTrack?.artist||''}\n\n${text}`);toast('Lyrics copied.');}catch{toast('Clipboard access is unavailable.');} break; }
    case 'audio-output': { await chooseAudioOutput(); break; }
    case 'sleep-timer': { configureSleepTimer(); break; }
    case 'lastfm-auth': await startLastFmAuth(); break;
    case 'lastfm-import-recent': await importLastFmRecent(); break;
    case 'import-provider-csv': await importProviderCsv(); break;
    case 'import-public-link': await importPublicPlaylistLink(); break;
    case 'edit-track-tags': { const track=getTrack(id); if(track)editTrackTags(track); break; }
    case 'edit-lyrics': { const existing=lyricEntries.length?lyricEntries.map(e=>`[${String(Math.floor(e.time/60)).padStart(2,'0')}:${(e.time%60).toFixed(2).padStart(5,'0')}]${e.text}`).join('\n'):lyricPlainText; const edited=prompt('Edit lyrics (LRC timestamps are supported)',existing||''); if(edited!==null){const parsed=parseLrc(edited);lyricEntries=parsed;lyricPlainText=parsed.length?'':edited;lyricProviderName='Edited locally';renderContent();} break; }
    case 'save-lyrics-sidecar': { if(!currentTrack?.filePath){toast('This track is not a local file.');break;} const text=lyricEntries.length?lyricEntries.map(e=>`[${String(Math.floor(e.time/60)).padStart(2,'0')}:${(e.time%60).toFixed(2).padStart(5,'0')}]${e.text}`).join('\n'):lyricPlainText; if(!text){toast('No lyrics to save.');break;} const sidecar=await window.mochy.saveLyricsBesideTrack({filePath:currentTrack.filePath,text}); toast(sidecar?'LRC saved beside the audio file.':'Could not save LRC.'); break; }
    case 'clear-history': if(confirm('Clear Mochy listening history and statistics?')){appState.history=[];appState.playEvents=[];appState.playCounts={};appState.listeningMinutes=0;await saveState();renderContent();toast('Listening history cleared.');} break;
    case 'clear-search-history': if(confirm('Clear saved online search terms?')){appState.recentSearches=[];await saveState();renderContent();toast('Search history cleared.');} break;
    case 'search-history': onlineQuery=String(actionNode.dataset.query||''); onlineKind='song'; setView('discover'); await searchOnline(); break;
    case 'open-profile': setView('profile'); break;
    case 'save-profile': appState.username=String(document.getElementById('profile-name')?.value||'').trim().slice(0,80); await saveState(); toast('Profile saved.'); renderContent(); break;
    case 'choose-profile-image': { const image=await window.mochy.chooseProfileImage(); if(image){appState.profileImage=image;await saveState();renderContent();} break; }
    case 'lyrics-open-from-track': setView('lyrics'); if(lyricTrackId!==currentTrack?.id)fetchLyrics(); break;
    case 'retry': await boot(); break;
    case 'add-folder': await addMusicFolder(); break;
    case 'add-files': await addMusicFiles(); break;
    case 'search-online': await searchOnline(); break;
    case 'open-online-catalog': { const item=remoteCatalogResults.find(v=>String(v.id)===String(actionNode.dataset.id)); if(!item)break; if(actionNode.dataset.kind==='playlist'){const result=await window.mochy.loadYouTubeMusicPlaylist(item.id);if(result.tracks?.length){rememberRemoteTracks(result.tracks);const id=`playlist-online-${Date.now()}`;appState.playlists.push({id,name:result.name||item.title,tracks:result.tracks.map(t=>t.id)});await saveState();setView('playlist',id);}else toast('No tracks in that playlist.');} else if(actionNode.dataset.kind==='album'){const result=await window.mochy.loadYouTubeAlbum(item.id);remoteResults=result.tracks||[];rememberRemoteTracks(remoteResults);onlineQuery=result.title||item.title;remoteCatalogResults=[];renderContent();} else if(actionNode.dataset.kind==='artist'){const result=await window.mochy.loadYouTubeArtist(item.id);remoteResults=result.tracks||[];rememberRemoteTracks(remoteResults);remoteArtistBio=result.description||'';remoteArtistName=result.name||item.title;remoteArtistAlbums=result.albums||[];remoteArtistSubscribers=result.subscriberCount||'';remoteArtistMonthlyListeners=result.monthlyListenerCount||'';onlineQuery=result.name||item.title;remoteCatalogResults=[];renderContent();} else if(item.url) await window.mochy.openExternal(item.url); break; }
    case 'refresh-online-home': remoteResults = []; await loadOnlineHome(true); break;
    case 'play-all-online': { const list = sourceList('online'); if (list.length) { queue = list; queueIndex = 0; await loadQueueTrack(0); } break; }
    case 'import-youtube-playlist': await importYouTubePlaylist(); break;
    case 'rescan': await rescanLibrary(true); break;
    case 'play': await playTrack(id, source); break;
    case 'play-toggle': togglePlayback(); break;
    case 'previous': playPrevious(); break;
    case 'next': playNext(); break;
    case 'shuffle': appState.shuffle = !appState.shuffle; await saveState(); renderMiniPlayer(); toast(appState.shuffle ? 'Shuffle on' : 'Shuffle off'); break;
    case 'repeat': appState.repeatMode = appState.repeatMode === 'off' ? 'all' : appState.repeatMode === 'all' ? 'one' : 'off'; await saveState(); renderMiniPlayer(); toast(`Repeat ${appState.repeatMode}`); break;
    case 'like': toggleLike(id); break;
    case 'add-queue': addToQueue(id); break;
    case 'add-playlist': addTrackToPlaylist(id); break;
    case 'create-playlist': createPlaylist(); break;
    case 'open-playlist': setView('playlist', actionNode.dataset.playlist); break;
    case 'play-playlist': {
      const playlist = appState.playlists.find(p => p.id === actionNode.dataset.playlist);
      const tracks = filterVisibleTracks((playlist?.tracks || []).map(item => getTrack(item)).filter(Boolean));
      if (tracks.length) { queue = appState.shufflePlaylistFirst ? tracks.slice().sort(()=>Math.random()-.5) : tracks; queueIndex = 0; await loadQueueTrack(0); }
      break;
    }
    case 'delete-playlist': {
      const idToDelete = actionNode.dataset.playlist;
      const p = appState.playlists.find(item => item.id === idToDelete);
      if (p && confirm(`Delete playlist “${p.name}”? This does not delete any audio files.`)) {
        appState.playlists = appState.playlists.filter(item => item.id !== idToDelete);
        await saveState(); setView('playlists'); toast('Playlist deleted.');
      }
      break;
    }
    case 'play-all-library': if (library.length) { queue = [...library]; queueIndex = 0; await loadQueueTrack(0); } break;
    case 'play-all-liked': { const list = sourceList('liked'); if (list.length) { queue = list; queueIndex = 0; await loadQueueTrack(0); } break; }
    case 'play-all-search': { const list = filterLibrary(searchTerm); if (list.length) { queue = list; queueIndex = 0; await loadQueueTrack(0); } break; }
    case 'go-library': setView('library'); break;
    case 'import-m3u': await importM3u(); break;
    case 'export-backup': await exportBackup(); break;
    case 'import-backup': await importBackup(); break;
    case 'equalizer': showEqualizer(); break;
    case 'open-player': renderFullPlayer(); break;
    case 'sleep-timer': configureSleepTimer(); break;
    case 'fetch-lyrics': await fetchLyrics(); break;
    case 'open-lyrics':
      if (!currentTrack) { toast('Start playing a track first.'); break; }
      setView('lyrics');
      if (lyricTrackId !== currentTrack.id || (!lyricEntries.length && !lyricPlainText)) await fetchLyrics();
      break;
    case 'remove-folder': {
      const folder = decodeURIComponent(actionNode.dataset.folder || '');
      appState.musicFolders = appState.musicFolders.filter(item => item !== folder);
      await saveState(); await rescanLibrary(true); renderContent(); break;
    }
    case 'license': await window.mochy.openExternal('https://www.gnu.org/licenses/gpl-3.0.html'); break;
    case 'open-file-location': if (id) await window.mochy.showInFolder(id); break;
  }
}

// One delegated handler keeps the desktop UI responsive even as song rows are refreshed.
document.addEventListener('click', event => {
  const nav = event.target.closest('[data-nav]');
  if (nav) { setView(nav.dataset.nav); return; }
  const lyric = event.target.closest('[data-lyric-time]');
  if (lyric) { audio.currentTime=Math.min(audio.duration||999999,Math.max(0,Number(lyric.dataset.lyricTime))); return; }
  const action = event.target.closest('[data-action]');
  if (action) { safeCall(() => handleAction(action)); return; }
});

document.addEventListener('change', event => {
  const node = event.target;
  if (node.dataset.setting === 'theme') { appState.theme=node.checked?'light':'dark'; saveState(); applyTheme(); }
  else if (node.dataset.setting && node.type !== 'range') applySetting(node.dataset.setting,node.type==='checkbox'?node.checked:node.value,node.type==='checkbox');
  if (node.dataset.lyricTime) audio.currentTime=Math.min(audio.duration||999999,Math.max(0,Number(node.dataset.lyricTime)));
  if (node.dataset.onlineKind) { onlineKind=node.value; onlineCatalogResults=[]; }
});

document.addEventListener('input', event => {
  const node = event.target;
  if (node.id === 'global-search') {
    searchTerm = node.value;
    if (currentView !== 'search') {
      currentView = 'search';
      const pageTitle = document.querySelector('.topbar-title');
      if (pageTitle) pageTitle.textContent = 'Search';
      document.querySelectorAll('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.nav === 'search'));
    }
    const content = document.getElementById('content');
    if (content && !document.getElementById('search-results')) renderContent();
    const pageInput = document.getElementById('page-search');
    if (pageInput && pageInput.value !== searchTerm) pageInput.value = searchTerm;
    const results = document.getElementById('search-results');
    if (results) results.innerHTML = searchResults(filterLibrary(searchTerm));
  }
  if (node.id === 'seek-range') {
    if (Number.isFinite(audio.duration) && audio.duration > 0) audio.currentTime = Number(node.value);
  }
  if (node.dataset.setting === 'volume') { const value=Math.min(1,Math.max(0,Number(node.value))); audio.volume=value; appState.volume=value; handleMuteVolumeChange(); }
  if (node.dataset.setting && node.dataset.setting !== 'volume' && node.type === 'range') applySetting(node.dataset.setting,node.value,false,false);
});

audio.addEventListener('timeupdate', () => {
  applyTimeBasedPlaybackFeatures();
  updateListeningAccounting();
  const seek = document.getElementById('seek-range');
  if (seek && !seek.matches(':active')) seek.value = String(audio.currentTime || 0);
  const current = document.getElementById('current-time');
  const total = document.getElementById('total-time');
  if (current) current.textContent = fmtTime(audio.currentTime);
  if (total) total.textContent = fmtTime(audio.duration || currentTrack?.duration || 0);
  updateLyricsHighlight();
});
audio.addEventListener('loadedmetadata', () => {
  const seek = document.getElementById('seek-range');
  if (seek) seek.max = String(Math.max(1, audio.duration || 1));
  const total = document.getElementById('total-time');
  if (total) total.textContent = fmtTime(audio.duration);
});
audio.addEventListener('play', () => { lastPlaybackTick=Date.now(); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'; updateCurrentUI(); });
audio.addEventListener('pause', () => { lastPlaybackTick=null; if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'; updateCurrentUI(); });
audio.addEventListener('volumechange', handleMuteVolumeChange);
audio.addEventListener('ended', () => {
  if (transitionFadeStarted) return;
  if (appState.repeatMode === 'one') { audio.currentTime=0; audio.play().catch(()=>{}); }
  else playNext();
});
audio.addEventListener('error', () => { if (currentTrack && audio.currentSrc) handlePlaybackFailure(currentTrack, 'The audio file could not be decoded. Check its format.'); });

document.addEventListener('keydown', event => {
  const target = event.target;
  const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
  if (event.code === 'Space' && !typing) { event.preventDefault(); togglePlayback(); }
  if (event.code === 'ArrowRight' && !typing && currentTrack && Number.isFinite(audio.duration)) audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
  if (!typing && event.key.toLowerCase()==='l' && currentTrack) { setView('lyrics'); if(lyricTrackId!==currentTrack.id)fetchLyrics(); }
  if (!typing && event.key.toLowerCase()==='q') setView('queue');
  if (!typing && event.key.toLowerCase()==='n') playNext();
  if (!typing && event.key.toLowerCase()==='p') playPrevious();
  if (!typing && event.key.toLowerCase()==='m') setMutedState(!audio.muted);
  if (event.code === 'ArrowLeft' && !typing && currentTrack) audio.currentTime = Math.max(0, audio.currentTime - 5);
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
    event.preventDefault(); setView('search'); document.getElementById('page-search')?.focus();
  }
  if (event.key === 'Escape') closeModal();
});

// Native Windows media keys keep working even when Mochy is not the foreground window.
window.mochy.onMediaCommand?.(command => {
  if (command === 'toggle') togglePlayback();
  else if (command === 'next') playNext();
  else if (command === 'previous') playPrevious();
  else if (command === 'stop') { audio.pause(); audio.currentTime = 0; }
});

// If a M3U import added files outside the current folders, include them on the next startup scan.
window.addEventListener('beforeunload', () => { if (appState) window.mochy.saveState(appState); });

boot();
