'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mochy', Object.freeze({
  initial: () => ipcRenderer.invoke('app:initial'),
  onMediaCommand: callback => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, command) => callback(command);
    ipcRenderer.on('media:command', handler);
    return () => ipcRenderer.removeListener('media:command', handler);
  },
  saveState: state => ipcRenderer.invoke('app:save-state', state),
  chooseFolder: () => ipcRenderer.invoke('app:choose-folder'),
  chooseFiles: () => ipcRenderer.invoke('app:choose-files'),
  scanPaths: paths => ipcRenderer.invoke('library:scan-paths', paths),
  writeTrackTags: payload => ipcRenderer.invoke('library:write-tags', payload),
  writeTrackCover: payload => ipcRenderer.invoke('library:write-cover', payload),
  searchYouTubeMusic: query => ipcRenderer.invoke('youtube:search', query),
  searchYouTubeCatalog: (query, kind) => ipcRenderer.invoke('youtube:search-catalog', query, kind),
  loadYouTubeAlbum: id => ipcRenderer.invoke('youtube:load-album', id),
  loadYouTubeArtist: id => ipcRenderer.invoke('youtube:load-artist', id),
  getYouTubeCharts: () => ipcRenderer.invoke('youtube:charts'),
  getYouTubeMusicHome: () => ipcRenderer.invoke('youtube:home'),
  resolveYouTubeMusicStream: (videoId, quality) => ipcRenderer.invoke('youtube:resolve-stream', videoId, quality),
  configureYouTubeMusic: options => ipcRenderer.invoke('youtube:configure', options),
  loadYouTubeMusicPlaylist: input => ipcRenderer.invoke('youtube:load-playlist', input),
  lookupLyrics: track => ipcRenderer.invoke('lyrics:lookup', track),
  openLyrics: () => ipcRenderer.invoke('lyrics:open'),
  saveLyrics: payload => ipcRenderer.invoke('lyrics:save', payload),
  saveLyricsBesideTrack: payload => ipcRenderer.invoke('lyrics:save-sidecar', payload),
  saveM3u: payload => ipcRenderer.invoke('playlist:save-m3u', payload),
  chooseProfileImage: () => ipcRenderer.invoke('profile:choose-image'),
  openM3u: () => ipcRenderer.invoke('playlist:open-m3u'),
  openPlaylistCsv: () => ipcRenderer.invoke('playlist:open-csv'),
  importPublicPlaylistLink: input => ipcRenderer.invoke('playlist:open-link', input),
  lastFmBeginAuth: credentials => ipcRenderer.invoke('lastfm:begin-auth', credentials),
  lastFmFinishAuth: credentials => ipcRenderer.invoke('lastfm:finish-auth', credentials),
  lastFmNowPlaying: payload => ipcRenderer.invoke('lastfm:now-playing', payload),
  lastFmScrobble: payload => ipcRenderer.invoke('lastfm:scrobble', payload),
  lastFmRecentTracks: payload => ipcRenderer.invoke('lastfm:recent-tracks', payload),
  exportBackup: state => ipcRenderer.invoke('backup:export', state),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  openExternal: url => ipcRenderer.invoke('app:open-external', url),
  showInFolder: path => ipcRenderer.invoke('app:show-in-folder', path)
}));
