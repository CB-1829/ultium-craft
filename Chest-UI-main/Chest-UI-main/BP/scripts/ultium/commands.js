/**
 * Ultium Craft — Commands
 * Pure command-only commands (NO UIs):
 *   - /afk <AMOUNT><S|M|H>      (duration REQUIRED, NO max limit, Shards keep ticking)
 *   - /pay <TARGET> <AMOUNT> <TYPE>  (sends money or shards between players)
 *
 * UI-opening commands:
 *   - /sell                     (opens /sell Chest UI only — no hand/all subcommands)
 *   - /auction                  (opens /auction Chest UI)
 *   - /stats [player]           (opens /stats Chest UI)
 *
 * Supports Bedrock 2.x+ `customCommandRegistry` when available AND provides a
 * `!` chat-command fallback (required on @minecraft/server 1.18.0).
 */

import { world, system } from '@minecraft/server';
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
 * /afk <AMOUNT><S|M|H>
 * Duration is REQUIRED, NO max limit, adds `afk` tag, keeps hourly Shards ticking.
 */
export function handleAfkCommand(player, durationArg) {
	if (!durationArg) {
		player.sendMessage('§cUsage: §f/afk <AMOUNT><S|M|H> §7(e.g., 30s, 15m, 2h)');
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
 * /pay <TARGET> <AMOUNT> <TYPE>
 * Sends `money` or `shards` between online players. NO UI.
 */
export function handlePayCommand(sender, targetName, amountArg, typeArg) {
	if (!targetName || !amountArg || !typeArg) {
		sender.sendMessage('§cUsage: §f/pay <TARGET> <AMOUNT> <money|shards>');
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

	const type = typeArg.toLowerCase();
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
// `!` Chat-Command Fallback Router (works on @minecraft/server 1.18.0)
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
// Native Slash Command Registration (Bedrock 2.x+ customCommandRegistry)
// ---------------------------------------------------------------------------

/**
 * Attempts to register native slash commands via `system.beforeEvents.startup`
 * and `customCommandRegistry` (available in @minecraft/server 2.0.0+).
 * On 1.18.0, this safely skips registration and relies on the `!` fallback.
 */
export function initCustomCommands() {
	const startupEvent = system?.beforeEvents?.startup;
	if (!startupEvent || typeof startupEvent.subscribe !== 'function') {
		console.warn('[Ultium Craft] customCommandRegistry requires @minecraft/server 2.x+. Using ! chat-command fallback (!sell, !auction, !stats, !afk, !pay).');
		return;
	}

	startupEvent.subscribe(initEvent => {
		const registry = initEvent?.customCommandRegistry;
		if (!registry || typeof registry.registerCommand !== 'function') return;

		// /sell
		registry.registerCommand(
			{
				name: 'ultium:sell',
				description: 'Open the Ultium Craft Sell UI.',
				permissionLevel: 0,
			},
			origin => {
				const player = origin.sourceEntity;
				if (player?.typeId === 'minecraft:player') {
					system.run(() => openSellUI(player));
				}
				return { status: 0 };
			}
		);

		// /auction
		registry.registerCommand(
			{
				name: 'ultium:auction',
				description: 'Open the Ultium Craft Auction House UI.',
				permissionLevel: 0,
			},
			origin => {
				const player = origin.sourceEntity;
				if (player?.typeId === 'minecraft:player') {
					system.run(() => openAuctionUI(player));
				}
				return { status: 0 };
			}
		);

		// /stats [player]
		registry.registerCommand(
			{
				name: 'ultium:stats',
				description: 'View player stats.',
				permissionLevel: 0,
				optionalParameters: [{ name: 'player', type: 'String' }],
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
				return { status: 0 };
			}
		);

		// /afk <duration>
		registry.registerCommand(
			{
				name: 'ultium:afk',
				description: 'Set yourself AFK for a duration (e.g. 30s, 15m, 2h).',
				permissionLevel: 0,
				mandatoryParameters: [{ name: 'duration', type: 'String' }],
			},
			(origin, duration) => {
				const player = origin.sourceEntity;
				if (player?.typeId === 'minecraft:player') {
					system.run(() => handleAfkCommand(player, duration));
				}
				return { status: 0 };
			}
		);

		// /pay <target> <amount> <type>
		registry.registerCommand(
			{
				name: 'ultium:pay',
				description: 'Send money or shards to another player.',
				permissionLevel: 0,
				mandatoryParameters: [
					{ name: 'target', type: 'String' },
					{ name: 'amount', type: 'Integer' },
					{ name: 'type', type: 'String' },
				],
			},
			(origin, target, amount, type) => {
				const player = origin.sourceEntity;
				if (player?.typeId === 'minecraft:player') {
					system.run(() => handlePayCommand(player, target, amount, type));
				}
				return { status: 0 };
			}
		);
	});
}
