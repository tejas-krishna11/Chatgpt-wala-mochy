# Upstream attribution and porting notes

This Phase 1 desktop shell is based on the user-provided Mochy Music 8.4.1 source archive.

- Upstream project: https://github.com/realidkroo/mochy-music
- Referenced release/tag: `mochy-8.4.1`
- Welcome screen source: `app/src/main/kotlin/com/mochyy/mochymusic/ui/screens/setup/WelcomeStep.kt`
- Welcome artwork/layout source: `app/src/main/kotlin/com/mochyy/mochymusic/ui/screens/setup/welcome/WelcomeGirl.kt`, `WelcomeBackdrop.kt`, and `GirlRig.kt`
- Reused welcome artwork: `app/src/main/res/drawable-nodpi/onboarding_girl_*.webp`
- License: see the included `LICENSE` file (GPL-3.0).

The Welcome screen in this project is a desktop adaptation of the upstream composition. The girl artwork layers are kept from the provided source archive. Desktop-specific layout, window chrome, navigation, and the Phase 1 application shell are new work. Playback, streaming providers, synchronized lyrics, audio effects, and the remaining feature set are not implemented in Phase 1 yet.
