use crate::lyrics::models::{Lyrics, LyricsProvider};
use crate::lyrics::parser::LyricsParser;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;

const WEB_MODULE_TIMEOUT: Duration = Duration::from_secs(10);

/// Mochy's 18-key LookSetting allowlist for theme/skin modules.
pub const LOOK_SETTING_ALLOWLIST: [&str; 18] = [
    "accent",
    "accentColor",
    "background",
    "surface",
    "text",
    "secondaryText",
    "fontFamily",
    "borderRadius",
    "playerBarStyle",
    "blurRadius",
    "glassOpacity",
    "sidebarWidth",
    "artworkRadius",
    "lyricsFont",
    "lyricsAlign",
    "themeMode",
    "cardElevation",
    "density",
];

fn default_enabled() -> bool {
    true
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModuleManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub description: String,
    #[serde(default = "default_enabled")]
    pub enabled: bool,
    #[serde(default)]
    pub look: HashMap<String, String>,
    #[serde(default)]
    pub custom_css: Option<String>,
    #[serde(default)]
    pub audio_endpoint: Option<String>,
    #[serde(default)]
    pub lyrics_endpoint: Option<String>,
}

#[derive(Default, Serialize, Deserialize)]
struct ModulesIndex {
    modules: Vec<ModuleManifest>,
}

pub struct ModuleManager {
    modules_dir: PathBuf,
    index_path: PathBuf,
    modules: RwLock<HashMap<String, ModuleManifest>>,
    save_lock: tokio::sync::Mutex<()>,
}

fn is_blocked_ipv4(v4: Ipv4Addr) -> bool {
    let octets = v4.octets();
    v4.is_loopback()
        || v4.is_private()
        || v4.is_link_local()
        || v4.is_unspecified()
        || v4.is_broadcast()
        || v4.is_multicast()
        || (octets[0] == 100 && (octets[1] & 0xc0) == 64)
}

fn is_blocked_ipv6(v6: Ipv6Addr) -> bool {
    if let Some(mapped) = v6.to_ipv4_mapped() {
        return is_blocked_ipv4(mapped);
    }
    let seg0 = v6.segments()[0];
    v6.is_loopback()
        || v6.is_unspecified()
        || v6.is_multicast()
        || (seg0 & 0xfe00) == 0xfc00
        || (seg0 & 0xffc0) == 0xfe80
}

pub fn validate_https_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    let parsed = url::Url::parse(trimmed).map_err(|_| format!("Invalid URL: {}", trimmed))?;
    if parsed.scheme() != "https" {
        return Err("Only HTTPS URLs are allowed for module endpoints.".to_string());
    }
    match parsed.host() {
        Some(url::Host::Domain(domain)) => {
            let lower = domain.to_ascii_lowercase();
            if lower == "localhost"
                || lower.ends_with(".localhost")
                || lower == "ip6-localhost"
                || lower.ends_with(".local")
                || lower.ends_with(".internal")
            {
                return Err("Local/internal hostnames are not allowed for module endpoints.".to_string());
            }
            if let Ok(ip) = lower.parse::<IpAddr>() {
                let blocked = match ip {
                    IpAddr::V4(v4) => is_blocked_ipv4(v4),
                    IpAddr::V6(v6) => is_blocked_ipv6(v6),
                };
                if blocked {
                    return Err("Private or loopback IP addresses are not allowed.".to_string());
                }
            }
        }
        Some(url::Host::Ipv4(v4)) if is_blocked_ipv4(v4) => {
            return Err("Private or loopback IP addresses are not allowed.".to_string());
        }
        Some(url::Host::Ipv6(v6)) if is_blocked_ipv6(v6) => {
            return Err("Private or loopback IP addresses are not allowed.".to_string());
        }
        None => return Err("URL must include a valid host.".to_string()),
        _ => {}
    }
    Ok(parsed.to_string())
}

fn sanitize_module_id(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 80 {
        return Err("Module id must be between 1 and 80 characters.".to_string());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
        || trimmed.contains("..")
    {
        return Err("Module id may only contain letters, numbers, '-', '_', and '.'.".to_string());
    }
    Ok(trimmed.to_string())
}

fn filter_look_settings(raw: HashMap<String, String>) -> HashMap<String, String> {
    let mut out = HashMap::new();
    for (k, v) in raw {
        if let Some(&allowed) = LOOK_SETTING_ALLOWLIST
            .iter()
            .find(|&&a| a.eq_ignore_ascii_case(&k))
        {
            out.insert(allowed.to_string(), v);
        }
    }
    out
}

impl ModuleManager {
    pub fn new(data_dir: &Path) -> Arc<Self> {
        let modules_dir = data_dir.join("Modules");
        let _ = fs::create_dir_all(&modules_dir);
        let index_path = data_dir.join("ModulesIndex.json");

        let mut map = HashMap::new();
        if let Ok(raw) = fs::read_to_string(&index_path) {
            if let Ok(parsed) = serde_json::from_str::<ModulesIndex>(&raw) {
                for m in parsed.modules {
                    map.insert(m.id.clone(), m);
                }
            }
        }

        Arc::new(Self {
            modules_dir,
            index_path,
            modules: RwLock::new(map),
            save_lock: tokio::sync::Mutex::new(()),
        })
    }

    async fn save_index(&self) {
        let json = {
            let guard = self.modules.read().await;
            let mut modules: Vec<ModuleManifest> = guard.values().cloned().collect();
            modules.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
            serde_json::to_string_pretty(&ModulesIndex { modules }).ok()
        };
        if let Some(json) = json {
            let _guard = self.save_lock.lock().await;
            let tmp = self.index_path.with_extension("json.tmp");
            if tokio::fs::write(&tmp, json).await.is_ok() {
                let _ = tokio::fs::rename(&tmp, &self.index_path).await;
            }
        }
    }

    pub async fn list(&self) -> Vec<ModuleManifest> {
        let mut modules: Vec<ModuleManifest> = self.modules.read().await.values().cloned().collect();
        modules.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        modules
    }

    pub async fn install_json(&self, manifest_json: &str) -> Result<ModuleManifest, String> {
        let mut manifest: ModuleManifest = serde_json::from_str(manifest_json)
            .map_err(|e| format!("Invalid module manifest JSON: {}", e))?;

        manifest.id = sanitize_module_id(&manifest.id)?;
        if manifest.name.trim().is_empty() {
            return Err("Module manifest must specify a non-empty name.".to_string());
        }
        if manifest.version.trim().is_empty() {
            manifest.version = "1.0.0".to_string();
        }
        manifest.look = filter_look_settings(manifest.look);

        if let Some(ref url) = manifest.audio_endpoint {
            if url.trim().is_empty() {
                manifest.audio_endpoint = None;
            } else {
                manifest.audio_endpoint = Some(validate_https_url(url)?);
            }
        }
        if let Some(ref url) = manifest.lyrics_endpoint {
            if url.trim().is_empty() {
                manifest.lyrics_endpoint = None;
            } else {
                manifest.lyrics_endpoint = Some(validate_https_url(url)?);
            }
        }

        let dir = self.modules_dir.join(&manifest.id);
        tokio::fs::create_dir_all(&dir)
            .await
            .map_err(|e| format!("Failed creating module directory: {}", e))?;
        let manifest_path = dir.join("manifest.json");
        let tmp_path = dir.join("manifest.json.tmp");
        let pretty = serde_json::to_string_pretty(&manifest)
            .map_err(|e| format!("Failed serializing manifest: {}", e))?;
        tokio::fs::write(&tmp_path, pretty)
            .await
            .map_err(|e| format!("Failed writing module manifest: {}", e))?;
        tokio::fs::rename(&tmp_path, &manifest_path)
            .await
            .map_err(|e| format!("Failed saving module manifest: {}", e))?;

        self.modules
            .write()
            .await
            .insert(manifest.id.clone(), manifest.clone());
        self.save_index().await;
        Ok(manifest)
    }

    pub async fn toggle(&self, id: &str, enabled: bool) -> Result<ModuleManifest, String> {
        let updated = {
            let mut guard = self.modules.write().await;
            let Some(m) = guard.get_mut(id) else {
                return Err(format!("Module '{}' not found.", id));
            };
            m.enabled = enabled;
            m.clone()
        };

        let dir = self.modules_dir.join(&updated.id);
        if dir.is_dir() {
            if let Ok(pretty) = serde_json::to_string_pretty(&updated) {
                let tmp = dir.join("manifest.json.tmp");
                if tokio::fs::write(&tmp, pretty).await.is_ok() {
                    let _ = tokio::fs::rename(&tmp, dir.join("manifest.json")).await;
                }
            }
        }
        self.save_index().await;
        Ok(updated)
    }

    pub async fn remove(&self, id: &str) -> Result<(), String> {
        let clean_id = sanitize_module_id(id)?;
        let removed = self.modules.write().await.remove(&clean_id);
        if removed.is_none() {
            return Err(format!("Module '{}' not found.", clean_id));
        }
        let dir = self.modules_dir.join(&clean_id);
        if dir.exists() {
            let _ = tokio::fs::remove_dir_all(&dir).await;
        }
        self.save_index().await;
        Ok(())
    }
}

// ============================================================================
// v1.0.1 Web Modules (remote search/stream/lyrics manifest services)
// ============================================================================

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WebModuleSetting {
    pub key: String,
    pub label: String,
    // select, toggle or text
    pub kind: String,
    pub default: String,
    pub options: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WebModule {
    // web. plus the manifest's id, so a module can never stand in for a built-in one
    pub id: String,
    pub base: String,
    pub name: String,
    pub version: String,
    pub description: String,
    #[serde(default)]
    pub author: Option<String>,
    #[serde(default)]
    pub icon: Option<String>,
    // what it does: search and stream for songs, lyrics, metadata
    pub resources: Vec<String>,
    #[serde(default)]
    pub settings: Vec<WebModuleSetting>,
    #[serde(default)]
    pub values: BTreeMap<String, String>,
    pub enabled: bool,
    pub added_at: i64,
}

impl WebModule {
    pub fn plays_songs(&self) -> bool {
        self.resources.iter().any(|r| r == "search" || r == "stream")
    }

    pub fn has_lyrics(&self) -> bool {
        self.resources.iter().any(|r| r == "lyrics")
    }

    fn params(&self) -> Vec<(String, String)> {
        self.settings
            .iter()
            .map(|s| {
                (
                    s.key.clone(),
                    self.values
                        .get(&s.key)
                        .cloned()
                        .unwrap_or_else(|| s.default.clone()),
                )
            })
            .collect()
    }

    fn url(&self, path: &str) -> String {
        format!(
            "{}/{}",
            self.base.trim_end_matches('/'),
            path.trim_start_matches('/')
        )
    }
}

#[derive(Clone, Debug)]
pub struct WebModuleTrack {
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    pub duration_secs: Option<i64>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WebModuleStream {
    pub url: String,
    pub module: String,
    pub format: String,
}

fn web_store_path(dir: &Path) -> PathBuf {
    dir.join("modules.json")
}

pub fn load_web_modules(dir: &Path) -> Vec<WebModule> {
    fs::read_to_string(web_store_path(dir))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn save_web_modules(dir: &Path, modules: &[WebModule]) -> Result<(), String> {
    let _ = fs::create_dir_all(dir);
    let json = serde_json::to_string_pretty(modules)
        .map_err(|_| "Couldn't save the modules.".to_string())?;
    let path = web_store_path(dir);
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json)
        .and_then(|_| fs::rename(&tmp, &path))
        .map_err(|_| "Couldn't save the modules.".to_string())
}

pub fn set_web_module_enabled(dir: &Path, id: &str, enabled: bool) -> Result<WebModule, String> {
    let mut list = load_web_modules(dir);
    let m = list
        .iter_mut()
        .find(|m| m.id == id)
        .ok_or_else(|| format!("Web module '{}' not found.", id))?;
    m.enabled = enabled;
    let updated = m.clone();
    save_web_modules(dir, &list)?;
    Ok(updated)
}

pub fn set_web_module_setting(
    dir: &Path,
    id: &str,
    key: &str,
    value: String,
) -> Result<WebModule, String> {
    let mut list = load_web_modules(dir);
    let m = list
        .iter_mut()
        .find(|m| m.id == id)
        .ok_or_else(|| format!("Web module '{}' not found.", id))?;
    m.values.insert(key.to_string(), value);
    let updated = m.clone();
    save_web_modules(dir, &list)?;
    Ok(updated)
}

pub fn remove_web_module(dir: &Path, id: &str) -> Result<(), String> {
    let mut list = load_web_modules(dir);
    let before = list.len();
    list.retain(|m| m.id != id);
    if list.len() == before {
        return Err(format!("Web module '{}' not found.", id));
    }
    save_web_modules(dir, &list)
}

pub async fn fetch_web_module(http: &reqwest::Client, link: &str) -> Result<WebModule, String> {
    let link = link.trim().trim_end_matches('/');
    if !link.starts_with("https://") {
        return Err(
            "Only HTTPS module links are allowed. Paste the module's address starting with https://."
                .into(),
        );
    }
    let (manifest_url, base) = match link.strip_suffix("/manifest.json") {
        Some(base) => (link.to_string(), base.to_string()),
        None => (format!("{link}/manifest.json"), link.to_string()),
    };
    let safe_manifest_url = validate_https_url(&manifest_url)?;
    let safe_base = validate_https_url(&base)?;
    let safe_base = safe_base.trim_end_matches('/').to_string();

    let response = http
        .get(&safe_manifest_url)
        .timeout(WEB_MODULE_TIMEOUT)
        .send()
        .await
        .map_err(|_| "Couldn't reach that module. Check the link and your connection.".to_string())?;
    if !response.status().is_success() {
        return Err("That link doesn't have a module behind it.".into());
    }
    let m: Value = response
        .json()
        .await
        .map_err(|_| "That link doesn't have a module manifest.".to_string())?;
    parse_web_manifest(&m, &safe_base)
}

fn parse_web_manifest(m: &Value, base: &str) -> Result<WebModule, String> {
    let text = |k: &str| {
        m.get(k)
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
    };
    let resources: Vec<String> = m
        .get("resources")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|r| {
            r.as_str()
                .map(str::to_string)
                .or_else(|| r.get("name").and_then(Value::as_str).map(str::to_string))
        })
        .map(|r| r.to_lowercase())
        .collect();
    let has_look = m
        .get("look")
        .is_some_and(|l| l.as_object().is_some_and(|o| !o.is_empty()))
        || m.get("player").is_some()
        || m.get("players").is_some();
    let pwa = ["start_url", "display", "short_name", "icons"]
        .iter()
        .any(|k| m.get(*k).is_some());
    if pwa && resources.is_empty() && !has_look {
        return Err("That's a website, not a Mochy module.".into());
    }
    if resources.is_empty() && has_look {
        return Err("This module only changes how the app looks. Install look modules under Theme Modules instead.".into());
    }
    let raw_id = text("id").ok_or("This module's manifest has no id.")?;
    let clean_raw_id = sanitize_module_id(&raw_id)?;
    let name = text("name").unwrap_or_else(|| clean_raw_id.clone());
    let resources = if resources.is_empty() {
        vec!["search".into(), "stream".into()]
    } else {
        resources
    };
    let settings = m
        .get("settings")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|s| {
            let key = s.get("key")?.as_str()?.to_string();
            let options: Vec<String> = s
                .get("options")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
                .filter_map(|o| {
                    o.as_str().map(str::to_string).or_else(|| {
                        o.get("value").and_then(|v| {
                            v.as_str()
                                .map(str::to_string)
                                .or_else(|| Some(v.to_string()))
                        })
                    })
                })
                .collect();
            let default = s
                .get("default")
                .map(|d| {
                    d.as_str()
                        .map(str::to_string)
                        .unwrap_or_else(|| d.to_string())
                })
                .or_else(|| options.first().cloned())
                .unwrap_or_default();
            let kind = match s
                .get("type")
                .and_then(Value::as_str)
                .map(str::to_lowercase)
                .as_deref()
            {
                Some("select" | "list" | "choice") => "select",
                Some("toggle" | "switch" | "bool" | "boolean") => "toggle",
                Some(_) => "text",
                None if !options.is_empty() => "select",
                None if default == "true" || default == "false" => "toggle",
                None => "text",
            };
            let label = s
                .get("label")
                .and_then(Value::as_str)
                .map(str::to_string)
                .unwrap_or_else(|| key.clone());
            Some(WebModuleSetting {
                key,
                label,
                kind: kind.into(),
                default,
                options,
            })
        })
        .collect();
    let icon = text("icon").and_then(|i| {
        let candidate = if i.starts_with("http") {
            i
        } else {
            format!("{}/{}", base.trim_end_matches('/'), i.trim_start_matches('/'))
        };
        validate_https_url(&candidate).ok()
    });
    Ok(WebModule {
        id: format!("web.{clean_raw_id}"),
        base: base.to_string(),
        name,
        version: text("version").unwrap_or_else(|| "1.0".into()),
        description: text("description").unwrap_or_default(),
        author: text("author"),
        icon,
        resources,
        settings,
        values: BTreeMap::new(),
        enabled: true,
        added_at: chrono::Utc::now().timestamp_millis(),
    })
}

pub async fn query_web_module_lyrics(
    http: &reqwest::Client,
    module: &WebModule,
    track: &WebModuleTrack,
) -> Option<Lyrics> {
    let endpoint = validate_https_url(&module.url("lyrics")).ok()?;
    let mut query = vec![
        ("title".to_string(), track.title.clone()),
        ("artist".to_string(), track.artist.clone()),
    ];
    if let Some(a) = &track.album {
        query.push(("album".into(), a.clone()));
    }
    if let Some(d) = track.duration_secs {
        query.push(("duration".into(), d.to_string()));
    }
    query.extend(module.params());
    let response = http
        .get(&endpoint)
        .query(&query)
        .timeout(WEB_MODULE_TIMEOUT)
        .send()
        .await
        .ok()?;
    if !response.status().is_success() {
        return None;
    }
    let body = response.text().await.ok()?;
    let (synced, plain) = match serde_json::from_str::<Value>(&body) {
        Ok(v) => {
            let pick = |keys: &[&str]| {
                keys.iter().find_map(|k| {
                    v.get(*k)
                        .and_then(Value::as_str)
                        .filter(|s| !s.trim().is_empty())
                        .map(str::to_string)
                })
            };
            (pick(&["syncedLyrics", "lrc"]), pick(&["plainLyrics", "lyrics"]))
        }
        Err(_) => (None, Some(body)),
    };
    let mut found = match (synced, plain) {
        (Some(lrc), _) => LyricsParser::parse(&lrc, LyricsProvider::Module),
        (None, Some(text)) => LyricsParser::parse(&text, LyricsProvider::Module)
            .or_else(|| LyricsParser::plain(&text, LyricsProvider::Module)),
        _ => None,
    }?;
    if found.lines.is_empty() {
        return None;
    }
    found.provider_name = module.name.clone();
    Some(found)
}

pub async fn query_web_module_stream(
    http: &reqwest::Client,
    module: &WebModule,
    track: &WebModuleTrack,
) -> Option<WebModuleStream> {
    let search_url = validate_https_url(&module.url("search")).ok()?;
    let q = format!("{} {}", track.artist, track.title);
    let mut query = vec![("q".to_string(), q)];
    query.extend(module.params());
    let found: Value = http
        .get(&search_url)
        .query(&query)
        .timeout(WEB_MODULE_TIMEOUT)
        .send()
        .await
        .ok()?
        .json()
        .await
        .ok()?;
    let tracks = found
        .get("tracks")
        .or_else(|| found.get("results"))
        .and_then(Value::as_array)?;
    let wanted = web_norm(&track.title);
    let best = tracks
        .iter()
        .filter_map(|t| {
            let title = web_norm(t.get("title")?.as_str()?);
            let artist = web_norm(t.get("artist").and_then(Value::as_str).unwrap_or(""));
            if !(title.contains(&wanted) || wanted.contains(&title)) {
                return None;
            }
            let length = t.get("duration").and_then(Value::as_f64);
            if let (Some(have), Some(want)) = (length, track.duration_secs) {
                if (have - want as f64).abs() > 4.0 {
                    return None;
                }
            }
            let artist_ok = artist.is_empty()
                || web_norm(&track.artist)
                    .split(' ')
                    .any(|w| w.len() > 1 && artist.contains(w));
            artist_ok.then_some(t)
        })
        .next()?;
    let direct = best
        .get("streamURL")
        .or_else(|| best.get("streamUrl"))
        .and_then(Value::as_str)
        .map(str::to_string);
    let (url, format) = match direct {
        Some(u) => (validate_https_url(&u).ok()?, String::new()),
        None => {
            let id = best.get("id").map(|v| {
                v.as_str()
                    .map(str::to_string)
                    .unwrap_or_else(|| v.to_string())
            })?;
            let stream_endpoint = validate_https_url(&module.url(&format!("stream/{id}"))).ok()?;
            let stream: Value = http
                .get(&stream_endpoint)
                .query(&module.params())
                .timeout(WEB_MODULE_TIMEOUT)
                .send()
                .await
                .ok()?
                .json()
                .await
                .ok()?;
            if stream.get("encrypted").and_then(Value::as_bool) == Some(true) {
                return None;
            }
            let format = stream
                .get("format")
                .or_else(|| stream.get("codec"))
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_lowercase();
            if ["hls", "m3u8", "dash", "mpd"]
                .iter()
                .any(|f| format.contains(f))
            {
                return None;
            }
            let stream_url = validate_https_url(stream.get("url")?.as_str()?).ok()?;
            (stream_url, format)
        }
    };
    Some(WebModuleStream {
        url,
        module: module.name.clone(),
        format,
    })
}

fn web_norm(s: &str) -> String {
    s.to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { ' ' })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}
