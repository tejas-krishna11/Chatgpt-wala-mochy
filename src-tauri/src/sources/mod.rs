use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use regex::Regex;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::sync::RwLock;

const DEFAULT_MONOCHROME_SERVER: &str = "https://tracks.monochrome.st";
const JIOSAAVN_SEARCH_URL: &str = "https://www.jiosaavn.com/api.php";
const JIOSAAVN_DES_KEY: [u8; 8] = *b"38346591";
const UNREACHABLE_COOLDOWN: Duration = Duration::from_secs(600);
const MATCH_THRESHOLD: f32 = 0.7;
const TITLE_HARD_GATE: f32 = 0.55;
const ARTIST_HARD_GATE: f32 = 0.5;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedSource {
    pub source: String,
    pub url: String,
    pub headers: Vec<(String, String)>,
    pub format_label: String,
    pub codec: String,
    pub bitrate_kbps: Option<u32>,
    pub sample_rate_hz: Option<u32>,
    pub bit_depth: Option<u8>,
    pub content_type: String,
}

/// Scores candidate tracks against a query using ISRC, title Jaccard, artist overlap,
/// duration proximity, and version-tag mismatch penalties.
pub struct TrackMatcher;

impl TrackMatcher {
    /// Computes a match score in `[0.0, 1.0]`.
    ///
    /// - Exact ISRC match returns `1.0`.
    /// - Hard gates: `title_jaccard >= 0.55` and `artist_overlap >= 0.5`; otherwise `0.0`.
    /// - Score formula:
    ///   `0.5 * title_jaccard + 0.3 * artist_overlap + 0.2 * duration_score - 0.25 * version_mismatch`.
    pub fn score(
        query_title: &str,
        query_artist: &str,
        query_duration: Option<u64>,
        cand_title: &str,
        cand_artist: &str,
        cand_duration: Option<u64>,
        isrc_match: bool,
    ) -> f32 {
        if isrc_match {
            return 1.0;
        }

        let title_jaccard = Self::title_jaccard(query_title, cand_title);
        if title_jaccard < TITLE_HARD_GATE {
            return 0.0;
        }

        let artist_overlap = Self::artist_overlap(query_artist, cand_artist);
        if artist_overlap < ARTIST_HARD_GATE {
            return 0.0;
        }

        let duration_score = Self::duration_score(query_duration, cand_duration);
        let version_mismatch = Self::version_mismatch(query_title, cand_title);

        let raw = 0.5 * title_jaccard + 0.3 * artist_overlap + 0.2 * duration_score
            - 0.25 * version_mismatch;
        raw.clamp(0.0, 1.0)
    }

    fn strip_feat_re() -> &'static Regex {
        static RE: OnceLock<Regex> = OnceLock::new();
        RE.get_or_init(|| {
            Regex::new(r"(?i)[\(\[\{]\s*(?:feat\.?|ft\.?|featuring|with)\b[^\)\]\}]*[\)\]\}]|\b(?:feat\.?|ft\.?|featuring)\b.*$")
                .expect("valid feat regex")
        })
    }

    fn version_tags(raw: &str) -> HashSet<&'static str> {
        let lower = raw.to_lowercase();
        let markers: &[(&str, &str)] = &[
            ("live", "live"),
            ("remix", "remix"),
            ("acoustic", "acoustic"),
            ("instrumental", "instrumental"),
            ("karaoke", "karaoke"),
            ("sped up", "sped_up"),
            ("speed up", "sped_up"),
            ("slowed", "slowed"),
            ("reverb", "slowed"),
            ("nightcore", "nightcore"),
            ("acapella", "acapella"),
            ("a cappella", "acapella"),
            ("cover", "cover"),
            ("tribute", "tribute"),
            ("mashup", "mashup"),
            ("8d", "8d"),
            ("demo", "demo"),
            ("dub", "dub"),
            ("vip", "vip"),
            ("unplugged", "acoustic"),
        ];

        let mut found = HashSet::new();
        for &(needle, canonical) in markers {
            if contains_word_phrase(&lower, needle) {
                found.insert(canonical);
            }
        }
        found
    }

    fn tokenize(text: &str) -> HashSet<String> {
        let cleaned = Self::strip_feat_re().replace_all(text, " ");
        cleaned
            .to_lowercase()
            .split(|c: char| !c.is_alphanumeric())
            .filter(|t| !t.is_empty())
            .map(str::to_string)
            .collect()
    }

    fn title_jaccard(query_title: &str, cand_title: &str) -> f32 {
        let a = Self::tokenize(query_title);
        let b = Self::tokenize(cand_title);
        if a.is_empty() || b.is_empty() {
            return 0.0;
        }
        let inter = a.intersection(&b).count() as f32;
        let union = a.union(&b).count() as f32;
        if union == 0.0 {
            0.0
        } else {
            inter / union
        }
    }

    fn artist_overlap(query_artist: &str, cand_artist: &str) -> f32 {
        let a = Self::tokenize(query_artist);
        let b = Self::tokenize(cand_artist);
        if a.is_empty() || b.is_empty() {
            return 0.0;
        }
        let inter = a.intersection(&b).count() as f32;
        let union = a.union(&b).count() as f32;
        let min_len = (a.len().min(b.len())) as f32;
        let jaccard = if union == 0.0 { 0.0 } else { inter / union };
        let containment = if min_len == 0.0 { 0.0 } else { inter / min_len };
        (0.5 * jaccard + 0.5 * containment).clamp(0.0, 1.0)
    }

    fn duration_score(query_duration: Option<u64>, cand_duration: Option<u64>) -> f32 {
        match (query_duration, cand_duration) {
            (Some(q), Some(c)) if q > 0 && c > 0 => {
                let diff = q.abs_diff(c) as f32;
                if diff <= 2.0 {
                    1.0
                } else if diff <= 10.0 {
                    1.0 - ((diff - 2.0) / 8.0) * 0.4
                } else if diff <= 25.0 {
                    0.6 - ((diff - 10.0) / 15.0) * 0.6
                } else {
                    0.0
                }
            }
            _ => 0.5,
        }
    }

    fn version_mismatch(query_title: &str, cand_title: &str) -> f32 {
        let q_tags = Self::version_tags(query_title);
        let c_tags = Self::version_tags(cand_title);
        if q_tags == c_tags {
            0.0
        } else {
            1.0
        }
    }
}

fn contains_word_phrase(haystack: &str, needle: &str) -> bool {
    let mut start = 0;
    while let Some(idx) = haystack[start..].find(needle) {
        let abs = start + idx;
        let end = abs + needle.len();
        let left_ok = abs == 0
            || !haystack[..abs]
                .chars()
                .next_back()
                .map(|c| c.is_alphanumeric())
                .unwrap_or(false);
        let right_ok = end == haystack.len()
            || !haystack[end..]
                .chars()
                .next()
                .map(|c| c.is_alphanumeric())
                .unwrap_or(false);
        if left_ok && right_ok {
            return true;
        }
        start = abs + needle.len().max(1);
    }
    false
}

/// Parsed FLAC `STREAMINFO` audio properties from bytes `0..42`.
#[derive(Debug, Clone, Copy)]
struct FlacStreamInfo {
    sample_rate_hz: u32,
    bit_depth: u8,
}

fn parse_flac_streaminfo(bytes: &[u8]) -> Option<FlacStreamInfo> {
    if bytes.len() < 26 || &bytes[0..4] != b"fLaC" {
        return None;
    }
    let block_type = bytes[4] & 0x7F;
    if block_type != 0 {
        return None;
    }
    let block_len = ((bytes[5] as u32) << 16) | ((bytes[6] as u32) << 8) | (bytes[7] as u32);
    if block_len < 34 {
        return None;
    }

    // STREAMINFO starts at offset 8; sample_rate (20b) + channels-1 (3b) + bps-1 (5b) sit at bytes 18..22.
    let sample_rate_hz =
        ((bytes[18] as u32) << 12) | ((bytes[19] as u32) << 4) | ((bytes[20] as u32) >> 4);
    let bps_minus_one = ((bytes[20] & 0x01) << 4) | ((bytes[21] >> 4) & 0x0F);
    let bit_depth = bps_minus_one + 1;

    if sample_rate_hz == 0 || bit_depth == 0 {
        return None;
    }
    Some(FlacStreamInfo {
        sample_rate_hz,
        bit_depth,
    })
}

/// Monochrome lossless FLAC resolver supporting Streamer and Relay servers with cooldowns.
pub struct Monochrome {
    client: Client,
    cooldowns: RwLock<HashMap<String, Instant>>,
}

#[derive(Debug, Clone)]
struct MonochromeCandidate {
    id: String,
    title: String,
    artist: String,
    duration: Option<u64>,
    stream_url: Option<String>,
    is_relay: bool,
}

impl Monochrome {
    pub fn new(client: Client) -> Self {
        Self {
            client,
            cooldowns: RwLock::new(HashMap::new()),
        }
    }

    async fn is_on_cooldown(&self, server: &str) -> bool {
        let map = self.cooldowns.read().await;
        map.get(server)
            .map(|since| since.elapsed() < UNREACHABLE_COOLDOWN)
            .unwrap_or(false)
    }

    async fn mark_unreachable(&self, server: &str) {
        let mut map = self.cooldowns.write().await;
        map.insert(server.to_string(), Instant::now());
    }

    pub async fn resolve(
        &self,
        title: &str,
        artist: &str,
        duration: Option<u64>,
        custom_servers: &[String],
    ) -> Option<ResolvedSource> {
        let mut servers: Vec<String> = Vec::new();
        for s in custom_servers {
            let trimmed = s.trim().trim_end_matches('/');
            if !trimmed.is_empty() && !servers.iter().any(|x| x == trimmed) {
                servers.push(trimmed.to_string());
            }
        }
        if !servers.iter().any(|x| x == DEFAULT_MONOCHROME_SERVER) {
            servers.push(DEFAULT_MONOCHROME_SERVER.to_string());
        }

        let query = format!("{} {}", title.trim(), artist.trim());
        let encoded_q: String = url::form_urlencoded::byte_serialize(query.as_bytes()).collect();

        for server in servers {
            if self.is_on_cooldown(&server).await {
                continue;
            }

            match self
                .try_server(&server, &encoded_q, title, artist, duration)
                .await
            {
                Ok(Some(resolved)) => return Some(resolved),
                Ok(None) => continue,
                Err(_) => {
                    self.mark_unreachable(&server).await;
                }
            }
        }

        None
    }

    async fn try_server(
        &self,
        server: &str,
        encoded_q: &str,
        title: &str,
        artist: &str,
        duration: Option<u64>,
    ) -> Result<Option<ResolvedSource>, String> {
        // First try Streamer API: /search/tracks?q=...&limit=8
        let streamer_url = format!("{}/search/tracks?q={}&limit=8", server, encoded_q);
        let mut candidates = Vec::new();
        let mut reachable = false;

        if let Ok(resp) = self
            .client
            .get(&streamer_url)
            .timeout(Duration::from_secs(8))
            .send()
            .await
        {
            if resp.status().is_success() {
                reachable = true;
                if let Ok(json) = resp.json::<Value>().await {
                    candidates.extend(parse_monochrome_candidates(&json, false));
                }
            }
        }

        // If Streamer search yielded nothing, try Relay API: /search?q=...&n=8
        if candidates.is_empty() {
            let relay_url = format!("{}/search?q={}&n=8", server, encoded_q);
            if let Ok(resp) = self
                .client
                .get(&relay_url)
                .header("X-Relay-Client", "relay/2")
                .timeout(Duration::from_secs(8))
                .send()
                .await
            {
                if resp.status().is_success() {
                    reachable = true;
                    if let Ok(json) = resp.json::<Value>().await {
                        candidates.extend(parse_monochrome_candidates(&json, true));
                    }
                }
            }
        }

        if !reachable {
            return Err(format!("Monochrome server unreachable: {}", server));
        }

        let mut best: Option<(f32, MonochromeCandidate)> = None;
        for cand in candidates {
            let score = TrackMatcher::score(
                title,
                artist,
                duration,
                &cand.title,
                &cand.artist,
                cand.duration,
                false,
            );
            if score >= MATCH_THRESHOLD {
                if best.as_ref().map(|(b, _)| score > *b).unwrap_or(true) {
                    best = Some((score, cand));
                }
            }
        }

        let (_, chosen) = match best {
            Some(pair) => pair,
            None => return Ok(None),
        };

        let (stream_url, headers) = if chosen.is_relay {
            let url = chosen
                .stream_url
                .unwrap_or_else(|| format!("{}/s/{}?q=flac", server, chosen.id));
            let hdrs = vec![
                ("X-Relay-Client".to_string(), "relay/2".to_string()),
                ("X-Relay-Stream".to_string(), "1".to_string()),
            ];
            (url, hdrs)
        } else {
            let url = match chosen.stream_url {
                Some(u) => u,
                None => self.resolve_streamer_track_url(server, &chosen.id).await?,
            };
            (url, Vec::new())
        };

        let flac_info = match self.probe_flac(&stream_url, &headers).await {
            Some(info) => info,
            None => return Ok(None),
        };

        let format_label = if flac_info.bit_depth >= 24 || flac_info.sample_rate_hz > 48_000 {
            "Hi-Res FLAC".to_string()
        } else {
            "FLAC".to_string()
        };

        Ok(Some(ResolvedSource {
            source: "monochrome".to_string(),
            url: stream_url,
            headers,
            format_label,
            codec: "flac".to_string(),
            bitrate_kbps: None,
            sample_rate_hz: Some(flac_info.sample_rate_hz),
            bit_depth: Some(flac_info.bit_depth),
            content_type: "audio/flac".to_string(),
        }))
    }

    async fn resolve_streamer_track_url(&self, server: &str, id: &str) -> Result<String, String> {
        let track_endpoint = format!("{}/track/{}", server, id);
        let resp = self
            .client
            .get(&track_endpoint)
            .timeout(Duration::from_secs(8))
            .send()
            .await
            .map_err(|e| format!("Monochrome track request failed: {}", e))?;

        if !resp.status().is_success() {
            return Err(format!("Monochrome track endpoint HTTP {}", resp.status()));
        }

        let ct = resp
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_lowercase();

        if ct.contains("audio/") || ct.contains("application/octet-stream") {
            return Ok(resp.url().to_string());
        }

        if let Ok(json) = resp.json::<Value>().await {
            if let Some(u) = extract_stream_url(&json) {
                return Ok(u);
            }
        }

        Ok(track_endpoint)
    }

    async fn probe_flac(
        &self,
        url: &str,
        headers: &[(String, String)],
    ) -> Option<FlacStreamInfo> {
        let mut req = self
            .client
            .get(url)
            .header(reqwest::header::RANGE, "bytes=0-41")
            .timeout(Duration::from_secs(8));
        for (k, v) in headers {
            req = req.header(k.as_str(), v.as_str());
        }
        let resp = req.send().await.ok()?;
        if !(resp.status().is_success() || resp.status().as_u16() == 206) {
            return None;
        }
        let bytes = resp.bytes().await.ok()?;
        parse_flac_streaminfo(&bytes)
    }
}

fn parse_monochrome_candidates(json: &Value, is_relay: bool) -> Vec<MonochromeCandidate> {
    let items: &[Value] = if let Some(arr) = json.as_array() {
        arr
    } else if let Some(arr) = json.get("data").and_then(|d| d.get("items")).and_then(Value::as_array) {
        arr
    } else if let Some(arr) = json.get("data").and_then(Value::as_array) {
        arr
    } else if let Some(arr) = json.get("tracks").and_then(Value::as_array) {
        arr
    } else if let Some(arr) = json.get("items").and_then(Value::as_array) {
        arr
    } else if let Some(arr) = json.get("results").and_then(Value::as_array) {
        arr
    } else {
        return Vec::new();
    };

    let mut out = Vec::new();
    for item in items {
        let id = match item.get("id") {
            Some(Value::String(s)) if !s.is_empty() => s.clone(),
            Some(Value::Number(n)) => n.to_string(),
            _ => continue,
        };
        let title = item
            .get("title")
            .or_else(|| item.get("name"))
            .and_then(Value::as_str)
            .unwrap_or("")
            .trim()
            .to_string();
        if title.is_empty() {
            continue;
        }

        let artist = extract_artist_string(item);
        if artist.is_empty() {
            continue;
        }

        let duration = item.get("duration").and_then(|d| {
            d.as_u64()
                .or_else(|| d.as_f64().map(|f| f.round() as u64))
                .or_else(|| d.as_str().and_then(|s| s.parse::<u64>().ok()))
        });
        let duration = duration.map(|d| if d > 10_000 { d / 1000 } else { d });
        let stream_url = extract_stream_url(item);

        out.push(MonochromeCandidate {
            id,
            title,
            artist,
            duration,
            stream_url,
            is_relay,
        });
    }
    out
}

fn extract_artist_string(item: &Value) -> String {
    if let Some(s) = item.get("artist").and_then(Value::as_str) {
        return s.trim().to_string();
    }
    if let Some(s) = item
        .get("artist")
        .and_then(|a| a.get("name"))
        .and_then(Value::as_str)
    {
        return s.trim().to_string();
    }
    if let Some(arr) = item.get("artists").and_then(Value::as_array) {
        let names: Vec<&str> = arr
            .iter()
            .filter_map(|a| {
                a.as_str()
                    .or_else(|| a.get("name").and_then(Value::as_str))
            })
            .collect();
        if !names.is_empty() {
            return names.join(", ");
        }
    }
    String::new()
}

fn extract_stream_url(val: &Value) -> Option<String> {
    for key in ["url", "streamUrl", "stream_url", "OriginalTrackUrl"] {
        if let Some(s) = val.get(key).and_then(Value::as_str) {
            if s.starts_with("http://") || s.starts_with("https://") {
                return Some(s.to_string());
            }
        }
    }
    if let Some(data) = val.get("data") {
        for key in ["url", "streamUrl", "stream_url", "OriginalTrackUrl"] {
            if let Some(s) = data.get(key).and_then(Value::as_str) {
                if s.starts_with("http://") || s.starts_with("https://") {
                    return Some(s.to_string());
                }
            }
        }
    }
    None
}

/// JioSaavn AAC/MP4 resolver with pure-Rust FIPS 46-3 DES/ECB PKCS5 URL decryption.
pub struct JioSaavn {
    client: Client,
    cooldown: RwLock<Option<Instant>>,
}

impl JioSaavn {
    pub fn new(client: Client) -> Self {
        Self {
            client,
            cooldown: RwLock::new(None),
        }
    }

    async fn is_on_cooldown(&self) -> bool {
        let guard = self.cooldown.read().await;
        guard
            .map(|since| since.elapsed() < UNREACHABLE_COOLDOWN)
            .unwrap_or(false)
    }

    async fn mark_unreachable(&self) {
        let mut guard = self.cooldown.write().await;
        *guard = Some(Instant::now());
    }

    pub async fn resolve(
        &self,
        title: &str,
        artist: &str,
        duration: Option<u64>,
        quality: &str,
    ) -> Option<ResolvedSource> {
        if self.is_on_cooldown().await {
            return None;
        }

        let query = format!("{} {}", title.trim(), artist.trim());
        let encoded_q: String = url::form_urlencoded::byte_serialize(query.as_bytes()).collect();
        let search_url = format!(
            "{}?__call=search.getResults&_format=json&_marker=0&api_version=4&ctx=android&p=1&n=10&q={}",
            JIOSAAVN_SEARCH_URL, encoded_q
        );

        let resp = match self
            .client
            .get(&search_url)
            .header("Cookie", "explicit_content=1")
            .timeout(Duration::from_secs(8))
            .send()
            .await
        {
            Ok(r) if r.status().is_success() => r,
            _ => {
                self.mark_unreachable().await;
                return None;
            }
        };

        let json: Value = match resp.json().await {
            Ok(v) => v,
            Err(_) => return None,
        };

        let results = json.get("results").and_then(Value::as_array)?;
        let target_bitrate = match quality.to_lowercase().as_str() {
            "low" | "96" => 96u32,
            "medium" | "standard" | "160" => 160u32,
            _ => 320u32,
        };

        let mut best: Option<(f32, String)> = None;
        for item in results {
            let cand_title = html_unescape(
                item.get("title")
                    .or_else(|| item.get("song"))
                    .and_then(Value::as_str)
                    .unwrap_or(""),
            );
            let more_info = item.get("more_info");
            let cand_artist = extract_jiosaavn_artists(item, more_info);
            let cand_duration = more_info
                .and_then(|m| m.get("duration"))
                .or_else(|| item.get("duration"))
                .and_then(|d| {
                    d.as_u64()
                        .or_else(|| d.as_str().and_then(|s| s.parse::<u64>().ok()))
                });

            let encrypted = match more_info
                .and_then(|m| m.get("encrypted_media_url"))
                .and_then(Value::as_str)
            {
                Some(s) if !s.is_empty() => s,
                _ => continue,
            };

            let score = TrackMatcher::score(
                title,
                artist,
                duration,
                &cand_title,
                &cand_artist,
                cand_duration,
                false,
            );
            if score >= MATCH_THRESHOLD && best.as_ref().map(|(b, _)| score > *b).unwrap_or(true) {
                best = Some((score, encrypted.to_string()));
            }
        }

        let (_, encrypted_url) = best?;
        let decrypted = Self::decrypt_media_url(&encrypted_url).ok()?;
        let final_url = swap_jiosaavn_bitrate(&decrypted, target_bitrate);

        // Probe Range: bytes=0-1 to verify stream availability.
        let probe_ok = match self
            .client
            .get(&final_url)
            .header(reqwest::header::RANGE, "bytes=0-1")
            .timeout(Duration::from_secs(8))
            .send()
            .await
        {
            Ok(r) => r.status().is_success() || r.status().as_u16() == 206,
            Err(_) => {
                self.mark_unreachable().await;
                false
            }
        };

        if !probe_ok {
            return None;
        }

        Some(ResolvedSource {
            source: "jiosaavn".to_string(),
            url: final_url,
            headers: Vec::new(),
            format_label: format!("AAC {}kbps", target_bitrate),
            codec: "aac".to_string(),
            bitrate_kbps: Some(target_bitrate),
            sample_rate_hz: Some(44_100),
            bit_depth: None,
            content_type: "audio/mp4".to_string(),
        })
    }

    /// Decrypts a Base64-encoded JioSaavn `encrypted_media_url` using DES/ECB with PKCS5 unpadding.
    pub fn decrypt_media_url(encrypted_b64: &str) -> Result<String, String> {
        let ciphertext = BASE64_STANDARD
            .decode(encrypted_b64.trim())
            .map_err(|e| format!("Invalid Base64 in JioSaavn encrypted_media_url: {}", e))?;
        let plaintext = des_ecb_decrypt_pkcs5(&ciphertext, &JIOSAAVN_DES_KEY)?;
        String::from_utf8(plaintext)
            .map_err(|e| format!("Decrypted JioSaavn URL is not valid UTF-8: {}", e))
    }
}

fn extract_jiosaavn_artists(item: &Value, more_info: Option<&Value>) -> String {
    if let Some(arr) = more_info
        .and_then(|m| m.get("artistMap"))
        .and_then(|am| am.get("primary_artists"))
        .and_then(Value::as_array)
    {
        let names: Vec<String> = arr
            .iter()
            .filter_map(|a| a.get("name").and_then(Value::as_str))
            .map(html_unescape)
            .collect();
        if !names.is_empty() {
            return names.join(", ");
        }
    }
    if let Some(s) = more_info
        .and_then(|m| m.get("music"))
        .and_then(Value::as_str)
    {
        if !s.is_empty() {
            return html_unescape(s);
        }
    }
    item.get("subtitle")
        .and_then(Value::as_str)
        .map(html_unescape)
        .unwrap_or_default()
}

fn swap_jiosaavn_bitrate(url: &str, target_kbps: u32) -> String {
    static BITRATE_RE: OnceLock<Regex> = OnceLock::new();
    let re = BITRATE_RE.get_or_init(|| {
        Regex::new(r"_(?:96|160|320)(_p)?(\.[a-zA-Z0-9]+)$").expect("valid bitrate regex")
    });
    let replaced = re.replace(url, format!("_{}$1$2", target_kbps));
    let mut s = replaced.into_owned();
    if let Some(rest) = s.strip_prefix("http://") {
        s = format!("https://{}", rest);
    }
    s
}

fn html_unescape(input: &str) -> String {
    input
        .replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#039;", "'")
        .replace("&apos;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
}

/// Unified external audio source resolver coordinating Monochrome and JioSaavn.
pub struct SourceResolver {
    monochrome: Monochrome,
    jiosaavn: JioSaavn,
}

impl Default for SourceResolver {
    fn default() -> Self {
        Self::new()
    }
}

impl SourceResolver {
    pub fn new() -> Self {
        let client = Client::builder()
            .user_agent("Mochy-Desktop/8.5.2")
            .timeout(Duration::from_secs(12))
            .build()
            .unwrap_or_else(|_| Client::new());
        Self {
            monochrome: Monochrome::new(client.clone()),
            jiosaavn: JioSaavn::new(client),
        }
    }

    pub async fn resolve(
        &self,
        title: &str,
        artist: &str,
        duration: Option<u64>,
        preferred_sources: &[String],
        quality: &str,
        custom_monochrome_servers: &[String],
    ) -> Option<ResolvedSource> {
        let order: Vec<String> = if preferred_sources.is_empty() {
            vec!["monochrome".to_string(), "jiosaavn".to_string()]
        } else {
            preferred_sources.to_vec()
        };

        for src in order {
            match src.to_lowercase().as_str() {
                "monochrome" => {
                    if let Some(found) = self
                        .monochrome
                        .resolve(title, artist, duration, custom_monochrome_servers)
                        .await
                    {
                        return Some(found);
                    }
                }
                "jiosaavn" | "saavn" => {
                    if let Some(found) = self
                        .jiosaavn
                        .resolve(title, artist, duration, quality)
                        .await
                    {
                        return Some(found);
                    }
                }
                _ => {}
            }
        }

        None
    }
}

// ============================================================================
// Pure-Rust FIPS 46-3 DES / ECB + PKCS5 Decryption
// ============================================================================

const DES_IP: [u8; 64] = [
    58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4, 62, 54, 46, 38, 30, 22, 14, 6,
    64, 56, 48, 40, 32, 24, 16, 8, 57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3,
    61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7,
];

const DES_FP: [u8; 64] = [
    40, 8, 48, 16, 56, 24, 64, 32, 39, 7, 47, 15, 55, 23, 63, 31, 38, 6, 46, 14, 54, 22, 62, 30,
    37, 5, 45, 13, 53, 21, 61, 29, 36, 4, 44, 12, 52, 20, 60, 28, 35, 3, 43, 11, 51, 19, 59, 27,
    34, 2, 42, 10, 50, 18, 58, 26, 33, 1, 41, 9, 49, 17, 57, 25,
];

const DES_E: [u8; 48] = [
    32, 1, 2, 3, 4, 5, 4, 5, 6, 7, 8, 9, 8, 9, 10, 11, 12, 13, 12, 13, 14, 15, 16, 17, 16, 17, 18,
    19, 20, 21, 20, 21, 22, 23, 24, 25, 24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32, 1,
];

const DES_P: [u8; 32] = [
    16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10, 2, 8, 24, 14, 32, 27, 3, 9, 19,
    13, 30, 6, 22, 11, 4, 25,
];

const DES_PC1: [u8; 56] = [
    57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18, 10, 2, 59, 51, 43, 35, 27, 19, 11, 3,
    60, 52, 44, 36, 63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22, 14, 6, 61, 53, 45, 37,
    29, 21, 13, 5, 28, 20, 12, 4,
];

const DES_PC2: [u8; 48] = [
    14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10, 23, 19, 12, 4, 26, 8, 16, 7, 27, 20, 13, 2, 41,
    52, 31, 37, 47, 55, 30, 40, 51, 45, 33, 48, 44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32,
];

const DES_SHIFTS: [u32; 16] = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];

const DES_SBOX: [[u8; 64]; 8] = [
    [
        14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7, 0, 15, 7, 4, 14, 2, 13, 1, 10, 6,
        12, 11, 9, 5, 3, 8, 4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0, 15, 12, 8, 2, 4,
        9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13,
    ],
    [
        15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10, 3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1,
        10, 6, 9, 11, 5, 0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15, 13, 8, 10, 1, 3, 15,
        4, 2, 11, 6, 7, 12, 0, 5, 14, 9,
    ],
    [
        10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8, 13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5,
        14, 12, 11, 15, 1, 13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7, 1, 10, 13, 0, 6,
        9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12,
    ],
    [
        7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15, 13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2,
        12, 1, 10, 14, 9, 10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4, 3, 15, 0, 6, 10, 1,
        13, 8, 9, 4, 5, 11, 12, 7, 2, 14,
    ],
    [
        2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9, 14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15,
        10, 3, 9, 8, 6, 4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14, 11, 8, 12, 7, 1, 14,
        2, 13, 6, 15, 0, 9, 10, 4, 5, 3,
    ],
    [
        12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11, 10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13,
        14, 0, 11, 3, 8, 9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6, 4, 3, 2, 12, 9, 5,
        15, 10, 11, 14, 1, 7, 6, 0, 8, 13,
    ],
    [
        4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1, 13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5,
        12, 2, 15, 8, 6, 1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2, 6, 11, 13, 8, 1, 4,
        10, 7, 9, 5, 0, 15, 14, 2, 3, 12,
    ],
    [
        13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7, 1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6,
        11, 0, 14, 9, 2, 7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8, 2, 1, 14, 7, 4, 10,
        8, 13, 15, 12, 9, 0, 3, 5, 6, 11,
    ],
];

fn permute(input: u64, table: &[u8], in_bits: u32) -> u64 {
    let mut out = 0u64;
    for &pos in table {
        let shift = in_bits - (pos as u32);
        out = (out << 1) | ((input >> shift) & 1);
    }
    out
}

fn des_subkeys(key: &[u8; 8]) -> [u64; 16] {
    let key_u64 = u64::from_be_bytes(*key);
    let perm = permute(key_u64, &DES_PC1, 64);
    let mut c = ((perm >> 28) & 0x0FFF_FFFF) as u32;
    let mut d = (perm & 0x0FFF_FFFF) as u32;

    let mut subkeys = [0u64; 16];
    for (i, &shift) in DES_SHIFTS.iter().enumerate() {
        c = ((c << shift) | (c >> (28 - shift))) & 0x0FFF_FFFF;
        d = ((d << shift) | (d >> (28 - shift))) & 0x0FFF_FFFF;
        let cd = ((c as u64) << 28) | (d as u64);
        subkeys[i] = permute(cd, &DES_PC2, 56);
    }
    subkeys
}

fn des_feistel(r: u32, subkey: u64) -> u32 {
    let expanded = permute(r as u64, &DES_E, 32) ^ subkey;
    let mut s_out = 0u32;
    for i in 0..8 {
        let chunk = ((expanded >> (42 - i * 6)) & 0x3F) as usize;
        let row = ((chunk & 0x20) >> 4) | (chunk & 0x01);
        let col = (chunk >> 1) & 0x0F;
        let val = DES_SBOX[i][row * 16 + col] as u32;
        s_out = (s_out << 4) | val;
    }
    permute(s_out as u64, &DES_P, 32) as u32
}

fn des_decrypt_block(block: [u8; 8], subkeys: &[u64; 16]) -> [u8; 8] {
    let input = u64::from_be_bytes(block);
    let ip = permute(input, &DES_IP, 64);
    let mut l = (ip >> 32) as u32;
    let mut r = (ip & 0xFFFF_FFFF) as u32;

    for i in (0..16).rev() {
        let next_r = l ^ des_feistel(r, subkeys[i]);
        l = r;
        r = next_r;
    }

    let preoutput = ((r as u64) << 32) | (l as u64);
    permute(preoutput, &DES_FP, 64).to_be_bytes()
}

fn des_ecb_decrypt_pkcs5(ciphertext: &[u8], key: &[u8; 8]) -> Result<Vec<u8>, String> {
    if ciphertext.is_empty() || ciphertext.len() % 8 != 0 {
        return Err("Ciphertext length must be a positive multiple of 8 bytes".to_string());
    }
    let subkeys = des_subkeys(key);
    let mut out = Vec::with_capacity(ciphertext.len());
    for chunk in ciphertext.chunks_exact(8) {
        let mut block = [0u8; 8];
        block.copy_from_slice(chunk);
        out.extend_from_slice(&des_decrypt_block(block, &subkeys));
    }

    let pad = *out.last().unwrap_or(&0) as usize;
    if pad == 0 || pad > 8 || pad > out.len() {
        return Err("Invalid PKCS5 padding".to_string());
    }
    if !out[out.len() - pad..].iter().all(|&b| b as usize == pad) {
        return Err("Corrupted PKCS5 padding bytes".to_string());
    }
    out.truncate(out.len() - pad);
    Ok(out)
}
