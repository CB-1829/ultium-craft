# Ultium Craft — Script API Guide (v1.7.2)

The **Behavior Pack** and **Resource Pack** live inside `Chest-UI-main/Chest-UI-main/BP/` and `Chest-UI-main/Chest-UI-main/RP/`.

Targets **stable `@minecraft/server` `2.1.0`** + **`@minecraft/server-ui` `2.0.0`** (`min_engine_version: [1, 21, 100]`, zero Beta APIs, `cheatsRequired: false`).

## Commands

| Command | Description |
|---|---|
| `/ultium:sell` | Opens the 54-slot Sell UI (truly empty queue slots + dedicated `+ Add Item` button in slot 51). |
| `/ultium:auction` | Opens the 54-slot Auction House (alphabetically sorted, Search + quick filters, multi-item bundles, stacked Currency + Material pricing). |
| `/ultium:stats [player]` | Opens the 54-slot Stats UI for yourself or an online player. |
| `/ultium:vault [owner] [code]` | Multi-page personal vault with chunked storage, `Buy Next Page`, `Visit Vault`, and per-page privacy settings (`Private` / `Selected Players` / `Code Access`). |
| `/ultium:admin` | Admin-only hub (`role:Admin` or `role:Owner`): Economy Manager, Roles Manager, Auction Manager, Vault Inspector, Server Settings. |
| `/ultium:combiner` | Opens the 54-slot Potion Combiner Chest UI (also opened by interacting with a placed `ultium:potion_combiner` block). |
| `/ultium:afk <AMOUNT><S\|M\|H>` | **Command-only (no UI).** Required duration, no max limit. Shards keep ticking during AFK. |
| `/ultium:pay <TARGET> <AMOUNT> <money\|shards>` | **Command-only (no UI).** Transfers Money or Shards between online players. |

## Giant Unclipped UI Tiers (`RP/ui/chest_server_form.json`)

The vanilla chest background stays untouched. Giant unclipped UI items cover the gray slot lines around the Potion Combiner (`clips_children: false` on parent containers, `allow_clipping: false` on each image, `non_renderer_item` hidden for all markers):

| Marker | Size | Layer | Purpose |
|---|---|---|---|
| `§o§p` | **`164×56`** | `8` | Full 9×3 machine backdrop plate (hover tooltip & slot highlight suppressed) |
| `§o§w` | **`164×24`** | `10` | Full 9-slot wide horizontal banner/bar (hover suppressed) |
| `§o§s` | **`24×72`** | `11` | Vertical side trim pillar/pipe (hover suppressed) |
| `§o§v` | **`48×48`** | `12` | Oversized gauges, arrows, 4-frame progress bars, ready output |
| `§o§x` | **`64×64`** | `14` | Huge centerpiece crest & alchemy core |
| *(default)* | **`16×16`** | `16` | Interactive slots (Fuel `13`, Potion A `29`, Potion B `33`, bottom controls) |

## Potion Combiner (`ultium:potion_combiner`)

### 54-Slot Machine Layout
- **Slot 4:** `§o§p` `ultium_combiner_bg_top` (`164×56`, `layer: 8`) — covers rows 0–2
- **Slot 13:** **Fuel** (interactive, `layer: 16`)
- **Slots 18 & 26:** `§o§s` `ultium_combiner_pillar` (`24×72`, `layer: 11`) — side trim pipes
- **Slot 22:** `§o§v` `ultium_combiner_fuel_gauge` (`48×48`, `layer: 12`)
- **Slot 29:** **Potion A** (interactive, `layer: 16`)
- **Slots 30 & 32:** `§o§v` arrows → 4-frame progress bars (`25% / 50% / 75% / 100%`)
- **Slot 31:** `§o§x` `ultium_combiner_core` (`64×64`, `layer: 14`) → replaced with `§o§v` `ultium:combined_potion` (`48×48`, `layer: 12`) at 100%
- **Slot 33:** **Potion B** (interactive, `layer: 16`)
- **Slot 40:** `§o§p` `ultium_combiner_bg_mid` (`164×56`, `layer: 8`) — covers rows 3–5
- **Bottom Controls (`layer: 16`):** `45` Load Fuel, `47` Load Potion A, `49` Exit, `51` Load Potion B, `53` Fuel Tiers Help

### Asset Zip & Drop-In Paths (`ultium_v1_7_2_assets.zip`)
Run `scripts_tools/generate_v1_7_assets.py` or unzip `ultium_v1_7_2_assets.zip`:
- **`Chest-UI-main/Chest-UI-main/RP/textures/items/`** (20 UI PNGs):
  - `ultium_combiner_bg_top.png` (`164×56`), `ultium_combiner_bg_mid.png` (`164×56`)
  - `ultium_combiner_bar_bottom.png` (`164×24`), `ultium_combiner_pillar.png` (`24×72`)
  - `ultium_combiner_frame.png` (`64×64`), `ultium_combiner_core.png` (`64×64`), `ultium_combined_potion.png` (`64×64`)
  - `ultium_combiner_fuel_gauge.png` (`48×48`), `ultium_combiner_arrow_l.png` (`48×48`), `ultium_combiner_arrow_r.png` (`48×48`)
  - `ultium_combiner_progress_l_{25,50,75,100}.png` & `ultium_combiner_progress_r_{25,50,75,100}.png` (`48×48`)
  - `ultium_combiner_progress_l.png` & `ultium_combiner_progress_r.png` (`48×48`, aliases for 100%)
- **`Chest-UI-main/Chest-UI-main/RP/textures/blocks/`** (3 block PNGs, `16×16`):
  - `potion_combiner_top.png`, `potion_combiner_side.png`, `potion_combiner_front.png`
