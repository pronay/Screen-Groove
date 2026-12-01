# Screen Groove — Club, House Party & Home Room Lights

Turn any phone, laptop, TV, or club screen into a GPU-powered, beat-reactive lighting rig synced to Spotify and multi-device party rooms.

## Features

- **6 WebGL2 Club & Festival Visual Modes:**
  - **Lasers:** Volumetric stage haze, aerial RGB laser fans, horizontal laser sweeps, and buildup cages that burst wide on drops.
  - **Matrix:** Resolume-style pixel-mapped LED matrix wall, snare strobe bar chases, and audience blinders.
  - **Tunnel:** 3D raymarched geometric neon tunnel with bass zoom and chromatic RGB split on drops.
  - **Monolith:** Stark brutalist industrial light pillars with high-contrast tension builds and color floods.
  - **Arena:** Sweeping moving-head spot cones and truss blinder banks.
  - **Aurora:** Fluid domain-warped lounge plasma wash for relaxed home listening.
- **Musical Structure Detection:** Separates kicks, snares/claps, rising **Buildups**, and explosive **Drop** impacts in real time from your microphone.
- **3 One-Tap Vibe Profiles:** `Home Lounge`, `House Party`, and `Club / DJ` presets.
- **DJ / Host Stage Typography:** Display your DJ name, Host name, venue tag, and custom shoutout message (`Center Stage`, `Top Banner`, `Lower Third`, or `Auto Rotate`) with `Steady Glow`, `Beat Pulse`, or `Interval & Drop Reveal` animations.
- **Serverless Multi-Device Party Sync (WebRTC + QR Code):** Host starts a room and shows a scannable QR code; guest phones & TVs scan to sync lights with zero local microphone needed and optional spatial roles (`Full Sync`, `Left`, `Right`, `Fixture Chase`).
- **Spotify Free Color Sync:** Automatic track + album color sync via **Last.fm** scrobbling, or instant **Spotify Share Link / Song Search**.

## Run Locally

```bash
npm install
npm run dev
```

For mobile microphone access on local Wi-Fi (HTTPS required by phone browsers):

```bash
npm run dev:https
```

## Live Hosting (GitHub Pages)

Push to `main` to trigger `.github/workflows/deploy.yml` and publish to GitHub Pages over HTTPS.
