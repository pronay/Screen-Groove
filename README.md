# Screen Groove — Spotify & Beat-Reactive Room Lights

A pure-browser web app that turns your phone, tablet, laptop, or TV screen into a live beat-reactive ambient room light show synced to your Spotify music.

## Features

- **5 Room Lighting Modes:** `Aurora` (ambient room wash), `Zones` (4-corner smart light zones), `Halo` (64-band circular spectrum + beat shockwaves), `Pulse` (rhythmic stage beams), and `Lava` (fluid aurora curtains).
- **Live Microphone Beat Engine:** Listens to music from your phone or room speakers with voice filters bypassed (`echoCancellation: false`), configurable **Silence / Noise Gate**, **Auto-Gain Leveling**, 64-band spectrum analysis, and real-time BPM detection.
- **Spotify Free Color Sync (Zero Backend):**
  1. **Automatic Sync via Last.fm (`Connect → Spotify Free`):** Link your Spotify account in Last.fm (`Settings → Applications → Spotify Scrobbling`) and enter your Last.fm username + free API key to automatically pull your playing song and extract its album cover colors.
  2. **Spotify Share Link / Song Search (`Connect → Link / Search`):** Paste any Spotify share link (`open.spotify.com/...`) or search any song to extract its album cover palette immediately.
- **Room Light Controls:** Tap anywhere to hide/show the UI (`H` on desktop), **Keep Awake** (Screen Wake Lock), **Gentle Mode** (limits rapid flashes), **Lock Current Colors**, and **Fullscreen**.

## Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173` on your PC.

### Running Microphone Mode on Your Phone
Mobile browsers require **HTTPS** to grant microphone access. Run the HTTPS dev server on your PC and open the `https://<your-pc-ip>:5173` URL shown in the terminal on your phone:

```bash
npm run dev:https
```

Or build the static `dist/` folder and deploy to any HTTPS static host (Vercel, Netlify, Cloudflare Pages, or GitHub Pages):

```bash
npm run build
```
