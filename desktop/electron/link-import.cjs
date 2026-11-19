
'use strict';

const { URL } = require('node:url');
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36 MochyMusic/8.4.2';
const SPOTIFY = /(?:open\.spotify\.com\/(?:intl-[a-zA-Z-]+\/)?(?:embed\/)?|spotify:)(playlist|album)[/:]([A-Za-z0-9]{22})/i;
const APPLE = /music\.apple\.com\/[a-z]{2}\/((?:playlist)|(?:album))\/(?:[^/?#]+\/)?(pl\.[A-Za-z0-9-]+|\d+)/i;
const DEEZER = /deezer\.com\/(?:[a-z]{2}\/)?(playlist|album)\/(\d+)/i;
const YT_BROWSE = /music\.youtube\.com\/(?:browse|playlist)\/((?:VL|MPREb_)?[A-Za-z0-9_-]+)/i;
const YT_LIST = /[?&]list=([A-Za-z0-9_-]+)/i;

function extractLink(input) {
  const text=String(input||'').trim();
  if(text.startsWith('spotify:'))return text;
  const match=text.match(/https?:\/\/\S+/i);
  return match?match[0].replace(/[.,)'"\]]+$/,''):null;
}
function jsonFromScript(html, regex, label) {
  const raw=regex.exec(String(html||''))?.[1];
  if(!raw)throw new Error(`${label} changed its share page. Try importing a CSV export instead.`);
  try{return JSON.parse(raw);}catch{throw new Error(`${label} returned page data that could not be parsed.`);}
}
function parseSpotifyEmbed(html,type) {
  const root=jsonFromScript(html,/\<script id="__NEXT_DATA__" type="application\/json"\>(.*?)<\/script>/s,'Spotify');
  const entity=root?.props?.pageProps?.state?.data?.entity;
  if(!entity)throw new Error(`That Spotify ${type} is private or is no longer available.`);
  const name=String(entity.name||entity.title||`Spotify ${type}`);
  const tracks=(Array.isArray(entity.trackList)?entity.trackList:[]).map(item=>({title:String(item?.title||''),artist:String(item?.subtitle||'').replace(/ /g,' '),album:type==='album'?name:(item?.album||''),duration:Number(item?.duration)||0})).filter(item=>item.title&&item.artist);
  if(!tracks.length)throw new Error(`That Spotify ${type} has no tracks that can be read from its public share page.`);
  const cover=(entity.coverArt?.sources||[]).slice().sort((a,b)=>(Number(b.width)||0)-(Number(a.width)||0))[0]?.url||null;
  const warnings=type==='playlist'&&tracks.length>=100?['Spotify share pages may expose only the first 100 tracks. Use a full CSV export for larger playlists.']:[];
  return {name,provider:'Spotify',items:tracks,cover,warnings};
}
function parseApplePage(html,type) {
  const root=jsonFromScript(html,/<script[^>]*id="serialized-server-data"[^>]*>(.*?)<\/script>/s,'Apple Music');
  const page=root?.data?.[0]?.data||root?.[0]?.data;
  if(!page)throw new Error(`That Apple Music ${type} is private or its page data is unavailable.`);
  const sections=Array.isArray(page.sections)?page.sections:[];
  const headerSection=sections.find(section=>section?.itemKind==='containerDetailHeaderLockup');
  const header=headerSection?.items?.[0]||{};
  const name=String(header.title||`Apple Music ${type}`);
  const albumArtist=header.subtitleLinks?.[0]?.title||'';
  const items=sections.filter(section=>section?.itemKind==='trackLockup').flatMap(section=>Array.isArray(section.items)?section.items:[]).map(item=>({
    title:String(item?.title||''), artist:String(item?.artistName||item?.subtitleLinks?.map(v=>v?.title).filter(Boolean).join(', ')||albumArtist),
    album:type==='album'?name:String(item?.tertiaryLinks?.[0]?.title||''), duration:Number(item?.duration)||0
  })).filter(item=>item.title&&item.artist);
  if(!items.length)throw new Error(`That Apple Music ${type} has no publicly readable tracks.`);
  const cover=String(header?.artwork?.dictionary?.url||'').replace('{w}','600').replace('{h}','600').replace('{c}','bb').replace('{f}','jpg')||null;
  const declared=Number(header.trackCount)||0;
  const warnings=declared>items.length?[`Apple Music's public page listed ${items.length} of ${declared} tracks. Use an export file for the complete list.`]:[];
  return {name,provider:'Apple Music',items,cover,warnings};
}
async function request(url, options={}) {
  const response=await fetch(url,{redirect:'follow',headers:{'User-Agent':USER_AGENT,Accept:'text/html,application/json,*/*','Accept-Language':'en-US,en;q=0.9',...(options.headers||{})},signal:AbortSignal.timeout(25000)});
  if(!response.ok)throw new Error(`${options.label||'Music service'} returned HTTP ${response.status}.`);
  return response;
}
async function deezerJson(url) {
  const response=await request(url,{label:'Deezer',headers:{Accept:'application/json'}});
  const data=await response.json();
  if(data?.error)throw new Error(`Deezer: ${data.error.message||'Could not read that public playlist.'}`);
  return data;
}
async function fetchDeezer(url,match) {
  const [,type,id]=match;
  const info=await deezerJson(`https://api.deezer.com/${type}/${id}`);
  const name=String(info.title||`Deezer ${type}`);const items=[];let next=`https://api.deezer.com/${type}/${id}/tracks?limit=100`;let pages=0;
  while(next&&pages<100){const page=await deezerJson(next);for(const song of page.data||[]){if(song?.title&&song?.artist?.name)items.push({title:String(song.title),artist:String(song.artist.name),album:type==='album'?name:String(song.album?.title||''),duration:Number(song.duration)||0});}next=typeof page.next==='string'&&page.next.startsWith('https://api.deezer.com/')?page.next:null;pages++;}
  if(!items.length)throw new Error(`That Deezer ${type} has no publicly readable tracks.`);
  return {name,provider:'Deezer',items,cover:info.picture_xl||info.cover_xl||null,warnings:[]};
}
async function fetchPublicMusicLink(input,youtubeMusic) {
  const original=extractLink(input);if(!original)throw new Error('Paste a Spotify, Apple Music, Deezer or YouTube Music share link.');
  let url=original;
  if(/^https?:\/\//i.test(url)){
    const host=new URL(url).hostname.toLowerCase();
    if(['spotify.link','spotify.app.link','deezer.page.link','link.deezer.com'].includes(host)){const response=await request(url,{label:'Music share link'});url=response.url||url;}
  }
  const spotify=SPOTIFY.exec(url);
  if(spotify){const [,type,id]=spotify;const response=await request(`https://open.spotify.com/embed/${type}/${id}`,{label:'Spotify'});return parseSpotifyEmbed(await response.text(),type);}
  const apple=APPLE.exec(url);
  if(apple){const [,type]=apple;const response=await request(url.split('#')[0],{label:'Apple Music'});return parseApplePage(await response.text(),type);}
  const deezer=DEEZER.exec(url);if(deezer)return fetchDeezer(url,deezer);
  const browse=YT_BROWSE.exec(url),list=YT_LIST.exec(url);
  if(browse||list){
    const id=browse?.[1]||list?.[1];
    if(id.startsWith('MPREb_')){const result=await youtubeMusic.loadAlbum(id);return {name:result.title,provider:'YouTube Music',tracks:result.tracks,cover:result.artwork,warnings:[]};}
    const result=await youtubeMusic.loadPlaylist(id.replace(/^VL/,''));return {name:result.name,provider:'YouTube Music',tracks:result.tracks,cover:result.tracks?.[0]?.artwork||null,warnings:[]};
  }
  throw new Error('Unsupported link. Paste a public Spotify, Apple Music, Deezer or YouTube Music playlist/album URL.');
}

module.exports={extractLink,parseSpotifyEmbed,parseApplePage,fetchPublicMusicLink};
