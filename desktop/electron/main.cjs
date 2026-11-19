'use strict';

const { app, BrowserWindow, dialog, ipcMain, shell, nativeTheme, safeStorage, globalShortcut } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const youtubeMusic = require('./youtube-music.cjs');
const { lookupLyrics } = require('./lyrics.cjs');
const lastFm = require('./lastfm.cjs');
const { parsePlaylistCsv } = require('./playlist-import.cjs');
const { fetchPublicMusicLink } = require('./link-import.cjs');

const APP_NAME = 'Mochy Music';
const AUDIO_EXTENSIONS = new Set([
  '.mp3', '.m4a', '.mp4', '.aac', '.flac', '.wav', '.ogg', '.opus',
  '.wma', '.aiff', '.aif', '.ape', '.alac', '.wv'
]);
const MAX_TRACKS_PER_SCAN = 30000;
let mainWindow;
let metadataModulePromise;

app.setName(APP_NAME);

function stateFilePath() {
  return path.join(app.getPath('userData'), 'mochy-desktop-state.json');
}

function defaultState() {
  return {
    welcomeSeen: false,
    musicFolders: [],
    importedFiles: [],
    remoteTracks: [],
    liked: [],
    playlists: [],
    history: [],
    theme: 'dark',
    volume: 0.8,
    repeatMode: 'off',
    shuffle: false,
    playbackRate: 1,
    sleepTimerDeadline: null,
    playerStyle: 'mochy',
    accent: '#a7c8a5',
    pureBlack: false,
    librarySort: 'artist',
    libraryFilter: 'all',
    playCounts: {},
    playEvents: [],
    playlistMeta: {},
    trackEdits: {},
    artistFavourites: [],
    albumFavourites: [],
    queueTrackIds: [],
    queueIndex: -1,
    equalizer: [0,0,0,0,0,0,0,0,0,0],
    equalizerEnabled: false,
    lyricsOffset: 0,
    lyricsScale: 1,
    lyricsProviderOrder: ['SimpMusic','YouLyPlus','Better Lyrics','lrc.red','Paxsenix','KuGou','NetEase','Deezer','QQ Music','LRCLIB'],
    recentSearches: [],
    username: '',
    profileImage: '',
    listeningMinutes: 0,
    skipSilence: false,
    pauseListenHistory: false,
    pauseSearchHistory: false,
    autoSkipNextOnError: false,
    pauseOnMute: false,
    skipSilenceInstant: false,
    rememberShuffleAndRepeat: true,
    normalizeAudio: false,
    crossfadeSeconds: 0,
    autoPlay: false,
    hideExplicit: false,
    hideVideoSongs: false,
    offlineMode: false,
    contentLanguage: 'en',
    contentCountry: 'IN',
    playbackQuality: 'auto',
    autoPlaylists: true,
    visualizer: true,
    densityScale: 'native',
    gridItemSize: 'medium',
    defaultOpenTab: 'home',
    hidePlayerThumbnail: false,
    persistentQueue: true,
    shufflePlaylistFirst: false,
    showFormatBadge: true,
    showFormatSampleRate: false,
    showArtistDescription: true,
    showArtistSubscriberCount: true,
    showMonthlyListeners: true,
    lastFmSessionKey: '',
    lastFmUsername: '',
    lastFmApiKey: '',
    lastFmSharedSecret: ''
  };
}

async function readState() {
  try {
    const text = await fs.readFile(stateFilePath(), 'utf8');
    const stored = JSON.parse(text);
    if (stored.lastFmSharedSecretEncrypted && safeStorage.isEncryptionAvailable()) {
      try { stored.lastFmSharedSecret = safeStorage.decryptString(Buffer.from(stored.lastFmSharedSecretEncrypted, 'base64')); } catch { stored.lastFmSharedSecret = ''; }
    }
    delete stored.lastFmSharedSecretEncrypted;
    return { ...defaultState(), ...stored };
  } catch {
    return defaultState();
  }
}

async function writeState(_event, state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    throw new Error('Invalid application state.');
  }
  const clean = {
    ...defaultState(),
    welcomeSeen: Boolean(state.welcomeSeen),
    musicFolders: Array.isArray(state.musicFolders) ? state.musicFolders.filter(v => typeof v === 'string').slice(0, 200) : [],
    importedFiles: Array.isArray(state.importedFiles) ? state.importedFiles.filter(v => typeof v === 'string').slice(0, 10000) : [],
    remoteTracks: Array.isArray(state.remoteTracks) ? state.remoteTracks.filter(v => v && typeof v === 'object' && typeof v.id === 'string' && /^yt:[A-Za-z0-9_-]{6,20}$/.test(v.id)).slice(0, 500).map(v => ({ id: v.id, videoId: v.id.slice(3), provider: 'youtubeMusic', title: String(v.title || '').slice(0, 200), artist: String(v.artist || '').slice(0, 200), album: String(v.album || 'YouTube Music').slice(0, 200), duration: Math.max(0, Math.min(86400, Number(v.duration) || 0)), explicit: Boolean(v.explicit), videoSong: Boolean(v.videoSong), likelyShort: Boolean(v.likelyShort), musicVideoType: typeof v.musicVideoType === 'string' ? v.musicVideoType.slice(0,64) : null, artwork: typeof v.artwork === 'string' && /^https:\/\//i.test(v.artwork) ? v.artwork.slice(0, 2000) : null, codec: 'YouTube Music', extension: 'STREAM', sourceUrl: `https://music.youtube.com/watch?v=${encodeURIComponent(v.id.slice(3))}` })) : [],
    liked: Array.isArray(state.liked) ? state.liked.filter(v => typeof v === 'string').slice(0, 100000) : [],
    playlists: Array.isArray(state.playlists) ? state.playlists.slice(0, 500) : [],
    history: Array.isArray(state.history) ? state.history.filter(v => typeof v === 'string').slice(0, 1000) : [],
    theme: state.theme === 'light' ? 'light' : 'dark',
    volume: Number.isFinite(Number(state.volume)) ? Math.min(1, Math.max(0, Number(state.volume))) : 0.8,
    repeatMode: ['off', 'all', 'one'].includes(state.repeatMode) ? state.repeatMode : 'off',
    shuffle: Boolean(state.shuffle),
    playbackRate: Number.isFinite(Number(state.playbackRate)) ? Math.max(0.5, Math.min(2, Number(state.playbackRate))) : 1,
    sleepTimerDeadline: Number.isFinite(Number(state.sleepTimerDeadline)) && Number(state.sleepTimerDeadline) > Date.now() ? Number(state.sleepTimerDeadline) : null,
    playerStyle: ['mochy','ipod','bedside','studio'].includes(state.playerStyle) ? state.playerStyle : 'mochy',
    accent: typeof state.accent === 'string' && /^#[0-9a-f]{6}$/i.test(state.accent) ? state.accent : '#a7c8a5',
    pureBlack: Boolean(state.pureBlack),
    librarySort: ['artist','title','album','added','plays','duration'].includes(state.librarySort) ? state.librarySort : 'artist',
    libraryFilter: ['all','local','online'].includes(state.libraryFilter) ? state.libraryFilter : 'all',
    playCounts: state.playCounts && typeof state.playCounts === 'object' ? Object.fromEntries(Object.entries(state.playCounts).filter(([k,v]) => typeof k === 'string' && Number.isFinite(Number(v))).slice(0,100000).map(([k,v]) => [k, Math.max(0, Math.min(1000000, Number(v)))])) : {},
    playEvents: Array.isArray(state.playEvents) ? state.playEvents.filter(v => v && typeof v.id === 'string' && Number.isFinite(Number(v.at))).slice(-5000).map(v => ({ id: v.id.slice(0,500), at: Number(v.at), duration: Math.max(0, Math.min(86400, Number(v.duration)||0)) })) : [],
    playlistMeta: state.playlistMeta && typeof state.playlistMeta === 'object' ? state.playlistMeta : {},
    trackEdits: state.trackEdits && typeof state.trackEdits === 'object' ? Object.fromEntries(Object.entries(state.trackEdits).filter(([k,v]) => typeof k === 'string' && v && typeof v === 'object').slice(0,100000).map(([k,v]) => [k, { title:String(v.title||'').slice(0,200), artist:String(v.artist||'').slice(0,200), album:String(v.album||'').slice(0,200), genre:String(v.genre||'').slice(0,100), year:Math.max(0,Math.min(9999,Number(v.year)||0)) }])) : {},
    artistFavourites: Array.isArray(state.artistFavourites) ? state.artistFavourites.filter(v => typeof v === 'string').slice(0,10000) : [],
    albumFavourites: Array.isArray(state.albumFavourites) ? state.albumFavourites.filter(v => typeof v === 'string').slice(0,10000) : [],
    queueTrackIds: state.persistentQueue===false ? [] : (Array.isArray(state.queueTrackIds) ? state.queueTrackIds.filter(v=>typeof v==='string' && (v.startsWith('yt:') || v.length<1000)).slice(0,10000) : []),
    queueIndex: Number.isInteger(state.queueIndex) ? Math.max(-1,Math.min(9999,state.queueIndex)) : -1,
    equalizer: Array.isArray(state.equalizer) ? Array.from({length:10},(_,i)=>Math.max(-12,Math.min(12,Number(state.equalizer[i])||0))) : [0,0,0,0,0,0,0,0,0,0],
    equalizerEnabled: Boolean(state.equalizerEnabled),
    lyricsOffset: Number.isFinite(Number(state.lyricsOffset)) ? Math.max(-10, Math.min(10, Number(state.lyricsOffset))) : 0,
    lyricsScale: Number.isFinite(Number(state.lyricsScale)) ? Math.max(0.75, Math.min(1.5, Number(state.lyricsScale))) : 1,
    lyricsProviderOrder: Array.isArray(state.lyricsProviderOrder) ? state.lyricsProviderOrder.filter(v => typeof v === 'string').slice(0,20) : defaultState().lyricsProviderOrder,
    recentSearches: Array.isArray(state.recentSearches) ? state.recentSearches.filter(v => typeof v === 'string').slice(0,100) : [],
    username: String(state.username || '').slice(0,80),
    profileImage: typeof state.profileImage === 'string' && state.profileImage.startsWith('data:image/') && state.profileImage.length < 4_000_000 ? state.profileImage : '',
    listeningMinutes: Number.isFinite(Number(state.listeningMinutes)) ? Math.max(0, Math.min(1_000_000_000, Number(state.listeningMinutes))) : 0,
    skipSilence: Boolean(state.skipSilence),
    pauseListenHistory: Boolean(state.pauseListenHistory),
    pauseSearchHistory: Boolean(state.pauseSearchHistory),
    autoSkipNextOnError: Boolean(state.autoSkipNextOnError),
    pauseOnMute: Boolean(state.pauseOnMute),
    skipSilenceInstant: Boolean(state.skipSilenceInstant),
    rememberShuffleAndRepeat: state.rememberShuffleAndRepeat !== false,
    normalizeAudio: Boolean(state.normalizeAudio),
    crossfadeSeconds: Number.isFinite(Number(state.crossfadeSeconds)) ? Math.max(0, Math.min(12, Number(state.crossfadeSeconds))) : 0,
    autoPlay: Boolean(state.autoPlay),
    hideExplicit: Boolean(state.hideExplicit),
    hideVideoSongs: Boolean(state.hideVideoSongs),
    offlineMode: Boolean(state.offlineMode),
    contentLanguage: String(state.contentLanguage || 'en').slice(0,8),
    contentCountry: String(state.contentCountry || 'IN').slice(0,2),
    playbackQuality: ['auto','low','medium','high'].includes(state.playbackQuality) ? state.playbackQuality : 'auto',
    autoPlaylists: state.autoPlaylists !== false,
    visualizer: state.visualizer !== false,
    densityScale: ['native','compact','very-compact'].includes(state.densityScale) ? state.densityScale : 'native',
    gridItemSize: ['small','medium','large'].includes(state.gridItemSize) ? state.gridItemSize : 'medium',
    defaultOpenTab: ['home','library','discover','playlists','liked','albums','artists','history','stats'].includes(state.defaultOpenTab) ? state.defaultOpenTab : 'home',
    hidePlayerThumbnail: Boolean(state.hidePlayerThumbnail),
    persistentQueue: state.persistentQueue !== false,
    shufflePlaylistFirst: Boolean(state.shufflePlaylistFirst),
    showFormatBadge: state.showFormatBadge !== false,
    showFormatSampleRate: Boolean(state.showFormatSampleRate),
    showArtistDescription: state.showArtistDescription !== false,
    showArtistSubscriberCount: state.showArtistSubscriberCount !== false,
    showMonthlyListeners: state.showMonthlyListeners !== false,
    lastFmSessionKey: String(state.lastFmSessionKey || '').slice(0,500),
    lastFmUsername: String(state.lastFmUsername || '').slice(0,100),
    lastFmApiKey: String(state.lastFmApiKey || '').slice(0,200),
    lastFmSharedSecret: String(state.lastFmSharedSecret || '').slice(0,200)
  };
  const persisted = { ...clean };
  const sharedSecret = persisted.lastFmSharedSecret;
  delete persisted.lastFmSharedSecret;
  if (sharedSecret && safeStorage.isEncryptionAvailable()) {
    persisted.lastFmSharedSecretEncrypted = safeStorage.encryptString(sharedSecret).toString('base64');
  } else if (sharedSecret) {
    // This fallback is only used where the OS secure-storage facility is unavailable.
    persisted.lastFmSharedSecret = sharedSecret;
  }
  await fs.mkdir(path.dirname(stateFilePath()), { recursive: true });
  await fs.writeFile(stateFilePath(), JSON.stringify(persisted, null, 2), 'utf8');
  return true;
}

async function getMetadataModule() {
  if (!metadataModulePromise) metadataModulePromise = import('music-metadata');
  return metadataModulePromise;
}

function cleanText(value, fallback = '') {
  if (Array.isArray(value)) return value.filter(Boolean).join(', ') || fallback;
  if (value === null || value === undefined) return fallback;
  const text = String(value).trim();
  return text || fallback;
}

async function readTrack(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const stat = await fs.stat(filePath);
  let metadata = null;
  try {
    const mm = await getMetadataModule();
    metadata = await mm.parseFile(filePath, { duration: true, skipCovers: false });
  } catch {
    // Metadata parsing failures do not make a playable audio file disappear.
  }

  const common = metadata?.common || {};
  const format = metadata?.format || {};
  let artwork = null;
  const picture = Array.isArray(common.picture) ? common.picture[0] : null;
  if (picture?.data && picture.data.length <= 3 * 1024 * 1024) {
    const mime = picture.format || 'image/jpeg';
    artwork = `data:${mime};base64,${Buffer.from(picture.data).toString('base64')}`;
  }

  let lyricsText = '';
  const taggedLyrics = common.lyrics;
  if (typeof taggedLyrics === 'string') lyricsText = taggedLyrics;
  else if (Array.isArray(taggedLyrics)) lyricsText = taggedLyrics.map(v => typeof v === 'string' ? v : v?.text || '').filter(Boolean).join('\n');
  if (!lyricsText) {
    const sidecar = filePath.replace(/\.[^.]+$/, '.lrc');
    try { lyricsText = await fs.readFile(sidecar, 'utf8'); } catch { /* no sidecar */ }
  }
  return {
    id: filePath,
    filePath,
    fileUrl: pathToFileURL(filePath).href,
    title: cleanText(common.title, path.basename(filePath, ext)),
    artist: cleanText(common.artist || common.artists, 'Unknown artist'),
    album: cleanText(common.album, 'Unknown album'),
    albumArtist: cleanText(common.albumartist, ''),
    duration: Number(format.duration || 0),
    year: Number(common.year || 0),
    trackNo: common.track?.no || null,
    genre: cleanText(common.genre, ''),
    bitrate: Number(format.bitrate || 0),
    sampleRate: Number(format.sampleRate || 0),
    replayGainDb: Number.isFinite(Number(format.trackGain)) ? Number(format.trackGain) : null,
    albumGainDb: Number.isFinite(Number(format.albumGain)) ? Number(format.albumGain) : null,
    replayGainPeak: Number.isFinite(Number(common.replaygain_track_peak?.ratio)) ? Number(common.replaygain_track_peak.ratio) : null,
    codec: cleanText(format.codec, ext.replace('.', '').toUpperCase()),
    size: stat.size,
    modifiedAt: stat.mtimeMs,
    artwork,
    lyricsText,
    extension: ext.replace('.', '').toUpperCase()
  };
}

async function collectAudioFiles(inputPath, result, depth = 0) {
  if (result.length >= MAX_TRACKS_PER_SCAN || depth > 12) return;
  let stat;
  try { stat = await fs.stat(inputPath); } catch { return; }
  if (stat.isFile()) {
    if (AUDIO_EXTENSIONS.has(path.extname(inputPath).toLowerCase())) result.push(inputPath);
    return;
  }
  if (!stat.isDirectory()) return;

  let entries;
  try { entries = await fs.readdir(inputPath, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    if (result.length >= MAX_TRACKS_PER_SCAN) break;
    if (entry.name.startsWith('.') || entry.name === '$RECYCLE.BIN' || entry.name === 'System Volume Information') continue;
    const next = path.join(inputPath, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) await collectAudioFiles(next, result, depth + 1);
    else if (entry.isFile() && AUDIO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) result.push(next);
  }
}

async function scanPaths(paths) {
  const files = [];
  for (const input of (Array.isArray(paths) ? paths : [])) {
    if (typeof input === 'string' && input.trim()) await collectAudioFiles(path.resolve(input), files);
    if (files.length >= MAX_TRACKS_PER_SCAN) break;
  }
  const unique = [...new Set(files)];
  const tracks = [];
  // Keep metadata work bounded so scanning a large drive does not exhaust memory or file handles.
  const batchSize = 8;
  for (let i = 0; i < unique.length; i += batchSize) {
    const batch = unique.slice(i, i + batchSize);
    const parsed = await Promise.all(batch.map(file => readTrack(file).catch(() => null)));
    tracks.push(...parsed.filter(Boolean));
  }
  tracks.sort((a, b) => `${a.artist} ${a.title}`.localeCompare(`${b.artist} ${b.title}`));
  return tracks;
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1040,
    minHeight: 680,
    backgroundColor: '#171719',
    autoHideMenuBar: true,
    title: APP_NAME,
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  await mainWindow.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
}

ipcMain.handle('app:initial', async () => { const state=await readState(); youtubeMusic.configure({country:state.contentCountry,language:state.contentLanguage}); return { state, version: app.getVersion() }; });
ipcMain.handle('app:save-state', async (event,state)=>{ const result=await writeState(event,state); youtubeMusic.configure({country:state.contentCountry,language:state.contentLanguage}); return result; });
ipcMain.handle('app:choose-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose a music folder',
    properties: ['openDirectory', 'createDirectory']
  });
  return result.canceled ? null : result.filePaths[0];
});
ipcMain.handle('app:choose-files', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Add music files',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Audio files', extensions: [...AUDIO_EXTENSIONS].map(e => e.slice(1)) }, { name: 'All files', extensions: ['*'] }]
  });
  return result.canceled ? [] : result.filePaths;
});
ipcMain.handle('library:scan-paths', async (_event, paths) => scanPaths(paths));
ipcMain.handle('library:write-tags', async (_event, payload) => {
  if (!payload || typeof payload.filePath !== 'string' || !payload.tags || typeof payload.tags !== 'object') throw new Error('A local track and tag values are required.');
  const filePath = path.resolve(payload.filePath);
  if (!AUDIO_EXTENSIONS.has(path.extname(filePath).toLowerCase())) throw new Error('Unsupported audio file type.');
  const stat = await fs.stat(filePath);
  if (!stat.isFile() || stat.size > 2 * 1024 * 1024 * 1024) throw new Error('The selected audio file cannot be edited.');
  const ext = path.extname(filePath).toLowerCase();
  const writable = new Set(['.mp3','.aac','.wav','.flac','.ogg','.opus','.m4a','.m4b','.mp4']);
  if (!writable.has(ext)) throw new Error(`Embedded tag writing is not supported for ${ext || 'this file type'} yet. You can still use Mochy display tags.`);
  const mm = await getMetadataModule();
  if (typeof mm.updateFile !== 'function') throw new Error('The installed music-metadata version does not provide tag writing.');
  const input = payload.tags;
  const tags = {
    title: String(input.title || '').slice(0,200),
    artists: [String(input.artist || '').slice(0,200)],
    album: String(input.album || '').slice(0,200),
    genre: input.genre ? [String(input.genre).slice(0,100)] : null,
    date: input.year ? String(Math.max(1,Math.min(9999,Number(input.year)||0))) : null
  };
  const result = await mm.updateFile(filePath, tags, { backup: true });
  return { filePath, format: result?.format || ext.slice(1), backupCreated: true };
});
ipcMain.handle('library:write-cover', async (_event,payload)=>{
  if(!payload||typeof payload.filePath!=='string')throw new Error('Select a local audio track first.');
  const filePath=path.resolve(payload.filePath);const ext=path.extname(filePath).toLowerCase();
  if(!new Set(['.mp3','.aac','.wav','.flac','.ogg','.opus','.m4a','.m4b','.mp4']).has(ext))throw new Error('Embedded cover writing is not supported for this audio format.');
  const result=await dialog.showOpenDialog(mainWindow,{title:'Choose embedded album cover',properties:['openFile'],filters:[{name:'Cover images',extensions:['jpg','jpeg','png']} ]});
  if(result.canceled||!result.filePaths[0])return null;
  const imagePath=result.filePaths[0];const imageStat=await fs.stat(imagePath);if(!imageStat.isFile()||imageStat.size>8*1024*1024)throw new Error('Choose a cover image smaller than 8 MB.');
  const mm=await getMetadataModule();if(typeof mm.updateFile!=='function')throw new Error('Embedded artwork writing is unavailable in this music-metadata build.');
  const mime=path.extname(imagePath).toLowerCase()==='.png'?'image/png':'image/jpeg';
  const resultWrite=await mm.updateFile(filePath,{picture:[{data:await fs.readFile(imagePath),format:mime,description:'Cover'}]},{backup:true});
  return {filePath,format:resultWrite?.format||ext.slice(1),backupCreated:true};
});
ipcMain.handle('youtube:search', async (_event, query) => youtubeMusic.searchSongs(query));
ipcMain.handle('youtube:search-catalog', async (_event, query, kind) => youtubeMusic.searchCatalog(query, kind));
ipcMain.handle('youtube:load-album', async (_event, id) => youtubeMusic.loadAlbum(id));
ipcMain.handle('youtube:load-artist', async (_event, id) => youtubeMusic.loadArtist(id));
ipcMain.handle('youtube:charts', async () => youtubeMusic.getCharts());
ipcMain.handle('youtube:home', async () => youtubeMusic.getHome());
ipcMain.handle('youtube:resolve-stream', async (_event, videoId, quality) => youtubeMusic.resolveStream(videoId, quality));
ipcMain.handle('youtube:configure', async (_event, options) => youtubeMusic.configure(options));
ipcMain.handle('youtube:load-playlist', async (_event, input) => youtubeMusic.loadPlaylist(input));
ipcMain.handle('lyrics:lookup', async (_event, track) => lookupLyrics(track));
ipcMain.handle('lyrics:open', async () => {
  const result = await dialog.showOpenDialog(mainWindow, { title: 'Open lyrics file', properties: ['openFile'], filters: [{ name: 'Lyrics', extensions: ['lrc','txt','srt','vtt'] }] });
  if (result.canceled || !result.filePaths[0]) return null;
  return { path: result.filePaths[0], text: await fs.readFile(result.filePaths[0], 'utf8') };
});
ipcMain.handle('lyrics:save-sidecar', async (_event, payload) => {
  if (!payload || typeof payload.filePath !== 'string' || typeof payload.text !== 'string') throw new Error('A local track and lyrics text are required.');
  const audioPath = path.resolve(payload.filePath);
  if (!AUDIO_EXTENSIONS.has(path.extname(audioPath).toLowerCase())) throw new Error('Choose a supported local audio track.');
  const sidecar = audioPath.replace(/\.[^.]+$/, '.lrc');
  await fs.writeFile(sidecar, payload.text, 'utf8');
  return sidecar;
});
ipcMain.handle('lyrics:save', async (_event, payload) => {
  if (!payload || typeof payload.text !== 'string') throw new Error('Lyrics text is missing.');
  const safeName = String(payload.name || 'Mochy-Lyrics').replace(/[\\/:*?"<>|]/g, '_').slice(0,100);
  const result = await dialog.showSaveDialog(mainWindow, { title: 'Save lyrics', defaultPath: `${safeName}.lrc`, filters: [{ name: 'LRC lyrics', extensions: ['lrc'] }, { name: 'Text', extensions: ['txt'] }] });
  if (result.canceled || !result.filePath) return null;
  await fs.writeFile(result.filePath, payload.text, 'utf8');
  return result.filePath;
});
ipcMain.handle('playlist:save-m3u', async (_event, payload) => {
  const tracks = Array.isArray(payload?.tracks) ? payload.tracks : [];
  const result = await dialog.showSaveDialog(mainWindow, { title: 'Export playlist', defaultPath: `${String(payload?.name || 'Mochy Playlist').replace(/[\\/:*?"<>|]/g, '_')}.m3u8`, filters: [{ name: 'M3U playlist', extensions: ['m3u','m3u8'] }] });
  if (result.canceled || !result.filePath) return null;
  const lines = ['#EXTM3U'];
  for (const track of tracks) {
    if (track?.filePath) {
      const duration = Math.max(-1, Math.floor(Number(track.duration) || -1));
      lines.push(`#EXTINF:${duration},${String(track.artist || 'Unknown artist')} - ${String(track.title || 'Unknown title')}`);
      lines.push(track.filePath);
    } else if (track?.sourceUrl) {
      lines.push('#EXTINF:-1,' + String(track.artist || 'Unknown artist') + ' - ' + String(track.title || 'Unknown title'));
      lines.push(track.sourceUrl);
    }
  }
  await fs.writeFile(result.filePath, lines.join('\n') + '\n', 'utf8');
  return result.filePath;
});
ipcMain.handle('profile:choose-image', async () => {
  const result = await dialog.showOpenDialog(mainWindow, { title: 'Choose profile image', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png','jpg','jpeg','webp'] }] });
  if (result.canceled || !result.filePaths[0]) return null;
  const file = result.filePaths[0];
  const stat = await fs.stat(file);
  if (stat.size > 3 * 1024 * 1024) throw new Error('Choose an image smaller than 3 MB.');
  const ext = path.extname(file).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  return `data:${mime};base64,${(await fs.readFile(file)).toString('base64')}`;
});

ipcMain.handle('playlist:open-link', async (_event, input) => fetchPublicMusicLink(input, youtubeMusic));
ipcMain.handle('playlist:open-csv', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import Spotify / Apple Music / TIDAL playlist CSV',
    properties: ['openFile'],
    filters: [{ name: 'CSV playlists', extensions: ['csv'] }]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  const csvPath = result.filePaths[0];
  const text = await fs.readFile(csvPath, 'utf8');
  return { name: path.basename(csvPath, path.extname(csvPath)), provider: 'CSV', items: parsePlaylistCsv(text) };
});
ipcMain.handle('playlist:open-m3u', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import playlist',
    properties: ['openFile'],
    filters: [{ name: 'Playlist files', extensions: ['m3u', 'm3u8'] }]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  const m3uPath = result.filePaths[0];
  const text = await fs.readFile(m3uPath, 'utf8');
  const entries = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    entries.push(path.isAbsolute(line) ? line : path.resolve(path.dirname(m3uPath), line));
  }
  const tracks = await scanPaths(entries);
  const byPath = new Map(tracks.map(track => [path.resolve(track.filePath), track]));
  const ordered = entries.map(entry => byPath.get(path.resolve(entry))).filter(Boolean);
  return { name: path.basename(m3uPath, path.extname(m3uPath)), tracks: ordered };
});
ipcMain.handle('backup:export', async (_event, state) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export Mochy backup',
    defaultPath: 'Mochy-Music-Backup.json',
    filters: [{ name: 'Mochy backup', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePath) return null;
  await fs.writeFile(result.filePath, JSON.stringify(state, null, 2), 'utf8');
  return result.filePath;
});
ipcMain.handle('backup:import', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import Mochy backup',
    properties: ['openFile'],
    filters: [{ name: 'Mochy backup', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  const text = await fs.readFile(result.filePaths[0], 'utf8');
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object') throw new Error('That file is not a valid Mochy backup.');
  return { ...defaultState(), ...parsed };
});
ipcMain.handle('lastfm:begin-auth', async (_event, credentials) => {
  const result = await lastFm.beginAuth(credentials?.apiKey, credentials?.sharedSecret);
  await shell.openExternal(result.url);
  return { token: result.token };
});
ipcMain.handle('lastfm:finish-auth', async (_event, credentials) => lastFm.finishAuth(credentials?.apiKey, credentials?.sharedSecret, credentials?.token));
ipcMain.handle('lastfm:now-playing', async (_event, payload) => lastFm.updateNowPlaying(payload || {}));
ipcMain.handle('lastfm:scrobble', async (_event, payload) => lastFm.scrobble(payload || {}));
ipcMain.handle('lastfm:recent-tracks', async (_event, payload) => lastFm.getRecentTracks(payload?.apiKey, payload?.username, payload?.limit));

ipcMain.handle('app:open-external', async (_event, url) => {
  if (typeof url !== 'string' || !/^https:\/\//i.test(url)) return false;
  await shell.openExternal(url);
  return true;
});
ipcMain.handle('app:show-in-folder', async (_event, filePath) => {
  if (typeof filePath !== 'string') return false;
  shell.showItemInFolder(filePath);
  return true;
});

app.whenReady().then(async () => {
  nativeTheme.themeSource = 'dark';
  await createWindow();
  const mediaKeys = [
    ['MediaPlayPause', 'toggle'],
    ['MediaNextTrack', 'next'],
    ['MediaPreviousTrack', 'previous'],
    ['MediaStop', 'stop']
  ];
  for (const [accelerator, command] of mediaKeys) {
    try { globalShortcut.register(accelerator, () => mainWindow?.webContents.send('media:command', command)); } catch (error) { console.warn(`Could not register ${accelerator}:`, error.message); }
  }
  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) await createWindow();
  });
});

app.on('will-quit', () => globalShortcut.unregisterAll());

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
