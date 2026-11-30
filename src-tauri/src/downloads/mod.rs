use crate::youtube::models::SongItem;
use chrono::Utc;
use futures_util::StreamExt;
use lofty::config::WriteOptions;
use lofty::picture::{Picture, PictureType};
use lofty::prelude::*;
use lofty::tag::Tag;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tokio::io::AsyncWriteExt;
use tokio::sync::RwLock;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadedTrack {
    pub song_id: String,
    pub song: SongItem,
    pub file_name: String,
    pub file_path: String,
    pub mime: String,
    pub ext: String,
    pub bytes: u64,
    pub downloaded_at: i64,
}

#[derive(Default, Serialize, Deserialize)]
struct DownloadsIndex {
    tracks: Vec<DownloadedTrack>,
}

pub struct DownloadManager {
    downloads_dir: PathBuf,
    index_path: PathBuf,
    tracks: RwLock<HashMap<String, DownloadedTrack>>,
    save_lock: tokio::sync::Mutex<()>,
}

fn sanitize_id(raw: &str) -> String {
    let cleaned: String = raw
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    if cleaned.is_empty() {
        uuid::Uuid::new_v4().to_string()
    } else {
        cleaned
    }
}

fn sanitize_ext(raw: &str) -> String {
    let ext = raw
        .trim()
        .trim_start_matches('.')
        .to_ascii_lowercase();
    match ext.as_str() {
        "m4a" | "mp3" | "flac" | "ogg" | "opus" | "webm" | "wav" | "aac" => ext,
        _ => "m4a".to_string(),
    }
}

fn mime_for_ext(ext: &str) -> &'static str {
    match ext {
        "flac" => "audio/flac",
        "mp3" => "audio/mpeg",
        "m4a" | "aac" => "audio/mp4",
        "ogg" | "opus" => "audio/ogg",
        "webm" => "audio/webm",
        "wav" => "audio/wav",
        _ => "audio/mp4",
    }
}

impl DownloadManager {
    pub fn new(data_dir: &Path) -> Arc<Self> {
        let downloads_dir = data_dir.join("Downloads");
        let _ = fs::create_dir_all(&downloads_dir);
        let index_path = data_dir.join("DownloadsIndex.json");

        let mut map = HashMap::new();
        if let Ok(raw) = fs::read_to_string(&index_path) {
            if let Ok(parsed) = serde_json::from_str::<DownloadsIndex>(&raw) {
                for track in parsed.tracks {
                    if Path::new(&track.file_path).is_file() {
                        map.insert(track.song_id.clone(), track);
                    }
                }
            }
        }

        Arc::new(Self {
            downloads_dir,
            index_path,
            tracks: RwLock::new(map),
            save_lock: tokio::sync::Mutex::new(()),
        })
    }

    async fn save_index(&self) {
        let json = {
            let guard = self.tracks.read().await;
            let mut tracks: Vec<DownloadedTrack> = guard.values().cloned().collect();
            tracks.sort_by(|a, b| b.downloaded_at.cmp(&a.downloaded_at));
            serde_json::to_string_pretty(&DownloadsIndex { tracks }).ok()
        };
        if let Some(json) = json {
            let _guard = self.save_lock.lock().await;
            let tmp = self.index_path.with_extension("json.tmp");
            if tokio::fs::write(&tmp, json).await.is_ok() {
                let _ = tokio::fs::rename(&tmp, &self.index_path).await;
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub async fn download_song(
        &self,
        http: &reqwest::Client,
        song: SongItem,
        stream_url: &str,
        headers: &[(String, String)],
        ext: &str,
        cover_bytes: Option<Vec<u8>>,
        lyrics_text: Option<String>,
    ) -> Result<DownloadedTrack, String> {
        if stream_url.trim().is_empty() {
            return Err("Stream URL is empty.".to_string());
        }
        tokio::fs::create_dir_all(&self.downloads_dir)
            .await
            .map_err(|e| format!("Failed to create Downloads directory: {}", e))?;

        let clean_ext = sanitize_ext(ext);
        let safe_id = sanitize_id(&song.id);
        let file_name = format!("{}.{}", safe_id, clean_ext);
        let final_path = self.downloads_dir.join(&file_name);
        let part_path = self.downloads_dir.join(format!("{}.part", file_name));

        let mut req = http.get(stream_url);
        for (k, v) in headers {
            req = req.header(k, v);
        }
        let resp = req
            .send()
            .await
            .map_err(|e| format!("Download request failed: {}", e))?;

        if !resp.status().is_success() {
            return Err(format!("Download HTTP {}", resp.status().as_u16()));
        }

        let mut file = tokio::fs::File::create(&part_path)
            .await
            .map_err(|e| format!("Failed to create download file: {}", e))?;

        let mut stream = resp.bytes_stream();
        while let Some(chunk) = stream.next().await {
            let data = chunk.map_err(|e| {
                let _ = fs::remove_file(&part_path);
                format!("Download stream error: {}", e)
            })?;
            if let Err(e) = file.write_all(&data).await {
                let _ = fs::remove_file(&part_path);
                return Err(format!("Failed writing audio file: {}", e));
            }
        }
        file.flush()
            .await
            .map_err(|e| format!("Failed flushing audio file: {}", e))?;
        drop(file);

        tokio::fs::rename(&part_path, &final_path)
            .await
            .map_err(|e| format!("Failed finalizing downloaded file: {}", e))?;

        // Write metadata tags via lofty in a blocking task; ignore unsupported container errors gracefully.
        let tag_path = final_path.clone();
        let tag_title = song.title.clone();
        let tag_artist = song.artist_names();
        let tag_album = song.album.as_ref().map(|a| a.name.clone()).unwrap_or_default();
        let _ = tokio::task::spawn_blocking(move || {
            write_tags(
                &tag_path,
                &tag_title,
                &tag_artist,
                &tag_album,
                cover_bytes,
                lyrics_text,
            );
        })
        .await;

        let bytes = tokio::fs::metadata(&final_path)
            .await
            .map(|m| m.len())
            .unwrap_or(0);

        let track = DownloadedTrack {
            song_id: song.id.clone(),
            song,
            file_name,
            file_path: final_path.to_string_lossy().into_owned(),
            mime: mime_for_ext(&clean_ext).to_string(),
            ext: clean_ext,
            bytes,
            downloaded_at: Utc::now().timestamp_millis(),
        };

        self.tracks
            .write()
            .await
            .insert(track.song_id.clone(), track.clone());
        self.save_index().await;
        Ok(track)
    }

    pub async fn list(&self) -> Vec<DownloadedTrack> {
        let mut tracks: Vec<DownloadedTrack> = self.tracks.read().await.values().cloned().collect();
        tracks.sort_by(|a, b| b.downloaded_at.cmp(&a.downloaded_at));
        tracks
    }

    pub async fn get(&self, song_id: &str) -> Option<DownloadedTrack> {
        self.tracks.read().await.get(song_id).cloned()
    }

    pub async fn file_path(&self, song_id: &str) -> Option<PathBuf> {
        let track = self.tracks.read().await.get(song_id).cloned()?;
        let path = PathBuf::from(track.file_path);
        path.is_file().then_some(path)
    }

    pub async fn delete(&self, song_id: &str) -> Result<(), String> {
        let removed = self.tracks.write().await.remove(song_id);
        if let Some(track) = removed {
            let path = PathBuf::from(&track.file_path);
            if path.exists() {
                let _ = tokio::fs::remove_file(&path).await;
            }
            self.save_index().await;
        }
        Ok(())
    }
}

fn write_tags(
    path: &Path,
    title: &str,
    artist: &str,
    album: &str,
    cover_bytes: Option<Vec<u8>>,
    lyrics_text: Option<String>,
) {
    let Ok(probe) = lofty::probe::Probe::open(path) else {
        return;
    };
    let Ok(probe) = probe.guess_file_type() else {
        return;
    };
    let Ok(mut tagged) = probe.read() else {
        return;
    };

    let tag = match tagged.primary_tag_mut() {
        Some(t) => t,
        None => {
            let tag_type = tagged.primary_tag_type();
            tagged.insert_tag(Tag::new(tag_type));
            match tagged.primary_tag_mut() {
                Some(t) => t,
                None => return,
            }
        }
    };

    if !title.trim().is_empty() {
        tag.set_title(title.trim().to_string());
    }
    if !artist.trim().is_empty() {
        tag.set_artist(artist.trim().to_string());
    }
    if !album.trim().is_empty() {
        tag.set_album(album.trim().to_string());
    }
    if let Some(lyrics) = lyrics_text.filter(|s| !s.trim().is_empty()) {
        tag.insert_text(ItemKey::Lyrics, lyrics);
    }
    if let Some(bytes) = cover_bytes.filter(|b| !b.is_empty()) {
        let mut cursor = Cursor::new(bytes);
        if let Ok(mut pic) = Picture::from_reader(&mut cursor) {
            pic.set_pic_type(PictureType::CoverFront);
            tag.push_picture(pic);
        }
    }

    let _ = tag.save_to_path(path, WriteOptions::default());
}
