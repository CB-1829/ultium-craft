/**
 * Ultium Craft — Behavior Pack Entry Point
 * Wires together all Ultium Craft modules while keeping Chest-UI extensions untouched.
 */

import { initRolesAndChat } from './ultium/roles.js';
import { initDataAndLoops } from './ultium/data.js';
import { handleChatCommand, initCustomCommands } from './ultium/commands.js';

// 1. Initialize economy, playtime, AFK timers, hourly Shard loop, and kill/death tracking
initDataAndLoops();

// 2. Initialize role-prefixed chat formatting + `!` chat-command fallback (1.18.0+)
initRolesAndChat(handleChatCommand);

// 3. Register native slash commands if running on @minecraft/server 2.x+
initCustomCommands();
