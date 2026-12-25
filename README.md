# Abyssal Rig: Bathyscaphe Descent

Flagship **Android Portrait (9:16–9:20) Deep-Sea Diving, Mining & Risk-Reward Extraction Roguelite**, engineered to **F7 Developer Global Standards** and ready for **Google Play release (Signed APK + AAB)**.

---

## Core Highlights

- **Custom 3D PBR & Dynamic Normal-Mapped WebGL2 Pipeline:** All 5 Bathyscaphe hulls, modular helper drones, 5 geological rock strata, 7 mineral geodes, sunken riveted steel freighter hulls, moored naval mines, autonomous defense turrets, and 5 colossal mechanical stratum bosses are modeled and baked in **Blender 5.3** with **Albedo, Tangent-Space Normal Maps, and Ambient Occlusion / Metallic / Gloss Masks** so twin volumetric halogen headlamps sweep across rock faces with real-time dynamic bump shading at 60 FPS.
- **Zero Generic GUI — Baked Marine Instrumentation Console & 16 Custom 3D GUI Icons:**
  - **Circular Machined Brass Analog Gauges** with live SVG needles, convex glass reflections, and warning amber bulbs for Depth/Pressure, Hull Seal, and Oxygen/Battery.
  - **Pressurized Glass Cargo Hopper** physically stacking baked 3D ore chunks as you excavate.
  - **Waterproof 3D Marine Toggle Switches**, **Knurled Brass Rotary Controls**, and **16 custom Blender-baked 3D metallic GUI icons** across every console tab, trigger button, and currency bar.
- **4-Act Animated Cinematic Intro with English Voice-Over:** Studio-mastered English neural narration (`vo_scene1–4.mp3` + live tactical cockpit callouts `vo_launch`, `vo_boss_alert`, `vo_crush_warning`, `vo_extract`) with synchronized Ken-Burns camera acts, crisp English subtitles, and zero musical instruments.
- **210 Unique Submersible Modules & Engineering Relics across 7 Categories:**
  - Rotary & Sonic Drill Heads (`32`), Hull Plating & Pressure Seals (`30`), Hydro-Thrusters & Ballast Valves (`26`), Sonar & Headlamp Optics (`28`), Defense Harpoons & Shock-Torpedoes (`38`), Cargo Cranes & Drone Helpers (`24`), and Sunken Engineering Relics (`32`).
  - **7 Deep Synergy Sets (`2 / 4 / 6` thresholds):** `Hydro-Pressure`, `Sonic-Pulse`, `Thermal-Vent`, `Heavy-Drill`, `Ballast-Drift`, `Voltaic-Arc`, `Salvage-Magnet`.
- **True Hydrostatic Pressure, Buoyancy & Cargo Mass Physics:** Descending across 5 Oceanic Strata (`Sunlit Reef Shelf 0–300m` → `Twilight Basalt 300–800m` → `Sunken Freighter Graveyard 800–1500m` → `Thermal Vent Chasm 1500–2500m` → `Hadal Trench 2500m+`) increases crush-pressure and darkens water while mined ore mass physically drags down ascent speed and battery power.
- **Full Replayability & Meta-Progression:** 5 unlockable Bathyscaphe hulls, 6 permanent Surface Barge Drydock upgrades, permanent winch checkpoints, Depth Pressure Challenges (**Ascension 1–15**), **Daily Trench Seed**, **Endless Hadal Dive**, Achievements, 7-Day Daily Grants, and passive **Offline Automated Surface Salvage Winch** earnings.
- **Strict Pure-Engineering & Zero-Music Foley Audio:** 100% submersible engineering, ocean geology, sunken hulls, and mechanical defenses — zero living creatures/faces, zero magic/mythology, zero gambling/gacha, and **zero musical instruments or BGM**. All audio is procedural Web Audio underwater foley (surface wave wash, deep-water rumble, non-musical acoustic sonar pings, rock-drilling crunch, bubble pops, crystal clinks, and pressure hull creaks).

---

## F7 Developer Standards & Google Play Readiness

- **Dual Sequential Splash Screens:**
  1. Custom *Abyssal Rig: Bathyscaphe Descent* visual splash with pressure calibration boot meter.
  2. Official **F7 Developer** silent portrait brand splash (`f7_splash_portrait_silent.mp4` / `.webm` + final-frame fallback).
- **UI/UX & Typography:** Default **English**, Default **Light Mode** (sunlit marine-white fiberglass & turquoise optics) with **Dark Mode** (night bridge console) toggle, justified narrative typography (`text-align: justify`), and full Android Edge-to-Edge **Safe-Area Insets**.
- **Monetization (`F7MonetizationPlugin.java`):**
  - Centralized AdMob Test/Production config (`src/native/f7Bridge.ts` & `android/app/src/main/AndroidManifest.xml`).
  - Policy-compliant Safe-Area Banner (Barge/Menus only; hidden during live dive and removed permanently by IAP), natural-break Interstitial with 90s cooldown, and 100% opt-in Rewarded Ads (`2x Offline Winch`, `2x Daily Grant`, `Emergency O2 & Hull Seal`, `Bonus Blueprint Module`).
  - **Google Play Billing 7.1.1 Non-Consumable IAP:** `abyssal_rig_remove_ads` (**USD 4.99**) with automatic acknowledgement and **Restore Purchases**.
  - **Google Play In-App Review 2.0.2** & **Native Android Share Sheet**.

---

## Build & Development

```bash
# Install dependencies
npm install

# Run unit & compliance tests (210-item catalog, synergies, deterministic daily seeds, save system)
npm test

# Build web bundle & sync Android native assets
npm run build
npm run cap:sync

# Compile Release APK & Google Play AAB (Windows PowerShell)
cd android
.\gradlew.bat assembleRelease bundleRelease
```

### Switching AdMob to Production Before Play Console Upload
1. Update `android/app/src/main/AndroidManifest.xml` (`com.google.android.gms.ads.APPLICATION_ID`).
2. Update `PROD_IDS` and set `USE_PRODUCTION_IDS: true` in `src/native/f7Bridge.ts`.
3. Create non-consumable in-app product `abyssal_rig_remove_ads` priced at **USD 4.99** in Google Play Console.
4. Provide your production signing keystore via `android/keystore.properties` (gitignored).
