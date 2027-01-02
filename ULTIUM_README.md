# Ultium Craft — Script API Guide (v1.7.3)

The **Behavior Pack** and **Resource Pack** live inside `Chest-UI-main/Chest-UI-main/BP/` and `Chest-UI-main/Chest-UI-main/RP/`.

Targets **stable `@minecraft/server` `2.1.0`** + **`@minecraft/server-ui` `1.3.0`** (with `ChestFormData`).

## Slash Commands
| Command | Description |
|---|---|
| `/ultium:stats [player]` | Opens the 54-slot Stats UI for yourself or an online player. |
| `/ultium:vault [owner] [code]` | Multi-page personal vault with chunked storage, `Buy Next Page`, `Visit Vault`, and per-page privacy settings (`Private` / `Selected Players` / `Code Access`). |
| `/ultium:admin` | Admin-only hub (`role:Admin` or `role:Owner`): Economy Manager, Roles Manager, Auction Manager, Vault Inspector, Server Settings. |
| `/ultium:combiner` | Opens the 27-slot zero-button Potion Combiner Chest UI (also opened by interacting with a placed `ultium:potion_combiner` block). |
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
| *(default)* | **`16×16`** | `16` | Interactive slots (Fuel `4`, Potion A `11`, Potion B `15`) |

## Potion Combiner (`ultium:potion_combiner`)

### 27-Slot Zero-Button Layout (`new ChestFormData('27')`)
- **Slot `4` (Top Middle):** **Fuel** — empty shows `§o§v` `ultium_combiner_fuel_gauge` (`48×48`, tap to open fuel picker); filled shows loaded fuel item (`layer: 16`, tap to take back).
- **Slots `9` & `17`:** `§o§s` `ultium_combiner_pillar` (`24×72`, `layer: 11`, hover suppressed) — left/right side trim pipes.
- **Slot `11` (Left Middle):** **Potion A** — tap to open potion picker or take back loaded potion (`layer: 16`).
- **Slot `12` (Left → Middle):** `§o§v` `ultium_combiner_arrow_r` → 4-frame progress bar `ultium_combiner_progress_r_{25,50,75,100}` (`48×48`, `layer: 12`).
- **Slot `13` (Middle Middle):** `§o§x` `ultium_combiner_core` (`64×64`, `layer: 14`) → replaced with `§o§v` `ultium:combined_potion` (`48×48`, `layer: 12`) at 100%. Tap to claim straight into inventory.
- **Slot `14` (Right → Middle):** `§o§v` `ultium_combiner_arrow_l` → 4-frame progress bar `ultium_combiner_progress_l_{25,50,75,100}` (`48×48`, `layer: 12`).
- **Slot `15` (Right Middle):** **Potion B** — tap to open potion picker or take back loaded potion (`layer: 16`).
- **Slot `22` (Bottom Middle):** `§o§p` `ultium_combiner_bg_top` (`164×56`, `layer: 8`, hover suppressed) — full-width machine backdrop plate.
- **No bottom buttons:** All bottom control buttons (`Load Fuel`, `Load Potion A`, `Load Potion B`, `Exit`, `Fuel Tiers Help`) are removed; close with the chest UI's built-in `X` button.

### Fuel Tiers
- **Tier 1 (Basic):** `minecraft:coal`, `minecraft:charcoal`, `minecraft:blaze_powder`
- **Tier 2 (Strong):** `minecraft:magma_cream`, `minecraft:ghast_tear`, `minecraft:lava_bucket`
- **Tier 3 (Master):** `minecraft:dragon_breath`, `minecraft:echo_shard`, `minecraft:nether_star`

### Asset Drop-In Paths (Unchanged from v1.7.2)
No PNG dimensions changed in v1.7.3 — reuse `ultium_v1_7_2_assets.zip` or run `scripts_tools/generate_v1_7_assets.py`:
- **`Chest-UI-main/Chest-UI-main/RP/textures/items/`** (20 UI PNGs)
- **`Chest-UI-main/Chest-UI-main/RP/textures/blocks/`** (3 block PNGs, `16×16`)
