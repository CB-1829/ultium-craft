/**
 * Ultium Craft — Roles & Chat Formatting
 * Reads player role tags (e.g., role:Owner, role:Admin, role:Mod, role:Builder, role:VIP)
 * and displays ALL of a player's roles before their username in chat.
 *
 * Includes a safe guard for Bedrock @minecraft/server chatSend beforeEvent API
 * differences across versions (1.18.x uses world.beforeEvents.chatSend).
 */

import { world, system } from '@minecraft/server';

/**
 * Default color styling for known role tags.
 * Any unlisted `role:<Name>` tag still displays cleanly with DEFAULT_ROLE_COLOR.
 */
export const ROLE_COLORS = {
	Owner: '§4',
	Admin: '§c',
	Mod: '§9',
	Builder: '§2',
	VIP: '§6',
};

const DEFAULT_ROLE_COLOR = '§b';

/**
 * Priority order when sorting multiple role tags for display.
 * Unknown roles appear after known roles in alphabetical order.
 */
const ROLE_ORDER = ['Owner', 'Admin', 'Mod', 'Builder', 'VIP'];

/**
 * Returns all role names parsed from a player's `role:*` tags.
 * @param {import('@minecraft/server').Player} player
 * @returns {string[]}
 */
export function getPlayerRoles(player) {
	try {
		const tags = player.getTags();
		const roles = tags
			.filter(tag => tag.startsWith('role:') && tag.length > 5)
			.map(tag => tag.slice(5).trim())
			.filter(Boolean);

		// Deduplicate and sort by priority order, then alphabetically
		const unique = [...new Set(roles)];
		unique.sort((a, b) => {
			const ia = ROLE_ORDER.indexOf(a);
			const ib = ROLE_ORDER.indexOf(b);
			if (ia !== -1 && ib !== -1) return ia - ib;
			if (ia !== -1) return -1;
			if (ib !== -1) return 1;
			return a.localeCompare(b);
		});
		return unique;
	} catch {
		return [];
	}
}

/**
 * Formats an array of roles into colored bracket prefixes, e.g. `§4[Owner] §6[VIP] `.
 * @param {string[]} roles
 * @returns {string}
 */
export function formatRolePrefixes(roles) {
	if (!roles || roles.length === 0) return '';
	return roles
		.map(role => `${ROLE_COLORS[role] ?? DEFAULT_ROLE_COLOR}[${role}]§r`)
		.join(' ') + ' ';
}

/**
 * Formats a player's full chat line including all roles and optional [AFK] tag.
 * @param {import('@minecraft/server').Player} player
 * @param {string} message
 * @returns {string}
 */
export function formatChatLine(player, message) {
	const roles = getPlayerRoles(player);
	const rolePrefix = formatRolePrefixes(roles);
	const afkPrefix = hasAfkTag(player) ? '§7[AFK]§r ' : '';
	return `${rolePrefix}${afkPrefix}§f${player.name}§r§8:§r §7${message}`;
}

/**
 * Checks whether a player currently has the AFK tag.
 * @param {import('@minecraft/server').Player} player
 * @returns {boolean}
 */
export function hasAfkTag(player) {
	try {
		return player.hasTag('afk');
	} catch {
		return false;
	}
}

/**
 * Registers the chatSend interceptor for role formatting and optional `!` command routing.
 * Safe-guarded in case `world.beforeEvents.chatSend` is unavailable in future/different API versions.
 *
 * @param {(player: import('@minecraft/server').Player, rawMessage: string) => boolean} [onCommand]
 *   Optional handler for `!`-prefixed chat commands. Return true if handled.
 */
export function initRolesAndChat(onCommand) {
	const chatEvent = world?.beforeEvents?.chatSend;
	if (!chatEvent || typeof chatEvent.subscribe !== 'function') {
		console.warn('[Ultium Craft] world.beforeEvents.chatSend is unavailable in this @minecraft/server version. Role chat formatting and ! command fallback are disabled.');
		return;
	}

	chatEvent.subscribe(event => {
		const sender = event.sender;
		const message = (event.message ?? '').trim();

		// Route `!` chat commands if a handler is supplied
		if (onCommand && message.startsWith('!')) {
			event.cancel = true;
			system.run(() => {
				try {
					onCommand(sender, message);
				} catch (err) {
					sender.sendMessage(`§c[Ultium] Command error: ${err?.message ?? err}`);
				}
			});
			return;
		}

		// Cancel vanilla chat and re-broadcast with all role tags + optional [AFK] badge
		event.cancel = true;
		const formatted = formatChatLine(sender, event.message);
		system.run(() => {
			world.sendMessage(formatted);
		});
	});
}
