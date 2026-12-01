---
name: pricing-and-checkout
description: >-
  Official SilphScope PvP 4-tier membership pricing, Alumni and Day 15+ First-Season Promo rules,
  live Stripe Payment Links, Buy Me a Coffee links, and Cloudflare Worker checkout/auth/vault API
  endpoints. Use when modifying pricing, membership tiers, checkout links, Stripe/BMC webhooks,
  MarketingWebsite.tsx tier cards, or license verification.
---

# SilphScope PvP — Pricing, Checkout Links & API Reference

> **Single Source of Truth**: Use the exact finalized pricing, Stripe Payment Links, Buy Me a Coffee URLs, and Cloudflare Worker API endpoints below across the Android app, SilphScope Companion (`/?view=teams`), Marketing Website (`src/components/MarketingWebsite.tsx`), and Cloudflare Worker (`cloudflare/telemetry-worker/worker.mjs`).

## 1. 4-Tier Membership Structure & Feature Matrix

| Feature / Capability | 🆓 Free Community (`$0`) | 🏅 Lifetime Supporter (`$2` One-Time or Alumni*) | 🏆 Legend Pro (`$3/mo` or `$6/Season`**) | 👑 VIP / Coach (`$5/mo` or `$10/Season`**) |
| :--- | :---: | :---: | :---: | :---: |
| **Price & Billing** | **$0 Forever** | **$2 One-Time** *(or Free forever after any Pro/VIP sub)* | **$3/mo** or **$3 First-Season Intro** / **$6 per 90d GBL Season** (`$2/mo` eff.) | **$5/mo** or **$5 First-Season Intro** / **$10 per 90d GBL Season** (`$3.33/mo` eff.) |
| **3-Tier HUD Damage Coaching Progression** | **Tier 1 `Full %` opt-in up to 1 Set/Day (5 Battles)** -> turns off back to unlimited `● Dots` & `Counts Only` until re-enabled next day | **Unlimited `Full %`** + `● Dots` + `Counts Only` | **Unlimited All 3 Tiers** | **Unlimited All 3 Tiers** |
| **1:1 Leak-Turn & CMP Mini-Wave Rail** | **Lead Matchup Only** | **All Matchups** (Lead + Swaps + Closers) | **All Matchups** | **All Matchups** |
| **Pre-Battle Common Leads Card** *(fades at `3-2-1`)* | **5/Day Reference-Only** *(count & cadence, no verdicts/plans)* | **Unlimited + `WIN/NEU/BAD` + `0S/1S` Plans + Reminders** | **All Supporter Perks + Next-Set Playbook Cue + Coach Note** | **All Legend Pro Perks** |
| **Core Live HUD, 9-Shield Matrix & Haptics** | ✅ **100% Free** *(Hands-Free Auto DVR + Stealth Mode)* | ✅ **100% Free** | ✅ **100% Free** | ✅ **100% Free** |
| **🛡️ Shield Call Card & 🎯 2-Line Pacing / Backline Strip** | — | ✅ **Unlocked Forever** *(Full & Compact HUD)* | ✅ **Unlocked Forever** | ✅ **Unlocked Forever** |
| **Battle Log History & Multi-Device Cloudflare D1 Sync** | Current Season (+14d) + **Free GOBattleLog Export** | **Unlimited Lifetime Logs** | **Unlimited Lifetime Logs** | **Unlimited Lifetime Logs** |
| **Local On-Device DVR Ring Buffer & Framerate** | **5 Local (+2 ⭐ Pins)** • `15 FPS` | **25 Local (+5 ⭐ Pins)** • `15 FPS` | **50 Local (+10 ⭐ Pins)** • `15 FPS` | **25–200 Local Slider (+25 ⭐ Pins)** • **🎥 `30 FPS` Smooth** |
| **🃏 1-Tap Team Cards (`?team=`) & 🏆 GBL Wrapped PNGs** | ✅ **100% Free** *(Team Cards + Current-Season Wrapped)* | ✅ **All Free + Past-Season Wrapped Archive** | ✅ **All Supporter Perks** | ✅ **All Supporter Perks** |
| **🎬 9:16 Highlight Clip Exporter (`720×1280`)** | — *(Featured `@Featured` demo replays unlocked)* | ✅ **Full Auto-Clutch Trim, Synced HUD & IGN Blur** (`15 FPS`) | ✅ **Full Cloud + Local Clip Studio** (`15 FPS`) | ✅ **Native `30 FPS` 9:16 Shorts / Reels Clips** |
| **Cloud R2 Video & Frame Trace Vault** | — | Keeps Pinned 365d | **50 Rolling (30d) + 10 Pinned (365d) • 2 GB** | **150 Rolling (365d) + 25 Pinned (365d) • 4 GB** |
| **Anti-Meta Team Generator & All-Time Recency Meta** | GL & ML (`1/arch`: 🏆 Best, Std Moves) | Core 3 (`GL/UL/ML` • `2/arch`: 🏆 Best + 🛡️ Bulk, Std Moves) | **All Cups + 5 Curated Playstyle Slots / Arch (15 teams: Best + Beatdown + Pace + Bulk + 🌶️ Spice) + ⚡ Alt Movesets + 🔥 24h/72h Micro-Meta Radar, 🌱 Season Transition Triage, 😈 Nemesis Adapter, 🧩 Top-10 Core Completer & 📦 Archived Teams** | **All Cups + 5 Curated Playstyle Slots / Arch (15 teams: Best + Beatdown + Pace + Bulk + 🌶️ Spice) + ⚡ Alt Movesets + 🔥 24h/72h Micro-Meta Radar, 🌱 Season Transition Triage, 😈 Nemesis Adapter, 🧩 Top-10 Core Completer & 📦 Archived Teams + Priority** |
| **⏱️ Optimal Fast-Move Timing Grade (`S–D`) & Leaks** | Teaser (`🔒 Timing: -XT Leaked`) | ✅ **Full Grade (`S–D`) + Per-Throw Leaks Forever** | ✅ **Full Grade (`S–D`) + Per-Throw Leaks** | ✅ **Full Grade + 5-Battle Set Breakdowns** |
| **📈 3-Line Win-Prob Curves, What-If & Playbooks** | **🎁 1st Meaningful Battle/Day Deep Dive** *(Full Curves + What-If)* | **Top-1 Turning Point + Bullets Forever** *(no What-If)* | ✅ **Full Curves, All Turning Points, 🔀 What-If, Auto Strategy Playbook (weighted toward latest 25 battles) & 📝 Coach Notes** | ✅ **All Pro Tools + 🎓 5-Battle Set Audits, `/watch/set` Reels & 14d `?reviewToken=` Coach Links** |

- **\*Alumni Rule (`everPaid`)**: Subscribing to **Legend Pro** or **VIP** even once sets `everPaid = true` on the trainer's license and permanently unlocks **🏅 Lifetime Supporter (Alumni)** benefits forever (`Unlimited Full %`, `All-Matchup Leak Mini-Wave`, `Unlimited Common Leads w/ WIN/BAD & 0S/1S plans`, `🛡️ Shield Call Card`, `🎯 Pace Line & 🔮 Backline Strip` across Full & Compact HUD, `S–D Timing Grades + Top-1 TP`, Lifetime Battle Logs, 25 Local DVR + 5 ⭐ Local Pins, Core 3 Open Leagues, and 365d Pinned Cloud retention) even if their seasonal pass later expires.
- **\*\*Day 15+ First-Season Intro Promo**: GBL seasons run 90 days starting `Dec 1`, `Mar 1`, `Jun 1`, and `Sep 1` at `21:00 UTC`. During the **first 14 days** of a season, a Season Pass is full price (`$6` Legend Pro / `$10` VIP). Starting on **Day 15+** of a season, first-time subscribers (`!introPromoAlreadyUsed`) unlock the **entire remainder of the current GBL season** at the 1-month rate (`$3` Legend Pro / `$5` VIP).
- **Internal Non-Paid Comp DVR Tier (`comp`, Admin-Only via `manage-keys.mjs`)**: Temporary 30-day complimentary DVR pass (`everPaid = false`) mintable via `node scripts/manage-keys.mjs create --tier comp [--local 25] [--cloud 15] [--days 30]`. Grants **Pro-level retroactive coaching & `/watch` permissions** (Full 3-Line Win-Prob Curves, All Turning Points, What-If, Auto Strategy Playbook, Custom Notes, `S–D` Timing Grades), `25` local DVR (`+5 ⭐`), `15` rolling Cloud R2 (`30d`, `525 MB` cap), and All Metas (`1/arch`, standard moves), while keeping Live HUD gated to Free tier (`🛡️ Shield Card`, `🎯 Pacing/Backline Strip`, Unlimited `Full %`, and `everPaid` remain locked; reverts cleanly to `free` on expiry).

## 2. Official Live Stripe Payment Links

Append `?client_reference_id=<urlEncodedTrainerScreenName>` to any Stripe URL when the user's Trainer Screen Name is known so the Stripe webhook (`POST /v1/webhooks/stripe`) automatically binds the license key to their handle:

- **🏅 Lifetime Supporter (`$2` One-Time)**: `https://buy.stripe.com/4gM3cwf3r8JG7XLamm1Jm07`
- **🏆 Legend Pro — 90-Day GBL Season Pass (`$6` / 3 months)**: `https://buy.stripe.com/8x2aEY8F33pma5TgKK1Jm08`
- **🏆 Legend Pro — Day 15+ First-Season Intro Promo (`$3` One-Time for Remainder of Season)**: `https://buy.stripe.com/14A4gAcVjf8491P8ee1Jm09`
- **🏆 Legend Pro — Monthly Pass (`$3` / month)**: `https://buy.stripe.com/4gM3cw7AZ0dab9XeCC1Jm0a`
- **👑 VIP / Coach — 90-Day GBL Season Pass (`$10` / 3 months)**: `https://buy.stripe.com/9B6fZi3kJ6By4Lzamm1Jm0b`
- **👑 VIP / Coach — Day 15+ First-Season Intro Promo (`$5` One-Time for Remainder of Season)**: `https://buy.stripe.com/4gM7sM5sR5xudi5amm1Jm0c`
- **👑 VIP / Coach — Monthly Pass (`$5` / month)**: `https://buy.stripe.com/28E00k2gFaRO5PD2TU1Jm0d`

## 3. Official Buy Me a Coffee Links (`$1` per PokéCoin)

- **Creator Page**: `https://buymeacoffee.com/silphscopepvp`
- **Memberships (`$3/mo` Legend Pro • `$5/mo` VIP / Coach)**: `https://buymeacoffee.com/silphscopepvp/membership`
- **Shop Extra `595787` — 🏅 Lifetime Supporter (`$2` One-Time)**: `https://buymeacoffee.com/silphscopepvp/e/595787`
- **Shop Extra `595788` — 🏆 Legend Pro 90-Day Season Pass (`$6`)**: `https://buymeacoffee.com/silphscopepvp/e/595788`
- **Shop Extra `595789` — 👑 VIP / Coach 90-Day Season Pass (`$10`)**: `https://buymeacoffee.com/silphscopepvp/e/595789`

## 4. Official Domain Architecture & API Endpoints (`silphscopepvp.com`)

- **Marketing Website, HUD Guide, Comparison Page & SilphScope Companion (`https://silphscopepvp.com` / `https://www.silphscopepvp.com`)**:
  - `/` (`?view=home`): `Duel Scope Midnight Black` (`duel_scope_midnight` default; `dialga_shiny_midnight` selectable) coaching-first marketing landing page highlighting 3-Tier Damage Progression (`Full % -> ● Dots -> Counts Only`), Pre-Battle Common Leads fading before `3-2-1`, Retroactive What-If & Timing Coaching, all-time recency-weighted ELO Anti-Meta, Free 1-Click GOBattleLog Export, and curated `@Featured` replays (`f_v840_ml_progression`, `f_v840_ml_whatif`, `f_v832_ul_overfarm`, `f_gl_debuff`, `f_ml_closer`).
  - `/?view=guide`: Visual Translucent HUD & Coaching Field Manual.
  - `/?view=compare`: Honest side-by-side comparison vs. PvPoke and GOBattleLog.
  - `/?view=teams`: **SilphScope Companion** (Custom Team Builder, Anti-Meta, Battle Log & GOBattleLog Export, Meta Checker, IV Lab w/ `📦 Built` integration, Math Validator, Browser Replay Coaching).
- **Instant 1-Click Android APK Download (`https://dl.silphscopepvp.com`)**: Automatically redirects (`302`) to the latest signed `.apk` asset on GitHub Releases.
- **Cloud DVR Replay Vault & Replay Theater (`https://dvr.silphscopepvp.com`)**:
  - `/vault` & `/u/:screenName`: Browser DVR Replay Vault defaulting to persistent `@Featured` (`replays/_featured/`) when opened without a user query; 1-click **`🌟 Promote to Featured`** admin action when signed in as `@sportsfan986`.
  - `/watch/:shareId?t=<seconds>` & `/watch/set/:setShareId`: Frame-synced H.264 video + translucent `overlay.html` HUD + interactive What-If replay theater.
- **Backend API, Auth, Sync & Webhooks (`https://api.silphscopepvp.com`)**:
  - **Pre-Checkout Unique Trainer ID Registration (`POST /v1/users/register-name`)**, **Dynamic Checkout Quote (`GET/POST /v1/users/checkout-quote`)**, **Stripe & BMC Webhooks**, **License & Tier Verification (`POST /v1/users/verify-key`)**, **Cloudflare D1 Vault Sync (`GET/POST/PUT /v1/sync/vault`)**, **3-Way Crowd ELO Meta & Latest Release (`GET /v1/meta/crowd-elo`, `GET /v1/version/latest`)**, and **Featured Replay Cloner/Unfeature (`POST /v1/replays/feature`, `GET /v1/replays/featured`)**.

## 5. Worker API Auth Checklist
- Verify keys with timing-safe HMAC/SHA256 comparisons (`timingSafeEqualStr` in `worker.mjs`).
- Bind issued license keys cleanly to `screenName` and return canonical `licenseInfo` payloads so Android (`MainActivity.kt` / `GitHubCloudSync.kt`) and Web (`App.tsx`) stay synchronized.
