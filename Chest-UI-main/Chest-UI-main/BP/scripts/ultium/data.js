/**
 * Ultium Craft — Economy, Player Data, Vaults, Auctions, Server Config & Loops
 * Persists per-player stats, chunked multi-page vaults, auction listings, and
 * live server settings using Bedrock Dynamic Properties.
 */

import { world, system, ItemStack } from '@minecraft/server';

// ---------------------------------------------------------------------------
// Live Server Configuration (persisted via World Dynamic Properties)
// ---------------------------------------------------------------------------

const SERVER_CONFIG_KEY = 'ultium:config';

export const DEFAULT_SERVER_CONFIG = {
	shardsPerHour: 10,
	vaultPageCost: 5000,
	defaultSellPrice: 5,
};

/** Seconds required per Shard payout cycle. */
export const SHARD_INTERVAL_SECONDS = 3600;

/** Max item slots stored per vault page (rows 1–5; row 6 is controls). */
export const VAULT_SLOTS_PER_PAGE = 45;

/** Loads live server configuration from World Dynamic Properties. */
export function getServerConfig() {
	try {
		const raw = world.getDynamicProperty(SERVER_CONFIG_KEY);
		if (typeof raw === 'string' && raw.length > 0) {
			return { ...DEFAULT_SERVER_CONFIG, ...JSON.parse(raw) };
		}
	} catch {}
	return { ...DEFAULT_SERVER_CONFIG };
}

/** Saves live server configuration to World Dynamic Properties. */
export function saveServerConfig(cfg) {
	try {
		world.setDynamicProperty(SERVER_CONFIG_KEY, JSON.stringify({
			shardsPerHour: Math.max(0, Math.floor(Number(cfg.shardsPerHour) || 0)),
			vaultPageCost: Math.max(0, Math.floor(Number(cfg.vaultPageCost) || 0)),
			defaultSellPrice: Math.max(0, Math.floor(Number(cfg.defaultSellPrice) || 0)),
		}));
	} catch (err) {
		console.error('[Ultium Craft] Failed to save server config:', err);
	}
}

/**
 * Starter base prices for /sell (unit price in Money).
 * Extend or edit freely for your server economy.
 */
export const SELL_PRICES = {
	// Common blocks & building materials
	'minecraft:cobblestone': 1,
	'minecraft:stone': 2,
	'minecraft:deepslate': 2,
	'minecraft:cobbled_deepslate': 1,
	'minecraft:dirt': 1,
	'minecraft:grass_block': 2,
	'minecraft:sand': 1,
	'minecraft:gravel': 1,
	'minecraft:obsidian': 40,
	'minecraft:oak_log': 4,
	'minecraft:spruce_log': 4,
	'minecraft:birch_log': 4,
	'minecraft:jungle_log': 4,
	'minecraft:acacia_log': 4,
	'minecraft:dark_oak_log': 4,
	'minecraft:cherry_log': 5,
	'minecraft:mangrove_log': 5,
	'minecraft:pale_oak_log': 5,
	'minecraft:oak_planks': 1,
	'minecraft:gray_concrete': 3,

	// Ores, ingots & gems
	'minecraft:coal': 5,
	'minecraft:charcoal': 4,
	'minecraft:raw_iron': 12,
	'minecraft:iron_ingot': 15,
	'minecraft:iron_block': 135,
	'minecraft:raw_copper': 6,
	'minecraft:copper_ingot': 8,
	'minecraft:copper_block': 72,
	'minecraft:raw_gold': 20,
	'minecraft:gold_ingot': 25,
	'minecraft:gold_block': 225,
	'minecraft:redstone': 6,
	'minecraft:redstone_block': 54,
	'minecraft:lapis_lazuli': 8,
	'minecraft:lapis_block': 72,
	'minecraft:quartz': 10,
	'minecraft:amethyst_shard': 12,
	'minecraft:diamond': 150,
	'minecraft:diamond_block': 1350,
	'minecraft:emerald': 120,
	'minecraft:emerald_block': 1080,
	'minecraft:ancient_debris': 400,
	'minecraft:netherite_scrap': 450,
	'minecraft:netherite_ingot': 1900,
	'minecraft:netherite_block': 17100,

	// Mob drops & valuables
	'minecraft:rotten_flesh': 2,
	'minecraft:bone': 3,
	'minecraft:string': 3,
	'minecraft:spider_eye': 4,
	'minecraft:gunpowder': 6,
	'minecraft:ender_pearl': 25,
	'minecraft:blaze_rod': 35,
	'minecraft:slime_ball': 10,
	'minecraft:magma_cream': 12,
	'minecraft:ghast_tear': 60,
	'minecraft:phantom_membrane': 30,
	'minecraft:shulker_shell': 150,
	'minecraft:nether_star': 2500,
	'minecraft:totem_of_undying': 1000,
	'minecraft:elytra': 5000,

	// Farming & food
	'minecraft:wheat': 3,
	'minecraft:carrot': 2,
	'minecraft:potato': 2,
	'minecraft:beetroot': 2,
	'minecraft:sugar_cane': 3,
	'minecraft:bamboo': 1,
	'minecraft:pumpkin': 4,
	'minecraft:melon_slice': 2,
	'minecraft:apple': 4,
	'minecraft:golden_apple': 150,
	'minecraft:enchanted_golden_apple': 2000,
};

// ---------------------------------------------------------------------------
// Dynamic Property Keys
// ---------------------------------------------------------------------------

const PLAYER_STATS_KEY = 'ultium:stats';
const AUCTION_META_KEY = 'ultium:auctions_meta';
const AUCTION_CHUNK_PREFIX = 'ultium:auctions_chunk_';
const AUCTION_CHUNK_SIZE = 16000;

const VAULT_OWNERS_KEY = 'ultium:vault_owners';
const VAULT_CHUNK_SIZE = 16000;

// ---------------------------------------------------------------------------
// In-Memory Session State
// ---------------------------------------------------------------------------

/** @type {Map<string, number>} player.id -> remaining AFK seconds */
export const afkTimers = new Map();

/** @type {Map<string, Array<{ typeId: string, amount: number }>>} */
export const sellQueues = new Map();

/**
 * Per-player /auction draft:
 * {
 *   items: Array<{ typeId: string, amount: number }>,
 *   price: { money, shards, emc, materials: Array<{ typeId, amount }> },
 *   page: number,
 *   search: string
 * }
 * @type {Map<string, object>}
 */
export const auctionDrafts = new Map();

export function getAuctionDraft(playerId) {
	if (!auctionDrafts.has(playerId)) {
		auctionDrafts.set(playerId, {
			items: [],
			price: { money: 0, shards: 0, emc: 0, materials: [] },
			page: 0,
			search: '',
		});
	}
	return auctionDrafts.get(playerId);
}

export function resetAuctionDraft(playerId) {
	const current = getAuctionDraft(playerId);
	current.items = [];
	current.price = { money: 0, shards: 0, emc: 0, materials: [] };
}

export function hasAnyPrice(price) {
	if (!price) return false;
	if ((price.money ?? 0) > 0) return true;
	if ((price.shards ?? 0) > 0) return true;
	if ((price.emc ?? 0) > 0) return true;
	if (Array.isArray(price.materials) && price.materials.some(m => m.amount > 0)) return true;
	return false;
}

/** Backward-compatible item list getter for single-item and multi-item listings. */
export function getAuctionItems(auc) {
	if (!auc) return [];
	if (Array.isArray(auc.items) && auc.items.length > 0) return auc.items;
	if (auc.item && auc.item.typeId) return [auc.item];
	return [];
}

// ---------------------------------------------------------------------------
// Chunked Dynamic Property Helpers
// ---------------------------------------------------------------------------

function readChunkedWorldProp(metaKey, chunkPrefix) {
	try {
		const metaRaw = world.getDynamicProperty(metaKey);
		if (typeof metaRaw !== 'string') return null;
		const meta = JSON.parse(metaRaw);
		const count = meta?.chunks ?? 0;
		let combined = '';
		for (let i = 0; i < count; i++) {
			const part = world.getDynamicProperty(`${chunkPrefix}${i}`);
			if (typeof part === 'string') combined += part;
		}
		return combined ? JSON.parse(combined) : null;
	} catch {
		return null;
	}
}

function writeChunkedWorldProp(metaKey, chunkPrefix, data, chunkSize = 16000) {
	try {
		const oldMetaRaw = world.getDynamicProperty(metaKey);
		const oldChunks = typeof oldMetaRaw === 'string' ? (JSON.parse(oldMetaRaw)?.chunks ?? 0) : 0;

		const json = JSON.stringify(data);
		const newChunks = Math.max(1, Math.ceil(json.length / chunkSize));

		for (let i = 0; i < newChunks; i++) {
			world.setDynamicProperty(
				`${chunkPrefix}${i}`,
				json.slice(i * chunkSize, (i + 1) * chunkSize)
			);
		}
		for (let i = newChunks; i < oldChunks; i++) {
			world.setDynamicProperty(`${chunkPrefix}${i}`, undefined);
		}
		world.setDynamicProperty(metaKey, JSON.stringify({ chunks: newChunks }));
	} catch (err) {
		console.error(`[Ultium Craft] Failed to save chunked property ${metaKey}:`, err);
	}
}

// ---------------------------------------------------------------------------
// Player Stats Persistence
// ---------------------------------------------------------------------------

function defaultStats() {
	return {
		money: 0,
		shards: 0,
		emc: 0,
		playtime: 0,
		afkTime: 0,
		shardProgress: 0,
		kills: 0,
		deaths: 0,
		auctionsSold: 0,
		auctionsBought: 0,
	};
}

export function getPlayerStats(player) {
	try {
		const raw = player.getDynamicProperty(PLAYER_STATS_KEY);
		if (typeof raw === 'string' && raw.length > 0) {
			return { ...defaultStats(), ...JSON.parse(raw) };
		}
	} catch {}
	return defaultStats();
}

export function savePlayerStats(player, stats) {
	try {
		player.setDynamicProperty(PLAYER_STATS_KEY, JSON.stringify(stats));
	} catch (err) {
		console.error(`[Ultium Craft] Failed to save stats for ${player.name}:`, err);
	}
}

export function updatePlayerStats(player, updater) {
	const stats = getPlayerStats(player);
	updater(stats);
	savePlayerStats(player, stats);
	return stats;
}

// ---------------------------------------------------------------------------
// Multi-Page Vault Storage (Chunked World Dynamic Properties)
// ---------------------------------------------------------------------------

function defaultVaultPage() {
	return {
		items: [], // Array<{ typeId: string, amount: number }>
		access: {
			mode: 'private', // 'private' | 'selected' | 'code'
			allowedPlayers: [], // string[] (usernames, lowercased on check)
			code: '',
		},
	};
}

function defaultVaultData(ownerName = '') {
	return {
		ownerName,
		pages: [defaultVaultPage()],
	};
}

/** Registry mapping lowercase username -> player.id for offline vault access & admin inspection. */
export function getVaultOwnersRegistry() {
	try {
		const raw = world.getDynamicProperty(VAULT_OWNERS_KEY);
		if (typeof raw === 'string') return JSON.parse(raw) ?? {};
	} catch {}
	return {};
}

export function registerVaultOwner(player) {
	try {
		const reg = getVaultOwnersRegistry();
		const key = player.name.toLowerCase();
		if (reg[key] !== player.id) {
			reg[key] = player.id;
			world.setDynamicProperty(VAULT_OWNERS_KEY, JSON.stringify(reg));
		}
	} catch {}
}

/** Resolves a player ID from a username (online first, then vault registry). */
export function resolveVaultOwnerId(name) {
	if (!name) return null;
	const lower = name.toLowerCase();
	const online = world.getAllPlayers().find(p => p.name.toLowerCase() === lower);
	if (online) return { id: online.id, name: online.name };
	const reg = getVaultOwnersRegistry();
	if (reg[lower]) return { id: reg[lower], name };
	return null;
}

export function getPlayerVault(ownerId, ownerName = '') {
	const data = readChunkedWorldProp(
		`ultium:vault_${ownerId}_meta`,
		`ultium:vault_${ownerId}_c_`
	);
	if (data && Array.isArray(data.pages) && data.pages.length > 0) {
		return {
			ownerName: data.ownerName || ownerName || 'Unknown',
			pages: data.pages.map(p => ({
				items: Array.isArray(p.items) ? p.items : [],
				access: {
					mode: p.access?.mode ?? 'private',
					allowedPlayers: Array.isArray(p.access?.allowedPlayers) ? p.access.allowedPlayers : [],
					code: typeof p.access?.code === 'string' ? p.access.code : '',
				},
			})),
		};
	}
	return defaultVaultData(ownerName);
}

export function savePlayerVault(ownerId, vaultData) {
	writeChunkedWorldProp(
		`ultium:vault_${ownerId}_meta`,
		`ultium:vault_${ownerId}_c_`,
		vaultData,
		VAULT_CHUNK_SIZE
	);
}

export function addVaultPage(ownerId, ownerName) {
	const vault = getPlayerVault(ownerId, ownerName);
	vault.pages.push(defaultVaultPage());
	savePlayerVault(ownerId, vault);
	return vault;
}

/**
 * Checks whether `viewer` can access `ownerId`'s specific vault page.
 * Returns { allowed: boolean, reason?: string }.
 */
export function canAccessVaultPage(viewer, ownerId, page, providedCode = '') {
	if (viewer.id === ownerId) return { allowed: true };

	const access = page?.access ?? { mode: 'private', allowedPlayers: [], code: '' };
	if (access.mode === 'private') {
		return { allowed: false, reason: 'This vault page is Private.' };
	}
	if (access.mode === 'selected') {
		const viewerLower = viewer.name.toLowerCase();
		const list = (access.allowedPlayers ?? []).map(n => String(n).toLowerCase());
		if (list.includes(viewerLower)) return { allowed: true };
		return { allowed: false, reason: 'You are not on the allowed players list for this vault page.' };
	}
	if (access.mode === 'code') {
		if (!access.code) {
			return { allowed: false, reason: 'Owner has not set an access code yet.' };
		}
		if (String(providedCode) === String(access.code)) return { allowed: true };
		return { allowed: false, reason: 'Incorrect or missing access code.' };
	}
	return { allowed: false, reason: 'Access denied.' };
}

// ---------------------------------------------------------------------------
// Economy Helpers
// ---------------------------------------------------------------------------

export function getSellPrice(typeId) {
	if (Object.prototype.hasOwnProperty.call(SELL_PRICES, typeId)) {
		return SELL_PRICES[typeId];
	}
	return getServerConfig().defaultSellPrice;
}

export function countMaterial(player, typeId) {
	const inv = player.getComponent('inventory')?.container;
	if (!inv) return 0;
	let total = 0;
	for (let i = 0; i < inv.size; i++) {
		const item = inv.getItem(i);
		if (item && item.typeId === typeId) total += item.amount;
	}
	return total;
}

export function removeMaterial(player, typeId, amount) {
	const needed = Math.floor(amount);
	if (needed <= 0) return true;
	const inv = player.getComponent('inventory')?.container;
	if (!inv) return false;
	if (countMaterial(player, typeId) < needed) return false;

	let remaining = needed;
	for (let i = 0; i < inv.size && remaining > 0; i++) {
		const item = inv.getItem(i);
		if (!item || item.typeId !== typeId) continue;

		if (item.amount <= remaining) {
			remaining -= item.amount;
			inv.setItem(i, undefined);
		} else {
			item.amount -= remaining;
			inv.setItem(i, item);
			remaining = 0;
		}
	}
	return remaining === 0;
}

export function giveMaterial(player, typeId, amount) {
	const total = Math.floor(amount);
	if (total <= 0) return true;

	const inv = player.getComponent('inventory')?.container;
	let remaining = total;
	let maxStack = 64;

	try {
		const sample = new ItemStack(typeId, 1);
		maxStack = Math.max(1, sample.maxAmount ?? 64);
	} catch {
		return false;
	}

	while (remaining > 0) {
		const take = Math.min(remaining, maxStack);
		const stack = new ItemStack(typeId, take);
		if (inv) {
			const leftover = inv.addItem(stack);
			if (leftover && leftover.amount > 0) {
				player.dimension.spawnItem(leftover, player.location);
			}
		} else {
			player.dimension.spawnItem(stack, player.location);
		}
		remaining -= take;
	}
	return true;
}

export function getInventorySummary(player) {
	const summary = new Map();
	const inv = player.getComponent('inventory')?.container;
	if (!inv) return summary;
	for (let i = 0; i < inv.size; i++) {
		const item = inv.getItem(i);
		if (!item) continue;
		summary.set(item.typeId, (summary.get(item.typeId) ?? 0) + item.amount);
	}
	return summary;
}

// ---------------------------------------------------------------------------
// Auction Listings Persistence
// ---------------------------------------------------------------------------

export function getAuctions() {
	const parsed = readChunkedWorldProp(AUCTION_META_KEY, AUCTION_CHUNK_PREFIX);
	return Array.isArray(parsed) ? parsed : [];
}

export function saveAuctions(auctions) {
	writeChunkedWorldProp(AUCTION_META_KEY, AUCTION_CHUNK_PREFIX, auctions, AUCTION_CHUNK_SIZE);
}

export function generateAuctionId() {
	return `auc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// ---------------------------------------------------------------------------
// Formatting Helpers
// ---------------------------------------------------------------------------

export function formatNumber(value) {
	const n = Math.floor(Number(value) || 0);
	return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatDuration(totalSeconds) {
	const s = Math.max(0, Math.floor(totalSeconds));
	const hours = Math.floor(s / 3600);
	const mins = Math.floor((s % 3600) / 60);
	const secs = s % 60;
	if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
	if (mins > 0) return `${mins}m ${secs}s`;
	return `${secs}s`;
}

export function prettifyItemId(typeId) {
	if (!typeId) return 'Unknown Item';
	const short = typeId.includes(':') ? typeId.split(':')[1] : typeId;
	return short.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

export function formatPriceLines(price) {
	const lines = [];
	if ((price.money ?? 0) > 0) lines.push(`§aMoney: §f$${formatNumber(price.money)}`);
	if ((price.shards ?? 0) > 0) lines.push(`§dShards: §f${formatNumber(price.shards)}`);
	if ((price.emc ?? 0) > 0) lines.push(`§bEMC: §f${formatNumber(price.emc)}`);
	if (Array.isArray(price.materials)) {
		for (const mat of price.materials) {
			if (mat.amount > 0) {
				lines.push(`§e${prettifyItemId(mat.typeId)}: §f${formatNumber(mat.amount)} §8(${mat.typeId})`);
			}
		}
	}
	if (lines.length === 0) lines.push('§cNo price set');
	return lines;
}

// ---------------------------------------------------------------------------
// Background Loops & Listeners
// ---------------------------------------------------------------------------

export function initDataAndLoops() {
	// Register online players in vault owner registry
	for (const player of world.getAllPlayers()) {
		registerVaultOwner(player);
	}

	// 1-second tick loop (20 ticks)
	system.runInterval(() => {
		const cfg = getServerConfig();
		const shardsPerHour = cfg.shardsPerHour ?? DEFAULT_SERVER_CONFIG.shardsPerHour;

		for (const player of world.getAllPlayers()) {
			const stats = getPlayerStats(player);
			stats.playtime += 1;

			// Hourly Shards ALWAYS tick — even while AFK!
			stats.shardProgress += 1;
			if (stats.shardProgress >= SHARD_INTERVAL_SECONDS) {
				stats.shardProgress -= SHARD_INTERVAL_SECONDS;
				stats.shards += shardsPerHour;
				player.sendMessage(
					`§d[Ultium] §fHourly reward! You earned §d+${formatNumber(shardsPerHour)} Shards§f.`
				);
			}

			// Handle AFK countdown & tracking
			if (afkTimers.has(player.id)) {
				stats.afkTime += 1;
				const remaining = afkTimers.get(player.id) - 1;
				if (remaining <= 0) {
					afkTimers.delete(player.id);
					try { player.removeTag('afk'); } catch {}
					player.sendMessage('§7[Ultium] Your AFK timer has expired. You are no longer AFK.');
					world.sendMessage(`§7${player.name} is no longer AFK.`);
				} else {
					afkTimers.set(player.id, remaining);
				}
			}

			savePlayerStats(player, stats);
		}
	}, 20);

	// Track Kills & Deaths
	world.afterEvents.entityDie.subscribe(event => {
		const deadEntity = event.deadEntity;
		if (deadEntity?.typeId === 'minecraft:player') {
			updatePlayerStats(deadEntity, stats => {
				stats.deaths += 1;
			});
		}

		const killer = event.damageSource?.damagingEntity;
		if (killer?.typeId === 'minecraft:player' && killer !== deadEntity) {
			updatePlayerStats(killer, stats => {
				stats.kills += 1;
			});
		}
	});

	// Register joining player for vault owner lookup & clean stale AFK tag
	world.afterEvents.playerSpawn.subscribe(event => {
		if (!event.initialSpawn) return;
		const player = event.player;
		registerVaultOwner(player);
		if (!afkTimers.has(player.id)) {
			try {
				if (player.hasTag('afk')) player.removeTag('afk');
			} catch {}
		}
	});
}
