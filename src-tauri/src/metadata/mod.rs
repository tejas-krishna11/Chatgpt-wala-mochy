use std::collections::HashMap;
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use regex::Regex;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::sync::RwLock;

const CANVAS_CACHE_TTL: Duration = Duration::from_secs(24 * 60 * 60);
const MUSIXMATCH_TOKEN_TTL: Duration = Duration::from_secs(20 * 60);
const APPLE_JWT_TTL: Duration = Duration::from_secs(6 * 60 * 60);

const TIDAL_MONOCHROME_MIRRORS: [&str; 4] = [
    "https://api.monochrome.tf",
    "https://eu-central.monochrome.tf",
    "https://us-west.monochrome.tf",
    "https://arran.monochrome.tf",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AboutSongInfo {
    pub provider: String,
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    pub release_date: Option<String>,
    pub genres: Vec<String>,
    pub writers: Vec<String>,
    pub producers: Vec<String>,
    pub label: Option<String>,
    pub summary: Option<String>,
    pub meaning: Option<String>,
    pub moods: Vec<String>,
    pub page_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CanvasResult {
    pub source: String,
    pub video_url: String,
    pub preview_url: Option<String>,
}

pub struct MetadataService {
    client: Client,
    musixmatch_token: RwLock<Option<(String, Instant)>>,
    apple_jwt: RwLock<Option<(String, Instant)>>,
    tidal_canvas_cache: RwLock<HashMap<String, (Option<CanvasResult>, Instant)>>,
}

impl Default for MetadataService {
    fn default() -> Self {
        Self::new()
    }
}

impl MetadataService {
    pub fn new() -> Self {
        let client = Client::builder()
            .user_agent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36")
            .timeout(Duration::from_secs(12))
            .build()
            .unwrap_or_else(|_| Client::new());
        Self {
            client,
            musixmatch_token: RwLock::new(None),
            apple_jwt: RwLock::new(None),
            tidal_canvas_cache: RwLock::new(HashMap::new()),
        }
    }

    /// Retrieves song credits, summary, meaning, and release metadata across Genius,
    /// Wikidata+Wikipedia, and Musixmatch with automatic fallback.
    pub async fn about_song(
        &self,
        title: &str,
        artist: &str,
        album: Option<&str>,
        duration: Option<u64>,
        preferred: &str,
    ) -> Result<AboutSongInfo, String> {
        let providers: Vec<&str> = match preferred.to_lowercase().as_str() {
            "genius" => vec!["genius", "wikipedia", "musixmatch"],
            "wikipedia" | "wikidata" => vec!["wikipedia", "genius", "musixmatch"],
            "musixmatch" => vec!["musixmatch", "genius", "wikipedia"],
            _ => vec!["genius", "wikipedia", "musixmatch"],
        };

        let mut errors = Vec::new();
        for provider in providers {
            let res = match provider {
                "genius" => self.about_from_genius(title, artist).await,
                "wikipedia" => self.about_from_wikipedia(title, artist, album).await,
                "musixmatch" => self.about_from_musixmatch(title, artist, duration).await,
                _ => continue,
            };

            match res {
                Ok(info) => return Ok(info),
                Err(e) => errors.push(format!("{}: {}", provider, e)),
            }
        }

        Err(format!(
            "No metadata provider returned results ({})",
            errors.join("; ")
        ))
    }

    /// Finds an animated album/track canvas from Tidal (`monochrome.tf` mirrors)
    /// or Apple Music (`AMPWebPlay` dynamically scraped JWT).
    pub async fn find_canvas(
        &self,
        title: &str,
        artist: &str,
        album: Option<&str>,
        duration: Option<u64>,
        preferred: &str,
    ) -> Option<CanvasResult> {
        let order: [&str; 2] = match preferred.to_lowercase().as_str() {
            "apple" | "applemusic" | "apple_music" => ["apple", "tidal"],
            _ => ["tidal", "apple"],
        };

        for source in order {
            let found = match source {
                "tidal" => self.find_tidal_canvas(title, artist, album, duration).await,
                "apple" => self.find_apple_canvas(title, artist, album).await,
                _ => None,
            };
            if found.is_some() {
                return found;
            }
        }

        None
    }

    // ------------------------------------------------------------------------
    // Genius Provider
    // ------------------------------------------------------------------------

    async fn about_from_genius(&self, title: &str, artist: &str) -> Result<AboutSongInfo, String> {
        let q = format!("{} {}", title.trim(), artist.trim());
        let encoded_q: String = url::form_urlencoded::byte_serialize(q.as_bytes()).collect();
        let search_url = format!("https://genius.com/api/search/multi?q={}", encoded_q);

        let search_json: Value = self
            .client
            .get(&search_url)
            .send()
            .await
            .map_err(|e| format!("Genius search request failed: {}", e))?
            .json()
            .await
            .map_err(|e| format!("Genius search JSON error: {}", e))?;

        let sections = search_json
            .get("response")
            .and_then(|r| r.get("sections"))
            .and_then(Value::as_array)
            .ok_or_else(|| "Genius search returned no sections".to_string())?;

        let mut song_id: Option<u64> = None;
        for section in sections {
            let sec_type = section.get("type").and_then(Value::as_str).unwrap_or("");
            if sec_type != "song" && sec_type != "top_hit" {
                continue;
            }
            if let Some(hits) = section.get("hits").and_then(Value::as_array) {
                for hit in hits {
                    if hit.get("type").and_then(Value::as_str) != Some("song") {
                        continue;
                    }
                    let result = match hit.get("result") {
                        Some(r) => r,
                        None => continue,
                    };
                    let hit_title = result.get("title").and_then(Value::as_str).unwrap_or("");
                    let hit_artist = result
                        .get("primary_artist")
                        .and_then(|a| a.get("name"))
                        .and_then(Value::as_str)
                        .unwrap_or("");
                    if loose_match(title, hit_title) && loose_match(artist, hit_artist) {
                        song_id = result.get("id").and_then(Value::as_u64);
                        if song_id.is_some() {
                            break;
                        }
                    }
                }
            }
            if song_id.is_some() {
                break;
            }
        }

        // Fallback to first song hit if strict match missed.
        if song_id.is_none() {
            for section in sections {
                if let Some(hits) = section.get("hits").and_then(Value::as_array) {
                    for hit in hits {
                        if hit.get("type").and_then(Value::as_str) == Some("song") {
                            song_id = hit
                                .get("result")
                                .and_then(|r| r.get("id"))
                                .and_then(Value::as_u64);
                            if song_id.is_some() {
                                break;
                            }
                        }
                    }
                }
                if song_id.is_some() {
                    break;
                }
            }
        }

        let id = song_id.ok_or_else(|| "No matching Genius song found".to_string())?;
        let detail_url = format!("https://genius.com/api/songs/{}?text_format=plain", id);
        let detail_json: Value = self
            .client
            .get(&detail_url)
            .send()
            .await
            .map_err(|e| format!("Genius song detail failed: {}", e))?
            .json()
            .await
            .map_err(|e| format!("Genius song detail JSON error: {}", e))?;

        let song = detail_json
            .get("response")
            .and_then(|r| r.get("song"))
            .ok_or_else(|| "Genius song object missing".to_string())?;

        let res_title = song
            .get("title")
            .and_then(Value::as_str)
            .unwrap_or(title)
            .to_string();
        let res_artist = song
            .get("primary_artist")
            .and_then(|a| a.get("name"))
            .and_then(Value::as_str)
            .unwrap_or(artist)
            .to_string();
        let res_album = song
            .get("album")
            .and_then(|a| a.get("name"))
            .and_then(Value::as_str)
            .map(str::to_string);
        let release_date = song
            .get("release_date_for_display")
            .or_else(|| song.get("release_date"))
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .map(str::to_string);

        let writers = extract_named_list(song.get("writer_artists"));
        let producers = extract_named_list(song.get("producer_artists"));

        let mut label: Option<String> = None;
        if let Some(perfs) = song.get("custom_performances").and_then(Value::as_array) {
            for perf in perfs {
                let role = perf.get("label").and_then(Value::as_str).unwrap_or("");
                if role.eq_ignore_ascii_case("label") || role.eq_ignore_ascii_case("phonographic copyright ℗") {
                    let names = extract_named_list(perf.get("artists"));
                    if !names.is_empty() {
                        label = Some(names.join(", "));
                        break;
                    }
                }
            }
        }

        let genres = song
            .get("tags")
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(|t| t.get("name").and_then(Value::as_str))
                    .map(str::to_string)
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();

        let description = song
            .get("description")
            .and_then(|d| d.get("plain"))
            .and_then(Value::as_str)
            .or_else(|| song.get("description_preview").and_then(Value::as_str))
            .map(str::trim)
            .filter(|s| !s.is_empty() && *s != "?")
            .map(str::to_string);

        let page_url = song
            .get("url")
            .and_then(Value::as_str)
            .map(str::to_string);

        Ok(AboutSongInfo {
            provider: "genius".to_string(),
            title: res_title,
            artist: res_artist,
            album: res_album,
            release_date,
            genres,
            writers,
            producers,
            label,
            summary: description.clone(),
            meaning: description,
            moods: Vec::new(),
            page_url,
        })
    }

    // ------------------------------------------------------------------------
    // Wikidata + Wikipedia Provider
    // ------------------------------------------------------------------------

    async fn about_from_wikipedia(
        &self,
        title: &str,
        artist: &str,
        album: Option<&str>,
    ) -> Result<AboutSongInfo, String> {
        let search_query = format!("{} {}", title.trim(), artist.trim());
        let encoded_q: String =
            url::form_urlencoded::byte_serialize(search_query.as_bytes()).collect();
        let wd_search_url = format!(
            "https://www.wikidata.org/w/api.php?action=wbsearchentities&search={}&language=en&format=json&limit=6",
            encoded_q
        );

        let wd_search: Value = self
            .client
            .get(&wd_search_url)
            .send()
            .await
            .map_err(|e| format!("Wikidata search failed: {}", e))?
            .json()
            .await
            .map_err(|e| format!("Wikidata search JSON error: {}", e))?;

        let mut qids: Vec<String> = wd_search
            .get("search")
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(|e| e.get("id").and_then(Value::as_str).map(str::to_string))
                    .collect()
            })
            .unwrap_or_default();

        // If combined query returned nothing, try title alone.
        if qids.is_empty() {
            let enc_title: String =
                url::form_urlencoded::byte_serialize(title.trim().as_bytes()).collect();
            let fallback_url = format!(
                "https://www.wikidata.org/w/api.php?action=wbsearchentities&search={}&language=en&format=json&limit=6",
                enc_title
            );
            if let Ok(resp) = self.client.get(&fallback_url).send().await {
                if let Ok(json) = resp.json::<Value>().await {
                    if let Some(arr) = json.get("search").and_then(Value::as_array) {
                        qids = arr
                            .iter()
                            .filter_map(|e| e.get("id").and_then(Value::as_str).map(str::to_string))
                            .collect();
                    }
                }
            }
        }

        if qids.is_empty() {
            return Err("No Wikidata entities found".to_string());
        }

        let entities_url = format!(
            "https://www.wikidata.org/w/api.php?action=wbgetentities&ids={}&props=claims|sitelinks|labels|descriptions&languages=en&format=json",
            qids.join("|")
        );
        let entities_json: Value = self
            .client
            .get(&entities_url)
            .send()
            .await
            .map_err(|e| format!("Wikidata wbgetentities failed: {}", e))?
            .json()
            .await
            .map_err(|e| format!("Wikidata wbgetentities JSON error: {}", e))?;

        let entities = entities_json
            .get("entities")
            .and_then(Value::as_object)
            .ok_or_else(|| "Wikidata entities object missing".to_string())?;

        // Musical work / song / single instance-of (P31) QIDs.
        let song_p31_ids = [
            "Q7366",     // song
            "Q134556",   // single
            "Q2188189",  // musical work
            "Q105543609",// musical work/composition
            "Q7302866",  // audio track
            "Q207628",   // composition
        ];

        let mut chosen_entity: Option<&Value> = None;
        for qid in &qids {
            let ent = match entities.get(qid) {
                Some(v) => v,
                None => continue,
            };
            let claims = match ent.get("claims") {
                Some(c) => c,
                None => continue,
            };
            let p31s = extract_wd_entity_ids(claims, "P31");
            let is_song = p31s.iter().any(|id| song_p31_ids.contains(&id.as_str()));
            let has_performer = !extract_wd_entity_ids(claims, "P175").is_empty();
            if is_song || has_performer {
                chosen_entity = Some(ent);
                break;
            }
        }

        let entity = chosen_entity.ok_or_else(|| "No Wikidata song entity matched".to_string())?;
        let claims = entity
            .get("claims")
            .ok_or_else(|| "Wikidata entity missing claims".to_string())?;

        let performer_ids = extract_wd_entity_ids(claims, "P175");
        let genre_ids = extract_wd_entity_ids(claims, "P136");
        let mut writer_ids = extract_wd_entity_ids(claims, "P86");
        writer_ids.extend(extract_wd_entity_ids(claims, "P676"));
        let producer_ids = extract_wd_entity_ids(claims, "P162");
        let label_ids = extract_wd_entity_ids(claims, "P264");
        let part_of_ids = extract_wd_entity_ids(claims, "P361");
        let release_date = extract_wd_time(claims, "P577");

        let mut all_ids: Vec<String> = Vec::new();
        for group in [
            &performer_ids,
            &genre_ids,
            &writer_ids,
            &producer_ids,
            &label_ids,
            &part_of_ids,
        ] {
            for id in group {
                if !all_ids.contains(id) {
                    all_ids.push(id.clone());
                }
            }
        }

        let labels_map = self.resolve_wikidata_labels(&all_ids).await;
        let resolve_list = |ids: &[String]| -> Vec<String> {
            let mut out = Vec::new();
            for id in ids {
                if let Some(name) = labels_map.get(id) {
                    if !out.contains(name) {
                        out.push(name.clone());
                    }
                }
            }
            out
        };

        let resolved_artists = resolve_list(&performer_ids);
        let res_artist = if resolved_artists.is_empty() {
            artist.to_string()
        } else {
            resolved_artists.join(", ")
        };
        let res_title = entity
            .get("labels")
            .and_then(|l| l.get("en"))
            .and_then(|e| e.get("value"))
            .and_then(Value::as_str)
            .unwrap_or(title)
            .to_string();

        let genres = resolve_list(&genre_ids);
        let writers = resolve_list(&writer_ids);
        let producers = resolve_list(&producer_ids);
        let labels = resolve_list(&label_ids);
        let albums = resolve_list(&part_of_ids);

        let enwiki_title = entity
            .get("sitelinks")
            .and_then(|s| s.get("enwiki"))
            .and_then(|e| e.get("title"))
            .and_then(Value::as_str)
            .map(str::to_string);

        let (summary, page_url) = if let Some(wiki_title) = enwiki_title {
            let intro = self.fetch_wikipedia_intro(&wiki_title).await;
            let url_title = wiki_title.replace(' ', "_");
            let encoded_slug: String =
                url::form_urlencoded::byte_serialize(url_title.as_bytes()).collect();
            (
                intro,
                Some(format!("https://en.wikipedia.org/wiki/{}", encoded_slug)),
            )
        } else {
            (None, None)
        };

        Ok(AboutSongInfo {
            provider: "wikipedia".to_string(),
            title: res_title,
            artist: res_artist,
            album: albums
                .into_iter()
                .next()
                .or_else(|| album.map(str::to_string)),
            release_date,
            genres,
            writers,
            producers,
            label: if labels.is_empty() {
                None
            } else {
                Some(labels.join(", "))
            },
            summary,
            meaning: None,
            moods: Vec::new(),
            page_url,
        })
    }

    async fn resolve_wikidata_labels(&self, ids: &[String]) -> HashMap<String, String> {
        let mut map = HashMap::new();
        if ids.is_empty() {
            return map;
        }
        for chunk in ids.chunks(45) {
            let url = format!(
                "https://www.wikidata.org/w/api.php?action=wbgetentities&ids={}&props=labels&languages=en&format=json",
                chunk.join("|")
            );
            if let Ok(resp) = self.client.get(&url).send().await {
                if let Ok(json) = resp.json::<Value>().await {
                    if let Some(entities) = json.get("entities").and_then(Value::as_object) {
                        for (id, ent) in entities {
                            if let Some(label) = ent
                                .get("labels")
                                .and_then(|l| l.get("en"))
                                .and_then(|e| e.get("value"))
                                .and_then(Value::as_str)
                            {
                                map.insert(id.clone(), label.to_string());
                            }
                        }
                    }
                }
            }
        }
        map
    }

    async fn fetch_wikipedia_intro(&self, wiki_title: &str) -> Option<String> {
        let encoded: String = url::form_urlencoded::byte_serialize(wiki_title.as_bytes()).collect();
        let url = format!(
            "https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&titles={}&format=json&redirects=1",
            encoded
        );
        let json: Value = self.client.get(&url).send().await.ok()?.json().await.ok()?;
        let pages = json
            .get("query")
            .and_then(|q| q.get("pages"))
            .and_then(Value::as_object)?;
        for page in pages.values() {
            if let Some(extract) = page.get("extract").and_then(Value::as_str) {
                let trimmed = extract.trim();
                if !trimmed.is_empty() {
                    return Some(trimmed.to_string());
                }
            }
        }
        None
    }

    // ------------------------------------------------------------------------
    // Musixmatch Provider
    // ------------------------------------------------------------------------

    async fn get_musixmatch_token(&self) -> Result<String, String> {
        {
            let guard = self.musixmatch_token.read().await;
            if let Some((tok, fetched_at)) = guard.as_ref() {
                if fetched_at.elapsed() < MUSIXMATCH_TOKEN_TTL {
                    return Ok(tok.clone());
                }
            }
        }

        let url = "https://apic.musixmatch.com/ws/1.1/token.get?app_id=web-desktop-app-v1.0";
        let json: Value = self
            .client
            .get(url)
            .header("Cookie", "x-mxm-token-guid=")
            .send()
            .await
            .map_err(|e| format!("Musixmatch token.get failed: {}", e))?
            .json()
            .await
            .map_err(|e| format!("Musixmatch token JSON error: {}", e))?;

        let token = json
            .get("message")
            .and_then(|m| m.get("body"))
            .and_then(|b| b.get("user_token"))
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty() && !s.contains("UpgradeOnly"))
            .ok_or_else(|| "Musixmatch returned invalid or throttled token".to_string())?
            .to_string();

        let mut guard = self.musixmatch_token.write().await;
        *guard = Some((token.clone(), Instant::now()));
        Ok(token)
    }

    async fn about_from_musixmatch(
        &self,
        title: &str,
        artist: &str,
        duration: Option<u64>,
    ) -> Result<AboutSongInfo, String> {
        let token = self.get_musixmatch_token().await?;
        let enc_title: String = url::form_urlencoded::byte_serialize(title.as_bytes()).collect();
        let enc_artist: String = url::form_urlencoded::byte_serialize(artist.as_bytes()).collect();
        let enc_tok: String = url::form_urlencoded::byte_serialize(token.as_bytes()).collect();

        let mut url = format!(
            "https://apic.musixmatch.com/ws/1.1/matcher.track.get?app_id=web-desktop-app-v1.0&usertoken={}&q_track={}&q_artist={}",
            enc_tok, enc_title, enc_artist
        );
        if let Some(dur) = duration {
            url.push_str(&format!("&f_track_length={}", dur));
        }

        let json: Value = self
            .client
            .get(&url)
            .send()
            .await
            .map_err(|e| format!("Musixmatch matcher.track.get failed: {}", e))?
            .json()
            .await
            .map_err(|e| format!("Musixmatch matcher JSON error: {}", e))?;

        let track = json
            .get("message")
            .and_then(|m| m.get("body"))
            .and_then(|b| b.get("track"))
            .ok_or_else(|| "Musixmatch returned no track match".to_string())?;

        let res_title = track
            .get("track_name")
            .and_then(Value::as_str)
            .unwrap_or(title)
            .to_string();
        let res_artist = track
            .get("artist_name")
            .and_then(Value::as_str)
            .unwrap_or(artist)
            .to_string();
        let res_album = track
            .get("album_name")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .map(str::to_string);
        let release_date = track
            .get("first_release_date")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .map(|s| s.split('T').next().unwrap_or(s).to_string());

        let genres: Vec<String> = track
            .get("primary_genres")
            .and_then(|g| g.get("music_genre_list"))
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(|item| {
                        item.get("music_genre")
                            .and_then(|mg| mg.get("music_genre_name"))
                            .and_then(Value::as_str)
                            .map(str::to_string)
                    })
                    .collect()
            })
            .unwrap_or_default();

        let page_url = track
            .get("track_share_url")
            .and_then(Value::as_str)
            .map(|s| s.split('?').next().unwrap_or(s).to_string());

        let mut moods = Vec::new();
        if let Some(commontrack_id) = track.get("commontrack_id").and_then(Value::as_u64) {
            let mood_url = format!(
                "https://apic.musixmatch.com/ws/1.1/track.lyrics.mood.get?app_id=web-desktop-app-v1.0&usertoken={}&commontrack_id={}",
                enc_tok, commontrack_id
            );
            if let Ok(resp) = self.client.get(&mood_url).send().await {
                if let Ok(mood_json) = resp.json::<Value>().await {
                    if let Some(list) = mood_json
                        .get("message")
                        .and_then(|m| m.get("body"))
                        .and_then(|b| b.get("mood_list"))
                        .and_then(Value::as_array)
                    {
                        for item in list {
                            if let Some(label) = item.get("label").and_then(Value::as_str) {
                                moods.push(label.to_string());
                            }
                        }
                    }
                }
            }
        }

        Ok(AboutSongInfo {
            provider: "musixmatch".to_string(),
            title: res_title,
            artist: res_artist,
            album: res_album,
            release_date,
            genres,
            writers: Vec::new(),
            producers: Vec::new(),
            label: None,
            summary: None,
            meaning: None,
            moods,
            page_url,
        })
    }

    // ------------------------------------------------------------------------
    // Tidal Animated Canvas (4 monochrome.tf mirrors + 24h in-memory cache)
    // ------------------------------------------------------------------------

    async fn find_tidal_canvas(
        &self,
        title: &str,
        artist: &str,
        album: Option<&str>,
        duration: Option<u64>,
    ) -> Option<CanvasResult> {
        let cache_key = format!(
            "{}::{}::{}",
            title.trim().to_lowercase(),
            artist.trim().to_lowercase(),
            album.unwrap_or("").trim().to_lowercase()
        );

        {
            let cache = self.tidal_canvas_cache.read().await;
            if let Some((cached, saved_at)) = cache.get(&cache_key) {
                if saved_at.elapsed() < CANVAS_CACHE_TTL {
                    return cached.clone();
                }
            }
        }

        let query = match album.filter(|a| !a.trim().is_empty()) {
            Some(alb) => format!("{} {}", alb.trim(), artist.trim()),
            None => format!("{} {}", title.trim(), artist.trim()),
        };
        let encoded_q: String = url::form_urlencoded::byte_serialize(query.as_bytes()).collect();

        let mut result: Option<CanvasResult> = None;
        for mirror in TIDAL_MONOCHROME_MIRRORS {
            let search_url = format!("{}/search/?s={}", mirror, encoded_q);
            let resp = match self
                .client
                .get(&search_url)
                .timeout(Duration::from_secs(6))
                .send()
                .await
            {
                Ok(r) if r.status().is_success() => r,
                _ => continue,
            };

            let json: Value = match resp.json().await {
                Ok(v) => v,
                Err(_) => continue,
            };

            let items = json
                .get("data")
                .and_then(|d| d.get("items"))
                .and_then(Value::as_array)
                .or_else(|| json.get("items").and_then(Value::as_array));

            let items = match items {
                Some(arr) => arr,
                None => continue,
            };

            for item in items {
                let cand_title = item.get("title").and_then(Value::as_str).unwrap_or("");
                let cand_artist = item
                    .get("artist")
                    .and_then(|a| a.get("name"))
                    .and_then(Value::as_str)
                    .unwrap_or("");
                let cand_dur = item.get("duration").and_then(Value::as_u64);

                let dur_ok = match (duration, cand_dur) {
                    (Some(q), Some(c)) if q > 0 && c > 0 => q.abs_diff(c) <= 15,
                    _ => true,
                };

                if !(loose_match(title, cand_title) && loose_match(artist, cand_artist) && dur_ok) {
                    continue;
                }

                let video_cover = item
                    .get("album")
                    .and_then(|a| a.get("videoCover"))
                    .or_else(|| item.get("videoCover"))
                    .and_then(Value::as_str);

                if let Some(uuid_str) = video_cover {
                    if let Some((video_url, preview_url)) = build_tidal_video_urls(uuid_str) {
                        result = Some(CanvasResult {
                            source: "tidal".to_string(),
                            video_url,
                            preview_url: Some(preview_url),
                        });
                        break;
                    }
                }
            }

            if result.is_some() {
                break;
            }
        }

        let mut cache = self.tidal_canvas_cache.write().await;
        cache.insert(cache_key, (result.clone(), Instant::now()));
        result
    }

    // ------------------------------------------------------------------------
    // Apple Music Animated Canvas (live AMPWebPlay JWT scraping, no hardcoded JWT)
    // ------------------------------------------------------------------------

    async fn get_apple_jwt(&self, force_refresh: bool) -> Option<String> {
        if !force_refresh {
            let guard = self.apple_jwt.read().await;
            if let Some((tok, fetched_at)) = guard.as_ref() {
                if fetched_at.elapsed() < APPLE_JWT_TTL {
                    return Some(tok.clone());
                }
            }
        }

        let browse_html = self
            .client
            .get("https://music.apple.com/us/browse")
            .send()
            .await
            .ok()?
            .text()
            .await
            .ok()?;

        static JS_BUNDLE_RE: OnceLock<Regex> = OnceLock::new();
        let bundle_re = JS_BUNDLE_RE.get_or_init(|| {
            Regex::new(r#"src="(/assets/index[^"]+\.js)""#).expect("valid apple js bundle regex")
        });

        static JWT_RE: OnceLock<Regex> = OnceLock::new();
        let jwt_re = JWT_RE.get_or_init(|| {
            Regex::new(r"eyJhbGciOiJFUzI1NiIs[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")
                .expect("valid apple jwt regex")
        });

        let mut found_jwt: Option<String> = None;
        for cap in bundle_re.captures_iter(&browse_html) {
            let script_path = match cap.get(1) {
                Some(m) => m.as_str(),
                None => continue,
            };
            let script_url = format!("https://music.apple.com{}", script_path);
            let js_body = match self.client.get(&script_url).send().await {
                Ok(r) if r.status().is_success() => match r.text().await {
                    Ok(t) => t,
                    Err(_) => continue,
                },
                _ => continue,
            };
            if let Some(m) = jwt_re.find(&js_body) {
                found_jwt = Some(m.as_str().to_string());
                break;
            }
        }

        if let Some(ref jwt) = found_jwt {
            let mut guard = self.apple_jwt.write().await;
            *guard = Some((jwt.clone(), Instant::now()));
        }
        found_jwt
    }

    async fn find_apple_canvas(
        &self,
        title: &str,
        artist: &str,
        album: Option<&str>,
    ) -> Option<CanvasResult> {
        let mut jwt = self.get_apple_jwt(false).await?;
        let term = match album.filter(|a| !a.trim().is_empty()) {
            Some(alb) => format!("{} {}", alb.trim(), artist.trim()),
            None => format!("{} {}", title.trim(), artist.trim()),
        };
        let encoded_term: String = url::form_urlencoded::byte_serialize(term.as_bytes()).collect();
        let search_url = format!(
            "https://amp-api.music.apple.com/v1/catalog/us/search?term={}&types=albums,songs&limit=5&extend=editorialVideo",
            encoded_term
        );

        let mut resp = self
            .client
            .get(&search_url)
            .header(reqwest::header::AUTHORIZATION, format!("Bearer {}", jwt))
            .header(reqwest::header::ORIGIN, "https://music.apple.com")
            .send()
            .await
            .ok()?;

        // If JWT expired early, refresh once and retry.
        if resp.status().as_u16() == 401 {
            jwt = self.get_apple_jwt(true).await?;
            resp = self
                .client
                .get(&search_url)
                .header(reqwest::header::AUTHORIZATION, format!("Bearer {}", jwt))
                .header(reqwest::header::ORIGIN, "https://music.apple.com")
                .send()
                .await
                .ok()?;
        }

        if !resp.status().is_success() {
            return None;
        }

        let json: Value = resp.json().await.ok()?;
        let results = json.get("results")?;

        for bucket in ["albums", "songs"] {
            let data = match results
                .get(bucket)
                .and_then(|b| b.get("data"))
                .and_then(Value::as_array)
            {
                Some(arr) => arr,
                None => continue,
            };

            for item in data {
                let attrs = match item.get("attributes") {
                    Some(a) => a,
                    None => continue,
                };
                let item_name = attrs.get("name").and_then(Value::as_str).unwrap_or("");
                let item_artist = attrs
                    .get("artistName")
                    .and_then(Value::as_str)
                    .unwrap_or("");

                let name_matches = loose_match(title, item_name)
                    || album.map(|a| loose_match(a, item_name)).unwrap_or(false);
                if !(name_matches && loose_match(artist, item_artist)) {
                    continue;
                }

                if let Some(ev) = attrs.get("editorialVideo") {
                    for variant in [
                        "motionDetailSquare",
                        "motionSquareVideo1x1",
                        "motionDetailTall",
                    ] {
                        if let Some(vobj) = ev.get(variant) {
                            if let Some(video_url) = vobj.get("video").and_then(Value::as_str) {
                                let preview_url = vobj
                                    .get("previewFrame")
                                    .and_then(|pf| pf.get("url"))
                                    .and_then(Value::as_str)
                                    .map(|u| u.replace("{w}", "640").replace("{h}", "640"));
                                return Some(CanvasResult {
                                    source: "apple".to_string(),
                                    video_url: video_url.to_string(),
                                    preview_url,
                                });
                            }
                        }
                    }
                }
            }
        }

        None
    }
}

fn build_tidal_video_urls(uuid_str: &str) -> Option<(String, String)> {
    let parts: Vec<&str> = uuid_str.trim().split('-').collect();
    if parts.len() != 5 || parts.iter().any(|p| p.is_empty()) {
        return None;
    }
    let video_url = format!(
        "https://resources.tidal.com/videos/{}/{}/{}/{}/{}/1280x1280.mp4",
        parts[0], parts[1], parts[2], parts[3], parts[4]
    );
    let preview_url = format!(
        "https://resources.tidal.com/images/{}/{}/{}/{}/{}/640x640.jpg",
        parts[0], parts[1], parts[2], parts[3], parts[4]
    );
    Some((video_url, preview_url))
}

fn extract_named_list(val: Option<&Value>) -> Vec<String> {
    val.and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(|item| item.get("name").and_then(Value::as_str))
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

fn extract_wd_entity_ids(claims: &Value, prop: &str) -> Vec<String> {
    let mut out = Vec::new();
    if let Some(arr) = claims.get(prop).and_then(Value::as_array) {
        for claim in arr {
            if let Some(id) = claim
                .get("mainsnak")
                .and_then(|m| m.get("datavalue"))
                .and_then(|d| d.get("value"))
                .and_then(|v| v.get("id"))
                .and_then(Value::as_str)
            {
                out.push(id.to_string());
            }
        }
    }
    out
}

fn extract_wd_time(claims: &Value, prop: &str) -> Option<String> {
    let raw = claims
        .get(prop)?
        .as_array()?
        .first()?
        .get("mainsnak")?
        .get("datavalue")?
        .get("value")?
        .get("time")?
        .as_str()?;
    let trimmed = raw.trim_start_matches('+');
    let date_part = trimmed.split('T').next().unwrap_or(trimmed);
    Some(date_part.replace("-00", ""))
}

fn loose_match(a: &str, b: &str) -> bool {
    let norm = |s: &str| -> String {
        s.to_lowercase()
            .chars()
            .filter(|c| c.is_alphanumeric() || c.is_whitespace())
            .collect::<String>()
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
    };
    let na = norm(a);
    let nb = norm(b);
    if na.is_empty() || nb.is_empty() {
        return false;
    }
    if na == nb || na.contains(&nb) || nb.contains(&na) {
        return true;
    }
    let ta: std::collections::HashSet<&str> = na.split_whitespace().collect();
    let tb: std::collections::HashSet<&str> = nb.split_whitespace().collect();
    let inter = ta.intersection(&tb).count() as f32;
    let min_len = ta.len().min(tb.len()) as f32;
    min_len > 0.0 && (inter / min_len) >= 0.5
}
