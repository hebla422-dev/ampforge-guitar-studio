# AmpForge Guitar Studio

A full-featured, **Android 9+ compatible** Guitar Amp Simulator, 16-Slot FX Pedalboard, and Multi-Track Audio Studio DAW with **native `.flac` / `.wav` / `.mp3` upload & processing**.

Built clean-room in React, TypeScript, Web Audio API, and Capacitor Android after static architectural analysis using [`morluto/rea`](https://github.com/morluto/rea).

## Highlights

- **28 Guitar & Bass Tube Amp Models** (American Twin '65, Tweed Bass 410, Jazz Stereo 120, SVT Axis Bass, Caliber 50 Clean/Lead, Dual Recto Ch.1/2/3, Boutique XTC Ch.1/2/3 modes, SLO-88 Ch.A/B/C, Brit AC-30, Plexi JTM-45, Brit Stack 800, Brit Dual 900 A/B, Brit Custom Hi-100, Brit Citrus Classic & Graphic 120, Modern 5150 High-Gain)
- **16 Speaker Cabinets x 5 Studio Mics x 3 Mic Positions** (`On-Axis`, `Off-Axis`, `Far`) using clean-room synthesized Impulse Responses (`ConvolverNode`)
- **46 Guitar Stompboxes & Studio FX** across 9 categories (Amps, Cabinets, Distortion/OD/Fuzz, Dynamics/Gate, EQ/Wah, Modulation, Delay, Reverb, Pitch/Utility) — up to **16 FX slots per track**
- **Upload Your Own `.flac` Music & Audio Files**: Load `.flac`, `.wav`, `.mp3`, `.m4a`, `.ogg` directly onto any Guitar FX track (re-amp / run through all 28 amps & 46 pedals!) or import as a backing track
- **Android 9 (API 28) Ready**:
  - Compiled for `chrome74` / ES2019 compatibility
  - Capacitor Android build targets `minSdkVersion = 24` (Android 7–15+, including Android 9 Pie)
  - Auto-configured `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `READ_EXTERNAL_STORAGE`, `READ_MEDIA_AUDIO`, and WebView audio capture permissions
  - Automatic GitHub Actions APK build (`.github/workflows/build-android-apk.yml`) attaches `AmpForge-Guitar-Studio-android9plus.apk` to Releases & Artifacts
- **Chromatic YIN Guitar Tuner, Built-in Guitar DI Riff Player & 6-String Fretboard, Live Recording, Metronome, 18 Factory Presets + Custom Save/Export, and 16-bit Stereo WAV Export**

## Development

```bash
pnpm install
pnpm dev
```

## Build Web & Standalone Offline App

```bash
pnpm build
pnpm build:standalone
```
