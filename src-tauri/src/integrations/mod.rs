use std::collections::BTreeMap;
use std::time::Duration;

use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use reqwest::Client;
use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::Mutex;
use uuid::Uuid;

const LASTFM_ENDPOINT: &str = "https://ws.audioscrobbler.com/2.0/";
const LIBREFM_ENDPOINT: &str = "https://libre.fm/2.0/";
const LISTENBRAINZ_ENDPOINT: &str = "https://api.listenbrainz.org/1/submit-listens";

// ============================================================================
// Pure-Rust RFC 1321 MD5
// ============================================================================

const MD5_SHIFTS: [u32; 64] = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9,
    14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15,
    21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const MD5_K: [u32; 64] = [
    0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
    0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
    0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
    0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
    0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
    0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
    0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
    0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
];

/// Computes the lowercase hexadecimal MD5 digest of `input` (RFC 1321).
pub fn md5_hex(input: &[u8]) -> String {
    let mut a0: u32 = 0x67452301;
    let mut b0: u32 = 0xefcdab89;
    let mut c0: u32 = 0x98badcfe;
    let mut d0: u32 = 0x10325476;

    let bit_len = (input.len() as u64).wrapping_mul(8);
    let mut msg = Vec::with_capacity(input.len() + 72);
    msg.extend_from_slice(input);
    msg.push(0x80);
    while msg.len() % 64 != 56 {
        msg.push(0x00);
    }
    msg.extend_from_slice(&bit_len.to_le_bytes());

    for chunk in msg.chunks_exact(64) {
        let mut m = [0u32; 16];
        for i in 0..16 {
            m[i] = u32::from_le_bytes([
                chunk[i * 4],
                chunk[i * 4 + 1],
                chunk[i * 4 + 2],
                chunk[i * 4 + 3],
            ]);
        }

        let mut a = a0;
        let mut b = b0;
        let mut c = c0;
        let mut d = d0;

        for i in 0..64 {
            let (f, g) = match i {
                0..=15 => ((b & c) | ((!b) & d), i),
                16..=31 => ((d & b) | ((!d) & c), (5 * i + 1) % 16),
                32..=47 => (b ^ c ^ d, (3 * i + 5) % 16),
                _ => (c ^ (b | (!d)), (7 * i) % 16),
            };
            let temp = d;
            d = c;
            c = b;
            let sum = a
                .wrapping_add(f)
                .wrapping_add(MD5_K[i])
                .wrapping_add(m[g]);
            b = b.wrapping_add(sum.rotate_left(MD5_SHIFTS[i]));
            a = temp;
        }

        a0 = a0.wrapping_add(a);
        b0 = b0.wrapping_add(b);
        c0 = c0.wrapping_add(c);
        d0 = d0.wrapping_add(d);
    }

    let mut digest = [0u8; 16];
    digest[0..4].copy_from_slice(&a0.to_le_bytes());
    digest[4..8].copy_from_slice(&b0.to_le_bytes());
    digest[8..12].copy_from_slice(&c0.to_le_bytes());
    digest[12..16].copy_from_slice(&d0.to_le_bytes());

    let mut hex = String::with_capacity(32);
    for b in digest {
        hex.push_str(&format!("{:02x}", b));
    }
    hex
}

// ============================================================================
// Platform-Specific Discord IPC Stream
// ============================================================================

#[cfg(unix)]
type DiscordStream = tokio::net::UnixStream;

#[cfg(windows)]
type DiscordStream = tokio::net::windows::named_pipe::NamedPipeClient;

struct DiscordConnection {
    client_id: String,
    #[cfg(any(unix, windows))]
    stream: DiscordStream,
}

pub struct IntegrationsService {
    client: Client,
    discord: Mutex<Option<DiscordConnection>>,
}

impl Default for IntegrationsService {
    fn default() -> Self {
        Self::new()
    }
}

impl IntegrationsService {
    pub fn new() -> Self {
        let client = Client::builder()
            .user_agent("Mochy-Desktop/8.5.2")
            .timeout(Duration::from_secs(15))
            .build()
            .unwrap_or_else(|_| Client::new());
        Self {
            client,
            discord: Mutex::new(None),
        }
    }

    // ========================================================================
    // Scrobbling (Last.fm, Libre.fm, ListenBrainz)
    // ========================================================================

    pub async fn scrobble_auth(
        &self,
        service: &str,
        api_key: &str,
        api_secret: &str,
        username: &str,
        password: &str,
    ) -> Result<String, String> {
        let endpoint = audioscrobbler_endpoint(service)?;
        let mut params = BTreeMap::new();
        params.insert("api_key".to_string(), api_key.to_string());
        params.insert("method".to_string(), "auth.getMobileSession".to_string());
        params.insert("password".to_string(), password.to_string());
        params.insert("username".to_string(), username.to_string());

        let sig = sign_audioscrobbler(&params, api_secret);
        let body = build_signed_form_body(&params, &sig);

        let resp = self
            .client
            .post(endpoint)
            .header(
                reqwest::header::CONTENT_TYPE,
                "application/x-www-form-urlencoded",
            )
            .body(body)
            .send()
            .await
            .map_err(|e| format!("Scrobble auth request failed: {}", e))?;

        let json: Value = resp
            .json()
            .await
            .map_err(|e| format!("Scrobble auth JSON error: {}", e))?;

        if let Some(msg) = json.get("message").and_then(Value::as_str) {
            return Err(format!("{} auth error: {}", service, msg));
        }

        json.get("session")
            .and_then(|s| s.get("key"))
            .and_then(Value::as_str)
            .map(str::to_string)
            .ok_or_else(|| format!("{} auth response missing session key", service))
    }

    #[allow(clippy::too_many_arguments)]
    pub async fn scrobble_now_playing(
        &self,
        service: &str,
        api_key: &str,
        api_secret: &str,
        session_key: &str,
        token: &str,
        title: &str,
        artist: &str,
        album: Option<&str>,
        duration: Option<u64>,
    ) -> Result<(), String> {
        if service.eq_ignore_ascii_case("listenbrainz") {
            return self
                .listenbrainz_submit(token, "playing_now", title, artist, album, duration, None)
                .await;
        }

        let endpoint = audioscrobbler_endpoint(service)?;
        let mut params = BTreeMap::new();
        params.insert("api_key".to_string(), api_key.to_string());
        params.insert("artist".to_string(), artist.to_string());
        params.insert("method".to_string(), "track.updateNowPlaying".to_string());
        params.insert("sk".to_string(), session_key.to_string());
        params.insert("track".to_string(), title.to_string());
        if let Some(alb) = album.filter(|s| !s.trim().is_empty()) {
            params.insert("album".to_string(), alb.to_string());
        }
        if let Some(dur) = duration.filter(|&d| d > 0) {
            params.insert("duration".to_string(), dur.to_string());
        }

        self.post_audioscrobbler(endpoint, service, &params, api_secret)
            .await
    }

    #[allow(clippy::too_many_arguments)]
    pub async fn scrobble_track(
        &self,
        service: &str,
        api_key: &str,
        api_secret: &str,
        session_key: &str,
        token: &str,
        title: &str,
        artist: &str,
        album: Option<&str>,
        duration: Option<u64>,
        timestamp: i64,
    ) -> Result<(), String> {
        if service.eq_ignore_ascii_case("listenbrainz") {
            return self
                .listenbrainz_submit(
                    token,
                    "single",
                    title,
                    artist,
                    album,
                    duration,
                    Some(timestamp),
                )
                .await;
        }

        let endpoint = audioscrobbler_endpoint(service)?;
        let mut params = BTreeMap::new();
        params.insert("api_key".to_string(), api_key.to_string());
        params.insert("artist[0]".to_string(), artist.to_string());
        params.insert("method".to_string(), "track.scrobble".to_string());
        params.insert("sk".to_string(), session_key.to_string());
        params.insert("timestamp[0]".to_string(), timestamp.to_string());
        params.insert("track[0]".to_string(), title.to_string());
        if let Some(alb) = album.filter(|s| !s.trim().is_empty()) {
            params.insert("album[0]".to_string(), alb.to_string());
        }
        if let Some(dur) = duration.filter(|&d| d > 0) {
            params.insert("duration[0]".to_string(), dur.to_string());
        }

        self.post_audioscrobbler(endpoint, service, &params, api_secret)
            .await
    }

    async fn post_audioscrobbler(
        &self,
        endpoint: &str,
        service: &str,
        params: &BTreeMap<String, String>,
        api_secret: &str,
    ) -> Result<(), String> {
        let sig = sign_audioscrobbler(params, api_secret);
        let body = build_signed_form_body(params, &sig);

        let resp = self
            .client
            .post(endpoint)
            .header(
                reqwest::header::CONTENT_TYPE,
                "application/x-www-form-urlencoded",
            )
            .body(body)
            .send()
            .await
            .map_err(|e| format!("{} request failed: {}", service, e))?;

        let status = resp.status();
        let json: Value = resp
            .json()
            .await
            .map_err(|e| format!("{} JSON decode failed: {}", service, e))?;

        if let Some(msg) = json.get("message").and_then(Value::as_str) {
            return Err(format!("{} error: {}", service, msg));
        }
        if !status.is_success() {
            return Err(format!("{} HTTP {}", service, status));
        }
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]
    async fn listenbrainz_submit(
        &self,
        token: &str,
        listen_type: &str,
        title: &str,
        artist: &str,
        album: Option<&str>,
        duration: Option<u64>,
        timestamp: Option<i64>,
    ) -> Result<(), String> {
        if token.trim().is_empty() {
            return Err("ListenBrainz token is required".to_string());
        }

        let mut track_meta = serde_json::Map::new();
        track_meta.insert("artist_name".to_string(), Value::String(artist.to_string()));
        track_meta.insert("track_name".to_string(), Value::String(title.to_string()));
        if let Some(alb) = album.filter(|s| !s.trim().is_empty()) {
            track_meta.insert("release_name".to_string(), Value::String(alb.to_string()));
        }
        if let Some(dur) = duration.filter(|&d| d > 0) {
            let mut additional = serde_json::Map::new();
            additional.insert("duration_ms".to_string(), json!(dur * 1000));
            track_meta.insert("additional_info".to_string(), Value::Object(additional));
        }

        let mut item = serde_json::Map::new();
        item.insert("track_metadata".to_string(), Value::Object(track_meta));
        if let Some(ts) = timestamp {
            item.insert("listened_at".to_string(), json!(ts));
        }

        let payload = json!({
            "listen_type": listen_type,
            "payload": [Value::Object(item)]
        });

        let resp = self
            .client
            .post(LISTENBRAINZ_ENDPOINT)
            .header(reqwest::header::AUTHORIZATION, format!("Token {}", token.trim()))
            .json(&payload)
            .send()
            .await
            .map_err(|e| format!("ListenBrainz request failed: {}", e))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            return Err(format!("ListenBrainz HTTP {}: {}", status, body));
        }
        Ok(())
    }

    // ========================================================================
    // Lyrics Translation & Romanization
    // ========================================================================

    pub async fn translate_lyrics(
        &self,
        lines: Vec<String>,
        target_lang: &str,
        provider: &str,
        api_key: Option<&str>,
        model: Option<&str>,
    ) -> Result<Vec<String>, String> {
        if lines.is_empty() {
            return Ok(Vec::new());
        }

        match provider.to_lowercase().as_str() {
            "google" | "" => self.translate_google(&lines, target_lang).await,
            "deepl" => {
                let key = api_key
                    .filter(|k| !k.trim().is_empty())
                    .ok_or_else(|| "DeepL API key is required".to_string())?;
                self.translate_deepl(&lines, target_lang, key).await
            }
            "mistral" => {
                let key = api_key
                    .filter(|k| !k.trim().is_empty())
                    .ok_or_else(|| "Mistral API key is required".to_string())?;
                let mdl = model
                    .filter(|m| !m.trim().is_empty())
                    .unwrap_or("mistral-small-latest");
                self.translate_llm(
                    "https://api.mistral.ai/v1/chat/completions",
                    key,
                    mdl,
                    &lines,
                    target_lang,
                )
                .await
            }
            "openrouter" => {
                let key = api_key
                    .filter(|k| !k.trim().is_empty())
                    .ok_or_else(|| "OpenRouter API key is required".to_string())?;
                let mdl = model
                    .filter(|m| !m.trim().is_empty())
                    .unwrap_or("openai/gpt-4o-mini");
                self.translate_llm(
                    "https://openrouter.ai/api/v1/chat/completions",
                    key,
                    mdl,
                    &lines,
                    target_lang,
                )
                .await
            }
            other => Err(format!("Unsupported translation provider: {}", other)),
        }
    }

    async fn translate_google(
        &self,
        lines: &[String],
        target_lang: &str,
    ) -> Result<Vec<String>, String> {
        let mut output = Vec::with_capacity(lines.len());
        let tl: String = url::form_urlencoded::byte_serialize(target_lang.as_bytes()).collect();

        // Batch lines in small chunks to stay safely below GET URL limits.
        let mut idx = 0;
        while idx < lines.len() {
            let mut batch = Vec::new();
            let mut char_count = 0usize;
            while idx < lines.len() && batch.len() < 20 && char_count < 1400 {
                char_count += lines[idx].len() + 1;
                batch.push(lines[idx].as_str());
                idx += 1;
            }

            let joined = batch.join("\n");
            let encoded_q: String =
                url::form_urlencoded::byte_serialize(joined.as_bytes()).collect();
            let url = format!(
                "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl={}&dt=t&q={}",
                tl, encoded_q
            );

            let resp = self
                .client
                .get(&url)
                .send()
                .await
                .map_err(|e| format!("Google Translate request failed: {}", e))?;

            if !resp.status().is_success() {
                return Err(format!("Google Translate HTTP {}", resp.status()));
            }

            let json: Value = resp
                .json()
                .await
                .map_err(|e| format!("Google Translate JSON error: {}", e))?;

            let mut full = String::new();
            if let Some(segments) = json.get(0).and_then(Value::as_array) {
                for seg in segments {
                    if let Some(part) = seg.get(0).and_then(Value::as_str) {
                        full.push_str(part);
                    }
                }
            }

            let mut split_lines: Vec<String> = full.split('\n').map(str::to_string).collect();
            split_lines.resize(batch.len(), String::new());
            output.extend(split_lines);
        }

        Ok(output)
    }

    async fn translate_deepl(
        &self,
        lines: &[String],
        target_lang: &str,
        api_key: &str,
    ) -> Result<Vec<String>, String> {
        let endpoint = if api_key.trim().ends_with(":fx") {
            "https://api-free.deepl.com/v2/translate"
        } else {
            "https://api.deepl.com/v2/translate"
        };

        let payload = json!({
            "text": lines,
            "target_lang": target_lang.trim().to_uppercase(),
        });

        let resp = self
            .client
            .post(endpoint)
            .header(
                reqwest::header::AUTHORIZATION,
                format!("DeepL-Auth-Key {}", api_key.trim()),
            )
            .json(&payload)
            .send()
            .await
            .map_err(|e| format!("DeepL request failed: {}", e))?;

        if !resp.status().is_success() {
            return Err(format!("DeepL HTTP {}", resp.status()));
        }

        let json: Value = resp
            .json()
            .await
            .map_err(|e| format!("DeepL JSON error: {}", e))?;

        let translations = json
            .get("translations")
            .and_then(Value::as_array)
            .ok_or_else(|| "DeepL response missing translations".to_string())?;

        Ok(translations
            .iter()
            .map(|t| {
                t.get("text")
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .to_string()
            })
            .collect())
    }

    async fn translate_llm(
        &self,
        endpoint: &str,
        api_key: &str,
        model: &str,
        lines: &[String],
        target_lang: &str,
    ) -> Result<Vec<String>, String> {
        let numbered: String = lines
            .iter()
            .enumerate()
            .map(|(i, l)| format!("{}: {}", i + 1, l))
            .collect::<Vec<_>>()
            .join("\n");

        let system_prompt = format!(
            "Translate song lyrics line-by-line into {}. Return ONLY a JSON array of strings with the exact same number of elements ({}) in the same order. Preserve empty strings for blank lines.",
            target_lang,
            lines.len()
        );

        let payload = json!({
            "model": model,
            "temperature": 0.2,
            "messages": [
                { "role": "system", "content": system_prompt },
                { "role": "user", "content": numbered }
            ]
        });

        let resp = self
            .client
            .post(endpoint)
            .header(
                reqwest::header::AUTHORIZATION,
                format!("Bearer {}", api_key.trim()),
            )
            .json(&payload)
            .send()
            .await
            .map_err(|e| format!("LLM translation request failed: {}", e))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            return Err(format!("LLM translation HTTP {}: {}", status, body));
        }

        let json: Value = resp
            .json()
            .await
            .map_err(|e| format!("LLM translation JSON error: {}", e))?;

        let content = json
            .get("choices")
            .and_then(Value::as_array)
            .and_then(|c| c.first())
            .and_then(|c| c.get("message"))
            .and_then(|m| m.get("content"))
            .and_then(Value::as_str)
            .ok_or_else(|| "LLM translation missing message content".to_string())?;

        // Extract JSON array even if wrapped in markdown fences.
        let trimmed = content.trim();
        let json_slice = match (trimmed.find('['), trimmed.rfind(']')) {
            (Some(s), Some(e)) if e >= s => &trimmed[s..=e],
            _ => trimmed,
        };

        if let Ok(arr) = serde_json::from_str::<Vec<String>>(json_slice) {
            let mut out = arr;
            out.resize(lines.len(), String::new());
            return Ok(out);
        }

        let mut fallback: Vec<String> = trimmed
            .lines()
            .map(|l| {
                l.split_once(": ")
                    .map(|(_, rest)| rest.to_string())
                    .unwrap_or_else(|| l.to_string())
            })
            .collect();
        fallback.resize(lines.len(), String::new());
        Ok(fallback)
    }

    /// Deterministic romanization for Hiragana/Katakana, Hangul, Cyrillic, Greek,
    /// Devanagari, and Gurmukhi (Punjabi).
    pub fn romanize_lines(&self, lines: Vec<String>) -> Vec<String> {
        lines.into_iter().map(|line| romanize_text(&line)).collect()
    }

    // ========================================================================
    // Native Discord Rich Presence (IPC)
    // ========================================================================

    #[allow(clippy::too_many_arguments)]
    pub async fn discord_update(
        &self,
        client_id: &str,
        title: &str,
        artist: &str,
        album: Option<&str>,
        cover_url: Option<&str>,
        is_playing: bool,
        start_ts: Option<i64>,
        end_ts: Option<i64>,
    ) -> Result<(), String> {
        if client_id.trim().is_empty() {
            return Ok(());
        }

        let mut guard = self.discord.lock().await;
        let needs_connect = match guard.as_ref() {
            Some(conn) => conn.client_id != client_id,
            None => true,
        };

        if needs_connect {
            *guard = match connect_discord_ipc(client_id).await {
                Ok(conn) => Some(conn),
                Err(_) => {
                    // Discord is not running; degrade gracefully.
                    return Ok(());
                }
            };
        }

        let mut activity = serde_json::Map::new();
        activity.insert("type".to_string(), json!(2)); // Listening
        activity.insert("details".to_string(), Value::String(title.to_string()));
        activity.insert("state".to_string(), Value::String(artist.to_string()));

        let mut assets = serde_json::Map::new();
        if let Some(url) = cover_url.filter(|u| !u.trim().is_empty()) {
            assets.insert("large_image".to_string(), Value::String(url.to_string()));
        }
        if let Some(alb) = album.filter(|a| !a.trim().is_empty()) {
            assets.insert("large_text".to_string(), Value::String(alb.to_string()));
        }
        assets.insert(
            "small_text".to_string(),
            Value::String(if is_playing { "Playing" } else { "Paused" }.to_string()),
        );
        if !assets.is_empty() {
            activity.insert("assets".to_string(), Value::Object(assets));
        }

        if is_playing {
            let mut timestamps = serde_json::Map::new();
            if let Some(s) = start_ts {
                timestamps.insert("start".to_string(), json!(s));
            }
            if let Some(e) = end_ts {
                timestamps.insert("end".to_string(), json!(e));
            }
            if !timestamps.is_empty() {
                activity.insert("timestamps".to_string(), Value::Object(timestamps));
            }
        }

        let payload = json!({
            "cmd": "SET_ACTIVITY",
            "args": {
                "pid": std::process::id(),
                "activity": Value::Object(activity)
            },
            "nonce": Uuid::new_v4().to_string()
        });

        if let Some(conn) = guard.as_mut() {
            if send_discord_frame(conn, 1, &payload).await.is_err() {
                *guard = None;
            }
        }

        Ok(())
    }

    pub async fn discord_clear(&self) -> Result<(), String> {
        let mut guard = self.discord.lock().await;
        if let Some(mut conn) = guard.take() {
            let payload = json!({
                "cmd": "SET_ACTIVITY",
                "args": {
                    "pid": std::process::id(),
                    "activity": Value::Null
                },
                "nonce": Uuid::new_v4().to_string()
            });
            let _ = send_discord_frame(&mut conn, 1, &payload).await;
        }
        Ok(())
    }

    // ========================================================================
    // WebDAV Cloud Backup
    // ========================================================================

    pub async fn webdav_upload(
        &self,
        url: &str,
        username: &str,
        password: &str,
        filename: &str,
        json_body: String,
    ) -> Result<(), String> {
        let target = build_webdav_url(url, filename)?;
        let auth = format!(
            "Basic {}",
            BASE64_STANDARD.encode(format!("{}:{}", username, password))
        );

        let resp = self
            .client
            .put(&target)
            .header(reqwest::header::AUTHORIZATION, auth)
            .header(
                reqwest::header::CONTENT_TYPE,
                "application/json; charset=utf-8",
            )
            .body(json_body)
            .send()
            .await
            .map_err(|e| format!("WebDAV upload failed: {}", e))?;

        if !resp.status().is_success() {
            return Err(format!("WebDAV upload HTTP {}", resp.status()));
        }
        Ok(())
    }

    pub async fn webdav_download(
        &self,
        url: &str,
        username: &str,
        password: &str,
        filename: &str,
    ) -> Result<String, String> {
        let target = build_webdav_url(url, filename)?;
        let auth = format!(
            "Basic {}",
            BASE64_STANDARD.encode(format!("{}:{}", username, password))
        );

        let resp = self
            .client
            .get(&target)
            .header(reqwest::header::AUTHORIZATION, auth)
            .send()
            .await
            .map_err(|e| format!("WebDAV download failed: {}", e))?;

        if !resp.status().is_success() {
            return Err(format!("WebDAV download HTTP {}", resp.status()));
        }

        resp.text()
            .await
            .map_err(|e| format!("WebDAV download body read failed: {}", e))
    }

    // ========================================================================
    // CSV Export / Import (RFC 4180)
    // ========================================================================

    pub fn export_songs_csv(
        &self,
        rows: &[(String, String, String, String, Option<u64>)],
    ) -> String {
        let mut out = String::from("id,title,artists,album,duration\r\n");
        for (id, title, artists, album, duration) in rows {
            out.push_str(&csv_escape(id));
            out.push(',');
            out.push_str(&csv_escape(title));
            out.push(',');
            out.push_str(&csv_escape(artists));
            out.push(',');
            out.push_str(&csv_escape(album));
            out.push(',');
            if let Some(d) = duration {
                out.push_str(&d.to_string());
            }
            out.push_str("\r\n");
        }
        out
    }

    pub fn parse_csv_tracks(&self, csv_text: &str) -> Vec<(String, String, String)> {
        let cleaned = csv_text.strip_prefix('\u{feff}').unwrap_or(csv_text);
        let records = parse_rfc4180_csv(cleaned);
        if records.is_empty() {
            return Vec::new();
        }

        let header = &records[0];
        let mut title_idx: Option<usize> = None;
        let mut artist_idx: Option<usize> = None;
        let mut album_idx: Option<usize> = None;

        for (i, col) in header.iter().enumerate() {
            let norm = col.trim().to_lowercase();
            if title_idx.is_none()
                && matches!(
                    norm.as_str(),
                    "title" | "track name" | "track" | "song" | "song name" | "name"
                )
            {
                title_idx = Some(i);
            } else if artist_idx.is_none()
                && matches!(
                    norm.as_str(),
                    "artists"
                        | "artist"
                        | "artist name(s)"
                        | "artist name"
                        | "artist(s)"
                        | "performer"
                )
            {
                artist_idx = Some(i);
            } else if album_idx.is_none()
                && matches!(norm.as_str(), "album" | "album name" | "release")
            {
                album_idx = Some(i);
            }
        }

        let (start_row, t_idx, a_idx, alb_idx) = match (title_idx, artist_idx) {
            (Some(t), Some(a)) => (1, t, a, album_idx),
            _ => (0, 0, 1, Some(2)),
        };

        let mut tracks = Vec::new();
        for row in records.iter().skip(start_row) {
            let title = row.get(t_idx).map(|s| s.trim()).unwrap_or("");
            let artist = row.get(a_idx).map(|s| s.trim()).unwrap_or("");
            if title.is_empty() && artist.is_empty() {
                continue;
            }
            let album = alb_idx
                .and_then(|i| row.get(i))
                .map(|s| s.trim())
                .unwrap_or("");
            tracks.push((title.to_string(), artist.to_string(), album.to_string()));
        }
        tracks
    }
}

// ============================================================================
// Helpers: Audioscrobbler, WebDAV, Discord IPC, CSV
// ============================================================================

fn audioscrobbler_endpoint(service: &str) -> Result<&'static str, String> {
    match service.to_lowercase().as_str() {
        "lastfm" | "last.fm" => Ok(LASTFM_ENDPOINT),
        "librefm" | "libre.fm" => Ok(LIBREFM_ENDPOINT),
        other => Err(format!("Unsupported scrobble service: {}", other)),
    }
}

fn sign_audioscrobbler(params: &BTreeMap<String, String>, api_secret: &str) -> String {
    let mut raw = String::new();
    for (k, v) in params {
        raw.push_str(k);
        raw.push_str(v);
    }
    raw.push_str(api_secret);
    md5_hex(raw.as_bytes())
}

fn build_signed_form_body(params: &BTreeMap<String, String>, api_sig: &str) -> String {
    let mut ser = url::form_urlencoded::Serializer::new(String::new());
    for (k, v) in params {
        ser.append_pair(k, v);
    }
    ser.append_pair("api_sig", api_sig);
    ser.append_pair("format", "json");
    ser.finish()
}

fn build_webdav_url(base: &str, filename: &str) -> Result<String, String> {
    let trimmed_base = base.trim().trim_end_matches('/');
    let trimmed_file = filename.trim().trim_start_matches('/');
    if trimmed_base.is_empty() || trimmed_file.is_empty() {
        return Err("WebDAV URL and filename must not be empty".to_string());
    }
    Ok(format!("{}/{}", trimmed_base, trimmed_file))
}

#[cfg(unix)]
async fn connect_discord_ipc(client_id: &str) -> Result<DiscordConnection, String> {
    let mut dirs = Vec::new();
    for var in ["XDG_RUNTIME_DIR", "TMPDIR", "TMP", "TEMP"] {
        if let Ok(val) = std::env::var(var) {
            if !val.is_empty() {
                dirs.push(val);
            }
        }
    }
    dirs.push("/tmp".to_string());

    let mut stream_opt = None;
    'outer: for dir in &dirs {
        let base = dir.trim_end_matches('/');
        for sub in ["", "/app/com.discordapp.Discord", "/snap.discord"] {
            for i in 0..10 {
                let path = format!("{}{}/discord-ipc-{}", base, sub, i);
                if let Ok(stream) = tokio::net::UnixStream::connect(&path).await {
                    stream_opt = Some(stream);
                    break 'outer;
                }
            }
        }
    }

    let stream = stream_opt.ok_or_else(|| "Discord IPC socket not found".to_string())?;
    let mut conn = DiscordConnection {
        client_id: client_id.to_string(),
        stream,
    };

    let handshake = json!({ "v": 1, "client_id": client_id });
    send_discord_frame(&mut conn, 0, &handshake).await?;
    Ok(conn)
}

#[cfg(windows)]
async fn connect_discord_ipc(client_id: &str) -> Result<DiscordConnection, String> {
    let mut pipe_opt = None;
    for i in 0..10 {
        let path = format!(r"\\.\pipe\discord-ipc-{}", i);
        if let Ok(pipe) = tokio::net::windows::named_pipe::ClientOptions::new().open(&path) {
            pipe_opt = Some(pipe);
            break;
        }
    }

    let stream = pipe_opt.ok_or_else(|| "Discord IPC named pipe not found".to_string())?;
    let mut conn = DiscordConnection {
        client_id: client_id.to_string(),
        stream,
    };

    let handshake = json!({ "v": 1, "client_id": client_id });
    send_discord_frame(&mut conn, 0, &handshake).await?;
    Ok(conn)
}

#[cfg(not(any(unix, windows)))]
async fn connect_discord_ipc(_client_id: &str) -> Result<DiscordConnection, String> {
    Err("Discord IPC is unsupported on this platform".to_string())
}

#[cfg(any(unix, windows))]
async fn send_discord_frame(
    conn: &mut DiscordConnection,
    opcode: u32,
    payload: &Value,
) -> Result<Value, String> {
    let body = serde_json::to_vec(payload).map_err(|e| format!("Discord JSON encode: {}", e))?;
    let mut frame = Vec::with_capacity(8 + body.len());
    frame.extend_from_slice(&opcode.to_le_bytes());
    frame.extend_from_slice(&(body.len() as u32).to_le_bytes());
    frame.extend_from_slice(&body);

    conn.stream
        .write_all(&frame)
        .await
        .map_err(|e| format!("Discord IPC write failed: {}", e))?;

    let mut header = [0u8; 8];
    tokio::time::timeout(Duration::from_secs(3), conn.stream.read_exact(&mut header))
        .await
        .map_err(|_| "Discord IPC read timeout".to_string())?
        .map_err(|e| format!("Discord IPC header read failed: {}", e))?;

    let len = u32::from_le_bytes([header[4], header[5], header[6], header[7]]) as usize;
    if len > 1024 * 1024 {
        return Err("Discord IPC frame too large".to_string());
    }
    let mut resp_buf = vec![0u8; len];
    tokio::time::timeout(
        Duration::from_secs(3),
        conn.stream.read_exact(&mut resp_buf),
    )
    .await
    .map_err(|_| "Discord IPC body timeout".to_string())?
    .map_err(|e| format!("Discord IPC body read failed: {}", e))?;

    serde_json::from_slice(&resp_buf).map_err(|e| format!("Discord IPC JSON decode: {}", e))
}

#[cfg(not(any(unix, windows)))]
async fn send_discord_frame(
    _conn: &mut DiscordConnection,
    _opcode: u32,
    _payload: &Value,
) -> Result<Value, String> {
    Err("Discord IPC is unsupported on this platform".to_string())
}

fn csv_escape(field: &str) -> String {
    if field.contains(',') || field.contains('"') || field.contains('\n') || field.contains('\r') {
        format!("\"{}\"", field.replace('"', "\"\""))
    } else {
        field.to_string()
    }
}

fn parse_rfc4180_csv(input: &str) -> Vec<Vec<String>> {
    let mut records: Vec<Vec<String>> = Vec::new();
    let mut row: Vec<String> = Vec::new();
    let mut field = String::new();
    let mut in_quotes = false;
    let mut chars = input.chars().peekable();

    while let Some(c) = chars.next() {
        if in_quotes {
            if c == '"' {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    field.push('"');
                } else {
                    in_quotes = false;
                }
            } else {
                field.push(c);
            }
        } else {
            match c {
                '"' if field.is_empty() => {
                    in_quotes = true;
                }
                ',' => {
                    row.push(std::mem::take(&mut field));
                }
                '\r' => {
                    if chars.peek() == Some(&'\n') {
                        chars.next();
                    }
                    row.push(std::mem::take(&mut field));
                    records.push(std::mem::take(&mut row));
                }
                '\n' => {
                    row.push(std::mem::take(&mut field));
                    records.push(std::mem::take(&mut row));
                }
                _ => field.push(c),
            }
        }
    }

    if !field.is_empty() || !row.is_empty() {
        row.push(field);
        records.push(row);
    }

    records
}

// ============================================================================
// Deterministic Multi-Script Romanization
// (Hiragana/Katakana, Hangul, Cyrillic, Greek, Devanagari, Gurmukhi/Punjabi)
// ============================================================================

fn romanize_text(input: &str) -> String {
    let chars: Vec<char> = input.chars().collect();
    let mut out = String::with_capacity(input.len() * 2);
    let mut i = 0;

    while i < chars.len() {
        let ch = chars[i];

        // 1. Hiragana / Katakana
        if is_kana(ch) {
            if ch == 'っ' || ch == 'ッ' {
                if let Some(&next_ch) = chars.get(i + 1) {
                    if let Some(rom) = kana_single(next_ch) {
                        if let Some(first) = rom.chars().next() {
                            if first.is_ascii_alphabetic() {
                                out.push(first);
                            }
                        }
                    }
                }
                i += 1;
                continue;
            }
            if ch == 'ー' {
                if let Some(last) = out.chars().last() {
                    if matches!(last, 'a' | 'e' | 'i' | 'o' | 'u') {
                        out.push(last);
                    }
                }
                i += 1;
                continue;
            }
            if let Some(&next_ch) = chars.get(i + 1) {
                if let Some(digraph) = kana_digraph(ch, next_ch) {
                    out.push_str(digraph);
                    i += 2;
                    continue;
                }
            }
            if let Some(rom) = kana_single(ch) {
                out.push_str(rom);
            } else {
                out.push(ch);
            }
            i += 1;
            continue;
        }

        // 2. Hangul Syllables (U+AC00..=U+D7A3)
        if ('\u{AC00}'..='\u{D7A3}').contains(&ch) {
            romanize_hangul_syllable(ch, &mut out);
            i += 1;
            continue;
        }

        // 3. Cyrillic
        if let Some(rom) = cyrillic_char(ch) {
            out.push_str(rom);
            i += 1;
            continue;
        }

        // 4. Greek
        if let Some(rom) = greek_char(ch) {
            out.push_str(rom);
            i += 1;
            continue;
        }

        // 5. Devanagari (U+0900..=U+097F)
        if ('\u{0900}'..='\u{097F}').contains(&ch) {
            let consumed = romanize_devanagari(&chars, i, &mut out);
            i += consumed;
            continue;
        }

        // 6. Gurmukhi / Punjabi (U+0A00..=U+0A7F)
        if ('\u{0A00}'..='\u{0A7F}').contains(&ch) {
            let consumed = romanize_gurmukhi(&chars, i, &mut out);
            i += consumed;
            continue;
        }

        out.push(ch);
        i += 1;
    }

    out
}

fn is_kana(c: char) -> bool {
    ('\u{3040}'..='\u{309F}').contains(&c) || ('\u{30A0}'..='\u{30FF}').contains(&c)
}

fn to_hiragana(c: char) -> char {
    if ('\u{30A1}'..='\u{30F6}').contains(&c) {
        char::from_u32((c as u32) - 0x60).unwrap_or(c)
    } else {
        c
    }
}

fn kana_digraph(first: char, second: char) -> Option<&'static str> {
    let a = to_hiragana(first);
    let b = to_hiragana(second);
    match (a, b) {
        ('き', 'ゃ') => Some("kya"),
        ('き', 'ゅ') => Some("kyu"),
        ('き', 'ょ') => Some("kyo"),
        ('し', 'ゃ') => Some("sha"),
        ('し', 'ゅ') => Some("shu"),
        ('し', 'ょ') => Some("sho"),
        ('ち', 'ゃ') => Some("cha"),
        ('ち', 'ゅ') => Some("chu"),
        ('ち', 'ょ') => Some("cho"),
        ('に', 'ゃ') => Some("nya"),
        ('に', 'ゅ') => Some("nyu"),
        ('に', 'ょ') => Some("nyo"),
        ('ひ', 'ゃ') => Some("hya"),
        ('ひ', 'ゅ') => Some("hyu"),
        ('ひ', 'ょ') => Some("hyo"),
        ('み', 'ゃ') => Some("mya"),
        ('み', 'ゅ') => Some("myu"),
        ('み', 'ょ') => Some("myo"),
        ('り', 'ゃ') => Some("rya"),
        ('り', 'ゅ') => Some("ryu"),
        ('り', 'ょ') => Some("ryo"),
        ('ぎ', 'ゃ') => Some("gya"),
        ('ぎ', 'ゅ') => Some("gyu"),
        ('ぎ', 'ょ') => Some("gyo"),
        ('じ', 'ゃ') => Some("ja"),
        ('じ', 'ゅ') => Some("ju"),
        ('じ', 'ょ') => Some("jo"),
        ('び', 'ゃ') => Some("bya"),
        ('び', 'ゅ') => Some("byu"),
        ('び', 'ょ') => Some("byo"),
        ('ぴ', 'ゃ') => Some("pya"),
        ('ぴ', 'ゅ') => Some("pyu"),
        ('ぴ', 'ょ') => Some("pyo"),
        ('ふ', 'ぁ') => Some("fa"),
        ('ふ', 'ぃ') => Some("fi"),
        ('ふ', 'ぇ') => Some("fe"),
        ('ふ', 'ぉ') => Some("fo"),
        _ => None,
    }
}

fn kana_single(ch: char) -> Option<&'static str> {
    match to_hiragana(ch) {
        'あ' | 'ぁ' => Some("a"),
        'い' | 'ぃ' => Some("i"),
        'う' | 'ぅ' => Some("u"),
        'え' | 'ぇ' => Some("e"),
        'お' | 'ぉ' => Some("o"),
        'か' => Some("ka"),
        'き' => Some("ki"),
        'く' => Some("ku"),
        'け' => Some("ke"),
        'こ' => Some("ko"),
        'さ' => Some("sa"),
        'し' => Some("shi"),
        'す' => Some("su"),
        'せ' => Some("se"),
        'そ' => Some("so"),
        'た' => Some("ta"),
        'ち' => Some("chi"),
        'つ' => Some("tsu"),
        'て' => Some("te"),
        'と' => Some("to"),
        'な' => Some("na"),
        'に' => Some("ni"),
        'ぬ' => Some("nu"),
        'ね' => Some("ne"),
        'の' => Some("no"),
        'は' => Some("ha"),
        'ひ' => Some("hi"),
        'ふ' => Some("fu"),
        'へ' => Some("he"),
        'ほ' => Some("ho"),
        'ま' => Some("ma"),
        'み' => Some("mi"),
        'む' => Some("mu"),
        'め' => Some("me"),
        'も' => Some("mo"),
        'や' | 'ゃ' => Some("ya"),
        'ゆ' | 'ゅ' => Some("yu"),
        'よ' | 'ょ' => Some("yo"),
        'ら' => Some("ra"),
        'り' => Some("ri"),
        'る' => Some("ru"),
        'れ' => Some("re"),
        'ろ' => Some("ro"),
        'わ' | 'ゎ' => Some("wa"),
        'ゐ' => Some("wi"),
        'ゑ' => Some("we"),
        'を' => Some("wo"),
        'ん' => Some("n"),
        'が' => Some("ga"),
        'ぎ' => Some("gi"),
        'ぐ' => Some("gu"),
        'げ' => Some("ge"),
        'ご' => Some("go"),
        'ざ' => Some("za"),
        'じ' => Some("ji"),
        'ず' => Some("zu"),
        'ぜ' => Some("ze"),
        'ぞ' => Some("zo"),
        'だ' => Some("da"),
        'ぢ' => Some("ji"),
        'づ' => Some("zu"),
        'で' => Some("de"),
        'ど' => Some("do"),
        'ば' => Some("ba"),
        'び' => Some("bi"),
        'ぶ' => Some("bu"),
        'べ' => Some("be"),
        'ぼ' => Some("bo"),
        'ぱ' => Some("pa"),
        'ぴ' => Some("pi"),
        'ぷ' => Some("pu"),
        'ぺ' => Some("pe"),
        'ぽ' => Some("po"),
        'ゔ' => Some("vu"),
        _ => None,
    }
}

fn romanize_hangul_syllable(ch: char, out: &mut String) {
    const INITIALS: [&str; 19] = [
        "g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t",
        "p", "h",
    ];
    const MEDIALS: [&str; 21] = [
        "a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo",
        "we", "wi", "yu", "eu", "ui", "i",
    ];
    const FINALS: [&str; 28] = [
        "", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "l", "l", "m", "p",
        "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t",
    ];

    let code = (ch as u32) - 0xAC00;
    let initial = (code / 588) as usize;
    let medial = ((code % 588) / 28) as usize;
    let final_c = (code % 28) as usize;

    out.push_str(INITIALS[initial]);
    out.push_str(MEDIALS[medial]);
    out.push_str(FINALS[final_c]);
}

fn cyrillic_char(c: char) -> Option<&'static str> {
    Some(match c {
        'А' => "A", 'а' => "a", 'Б' => "B", 'б' => "b", 'В' => "V", 'в' => "v",
        'Г' => "G", 'г' => "g", 'Д' => "D", 'д' => "d", 'Е' => "E", 'е' => "e",
        'Ё' => "Yo", 'ё' => "yo", 'Ж' => "Zh", 'ж' => "zh", 'З' => "Z", 'з' => "z",
        'И' => "I", 'и' => "i", 'Й' => "Y", 'й' => "y", 'К' => "K", 'к' => "k",
        'Л' => "L", 'л' => "l", 'М' => "M", 'м' => "m", 'Н' => "N", 'н' => "n",
        'О' => "O", 'о' => "o", 'П' => "P", 'п' => "p", 'Р' => "R", 'р' => "r",
        'С' => "S", 'с' => "s", 'Т' => "T", 'т' => "t", 'У' => "U", 'у' => "u",
        'Ф' => "F", 'ф' => "f", 'Х' => "Kh", 'х' => "kh", 'Ц' => "Ts", 'ц' => "ts",
        'Ч' => "Ch", 'ч' => "ch", 'Ш' => "Sh", 'ш' => "sh", 'Щ' => "Shch", 'щ' => "shch",
        'Ъ' | 'ъ' | 'Ь' | 'ь' => "",
        'Ы' => "Y", 'ы' => "y", 'Э' => "E", 'э' => "e", 'Ю' => "Yu", 'ю' => "yu",
        'Я' => "Ya", 'я' => "ya",
        'І' => "I", 'і' => "i", 'Ї' => "Yi", 'ї' => "yi", 'Є' => "Ye", 'є' => "ye",
        'Ґ' => "G", 'ґ' => "g",
        _ => return None,
    })
}

fn greek_char(c: char) -> Option<&'static str> {
    Some(match c {
        'Α' | 'Ά' => "A", 'α' | 'ά' => "a", 'Β' => "V", 'β' => "v",
        'Γ' => "G", 'γ' => "g", 'Δ' => "D", 'δ' => "d",
        'Ε' | 'Έ' => "E", 'ε' | 'έ' => "e", 'Ζ' => "Z", 'ζ' => "z",
        'Η' | 'Ή' => "I", 'η' | 'ή' => "i", 'Θ' => "Th", 'θ' => "th",
        'Ι' | 'Ί' | 'Ϊ' => "I", 'ι' | 'ί' | 'ϊ' | 'ΐ' => "i",
        'Κ' => "K", 'κ' => "k", 'Λ' => "L", 'λ' => "l",
        'Μ' => "M", 'μ' => "m", 'Ν' => "N", 'ν' => "n",
        'Ξ' => "X", 'ξ' => "x", 'Ο' | 'Ό' => "O", 'ο' | 'ό' => "o",
        'Π' => "P", 'π' => "p", 'Ρ' => "R", 'ρ' => "r",
        'Σ' => "S", 'σ' | 'ς' => "s", 'Τ' => "T", 'τ' => "t",
        'Υ' | 'Ύ' | 'Ϋ' => "Y", 'υ' | 'ύ' | 'ϋ' | 'ΰ' => "y",
        'Φ' => "F", 'φ' => "f", 'Χ' => "Ch", 'χ' => "ch",
        'Ψ' => "Ps", 'ψ' => "ps", 'Ω' | 'Ώ' => "O", 'ω' | 'ώ' => "o",
        _ => return None,
    })
}

fn romanize_devanagari(chars: &[char], idx: usize, out: &mut String) -> usize {
    let c = chars[idx];
    if let Some(v) = devanagari_vowel(c) {
        out.push_str(v);
        return 1;
    }
    if let Some(cons) = devanagari_consonant(c) {
        let mut consumed = 1;
        // Handle nukta (U+093C)
        let base = if chars.get(idx + 1) == Some(&'\u{093C}') {
            consumed = 2;
            match c {
                'क' => "q",
                'ख' => "kh",
                'ग' => "gh",
                'ज' => "z",
                'ड' => "r",
                'ढ' => "rh",
                'फ' => "f",
                _ => cons,
            }
        } else {
            cons
        };
        out.push_str(base);

        match chars.get(idx + consumed).copied() {
            Some('\u{094D}') => {
                // Virama/halant suppresses inherent 'a'
                consumed += 1;
            }
            Some(next) if devanagari_matra(next).is_some() => {
                out.push_str(devanagari_matra(next).unwrap());
                consumed += 1;
            }
            _ => {
                out.push('a');
            }
        }
        return consumed;
    }
    match c {
        '\u{0901}' | '\u{0902}' => out.push('n'),
        '\u{0903}' => out.push('h'),
        '।' => out.push('.'),
        _ => out.push(c),
    }
    1
}

fn devanagari_vowel(c: char) -> Option<&'static str> {
    Some(match c {
        'अ' => "a", 'आ' => "aa", 'इ' => "i", 'ई' => "ee", 'उ' => "u", 'ऊ' => "oo",
        'ऋ' => "ri", 'ए' => "e", 'ऐ' => "ai", 'ओ' => "o", 'औ' => "au",
        _ => return None,
    })
}

fn devanagari_matra(c: char) -> Option<&'static str> {
    Some(match c {
        '\u{093E}' => "aa", '\u{093F}' => "i", '\u{0940}' => "ee", '\u{0941}' => "u",
        '\u{0942}' => "oo", '\u{0943}' => "ri", '\u{0947}' => "e", '\u{0948}' => "ai",
        '\u{094B}' => "o", '\u{094C}' => "au",
        _ => return None,
    })
}

fn devanagari_consonant(c: char) -> Option<&'static str> {
    Some(match c {
        'क' => "k", 'ख' => "kh", 'ग' => "g", 'घ' => "gh", 'ङ' => "ng",
        'च' => "ch", 'छ' => "chh", 'ज' => "j", 'झ' => "jh", 'ञ' => "ny",
        'ट' => "t", 'ठ' => "th", 'ड' => "d", 'ढ' => "dh", 'ण' => "n",
        'त' => "t", 'थ' => "th", 'द' => "d", 'ध' => "dh", 'न' => "n",
        'प' => "p", 'फ' => "ph", 'ब' => "b", 'भ' => "bh", 'म' => "m",
        'य' => "y", 'र' => "r", 'ल' => "l", 'ळ' => "l", 'व' => "v",
        'श' => "sh", 'ष' => "sh", 'स' => "s", 'ह' => "h",
        _ => return None,
    })
}

fn romanize_gurmukhi(chars: &[char], idx: usize, out: &mut String) -> usize {
    let c = chars[idx];
    // Addak (U+0A71) doubles the following consonant
    if c == '\u{0A71}' {
        if let Some(&next) = chars.get(idx + 1) {
            if let Some(cons) = gurmukhi_consonant(next) {
                if let Some(first) = cons.chars().next() {
                    out.push(first);
                }
            }
        }
        return 1;
    }

    if let Some(v) = gurmukhi_vowel(c) {
        out.push_str(v);
        return 1;
    }

    if let Some(cons) = gurmukhi_consonant(c) {
        let mut consumed = 1;
        let base = if chars.get(idx + 1) == Some(&'\u{0A3C}') {
            consumed = 2;
            match c {
                'ਸ' => "sh",
                'ਖ' => "kh",
                'ਗ' => "gh",
                'ਜ' => "z",
                'ਫ' => "f",
                'ਲ' => "l",
                _ => cons,
            }
        } else {
            cons
        };
        out.push_str(base);

        match chars.get(idx + consumed).copied() {
            Some('\u{0A4D}') => {
                consumed += 1;
            }
            Some(next) if gurmukhi_matra(next).is_some() => {
                out.push_str(gurmukhi_matra(next).unwrap());
                consumed += 1;
            }
            _ => {
                out.push('a');
            }
        }
        return consumed;
    }

    match c {
        '\u{0A02}' | '\u{0A70}' => out.push('n'), // Bindi / Tippi
        '।' => out.push('.'),
        _ => out.push(c),
    }
    1
}

fn gurmukhi_vowel(c: char) -> Option<&'static str> {
    Some(match c {
        'ਅ' => "a", 'ਆ' => "aa", 'ਇ' => "i", 'ਈ' => "ee", 'ਉ' => "u", 'ਊ' => "oo",
        'ਏ' => "e", 'ਐ' => "ai", 'ਓ' => "o", 'ਔ' => "au",
        _ => return None,
    })
}

fn gurmukhi_matra(c: char) -> Option<&'static str> {
    Some(match c {
        '\u{0A3E}' => "aa", '\u{0A3F}' => "i", '\u{0A40}' => "ee", '\u{0A41}' => "u",
        '\u{0A42}' => "oo", '\u{0A47}' => "e", '\u{0A48}' => "ai", '\u{0A4B}' => "o",
        '\u{0A4C}' => "au",
        _ => return None,
    })
}

fn gurmukhi_consonant(c: char) -> Option<&'static str> {
    Some(match c {
        'ਕ' => "k", 'ਖ' => "kh", 'ਗ' => "g", 'ਘ' => "gh", 'ਙ' => "ng",
        'ਚ' => "ch", 'ਛ' => "chh", 'ਜ' => "j", 'ਝ' => "jh", 'ਞ' => "ny",
        'ਟ' => "t", 'ਠ' => "th", 'ਡ' => "d", 'ਢ' => "dh", 'ਣ' => "n",
        'ਤ' => "t", 'ਥ' => "th", 'ਦ' => "d", 'ਧ' => "dh", 'ਨ' => "n",
        'ਪ' => "p", 'ਫ' => "ph", 'ਬ' => "b", 'ਭ' => "bh", 'ਮ' => "m",
        'ਯ' => "y", 'ਰ' => "r", 'ਲ' => "l", 'ਵ' => "v", 'ੜ' => "r",
        'ਸ' => "s", 'ਹ' => "h", '\u{0A36}' => "sh", '\u{0A59}' => "kh", '\u{0A5A}' => "gh",
        '\u{0A5B}' => "z", '\u{0A5E}' => "f", '\u{0A33}' => "l",
        _ => return None,
    })
}
