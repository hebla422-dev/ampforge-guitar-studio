# REA Architectural Analysis Report (Clean-Room Specification)

This application (**AmpForge Guitar Studio**) is a 100% clean-room Web Audio + Capacitor Android Studio DAW designed after lawful static architectural analysis using **REA (`rea-agents@7.0.0`, `morluto/rea`)** on the user-supplied target artifact and public web bundle.

## REA Evidence Records
- **APK Archive Inspection (`inspect-artifact`)**:
  - Subject: `com.bandlab.bandlab.apk` (from `com.bandlab.bandlab_11.37.1.xapk`)
  - SHA-256: `500f3444998166b3646293a271eac978ea3781d0ce9ca3780cc3077351a31bec`
  - Evidence ID: `ev_02dc6d023702b703a01644802d96521fd777995f2cca9545d6448495b3b19925`
- **Native Audio Engine Inspection (`inspect-native-exports` & `inspect-elf-dependencies`)**:
  - Subject: `libbandlab_audio_engine.so` (10.9 MB ARM ELF, 6,009 exported symbols)
  - SHA-256: `48605fa472343cc0b533a715594c293d73fb3b66454b5e8c686ad20eb2a6f7de`
  - Evidence IDs:
    - `ev_58453dd724941f4861a95aa08bedfa8ae87051800410657e5281e902aa2bf3b2` (exports)
    - `ev_3f38d5d583110276265943ef0db3fd58bb348022836aa21f21bdcd3124994097` (dependencies)

## Architectural Findings Mapped Clean-Room
1. **Multi-Stage Guitar Amp Architecture (`GainStage` + `ToneStack`)**: 28 distinct amp voicings implemented clean-room with 4x-oversampled multi-stage triode waveshaping (`WaveShaperNode`), pre-tube EQ, sag compression, and 3-band tone stack + presence.
2. **Cabinet + Microphone + Mic Position Convolver Architecture**: 16 cabinets x 5 studio mics x 3 mic positions implemented clean-room via mathematical Impulse Response synthesis (`src/audio/irSynth.ts`) fed into Web Audio `ConvolverNode`. Zero proprietary IR audio files copied.
3. **16-Slot Modular FX Pedalboard**: 46 interactive processors across 9 categories, slot reordering, per-pedal bypass, 18 factory guitar/bass rig presets, and custom JSON preset persistence.
4. **Studio DAW + Chromatic Tuner + FLAC File Support**: Multi-track mixer, timeline waveforms, live Hi-Z mic/guitar monitoring, live recording, chromatic YIN pitch tuner, Karplus-Strong guitar DI audition synth, native `.flac`/`.wav`/`.mp3`/`.m4a`/`.ogg` upload & playback, and OfflineAudioContext 16-bit Stereo WAV mixdown export.

## Clean-Room Notice
No proprietary source code, binaries (`.so`/`.wasm`), copyrighted impulse response `.flac` audio files, or proprietary visual artwork from BandLab were copied or included in this repository.
