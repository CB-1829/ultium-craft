/**
 * Ultium Craft — Commands
 * Pure command-only commands (NO UIs):
 *   - /ultium:afk <AMOUNT><S|M|H>            (duration REQUIRED, NO max limit, Shards keep ticking)
 *   - /ultium:pay <TARGET> <AMOUNT> <TYPE>   (sends money or shards between players)
 *
 * UI-opening commands:
 *   - /ultium:sell                           (opens /sell Chest UI only — no hand/all subcommands)
 *   - /ultium:auction                        (opens /auction Chest UI)
 *   - /ultium:stats [player]                 (opens /stats Chest UI)
 *
 * Uses stable @minecraft/server 2.1.0+ `customCommandRegistry` enums
 * (`CommandPermissionLevel`, `CustomCommandParamType`, `CustomCommandStatus`).
 * Also keeps the `!` chat-command fallback when `world.beforeEvents.chatSend` is active.
 */

import {
	world,
	system,
	CommandPermissionLevel,
	CustomCommandParamType,
	CustomCommandStatus,
} from '@minecraft/server';
import {
	afkTimers,
	formatDuration,
	formatNumber,
	updatePlayerStats,
	getPlayerStats,
} from './data.js';
import { openSellUI, openAuctionUI, openStatsUI } from './uis.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Parses a duration string like `30s`, `15m`, `2h` (case-insensitive).
 * No maximum limit. Returns seconds or null if invalid.
 * @param {string} raw
 * @returns {number | null}
 */
export function parseDuration(raw) {
	if (typeof raw !== 'string') return null;
	const match = raw.trim().match(/^(\d+)([smhSMH])$/);
	if (!match) return null;
	const amount = Number(match[1]);
	if (!Number.isFinite(amount) || amount <= 0) return null;
	const unit = match[2].toUpperCase();
	if (unit === 'S') return amount;
	if (unit === 'M') return amount * 60;
	if (unit === 'H') return amount * 3600;
	return null;
}

/** Finds an online player by exact or case-insensitive username. */
export function findOnlinePlayer(name) {
	if (!name) return undefined;
	const lower = name.toLowerCase();
	return world.getAllPlayers().find(p => p.name.toLowerCase() === lower);
}

// ---------------------------------------------------------------------------
// Pure Command-Only Handlers (NO UI)
// ---------------------------------------------------------------------------

/**
 * /ultium:afk <AMOUNT><S|M|H>
 * Duration is REQUIRED, NO max limit, adds `afk` tag, keeps hourly Shards ticking.
 */
export function handleAfkCommand(player, durationArg) {
	if (!durationArg) {
		player.sendMessage('§cUsage: §f/ultium:afk <AMOUNT><S|M|H> §7(e.g., 30s, 15m, 2h)');
		return;
	}
	const seconds = parseDuration(durationArg);
	if (seconds === null) {
		player.sendMessage('§cInvalid duration. Use a positive number followed by S, M, or H (e.g., 30s, 10m, 4h).');
		return;
	}

	afkTimers.set(player.id, seconds);
	try { player.addTag('afk'); } catch {}

	const formatted = formatDuration(seconds);
	player.sendMessage(`§7[Ultium] You are now §f[AFK] §7for §f${formatted}§7. Hourly Shards keep ticking!`);
	world.sendMessage(`§7${player.name} is now [AFK] for ${formatted}.`);
}

/**
 * /ultium:pay <TARGET> <AMOUNT> <TYPE>
 * Sends `money` or `shards` between online players. NO UI.
 */
export function handlePayCommand(sender, targetName, amountArg, typeArg) {
	if (!targetName || amountArg === undefined || amountArg === null || !typeArg) {
		sender.sendMessage('§cUsage: §f/ultium:pay <TARGET> <AMOUNT> <money|shards>');
		return;
	}

	const target = findOnlinePlayer(targetName);
	if (!target) {
		sender.sendMessage(`§cPlayer "${targetName}" is not online.`);
		return;
	}
	if (target.id === sender.id) {
		sender.sendMessage('§cYou cannot pay yourself.');
		return;
	}

	const amount = Math.floor(Number(amountArg));
	if (!Number.isFinite(amount) || amount <= 0) {
		sender.sendMessage('§cAmount must be a positive whole number.');
		return;
	}

	const type = String(typeArg).toLowerCase();
	if (type !== 'money' && type !== 'shards') {
		sender.sendMessage('§cCurrency type must be §fmoney §cor §fshards§c.');
		return;
	}

	const senderStats = getPlayerStats(sender);
	if (senderStats[type] < amount) {
		sender.sendMessage(`§cInsufficient ${type}. You have §f${formatNumber(senderStats[type])}§c.`);
		return;
	}

	updatePlayerStats(sender, s => { s[type] -= amount; });
	updatePlayerStats(target, s => { s[type] += amount; });

	const displayAmount = type === 'money' ? `§a$${formatNumber(amount)}§r` : `§d${formatNumber(amount)} Shards§r`;
	sender.sendMessage(`§a[Ultium] §fYou sent ${displayAmount} to §f${target.name}§f.`);
	target.sendMessage(`§a[Ultium] §fYou received ${displayAmount} from §f${sender.name}§f.`);
}

// ---------------------------------------------------------------------------
// `!` Chat-Command Fallback Router (active only when chatSend is available)
// ---------------------------------------------------------------------------

/**
 * Handles `!`-prefixed commands from chatSend.
 * Returns true if the message was recognized as a command.
 */
export function handleChatCommand(player, rawMessage) {
	const stripped = rawMessage.slice(1).trim();
	if (!stripped) return false;
	const parts = stripped.split(/\s+/);
	const cmd = parts[0].toLowerCase();
	const args = parts.slice(1);

	switch (cmd) {
		case 'sell':
			// Only opens /sell menu (no hand/all subcommands)
			openSellUI(player);
			return true;

		case 'auction':
		case 'ah':
			openAuctionUI(player);
			return true;

		case 'stats': {
			const target = args[0] ? findOnlinePlayer(args[0]) : player;
			if (args[0] && !target) {
				player.sendMessage(`§cPlayer "${args[0]}" is not online.`);
				return true;
			}
			openStatsUI(player, target);
			return true;
		}

		case 'afk':
			handleAfkCommand(player, args[0]);
			return true;

		case 'pay':
			handlePayCommand(player, args[0], args[1], args[2]);
			return true;

		default:
			return false;
	}
}

// ---------------------------------------------------------------------------
// Native Slash Command Registration (Stable @minecraft/server 2.1.0+)
// ---------------------------------------------------------------------------

function safeRegister(registry, definition, callback) {
	try {
		registry.registerCommand(definition, callback);
	} catch (err) {
		console.error(`[Ultium Craft] Failed to register command "${definition?.name}":`, err);
	}
}

/**
 * Registers native slash commands via `system.beforeEvents.startup`
 * and `customCommandRegistry` using stable 2.1.0+ enums.
 */
export function initCustomCommands() {
	try {
		const startupEvent = system?.beforeEvents?.startup;
		if (!startupEvent || typeof startupEvent.subscribe !== 'function') {
			console.error('[Ultium Craft] customCommandRegistry requires @minecraft/server 2.1.0+.');
			return;
		}

		startupEvent.subscribe(initEvent => {
			try {
				const registry = initEvent?.customCommandRegistry;
				if (!registry || typeof registry.registerCommand !== 'function') {
					console.error('[Ultium Craft] initEvent.customCommandRegistry is unavailable.');
					return;
				}

				// /ultium:sell
				safeRegister(
					registry,
					{
						name: 'ultium:sell',
						description: 'Open the Ultium Craft Sell UI.',
						permissionLevel: CommandPermissionLevel.Any,
						cheatsRequired: false,
					},
					origin => {
						const player = origin.sourceEntity;
						if (player?.typeId === 'minecraft:player') {
							system.run(() => openSellUI(player));
						}
						return { status: CustomCommandStatus.Success };
					}
				);

				// /ultium:auction
				safeRegister(
					registry,
					{
						name: 'ultium:auction',
						description: 'Open the Ultium Craft Auction House UI.',
						permissionLevel: CommandPermissionLevel.Any,
						cheatsRequired: false,
					},
					origin => {
						const player = origin.sourceEntity;
						if (player?.typeId === 'minecraft:player') {
							system.run(() => openAuctionUI(player));
						}
						return { status: CustomCommandStatus.Success };
					}
				);

				// /ultium:stats [player]
				safeRegister(
					registry,
					{
						name: 'ultium:stats',
						description: 'View player stats.',
						permissionLevel: CommandPermissionLevel.Any,
						cheatsRequired: false,
						optionalParameters: [
							{ name: 'player', type: CustomCommandParamType.String },
						],
					},
					(origin, targetName) => {
						const player = origin.sourceEntity;
						if (player?.typeId === 'minecraft:player') {
							system.run(() => {
								const target = targetName ? findOnlinePlayer(targetName) : player;
								if (targetName && !target) {
									player.sendMessage(`§cPlayer "${targetName}" is not online.`);
									return;
								}
								openStatsUI(player, target);
							});
						}
						return { status: CustomCommandStatus.Success };
					}
				);

				// /ultium:afk <duration>
				safeRegister(
					registry,
					{
						name: 'ultium:afk',
						description: 'Set yourself AFK for a duration (e.g. 30s, 15m, 2h).',
						permissionLevel: CommandPermissionLevel.Any,
						cheatsRequired: false,
						mandatoryParameters: [
							{ name: 'duration', type: CustomCommandParamType.String },
						],
					},
					(origin, duration) => {
						const player = origin.sourceEntity;
						if (player?.typeId === 'minecraft:player') {
							system.run(() => handleAfkCommand(player, duration));
						}
						return { status: CustomCommandStatus.Success };
					}
				);

				// /ultium:pay <target> <amount> <type>
				safeRegister(
					registry,
					{
						name: 'ultium:pay',
						description: 'Send money or shards to another player.',
						permissionLevel: CommandPermissionLevel.Any,
						cheatsRequired: false,
						mandatoryParameters: [
							{ name: 'target', type: CustomCommandParamType.String },
							{ name: 'amount', type: CustomCommandParamType.Integer },
							{ name: 'type', type: CustomCommandParamType.String },
						],
					},
					(origin, target, amount, type) => {
						const player = origin.sourceEntity;
						if (player?.typeId === 'minecraft:player') {
							system.run(() => handlePayCommand(player, target, amount, type));
						}
						return { status: CustomCommandStatus.Success };
					}
				);
			} catch (err) {
				console.error('[Ultium Craft] Error during startup command registration:', err);
			}
		});
	} catch (err) {
		console.error('[Ultium Craft] Failed to initialize custom commands:', err);
	}
}
