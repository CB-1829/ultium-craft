# Ultium Craft — Script API Guide (v1.6.0)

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
| `/ultium:afk <AMOUNT><S\|M\|H>` | **Command-only (no UI).** Required duration, no max limit. Shards keep ticking during AFK. |
| `/ultium:pay <TARGET> <AMOUNT> <money\|shards>` | **Command-only (no UI).** Transfers Money or Shards between online players. |

## Custom UI Icons & Textures
- BP item definitions: `Chest-UI-main/Chest-UI-main/BP/items/ui_*.json`
- RP texture atlas: `Chest-UI-main/Chest-UI-main/RP/textures/item_texture.json`
- Generator script: `scripts_tools/generate_ui_icons.py` (uses Pillow to generate all 14 crisp 16×16 RGBA PNGs into `Chest-UI-main/Chest-UI-main/RP/textures/items/ultium_*.png`).
- `uis.js` references direct `textures/items/ultium_*` paths so icons bypass Chest-UI's numeric ID table and stay immune to Bedrock 26.33 ID shifts.

## Bedrock Engine Notes
- **Empty Slots in Chest-UI:** `chest_server_form.json` hides buttons with empty text (`''`), so truly empty slots cannot fire click events. `/ultium:sell` and `/ultium:vault` leave empty slots visibly blank (no light gray glass pane) and provide dedicated `+ Add Item` / `Deposit Item` buttons.
- **NPC Search Dialogue (`BP/dialogue/auction_search.json`):** Native Bedrock NPC dialogue UIs support buttons only — no free-text input box. Auction Search includes both quick-filter buttons and a `Custom Text Search` button backed by `ModalFormData` for typed keyword/item-ID filtering.
