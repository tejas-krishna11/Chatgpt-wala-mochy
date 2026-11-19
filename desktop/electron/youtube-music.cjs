'use strict';

const path = require('node:path');

// Windows-side port of Mochy's InnerTube discovery/playback path.
// Uses the maintained YouTube.js client instead of carrying Android/Ktor classes into Electron.
let clientPromise = null;
let currentRegion = 'IN';
let currentLanguage = 'en';
function configure(options={}) {
  const country=String(options.country||'IN').toUpperCase().replace(/[^A-Z]/g,'').slice(0,2)||'IN';
  const language=String(options.language||'en').toLowerCase().replace(/[^a-z-]/g,'').slice(0,8)||'en';
  if(country!==currentRegion || language!==currentLanguage){currentRegion=country;currentLanguage=language;clientPromise=null;}
  return {country:currentRegion,language:currentLanguage};
}

async function getClient() {
  if (!clientPromise) {
    clientPromise = (async () => {
      const ytjs = await import('youtubei.js');
      const { Innertube, Platform, UniversalCache } = ytjs;
      const { app } = require('electron');
      const cachePath = path.join(app.getPath('userData'), 'youtubei-cache');
      // YouTube.js requires an interpreter for the player transformations used by some audio URLs.
      // This runs only inside the trusted Electron main process, never in the renderer.
      if (Platform?.shim) {
        Platform.shim.eval = async (data) => new Function(data.output)();
      }
      return Innertube.create({
        cache: new UniversalCache(true, cachePath),
        generate_session_locally: true,
        retrieve_player: true,
        enable_session_cache: true,
        lang: currentLanguage,
        location: currentRegion
      });
    })().catch((error) => {
      clientPromise = null;
      throw new Error(`YouTube Music service could not start: ${error.message}`);
    });
  }
  return clientPromise;
}

function asArray(value) {
  if (!value) return [];
  try { return Array.from(value); } catch { return []; }
}

function itemToTrack(item) {
  if (!item) return null;
  const textValue = (value, fallback = '') => {
    if (value == null) return fallback;
    if (typeof value === 'string' || typeof value === 'number') return String(value);
    if (typeof value.text === 'string') return value.text;
    if (typeof value.toString === 'function') {
      const text = value.toString();
      if (text && text !== '[object Object]') return text;
    }
    return fallback;
  };
  const id = item.id || item.endpoint?.payload?.videoId || item.endpoint?.payload?.watchEndpoint?.videoId;
  if (!id || !/^[A-Za-z0-9_-]{6,20}$/.test(String(id))) return null;
  const artists = asArray(item.artists).map((artist) => artist?.name).filter(Boolean);
  const thumbnails = asArray(item.thumbnails);
  const artwork = thumbnails.length ? thumbnails[thumbnails.length - 1]?.url : null;
  const badges = [...asArray(item.badges), ...asArray(item.subtitle_badges), ...asArray(item.subtitleBadges)];
  const explicit = badges.some(badge => {
    const iconType = badge?.icon?.iconType || badge?.musicInlineBadgeRenderer?.icon?.iconType || badge?.musicInlineBadgeRenderer?.icon?.icon_type;
    const label = String(badge?.label || badge?.text || badge?.musicInlineBadgeRenderer?.accessibility?.accessibilityData?.label || '').toLowerCase();
    return iconType === 'MUSIC_EXPLICIT_BADGE' || label === 'explicit' || label.includes('explicit content');
  });
  return {
    id: `yt:${id}`,
    videoId: String(id),
    provider: 'youtubeMusic',
    title: textValue(item.title) || textValue(item.name) || 'Unknown title',
    artist: artists.map(value => textValue(value)).filter(Boolean).join(', ') || textValue(item.author?.name) || 'Unknown artist',
    album: textValue(item.album?.name) || 'YouTube Music',
    albumId: item.album?.id || null,
    duration: Number(item.duration?.seconds || 0),
    artwork: artwork || null,
    explicit,
    musicVideoType: item.music_video_type || item.musicVideoType || item.musicVideoTypeString || null,
    videoSong: Boolean((item.music_video_type || item.musicVideoType || item.musicVideoTypeString) && (item.music_video_type || item.musicVideoType || item.musicVideoTypeString) !== 'MUSIC_VIDEO_TYPE_ATV'),
    likelyShort: Boolean((item.music_video_type || item.musicVideoType || item.musicVideoTypeString) && (item.music_video_type || item.musicVideoType || item.musicVideoTypeString) !== 'MUSIC_VIDEO_TYPE_ATV' && (/#shorts?\b/i.test(textValue(item.title)) || ((item.music_video_type || item.musicVideoType || item.musicVideoTypeString) === 'MUSIC_VIDEO_TYPE_UGC' && Number(item.duration?.seconds || 0) > 0 && Number(item.duration?.seconds || 0) <= 90))),
    codec: 'YouTube Music',
    extension: 'STREAM',
    sourceUrl: `https://music.youtube.com/watch?v=${encodeURIComponent(id)}`
  };
}

async function searchSongs(query) {
  const q = String(query || '').trim().slice(0, 200);
  if (!q) return [];
  const yt = await getClient();
  const response = await yt.music.search(q, { type: 'song' });
  const items = asArray(response?.songs?.contents);
  const tracks = items.map(itemToTrack).filter(Boolean);
  return tracks.slice(0, 50);
}

async function getHome() {
  const yt = await getClient();
  const response = await yt.music.getHomeFeed();
  const sections = asArray(response?.sections);
  const tracks = [];
  for (const section of sections) {
    const content = asArray(section?.contents);
    for (const item of content) {
      const track = itemToTrack(item);
      if (track) tracks.push(track);
    }
  }
  return tracks.slice(0, 40);
}

async function resolveStream(videoId, requestedQuality='auto') {
  const id = String(videoId || '');
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(id)) throw new Error('Invalid YouTube Music track ID.');
  const yt = await getClient();

  const quality=String(requestedQuality||'auto').toLowerCase();
  // Auto/high use the best deciphered audio-only format. Data-saver modes prefer lower bitrate formats below.
  if(!['low','medium'].includes(quality)){
  try {
    const format = await yt.getStreamingData(id, { type: 'audio', quality: 'best' });
    const url = format?.url;
    if (typeof url === 'string' && /^https:\/\//i.test(url)) {
      return {
        url,
        mimeType: format.mime_type || format.mimeType || 'audio/webm',
        bitrate: Number(format.average_bitrate || format.bitrate || 0)
      };
    }
  } catch (error) {
    // Continue through the Music client's formats as a compatibility fallback.
    console.warn('[Mochy] Direct streaming-data lookup failed:', error?.message || error);
  }
  }

  const info = await yt.music.getInfo(id);
  const streamingInfo = await info.getStreamingInfo();
  let formats = asArray(streamingInfo?.formats);
  if (!formats.length) formats = asArray(info.streaming_data?.adaptive_formats);
  const candidates = formats
    .filter((format) => format?.has_audio && !format?.has_video && !format?.drm_families?.length)
    .sort((a, b) => Number(a.average_bitrate || a.bitrate || 0) - Number(b.average_bitrate || b.bitrate || 0));
  if(quality==='high' || quality==='auto') candidates.reverse();
  else if(quality==='medium'){ const target=128000; candidates.sort((a,b)=>Math.abs(Number(a.average_bitrate||a.bitrate||0)-target)-Math.abs(Number(b.average_bitrate||b.bitrate||0)-target)); }
  for (const format of candidates) {
    try {
      let url = format.url;
      if (!url || format.signature_cipher || format.cipher) {
        url = await format.decipher(info.player || yt.session.player);
      }
      if (typeof url === 'string' && /^https:\/\//i.test(url)) {
        return { url, mimeType: format.mime_type || 'audio/webm', bitrate: Number(format.average_bitrate || format.bitrate || 0) };
      }
    } catch { /* try the next audio format */ }
  }
  throw new Error('YouTube Music did not return a playable audio stream. The track may be restricted, unavailable in your region, or blocked by a YouTube player change.');
}


function itemToCatalogEntry(item, kind) {
  if (!item) return null;
  const text = value => {
    if (value == null) return '';
    if (typeof value === 'string') return value;
    if (typeof value.text === 'string') return value.text;
    if (typeof value.toString === 'function') { const valueText = value.toString(); if (valueText !== '[object Object]') return valueText; }
    return '';
  };
  const thumbnails = asArray(item.thumbnails);
  return {
    id: item.id || item.browseId || item.endpoint?.payload?.browseId || null,
    kind,
    title: text(item.title) || text(item.name) || 'Untitled',
    artist: asArray(item.artists).map(a => text(a.name)).filter(Boolean).join(', ') || text(item.author?.name),
    subtitle: text(item.subtitle) || text(item.type) || '',
    artwork: thumbnails.at(-1)?.url || null,
    year: text(item.year),
    count: text(item.itemCount || item.songCount || ''),
    url: item.id ? `https://music.youtube.com/browse/${encodeURIComponent(item.id)}` : null
  };
}

async function searchCatalog(query, kind = 'song') {
  const q = String(query || '').trim().slice(0, 200);
  if (!q) return [];
  const yt = await getClient();
  const validKind = ['song', 'album', 'artist', 'playlist', 'video'].includes(kind) ? kind : 'song';
  const response = await yt.music.search(q, { type: validKind });
  const container = response?.[`${validKind}s`];
  return asArray(container?.contents).map(item => validKind === 'song' ? itemToTrack(item) : itemToCatalogEntry(item, validKind)).filter(Boolean).slice(0, 50);
}

async function loadAlbum(albumId) {
  const id = String(albumId || '').trim();
  if (!/^[A-Za-z0-9_-]{5,100}$/.test(id)) throw new Error('Invalid YouTube Music album ID.');
  const yt = await getClient();
  const page = await yt.music.getAlbum(id);
  const tracks = asArray(page?.contents).map(itemToTrack).filter(Boolean);
  const header = page?.header || {};
  const thumbnails = asArray(header.thumbnails);
  return { id, title: header.title?.text || String(header.title || 'Album'), artist: header.artist?.name || '', artwork: thumbnails.at(-1)?.url || null, year: header.year || '', tracks };
}

async function loadArtist(artistId) {
  const id = String(artistId || '').trim();
  if (!/^[A-Za-z0-9_-]{5,100}$/.test(id)) throw new Error('Invalid YouTube Music artist ID.');
  const yt = await getClient();
  const page = await yt.music.getArtist(id);
  const sections = asArray(page?.sections);
  const tracks = [];
  const albums = [];
  for (const section of sections) {
    for (const item of asArray(section?.contents)) {
      const track = itemToTrack(item);
      if (track) tracks.push(track);
      else {
        const album = itemToCatalogEntry(item, 'album');
        if (album?.id) albums.push(album);
      }
    }
  }
  const header = page?.header || {};
  const thumbnails = asArray(header.thumbnails);
  const immersive = header.musicImmersiveHeaderRenderer || header;
  const subscriberCount = immersive.subscriptionButton2?.subscribeButtonRenderer?.subscriberCountWithSubscribeText?.runs?.[0]?.text || immersive.subscriberCountText?.text || '';
  const monthlyListenerCount = immersive.monthlyListenerCount?.runs?.[0]?.text || immersive.monthlyListenerCount?.text || '';
  return { id, name: header.title?.text || String(header.title || 'Artist'), description: header.description?.text || immersive.description?.text || '', subscriberCount, monthlyListenerCount, artwork: thumbnails.at(-1)?.url || null, tracks: tracks.slice(0,100), albums: albums.slice(0,40) };
}

async function getCharts() {
  const yt = await getClient();
  const page = await yt.music.getCharts();
  const sections = asArray(page?.sections);
  const tracks = [];
  for (const section of sections) for (const item of asArray(section?.contents)) { const track = itemToTrack(item); if (track) tracks.push(track); }
  return tracks.slice(0,50);
}

function extractPlaylistId(input) {
  const raw = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{10,100}$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    const list = url.searchParams.get('list');
    if (list && /^[A-Za-z0-9_-]{10,100}$/.test(list)) return list;
  } catch { /* ignore non-URL input */ }
  throw new Error('Paste a valid public YouTube Music playlist URL or playlist ID.');
}

async function loadPlaylist(input) {
  const playlistId = extractPlaylistId(input);
  const yt = await getClient();
  const playlist = await yt.music.getPlaylist(playlistId);
  const items = asArray(playlist?.contents);
  const tracks = items.map(itemToTrack).filter(Boolean);
  return {
    id: playlistId,
    name: playlist?.header?.title?.text || String(playlist?.header?.title || `YouTube Music playlist ${playlistId}`),
    tracks: tracks.slice(0, 500)
  };
}

module.exports = { configure, searchSongs, searchCatalog, loadAlbum, loadArtist, getCharts, resolveStream, loadPlaylist, getHome, extractPlaylistId, itemToTrack };
