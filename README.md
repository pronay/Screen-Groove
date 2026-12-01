# LuminaSync — Spotify & Beat-Reactive Room Lights

A **pure-browser web app** that turns your phone, tablet, laptop, or TV screen into a live beat-reactive ambient room light show synced to your music.

## Features

- **5 Room Lighting Modes:** `Aurora` (ambient room wash), `Zones` (4-corner smart light zones), `Halo` (64-band circular spectrum + beat shockwaves), `Pulse` (rhythmic stage beams), and `Lava` (fluid aurora curtains).
- **Real-Time Beat & Frequency Engine (Web Audio API):**
  - **Live Microphone:** Listens to music playing from your phone or room speakers with auto-gain leveling and voice-filter bypass (`echoCancellation: false`) so bass and drums stay punchy.
  - **PC Tab / System Audio:** Lossless digital capture on desktop Chrome/Edge.
  - **Built-in Demo Groove & Local Audio File:** Instant 118 BPM synth groove or drop in any MP3/WAV/OGG.
- **Spotify Free Sync Options (Zero Backend Needed):**
  1. **Spotify Free via Last.fm (Automatic):** Link your free Spotify account in Last.fm (`Settings -> Applications -> Spotify Scrobbling`) and enter your Last.fm username + free API key in **Connect → Spotify Free**. Automatically pulls your currently playing song and extracts its album cover colors.
  2. **Spotify Share Link / Song Search (Zero Accounts):** In Spotify on your phone, tap `Share → Copy Link` on any song/album/playlist and paste it into **Connect → Link / Search**, or search any track name directly.
  3. **Optional Spotify Direct OAuth (Premium Only):** PKCE OAuth login if you have a Spotify Premium developer app Client ID.
- **Pure Room Light Controls:** Tap anywhere to hide/show the UI, toggle **Keep Awake** (Screen Wake Lock), **Gentle Mode** (limits harsh flashes), **Fullscreen**, and **Tap Tempo**.

## Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173` on your PC.

### Opening Microphone Mode on Your Phone (Important)
Mobile browsers require **HTTPS** to access the microphone (`getUserMedia`). To test directly from your phone on the same Wi-Fi:

```bash
npm run dev:https
```

Then open the `https://<your-pc-ip>:5173` link shown in the terminal on your phone (accept the self-signed dev certificate warning once), or build and deploy the static `dist/` folder to any HTTPS static host (Vercel, Netlify, Cloudflare Pages, GitHub Pages):

```bash
npm run build
```
