# Ultium Craft — Script API Guide (v1.7.0)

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
- **Slot 4:** Oversized frame accent (`§o§v`)
- **Slot 13 (Top Middle):** Fuel slot
- **Slot 22:** Oversized fuel gauge (`§o§v`)
- **Slot 29 (Left Middle):** Potion Input A
- **Slot 30:** Oversized right arrow (`§o§v`)
- **Slot 31 (Middle Middle):** Combined Output / **COMBINE** trigger
- **Slot 32:** Oversized left arrow (`§o§v`)
- **Slot 33 (Right Middle):** Potion Input B
- **Bottom Controls:** `45` Load Fuel, `47` Load Potion A, `49` Exit, `51` Load Potion B, `53` Fuel Tiers Help

### Fuel Tiers
- **Tier 1 (Basic):** `minecraft:coal`, `minecraft:charcoal`, `minecraft:blaze_powder`
- **Tier 2 (Strong):** `minecraft:magma_cream`, `minecraft:ghast_tear`, `minecraft:lava_bucket`
- **Tier 3 (Master):** `minecraft:dragon_breath`, `minecraft:echo_shard`, `minecraft:nether_star`

## Oversized UI Icons (`RP/ui/chest_server_form.json`)
Any Chest UI button whose `#form_button_text` contains **`§o§v`** and whose `#texture` starts with **`textures`** hides the default 16×16 `non_renderer_item` and renders `oversized_item` at **`30×30`** (`layer: 12`, `allow_clipping: false`, with `clips_children: false` on the parent cell controls).

## PNG Asset Drop-In Paths
Run `scripts_tools/generate_v1_7_assets.py` (or unzip `ultium_v1_7_assets.zip`) and copy the PNGs into:
- **UI icons (32×32):** `Chest-UI-main/Chest-UI-main/RP/textures/items/`
- **Block textures (16×16):** `Chest-UI-main/Chest-UI-main/RP/textures/blocks/`
