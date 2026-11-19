'use strict';

const USER_AGENT = 'Mochy-Music-Windows/8.4.2 (+https://github.com/realidkroo/mochy-music)';
const timeout = (ms = 9000) => AbortSignal.timeout(ms);

function cleanHtml(value) {
  return String(value || '')
    .replace(/<br\s*\/?\s*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Math.min(0x10ffff, Number(n))))
    .trim();
}

function parseClock(value) {
  const s = String(value || '').trim();
  const colon = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:\.(\d+))?$/);
  if (colon) return Number(colon[1] || 0) * 3600 + Number(colon[2]) * 60 + Number(colon[3]) + Number(`0.${colon[4] || 0}`);
  const ms = s.match(/^([\d.]+)s$/);
  return ms ? Number(ms[1]) : NaN;
}

function ttmlToLrc(ttml) {
  const entries = [];
  const text = String(ttml || '');
  const pRe = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let match;
  while ((match = pRe.exec(text))) {
    const attr = match[1];
    const begin = attr.match(/\bbegin\s*=\s*["']([^"']+)["']/i)?.[1];
    const time = parseClock(begin);
    const lyric = cleanHtml(match[2]).replace(/\s+/g, ' ').trim();
    if (Number.isFinite(time) && lyric) {
      const minutes = Math.floor(time / 60);
      const seconds = time % 60;
      entries.push(`[${String(minutes).padStart(2, '0')}:${seconds.toFixed(2).padStart(5, '0')}]${lyric}`);
    }
  }
  return entries.join('\n');
}

function linesToLrc(lines) {
  if (!Array.isArray(lines) || !lines.length) return '';
  return lines.map((line) => {
    const ms = Math.max(0, Number(line?.time || 0));
    const minutes = Math.floor(ms / 60000);
    const seconds = (ms % 60000) / 1000;
    const syllables = Array.isArray(line?.syllabus) ? line.syllabus : [];
    const syllableText = syllables.map(item => String(item?.text || '')).join('');
    const text = syllableText || String(line?.text || '');
    const isBackground = syllables.some(item => item?.isBackground === true);
    const singer = String(line?.element?.singer || '').trim();
    const marker = isBackground ? '{bg}' : singer ? `{agent:${singer.replace(/[}]/g, '')}}` : '';
    return text ? `[${String(minutes).padStart(2, '0')}:${seconds.toFixed(2).padStart(5, '0')}]${marker}${text}` : '';
  }).filter(Boolean).join('\n');
}

async function fetchJson(url, headers = {}, ms = 9000) {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json,text/plain,*/*', ...headers }, signal: timeout(ms) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function simpmusic(track) {
  if (!track.videoId) return null;
  const hosts = ['https://api-lyrics.simpmusic.org/v1/', 'https://musicfy-yt-music-server.onrender.com/v1/'];
  for (const host of hosts) {
    try {
      const data = await fetchJson(`${host}${encodeURIComponent(track.videoId)}`, {}, 8000);
      if (data?.type !== 'success' || !Array.isArray(data.data)) continue;
      const matches = track.duration > 0
        ? data.data.filter(item => item.durationSeconds != null && Math.abs(Number(item.durationSeconds) - track.duration) <= 10)
        : data.data;
      const best = matches.sort((a, b) => track.duration > 0
        ? Math.abs(Number(a.durationSeconds || 0) - track.duration) - Math.abs(Number(b.durationSeconds || 0) - track.duration)
        : 0)[0];
      const lyrics = [best?.richSyncLyrics, best?.syncedLyrics, best?.plainLyric].find(value => typeof value === 'string' && value.trim());
      if (lyrics) return { lyrics, provider: 'SimpMusic' };
    } catch { /* try fallback host */ }
  }
  return null;
}

async function youlyplus(track) {
  const hosts = ['https://lyricsplus.prjktla.my.id', 'https://lyricsplus.binimum.org'];
  for (const host of hosts) {
    try {
      const url = new URL(`${host}/v2/lyrics/get`);
      url.searchParams.set('title', track.title);
      url.searchParams.set('artist', track.artist);
      url.searchParams.set('duration', String(Math.max(0, Math.round(track.duration || 0))));
      if (track.album && track.album !== 'Unknown album') url.searchParams.set('album', track.album);
      if (track.videoId) url.searchParams.set('id', track.videoId);
      const data = await fetchJson(url, {}, 8000);
      const lyrics = [data?.syncedLyrics, linesToLrc(data?.lyrics), data?.plainLyrics].find(value => typeof value === 'string' && value.trim());
      if (lyrics) return { lyrics, provider: 'YouLyPlus' };
    } catch { /* move on */ }
  }
  return null;
}

async function betterLyrics(track) {
  const url = new URL('https://lyrics-api.boidu.dev/getLyrics');
  url.searchParams.set('s', track.title);
  url.searchParams.set('a', track.artist);
  if (track.duration > 0) url.searchParams.set('d', String(Math.round(track.duration)));
  if (track.album) url.searchParams.set('al', track.album);
  try {
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: timeout(9000) });
    if (!response.ok) return null;
    const data = await response.json();
    const lyrics = ttmlToLrc(data?.ttml || '');
    return lyrics ? { lyrics, provider: 'Better Lyrics' } : null;
  } catch { return null; }
}

const TITLE_CLEANUP_PATTERNS = [
  /\s*\(.*?(official|video|audio|lyrics|lyric|visualizer|hd|hq|4k|remaster|remix|live|acoustic|version|edit|extended|radio|clean|explicit).*?\)/gi,
  /\s*\[.*?(official|video|audio|lyrics|lyric|visualizer|hd|hq|4k|remaster|remix|live|acoustic|version|edit|extended|radio|clean|explicit).*?\]/gi,
  /\s*【.*?】/g,
  /\s*\|.*$/g,
  /\s*-\s*(official|video|audio|lyrics|lyric|visualizer).*$/gi,
  /\s*\(feat\..*?\)/gi,
  /\s*\(ft\..*?\)/gi,
  /\s*feat\..*$/gi,
  /\s*ft\..*$/gi
];
const ARTIST_SEPARATORS = [' & ', ' and ', ', ', ' x ', ' X ', ' feat. ', ' feat ', ' ft. ', ' ft ', ' featuring ', ' with '];

function cleanTitle(title) {
  let value = String(title || '').trim();
  for (const pattern of TITLE_CLEANUP_PATTERNS) value = value.replace(pattern, '');
  return value.trim();
}

function cleanArtist(artist) {
  let value = String(artist || '').trim();
  for (const separator of ARTIST_SEPARATORS) {
    const index = value.toLowerCase().indexOf(separator.toLowerCase());
    if (index >= 0) { value = value.slice(0, index); break; }
  }
  return value.trim();
}

function similarity(left, right) {
  const a = String(left || '').trim().toLowerCase();
  const b = String(right || '').trim().toLowerCase();
  if (a === b) return 1;
  if (!a || !b) return 0;
  if (a.includes(b) || b.includes(a)) return 0.8;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return 1 - previous[b.length] / Math.max(a.length, b.length);
}

async function searchLrclib(params) {
  const url = new URL('https://lrclib.net/api/search');
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim()) url.searchParams.set(key, String(value));
  }
  const data = await fetchJson(url, {}, 9000);
  return Array.isArray(data) ? data.filter(item => item && (item.syncedLyrics || item.plainLyrics)) : [];
}

async function lrclib(track) {
  const title = cleanTitle(track.title);
  const artist = cleanArtist(track.artist);
  const queries = [
    { track_name: title, artist_name: artist, album_name: track.album && track.album !== 'Unknown album' ? track.album : undefined },
    { track_name: title },
    { q: `${artist} ${title}` },
    { q: title }
  ];
  if (title !== track.title.trim()) queries.push({ track_name: track.title.trim(), artist_name: track.artist.trim() });

  let results = [];
  for (const query of queries) {
    try {
      results = await searchLrclib(query);
      if (results.length) break;
    } catch { /* continue with the next query strategy */ }
  }
  if (!results.length) return null;

  const scored = results.map(item => {
    const duration = Number(item.duration || 0);
    const durationDifference = track.duration > 0 && duration > 0 ? Math.abs(duration - track.duration) : null;
    const titleScore = similarity(title, item.trackName);
    const artistScore = similarity(artist, item.artistName);
    const textScore = (titleScore + artistScore) / 2;
    const durationScore = durationDifference === null ? 0 : Math.max(0, 1 - durationDifference / 20);
    return { item, durationDifference, score: textScore + (item.syncedLyrics ? 0.1 : 0) + durationScore * 0.25 };
  }).filter(entry => entry.durationDifference === null || entry.durationDifference <= 5)
    .sort((a, b) => b.score - a.score);

  const best = scored[0]?.item;
  const lyrics = best?.syncedLyrics || best?.plainLyrics;
  return typeof lyrics === 'string' && lyrics.trim() ? { lyrics, provider: 'LRCLIB' } : null;
}



async function kugou(track) {
  const keyword = `${cleanTitle(track.title)} - ${cleanArtist(track.artist)}${track.album && track.album !== 'Unknown album' ? ` ${track.album}` : ''}`;
  const searchUrl = new URL('https://mobileservice.kugou.com/api/v3/search/song');
  for (const [key, value] of Object.entries({ version: 9108, plat: 0, pagesize: 8, showtype: 0, keyword })) searchUrl.searchParams.set(key, String(value));
  try {
    const songs = await fetchJson(searchUrl, {}, 8000);
    const candidates = (songs?.data?.info || []).filter(item => item?.hash && (!track.duration || !item.duration || Math.abs(Number(item.duration) - track.duration) <= 8));
    for (const song of candidates.slice(0, 4)) {
      const search = new URL('https://lyrics.kugou.com/search');
      for (const [key, value] of Object.entries({ ver: 1, man: 'yes', client: 'pc', hash: song.hash })) search.searchParams.set(key, String(value));
      const results = await fetchJson(search, {}, 8000);
      const candidate = results?.candidates?.[0];
      if (!candidate?.id || !candidate?.accesskey) continue;
      const download = new URL('https://lyrics.kugou.com/download');
      for (const [key, value] of Object.entries({ fmt: 'lrc', charset: 'utf8', client: 'pc', ver: 1, id: candidate.id, accesskey: candidate.accesskey })) download.searchParams.set(key, String(value));
      const data = await fetchJson(download, {}, 8000);
      const decoded = Buffer.from(String(data?.content || ''), 'base64').toString('utf8');
      if (parseLrcLike(decoded).length) return { lyrics: decoded, provider: 'KuGou' };
    }
  } catch { /* optional provider */ }
  return null;
}

function parseLrcLike(text) {
  return String(text || '').split(/\r?\n/).filter(line => /\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/.test(line) && line.replace(/\[[^\]]+\]/g, '').trim());
}

async function netease(track) {
  try {
    const search = new URL('https://music.163.com/api/search/get');
    search.searchParams.set('s', `${cleanTitle(track.title)} ${cleanArtist(track.artist)}`);
    search.searchParams.set('type', '1');
    search.searchParams.set('limit', '10');
    const found = await fetchJson(search, { Referer: 'https://music.163.com/' }, 8000);
    const songs = found?.result?.songs || [];
    const ranked = songs.map(song => {
      const artist = (song.artists || []).map(a => a.name).join(', ');
      const duration = Number(song.duration || 0) / 1000;
      const score = similarity(cleanTitle(track.title), song.name) * 2 + similarity(cleanArtist(track.artist), artist) - (track.duration && duration ? Math.min(1, Math.abs(track.duration - duration) / 20) : 0);
      return { song, score, duration };
    }).filter(x => !track.duration || !x.duration || Math.abs(track.duration - x.duration) <= 8).sort((a,b) => b.score-a.score);
    for (const entry of ranked.slice(0, 3)) {
      const url = new URL('https://music.163.com/api/song/lyric');
      url.searchParams.set('id', String(entry.song.id)); url.searchParams.set('lv', '1'); url.searchParams.set('yv', '1');
      const data = await fetchJson(url, { Referer: 'https://music.163.com/' }, 8000);
      if (data?.yrc?.lyric) {
        const converted = data.yrc.lyric.split(/\r?\n/).map(line => {
          const match = line.match(/^\[(\d+),\d+\](.*)$/); if (!match) return '';
          const start = Number(match[1]) / 1000;
          const minutes = Math.floor(start / 60), seconds = (start % 60).toFixed(2).padStart(5, '0');
          const words = [...match[2].matchAll(/\((\d+),\d+,-?\d+\)(.*?)(?=\(\d+,\d+,-?\d+\)|$)/g)].map(x => x[2]).join('');
          return words ? `[${String(minutes).padStart(2,'0')}:${seconds}]${words}` : '';
        }).filter(Boolean).join('\n');
        if (converted) return { lyrics: converted, provider: 'NetEase' };
      }
      const plain = data?.lrc?.lyric || '';
      if (parseLrcLike(plain).length) return { lyrics: plain, provider: 'NetEase' };
    }
  } catch { /* optional provider */ }
  return null;
}

async function lrcRed(track) {
  try {
    const search = new URL('https://lrc.red/search.json');
    search.searchParams.set('q', `${track.title} ${track.artist}`);
    const data = await fetchJson(search, {}, 8000);
    const hits = data?.hits || data?.results || [];
    const ranked = hits.map(hit => {
      const duration = Number(hit.duration || 0);
      const score = similarity(cleanTitle(track.title), hit.title) * 2 + similarity(cleanArtist(track.artist), hit.artist) - (track.duration && duration ? Math.min(1, Math.abs(track.duration-duration)/20) : 0);
      return { hit, score, duration };
    }).filter(x => x.hit?.isrc && (!track.duration || !x.duration || Math.abs(track.duration-x.duration) < 8)).sort((a,b) => b.score-a.score);
    for (const { hit } of ranked.slice(0, 3)) {
      const response = await fetch(`https://lrc.red/s/${encodeURIComponent(hit.isrc)}.ttml`, { headers: { 'User-Agent': USER_AGENT }, signal: timeout(8000) });
      if (!response.ok) continue;
      const ttml = await response.text();
      const lyrics = ttmlToLrc(ttml);
      if (lyrics) return { lyrics, provider: 'lrc.red' };
    }
  } catch { /* optional provider */ }
  return null;
}

async function paxsenix(track) {
  try {
    const searchQueries = [`${cleanTitle(track.title)} ${cleanArtist(track.artist)}`, cleanTitle(track.title), `${cleanTitle(track.title)} ${cleanArtist(track.artist)} ${track.album || ''}`];
    for (const query of searchQueries) {
      const url = new URL('https://lyrics.paxsenix.org/apple-music/search'); url.searchParams.set('q', query);
      const results = await fetchJson(url, {}, 7000);
      const list = Array.isArray(results) ? results : results?.results || [];
      const ranked = list.map(item => {
        const name = item.displayName || item.name || item.title || '';
        const artist = item.displayArtist || item.artist || '';
        const duration = Number(item.duration || 0) / 1000;
        return { item, score: similarity(cleanTitle(track.title), name) * 2 + similarity(cleanArtist(track.artist), artist) - (track.duration && duration ? Math.min(1, Math.abs(track.duration-duration)/20) : 0) };
      }).sort((a,b) => b.score-a.score);
      for (const { item } of ranked.slice(0, 3)) {
        if (!item.id) continue;
        const lyricUrl = new URL('https://lyrics.paxsenix.org/apple-music/lyrics'); lyricUrl.searchParams.set('id', String(item.id));
        const data = await fetchJson(lyricUrl, {}, 7000);
        const lyrics = ttmlToLrc(data?.ttmlContent || '') || data?.elrcMultiPerson || data?.elrc || data?.plain || '';
        if (lyrics && (parseLrcLike(lyrics).length || lyrics.trim().length > 80)) return { lyrics, provider: 'Paxsenix' };
      }
      if (list.length) break;
    }
  } catch { /* optional provider */ }
  return null;
}

function normalizeMatchText(value) {
  return String(value||'').replace(/\s*[(（\[【「『《].*?[)）\]】」』》]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
}
function bestProviderMatch(candidates, track) {
  const wantedTitle=normalizeMatchText(track.title), wantedArtist=normalizeMatchText(track.artist);
  if(!wantedTitle)return null;
  return candidates.filter(c=>!track.duration||!c.duration||Math.abs(Number(c.duration)-track.duration)<=8)
    .map(c=>{
      const titleValues=(c.titles||[]).map(normalizeMatchText).filter(Boolean);
      const artistValues=(c.artists||[]).map(normalizeMatchText).filter(Boolean);
      const titleScore=titleValues.reduce((best,title)=>Math.max(best,title===wantedTitle?2:(title.includes(wantedTitle)||wantedTitle.includes(title)?1:0)),0);
      const artistScore=wantedArtist&&artistValues.some(a=>a&&(wantedArtist.includes(a)||a.includes(wantedArtist)))?2:0;
      return {candidate:c,score:titleScore+artistScore};
    }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score)[0]?.candidate||null;
}
function parseProviderLrc(text) {
  return String(text||'').split(/\r?\n/).map(raw=>{
    const m=raw.trim().match(/^\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\](.*)$/);
    return m?{time:Number(m[1])*60+Number(m[2])+Number(`0.${m[3]||0}`),text:m[4].trim()}:null;
  }).filter(Boolean);
}
function stripLyricCredits(lines) {
  const isCredit=line=>/^[^:：]{1,24}[:：].+$/.test(line.text||'') && String(line.text).split(/[:：]/)[0].trim().split(/\s+/).length<=4;
  const head=lines.slice(0,15);let last=-1;head.forEach((line,i)=>{if(isCredit(line))last=i;});
  const body=lines.slice(last+1);const tailStart=Math.max(0,body.length-6);const cut=body.slice(tailStart).findIndex(isCredit);
  const cleaned=cut<0?body:body.slice(0,tailStart+cut);
  if(!cleaned.length||cleaned.every(line=>line.text.includes('纯音乐')))return [];
  return cleaned;
}
function linesToTimedLrc(lines) {
  return lines.map(line=>{
    const stamp=`[${String(Math.floor(line.time/60)).padStart(2,'0')}:${(line.time%60).toFixed(3).padStart(6,'0')}]`;
    return `${stamp}${line.text}`;
  }).join('\n');
}
async function postJson(url, body, headers={}) {
  const response=await fetch(url,{method:'POST',headers:{'User-Agent':USER_AGENT,Accept:'application/json','Content-Type':'application/json',...headers},body:JSON.stringify(body),signal:timeout(10000)});
  if(!response.ok)throw new Error(`HTTP ${response.status}`);
  return response.json();
}
let deezerTokenCache={token:'',expiresAt:0};
async function deezerToken() {
  if(deezerTokenCache.token&&Date.now()<deezerTokenCache.expiresAt)return deezerTokenCache.token;
  const url=new URL('https://auth.deezer.com/login/anonymous');url.searchParams.set('jo','p');url.searchParams.set('rto','c');
  const data=await fetchJson(url,{},8000);const jwt=String(data?.jwt||'');if(!jwt)throw new Error('Deezer anonymous authorization returned no token.');
  let exp=Date.now()+5*60_000;try{const payload=JSON.parse(Buffer.from(jwt.split('.')[1],'base64url').toString('utf8'));if(payload.exp)exp=Number(payload.exp)*1000;}catch{}
  deezerTokenCache={token:jwt,expiresAt:exp-30_000};return jwt;
}
function joinDeezerWords(words) {
  const noSpaceBefore=/[,!?.;:)\]}…]/u;
  const noSpaceScripts=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
  let result='';for(const raw of words){const word=String(raw||'').trim();if(!word)continue;const last=result.slice(-1);const first=word[0];if(result&&!noSpaceBefore.test(first)&&!(noSpaceScripts.test(last)&&noSpaceScripts.test(first)))result+=' ';result+=word;}return result;
}
async function deezer(track) {
  try{
    const search=new URL('https://api.deezer.com/search');search.searchParams.set('q',`${cleanTitle(track.title)} ${cleanArtist(track.artist)}`);search.searchParams.set('limit','10');
    const data=await fetchJson(search,{},8000);
    const candidate=bestProviderMatch((data?.data||[]).map(item=>({titles:[item.title,item.title_short],artists:[item.artist?.name],duration:Number(item.duration||0),ref:item.id})),track);
    if(!candidate)return null;
    const token=await deezerToken();
    const query=`query { track(trackId: "${String(candidate.ref).replace(/[^0-9]/g,'')}") { lyrics { text synchronizedLines { milliseconds line } synchronizedWordByWordLines { start words { start end word } } } } }`;
    let response;
    try{response=await postJson('https://pipe.deezer.com/api',{query},{Authorization:`Bearer ${token}`});}
    catch(error){deezerTokenCache={token:'',expiresAt:0};throw error;}
    const lyric=response?.data?.track?.lyrics;if(!lyric)return null;
    const wordLines=Array.isArray(lyric.synchronizedWordByWordLines)?lyric.synchronizedWordByWordLines:[];
    if(wordLines.length){
      const lines=wordLines.map(line=>{
        const words=Array.isArray(line.words)?line.words:[];const text=joinDeezerWords(words.map(w=>w.word));
        const ms=Number(line.start||0);const stamp=`[${String(Math.floor(ms/60000)).padStart(2,'0')}:${((ms%60000)/1000).toFixed(3).padStart(6,'0')}]`;
        const timing=words.map(w=>`${String(w.word||'').trim().replace(/[|<>:]/g,'')} : ${Number(w.start||0)/1000} : ${Number(w.end||0)/1000}`).join('|');
        return text?`${stamp}${text}${timing?`\n<${timing.replace(/ : /g,':')}>`:''}`:'';
      }).filter(Boolean).join('\n');
      if(lines)return {lyrics:lines,provider:'Deezer · word-synced'};
    }
    const synced=Array.isArray(lyric.synchronizedLines)?lyric.synchronizedLines.map(line=>({time:Number(line.milliseconds||0)/1000,text:String(line.line||'').trim()})).filter(line=>line.text):[];
    if(synced.length)return {lyrics:linesToTimedLrc(synced),provider:'Deezer'};
    if(String(lyric.text||'').trim())return {lyrics:String(lyric.text).trim(),provider:'Deezer'};
  }catch(error){console.warn('[Mochy] Deezer lyrics provider failed:',error.message||error);}
  return null;
}
async function qqMusic(track) {
  try{
    const endpoint='https://u.y.qq.com/cgi-bin/musicu.fcg';
    const searchBody={req:{module:'music.search.SearchCgiService',method:'DoSearchForQQMusicDesktop',param:{query:`${cleanTitle(track.title)} ${cleanArtist(track.artist)}`,num_per_page:10,page_num:1,search_type:0}}};
    const found=await postJson(endpoint,searchBody);
    const songs=found?.req?.data?.body?.song?.list||[];
    const candidate=bestProviderMatch(songs.map(song=>({titles:[song.name],artists:(song.singer||[]).map(v=>v.name),duration:Number(song.interval||0),ref:{id:song.id,mid:song.mid}})),track);
    if(!candidate)return null;
    const body={req:{module:'music.musichallSong.PlayLyricInfo',method:'GetPlayLyricInfo',param:{songMID:candidate.ref.mid,songID:candidate.ref.id}}};
    const lyricsData=await postJson(endpoint,body);const encoded=lyricsData?.req?.data?.lyric||'';if(!encoded)return null;
    const lrc=Buffer.from(encoded,'base64').toString('utf8');const parsed=stripLyricCredits(parseProviderLrc(lrc));
    return parsed.length?{lyrics:linesToTimedLrc(parsed),provider:'QQ Music'}:null;
  }catch(error){console.warn('[Mochy] QQ Music lyrics provider failed:',error.message||error);return null;}
}

async function lookupLyrics(track) {
  const safeTrack = {
    title: String(track?.title || '').slice(0, 200),
    artist: String(track?.artist || '').slice(0, 200),
    album: String(track?.album || '').slice(0, 200),
    duration: Number(track?.duration || 0),
    videoId: /^[A-Za-z0-9_-]{6,20}$/.test(String(track?.videoId || '')) ? String(track.videoId) : null
  };
  if (!safeTrack.title || !safeTrack.artist) throw new Error('Track title and artist are required for lyrics lookup.');
  // Prefer track-ID-based matching when the current song came from YouTube Music,
  // then use title/artist matching services as the fallback chain.
  const providers = [
    () => simpmusic(safeTrack),
    () => youlyplus(safeTrack),
    () => betterLyrics(safeTrack),
    () => lrcRed(safeTrack),
    () => paxsenix(safeTrack),
    () => kugou(safeTrack),
    () => netease(safeTrack),
    () => deezer(safeTrack),
    () => qqMusic(safeTrack),
    () => lrclib(safeTrack)
  ];
  for (const provider of providers) {
    const result = await provider();
    if (result?.lyrics?.trim()) return result;
  }
  throw new Error('No lyrics were found from the available providers (SimpMusic, YouLyPlus, Better Lyrics, lrc.red, Paxsenix, KuGou, NetEase, Deezer, QQ Music and LRCLIB).');
}

module.exports = { lookupLyrics, ttmlToLrc, parseClock, linesToLrc, cleanTitle, cleanArtist, similarity, normalizeMatchText, bestProviderMatch, parseProviderLrc, stripLyricCredits };
