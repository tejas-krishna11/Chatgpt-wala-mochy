# Mochy Desktop — Phase 1 foundation

A Windows desktop application shell based on the user-provided Mochy Music 8.4.1 source archive. The first-launch Welcome screen uses the original Mochy welcome artwork layers and a desktop-wide adaptation of the original layout.

## What is included in Phase 1

- Original-style first-launch Welcome screen: dot grid, 20-language outlined welcome rows, original character artwork holding the Mochy phone, headline and tap-to-continue interaction.
- Frameless desktop window with native minimize, maximize and close controls.
- Main desktop shell with Home, Search, Library, Playlists, Downloads, Artists, Albums and Settings navigation.
- Persistent mini-player layout and full-player screen scaffold.
- Dark and light theme foundations, remembered between launches.
- Ctrl+K search shortcut and Escape to close the full player.
- Native Windows folder picker wired into the Library page as a foundation for local scanning.

## Not implemented yet

Phase 1 is the interface and desktop-window foundation, not a completed music player. Audio playback, local library indexing, online music search/streaming, playlists and queue persistence, lyrics, downloads, equalizer/audio effects, provider sign-in, Discord/Last.fm and other advanced integrations are future work. The UI labels these unfinished areas rather than pretending that they already work.

## Run on Windows

1. Install Node.js 22 or newer (Node.js 24 LTS is a good choice).
2. Extract this folder.
3. Open PowerShell in this folder and run:

   ```powershell
   npm install
   npm start
   ```

4. To create the Windows installer:

   ```powershell
   npm run dist:win
   ```

5. The installer will be created inside `release/` as `Mochy-Desktop-Setup-0.1.0.exe`.

To create a portable executable instead:

```powershell
npm run dist:portable
```

## Run the UI in a browser (optional)

Open `src/index.html` in a browser. The first-launch Welcome screen will be shown unless it has already been dismissed in that browser profile. Add `?welcome=1` to force the Welcome screen again. Native window controls and the Windows folder picker are available only in the Electron desktop app.

## Source and license

See [UPSTREAM.md](./UPSTREAM.md) for the Mochy Music 8.4.1 source locations used for the Welcome screen and [LICENSE](./LICENSE) for the included GPL-3.0 license text. Keep source attribution and applicable GPL notices with redistributions.


## Build both Windows EXEs on GitHub Actions

This repository includes `.github/workflows/build-windows.yml`. After pushing the project to the `main` or `master` branch, GitHub Actions builds both the NSIS installer and portable executable on a Windows runner. You can also start a build manually from **Actions → Build Mochy Desktop for Windows → Run workflow**.

When the workflow succeeds, open its run page and download the `Mochy-Desktop-Windows-x64` artifact. It contains both `.exe` files. The artifact is retained by GitHub Actions for 30 days.
