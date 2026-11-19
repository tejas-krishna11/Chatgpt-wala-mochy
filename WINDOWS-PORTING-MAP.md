# Mochy Music Windows porting map

## Supplied Android source preserved

The supplied archive contains 2,974 archive entries and 1,246 Kotlin source files. The Android project uses Jetpack Compose, Android Gradle Plugin, Android Media3, Room, Hilt, Android lifecycle/services/permissions, Android resources and native C++ components. These do not become a Windows executable by changing the Gradle target.

Provider source modules found in the supplied archive:

| Provider module | Kotlin files |
|---|---:|
| innertube | 106 |
| directlyrics | 11 |
| canvas | 7 |
| musixmatch | 6 |
| kugou | 5 |
| betterlyrics | 3 |
| artistvideo | 2 |
| lrclib | 2 |
| paxsenixlyrics | 2 |
| shazamkit | 2 |
| simpmusic | 2 |
| youlyplus | 2 |
| applecanvas | 1 |
| genius | 1 |
| lastfm | 1 |
| wikipedia | 1 |

The Android modules are retained in the repo. They are not imported or executed directly by Electron.

## Implemented in `desktop/`

| Feature | Windows status |
|---|---|
| Desktop welcome/UI | Implemented |
| Local folder/file scanning, metadata, artwork, file details and tag/cover editor with backup | Implemented for supported formats |
| Local playback, playback speed, configurable queue persistence, shuffle/repeat memory, sleep timer, skip-silence/instant mode, pause-on-mute and fade transition | Implemented; Windows runtime test required |
| 10-band EQ and presets, ReplayGain normalization, visualizer | Implemented in Web Audio path |
| Search, likes, album favourites, followed artists, playlists and custom playlist covers | Implemented |
| History, listening recap, play counts and smart playlists | Implemented |
| M3U/M3U8 import/export, CSV playlist-transfer import and JSON backup/restore | Implemented; CSV tracks are matched to YouTube Music |
| YouTube Music discovery/search/catalogue, public playlist import and audio streaming | Integrated; live service/region/player dependent |
| Region/language and audio format quality selection | Configurable |
| SimpMusic / YouLyPlus / Better Lyrics / lrc.red / Paxsenix / KuGou / NetEase / Deezer / QQ Music / LRCLIB lyrics fallback; LRC editing and sidecars | Integrated; provider availability dependent |
| Last.fm browser authorization, Now Playing, scrobbling and recent-playlist import | Integrated; requires own API key/shared secret |
| Themes, accent, player skins, density, grid sizing, startup page and mini-player artwork preference | Implemented |
| Audio format/sample-rate/bitrate display; artist bio, subscriber and monthly-listener metadata | Implemented when provider metadata is available |
| Windows global media keys and media-session hooks | Integrated; registration/runtime behavior requires Windows test |
| Queue persistence toggle and shuffle-first playlist behavior | Implemented |
| Windows NSIS installer and portable EXE packaging | Workflow configured; needs successful Windows Actions run |

## Still to port and verify

- Google/YouTube Music sign-in, personal library sync, subscriptions and account-owned playlist synchronization.
- Direct authenticated Spotify, Apple Music and TIDAL account integrations (current migration path is CSV export/import plus matching).
- Discord Rich Presence/OAuth; ShazamKit recognition; Chromecast/Cast; Android Auto/car mode; Android TV, widgets, Android notifications/foreground services and phone/TV link.
- Android download manager and offline-cache lifecycle.
- Canvas and artist-video experiences, complete video-player functionality and provider modules not yet implemented in desktop.
- Full lyrics translation/AI integrations, complete original lyrics provider parity and Room database/preferences migration.
- Exact Android native audio DSP parity: crossmix/true overlapping dual-player transitions, advanced reverb/spatial processing and USB DAC/pass-through routing.

These features are not claimed as available in the Windows executable. Some are Android framework or mobile hardware features with no direct desktop equivalent; they require separate Windows implementations.

## Build validation limits

The local checks validate JavaScript syntax and lyrics parser helper behavior. The actual Windows executable is produced only by the repository-root `.github/workflows/build-windows-desktop.yml` on a Windows runner. Live YouTube Music and lyric-provider behavior must also be verified on the target PC because upstream endpoints may change or be unavailable.
