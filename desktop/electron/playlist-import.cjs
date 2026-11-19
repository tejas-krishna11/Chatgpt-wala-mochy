'use strict';

function parseCsv(text) {
  const source = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') { value += '"'; i++; }
      else if (ch === '"') quoted = false;
      else value += ch;
    } else if (ch === '"' && value.length === 0) quoted = true;
    else if (ch === ',') { row.push(value); value = ''; }
    else if (ch === '\n') { row.push(value.replace(/\r$/, '')); rows.push(row); row = []; value = ''; }
    else value += ch;
  }
  if (value.length || row.length) { row.push(value.replace(/\r$/, '')); rows.push(row); }
  return rows.filter(cells => cells.some(cell => String(cell || '').trim() !== ''));
}

function normalizeHeader(value) {
  return String(value || '').toLowerCase().replace(/[()\[\]{}]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}

function findHeader(headers, aliases) {
  for (const alias of aliases) {
    const idx = headers.indexOf(alias);
    if (idx >= 0) return idx;
  }
  return -1;
}

function parsePlaylistCsv(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('The CSV file does not contain playlist tracks.');
  const headers = rows[0].map(normalizeHeader);
  const titleIndex = findHeader(headers, ['track name', 'track', 'song name', 'song', 'name', 'title']);
  const artistIndex = findHeader(headers, ['artist name s', 'artist names', 'artist', 'artists', 'performer', 'track artist']);
  const albumIndex = findHeader(headers, ['album name', 'album', 'release']);
  const durationIndex = findHeader(headers, ['duration ms', 'duration', 'track duration ms', 'length']);
  if (titleIndex < 0 || artistIndex < 0) {
    throw new Error('CSV columns were not recognised. Expected at least Track Name and Artist columns (Spotify, Apple Music or TIDAL exports).');
  }
  const items = rows.slice(1).map(cells => {
    const title = String(cells[titleIndex] || '').trim();
    const artist = String(cells[artistIndex] || '').trim();
    const album = albumIndex >= 0 ? String(cells[albumIndex] || '').trim() : '';
    const rawDuration = durationIndex >= 0 ? String(cells[durationIndex] || '').trim() : '';
    let duration = 0;
    if (rawDuration && /^\d+(\.\d+)?$/.test(rawDuration)) {
      const numeric = Number(rawDuration);
      duration = numeric > 10000 ? numeric / 1000 : numeric;
    }
    return { title, artist, album, duration };
  }).filter(item => item.title && item.artist);
  if (!items.length) throw new Error('No rows with both a track title and artist were found.');
  return items.slice(0, 2000);
}

module.exports = { parseCsv, parsePlaylistCsv, normalizeHeader };
