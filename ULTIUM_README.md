# Ultium Craft — Script API Guide

The **Behavior Pack** and **Resource Pack** live inside `Chest-UI-main/Chest-UI-main/BP/` and `Chest-UI-main/Chest-UI-main/RP/`.

## Files Added / Updated
- `Chest-UI-main/Chest-UI-main/BP/scripts/index.js` — entry point wiring all Ultium Craft modules.
- `Chest-UI-main/Chest-UI-main/BP/scripts/ultium/roles.js` — reads all `role:*` player tags (`role:Owner`, `role:Admin`, `role:Mod`, `role:Builder`, `role:VIP`, etc.) and renders every role before the player's name in chat (safe-guarded around `world.beforeEvents.chatSend`).
- `Chest-UI-main/Chest-UI-main/BP/scripts/ultium/data.js` — Dynamic Properties storage for player stats (`money`, `shards`, `emc`, `playtime`, `afkTime`, `kills`, `deaths`, `auctionsSold`, `auctionsBought`) and chunked world Dynamic Properties for auctions, plus the 1-second loop (hourly Shard payout every `3600s`, **ticks during `/afk`**), `/sell` starter price table, and `countMaterial` / `removeMaterial` / `giveMaterial` helpers.
- `Chest-UI-main/Chest-UI-main/BP/scripts/ultium/commands.js` — command handlers for `/afk`, `/pay`, `/sell`, `/auction`, and `/stats`, supporting `customCommandRegistry` (Bedrock 2.x+) and the `!` chat-command fallback (Bedrock 1.18.0).
- `Chest-UI-main/Chest-UI-main/BP/scripts/ultium/uis.js` — 54-slot Chest UIs using `ChestFormData` from `../extensions/forms.js` matching `Layout.txt`.

> Existing Chest-UI files (`extensions/*` and `RP/*`) were left untouched.

## Commands

| Command | Fallback (`1.18.0`) | Behavior |
|---|---|---|
| `/sell` | `!sell` | Opens the 54-slot Sell UI (no `hand`/`all` subcommands). |
| `/auction` | `!auction` / `!ah` | Opens the 54-slot Auction House UI. |
| `/stats [player]` | `!stats [player]` | Opens the 54-slot Stats UI for yourself or an online player. |
| `/afk <AMOUNT><S\|M\|H>` | `!afk <AMOUNT><S\|M\|H>` | **Command-only (no UI).** Duration required, no max limit. Adds `afk` tag / `[AFK]` prefix, keeps hourly Shards ticking, auto-exits when expired. |
| `/pay <TARGET> <AMOUNT> <money\|shards>` | `!pay <TARGET> <AMOUNT> <money\|shards>` | **Command-only (no UI).** Transfers `money` or `shards` between online players. |

## Chest UI Slot Layouts (`54`-slot)

### `/sell`
- **0–35, 36–41, 45–50:** Open item queue slots (tap to add from inventory / remove).
- **42–44, 51:** `B1` blank filler.
- **52:** `E1` Exit.
- **53:** `C1` Confirm Sell (removes items from inventory and pays Money).

### `/auction`
- **0–35:** Active auction listings (paginated; tap to inspect full price breakdown & buy, or cancel your own listing).
- **36–44:** `B1` blank separator row.
- **45:** `N1` Previous Page.
- **46:** `E1` Exit.
- **47–49:** `B1` blank.
- **50:** `SL1` Sell slot (pick item stack from inventory).
- **51:** `S1` Set Price (opens the **Set Price sub-UI**).
- **52:** `C2` Confirm Listing (requires item in `SL1` and at least one price entry in `S1`).
- **53:** `N2` Next Page.

### Set Price sub-UI (opened from `S1`)
- **0–35:** Stacked price entries — simultaneously combine Money, Shards, EMC, and any number of vanilla or modded material IDs with independent quantities (e.g., `$30,000` + `20,000 minecraft:gray_concrete` + `64 minecraft:diamond`). Tap any entry to edit or remove.
- **36–44:** `B1` blank separator row.
- **45–47:** Add/Set Money, Shards, EMC.
- **48:** Add Material (`ModalFormData` for item ID + quantity).
- **49:** Quick-Pick Material from inventory.
- **52:** Clear Price.
- **53:** Back / Save to `/auction`.

### `/stats [player]`
- **13:** `P1` Player skull with target username and roles.
- **19–25 (`ST1`–`ST7`):** Money, Shards (with next payout timer), EMC, Playtime, AFK Time, Kills/Deaths, Auctions Sold/Bought + Roles.
- **40:** `E1` Exit.

## Manifest & Manual Notes
- `Chest-UI-main/Chest-UI-main/BP/manifest.json` currently targets **`@minecraft/server` `1.18.0`** and **`@minecraft/server-ui` `1.3.0`** (`min_engine_version: [1, 21, 0]`).
  - Because `customCommandRegistry` requires `@minecraft/server` `2.0.0+`, native `/...` slash commands are safely guarded and the `!` chat-command fallback works immediately on `1.18.0`.
  - If you upgrade `manifest.json` to `@minecraft/server` `2.x`, native commands (`ultium:sell`, `ultium:auction`, `ultium:stats`, `ultium:afk`, `ultium:pay`) will register automatically on startup.
- `Chest-UI-main/Chest-UI-main/RP/ui/_global_variables.json` already has **`"$disable_54_slots_layout": false`**, so no RP change is required.
- When importing into Minecraft, copy/zip `Chest-UI-main/Chest-UI-main/BP` and `Chest-UI-main/Chest-UI-main/RP` separately as your behavior pack and resource pack.
