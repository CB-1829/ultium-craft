# Ultium Craft

Minecraft Bedrock server add-on repository for **Ultium Craft** — a minimal starter space ready for uploading your Chest-UI files and building custom scripts and functions together.

## Repo Layout

```text
ultium-craft/
└── README.md   # Project overview and planned features
```

Upload your Chest-UI files here when ready so we can wire up the custom commands, menus, and minigame scripts.

## Planned Features

- **Roles & Custom Chat Display:** Displays all of a player's assigned roles in chat.
- **Two-Currency Economy:**
  - **Money** — earned through the `/sell` menu.
  - **Shards** — earned hourly (keeps ticking while in `/afk`).
- **Core Commands (all using Chest UIs):**
  - `/afk [AMOUNT]+[S/M/H]` — Duration required, no max limit; Shards keep ticking.
  - `/stats [TARGET]` — Displays full player stats (Money, Shards, EMC, playtime, and more).
  - `/sell` — Opens a chest menu with 3 item slots + a Confirm button (no `hand`/`all` subcommands).
  - `/pay [TARGET] [AMOUNT] [TYPE]` — Sends Money or Shards between players.
  - `/auction` — 54-slot double chest UI:
    - Top 36 slots for listed items
    - Blank separator row
    - Bottom 9 control buttons: Previous Page, Next Page, Empty Sell Slot, Sell Item, Set Price (supporting Money, Shards, EMC, and materials), Search, `+$1`, `+$100,000`, and `+$10,000,000`
- **Minigame Fog Functions/Scripts:** Custom fog effects and helper functions for minigames.
