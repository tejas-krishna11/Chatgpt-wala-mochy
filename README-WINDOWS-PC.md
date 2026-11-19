# Mochy Music — Windows PC Edition

This repository keeps the supplied Mochy Music 8.4.2 Android source tree intact and adds a separate Windows desktop target in `desktop/`. The Windows executable is built from the Electron project; the Android Kotlin/Compose application is not compiled as a Windows executable.

## Windows features implemented in this desktop port

- Mochy first-run welcome screen and desktop interface.
- Local music folder scanning and individual-file import, including metadata, duration, embedded cover artwork, file details and local track-tag editing. Embedded tag/cover edits create a backup before writing on supported formats.
- Local playback, seek, volume, playback speed, persistent queue, previous/next, shuffle, repeat, sleep timer, skip-silence detection, automatic skip after playback errors and fade transitions between tracks.
- 10-band parametric equalizer with Flat, Bass, Treble, Rock, Pop, Classical and Vocal presets; ReplayGain normalization when the file contains gain metadata.
- Local search, liked tracks, album favourites, followed artists, custom playlists and playlist covers, recent history, smart playlists, play counts and recap statistics.
- M3U/M3U8 import/export, JSON backup/restore, CSV playlist import for Spotify/Apple Music/TIDAL exports, and public Spotify/Apple Music/Deezer/YouTube Music playlist or album link import, with title/artist matching to YouTube Music results.
- YouTube Music anonymous discovery feed, song/album/artist/playlist search, album and artist pages, public playlist import and on-demand audio stream resolution. Content region/language and best/medium/data-saver format selection are configurable.
- Lyrics lookup with fallbacks across SimpMusic, YouLyPlus, Better Lyrics, lrc.red, Paxsenix, KuGou, NetEase, Deezer, QQ Music and LRCLIB; load/edit/save LRC, save sidecar lyrics, offset timing and text scaling.
- Optional Last.fm desktop authorization, Now Playing updates, scrobbling and recent-track import; requires the user's own Last.fm API key/shared secret.
- Pause listening/search history, explicit/video-song/Shorts filtering, artist descriptions, subscriber and monthly-listener metadata from YouTube Music, dark/light themes, accent colour, alternate player styles, compact density, album grid sizing, startup-page selection, optional mini-player artwork, codec/sample-rate/bitrate badges, and Windows global media keys plus media-session metadata/control integration where supported by the Windows/Electron runtime.
- Queue restore can be enabled/disabled; playlists can be shuffled on start; Windows Play/Pause, Next, Previous and Stop media keys are registered when the OS allows them.
- NSIS installer and portable Windows x64 executable build targets.

**Online-service note:** YouTube Music and lyric integrations use third-party/community APIs. Availability can vary due to YouTube player changes, regional restrictions, network filtering, provider outages, and API access rules. Spotify/Apple/Deezer link imports only work for publicly readable playlist/album pages; private account contents and full account sync still require authentication. CSV exports remain a fallback for private playlists. Last.fm requires user-supplied API credentials. Runtime access must be verified on the target Windows PC.

This environment validates source syntax and local smoke tests. It cannot certify a Windows `.exe` or live online playback; the Windows GitHub Actions run and a target-PC functional test are still required.

## Original Android features that still do not run in this Windows port

The following still require dedicated Windows implementations, credentials, hardware access, or end-to-end testing:

- Google/YouTube Music sign-in, personal library sync, subscriptions, account-owned playlists and personalized account sync.
- Direct authenticated Spotify, Apple Music and TIDAL OAuth/account sync (CSV export import is the current transfer path).
- Discord Rich Presence, Android ShazamKit music recognition, Chromecast/Cast, Android Auto/car mode and Android TV mode. Windows global media-key support is not a replacement for every Android media-session/device integration.
- Android home-screen widgets, Android media notifications/foreground services, phone/TV link features and Android download manager/offline downloads.
- Canvas and artist-video experiences, full video playback and related Android UI.
- Full translations and AI lyric translation services, lyric provider modules beyond the implemented Windows fallback chain, and all Android-only UI screens.
- Full Android native DSP parity (crossmix/overlap engine, advanced reverb/spatial effects, hardware DAC/USB audio pass-through) and the Room database/preferences migration.

The untouched Android source and provider modules remain in the repository. Their presence does not mean Android modules execute inside the Windows app. These exclusions are explicitly not represented by fake or non-working buttons.

## Build locally on Windows 10/11 x64

Install Node.js 24. From PowerShell in the `desktop/` folder:

```powershell
npm install
npm run check
npm run start
```

To create the installer and portable executable:

```powershell
npm run dist:win
```

Build outputs are written to `desktop/dist/`. Electron Builder creates an NSIS installer and a portable x64 executable. The exact filenames are shown in the build output.

## Build through GitHub Actions

The repository workflow is `.github/workflows/build-windows-desktop.yml`.

1. Push the contents of this repository to GitHub (keep the `.github` folder at repository root).
2. Open the repository's **Actions** tab.
3. Select **Build Mochy Music Windows EXE**.
4. Click **Run workflow** on `main` (or `master`).
5. Open the completed run and download **Mochy-Music-Windows-x64** from Artifacts.

The artifact contains the Windows x64 installer and portable `.exe`. A green workflow run is required before treating the executables as built successfully. A push that changes `desktop/**` also starts this workflow automatically.

## Validation included

`npm run check` runs Node syntax checks on the Electron main/preload, YouTube Music integration, lyrics integration and renderer, then runs the local lyrics-parser smoke tests. It does not replace the Windows packaging run or live online-service tests.

## License and attribution

The supplied upstream Mochy Music source is GPL-3.0. This desktop derivative retains the included GPL-3.0 license and upstream attribution. Keep the license and notices with redistributed copies.
