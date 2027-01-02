# STACKMAN: CASH CHOMP

A high-speed, 500-race **3D WebGL + Rust/WebAssembly** neon highway runner and arcade game spanning 50 US states and 10 Mexican regions.

## Highlights
- **500 Races & 5 Dynamic Biomes:** Drive smoothly through *Neon City Dusk*, *Desert Canyon*, *Coastal Ocean*, *Pine Mountains*, and *Aurora Snow Peaks* across USA & Mexico tours.
- **Rust / WebAssembly Core (`rust-core`):** Compiled `wasm32-unknown-unknown` kernel powering swept anti-tunneling coin collection (up to 1,024 coins), player physics, highway traffic, and rival AI.
- **Fluid Arcade Movement:**
  - Smooth spring-damped 3-lane switching (1 lane per tap or swipe) with a **one-foot board-style lane slide** when running on foot.
  - **Mid-air fast-drop slam** (`Down` / `S` / Swipe Down) preserving forward momentum straight into a low roll/slide.
  - **10 Diverse Wall-Run Towers** (cyber glass, graffiti brick, canyon rock, neon billboard, crystal ice), **Subway-Surfers Metro Buses** to climb & hop between, **Rolling Highway Hills**, and **Open-Sky Tunnels**.
  - **Ground-Projected Direct Shadow-Copy Hologram** trailing in a short fading streak behind your character.
- **Avatar Creation Station:** 4 full 3D body types (**Classic**, **Bubble Man**, **Road-Sign Stickman**, **Cyber Mech**), 12 characters, custom suit & head colors, flaming hair, shades, traffic-sign surfboards, and twin gold **STACKMAN** + cash-stack chains.
- **K-Pop × Highway Classics Procedural Soundtrack:** 6 rotating 128 BPM interactive audio sections with stereo ping-pong delay, EQ, swing, K-Pop plucks/claps, and classic highway power-chord riffs.
- **Cash Chomp Arcade Mini-Game & Slow-Mo Replay Studio:** Built-in Pac-Man style arcade mode and instant highlight replays.

## Local Development
```bash
npm install
npm run dev
```

## Production Build
```bash
# Optional: recompile Rust WASM kernel
cd rust-core && cargo build --target wasm32-unknown-unknown --release && cp target/wasm32-unknown-unknown/release/stackman_core.wasm ../public/stackman_core.wasm && cd ..

npm run build
```
