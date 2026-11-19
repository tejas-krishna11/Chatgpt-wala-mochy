# Mochy Music — Windows desktop target

This folder builds the Windows desktop application. The original Android Kotlin/Compose source remains at repository root and is not part of the Electron runtime.

## Current Windows feature set

- Mochy welcome screen and desktop UI; light/dark theme, accent, player skins, compact density, grid sizing, startup page and mini-player artwork preference.
- Local folder/file scanning, audio metadata, codec, sample rate/bitrate, embedded artwork, track-tag/cover editor with pre-write backup.
- Local playback, seek, volume, speed, shuffle/repeat, sleep timer, skip-silence/instant mode, pause-on-mute, crossfade, skip-on-error, optional persistent queue, shuffle/repeat memory and shuffle-on-playlist-start.
- 10-band parametric EQ and presets, ReplayGain normalization and visualizer.
- Search, likes, albums/artists/genres, artist/album favourites, playlists, queue editing, history, smart playlists, recap and stats.
- M3U/M3U8 import/export, JSON backup/restore, CSV migration from Spotify/Apple/TIDAL exports, public Spotify/Apple/Deezer/YouTube Music playlist and album link import.
- YouTube Music anonymous discovery/search/catalogue, artist biographies and available subscriber/monthly-listener metadata, public playlist import and audio stream resolution.
- Lyrics fallback across SimpMusic, YouLyPlus, Better Lyrics, lrc.red, Paxsenix, KuGou, NetEase, Deezer, QQ Music and LRCLIB; LRC edit/save, sidecar, offset and scale.
- Optional Last.fm auth, Now Playing, scrobbling and recent-track import; user API credentials required.
- Windows global Play/Pause/Next/Previous/Stop media keys and Media Session controls where supported.
- NSIS installer and portable x64 packaging targets.

## Not yet at Android feature parity

YouTube personal-account sign-in and library sync; authenticated Spotify/Apple/TIDAL account sync; Discord Rich Presence; ShazamKit; Cast/Chromecast; Android Auto/car mode; Android TV/widgets/notifications/foreground services; Android download manager and offline cache; Canvas and full artist/video experiences; AI lyrics translation/romanization; full Android native crossmix/reverb/spatial/DAC DSP; and Room database migration still require separate implementations. These are not represented by fake controls.

Online endpoints may change or be region/network restricted. Test streaming and provider behavior on the target Windows PC.

## Local build (Windows 10/11 x64)

Use Node.js 24 in this folder:

```powershell
npm install
npm run check
npm run start
npm run dist:win
```

Installer and portable executable output are placed in `dist/`.

## GitHub Actions

Use the repository-root workflow at `.github/workflows/build-windows-desktop.yml`. It runs `npm install`, `npm run check`, and `npm run dist:win` on `windows-latest`, then uploads both `.exe` files as `Mochy-Music-Windows-x64`. A successful green run is required to confirm the actual Windows build.
