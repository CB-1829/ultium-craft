/**
 * Ultium Craft — Behavior Pack Entry Point
 * Wires together all Ultium Craft modules while keeping Chest-UI extensions untouched.
 */

import { initRolesAndChat } from './ultium/roles.js';
import { initDataAndLoops } from './ultium/data.js';
import { handleChatCommand, initCustomCommands } from './ultium/commands.js';
import { initCombiner } from './ultium/combiner.js';

// 1. Initialize economy, playtime, AFK timers, hourly Shard loop, and kill/death tracking
initDataAndLoops();

// 2. Initialize role-prefixed chat formatting + `!` chat-command fallback
initRolesAndChat(handleChatCommand);

// 3. Register native slash commands on @minecraft/server 2.1.0+
initCustomCommands();

// 4. Initialize Potion Combiner block interaction & combined potion effect listener
initCombiner();
