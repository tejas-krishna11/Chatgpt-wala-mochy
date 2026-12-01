#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod downloads;
mod integrations;
mod library;
mod link;
mod local;
mod lyrics;
mod menu;
mod metadata;
mod modules;
mod palette;
mod profiles;
mod sources;
mod updater;
mod youtube;

use crate::library::{AppSettings, Library, LibrarySnapshot, LocalPlaylist, PlayerSession, ProviderMeta};
use crate::link::{DeviceView, LinkHub, LinkStateView, PairingView, PlayerMirror, RemoteFile, RemoteView};
use crate::local::LocalMusic;
use crate::downloads::{DownloadManager, DownloadedTrack};
use crate::lyrics::models::{
    Lyrics, LyricsCandidate, LyricsOutcome, LyricsProvider, LyricsQuery, ProviderScanResult, Script,
};
use crate::lyrics::parser::LyricsParser;
use crate::lyrics::service::{populate_ruby_from_subline, LyricsService};
use crate::modules::{ModuleManager, ModuleManifest, WebModule};
use crate::palette::{Palette, PaletteCache};
use crate::integrations::{
    DiscordCustomActivity, IntegrationsService, ListenRoomState, ListenRoomStatus, SponsorSegment,
    DISCORD_CLIENT_ID, LASTFM_KEY, LASTFM_SECRET,
};
use crate::metadata::{AboutSongInfo, CanvasResult, MetadataService};
use crate::sources::SourceResolver;
use base64::Engine;
use crate::youtube::innertube::InnerTube;
use crate::youtube::models::*;
use crate::youtube::proxy::ExternalStreamEntry;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use tokio::sync::RwLock;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_dialog::DialogExt;

pub struct AppState {
    pub innertube: Arc<InnerTube>,
    pub lyrics: Arc<LyricsService>,
    pub library: Arc<Library>,
    pub local: Arc<LocalMusic>,
    pub link: Arc<LinkHub>,
    pub palettes: PaletteCache,
    pub sources: Arc<SourceResolver>,
    pub metadata: Arc<MetadataService>,
    pub integrations: Arc<IntegrationsService>,
    pub ext_streams: Arc<RwLock<HashMap<String, ExternalStreamEntry>>>,
    pub downloads: Arc<DownloadManager>,
    pub modules: Arc<ModuleManager>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoverPick {
    pub seed: SongItem,
    pub seed_liked: bool,
    pub recommendation: SongItem,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InitData {
    pub proxy_port: u16,
    pub platform: String,
    pub settings: AppSettings,
    pub providers: Vec<ProviderMeta>,
    pub library: LibrarySnapshot,
    pub session: Option<PlayerSession>,
    pub device_id: String,
    pub device_name: String,
    // the first name on this computer's account, for the home page's hello
    pub user_name: String,
}

#[tauri::command]
async fn app_init(state: State<'_, AppState>) -> Result<InitData, String> {
    let mut proxy_port = state.innertube.get_proxy_port().await;
    for _ in 0..100 {
        if proxy_port != 0 {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(20)).await;
        proxy_port = state.innertube.get_proxy_port().await;
    }
    let settings = state.library.get_settings().await;
    let providers = settings.provider_metas();
    let library = state.library.snapshot().await;
    let session = state.library.get_session().await;
    let it = state.innertube.clone();
    tokio::spawn(async move {
        it.ensure_visitor_data().await;
    });
    state.link.window_shown();
    Ok(InitData {
        proxy_port,
        platform: std::env::consts::OS.to_string(),
        settings,
        providers,
        library,
        session,
        device_id: state.link.id().to_string(),
        device_name: state.link.name().await,
        user_name: first_name(),
    })
}

fn first_name() -> String {
    whoami::realname()
        .ok()
        .and_then(|name| name.split_whitespace().next().map(str::to_string))
        .unwrap_or_default()
}

#[tauri::command]
async fn yt_home(
    state: State<'_, AppState>,
    params: Option<String>,
) -> Result<HomePage, String> {
    state.innertube.home(params.as_deref()).await
}

#[tauri::command]
async fn yt_home_continuation(
    state: State<'_, AppState>,
    token: String,
) -> Result<HomePage, String> {
    state.innertube.home_continuation(&token).await
}

#[tauri::command]
async fn yt_discover(
    state: State<'_, AppState>,
    seeds: Vec<SongItem>,
    liked_ids: Vec<String>,
    known_ids: Vec<String>,
) -> Result<Vec<DiscoverPick>, String> {
    let liked_set: HashSet<String> = liked_ids.into_iter().collect();
    let mut taken: HashSet<String> = known_ids.into_iter().collect();
    let mut handles = Vec::new();
    for seed in seeds.into_iter().filter(|s| s.source.is_none()).take(4) {
        let it = state.innertube.clone();
        handles.push(tokio::spawn(async move {
            let items = it
                .next(
                    WatchEndpoint {
                        video_id: Some(seed.id.clone()),
                        playlist_id: None,
                        params: None,
                        index: None,
                    },
                    None,
                )
                .await
                .map(|r| r.items)
                .unwrap_or_default();
            (seed, items)
        }));
    }

    let mut picks = Vec::new();
    for h in handles {
        if let Ok((seed, items)) = h.await {
            if let Some(pick) = items
                .into_iter()
                .find(|i| i.id != seed.id && !taken.contains(&i.id) && !i.thumbnail.is_empty())
            {
                taken.insert(pick.id.clone());
                let seed_liked = liked_set.contains(&seed.id);
                picks.push(DiscoverPick {
                    seed,
                    seed_liked,
                    recommendation: pick,
                });
            }
        }
    }
    Ok(picks)
}

#[tauri::command]
async fn yt_search_suggestions(
    state: State<'_, AppState>,
    input: String,
) -> Result<SearchSuggestions, String> {
    state.innertube.search_suggestions(&input).await
}

#[tauri::command]
async fn yt_search_summary(
    state: State<'_, AppState>,
    query: String,
) -> Result<SearchSummary, String> {
    state.innertube.search_summary(&query).await
}

#[tauri::command]
async fn yt_search(
    state: State<'_, AppState>,
    query: String,
    filter: String,
) -> Result<SearchResult, String> {
    state.innertube.search(&query, &filter).await
}

#[tauri::command]
async fn yt_search_continuation(
    state: State<'_, AppState>,
    token: String,
) -> Result<SearchResult, String> {
    state.innertube.search_continuation(&token).await
}

#[tauri::command]
async fn yt_album(state: State<'_, AppState>, browse_id: String) -> Result<AlbumPage, String> {
    state.innertube.album(&browse_id).await
}

#[tauri::command]
async fn yt_artist(state: State<'_, AppState>, browse_id: String) -> Result<ArtistPage, String> {
    state.innertube.artist(&browse_id).await
}

#[tauri::command]
async fn yt_playlist(
    state: State<'_, AppState>,
    playlist_id: String,
) -> Result<PlaylistPage, String> {
    state.innertube.playlist(&playlist_id).await
}

#[tauri::command]
async fn yt_playlist_continuation(
    state: State<'_, AppState>,
    token: String,
) -> Result<(Vec<SongItem>, Option<String>), String> {
    state.innertube.playlist_continuation(&token).await
}

#[tauri::command]
async fn yt_browse_section(
    state: State<'_, AppState>,
    browse_id: String,
    params: Option<String>,
) -> Result<Vec<YTItem>, String> {
    state
        .innertube
        .browse_section(&browse_id, params.as_deref())
        .await
}

#[tauri::command]
async fn yt_moods(state: State<'_, AppState>) -> Result<Vec<MoodSection>, String> {
    state.innertube.moods_and_genres().await
}

#[tauri::command]
async fn yt_next(
    state: State<'_, AppState>,
    endpoint: WatchEndpoint,
    continuation: Option<String>,
) -> Result<NextResult, String> {
    state.innertube.next(endpoint, continuation).await
}

#[tauri::command]
async fn yt_stream(
    state: State<'_, AppState>,
    video_id: String,
    prefer_high_quality: bool,
    quality: Option<String>,
    force_refresh: Option<bool>,
) -> Result<StreamInfo, String> {
    if force_refresh == Some(true) {
        state.innertube.invalidate_stream(&video_id).await;
    }
    state
        .innertube
        .stream_with_quality(&video_id, prefer_high_quality, quality.as_deref())
        .await
}

#[tauri::command]
async fn lyrics_get(
    state: State<'_, AppState>,
    song: SongItem,
    duration: Option<i64>,
    lyrics_browse_id: Option<String>,
) -> Result<LyricsOutcome, String> {
    if song.source.as_deref() == Some("local") {
        if let Some(raw) = state.local.sidecar_lyrics(&song.id).await {
            if let Some(mut lyrics) = LyricsParser::parse(&raw, LyricsProvider::LrcLib) {
                lyrics.provider_name = "Lyrics file".into();
                return Ok(LyricsOutcome { best: Some(lyrics), candidates: Vec::new() });
            }
        }
        if let Some(raw) = state.local.embedded_lyrics(&song.id).await {
            if let Some(mut lyrics) = LyricsParser::parse(&raw, LyricsProvider::LrcLib) {
                lyrics.provider_name = "Embedded lyrics".into();
                return Ok(LyricsOutcome { best: Some(lyrics), candidates: Vec::new() });
            }
        }
    }
    let settings = state.library.get_settings().await;
    let order_first = settings
        .prefs
        .get("lyricsOrderFirst")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let enabled = providers_for(&song, settings.ordered_enabled_providers());
    let query = LyricsQuery::from_song(&song, duration, lyrics_browse_id);
    let mut outcome = state.lyrics.lyrics(query, &enabled, order_first).await;

    let web_modules = modules::load_web_modules(&state.library.data_dir());
    let track = modules::WebModuleTrack {
        title: song.title.clone(),
        artist: song.artist_names(),
        album: song.album.as_ref().map(|a| a.name.clone()),
        duration_secs: duration.or(song.duration),
    };
    for m in web_modules.iter().filter(|m| m.enabled && m.has_lyrics()) {
        if let Some(mut lyr) =
            modules::query_web_module_lyrics(&state.innertube.http, m, &track).await
        {
            lyr.provider = LyricsProvider::Module;
            lyr.provider_name = m.name.clone();
            populate_ruby_from_subline(&mut lyr);
            let sample: String = lyr
                .lines
                .iter()
                .take(40)
                .map(|l| l.text.as_str())
                .collect::<Vec<_>>()
                .join(" ");
            let cand = LyricsCandidate {
                id: format!("module:{}", m.id),
                provider: LyricsProvider::Module,
                provider_name: m.name.clone(),
                lyrics: lyr.clone(),
                order: outcome.candidates.len(),
                script: Script::dominant(&sample),
            };
            outcome.candidates.push(cand);
            let should_prefer = match &outcome.best {
                None => true,
                Some(current) => lyr.sync > current.sync,
            };
            if should_prefer {
                outcome.best = Some(lyr);
            }
        }
    }

    Ok(outcome)
}

// youtube's own sources only know youtube's songs
fn providers_for(song: &SongItem, enabled: Vec<LyricsProvider>) -> Vec<LyricsProvider> {
    if song.source.is_none() {
        return enabled;
    }
    enabled
        .into_iter()
        .filter(|p| !matches!(p, LyricsProvider::YouTubeSubtitle | LyricsProvider::YouTubeMusic | LyricsProvider::YouTubeCaptions))
        .collect()
}

#[tauri::command]
async fn lyrics_all_candidates(
    state: State<'_, AppState>,
    song: SongItem,
    duration: Option<i64>,
    lyrics_browse_id: Option<String>,
) -> Result<Vec<LyricsCandidate>, String> {
    let mut extra = Vec::new();
    if song.source.as_deref() == Some("local") {
        if let Some(raw) = state.local.sidecar_lyrics(&song.id).await {
            if let Some(mut lyrics) = LyricsParser::parse(&raw, LyricsProvider::LrcLib) {
                lyrics.provider_name = "Lyrics file".into();
                let sample: String = lyrics
                    .lines
                    .iter()
                    .take(40)
                    .map(|l| l.text.as_str())
                    .collect::<Vec<_>>()
                    .join(" ");
                extra.push(LyricsCandidate {
                    id: "local-sidecar".to_string(),
                    provider: LyricsProvider::LrcLib,
                    provider_name: "Lyrics file".to_string(),
                    lyrics,
                    order: 0,
                    script: Script::dominant(&sample),
                });
            }
        }
        if let Some(raw) = state.local.embedded_lyrics(&song.id).await {
            if let Some(mut lyrics) = LyricsParser::parse(&raw, LyricsProvider::LrcLib) {
                lyrics.provider_name = "Embedded lyrics".into();
                let sample: String = lyrics
                    .lines
                    .iter()
                    .take(40)
                    .map(|l| l.text.as_str())
                    .collect::<Vec<_>>()
                    .join(" ");
                extra.push(LyricsCandidate {
                    id: "local-embedded".to_string(),
                    provider: LyricsProvider::LrcLib,
                    provider_name: "Embedded lyrics".to_string(),
                    lyrics,
                    order: 0,
                    script: Script::dominant(&sample),
                });
            }
        }
    }
    let settings = state.library.get_settings().await;
    let enabled = providers_for(&song, settings.ordered_enabled_providers());
    let query = LyricsQuery::from_song(&song, duration, lyrics_browse_id);
    let mut list = state.lyrics.all_candidates(query, &enabled).await;
    extra.extend(list.drain(..));
    Ok(extra)
}

#[tauri::command]
async fn lyrics_choose(
    state: State<'_, AppState>,
    video_id: String,
    lyrics: Lyrics,
) -> Result<(), String> {
    state.lyrics.choose(lyrics, &video_id).await;
    Ok(())
}

#[tauri::command]
async fn lyrics_forget(state: State<'_, AppState>, video_id: String) -> Result<(), String> {
    state.lyrics.forget(&video_id).await;
    Ok(())
}

#[tauri::command]
async fn lib_snapshot(state: State<'_, AppState>) -> Result<LibrarySnapshot, String> {
    Ok(state.library.snapshot().await)
}

#[tauri::command]
async fn lib_toggle_like(
    state: State<'_, AppState>,
    song: SongItem,
) -> Result<LibrarySnapshot, String> {
    state.library.toggle_like(song).await;
    Ok(state.library.snapshot().await)
}

#[tauri::command]
async fn lib_record_play(
    state: State<'_, AppState>,
    song: SongItem,
) -> Result<LibrarySnapshot, String> {
    state.library.record_play(song).await;
    Ok(state.library.snapshot().await)
}

#[tauri::command]
async fn lib_create_playlist(
    state: State<'_, AppState>,
    name: String,
) -> Result<(LocalPlaylist, LibrarySnapshot), String> {
    let playlist = state.library.create_playlist(name).await;
    let snap = state.library.snapshot().await;
    Ok((playlist, snap))
}

#[tauri::command]
async fn lib_rename_playlist(
    state: State<'_, AppState>,
    id: String,
    name: String,
) -> Result<LibrarySnapshot, String> {
    state.library.rename_playlist(&id, name).await;
    Ok(state.library.snapshot().await)
}

#[tauri::command]
async fn lib_toggle_pin(
    state: State<'_, AppState>,
    id: String,
) -> Result<LibrarySnapshot, String> {
    state.library.toggle_pin(&id).await;
    Ok(state.library.snapshot().await)
}

#[tauri::command]
async fn lib_delete_playlist(
    state: State<'_, AppState>,
    id: String,
) -> Result<LibrarySnapshot, String> {
    state.library.delete_playlist(&id).await;
    Ok(state.library.snapshot().await)
}

#[tauri::command]
async fn lib_add_to_playlist(
    state: State<'_, AppState>,
    song: SongItem,
    playlist_id: String,
) -> Result<LibrarySnapshot, String> {
    state.library.add_to_playlist(song, &playlist_id).await;
    Ok(state.library.snapshot().await)
}

#[tauri::command]
async fn lib_remove_from_playlist(
    state: State<'_, AppState>,
    song_id: String,
    playlist_id: String,
) -> Result<LibrarySnapshot, String> {
    state
        .library
        .remove_from_playlist(&song_id, &playlist_id)
        .await;
    Ok(state.library.snapshot().await)
}

#[tauri::command]
async fn lib_clear_history(state: State<'_, AppState>) -> Result<LibrarySnapshot, String> {
    state.library.clear_history().await;
    Ok(state.library.snapshot().await)
}

#[tauri::command]
async fn lib_songs_by_ids(
    state: State<'_, AppState>,
    ids: Vec<String>,
) -> Result<Vec<SongItem>, String> {
    Ok(state.library.songs_by_ids(&ids).await)
}

#[tauri::command]
async fn lib_save_session(
    state: State<'_, AppState>,
    session: PlayerSession,
) -> Result<(), String> {
    state.library.save_session(session).await;
    Ok(())
}

#[tauri::command]
async fn settings_update(
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<(AppSettings, Vec<ProviderMeta>), String> {
    let before = state.library.get_settings().await;
    let updated = state.library.update_settings(settings).await;
    if before.shared_folders != updated.shared_folders {
        let local = state.local.clone();
        let folders = updated.shared_folders.clone();
        tokio::spawn(async move {
            local.rescan(folders).await;
        });
    }
    if before.ytm_cookie != updated.ytm_cookie {
        state.innertube.set_cookie(updated.ytm_cookie.clone()).await;
    }
    let metas = updated.provider_metas();
    Ok((updated, metas))
}

// ------------------------------------------------------------------ the link

#[tauri::command]
async fn link_state(state: State<'_, AppState>) -> Result<LinkStateView, String> {
    Ok(state.link.state().await)
}

#[tauri::command]
async fn link_pairing_open(state: State<'_, AppState>) -> Result<PairingView, String> {
    state.link.open_pairing().await
}

#[tauri::command]
async fn link_pairing_close(state: State<'_, AppState>) -> Result<(), String> {
    state.link.close_pairing().await;
    Ok(())
}

#[tauri::command]
async fn link_pair(
    state: State<'_, AppState>,
    peer_id: Option<String>,
    address: Option<String>,
    code: String,
) -> Result<DeviceView, String> {
    state.link.pair(peer_id, address, code).await
}

#[tauri::command]
async fn link_unlink(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.link.unlink(&id).await;
    Ok(())
}

#[tauri::command]
async fn link_update_device(state: State<'_, AppState>, id: String, patch: Value) -> Result<bool, String> {
    Ok(state.link.update_device(&id, patch).await)
}

// one device, or every one that's around when no id is given
#[tauri::command]
async fn link_sync(state: State<'_, AppState>, id: Option<String>) -> Result<String, String> {
    match id {
        Some(id) => state.link.sync(&id).await,
        None => {
            let view = state.link.state().await;
            let mut done = Vec::new();
            for d in view.devices.into_iter().filter(|d| d.live && d.kind != "tv") {
                if state.link.sync(&d.id).await.is_ok() {
                    done.push(d.name);
                }
            }
            if done.is_empty() {
                Err("No device is around to sync with".into())
            } else {
                Ok(format!("Synced with {}", done.join(", ")))
            }
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DeviceFiles {
    id: String,
    name: String,
    files: Vec<RemoteFile>,
}

#[tauri::command]
async fn link_files(state: State<'_, AppState>, id: Option<String>) -> Result<Vec<DeviceFiles>, String> {
    let all = state.link.all_files().await;
    Ok(all
        .into_iter()
        .filter(|(d, _, _)| id.as_ref().map(|i| i == d).unwrap_or(true))
        .map(|(id, name, files)| DeviceFiles { id, name, files })
        .collect())
}

#[tauri::command]
async fn link_player_update(state: State<'_, AppState>, mirror: PlayerMirror) -> Result<(), String> {
    state.link.update_player(mirror).await;
    Ok(())
}

#[tauri::command]
async fn link_remote_start(state: State<'_, AppState>, id: String) -> Result<RemoteView, String> {
    state.link.remote_start(&id).await
}

#[tauri::command]
async fn link_remote_stop(state: State<'_, AppState>) -> Result<(), String> {
    state.link.remote_stop().await;
    Ok(())
}

#[tauri::command]
async fn link_remote_watch(state: State<'_, AppState>, open: bool) -> Result<(), String> {
    state.link.remote_watch(open);
    if open {
        state.link.poll_remote().await;
    }
    Ok(())
}

#[tauri::command]
async fn link_remote_command(state: State<'_, AppState>, action: String, position: Option<f64>) -> Result<(), String> {
    let mut body = serde_json::json!({ "action": action });
    if let Some(p) = position {
        body["position"] = serde_json::json!((p * 1000.0) as i64);
    }
    state.link.remote_call("/control", Some(body)).await?;
    state.link.poll_remote().await;
    Ok(())
}

#[tauri::command]
async fn link_remote_play(
    state: State<'_, AppState>,
    songs: Vec<SongItem>,
    index: usize,
    position: Option<f64>,
    mode: Option<String>,
    title: Option<String>,
) -> Result<(), String> {
    state
        .link
        .remote_play(songs, index, position.unwrap_or(0.0), mode.as_deref().unwrap_or("play"), title)
        .await
}

#[tauri::command]
async fn link_remote_queue(state: State<'_, AppState>, action: String, index: i64) -> Result<(), String> {
    let path = if action == "remove" { "/remove" } else { "/jump" };
    state.link.remote_call(path, Some(serde_json::json!({ "index": index }))).await?;
    state.link.poll_remote().await;
    Ok(())
}

#[tauri::command]
async fn link_remote_settings(state: State<'_, AppState>, key: Option<String>, value: Option<Value>) -> Result<Value, String> {
    let body = key.map(|k| serde_json::json!({ "key": k, "value": value.unwrap_or(Value::Null) }));
    state.link.remote_call("/settings", body).await
}

// ------------------------------------------------------------------ songs on this computer

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LocalTrackView {
    song: SongItem,
    quality: String,
    bytes: u64,
    path: String,
}

#[tauri::command]
async fn local_tracks(state: State<'_, AppState>) -> Result<Vec<LocalTrackView>, String> {
    Ok(state
        .local
        .all()
        .await
        .into_iter()
        .map(|t| LocalTrackView { song: t.song(), quality: t.quality(), bytes: t.bytes, path: t.path })
        .collect())
}

#[tauri::command]
async fn local_rescan(state: State<'_, AppState>) -> Result<usize, String> {
    let folders = state.library.get_settings().await.shared_folders;
    Ok(state.local.rescan(folders).await)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct StorageStatsView {
    data_dir: String,
    library_bytes: u64,
    local_track_count: usize,
    local_audio_bytes: u64,
    stream_cache_count: usize,
    lyrics_cache_count: usize,
    palette_cache_count: usize,
}

#[tauri::command]
async fn storage_stats(state: State<'_, AppState>) -> Result<StorageStatsView, String> {
    let local_all = state.local.all().await;
    let local_audio_bytes: u64 = local_all.iter().map(|t| t.bytes).sum();
    Ok(StorageStatsView {
        data_dir: state.library.data_dir().to_string_lossy().into_owned(),
        library_bytes: state.library.store_size_bytes(),
        local_track_count: local_all.len(),
        local_audio_bytes,
        stream_cache_count: state.innertube.stream_cache_len().await,
        lyrics_cache_count: state.lyrics.cache_len().await,
        palette_cache_count: state.palettes.len(),
    })
}

#[tauri::command]
async fn clear_app_caches(state: State<'_, AppState>) -> Result<usize, String> {
    let a = state.innertube.clear_stream_cache().await;
    let b = state.lyrics.clear_cache().await;
    let c = state.palettes.clear();
    Ok(a + b + c)
}

#[tauri::command]
async fn pick_local_folder(app: AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog().file().pick_folder(move |folder| {
        let _ = tx.send(folder.and_then(|f| f.into_path().ok()).map(|p| p.to_string_lossy().into_owned()));
    });
    rx.await.map_err(|_| "Folder picker canceled".to_string())
}

#[tauri::command]
async fn export_user_data(app: AppHandle, state: State<'_, AppState>) -> Result<bool, String> {
    let json = state.library.export_json().await?;
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_file_name("mochy-backup.json")
        .add_filter("JSON", &["json"])
        .save_file(move |file| {
            let _ = tx.send(file.and_then(|f| f.into_path().ok()));
        });
    let Some(path) = rx.await.ok().flatten() else {
        return Ok(false);
    };
    tokio::fs::write(path, json).await.map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
async fn import_user_data(app: AppHandle, state: State<'_, AppState>) -> Result<Option<(AppSettings, LibrarySnapshot)>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("JSON", &["json"])
        .pick_file(move |file| {
            let _ = tx.send(file.and_then(|f| f.into_path().ok()));
        });
    let Some(path) = rx.await.ok().flatten() else {
        return Ok(None);
    };
    let raw = tokio::fs::read_to_string(path).await.map_err(|e| e.to_string())?;
    let snap = state.library.import_json(&raw).await?;
    let settings = state.library.get_settings().await;
    Ok(Some((settings, snap)))
}

// ------------------------------------------------------------------ cover colours

// youtube's covers come in any size; a small one is all a 24x24 squeeze needs
fn small_cover(url: &str) -> String {
    if url.contains("googleusercontent.com") || url.contains("ggpht.com") {
        if let Some(pos) = url.rfind('=') {
            return format!("{}=w96-h96-l90-rj", &url[..pos]);
        }
    }
    url.to_string()
}

#[tauri::command]
async fn cover_palette(state: State<'_, AppState>, url: String) -> Result<Option<Palette>, String> {
    if url.is_empty() {
        return Ok(None);
    }
    if let Some(hit) = state.palettes.get(&url) {
        return Ok(Some(hit));
    }
    let bytes: Option<Vec<u8>> = if let Some(id) = url.strip_prefix("local-art:") {
        state.local.art(id).await.map(|(b, _)| b)
    } else if let Some(rest) = url.strip_prefix("link-art:") {
        let (device, file) = rest.split_once(':').unwrap_or((rest, ""));
        match state.link.file_url(device, &format!("/art/{}", file)).await {
            Some(u) => match state.link.stream_client().get(u).send().await {
                Ok(r) => r.bytes().await.ok().map(|b| b.to_vec()),
                Err(_) => None,
            },
            None => None,
        }
    } else {
        match state.innertube.http.get(small_cover(&url)).send().await {
            Ok(r) => r.bytes().await.ok().map(|b| b.to_vec()),
            Err(_) => None,
        }
    };
    let Some(bytes) = bytes else { return Ok(None) };
    let palette = tokio::task::spawn_blocking(move || palette::from_bytes(&bytes)).await.ok().flatten();
    if let Some(p) = &palette {
        state.palettes.put(url, p.clone());
    }
    Ok(palette)
}

// ------------------------------------------------------------------ Mochy Music parity commands

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedSourceView {
    pub source: String,
    pub url: String,
    pub proxy_url: String,
    pub format_label: String,
    pub codec: String,
    pub bitrate_kbps: Option<u32>,
    pub sample_rate_hz: Option<u32>,
    pub bit_depth: Option<u8>,
    pub content_type: String,
}

#[tauri::command]
async fn source_resolve(
    state: State<'_, AppState>,
    title: String,
    artist: String,
    duration: Option<u64>,
    preferred_sources: Vec<String>,
    quality: Option<String>,
    custom_servers: Option<Vec<String>>,
) -> Result<Option<ResolvedSourceView>, String> {
    let q = quality.unwrap_or_else(|| "high".to_string());
    let servers = custom_servers.unwrap_or_default();
    let Some(resolved) = state
        .sources
        .resolve(&title, &artist, duration, &preferred_sources, &q, &servers)
        .await
    else {
        let web_modules = modules::load_web_modules(&state.library.data_dir());
        let track = modules::WebModuleTrack {
            title: title.clone(),
            artist: artist.clone(),
            album: None,
            duration_secs: duration.map(|d| d as i64),
        };
        for m in web_modules.iter().filter(|m| m.enabled && m.plays_songs()) {
            if let Some(found) =
                modules::query_web_module_stream(&state.innertube.http, m, &track).await
            {
                let fmt_lower = found.format.trim().to_ascii_lowercase();
                let (codec, content_type, format_label) = if fmt_lower.contains("flac") {
                    ("flac".to_string(), "audio/flac".to_string(), "FLAC".to_string())
                } else if fmt_lower.contains("mp3") || fmt_lower.contains("mpeg") {
                    ("mp3".to_string(), "audio/mpeg".to_string(), "MP3".to_string())
                } else if fmt_lower.contains("opus") || fmt_lower.contains("webm") {
                    ("opus".to_string(), "audio/webm".to_string(), "OPUS".to_string())
                } else if fmt_lower.contains("ogg") {
                    ("ogg".to_string(), "audio/ogg".to_string(), "OGG".to_string())
                } else if fmt_lower.contains("wav") {
                    ("wav".to_string(), "audio/wav".to_string(), "WAV".to_string())
                } else {
                    let c = if fmt_lower.is_empty() {
                        "aac".to_string()
                    } else {
                        fmt_lower
                    };
                    let label = c.to_ascii_uppercase();
                    (c, "audio/mp4".to_string(), label)
                };
                let key = uuid::Uuid::new_v4().to_string();
                {
                    let mut map = state.ext_streams.write().await;
                    if map.len() > 256 {
                        map.clear();
                    }
                    map.insert(
                        key.clone(),
                        ExternalStreamEntry {
                            url: found.url.clone(),
                            headers: Vec::new(),
                            content_type: content_type.clone(),
                        },
                    );
                }
                let port = state.innertube.get_proxy_port().await;
                let proxy_url = if port != 0 {
                    format!("http://127.0.0.1:{}/ext-stream/{}", port, key)
                } else {
                    found.url.clone()
                };
                return Ok(Some(ResolvedSourceView {
                    source: format!("module:{}", found.module),
                    url: found.url,
                    proxy_url,
                    format_label,
                    codec,
                    bitrate_kbps: None,
                    sample_rate_hz: None,
                    bit_depth: None,
                    content_type,
                }));
            }
        }
        return Ok(None);
    };
    let key = uuid::Uuid::new_v4().to_string();
    {
        let mut map = state.ext_streams.write().await;
        if map.len() > 256 {
            map.clear();
        }
        map.insert(
            key.clone(),
            ExternalStreamEntry {
                url: resolved.url.clone(),
                headers: resolved.headers.clone(),
                content_type: resolved.content_type.clone(),
            },
        );
    }
    let port = state.innertube.get_proxy_port().await;
    let proxy_url = if port != 0 {
        format!("http://127.0.0.1:{}/ext-stream/{}", port, key)
    } else {
        resolved.url.clone()
    };
    Ok(Some(ResolvedSourceView {
        source: resolved.source,
        url: resolved.url,
        proxy_url,
        format_label: resolved.format_label,
        codec: resolved.codec,
        bitrate_kbps: resolved.bitrate_kbps,
        sample_rate_hz: resolved.sample_rate_hz,
        bit_depth: resolved.bit_depth,
        content_type: resolved.content_type,
    }))
}

#[tauri::command]
async fn meta_about_song(
    state: State<'_, AppState>,
    title: String,
    artist: String,
    album: Option<String>,
    duration: Option<u64>,
    preferred: Option<String>,
) -> Result<AboutSongInfo, String> {
    let pref = preferred.unwrap_or_else(|| "auto".to_string());
    state
        .metadata
        .about_song(&title, &artist, album.as_deref(), duration, &pref)
        .await
}

#[tauri::command]
async fn meta_find_canvas(
    state: State<'_, AppState>,
    title: String,
    artist: String,
    album: Option<String>,
    duration: Option<u64>,
    preferred: Option<String>,
) -> Result<Option<CanvasResult>, String> {
    let pref = preferred.unwrap_or_else(|| "auto".to_string());
    Ok(state
        .metadata
        .find_canvas(&title, &artist, album.as_deref(), duration, &pref)
        .await)
}

#[tauri::command]
async fn lib_set_song_edit(
    state: State<'_, AppState>,
    song_id: String,
    edit: Value,
) -> Result<(), String> {
    state.library.set_song_edit(song_id, edit).await;
    Ok(())
}

#[tauri::command]
async fn lib_remove_song_edit(
    state: State<'_, AppState>,
    song_id: String,
) -> Result<(), String> {
    state.library.remove_song_edit(&song_id).await;
    Ok(())
}

#[tauri::command]
async fn lib_set_lyrics_offset(
    state: State<'_, AppState>,
    song_id: String,
    offset_ms: i64,
) -> Result<(), String> {
    state.library.set_lyrics_offset(song_id, offset_ms).await;
    Ok(())
}

#[tauri::command]
async fn lyrics_translate(
    state: State<'_, AppState>,
    lines: Vec<String>,
    target_lang: String,
    provider: Option<String>,
    api_key: Option<String>,
    model: Option<String>,
) -> Result<Vec<String>, String> {
    let prov = provider.unwrap_or_else(|| "google".to_string());
    state
        .integrations
        .translate_lyrics(lines, &target_lang, &prov, api_key.as_deref(), model.as_deref())
        .await
}

#[tauri::command]
async fn lyrics_romanize(
    state: State<'_, AppState>,
    lines: Vec<String>,
) -> Result<Vec<String>, String> {
    Ok(state.integrations.romanize_lines(lines).await)
}

#[tauri::command]
async fn scrobble_auth(
    state: State<'_, AppState>,
    service: String,
    api_key: String,
    api_secret: String,
    username: String,
    password: String,
) -> Result<String, String> {
    state
        .integrations
        .scrobble_auth(&service, &api_key, &api_secret, &username, &password)
        .await
}

#[tauri::command]
async fn scrobble_now_playing(
    state: State<'_, AppState>,
    service: String,
    api_key: String,
    api_secret: String,
    session_key: String,
    token: String,
    title: String,
    artist: String,
    album: Option<String>,
    duration: Option<u64>,
) -> Result<(), String> {
    state
        .integrations
        .scrobble_now_playing(
            &service,
            &api_key,
            &api_secret,
            &session_key,
            &token,
            &title,
            &artist,
            album.as_deref(),
            duration,
        )
        .await
}

#[tauri::command]
async fn scrobble_track(
    state: State<'_, AppState>,
    service: String,
    api_key: String,
    api_secret: String,
    session_key: String,
    token: String,
    title: String,
    artist: String,
    album: Option<String>,
    duration: Option<u64>,
    timestamp: i64,
) -> Result<(), String> {
    state
        .integrations
        .scrobble_track(
            &service,
            &api_key,
            &api_secret,
            &session_key,
            &token,
            &title,
            &artist,
            album.as_deref(),
            duration,
            timestamp,
        )
        .await
}

#[tauri::command]
async fn discord_update(
    state: State<'_, AppState>,
    client_id: Option<String>,
    title: String,
    artist: String,
    album: Option<String>,
    cover_url: Option<String>,
    is_playing: bool,
    start_ts: Option<i64>,
    end_ts: Option<i64>,
) -> Result<(), String> {
    let cid = client_id.unwrap_or_else(|| "1327574351115763712".to_string());
    state
        .integrations
        .discord_update(
            &cid,
            &title,
            &artist,
            album.as_deref(),
            cover_url.as_deref(),
            is_playing,
            start_ts,
            end_ts,
        )
        .await
}

#[tauri::command]
async fn discord_clear(state: State<'_, AppState>) -> Result<(), String> {
    state.integrations.discord_clear().await
}

#[tauri::command]
async fn webdav_upload(
    state: State<'_, AppState>,
    url: String,
    username: String,
    password: String,
    filename: String,
) -> Result<(), String> {
    let json = state.library.export_json().await?;
    state
        .integrations
        .webdav_upload(&url, &username, &password, &filename, json)
        .await
}

#[tauri::command]
async fn webdav_download(
    state: State<'_, AppState>,
    url: String,
    username: String,
    password: String,
    filename: String,
) -> Result<Option<(AppSettings, LibrarySnapshot)>, String> {
    let raw = state
        .integrations
        .webdav_download(&url, &username, &password, &filename)
        .await?;
    let snap = state.library.import_json(&raw).await?;
    let settings = state.library.get_settings().await;
    Ok(Some((settings, snap)))
}

#[tauri::command]
async fn csv_export(app: AppHandle, state: State<'_, AppState>) -> Result<bool, String> {
    let snap = state.library.snapshot().await;
    let mut rows = Vec::new();
    let mut seen = HashSet::new();
    for song in snap.liked_songs.iter().chain(snap.recent_songs.iter()) {
        if seen.insert(song.id.clone()) {
            let artists = song
                .artists
                .iter()
                .map(|a| a.name.as_str())
                .collect::<Vec<_>>()
                .join(", ");
            let album = song.album.as_ref().map(|a| a.name.clone()).unwrap_or_default();
            let dur = song.duration.and_then(|d| if d > 0 { Some(d as u64) } else { None });
            rows.push((song.id.clone(), song.title.clone(), artists, album, dur));
        }
    }
    let csv = state.integrations.export_songs_csv(&rows);
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_file_name("mochy-library.csv")
        .add_filter("CSV", &["csv"])
        .save_file(move |file| {
            let _ = tx.send(file.and_then(|f| f.into_path().ok()));
        });
    let Some(path) = rx.await.ok().flatten() else {
        return Ok(false);
    };
    tokio::fs::write(path, csv).await.map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
async fn csv_import(app: AppHandle, state: State<'_, AppState>) -> Result<Option<LibrarySnapshot>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("CSV", &["csv"])
        .pick_file(move |file| {
            let _ = tx.send(file.and_then(|f| f.into_path().ok()));
        });
    let Some(path) = rx.await.ok().flatten() else {
        return Ok(None);
    };
    let raw = tokio::fs::read_to_string(&path).await.map_err(|e| e.to_string())?;
    let tracks = state.integrations.parse_csv_tracks(&raw);
    if tracks.is_empty() {
        return Err("No valid tracks found in CSV".to_string());
    }
    let pl_name = path
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("CSV Import")
        .to_string();
    let playlist = state.library.create_playlist(pl_name).await;
    for (title, artist, _album) in tracks.into_iter().take(100) {
        let query = if artist.is_empty() {
            title.clone()
        } else {
            format!("{} {}", title, artist)
        };
        if let Ok(res) = state.innertube.search(&query, "songs").await {
            if let Some(YTItem::Song(song)) = res.items.into_iter().next() {
                state.library.add_to_playlist(song, &playlist.id).await;
            }
        }
    }
    Ok(Some(state.library.snapshot().await))
}


#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkImportSummary {
    pub provider: String,
    pub playlist_name: String,
    pub imported_count: usize,
    pub total_count: usize,
    pub warning: Option<String>,
    pub snapshot: LibrarySnapshot,
}

#[tauri::command]
async fn import_playlist_link(
    state: State<'_, AppState>,
    url: String,
) -> Result<LinkImportSummary, String> {
    let trimmed = url.trim();
    if trimmed.is_empty() {
        return Err("Paste a playlist or album link first.".to_string());
    }

    // Handle YouTube / YouTube Music playlist links directly via InnerTube
    if trimmed.contains("youtube.com") || trimmed.contains("youtu.be") {
        let list_id = regex::Regex::new(r"[?&]list=([A-Za-z0-9_-]+)")
            .ok()
            .and_then(|re| re.captures(trimmed))
            .map(|c| c[1].to_string())
            .or_else(|| {
                regex::Regex::new(r"music\.youtube\.com/(?:browse|playlist)/((?:VL|MPREb_)?[A-Za-z0-9_-]+)")
                    .ok()
                    .and_then(|re| re.captures(trimmed))
                    .map(|c| c[1].to_string())
            })
            .ok_or_else(|| "Paste a YouTube or YouTube Music playlist link with list=...".to_string())?;

        let page = state.innertube.playlist(&list_id).await?;
        let name = if page.playlist.title.is_empty() {
            "YouTube Import".to_string()
        } else {
            page.playlist.title.clone()
        };
        let total = page.songs.len();
        let playlist = state.library.create_playlist(name.clone()).await;
        for song in page.songs {
            state.library.add_to_playlist(song, &playlist.id).await;
        }
        let snapshot = state.library.snapshot().await;
        return Ok(LinkImportSummary {
            provider: "YouTube Music".to_string(),
            playlist_name: name,
            imported_count: total,
            total_count: total,
            warning: None,
            snapshot,
        });
    }

    // Handle Spotify, Apple Music, Deezer, SoundCloud
    let parsed = state.integrations.fetch_link_playlist(trimmed).await?;
    let total = parsed.tracks.len();
    let playlist = state.library.create_playlist(parsed.playlist_name.clone()).await;
    let mut imported = 0usize;
    for (title, artist, _album) in parsed.tracks.into_iter().take(150) {
        let query = if artist.is_empty() {
            title.clone()
        } else {
            format!("{} {}", title, artist)
        };
        if let Ok(res) = state.innertube.search(&query, "songs").await {
            if let Some(YTItem::Song(song)) = res.items.into_iter().next() {
                state.library.add_to_playlist(song, &playlist.id).await;
                imported += 1;
            }
        }
    }
    let snapshot = state.library.snapshot().await;
    Ok(LinkImportSummary {
        provider: parsed.provider,
        playlist_name: parsed.playlist_name,
        imported_count: imported,
        total_count: total,
        warning: parsed.warning,
        snapshot,
    })
}

// ------------------------------------------------------------------ YouTube Music Account, Downloads, Modules, Shazam & Cloud

#[tauri::command]
async fn yt_set_cookie(state: State<'_, AppState>, cookie: String) -> Result<Value, String> {
    let trimmed = cookie.trim().to_string();
    state.innertube.set_cookie(trimmed.clone()).await;
    state.library.set_ytm_cookie(trimmed).await;
    state.innertube.account_info().await
}

#[tauri::command]
async fn yt_account_info(state: State<'_, AppState>) -> Result<Value, String> {
    state.innertube.account_info().await
}

#[tauri::command]
async fn yt_sync_library(state: State<'_, AppState>) -> Result<Value, String> {
    let (liked_songs, playlists) = state.innertube.sync_liked_and_playlists().await?;
    let merged_likes = state.library.merge_ytm_liked(&liked_songs).await;
    let snapshot = state.library.snapshot().await;
    let pl_views: Vec<Value> = playlists
        .into_iter()
        .map(|(id, title)| serde_json::json!({ "id": id, "title": title }))
        .collect();
    Ok(serde_json::json!({
        "likedFetched": liked_songs.len(),
        "likedAdded": merged_likes,
        "playlists": pl_views,
        "snapshot": snapshot,
    }))
}

#[tauri::command]
async fn yt_like_remote(
    state: State<'_, AppState>,
    video_id: String,
    liked: bool,
) -> Result<(), String> {
    state.innertube.like_remote(&video_id, liked).await
}

#[tauri::command]
async fn yt_video_stream(state: State<'_, AppState>, video_id: String) -> Result<Value, String> {
    let mut info = state.innertube.video_stream(&video_id).await?;
    let port = state.innertube.get_proxy_port().await;
    if port != 0 {
        let headers: Vec<(String, String)> = info
            .get("headers")
            .and_then(|h| h.as_object())
            .map(|m| {
                m.iter()
                    .filter_map(|(k, v)| v.as_str().map(|s| (k.clone(), s.to_string())))
                    .collect()
            })
            .unwrap_or_default();

        if let Some(video_url) = info.get("videoUrl").and_then(|v| v.as_str()).map(str::to_string) {
            let key = uuid::Uuid::new_v4().to_string();
            {
                let mut map = state.ext_streams.write().await;
                if map.len() > 256 {
                    map.clear();
                }
                map.insert(
                    key.clone(),
                    ExternalStreamEntry {
                        url: video_url,
                        headers: headers.clone(),
                        content_type: "video/mp4".to_string(),
                    },
                );
            }
            if let Some(obj) = info.as_object_mut() {
                obj.insert(
                    "videoProxyUrl".to_string(),
                    Value::String(format!("http://127.0.0.1:{}/ext-stream/{}", port, key)),
                );
            }
        }

        if let Some(audio_url) = info.get("audioUrl").and_then(|v| v.as_str()).map(str::to_string) {
            let key = uuid::Uuid::new_v4().to_string();
            {
                let mut map = state.ext_streams.write().await;
                map.insert(
                    key.clone(),
                    ExternalStreamEntry {
                        url: audio_url,
                        headers,
                        content_type: "audio/mp4".to_string(),
                    },
                );
            }
            if let Some(obj) = info.as_object_mut() {
                obj.insert(
                    "audioProxyUrl".to_string(),
                    Value::String(format!("http://127.0.0.1:{}/ext-stream/{}", port, key)),
                );
            }
        }
    }
    Ok(info)
}

#[tauri::command]
async fn lib_get_transitions(state: State<'_, AppState>) -> Result<HashMap<String, Value>, String> {
    Ok(state.library.get_playlist_transitions().await)
}

#[tauri::command]
async fn lib_set_transition(
    state: State<'_, AppState>,
    key: String,
    value: Value,
) -> Result<(), String> {
    state.library.set_playlist_transition(key, value).await;
    Ok(())
}

#[tauri::command]
async fn downloads_list(state: State<'_, AppState>) -> Result<Vec<DownloadedTrack>, String> {
    Ok(state.downloads.list().await)
}

#[tauri::command]
async fn download_song(
    state: State<'_, AppState>,
    song: SongItem,
    stream_url: Option<String>,
    headers: Option<Vec<(String, String)>>,
    ext: Option<String>,
    lyrics_text: Option<String>,
) -> Result<DownloadedTrack, String> {
    let (resolved_url, resolved_headers, resolved_ext) = match stream_url.filter(|u| !u.trim().is_empty()) {
        Some(url) => (
            url,
            headers.unwrap_or_default(),
            ext.unwrap_or_else(|| "m4a".to_string()),
        ),
        None => {
            let info = state.innertube.stream(&song.id, true).await?;
            let hdrs: Vec<(String, String)> = info.headers.into_iter().collect();
            let inferred_ext = if info.codec.eq_ignore_ascii_case("opus") {
                "webm".to_string()
            } else {
                "m4a".to_string()
            };
            (info.url, hdrs, ext.unwrap_or(inferred_ext))
        }
    };

    let cover_bytes = if song.thumbnail.starts_with("http://") || song.thumbnail.starts_with("https://") {
        match state.innertube.http.get(&song.thumbnail).send().await {
            Ok(resp) if resp.status().is_success() => resp.bytes().await.ok().map(|b| b.to_vec()),
            _ => None,
        }
    } else {
        None
    };

    state
        .downloads
        .download_song(
            &state.innertube.stream_http,
            song,
            &resolved_url,
            &resolved_headers,
            &resolved_ext,
            cover_bytes,
            lyrics_text,
        )
        .await
}

#[tauri::command]
async fn download_delete(state: State<'_, AppState>, song_id: String) -> Result<(), String> {
    state.downloads.delete(&song_id).await
}

fn sanitize_filename(raw: &str) -> String {
    raw.chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '_',
            _ => c,
        })
        .collect::<String>()
        .trim()
        .to_string()
}

#[tauri::command]
async fn download_export_file(
    app: AppHandle,
    state: State<'_, AppState>,
    song_id: String,
) -> Result<bool, String> {
    let Some(track) = state.downloads.get(&song_id).await else {
        return Err("Downloaded track not found.".to_string());
    };
    let Some(src_path) = state.downloads.file_path(&song_id).await else {
        return Err("Downloaded audio file is missing on disk.".to_string());
    };
    let artist = track.song.artist_names();
    let base = if artist.is_empty() {
        track.song.title.clone()
    } else {
        format!("{} - {}", artist, track.song.title)
    };
    let default_name = format!("{}.{}", sanitize_filename(&base), track.ext);
    let ext_filter = track.ext.clone();

    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_file_name(&default_name)
        .add_filter("Audio", &[ext_filter.as_str()])
        .save_file(move |file| {
            let _ = tx.send(file.and_then(|f| f.into_path().ok()));
        });
    let Some(dest_path) = rx.await.ok().flatten() else {
        return Ok(false);
    };
    tokio::fs::copy(&src_path, &dest_path)
        .await
        .map_err(|e| format!("Failed exporting audio file: {}", e))?;
    Ok(true)
}

#[tauri::command]
async fn modules_list(state: State<'_, AppState>) -> Result<Vec<ModuleManifest>, String> {
    Ok(state.modules.list().await)
}

#[tauri::command]
async fn modules_install(
    state: State<'_, AppState>,
    manifest_json: String,
) -> Result<ModuleManifest, String> {
    state.modules.install_json(&manifest_json).await
}

#[tauri::command]
async fn modules_toggle(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<ModuleManifest, String> {
    state.modules.toggle(&id, enabled).await
}

#[tauri::command]
async fn modules_remove(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.modules.remove(&id).await
}

#[tauri::command]
async fn shazam_recognize(
    state: State<'_, AppState>,
    signature_uri: String,
    sample_ms: u64,
) -> Result<Value, String> {
    state
        .integrations
        .shazam_recognize(&signature_uri, sample_ms)
        .await
}

#[tauri::command]
async fn cloud_backup_upload(
    state: State<'_, AppState>,
    provider: String,
    access_token: String,
    path: String,
) -> Result<(), String> {
    let json = state.library.export_json().await?;
    match provider.trim().to_ascii_lowercase().as_str() {
        "dropbox" => {
            state
                .integrations
                .dropbox_upload(&access_token, &path, json)
                .await
        }
        "onedrive" => {
            state
                .integrations
                .onedrive_upload(&access_token, &path, json)
                .await
        }
        other => Err(format!("Unsupported cloud backup provider: {}", other)),
    }
}

#[tauri::command]
async fn cloud_backup_download(
    state: State<'_, AppState>,
    provider: String,
    access_token: String,
    path: String,
) -> Result<Option<(AppSettings, LibrarySnapshot)>, String> {
    let raw = match provider.trim().to_ascii_lowercase().as_str() {
        "dropbox" => {
            state
                .integrations
                .dropbox_download(&access_token, &path)
                .await?
        }
        "onedrive" => {
            state
                .integrations
                .onedrive_download(&access_token, &path)
                .await?
        }
        other => return Err(format!("Unsupported cloud backup provider: {}", other)),
    };
    let snap = state.library.import_json(&raw).await?;
    let settings = state.library.get_settings().await;
    state.innertube.set_cookie(settings.ytm_cookie.clone()).await;
    Ok(Some((settings, snap)))
}

#[tauri::command]
async fn check_app_update(
    state: State<'_, AppState>,
    repo: String,
    current_version: Option<String>,
) -> Result<Value, String> {
    let ver = current_version
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| env!("CARGO_PKG_VERSION").to_string());
    state.integrations.check_github_update(&repo, &ver).await
}

#[tauri::command]
async fn save_png_base64(
    app: AppHandle,
    data_base64: String,
    default_name: Option<String>,
) -> Result<bool, String> {
    let clean = data_base64
        .trim()
        .split_once(',')
        .map(|(_, b64)| b64)
        .unwrap_or(data_base64.trim());
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(clean)
        .map_err(|e| format!("Invalid PNG base64 data: {}", e))?;
    let file_name = default_name
        .filter(|n| !n.trim().is_empty())
        .map(|n| {
            if n.to_ascii_lowercase().ends_with(".png") {
                sanitize_filename(&n)
            } else {
                format!("{}.png", sanitize_filename(&n))
            }
        })
        .unwrap_or_else(|| "mochy-share-card.png".to_string());

    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_file_name(&file_name)
        .add_filter("PNG Image", &["png"])
        .save_file(move |file| {
            let _ = tx.send(file.and_then(|f| f.into_path().ok()));
        });
    let Some(path) = rx.await.ok().flatten() else {
        return Ok(false);
    };
    tokio::fs::write(path, bytes)
        .await
        .map_err(|e| format!("Failed saving PNG: {}", e))?;
    Ok(true)
}


// ============================================================================
// Profiles (v1.0.1)
// ============================================================================

#[tauri::command]
async fn profiles_list() -> Result<profiles::Registry, String> {
    tokio::task::spawn_blocking(profiles::load)
        .await
        .map_err(|e| format!("Failed loading profiles: {}", e))
}

#[tauri::command]
async fn profiles_create(name: String) -> Result<profiles::Profile, String> {
    tokio::task::spawn_blocking(move || profiles::create(&name))
        .await
        .map_err(|e| format!("Failed creating profile: {}", e))?
}

#[tauri::command]
async fn profiles_rename(id: String, name: String) -> Result<(), String> {
    tokio::task::spawn_blocking(move || profiles::rename(&id, &name))
        .await
        .map_err(|e| format!("Failed renaming profile: {}", e))?
}

#[tauri::command]
async fn profiles_delete(id: String) -> Result<(), String> {
    tokio::task::spawn_blocking(move || profiles::delete(&id))
        .await
        .map_err(|e| format!("Failed deleting profile: {}", e))?
}

#[tauri::command]
async fn profiles_set_active(id: String) -> Result<(), String> {
    tokio::task::spawn_blocking(move || profiles::set_active(&id))
        .await
        .map_err(|e| format!("Failed switching profile: {}", e))?
}

#[tauri::command]
async fn profiles_set_passcode(id: String, passcode: Option<String>) -> Result<(), String> {
    tokio::task::spawn_blocking(move || profiles::set_passcode(&id, passcode.as_deref()))
        .await
        .map_err(|e| format!("Failed setting passcode: {}", e))?
}

#[tauri::command]
async fn profiles_check_passcode(id: String, passcode: String) -> Result<profiles::Check, String> {
    tokio::task::spawn_blocking(move || profiles::check(&id, &passcode))
        .await
        .map_err(|e| format!("Failed checking passcode: {}", e))
}

// ============================================================================
// Updater (v1.0.1)
// ============================================================================

#[tauri::command]
async fn updater_check(
    current_version: Option<String>,
    previews: Option<bool>,
) -> Result<Option<updater::Release>, String> {
    let ver = current_version
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| env!("CARGO_PKG_VERSION").to_string());
    let http = reqwest::Client::new();
    updater::check(&http, &ver, previews.unwrap_or(false)).await
}

#[tauri::command]
async fn updater_download_and_install(
    app: AppHandle,
    release: updater::Release,
) -> Result<String, String> {
    let http = reqwest::Client::new();
    let app_for_progress = app.clone();
    let prepared = updater::download(&http, &release, move |pct| {
        let _ = app_for_progress.emit("updater://progress", pct);
    })
    .await?;
    let version = prepared.version.clone();
    updater::install(&prepared)?;
    Ok(version)
}

// ============================================================================
// Web Modules (v1.0.1)
// ============================================================================

#[tauri::command]
async fn web_modules_list(state: State<'_, AppState>) -> Result<Vec<WebModule>, String> {
    let dir = state.library.data_dir();
    Ok(modules::load_web_modules(&dir))
}

#[tauri::command]
async fn web_modules_install(
    state: State<'_, AppState>,
    link: String,
) -> Result<WebModule, String> {
    let http = reqwest::Client::new();
    let module = modules::fetch_web_module(&http, &link).await?;
    let dir = state.library.data_dir();
    let mut list = modules::load_web_modules(&dir);
    list.retain(|m| m.id != module.id);
    list.push(module.clone());
    modules::save_web_modules(&dir, &list)?;
    Ok(module)
}

#[tauri::command]
async fn web_modules_toggle(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<WebModule, String> {
    let dir = state.library.data_dir();
    modules::set_web_module_enabled(&dir, &id, enabled)
}

#[tauri::command]
async fn web_modules_remove(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let dir = state.library.data_dir();
    modules::remove_web_module(&dir, &id)
}

#[tauri::command]
async fn web_modules_set_setting(
    state: State<'_, AppState>,
    id: String,
    key: String,
    value: String,
) -> Result<WebModule, String> {
    let dir = state.library.data_dir();
    modules::set_web_module_setting(&dir, &id, &key, value)
}

// ============================================================================
// Lyrics Live Scanner & Library Listen/Cover Stats (v1.0.1)
// ============================================================================

#[tauri::command]
async fn lyrics_scan_providers(
    state: State<'_, AppState>,
    song: SongItem,
    duration: Option<i64>,
    lyrics_browse_id: Option<String>,
) -> Result<Vec<ProviderScanResult>, String> {
    let settings = state.library.get_settings().await;
    let enabled = providers_for(&song, settings.ordered_enabled_providers());
    let query = LyricsQuery::from_song(&song, duration, lyrics_browse_id);
    Ok(state.lyrics.scan_providers(query, &enabled).await)
}

#[tauri::command]
async fn library_record_listen(
    state: State<'_, AppState>,
    song: SongItem,
    started_at: i64,
    listened_ms: i64,
) -> Result<(), String> {
    state
        .library
        .record_listen(song, started_at, listened_ms)
        .await;
    Ok(())
}

#[tauri::command]
async fn library_set_playlist_cover(
    state: State<'_, AppState>,
    id: String,
    cover: Option<String>,
) -> Result<bool, String> {
    Ok(state.library.set_playlist_cover(&id, cover).await)
}

#[tauri::command]
async fn library_listened_minutes(state: State<'_, AppState>) -> Result<i64, String> {
    Ok(state.library.listened_minutes().await)
}

// ============================================================================
// External Browser, Last.fm OAuth, ListenBrainz & Discord Status (v1.0.1)
// ============================================================================

#[tauri::command]
async fn open_external_url(url: String) -> Result<bool, String> {
    Ok(integrations::open_in_browser(&url))
}

#[tauri::command]
async fn lastfm_begin_auth(
    state: State<'_, AppState>,
    api_key: Option<String>,
    api_secret: Option<String>,
) -> Result<Value, String> {
    let key = api_key
        .filter(|s| !s.trim().is_empty())
        .or_else(|| LASTFM_KEY.map(str::to_string))
        .ok_or_else(|| "Last.fm API key is not configured.".to_string())?;
    let secret = api_secret
        .filter(|s| !s.trim().is_empty())
        .or_else(|| LASTFM_SECRET.map(str::to_string))
        .ok_or_else(|| "Last.fm API secret is not configured.".to_string())?;
    let token = state.integrations.lastfm_get_token(&key, &secret).await?;
    let approve_url = IntegrationsService::lastfm_approve_url(&key, &token);
    Ok(serde_json::json!({
        "token": token,
        "approveUrl": approve_url,
    }))
}

#[tauri::command]
async fn lastfm_complete_auth(
    state: State<'_, AppState>,
    token: String,
    api_key: Option<String>,
    api_secret: Option<String>,
) -> Result<Value, String> {
    let key = api_key
        .filter(|s| !s.trim().is_empty())
        .or_else(|| LASTFM_KEY.map(str::to_string))
        .ok_or_else(|| "Last.fm API key is not configured.".to_string())?;
    let secret = api_secret
        .filter(|s| !s.trim().is_empty())
        .or_else(|| LASTFM_SECRET.map(str::to_string))
        .ok_or_else(|| "Last.fm API secret is not configured.".to_string())?;
    let (username, session_key) = state
        .integrations
        .lastfm_finish_auth(&key, &secret, &token)
        .await?;
    Ok(serde_json::json!({
        "username": username,
        "sessionKey": session_key,
    }))
}

#[tauri::command]
async fn listenbrainz_validate_token(
    state: State<'_, AppState>,
    token: String,
) -> Result<String, String> {
    state.integrations.listenbrainz_validate_token(&token).await
}

#[tauri::command]
async fn discord_get_status(state: State<'_, AppState>) -> Result<String, String> {
    Ok(state.integrations.discord_status().await)
}

#[tauri::command]
async fn discord_set_custom_activity(
    state: State<'_, AppState>,
    client_id: Option<String>,
    activity: Option<DiscordCustomActivity>,
) -> Result<(), String> {
    let cid = client_id
        .filter(|s| !s.trim().is_empty())
        .or_else(|| DISCORD_CLIENT_ID.map(str::to_string))
        .unwrap_or_default();
    state
        .integrations
        .discord_set_custom_activity(&cid, activity)
        .await
}


// ============================================================================
// Profile Relaunch, SponsorBlock, LRC Import/Export, Listen Together & Window
// ============================================================================

#[tauri::command]
fn profiles_switch_and_relaunch(app: AppHandle, id: String) -> Result<(), String> {
    profiles::set_active(&id)?;
    let exe = std::env::current_exe()
        .map_err(|e| format!("Failed locating current executable: {}", e))?;
    std::process::Command::new(exe)
        .spawn()
        .map_err(|e| format!("Failed relaunching Mochy: {}", e))?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
async fn sponsorblock_segments(
    state: State<'_, AppState>,
    video_id: String,
) -> Result<Vec<SponsorSegment>, String> {
    state.integrations.sponsorblock_segments(&video_id).await
}

#[tauri::command]
async fn lyrics_import_lrc(
    state: State<'_, AppState>,
    song_id: String,
    lrc_text: String,
    file_name: Option<String>,
) -> Result<Lyrics, String> {
    let mut parsed = LyricsParser::parse(&lrc_text, LyricsProvider::Local)
        .or_else(|| LyricsParser::plain(&lrc_text, LyricsProvider::Local))
        .ok_or_else(|| "Could not parse any lyrics from the provided LRC text.".to_string())?;
    parsed.provider = LyricsProvider::Local;
    parsed.provider_name = file_name
        .filter(|n| !n.trim().is_empty())
        .unwrap_or_else(|| "Local LRC".to_string());
    populate_ruby_from_subline(&mut parsed);
    state.lyrics.set_chosen(&song_id, parsed.clone()).await;
    Ok(parsed)
}

#[tauri::command]
async fn lyrics_export_lrc(
    app: AppHandle,
    title: String,
    artist: String,
    lrc_text: String,
) -> Result<String, String> {
    let base = if artist.trim().is_empty() {
        title.trim().to_string()
    } else if title.trim().is_empty() {
        artist.trim().to_string()
    } else {
        format!("{} - {}", artist.trim(), title.trim())
    };
    let clean_base = sanitize_filename(&base);
    let default_name = if clean_base.is_empty() {
        "lyrics.lrc".to_string()
    } else {
        format!("{}.lrc", clean_base)
    };
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_file_name(&default_name)
        .add_filter("LRC Lyrics", &["lrc", "txt"])
        .save_file(move |file| {
            let _ = tx.send(file.and_then(|f| f.into_path().ok()));
        });
    let Some(path) = rx.await.ok().flatten() else {
        return Err("Export canceled.".to_string());
    };
    tokio::fs::write(&path, lrc_text)
        .await
        .map_err(|e| format!("Failed saving LRC file: {}", e))?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
async fn listen_together_start_host(
    state: State<'_, AppState>,
    room_name: String,
    host_name: Option<String>,
) -> Result<ListenRoomStatus, String> {
    state
        .integrations
        .listen_together_start_host(room_name, host_name)
        .await
}

#[tauri::command]
async fn listen_together_stop(state: State<'_, AppState>) -> Result<(), String> {
    state.integrations.listen_together_stop().await
}

#[tauri::command]
async fn listen_together_status(state: State<'_, AppState>) -> Result<ListenRoomStatus, String> {
    state.integrations.listen_together_status().await
}

#[tauri::command]
async fn listen_together_update(
    state: State<'_, AppState>,
    room_state: ListenRoomState,
) -> Result<(), String> {
    state.integrations.listen_together_update(room_state).await
}

#[tauri::command]
async fn listen_together_poll_peer(
    state: State<'_, AppState>,
    host_url: String,
    listener_name: Option<String>,
) -> Result<ListenRoomState, String> {
    state
        .integrations
        .listen_together_poll_peer(&host_url, listener_name.as_deref())
        .await
}

#[tauri::command]
fn window_set_always_on_top(
    window: tauri::WebviewWindow,
    always_on_top: bool,
) -> Result<(), String> {
    window
        .set_always_on_top(always_on_top)
        .map_err(|e| format!("Failed updating always-on-top: {}", e))
}

#[tauri::command]
fn window_set_mini_mode(window: tauri::WebviewWindow, mini: bool) -> Result<(), String> {
    if mini {
        window
            .set_min_size(Some(tauri::Size::Logical(tauri::LogicalSize::new(340.0, 120.0))))
            .map_err(|e| format!("Failed setting mini min size: {}", e))?;
        window
            .set_size(tauri::Size::Logical(tauri::LogicalSize::new(380.0, 140.0)))
            .map_err(|e| format!("Failed setting mini window size: {}", e))?;
        window
            .set_always_on_top(true)
            .map_err(|e| format!("Failed enabling always-on-top: {}", e))?;
    } else {
        window
            .set_min_size(Some(tauri::Size::Logical(tauri::LogicalSize::new(640.0, 540.0))))
            .map_err(|e| format!("Failed restoring min size: {}", e))?;
        window
            .set_size(tauri::Size::Logical(tauri::LogicalSize::new(1240.0, 800.0)))
            .map_err(|e| format!("Failed restoring window size: {}", e))?;
        window
            .set_always_on_top(false)
            .map_err(|e| format!("Failed disabling always-on-top: {}", e))?;
    }
    Ok(())
}

fn main() {
    std::panic::set_hook(Box::new(|info| {
        let log_dir = profiles::base_dir();
        let _ = std::fs::create_dir_all(&log_dir);
        let msg = format!("[{}] PANIC: {}\n", chrono::Utc::now().to_rfc3339(), info);
        let _ = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(log_dir.join("crash.log"))
            .and_then(|mut f| std::io::Write::write_all(&mut f, msg.as_bytes()));
    }));
    updater::tidy();
    let innertube = InnerTube::new();
    let lyrics = LyricsService::new(innertube.clone());
    let library = Library::new();
    let local = LocalMusic::new(&library.data_dir());
    let link = LinkHub::new(library.clone(), local.clone());

    let sources = Arc::new(SourceResolver::new());
    let metadata = Arc::new(MetadataService::new());
    let integrations = Arc::new(IntegrationsService::new());
    let ext_streams: Arc<RwLock<HashMap<String, ExternalStreamEntry>>> =
        Arc::new(RwLock::new(HashMap::new()));
    let downloads = DownloadManager::new(&library.data_dir());
    let modules = ModuleManager::new(&library.data_dir());

    let proxy = youtube::proxy::ProxyContext {
        innertube: innertube.clone(),
        local: local.clone(),
        link: link.clone(),
        ext_streams: ext_streams.clone(),
        downloads: downloads.clone(),
    };
    let innertube_for_setup = innertube.clone();
    let link_for_setup = link.clone();
    let local_for_setup = local.clone();
    let library_for_setup = library.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState {
            innertube,
            lyrics,
            library,
            local,
            link,
            palettes: PaletteCache::default(),
            sources,
            metadata,
            integrations,
            ext_streams,
            downloads,
            modules,
        })
        .setup(move |app| {
            #[cfg(target_os = "macos")]
            menu::install(app.handle());
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                youtube::proxy::start_proxy(proxy).await;
            });
            tauri::async_runtime::spawn(async move {
                let settings = library_for_setup.get_settings().await;
                if !settings.ytm_cookie.is_empty() {
                    innertube_for_setup.set_cookie(settings.ytm_cookie).await;
                }
                link_for_setup.start(handle.clone()).await;
                // the shared folders are read again on every launch; only new or changed files are opened
                let count = local_for_setup.rescan(settings.shared_folders).await;
                let _ = handle.emit("local://changed", count);
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_init,
            yt_home,
            yt_home_continuation,
            yt_discover,
            yt_search_suggestions,
            yt_search_summary,
            yt_search,
            yt_search_continuation,
            yt_album,
            yt_artist,
            yt_playlist,
            yt_playlist_continuation,
            yt_browse_section,
            yt_moods,
            yt_next,
            yt_stream,
            lyrics_get,
            lyrics_all_candidates,
            lyrics_choose,
            lyrics_forget,
            lib_snapshot,
            lib_toggle_like,
            lib_record_play,
            lib_create_playlist,
            lib_rename_playlist,
            lib_toggle_pin,
            lib_delete_playlist,
            lib_add_to_playlist,
            lib_remove_from_playlist,
            lib_clear_history,
            lib_songs_by_ids,
            lib_save_session,
            settings_update,
            link_state,
            link_pairing_open,
            link_pairing_close,
            link_pair,
            link_unlink,
            link_update_device,
            link_sync,
            link_files,
            link_player_update,
            link_remote_start,
            link_remote_stop,
            link_remote_watch,
            link_remote_command,
            link_remote_play,
            link_remote_queue,
            link_remote_settings,
            local_tracks,
            local_rescan,
            storage_stats,
            clear_app_caches,
            pick_local_folder,
            export_user_data,
            import_user_data,
            cover_palette,
            source_resolve,
            meta_about_song,
            meta_find_canvas,
            lib_set_song_edit,
            lib_remove_song_edit,
            lib_set_lyrics_offset,
            lyrics_translate,
            lyrics_romanize,
            scrobble_auth,
            scrobble_now_playing,
            scrobble_track,
            discord_update,
            discord_clear,
            webdav_upload,
            webdav_download,
            csv_export,
            csv_import,
            import_playlist_link,
            yt_set_cookie,
            yt_account_info,
            yt_sync_library,
            yt_like_remote,
            yt_video_stream,
            lib_get_transitions,
            lib_set_transition,
            downloads_list,
            download_song,
            download_delete,
            download_export_file,
            modules_list,
            modules_install,
            modules_toggle,
            modules_remove,
            shazam_recognize,
            cloud_backup_upload,
            cloud_backup_download,
            check_app_update,
            save_png_base64,
            profiles_list,
            profiles_create,
            profiles_rename,
            profiles_delete,
            profiles_set_active,
            profiles_set_passcode,
            profiles_check_passcode,
            updater_check,
            updater_download_and_install,
            web_modules_list,
            web_modules_install,
            web_modules_toggle,
            web_modules_remove,
            web_modules_set_setting,
            lyrics_scan_providers,
            library_record_listen,
            library_set_playlist_cover,
            library_listened_minutes,
            open_external_url,
            lastfm_begin_auth,
            lastfm_complete_auth,
            listenbrainz_validate_token,
            discord_get_status,
            discord_set_custom_activity,
            profiles_switch_and_relaunch,
            sponsorblock_segments,
            lyrics_import_lrc,
            lyrics_export_lrc,
            listen_together_start_host,
            listen_together_stop,
            listen_together_status,
            listen_together_update,
            listen_together_poll_peer,
            window_set_always_on_top,
            window_set_mini_mode,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Mochy");
}
