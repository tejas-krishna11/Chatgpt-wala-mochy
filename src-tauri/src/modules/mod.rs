use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tokio::sync::RwLock;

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
