# Ultium Craft — Script API Guide (v1.7.1)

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

## Potion Combiner (`ultium:potion_combiner`)

### Crafting Recipe (`BP/recipes/potion_combiner.json`)
```
[ ] [Copper Ingot] [ ]
[Amethyst] [Brewing Stand] [Amethyst]
[Obsidian] [Cauldron] [Obsidian]
```

### 54-Slot Cross / T-Layout
- **Slot 4:** Huge frame centerpiece (`§o§x` → **`64×64`**, `layer: 14`)
- **Slot 13 (Top Middle):** Fuel slot
- **Slot 22:** Oversized fuel gauge (`§o§v` → **`48×48`**, `layer: 12`)
- **Slot 29 (Left Middle):** Potion Input A
- **Slot 30:** Oversized right arrow / live progress bar (`§o§v` → **`48×48`**, `layer: 12`)
- **Slot 31 (Middle Middle):** Core / Live Combined Potion Output (`§o§v` → **`48×48`**, `layer: 12`)
- **Slot 32:** Oversized left arrow / live progress bar (`§o§v` → **`48×48`**, `layer: 12`)
- **Slot 33 (Right Middle):** Potion Input B
- **Bottom Controls:** `45` Load Fuel, `47` Load Potion A, `49` Exit, `51` Load Potion B, `53` Fuel Tiers Help

### Progress Bar & Live Output Flow (v1.7.1)
1. Load **Potion A** (`29`), **Potion B** (`33`), and sufficient **Fuel** (`13`).
2. Combining starts automatically in memory per block location, stepping `0% → 25% → 50% → 75% → 100%` over 4 ~1-second ticks via `system.runInterval`.
3. While active, slots **`30` & `32`** swap from arrows into progress bars (`ultium_combiner_progress_r` / `ultium_combiner_progress_l`) with live bar text (e.g., `§e[████░░░░] 50%`).
4. At `100%`, Fuel + Potion A + Potion B are consumed atomically and slot **`31`** is replaced directly with the ready-to-claim **`ultium:combined_potion`** (persisted in world dynamic properties with all combined effects in lore). Tap slot **`31`** to claim it into your inventory.
5. Missing inputs or weak fuel keep slots `30` & `32` as pointing arrows with clear lore feedback.

### Fuel Tiers
- **Tier 1 (Basic):** `minecraft:coal`, `minecraft:charcoal`, `minecraft:blaze_powder`
- **Tier 2 (Strong):** `minecraft:magma_cream`, `minecraft:ghast_tear`, `minecraft:lava_bucket`
- **Tier 3 (Master):** `minecraft:dragon_breath`, `minecraft:echo_shard`, `minecraft:nether_star`

## Oversized UI Icons (`RP/ui/chest_server_form.json`)
Buttons whose `#texture` starts with `textures` hide the default `16×16` `non_renderer_item` when `#form_button_text` contains either marker and render unclipped (`clips_children: false` on parent containers, `allow_clipping: false` on icon controls):
- **`§o§v`** (large, ~2×2 slots): **`[48, 48]`**, `layer: 12`
- **`§o§x`** (huge / centerpiece, ~3×3 slots): **`[64, 64]`**, `layer: 14`

## PNG Asset Drop-In Paths
Run `scripts_tools/generate_v1_7_assets.py` (or unzip `ultium_v1_7_1_assets.zip`) and copy the PNGs into:
- **UI icons (64×64):** `Chest-UI-main/Chest-UI-main/RP/textures/items/`
- **Block textures (16×16):** `Chest-UI-main/Chest-UI-main/RP/textures/blocks/`
