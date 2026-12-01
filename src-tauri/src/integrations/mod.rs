use std::collections::BTreeMap;
use std::sync::Arc;
use std::time::Duration;

use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use reqwest::Client;
use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::{Mutex, RwLock};
use uuid::Uuid;

use serde::{Deserialize, Serialize};

const LASTFM_ENDPOINT: &str = "https://ws.audioscrobbler.com/2.0/";
const LIBREFM_ENDPOINT: &str = "https://libre.fm/2.0/";
const LISTENBRAINZ_ENDPOINT: &str = "https://api.listenbrainz.org/1/submit-listens";
const LISTENBRAINZ_VALIDATE_ENDPOINT: &str = "https://api.listenbrainz.org/1/validate-token";

pub const LASTFM_KEY: Option<&str> = option_env!("LASTFM_API_KEY");
pub const LASTFM_SECRET: Option<&str> = option_env!("LASTFM_SECRET");
pub const DISCORD_CLIENT_ID: Option<&str> = option_env!("DISCORD_CLIENT_ID");

/// Opens an external HTTP(S) URL in the user's default browser.
pub fn open_in_browser(url: &str) -> bool {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
        return false;
    }
    #[cfg(target_os = "macos")]
    let result = std::process::Command::new("open").arg(trimmed).spawn();
    #[cfg(target_os = "windows")]
    let result = std::process::Command::new("cmd")
        .args(["/C", "start", "", trimmed])
        .spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let result = std::process::Command::new("xdg-open").arg(trimmed).spawn();
    #[cfg(not(any(unix, windows)))]
    let result: std::io::Result<std::process::Child> = Err(std::io::Error::new(
        std::io::ErrorKind::Unsupported,
        "unsupported platform",
    ));
    result.is_ok()
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordButton {
    pub label: String,
    pub url: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordCustomActivity {
    // 2 means Listening, 0 means Playing
    pub kind: Option<u8>,
    pub details: Option<String>,
    pub state: Option<String>,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub large_image: Option<String>,
    pub large_text: Option<String>,
    pub small_image: Option<String>,
    pub small_text: Option<String>,
    pub start_ms: Option<i64>,
    pub end_ms: Option<i64>,
    #[serde(default)]
    pub buttons: Vec<DiscordButton>,
}

/// Normalizes a Discord RPC line to Discord's length rules (min 2 chars, max `max` chars).
pub fn discord_line(text: &str, max: usize) -> Option<String> {
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let count = text.chars().count();
    match count {
        0 => None,
        1 => Some(format!("{text}\u{2800}")),
        n if n > max => Some(format!(
            "{}\u{2026}",
            text.chars()
                .take(max.saturating_sub(1))
                .collect::<String>()
                .trim_end()
        )),
        _ => Some(text),
    }
}

/// Fills `{name}`, `{artist}`, `{album}`, and `{app}` placeholders in Discord RPC templates.
pub fn discord_fill(template: &str, title: &str, artist: &str, album: &str) -> String {
    template
        .replace("{name}", title)
        .replace("{artist}", artist)
        .replace("{album}", album)
        .replace("{app}", "Mochy")
}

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

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SponsorSegment {
    pub start: f64,
    pub end: f64,
    pub category: String,
    pub uuid: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListenRoomState {
    pub room_name: String,
    pub host_name: String,
    pub song_id: String,
    pub title: String,
    pub artist: String,
    pub thumbnail: Option<String>,
    pub position_ms: i64,
    pub playing: bool,
    pub updated_at_ms: i64,
    #[serde(default)]
    pub listeners: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListenRoomStatus {
    pub active: bool,
    pub role: String,
    pub port: u16,
    pub local_url: String,
    pub state: Option<ListenRoomState>,
}

struct ListenRoomRuntime {
    role: String,
    port: u16,
    local_url: String,
    state: Arc<RwLock<ListenRoomState>>,
    shutdown: Option<tokio::sync::oneshot::Sender<()>>,
}

pub struct IntegrationsService {
    client: Client,
    discord: Mutex<Option<DiscordConnection>>,
    room: Arc<RwLock<Option<ListenRoomRuntime>>>,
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
            room: Arc::new(RwLock::new(None)),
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

    /// Step 1 of Last.fm browser OAuth: requests a one-time auth token.
    pub async fn lastfm_get_token(&self, api_key: &str, api_secret: &str) -> Result<String, String> {
        if api_key.trim().is_empty() || api_secret.trim().is_empty() {
            return Err("Last.fm API key and secret are required.".to_string());
        }
        let mut params = BTreeMap::new();
        params.insert("api_key".to_string(), api_key.trim().to_string());
        params.insert("method".to_string(), "auth.getToken".to_string());

        let sig = sign_audioscrobbler(&params, api_secret.trim());
        let body = build_signed_form_body(&params, &sig);

        let resp = self
            .client
            .post(LASTFM_ENDPOINT)
            .header(
                reqwest::header::CONTENT_TYPE,
                "application/x-www-form-urlencoded",
            )
            .body(body)
            .send()
            .await
            .map_err(|e| format!("Last.fm token request failed: {}", e))?;

        let json: Value = resp
            .json()
            .await
            .map_err(|e| format!("Last.fm token JSON error: {}", e))?;

        if let Some(msg) = json
            .get("message")
            .and_then(Value::as_str)
            .filter(|_| json.get("error").is_some())
        {
            return Err(format!("Last.fm error: {}", msg));
        }

        json.get("token")
            .and_then(Value::as_str)
            .map(str::to_string)
            .ok_or_else(|| "Last.fm didn't hand out a sign-in token.".to_string())
    }

    /// Step 2 of Last.fm browser OAuth: builds the browser approval URL.
    pub fn lastfm_approve_url(api_key: &str, token: &str) -> String {
        format!(
            "https://www.last.fm/api/auth/?api_key={}&token={}",
            api_key.trim(),
            token.trim()
        )
    }

    /// Step 3 of Last.fm browser OAuth: exchanges an approved token for `(username, session_key)`.
    pub async fn lastfm_finish_auth(
        &self,
        api_key: &str,
        api_secret: &str,
        token: &str,
    ) -> Result<(String, String), String> {
        if api_key.trim().is_empty() || api_secret.trim().is_empty() || token.trim().is_empty() {
            return Err("Last.fm API key, secret, and token are required.".to_string());
        }
        let mut params = BTreeMap::new();
        params.insert("api_key".to_string(), api_key.trim().to_string());
        params.insert("method".to_string(), "auth.getSession".to_string());
        params.insert("token".to_string(), token.trim().to_string());

        let sig = sign_audioscrobbler(&params, api_secret.trim());
        let body = build_signed_form_body(&params, &sig);

        let resp = self
            .client
            .post(LASTFM_ENDPOINT)
            .header(
                reqwest::header::CONTENT_TYPE,
                "application/x-www-form-urlencoded",
            )
            .body(body)
            .send()
            .await
            .map_err(|e| format!("Last.fm session request failed: {}", e))?;

        let json: Value = resp
            .json()
            .await
            .map_err(|e| format!("Last.fm session JSON error: {}", e))?;

        if let Some(msg) = json
            .get("message")
            .and_then(Value::as_str)
            .filter(|_| json.get("error").is_some())
        {
            return Err(format!("Last.fm error: {}", msg));
        }

        let session = json
            .get("session")
            .ok_or_else(|| "Last.fm session not yet approved.".to_string())?;
        let username = session
            .get("name")
            .and_then(Value::as_str)
            .map(str::to_string)
            .ok_or_else(|| "Last.fm session missing username.".to_string())?;
        let key = session
            .get("key")
            .and_then(Value::as_str)
            .map(str::to_string)
            .ok_or_else(|| "Last.fm session missing key.".to_string())?;
        Ok((username, key))
    }

    /// Validates a ListenBrainz user token and returns the associated username.
    pub async fn listenbrainz_validate_token(&self, token: &str) -> Result<String, String> {
        let trimmed = token.trim();
        if trimmed.is_empty() {
            return Err("ListenBrainz token is required.".to_string());
        }
        let resp = self
            .client
            .get(LISTENBRAINZ_VALIDATE_ENDPOINT)
            .header(reqwest::header::AUTHORIZATION, format!("Token {}", trimmed))
            .timeout(Duration::from_secs(12))
            .send()
            .await
            .map_err(|_| "Couldn't reach ListenBrainz. Check your connection.".to_string())?;

        let body: Value = resp
            .json()
            .await
            .map_err(|_| "ListenBrainz sent something unexpected.".to_string())?;

        if body.get("valid").and_then(Value::as_bool) == Some(true) {
            Ok(body
                .get("user_name")
                .and_then(Value::as_str)
                .unwrap_or("you")
                .to_string())
        } else {
            Err("That token didn't work. Copy it again from your ListenBrainz settings.".into())
        }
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

    /// Romanizes lyrics lines. Uses Google Translate `dt=rm` when CJK/Kanji
    /// ideographs are present (for accurate Kanji/Hanzi readings), falling back
    /// seamlessly to deterministic offline romanization (Kana, Hangul, Cyrillic,
    /// Greek, Devanagari, Gurmukhi).
    pub async fn romanize_lines(&self, lines: Vec<String>) -> Vec<String> {
        let has_cjk = lines.iter().any(|l| contains_cjk_ideograph(l));
        if !has_cjk {
            return lines.into_iter().map(|line| romanize_text(&line)).collect();
        }
        if let Some(online) = self.romanize_google_cjk(&lines).await {
            return lines
                .into_iter()
                .zip(online.into_iter())
                .map(|(orig, rom)| {
                    let trimmed = rom.trim();
                    if trimmed.is_empty() {
                        romanize_text(&orig)
                    } else if trimmed.chars().any(is_kana)
                        || trimmed.chars().any(|c| ('\u{AC00}'..='\u{D7A3}').contains(&c))
                    {
                        romanize_text(trimmed)
                    } else {
                        trimmed.to_string()
                    }
                })
                .collect();
        }
        lines.into_iter().map(|line| romanize_text(&line)).collect()
    }

    async fn romanize_google_cjk(&self, lines: &[String]) -> Option<Vec<String>> {
        let mut output = Vec::with_capacity(lines.len());
        let mut idx = 0;
        while idx < lines.len() {
            let mut batch = Vec::new();
            let mut byte_count = 0usize;
            while idx < lines.len() && batch.len() < 20 && byte_count < 1200 {
                byte_count += lines[idx].len() + 1;
                batch.push(lines[idx].as_str());
                idx += 1;
            }
            let joined = batch.join("\n");
            let encoded_q: String =
                url::form_urlencoded::byte_serialize(joined.as_bytes()).collect();
            let url = format!(
                "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=rm&q={}",
                encoded_q
            );
            let resp = self
                .client
                .get(&url)
                .timeout(Duration::from_secs(6))
                .send()
                .await
                .ok()?;
            if !resp.status().is_success() {
                return None;
            }
            let json: Value = resp.json().await.ok()?;
            let mut full = String::new();
            if let Some(segments) = json.get(0).and_then(Value::as_array) {
                for seg in segments {
                    if let Some(part) = seg.get(3).and_then(Value::as_str) {
                        full.push_str(part);
                    }
                }
            }
            if full.trim().is_empty() {
                return None;
            }
            let mut split_lines: Vec<String> = full.split('\n').map(str::to_string).collect();
            split_lines.resize(batch.len(), String::new());
            output.extend(split_lines);
        }
        Some(output)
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

    pub async fn discord_status(&self) -> String {
        let guard = self.discord.lock().await;
        if guard.is_some() {
            "connected".to_string()
        } else {
            "disconnected".to_string()
        }
    }

    pub async fn discord_set_custom_activity(
        &self,
        client_id: &str,
        custom: Option<DiscordCustomActivity>,
    ) -> Result<(), String> {
        let cid = if client_id.trim().is_empty() {
            DISCORD_CLIENT_ID.unwrap_or("")
        } else {
            client_id.trim()
        };
        if cid.is_empty() {
            return Ok(());
        }
        let Some(act) = custom else {
            return self.discord_clear().await;
        };

        let mut guard = self.discord.lock().await;
        let needs_connect = match guard.as_ref() {
            Some(conn) => conn.client_id != cid,
            None => true,
        };
        if needs_connect {
            *guard = match connect_discord_ipc(cid).await {
                Ok(conn) => Some(conn),
                Err(_) => return Ok(()),
            };
        }

        let title = act.title.as_deref().unwrap_or("");
        let artist = act.artist.as_deref().unwrap_or("");
        let album = act.album.as_deref().unwrap_or("");

        let mut activity = serde_json::Map::new();
        activity.insert("type".to_string(), json!(act.kind.unwrap_or(2)));
        activity.insert("instance".to_string(), json!(false));

        if let Some(raw_details) = act.details.as_deref() {
            let filled = discord_fill(raw_details, title, artist, album);
            if let Some(d) = discord_line(&filled, 128) {
                activity.insert("details".to_string(), Value::String(d));
            }
        }
        if let Some(raw_state) = act.state.as_deref() {
            let filled = discord_fill(raw_state, title, artist, album);
            if let Some(s) = discord_line(&filled, 128) {
                activity.insert("state".to_string(), Value::String(s));
            }
        }

        if act.start_ms.is_some() || act.end_ms.is_some() {
            let mut timestamps = serde_json::Map::new();
            if let Some(s) = act.start_ms {
                timestamps.insert("start".to_string(), json!(s));
            }
            if let Some(e) = act.end_ms {
                timestamps.insert("end".to_string(), json!(e));
            }
            activity.insert("timestamps".to_string(), Value::Object(timestamps));
        }

        if let Some(large) = act.large_image.as_deref().filter(|u| !u.trim().is_empty()) {
            let mut assets = serde_json::Map::new();
            assets.insert("large_image".to_string(), Value::String(large.to_string()));
            if let Some(raw_lt) = act.large_text.as_deref() {
                let filled = discord_fill(raw_lt, title, artist, album);
                if let Some(lt) = discord_line(&filled, 128) {
                    assets.insert("large_text".to_string(), Value::String(lt));
                }
            }
            if let Some(small) = act.small_image.as_deref().filter(|u| !u.trim().is_empty()) {
                assets.insert("small_image".to_string(), Value::String(small.to_string()));
                if let Some(raw_st) = act.small_text.as_deref() {
                    let filled = discord_fill(raw_st, title, artist, album);
                    if let Some(st) = discord_line(&filled, 128) {
                        assets.insert("small_text".to_string(), Value::String(st));
                    }
                }
            }
            activity.insert("assets".to_string(), Value::Object(assets));
        }

        let buttons: Vec<Value> = act
            .buttons
            .iter()
            .filter(|b| !b.label.trim().is_empty() && (b.url.starts_with("https://") || b.url.starts_with("http://")))
            .take(2)
            .filter_map(|b| {
                let label = discord_line(&discord_fill(&b.label, title, artist, album), 32)?;
                Some(json!({ "label": label, "url": b.url }))
            })
            .collect();
        if !buttons.is_empty() {
            activity.insert("buttons".to_string(), Value::Array(buttons));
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
        for sub in ["", "/app/com.discordapp.Discord", "/snap.discord", "/.flatpak/dev.vencord.Vesktop/xdg-run"] {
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

fn contains_cjk_ideograph(s: &str) -> bool {
    s.chars().any(|c| {
        let v = c as u32;
        (0x4E00..=0x9FFF).contains(&v)
            || (0x3400..=0x4DBF).contains(&v)
            || (0xF900..=0xFAFF).contains(&v)
    })
}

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


// ------------------------------------------------------------------ Direct Link Playlist Importer
// Ported from Mochy Music LinkImporter.kt + SoundCloudLink.kt (Spotify, Apple Music, Deezer, SoundCloud)

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkImportResult {
    pub provider: String,
    pub playlist_name: String,
    pub tracks: Vec<(String, String, String)>,
    pub warning: Option<String>,
}

const LINK_IMPORT_UA: &str = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";

impl IntegrationsService {
    pub async fn fetch_link_playlist(&self, raw_link: &str) -> Result<LinkImportResult, String> {
        let extracted = Self::extract_link_url(raw_link.trim())
            .ok_or_else(|| "That doesn't look like a valid playlist or album link.".to_string())?;
        let short_hosts = [
            "spotify.link",
            "spotify.app.link",
            "deezer.page.link",
            "link.deezer.com",
            "on.soundcloud.com",
        ];
        let url = if short_hosts.iter().any(|h| extracted.contains(h)) {
            self.resolve_short_link(&extracted).await.unwrap_or(extracted)
        } else {
            extracted
        };

        if url.contains("spotify") {
            self.fetch_spotify_link(&url).await
        } else if url.contains("music.apple.com") {
            self.fetch_apple_link(&url).await
        } else if url.contains("deezer") {
            self.fetch_deezer_link(&url).await
        } else if url.contains("soundcloud.com") {
            self.fetch_soundcloud_link(&url).await
        } else {
            Err("Paste a Spotify, Apple Music, Deezer, SoundCloud, or YouTube Music playlist/album link.".to_string())
        }
    }

    fn extract_link_url(text: &str) -> Option<String> {
        if text.starts_with("spotify:") {
            return Some(text.to_string());
        }
        static URL_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
        let re = URL_RE.get_or_init(|| regex::Regex::new(r"https?://\S+").unwrap());
        re.find(text).map(|m| {
            m.as_str()
                .trim_end_matches(|c| matches!(c, '.' | ',' | ')' | '"' | '\''))
                .to_string()
        })
    }

    async fn link_get_text(&self, url: &str, what: &str) -> Result<String, String> {
        let resp = self
            .client
            .get(url)
            .header("User-Agent", LINK_IMPORT_UA)
            .header("Accept-Language", "en-US,en;q=0.9")
            .send()
            .await
            .map_err(|e| format!("Couldn't reach {}: {}", what, e))?;
        let status = resp.status().as_u16();
        if (200..300).contains(&status) {
            resp.text().await.map_err(|e| e.to_string())
        } else if status == 404 {
            Err(format!("{} wasn't found. Is it public?", what))
        } else if status == 429 {
            Err(format!("{} is rate-limiting requests. Try again in a minute.", what))
        } else {
            Err(format!("{} returned HTTP {}", what, status))
        }
    }

    async fn resolve_short_link(&self, url: &str) -> Result<String, String> {
        let resp = self
            .client
            .get(url)
            .header("User-Agent", LINK_IMPORT_UA)
            .send()
            .await
            .map_err(|e| e.to_string())?;
        let final_url = resp.url().to_string();
        if final_url.contains("open.spotify.com/") || final_url.contains("deezer.com/") || final_url.contains("soundcloud.com/") {
            return Ok(final_url);
        }
        let body = resp.text().await.unwrap_or_default();
        static SP_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
        let sp = SP_RE.get_or_init(|| regex::Regex::new(r"(?:open\.spotify\.com/(?:intl-[a-zA-Z-]+/)?(?:embed/)?|spotify:)(playlist|album)[/:]([A-Za-z0-9]{22})").unwrap());
        if let Some(c) = sp.captures(&body) {
            return Ok(format!("https://open.spotify.com/{}/{}", &c[1], &c[2]));
        }
        static DZ_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
        let dz = DZ_RE.get_or_init(|| regex::Regex::new(r"deezer\.com/(?:[a-z]{2}/)?(playlist|album)/(\d+)").unwrap());
        if let Some(c) = dz.captures(&body) {
            return Ok(format!("https://www.deezer.com/{}/{}", &c[1], &c[2]));
        }
        Ok(final_url)
    }

    async fn fetch_spotify_link(&self, url: &str) -> Result<LinkImportResult, String> {
        static SP_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
        let re = SP_RE.get_or_init(|| regex::Regex::new(r"(?:open\.spotify\.com/(?:intl-[a-zA-Z-]+/)?(?:embed/)?|spotify:)(playlist|album)[/:]([A-Za-z0-9]{22})").unwrap());
        let caps = re
            .captures(url)
            .ok_or_else(|| "Paste a Spotify playlist or album link.".to_string())?;
        let kind = &caps[1];
        let id = &caps[2];
        let html = self
            .link_get_text(&format!("https://open.spotify.com/embed/{}/{}", kind, id), "Spotify")
            .await?;

        static NEXT_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
        let next_re = NEXT_RE.get_or_init(|| regex::Regex::new(r#"(?s)<script id="__NEXT_DATA__" type="application/json">(.*?)</script>"#).unwrap());
        let json_str = next_re
            .captures(&html)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str())
            .ok_or_else(|| "Spotify changed its embed page format.".to_string())?;
        let root: serde_json::Value = serde_json::from_str(json_str).map_err(|e| e.to_string())?;
        let entity = root
            .pointer("/props/pageProps/state/data/entity")
            .ok_or_else(|| format!("That Spotify {} is private or doesn't exist.", kind))?;
        let name = entity
            .get("name")
            .or_else(|| entity.get("title"))
            .and_then(|v| v.as_str())
            .unwrap_or("Spotify Import")
            .to_string();
        let album_name = if kind == "album" { name.clone() } else { String::new() };
        let mut tracks = Vec::new();
        if let Some(list) = entity.get("trackList").and_then(|v| v.as_array()) {
            for item in list {
                let Some(title) = item.get("title").and_then(|v| v.as_str()) else { continue };
                let artist = item
                    .get("subtitle")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .replace('\u{00A0}', " ");
                tracks.push((title.to_string(), artist, album_name.clone()));
            }
        }
        if tracks.is_empty() {
            return Err(format!("That Spotify {} has no readable tracks.", kind));
        }
        let warning = if kind == "playlist" && tracks.len() >= 100 {
            Some("Spotify links share up to the first 100 tracks; use CSV import for larger playlists.".to_string())
        } else {
            None
        };
        Ok(LinkImportResult {
            provider: "Spotify".to_string(),
            playlist_name: name,
            tracks,
            warning,
        })
    }

    async fn fetch_apple_link(&self, url: &str) -> Result<LinkImportResult, String> {
        static AP_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
        let re = AP_RE.get_or_init(|| regex::Regex::new(r"music\.apple\.com/[a-z]{2}/(playlist|album)/(?:[^/?#]+/)?(pl\.[A-Za-z0-9-]+|\d+)").unwrap());
        let caps = re
            .captures(url)
            .ok_or_else(|| "Paste an Apple Music playlist or album link.".to_string())?;
        let kind = &caps[1];
        let page_url = url.split('#').next().unwrap_or(url);
        let html = self.link_get_text(page_url, "Apple Music").await?;

        static DATA_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
        let data_re = DATA_RE.get_or_init(|| regex::Regex::new(r#"(?s)<script[^>]*id="serialized-server-data"[^>]*>(.*?)</script>"#).unwrap());
        let json_str = data_re
            .captures(&html)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str())
            .ok_or_else(|| "Apple Music page data not found.".to_string())?;
        let root: serde_json::Value = serde_json::from_str(json_str).map_err(|e| e.to_string())?;
        let page = root
            .get("data")
            .and_then(|v| v.as_array())
            .and_then(|a| a.first())
            .and_then(|v| v.get("data"))
            .or_else(|| root.as_array().and_then(|a| a.first()).and_then(|v| v.get("data")))
            .ok_or_else(|| format!("That Apple Music {} is private or doesn't exist.", kind))?;
        let sections = page.get("sections").and_then(|v| v.as_array()).cloned().unwrap_or_default();

        let header = sections
            .iter()
            .find(|s| s.get("itemKind").and_then(|v| v.as_str()) == Some("containerDetailHeaderLockup"))
            .and_then(|s| s.get("items"))
            .and_then(|v| v.as_array())
            .and_then(|a| a.first());
        let name = header
            .and_then(|h| h.get("title"))
            .and_then(|v| v.as_str())
            .unwrap_or("Apple Music Import")
            .to_string();
        let album_artist = header
            .and_then(|h| h.get("subtitleLinks"))
            .and_then(|v| v.as_array())
            .and_then(|a| a.first())
            .and_then(|v| v.get("title"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        let mut tracks = Vec::new();
        for sec in &sections {
            if sec.get("itemKind").and_then(|v| v.as_str()) != Some("trackLockup") {
                continue;
            }
            if let Some(items) = sec.get("items").and_then(|v| v.as_array()) {
                for item in items {
                    let Some(title) = item.get("title").and_then(|v| v.as_str()) else { continue };
                    let artist = item
                        .get("artistName")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string())
                        .unwrap_or_else(|| {
                            let joined = item
                                .get("subtitleLinks")
                                .and_then(|v| v.as_array())
                                .map(|arr| {
                                    arr.iter()
                                        .filter_map(|x| x.get("title").and_then(|v| v.as_str()))
                                        .collect::<Vec<_>>()
                                        .join(", ")
                                })
                                .unwrap_or_default();
                            if joined.is_empty() { album_artist.clone() } else { joined }
                        });
                    let album = if kind == "album" {
                        name.clone()
                    } else {
                        item.get("tertiaryLinks")
                            .and_then(|v| v.as_array())
                            .and_then(|a| a.first())
                            .and_then(|v| v.get("title"))
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string()
                    };
                    tracks.push((title.to_string(), artist, album));
                }
            }
        }
        if tracks.is_empty() {
            return Err(format!("That Apple Music {} has no readable tracks.", kind));
        }
        Ok(LinkImportResult {
            provider: "Apple Music".to_string(),
            playlist_name: name,
            tracks,
            warning: None,
        })
    }

    async fn fetch_deezer_link(&self, url: &str) -> Result<LinkImportResult, String> {
        static DZ_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
        let re = DZ_RE.get_or_init(|| regex::Regex::new(r"deezer\.com/(?:[a-z]{2}/)?(playlist|album)/(\d+)").unwrap());
        let caps = re
            .captures(url)
            .ok_or_else(|| "Paste a Deezer playlist or album link.".to_string())?;
        let kind = &caps[1];
        let id = &caps[2];
        let info_txt = self
            .link_get_text(&format!("https://api.deezer.com/{}/{}", kind, id), "Deezer")
            .await?;
        let info: serde_json::Value = serde_json::from_str(&info_txt).map_err(|e| e.to_string())?;
        if let Some(err) = info.get("error") {
            let msg = err.get("message").and_then(|v| v.as_str()).unwrap_or("unknown error");
            return Err(format!("Deezer: {}", msg));
        }
        let name = info
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or("Deezer Import")
            .to_string();
        let album_name = if kind == "album" { Some(name.clone()) } else { None };

        let mut tracks = Vec::new();
        let mut next_url = Some(format!("https://api.deezer.com/{}/{}/tracks?limit=100", kind, id));
        let mut pages = 0;
        while let Some(u) = next_url {
            if pages >= 10 {
                break;
            }
            pages += 1;
            let txt = self.link_get_text(&u, "Deezer").await?;
            let page: serde_json::Value = serde_json::from_str(&txt).map_err(|e| e.to_string())?;
            if let Some(arr) = page.get("data").and_then(|v| v.as_array()) {
                for item in arr {
                    let Some(title) = item.get("title").and_then(|v| v.as_str()) else { continue };
                    let artist = item
                        .pointer("/artist/name")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    let album = album_name.clone().unwrap_or_else(|| {
                        item.pointer("/album/title")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string()
                    });
                    tracks.push((title.to_string(), artist, album));
                }
            }
            next_url = page
                .get("next")
                .and_then(|v| v.as_str())
                .filter(|s| s.starts_with("https://api.deezer.com/"))
                .map(|s| s.to_string());
        }
        if tracks.is_empty() {
            return Err(format!("That Deezer {} has no readable tracks.", kind));
        }
        Ok(LinkImportResult {
            provider: "Deezer".to_string(),
            playlist_name: name,
            tracks,
            warning: None,
        })
    }

    async fn fetch_soundcloud_client_id(&self) -> Result<String, String> {
        let html = self.link_get_text("https://soundcloud.com", "SoundCloud").await?;
        static SCRIPT_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
        let sc_re = SCRIPT_RE.get_or_init(|| regex::Regex::new(r#"https://a-v2\.sndcdn\.com/assets/[^"'\s]+\.js"#).unwrap());
        static CID_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
        let cid_re = CID_RE.get_or_init(|| regex::Regex::new(r#"client_id\s*[:=]\s*["']([A-Za-z0-9]{16,})["']"#).unwrap());
        let urls: Vec<String> = sc_re.find_iter(&html).map(|m| m.as_str().to_string()).collect();
        for js_url in urls.into_iter().rev().take(6) {
            if let Ok(js) = self.link_get_text(&js_url, "SoundCloud").await {
                if let Some(c) = cid_re.captures(&js) {
                    return Ok(c[1].to_string());
                }
            }
        }
        Err("Could not obtain SoundCloud public client_id.".to_string())
    }

    async fn fetch_soundcloud_link(&self, url: &str) -> Result<LinkImportResult, String> {
        static SET_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
        let re = SET_RE.get_or_init(|| regex::Regex::new(r"soundcloud\.com/([^/?#]+)/sets/([^/?#]+)").unwrap());
        let caps = re
            .captures(url)
            .ok_or_else(|| "Paste a SoundCloud playlist or album (/sets/) link.".to_string())?;
        let page = format!("https://soundcloud.com/{}/sets/{}", &caps[1], &caps[2]);
        let cid = self.fetch_soundcloud_client_id().await?;
        let encoded = url::form_urlencoded::byte_serialize(page.as_bytes()).collect::<String>();
        let resolve_url = format!(
            "https://api-v2.soundcloud.com/resolve?url={}&client_id={}",
            encoded, cid
        );
        let txt = self.link_get_text(&resolve_url, "SoundCloud").await?;
        let pl: serde_json::Value = serde_json::from_str(&txt).map_err(|e| e.to_string())?;
        let name = pl
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or("SoundCloud Import")
            .to_string();
        let entries = pl.get("tracks").and_then(|v| v.as_array()).cloned().unwrap_or_default();
        let mut full_map: std::collections::HashMap<String, serde_json::Value> = std::collections::HashMap::new();
        let mut missing = Vec::new();
        for e in &entries {
            if let Some(id) = e.get("id").and_then(|v| v.as_u64()).map(|n| n.to_string()) {
                if e.get("title").and_then(|v| v.as_str()).is_some() {
                    full_map.insert(id, e.clone());
                } else {
                    missing.push(id);
                }
            }
        }
        for chunk in missing.chunks(50) {
            let ids = chunk.join(",");
            let batch_url = format!(
                "https://api-v2.soundcloud.com/tracks?ids={}&client_id={}",
                ids, cid
            );
            if let Ok(btxt) = self.link_get_text(&batch_url, "SoundCloud").await {
                if let Ok(serde_json::Value::Array(arr)) = serde_json::from_str::<serde_json::Value>(&btxt) {
                    for item in arr {
                        if let Some(id) = item.get("id").and_then(|v| v.as_u64()).map(|n| n.to_string()) {
                            full_map.insert(id, item);
                        }
                    }
                }
            }
        }
        let mut tracks = Vec::new();
        for e in &entries {
            let Some(id) = e.get("id").and_then(|v| v.as_u64()).map(|n| n.to_string()) else { continue };
            let Some(obj) = full_map.get(&id) else { continue };
            let Some(title) = obj.get("title").and_then(|v| v.as_str()) else { continue };
            let artist = obj
                .pointer("/publisher_metadata/artist")
                .and_then(|v| v.as_str())
                .or_else(|| obj.pointer("/user/username").and_then(|v| v.as_str()))
                .unwrap_or("")
                .to_string();
            tracks.push((title.to_string(), artist, String::new()));
        }
        if tracks.is_empty() {
            return Err("That SoundCloud playlist has no readable tracks.".to_string());
        }
        Ok(LinkImportResult {
            provider: "SoundCloud".to_string(),
            playlist_name: name,
            tracks,
            warning: None,
        })
    }

    // ========================================================================
    // Shazam Recognition, Dropbox / OneDrive Backup & GitHub App Updater
    // ========================================================================

    pub async fn shazam_recognize(
        &self,
        signature_uri: &str,
        sample_ms: u64,
    ) -> Result<Value, String> {
        if signature_uri.trim().is_empty() {
            return Err("Audio signature is empty.".to_string());
        }
        let uuid1 = Uuid::new_v4().to_string().to_uppercase();
        let uuid2 = Uuid::new_v4().to_string().to_uppercase();
        let url = format!(
            "https://amp.shazam.com/discovery/v5/en/US/android/-/tag/{}/{}?sync=true&webv3=true&sampling=true&connected=&shazamapiversion=v3&sharehub=true&hubv5minorversion=v5.1&hidelb=true&video=v3",
            uuid1, uuid2
        );
        let ts_ms = chrono::Utc::now().timestamp_millis();
        let payload = json!({
            "geolocation": { "altitude": 0, "latitude": 0, "longitude": 0 },
            "signature": {
                "samplems": sample_ms,
                "timestamp": ts_ms,
                "uri": signature_uri
            },
            "timestamp": ts_ms,
            "timezone": "UTC"
        });

        let resp = self
            .client
            .post(&url)
            .header(
                reqwest::header::USER_AGENT,
                "Dalvik/2.1.0 (Linux; U; Android 14; Pixel 8 Build/AP1A.240405.002)",
            )
            .header("Content-Language", "en_US")
            .json(&payload)
            .send()
            .await
            .map_err(|e| format!("Shazam request failed: {}", e))?;

        if !resp.status().is_success() {
            return Err(format!("Shazam HTTP {}", resp.status().as_u16()));
        }

        let body: Value = resp
            .json()
            .await
            .map_err(|e| format!("Shazam JSON parse failed: {}", e))?;

        let Some(track) = body.get("track") else {
            return Ok(json!({ "matched": false }));
        };

        let title = track.get("title").and_then(Value::as_str).unwrap_or("");
        let artist = track.get("subtitle").and_then(Value::as_str).unwrap_or("");
        let album = track
            .get("sections")
            .and_then(Value::as_array)
            .and_then(|secs| {
                secs.iter().find_map(|s| {
                    s.get("metadata")
                        .and_then(Value::as_array)
                        .and_then(|meta| {
                            meta.iter().find_map(|m| {
                                if m.get("title").and_then(Value::as_str) == Some("Album") {
                                    m.get("text").and_then(Value::as_str)
                                } else {
                                    None
                                }
                            })
                        })
                })
            })
            .unwrap_or("");
        let cover_url = track
            .pointer("/images/coverarthq")
            .and_then(Value::as_str)
            .or_else(|| track.pointer("/images/coverart").and_then(Value::as_str))
            .unwrap_or("");
        let isrc = track.get("isrc").and_then(Value::as_str).unwrap_or("");
        let shazam_url = track.get("url").and_then(Value::as_str).unwrap_or("");

        Ok(json!({
            "matched": !title.is_empty(),
            "title": title,
            "artist": artist,
            "album": album,
            "coverUrl": cover_url,
            "isrc": isrc,
            "shazamUrl": shazam_url,
        }))
    }

    pub async fn dropbox_upload(
        &self,
        access_token: &str,
        path: &str,
        body: String,
    ) -> Result<(), String> {
        let token = access_token.trim();
        if token.is_empty() {
            return Err("Dropbox access token is required.".to_string());
        }
        let norm_path = if path.trim().starts_with('/') {
            path.trim().to_string()
        } else {
            format!("/{}", path.trim())
        };
        let api_arg = json!({
            "path": norm_path,
            "mode": "overwrite",
            "autorename": false,
            "mute": true
        })
        .to_string();

        let resp = self
            .client
            .post("https://content.dropboxapi.com/2/files/upload")
            .header(reqwest::header::AUTHORIZATION, format!("Bearer {}", token))
            .header("Dropbox-API-Arg", api_arg)
            .header(reqwest::header::CONTENT_TYPE, "application/octet-stream")
            .body(body)
            .send()
            .await
            .map_err(|e| format!("Dropbox upload failed: {}", e))?;

        if !resp.status().is_success() {
            let status = resp.status().as_u16();
            let err_txt = resp.text().await.unwrap_or_default();
            return Err(format!("Dropbox upload HTTP {}: {}", status, err_txt));
        }
        Ok(())
    }

    pub async fn dropbox_download(
        &self,
        access_token: &str,
        path: &str,
    ) -> Result<String, String> {
        let token = access_token.trim();
        if token.is_empty() {
            return Err("Dropbox access token is required.".to_string());
        }
        let norm_path = if path.trim().starts_with('/') {
            path.trim().to_string()
        } else {
            format!("/{}", path.trim())
        };
        let api_arg = json!({ "path": norm_path }).to_string();

        let resp = self
            .client
            .post("https://content.dropboxapi.com/2/files/download")
            .header(reqwest::header::AUTHORIZATION, format!("Bearer {}", token))
            .header("Dropbox-API-Arg", api_arg)
            .send()
            .await
            .map_err(|e| format!("Dropbox download failed: {}", e))?;

        if !resp.status().is_success() {
            let status = resp.status().as_u16();
            let err_txt = resp.text().await.unwrap_or_default();
            return Err(format!("Dropbox download HTTP {}: {}", status, err_txt));
        }
        resp.text()
            .await
            .map_err(|e| format!("Failed reading Dropbox backup: {}", e))
    }

    pub async fn onedrive_upload(
        &self,
        access_token: &str,
        filename: &str,
        body: String,
    ) -> Result<(), String> {
        let token = access_token.trim();
        if token.is_empty() {
            return Err("OneDrive access token is required.".to_string());
        }
        let clean = filename.trim().trim_start_matches('/');
        if clean.is_empty() || clean.contains("..") {
            return Err("Invalid OneDrive filename.".to_string());
        }
        let encoded: String = url::form_urlencoded::byte_serialize(clean.as_bytes()).collect();
        let url = format!(
            "https://graph.microsoft.com/v1.0/me/drive/special/approot:/{}:/content",
            encoded
        );

        let resp = self
            .client
            .put(&url)
            .header(reqwest::header::AUTHORIZATION, format!("Bearer {}", token))
            .header(reqwest::header::CONTENT_TYPE, "application/json; charset=utf-8")
            .body(body)
            .send()
            .await
            .map_err(|e| format!("OneDrive upload failed: {}", e))?;

        if !resp.status().is_success() {
            let status = resp.status().as_u16();
            let err_txt = resp.text().await.unwrap_or_default();
            return Err(format!("OneDrive upload HTTP {}: {}", status, err_txt));
        }
        Ok(())
    }

    pub async fn onedrive_download(
        &self,
        access_token: &str,
        filename: &str,
    ) -> Result<String, String> {
        let token = access_token.trim();
        if token.is_empty() {
            return Err("OneDrive access token is required.".to_string());
        }
        let clean = filename.trim().trim_start_matches('/');
        if clean.is_empty() || clean.contains("..") {
            return Err("Invalid OneDrive filename.".to_string());
        }
        let encoded: String = url::form_urlencoded::byte_serialize(clean.as_bytes()).collect();
        let url = format!(
            "https://graph.microsoft.com/v1.0/me/drive/special/approot:/{}:/content",
            encoded
        );

        let resp = self
            .client
            .get(&url)
            .header(reqwest::header::AUTHORIZATION, format!("Bearer {}", token))
            .send()
            .await
            .map_err(|e| format!("OneDrive download failed: {}", e))?;

        if !resp.status().is_success() {
            let status = resp.status().as_u16();
            let err_txt = resp.text().await.unwrap_or_default();
            return Err(format!("OneDrive download HTTP {}: {}", status, err_txt));
        }
        resp.text()
            .await
            .map_err(|e| format!("Failed reading OneDrive backup: {}", e))
    }

    pub async fn check_github_update(
        &self,
        repo: &str,
        current_version: &str,
    ) -> Result<Value, String> {
        let clean_repo = repo.trim().trim_matches('/');
        let parts: Vec<&str> = clean_repo.split('/').collect();
        if parts.len() != 2
            || parts.iter().any(|p| {
                p.is_empty()
                    || !p
                        .chars()
                        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
            })
        {
            return Err("Repository must be in 'owner/repo' format.".to_string());
        }

        let url = format!("https://api.github.com/repos/{}/releases/latest", clean_repo);
        let resp = self
            .client
            .get(&url)
            .header(reqwest::header::ACCEPT, "application/vnd.github+json")
            .send()
            .await
            .map_err(|e| format!("GitHub update check failed: {}", e))?;

        if !resp.status().is_success() {
            return Err(format!("GitHub API HTTP {}", resp.status().as_u16()));
        }

        let rel: Value = resp
            .json()
            .await
            .map_err(|e| format!("GitHub JSON parse failed: {}", e))?;

        let tag_name = rel.get("tag_name").and_then(Value::as_str).unwrap_or("");
        let latest_version = tag_name.trim_start_matches('v').trim();
        let current_clean = current_version.trim().trim_start_matches('v');
        let parse_ver = |v: &str| -> (u64, u64, u64) {
            let mut nums = v
                .split(['.', '-', '+'])
                .filter_map(|s| s.parse::<u64>().ok());
            (
                nums.next().unwrap_or(0),
                nums.next().unwrap_or(0),
                nums.next().unwrap_or(0),
            )
        };
        let has_update = !latest_version.is_empty()
            && parse_ver(latest_version) > parse_ver(current_clean);

        Ok(json!({
            "hasUpdate": has_update,
            "currentVersion": current_clean,
            "latestVersion": latest_version,
            "tagName": tag_name,
            "releaseName": rel.get("name").and_then(Value::as_str).unwrap_or(tag_name),
            "notes": rel.get("body").and_then(Value::as_str).unwrap_or(""),
            "url": rel.get("html_url").and_then(Value::as_str).unwrap_or(""),
            "publishedAt": rel.get("published_at").and_then(Value::as_str).unwrap_or(""),
        }))
    }
    // ========================================================================
    // SponsorBlock
    // ========================================================================

    pub async fn sponsorblock_segments(&self, video_id: &str) -> Result<Vec<SponsorSegment>, String> {
        let clean_id = video_id.trim();
        if clean_id.is_empty() {
            return Ok(Vec::new());
        }
        let encoded_id: String =
            url::form_urlencoded::byte_serialize(clean_id.as_bytes()).collect();
        let categories =
            r#"["music_offtopic","sponsor","intro","outro","selfpromo","interaction"]"#;
        let encoded_cats: String =
            url::form_urlencoded::byte_serialize(categories.as_bytes()).collect();
        let url = format!(
            "https://sponsor.ajay.app/api/skipSegments?videoID={}&categories={}",
            encoded_id, encoded_cats
        );
        let resp = self
            .client
            .get(&url)
            .timeout(Duration::from_secs(8))
            .send()
            .await
            .map_err(|e| format!("SponsorBlock request failed: {}", e))?;

        if resp.status() == reqwest::StatusCode::NOT_FOUND {
            return Ok(Vec::new());
        }
        if !resp.status().is_success() {
            return Err(format!("SponsorBlock HTTP {}", resp.status().as_u16()));
        }

        let items: Vec<Value> = resp
            .json()
            .await
            .map_err(|e| format!("SponsorBlock JSON error: {}", e))?;

        let mut out = Vec::new();
        for item in items {
            let Some(seg) = item.get("segment").and_then(Value::as_array) else {
                continue;
            };
            let Some(start) = seg.first().and_then(Value::as_f64) else {
                continue;
            };
            let Some(end) = seg.get(1).and_then(Value::as_f64) else {
                continue;
            };
            if end <= start {
                continue;
            }
            let category = item
                .get("category")
                .and_then(Value::as_str)
                .unwrap_or("sponsor")
                .to_string();
            let uuid = item
                .get("UUID")
                .or_else(|| item.get("uuid"))
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            out.push(SponsorSegment {
                start,
                end,
                category,
                uuid,
            });
        }
        out.sort_by(|a, b| {
            a.start
                .partial_cmp(&b.start)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        Ok(out)
    }

    // ========================================================================
    // Listen Together Synced Room (Pure-Rust LAN HTTP Server + Peer Poller)
    // ========================================================================

    pub async fn listen_together_start_host(
        &self,
        room_name: String,
        host_name: Option<String>,
    ) -> Result<ListenRoomStatus, String> {
        let _ = self.listen_together_stop().await;

        let listener = tokio::net::TcpListener::bind("0.0.0.0:0")
            .await
            .map_err(|e| format!("Failed to bind Listen Together server: {}", e))?;
        let port = listener
            .local_addr()
            .map_err(|e| format!("Failed reading Listen Together port: {}", e))?
            .port();

        let ip = local_lan_ip();
        let local_url = format!("http://{}:{}", ip, port);
        let clean_room = room_name.trim();
        let final_room_name = if clean_room.is_empty() {
            "Mochy Room".to_string()
        } else {
            clean_room.to_string()
        };
        let final_host_name = host_name
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| {
                whoami::realname()
                    .ok()
                    .and_then(|n| n.split_whitespace().next().map(str::to_string))
                    .filter(|n| !n.is_empty())
                    .unwrap_or_else(|| "Host".to_string())
            });

        let initial_state = ListenRoomState {
            room_name: final_room_name,
            host_name: final_host_name,
            song_id: String::new(),
            title: String::new(),
            artist: String::new(),
            thumbnail: None,
            position_ms: 0,
            playing: false,
            updated_at_ms: chrono::Utc::now().timestamp_millis(),
            listeners: Vec::new(),
        };

        let shared_state = Arc::new(RwLock::new(initial_state.clone()));
        let (shutdown_tx, mut shutdown_rx) = tokio::sync::oneshot::channel::<()>();
        let state_for_server = shared_state.clone();

        tokio::spawn(async move {
            loop {
                tokio::select! {
                    _ = &mut shutdown_rx => {
                        break;
                    }
                    accepted = listener.accept() => {
                        let Ok((stream, _)) = accepted else {
                            continue;
                        };
                        let st = state_for_server.clone();
                        tokio::spawn(async move {
                            let _ = handle_listen_room_conn(stream, st).await;
                        });
                    }
                }
            }
        });

        let runtime = ListenRoomRuntime {
            role: "host".to_string(),
            port,
            local_url: local_url.clone(),
            state: shared_state,
            shutdown: Some(shutdown_tx),
        };
        *self.room.write().await = Some(runtime);

        Ok(ListenRoomStatus {
            active: true,
            role: "host".to_string(),
            port,
            local_url,
            state: Some(initial_state),
        })
    }

    pub async fn listen_together_stop(&self) -> Result<(), String> {
        if let Some(mut rt) = self.room.write().await.take() {
            if let Some(tx) = rt.shutdown.take() {
                let _ = tx.send(());
            }
        }
        Ok(())
    }

    pub async fn listen_together_status(&self) -> Result<ListenRoomStatus, String> {
        let guard = self.room.read().await;
        if let Some(rt) = guard.as_ref() {
            let st = rt.state.read().await.clone();
            Ok(ListenRoomStatus {
                active: true,
                role: rt.role.clone(),
                port: rt.port,
                local_url: rt.local_url.clone(),
                state: Some(st),
            })
        } else {
            Ok(ListenRoomStatus {
                active: false,
                role: "none".to_string(),
                port: 0,
                local_url: String::new(),
                state: None,
            })
        }
    }

    pub async fn listen_together_update(&self, mut room_state: ListenRoomState) -> Result<(), String> {
        let guard = self.room.read().await;
        let Some(rt) = guard.as_ref() else {
            return Err("No active Listen Together room.".to_string());
        };
        let mut st = rt.state.write().await;
        if room_state.room_name.trim().is_empty() {
            room_state.room_name = st.room_name.clone();
        }
        if room_state.host_name.trim().is_empty() {
            room_state.host_name = st.host_name.clone();
        }
        if room_state.listeners.is_empty() && !st.listeners.is_empty() {
            room_state.listeners = st.listeners.clone();
        }
        if room_state.updated_at_ms <= 0 {
            room_state.updated_at_ms = chrono::Utc::now().timestamp_millis();
        }
        *st = room_state;
        Ok(())
    }

    pub async fn listen_together_poll_peer(
        &self,
        host_url: &str,
        listener_name: Option<&str>,
    ) -> Result<ListenRoomState, String> {
        let trimmed = host_url.trim().trim_end_matches('/');
        if !(trimmed.starts_with("http://") || trimmed.starts_with("https://")) {
            return Err("Host URL must start with http:// or https://.".to_string());
        }
        let parsed = url::Url::parse(trimmed)
            .map_err(|_| format!("Invalid Listen Together host URL: {}", trimmed))?;
        if parsed.host_str().is_none() {
            return Err("Host URL must include a valid host.".to_string());
        }

        if let Some(name) = listener_name.map(str::trim).filter(|n| !n.is_empty()) {
            let join_url = format!("{}/join", trimmed);
            let _ = self
                .client
                .post(&join_url)
                .timeout(Duration::from_secs(3))
                .json(&json!({ "name": name }))
                .send()
                .await;
        }

        let room_url = format!("{}/room", trimmed);
        let resp = self
            .client
            .get(&room_url)
            .timeout(Duration::from_secs(5))
            .send()
            .await
            .map_err(|e| format!("Failed reaching Listen Together host: {}", e))?;

        if !resp.status().is_success() {
            return Err(format!(
                "Listen Together host returned HTTP {}",
                resp.status().as_u16()
            ));
        }

        resp.json::<ListenRoomState>()
            .await
            .map_err(|e| format!("Invalid Listen Together room payload: {}", e))
    }
}

fn local_lan_ip() -> String {
    const VIRTUAL: &[&str] = &[
        "utun", "tun", "tap", "ppp", "wg", "docker", "veth", "br-", "vmnet", "vboxnet",
        "bridge", "awdl", "llw", "anpi", "zt",
    ];
    let mut found: Vec<(u8, std::net::Ipv4Addr)> = if_addrs::get_if_addrs()
        .ok()
        .into_iter()
        .flatten()
        .filter(|i| !i.is_loopback() && !VIRTUAL.iter().any(|v| i.name.starts_with(v)))
        .filter_map(|i| match i.ip() {
            std::net::IpAddr::V4(v4) if !v4.is_link_local() => {
                let rank = if v4.octets()[0] == 192 && v4.octets()[1] == 168 {
                    0
                } else if v4.is_private() {
                    1
                } else {
                    2
                };
                Some((rank, v4))
            }
            _ => None,
        })
        .collect();
    found.sort();
    found
        .first()
        .map(|(_, ip)| ip.to_string())
        .unwrap_or_else(|| "127.0.0.1".to_string())
}

async fn handle_listen_room_conn(
    mut stream: tokio::net::TcpStream,
    state: Arc<RwLock<ListenRoomState>>,
) -> Result<(), String> {
    let mut buf = Vec::with_capacity(4096);
    let mut chunk = [0u8; 2048];
    let mut header_end: Option<usize> = None;
    let mut content_length: usize = 0;

    loop {
        let read_res = tokio::time::timeout(Duration::from_secs(5), stream.read(&mut chunk)).await;
        let n = match read_res {
            Ok(Ok(0)) => break,
            Ok(Ok(n)) => n,
            _ => break,
        };
        buf.extend_from_slice(&chunk[..n]);
        if header_end.is_none() {
            if let Some(pos) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                let end = pos + 4;
                header_end = Some(end);
                let head_str = String::from_utf8_lossy(&buf[..pos]);
                for line in head_str.lines().skip(1) {
                    if let Some((k, v)) = line.split_once(':') {
                        if k.trim().eq_ignore_ascii_case("content-length") {
                            content_length = v.trim().parse::<usize>().unwrap_or(0).min(16 * 1024);
                        }
                    }
                }
            }
        }
        if let Some(end) = header_end {
            if buf.len() >= end + content_length {
                break;
            }
        }
        if buf.len() >= 32 * 1024 {
            break;
        }
    }

    let Some(end) = header_end else {
        return Ok(());
    };
    let head = String::from_utf8_lossy(&buf[..end]);
    let mut req_parts = head.lines().next().unwrap_or("").split_whitespace();
    let method = req_parts.next().unwrap_or("");
    let target = req_parts.next().unwrap_or("/");
    let path = target.split('?').next().unwrap_or("/");

    let cors = "Access-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\n";

    if method.eq_ignore_ascii_case("OPTIONS") {
        let resp = format!("HTTP/1.1 204 No Content\r\n{}Content-Length: 0\r\nConnection: close\r\n\r\n", cors);
        let _ = stream.write_all(resp.as_bytes()).await;
        let _ = stream.flush().await;
        return Ok(());
    }

    if method.eq_ignore_ascii_case("GET") && path == "/room" {
        let snapshot = state.read().await.clone();
        let body = serde_json::to_string(&snapshot).unwrap_or_else(|_| "{}".to_string());
        let resp = format!(
            "HTTP/1.1 200 OK\r\n{}Content-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            cors,
            body.len(),
            body
        );
        let _ = stream.write_all(resp.as_bytes()).await;
        let _ = stream.flush().await;
        return Ok(());
    }

    if method.eq_ignore_ascii_case("POST") && path == "/join" {
        let body_bytes = &buf[end..buf.len().min(end + content_length)];
        if let Ok(payload) = serde_json::from_slice::<Value>(body_bytes) {
            let name = payload
                .get("name")
                .or_else(|| payload.get("listenerName"))
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|s| s.chars().take(48).collect::<String>());
            if let Some(clean_name) = name {
                let mut st = state.write().await;
                if !st.listeners.iter().any(|l| l == &clean_name) && st.listeners.len() < 64 {
                    st.listeners.push(clean_name);
                }
            }
        }
        let snapshot = state.read().await.clone();
        let body = serde_json::to_string(&snapshot).unwrap_or_else(|_| "{}".to_string());
        let resp = format!(
            "HTTP/1.1 200 OK\r\n{}Content-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            cors,
            body.len(),
            body
        );
        let _ = stream.write_all(resp.as_bytes()).await;
        let _ = stream.flush().await;
        return Ok(());
    }

    let body = r#"{"error":"Not found"}"#;
    let resp = format!(
        "HTTP/1.1 404 Not Found\r\n{}Content-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        cors,
        body.len(),
        body
    );
    let _ = stream.write_all(resp.as_bytes()).await;
    let _ = stream.flush().await;
    Ok(())
}
