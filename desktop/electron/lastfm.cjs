'use strict';

const crypto = require('node:crypto');

const API_URL = 'https://ws.audioscrobbler.com/2.0/';
const USER_AGENT = 'Mochy-Music-Windows/8.4.2';

function required(value, name) {
  const text = String(value || '').trim();
  if (!text) throw new Error(`${name} is required.`);
  return text;
}

function signParams(params, sharedSecret) {
  const secret = required(sharedSecret, 'Last.fm shared secret');
  const payload = Object.keys(params)
    .filter(key => key !== 'format' && key !== 'callback' && key !== 'api_sig')
    .sort()
    .map(key => `${key}${params[key]}`)
    .join('') + secret;
  return crypto.createHash('md5').update(payload, 'utf8').digest('hex');
}

async function request(params, sharedSecret, { method = 'POST' } = {}) {
  const body = { ...params, api_sig: signParams(params, sharedSecret), format: 'json' };
  let response;
  if (method === 'GET') {
    const url = new URL(API_URL);
    for (const [key, value] of Object.entries(body)) url.searchParams.set(key, String(value));
    response = await fetch(url, { headers: { 'user-agent': USER_AGENT } });
  } else {
    response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8', 'user-agent': USER_AGENT },
      body: new URLSearchParams(Object.entries(body).map(([key, value]) => [key, String(value)]))
    });
  }
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error(`Last.fm returned an unreadable response (HTTP ${response.status}).`); }
  if (data?.error) throw new Error(`Last.fm error ${data.error}: ${data.message || 'Request failed.'}`);
  if (!response.ok) throw new Error(`Last.fm request failed (HTTP ${response.status}).`);
  return data;
}

async function beginAuth(apiKey, sharedSecret) {
  const key = required(apiKey, 'Last.fm API key');
  const result = await request({ method: 'auth.getToken', api_key: key }, sharedSecret, { method: 'GET' });
  const token = result?.token;
  if (!token) throw new Error('Last.fm did not return an authentication token.');
  return { token, url: `https://www.last.fm/api/auth/?api_key=${encodeURIComponent(key)}&token=${encodeURIComponent(token)}` };
}

async function finishAuth(apiKey, sharedSecret, token) {
  const result = await request({ method: 'auth.getSession', api_key: required(apiKey, 'Last.fm API key'), token: required(token, 'Last.fm token') }, sharedSecret);
  const session = result?.session;
  if (!session?.key || !session?.name) throw new Error('Last.fm did not return a valid session.');
  return { sessionKey: session.key, username: session.name };
}

async function updateNowPlaying({ apiKey, sharedSecret, sessionKey, track }) {
  if (!track?.artist || !track?.title) return false;
  const params = {
    method: 'track.updateNowPlaying', api_key: required(apiKey, 'Last.fm API key'),
    sk: required(sessionKey, 'Last.fm session'), artist: String(track.artist).slice(0, 200),
    track: String(track.title).slice(0, 200)
  };
  if (track.album) params.album = String(track.album).slice(0, 200);
  if (Number(track.duration) > 0) params.duration = Math.round(Number(track.duration));
  await request(params, sharedSecret);
  return true;
}

async function scrobble({ apiKey, sharedSecret, sessionKey, track, timestamp }) {
  if (!track?.artist || !track?.title || Number(track.duration) <= 30) return false;
  const params = {
    method: 'track.scrobble', api_key: required(apiKey, 'Last.fm API key'),
    sk: required(sessionKey, 'Last.fm session'), artist: String(track.artist).slice(0, 200),
    track: String(track.title).slice(0, 200), timestamp: String(Math.max(0, Math.floor(Number(timestamp) || Date.now() / 1000)))
  };
  if (track.album) params.album = String(track.album).slice(0, 200);
  params.duration = String(Math.round(Number(track.duration)));
  const result = await request(params, sharedSecret);
  const accepted = Number(result?.scrobbles?.['@attr']?.accepted ?? result?.scrobbles?.accepted ?? 0);
  return { accepted, result };
}

async function getRecentTracks(apiKey, username, limit = 50) {
  const params = new URLSearchParams({ method: 'user.getRecentTracks', user: required(username, 'Last.fm username'), api_key: required(apiKey, 'Last.fm API key'), limit: String(Math.min(200, Math.max(1, Number(limit) || 50))), format: 'json' });
  const response = await fetch(`${API_URL}?${params}`, { headers: { 'user-agent': USER_AGENT } });
  const data = await response.json();
  if (data?.error) throw new Error(`Last.fm error ${data.error}: ${data.message || 'Request failed.'}`);
  if (!response.ok) throw new Error(`Last.fm request failed (HTTP ${response.status}).`);
  return (data?.recenttracks?.track || []).map(item => ({
    title: item.name || '', artist: item.artist?.['#text'] || item.artist?.name || '',
    album: item.album?.['#text'] || '', date: Number(item.date?.uts || 0), nowPlaying: item['@attr']?.nowplaying === 'true'
  }));
}


module.exports = { signParams, beginAuth, finishAuth, updateNowPlaying, scrobble, getRecentTracks };
