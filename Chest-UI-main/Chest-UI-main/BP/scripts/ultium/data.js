/**
 * Ultium Craft — Economy, Player Data, Auctions & Loops
 * Persists per-player stats and active auction listings using Bedrock Dynamic Properties.
 */

import { world, system, ItemStack } from '@minecraft/server';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/** Shards awarded every 3600 seconds (1 hour) of player time (ticks during /afk too!). */
export const SHARDS_PER_HOUR = 10;

/** Seconds required per Shard payout cycle. */
export const SHARD_INTERVAL_SECONDS = 3600;

/** Default fallback unit price for unmapped / modded items in /sell. */
export const DEFAULT_SELL_PRICE = 5;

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
const AUCTION_CHUNK_SIZE = 16000; // Safe margin below 32KB dynamic property limit

// ---------------------------------------------------------------------------
// In-Memory Session State
// ---------------------------------------------------------------------------

/** @type {Map<string, number>} player.id -> remaining AFK seconds */
export const afkTimers = new Map();

/**
 * Per-player /sell queue: Array of { typeId, amount, slotHint }
 * @type {Map<string, Array<{ typeId: string, amount: number }>>}
 */
export const sellQueues = new Map();

/**
 * Per-player /auction listing draft:
 * {
 *   item: { typeId: string, amount: number } | null,
 *   price: {
 *     money: number,
 *     shards: number,
 *     emc: number,
 *     materials: Array<{ typeId: string, amount: number }>
 *   },
 *   page: number
 * }
 * @type {Map<string, object>}
 */
export const auctionDrafts = new Map();

/** Returns or initializes a player's auction draft. */
export function getAuctionDraft(playerId) {
	if (!auctionDrafts.has(playerId)) {
		auctionDrafts.set(playerId, {
			item: null,
			price: { money: 0, shards: 0, emc: 0, materials: [] },
			page: 0,
		});
	}
	return auctionDrafts.get(playerId);
}

/** Resets a player's auction draft (keeps page). */
export function resetAuctionDraft(playerId) {
	const current = getAuctionDraft(playerId);
	current.item = null;
	current.price = { money: 0, shards: 0, emc: 0, materials: [] };
}

/** Returns true if a price object has at least one non-zero requirement. */
export function hasAnyPrice(price) {
	if (!price) return false;
	if ((price.money ?? 0) > 0) return true;
	if ((price.shards ?? 0) > 0) return true;
	if ((price.emc ?? 0) > 0) return true;
	if (Array.isArray(price.materials) && price.materials.some(m => m.amount > 0)) return true;
	return false;
}

// ---------------------------------------------------------------------------
// Player Stats Persistence
// ---------------------------------------------------------------------------

function defaultStats() {
	return {
		money: 0,
		shards: 0,
		emc: 0,
		playtime: 0,        // total seconds
		afkTime: 0,         // total seconds spent AFK
		shardProgress: 0,   // seconds toward next hourly Shard payout (ticks during AFK!)
		kills: 0,
		deaths: 0,
		auctionsSold: 0,
		auctionsBought: 0,
	};
}

/**
 * Loads a player's stats from Dynamic Properties.
 * @param {import('@minecraft/server').Player} player
 */
export function getPlayerStats(player) {
	try {
		const raw = player.getDynamicProperty(PLAYER_STATS_KEY);
		if (typeof raw === 'string' && raw.length > 0) {
			return { ...defaultStats(), ...JSON.parse(raw) };
		}
	} catch {
		// Fall through to default
	}
	return defaultStats();
}

/**
 * Saves a player's stats to Dynamic Properties.
 * @param {import('@minecraft/server').Player} player
 * @param {ReturnType<typeof defaultStats>} stats
 */
export function savePlayerStats(player, stats) {
	try {
		player.setDynamicProperty(PLAYER_STATS_KEY, JSON.stringify(stats));
	} catch (err) {
		console.warn(`[Ultium Craft] Failed to save stats for ${player.name}:`, err);
	}
}

/**
 * Updates a player's stats using a mutator function and saves immediately.
 * @param {import('@minecraft/server').Player} player
 * @param {(stats: ReturnType<typeof defaultStats>) => void} updater
 */
export function updatePlayerStats(player, updater) {
	const stats = getPlayerStats(player);
	updater(stats);
	savePlayerStats(player, stats);
	return stats;
}

// ---------------------------------------------------------------------------
// Economy Helpers
// ---------------------------------------------------------------------------

/** Returns unit sell price for an item typeId. */
export function getSellPrice(typeId) {
	return Object.prototype.hasOwnProperty.call(SELL_PRICES, typeId)
		? SELL_PRICES[typeId]
		: DEFAULT_SELL_PRICE;
}

/**
 * Counts how many of a given item `typeId` a player holds in their inventory.
 * @param {import('@minecraft/server').Player} player
 * @param {string} typeId
 * @returns {number}
 */
export function countMaterial(player, typeId) {
	const inv = player.getComponent('inventory')?.container;
	if (!inv) return 0;
	let total = 0;
	for (let i = 0; i < inv.size; i++) {
		const item = inv.getItem(i);
		if (item && item.typeId === typeId) {
			total += item.amount;
		}
	}
	return total;
}

/**
 * Removes `amount` of `typeId` from a player's inventory.
 * Returns true if the full amount was removed; otherwise makes no partial changes and returns false.
 * @param {import('@minecraft/server').Player} player
 * @param {string} typeId
 * @param {number} amount
 * @returns {boolean}
 */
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

/**
 * Gives `amount` of `typeId` to a player's inventory (splits into valid stacks,
 * drops overflow at the player's location if inventory is full).
 * @param {import('@minecraft/server').Player} player
 * @param {string} typeId
 * @param {number} amount
 * @returns {boolean}
 */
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

/**
 * Returns a consolidated map of inventory items `{ typeId -> totalAmount }`.
 * @param {import('@minecraft/server').Player} player
 * @returns {Map<string, number>}
 */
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
// Auction Listings Persistence (Chunked World Dynamic Properties)
// ---------------------------------------------------------------------------

/**
 * Loads all active auction listings.
 * Each listing:
 * {
 *   id: string,
 *   sellerId: string,
 *   sellerName: string,
 *   item: { typeId: string, amount: number },
 *   price: { money: number, shards: number, emc: number, materials: Array<{ typeId: string, amount: number }> },
 *   createdAt: number
 * }
 */
export function getAuctions() {
	try {
		const metaRaw = world.getDynamicProperty(AUCTION_META_KEY);
		if (typeof metaRaw !== 'string') return [];
		const meta = JSON.parse(metaRaw);
		const chunkCount = meta?.chunks ?? 0;
		let combined = '';
		for (let i = 0; i < chunkCount; i++) {
			const part = world.getDynamicProperty(`${AUCTION_CHUNK_PREFIX}${i}`);
			if (typeof part === 'string') combined += part;
		}
		if (!combined) return [];
		const parsed = JSON.parse(combined);
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

/** Saves the full auction listings array into chunked world Dynamic Properties. */
export function saveAuctions(auctions) {
	try {
		const oldMetaRaw = world.getDynamicProperty(AUCTION_META_KEY);
		const oldChunks = typeof oldMetaRaw === 'string' ? (JSON.parse(oldMetaRaw)?.chunks ?? 0) : 0;

		const json = JSON.stringify(auctions);
		const newChunks = Math.max(1, Math.ceil(json.length / AUCTION_CHUNK_SIZE));

		for (let i = 0; i < newChunks; i++) {
			const slice = json.slice(i * AUCTION_CHUNK_SIZE, (i + 1) * AUCTION_CHUNK_SIZE);
			world.setDynamicProperty(`${AUCTION_CHUNK_PREFIX}${i}`, slice);
		}
		// Clean up unused trailing chunks
		for (let i = newChunks; i < oldChunks; i++) {
			world.setDynamicProperty(`${AUCTION_CHUNK_PREFIX}${i}`, undefined);
		}
		world.setDynamicProperty(AUCTION_META_KEY, JSON.stringify({ chunks: newChunks }));
	} catch (err) {
		console.warn('[Ultium Craft] Failed to save auctions:', err);
	}
}

/** Generates a simple unique ID for an auction listing. */
export function generateAuctionId() {
	return `auc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// ---------------------------------------------------------------------------
// Formatting Helpers
// ---------------------------------------------------------------------------

/** Formats a number with commas (e.g., 30000 -> "30,000"). */
export function formatNumber(value) {
	const n = Math.floor(Number(value) || 0);
	return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Formats seconds as `Xh Ym Zs`. */
export function formatDuration(totalSeconds) {
	const s = Math.max(0, Math.floor(totalSeconds));
	const hours = Math.floor(s / 3600);
	const mins = Math.floor((s % 3600) / 60);
	const secs = s % 60;
	if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
	if (mins > 0) return `${mins}m ${secs}s`;
	return `${secs}s`;
}

/** Converts an item typeId like `minecraft:gray_concrete` into `Gray Concrete`. */
export function prettifyItemId(typeId) {
	if (!typeId) return 'Unknown Item';
	const short = typeId.includes(':') ? typeId.split(':')[1] : typeId;
	return short
		.replace(/_/g, ' ')
		.replace(/\b\w/g, c => c.toUpperCase());
}

/** Builds readable lore lines describing an auction price bundle. */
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

/**
 * Starts the 1-second playtime, AFK timer, and hourly Shard payout loop,
 * plus the kill/death tracking listener.
 */
export function initDataAndLoops() {
	// 1-second tick loop (20 ticks)
	system.runInterval(() => {
		for (const player of world.getAllPlayers()) {
			const stats = getPlayerStats(player);
			stats.playtime += 1;

			// Hourly Shards ALWAYS tick — even while AFK!
			stats.shardProgress += 1;
			if (stats.shardProgress >= SHARD_INTERVAL_SECONDS) {
				stats.shardProgress -= SHARD_INTERVAL_SECONDS;
				stats.shards += SHARDS_PER_HOUR;
				player.sendMessage(
					`§d[Ultium] §fHourly reward! You earned §d+${SHARDS_PER_HOUR} Shards§f.`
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

	// Clean up stale in-memory AFK tag if a player rejoins without an active timer
	world.afterEvents.playerSpawn.subscribe(event => {
		if (!event.initialSpawn) return;
		const player = event.player;
		if (!afkTimers.has(player.id)) {
			try {
				if (player.hasTag('afk')) player.removeTag('afk');
			} catch {}
		}
	});
}
