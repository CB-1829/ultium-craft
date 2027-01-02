/**
 * Ultium Craft — Potion Combiner (v1.7.2)
 * Block ID: `ultium:potion_combiner`
 * Output Item: `ultium:combined_potion` (effects encoded in lore `§8eff:<id>:<amp>:<ticks>`)
 *
 * 54-slot symmetrical cross/T-layout with giant unclipped machine panels:
 *   Slot  4: Giant upper machine backdrop (§o§p -> 164x56, layer 8)
 *   Slot 13: Fuel slot (Top Middle, interactive layer 16)
 *   Slot 18: Left vertical trim pipe (§o§s -> 24x72, layer 11)
 *   Slot 22: Oversized fuel gauge (§o§v -> 48x48, layer 12)
 *   Slot 26: Right vertical trim pipe (§o§s -> 24x72, layer 11)
 *   Slot 29: Potion Input A (Left Middle, interactive layer 16)
 *   Slot 30: Oversized right arrow / 4-frame progress bar (§o§v -> 48x48, layer 12)
 *   Slot 31: Core (§o§x -> 64x64, layer 14) / Ready Combined Output (§o§v -> 48x48, layer 12)
 *   Slot 32: Oversized left arrow / 4-frame progress bar (§o§v -> 48x48, layer 12)
 *   Slot 33: Potion Input B (Right Middle, interactive layer 16)
 *   Slot 40: Giant middle/lower machine backdrop (§o§p -> 164x56, layer 8)
 *   Slot 45: Load Fuel | Slot 47: Load Potion A | Slot 49: Exit | Slot 51: Load Potion B | Slot 53: Fuel Tiers Help
 */

import { world, system, ItemStack } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
import { ChestFormData } from '../extensions/forms.js';
import {
	removeMaterial,
	giveMaterial,
	formatDuration,
	prettifyItemId,
} from './data.js';

// ---------------------------------------------------------------------------
// Constants & Fuel Tiers
// ---------------------------------------------------------------------------

export const COMBINER_BLOCK_ID = 'ultium:potion_combiner';
export const COMBINED_POTION_ID = 'ultium:combined_potion';

const COMBINERS_META_KEY = 'ultium:combiners_meta';
const COMBINERS_CHUNK_PREFIX = 'ultium:combiners_c_';
const COMBINERS_CHUNK_SIZE = 16000;

const OVERSIZED_MARKER = '§o§v'; // 48x48,  layer 12
const HUGE_MARKER = '§o§x';      // 64x64,  layer 14
const WIDE_MARKER = '§o§w';      // 164x24, layer 10
const PLATE_MARKER = '§o§p';     // 164x56, layer 8
const PILLAR_MARKER = '§o§s';    // 24x72,  layer 11

const PROGRESS_STEP_AMOUNT = 25; // 4 steps of ~1 second each (25% -> 50% -> 75% -> 100%)
const PROGRESS_INTERVAL_TICKS = 20;

const TEX = {
	bgTop: 'textures/items/ultium_combiner_bg_top',
	bgMid: 'textures/items/ultium_combiner_bg_mid',
	barBottom: 'textures/items/ultium_combiner_bar_bottom',
	pillar: 'textures/items/ultium_combiner_pillar',
	frame: 'textures/items/ultium_combiner_frame',
	fuelGauge: 'textures/items/ultium_combiner_fuel_gauge',
	arrowR: 'textures/items/ultium_combiner_arrow_r',
	arrowL: 'textures/items/ultium_combiner_arrow_l',
	progressR: {
		25: 'textures/items/ultium_combiner_progress_r_25',
		50: 'textures/items/ultium_combiner_progress_r_50',
		75: 'textures/items/ultium_combiner_progress_r_75',
		100: 'textures/items/ultium_combiner_progress_r_100',
	},
	progressL: {
		25: 'textures/items/ultium_combiner_progress_l_25',
		50: 'textures/items/ultium_combiner_progress_l_50',
		75: 'textures/items/ultium_combiner_progress_l_75',
		100: 'textures/items/ultium_combiner_progress_l_100',
	},
	core: 'textures/items/ultium_combiner_core',
	combinedPotion: 'textures/items/ultium_combined_potion',
	add: 'textures/items/ultium_add',
	exit: 'textures/items/ultium_exit',
	settings: 'textures/items/ultium_settings',
};

export const FUEL_TIERS = {
	'minecraft:coal': { tier: 1, label: 'Tier 1 (Basic)' },
	'minecraft:charcoal': { tier: 1, label: 'Tier 1 (Basic)' },
	'minecraft:blaze_powder': { tier: 1, label: 'Tier 1 (Basic)' },

	'minecraft:magma_cream': { tier: 2, label: 'Tier 2 (Strong)' },
	'minecraft:ghast_tear': { tier: 2, label: 'Tier 2 (Strong)' },
	'minecraft:lava_bucket': { tier: 2, label: 'Tier 2 (Strong)' },

	'minecraft:dragon_breath': { tier: 3, label: 'Tier 3 (Master)' },
	'minecraft:echo_shard': { tier: 3, label: 'Tier 3 (Master)' },
	'minecraft:nether_star': { tier: 3, label: 'Tier 3 (Master)' },
};

const TIER_NAMES = {
	1: '§aTier 1 (Basic)',
	2: '§eTier 2 (Strong)',
	3: '§dTier 3 (Master)',
};

const POTION_TYPE_IDS = new Set([
	'minecraft:potion',
	'minecraft:splash_potion',
	'minecraft:lingering_potion',
	COMBINED_POTION_ID,
]);

const EFFECT_KEYWORDS = [
	['night_vision', 'night_vision'],
	['night vision', 'night_vision'],
	['invisibility', 'invisibility'],
	['leaping', 'jump_boost'],
	['jump', 'jump_boost'],
	['fire_resistance', 'fire_resistance'],
	['fire resistance', 'fire_resistance'],
	['swiftness', 'speed'],
	['speed', 'speed'],
	['slowness', 'slowness'],
	['water_breathing', 'water_breathing'],
	['water breathing', 'water_breathing'],
	['healing', 'instant_health'],
	['instant health', 'instant_health'],
	['harming', 'instant_damage'],
	['instant damage', 'instant_damage'],
	['poison', 'poison'],
	['regeneration', 'regeneration'],
	['strength', 'strength'],
	['weakness', 'weakness'],
	['slow_falling', 'slow_falling'],
	['slow falling', 'slow_falling'],
	['turtle_master', 'resistance'],
	['resistance', 'resistance'],
	['haste', 'haste'],
	['absorption', 'absorption'],
	['health_boost', 'health_boost'],
	['health boost', 'health_boost'],
	['saturation', 'saturation'],
	['levitation', 'levitation'],
	['wither', 'wither'],
];

// ---------------------------------------------------------------------------
// In-Memory Live Progress Tracking (keyed by block locationKey)
// ---------------------------------------------------------------------------

/** @type {Map<string, { progress: number, mergedEffects: Array<{ id: string, amp: number, ticks: number }> }>} */
const combinerJobs = new Map();

function snapProgressFrame(progress) {
	if (progress >= 100) return 100;
	if (progress >= 75) return 75;
	if (progress >= 50) return 50;
	return 25;
}

function formatProgressBar(progress) {
	const clamped = Math.max(0, Math.min(100, Math.floor(progress)));
	const totalBars = 8;
	const filled = Math.round((clamped / 100) * totalBars);
	const empty = totalBars - filled;
	const color = clamped >= 100 ? '§a' : clamped >= 50 ? '§e' : '§6';
	return `${color}[${'█'.repeat(filled)}${'░'.repeat(empty)}] ${clamped}%`;
}

// ---------------------------------------------------------------------------
// Chunked World Dynamic Property Persistence
// ---------------------------------------------------------------------------

function readAllCombiners() {
	try {
		const metaRaw = world.getDynamicProperty(COMBINERS_META_KEY);
		if (typeof metaRaw !== 'string') return {};
		const meta = JSON.parse(metaRaw);
		const count = meta?.chunks ?? 0;
		let combined = '';
		for (let i = 0; i < count; i++) {
			const part = world.getDynamicProperty(`${COMBINERS_CHUNK_PREFIX}${i}`);
			if (typeof part === 'string') combined += part;
		}
		const parsed = combined ? JSON.parse(combined) : {};
		return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
	} catch {
		return {};
	}
}

function writeAllCombiners(mapObj) {
	try {
		const oldMetaRaw = world.getDynamicProperty(COMBINERS_META_KEY);
		const oldChunks = typeof oldMetaRaw === 'string' ? (JSON.parse(oldMetaRaw)?.chunks ?? 0) : 0;

		const json = JSON.stringify(mapObj);
		const newChunks = Math.max(1, Math.ceil(json.length / COMBINERS_CHUNK_SIZE));

		for (let i = 0; i < newChunks; i++) {
			world.setDynamicProperty(
				`${COMBINERS_CHUNK_PREFIX}${i}`,
				json.slice(i * COMBINERS_CHUNK_SIZE, (i + 1) * COMBINERS_CHUNK_SIZE)
			);
		}
		for (let i = newChunks; i < oldChunks; i++) {
			world.setDynamicProperty(`${COMBINERS_CHUNK_PREFIX}${i}`, undefined);
		}
		world.setDynamicProperty(COMBINERS_META_KEY, JSON.stringify({ chunks: newChunks }));
	} catch (err) {
		console.error('[Ultium Craft] Failed to save combiner states:', err);
	}
}

function getCombinerState(locationKey) {
	const all = readAllCombiners();
	const s = all[locationKey];
	if (s && typeof s === 'object') {
		return {
			fuel: s.fuel ?? null,
			inputA: s.inputA ?? null,
			inputB: s.inputB ?? null,
			output: s.output ?? null,
		};
	}
	return { fuel: null, inputA: null, inputB: null, output: null };
}

function saveCombinerState(locationKey, state) {
	const all = readAllCombiners();
	if (!state.fuel && !state.inputA && !state.inputB && !state.output) {
		delete all[locationKey];
	} else {
		all[locationKey] = {
			fuel: state.fuel ?? null,
			inputA: state.inputA ?? null,
			inputB: state.inputB ?? null,
			output: state.output ?? null,
		};
	}
	writeAllCombiners(all);
}

// ---------------------------------------------------------------------------
// Effect Encoding / Merging / Tier Calculation
// ---------------------------------------------------------------------------

function encodeEffectLore(eff) {
	const amp = Math.max(0, Math.floor(eff.amp ?? 0));
	const ticks = Math.max(20, Math.floor(eff.ticks ?? 3600));
	return `§8eff:${eff.id}:${amp}:${ticks}`;
}

function parseEffectLore(loreLines) {
	const effects = [];
	if (!Array.isArray(loreLines)) return effects;
	for (const line of loreLines) {
		const m = String(line).match(/eff:([a-z_]+):(\d+):(\d+)/i);
		if (!m) continue;
		effects.push({
			id: m[1].toLowerCase(),
			amp: Math.min(4, Math.max(0, Number(m[2]))),
			ticks: Math.max(20, Number(m[3])),
		});
	}
	return effects;
}

function extractPotionDataFromItem(item) {
	if (!item || !POTION_TYPE_IDS.has(item.typeId)) return null;

	const displayName = item.nameTag || prettifyItemId(item.typeId);
	const lore = typeof item.getLore === 'function' ? item.getLore() : [];

	if (item.typeId === COMBINED_POTION_ID) {
		const parsed = parseEffectLore(lore);
		return {
			typeId: item.typeId,
			name: displayName,
			isCombined: true,
			effects: parsed.length > 0 ? parsed : [{ id: 'speed', amp: 0, ticks: 2400 }],
		};
	}

	const haystack = `${displayName} ${lore.join(' ')}`.toLowerCase();
	let matchedId = null;
	for (const [kw, effId] of EFFECT_KEYWORDS) {
		if (haystack.includes(kw)) {
			matchedId = effId;
			break;
		}
	}

	let amp = 0;
	if (/\bii\b|\b2\b/.test(haystack)) amp = 1;
	if (/\biii\b|\b3\b/.test(haystack)) amp = 2;

	let ticks = 3600;
	if (/\+\b|long|8:00|extended/.test(haystack)) ticks = 9600;

	return {
		typeId: item.typeId,
		name: displayName,
		isCombined: false,
		effects: matchedId
			? [{ id: matchedId, amp, ticks }]
			: [{ id: 'speed', amp: 0, ticks: 2400 }],
	};
}

function mergeEffects(listA, listB) {
	const map = new Map();
	for (const eff of [...listA, ...listB]) {
		const existing = map.get(eff.id);
		if (!existing) {
			map.set(eff.id, { ...eff });
		} else {
			existing.amp = Math.min(4, Math.max(existing.amp, eff.amp));
			existing.ticks = Math.min(24000, existing.ticks + eff.ticks);
		}
	}
	return [...map.values()];
}

function computeRequiredTier(inputA, inputB, mergedEffects) {
	if (!inputA || !inputB) return 1;
	if (inputA.isCombined || inputB.isCombined) return 3;
	const maxAmp = mergedEffects.reduce((m, e) => Math.max(m, e.amp), 0);
	const totalTicks = mergedEffects.reduce((s, e) => s + e.ticks, 0);
	if (mergedEffects.length >= 4 || maxAmp >= 2 || totalTicks > 14400) return 3;
	if (mergedEffects.length >= 3 || maxAmp >= 1 || totalTicks > 7200) return 2;
	return 1;
}

function formatEffectLine(eff) {
	const lvl = eff.amp + 1;
	const secs = Math.floor(eff.ticks / 20);
	return `§b${prettifyItemId(eff.id)} ${lvl} §7(${formatDuration(secs)})`;
}

function createCombinedPotionStack(mergedEffects) {
	const item = new ItemStack(COMBINED_POTION_ID, 1);
	item.nameTag = `§d§lCombined Potion §7(${mergedEffects.length} Effects)`;
	const lore = [
		...mergedEffects.map(e => formatEffectLine(e)),
		'§8---',
		...mergedEffects.map(e => encodeEffectLore(e)),
	];
	item.setLore(lore);
	return item;
}

function giveItemSafe(player, stack) {
	const inv = player.getComponent('inventory')?.container;
	if (inv) {
		const leftover = inv.addItem(stack);
		if (leftover && leftover.amount > 0) {
			player.dimension.spawnItem(leftover, player.location);
		}
	} else {
		player.dimension.spawnItem(stack, player.location);
	}
}

function givePotionEntryBack(player, entry) {
	if (!entry) return;
	if (entry.typeId === COMBINED_POTION_ID && Array.isArray(entry.effects)) {
		giveItemSafe(player, createCombinedPotionStack(entry.effects));
		return;
	}
	giveMaterial(player, entry.typeId, 1);
}

// ---------------------------------------------------------------------------
// Live Job Lifecycle Helpers
// ---------------------------------------------------------------------------

function syncCombinerJob(locationKey, state) {
	if (state.output) {
		combinerJobs.delete(locationKey);
		return null;
	}
	const fuelInfo = state.fuel ? FUEL_TIERS[state.fuel.typeId] : null;
	const hasBoth = Boolean(state.inputA && state.inputB);
	if (!hasBoth || !fuelInfo) {
		combinerJobs.delete(locationKey);
		return null;
	}
	const merged = mergeEffects(state.inputA.effects ?? [], state.inputB.effects ?? []);
	const requiredTier = computeRequiredTier(state.inputA, state.inputB, merged);
	if (fuelInfo.tier < requiredTier) {
		combinerJobs.delete(locationKey);
		return null;
	}
	let job = combinerJobs.get(locationKey);
	if (!job) {
		job = { progress: 0, mergedEffects: merged };
		combinerJobs.set(locationKey, job);
	} else {
		job.mergedEffects = merged;
	}
	return job;
}

function completeJobAtomically(locationKey, job) {
	const state = getCombinerState(locationKey);
	if (state.output || !state.fuel || !state.inputA || !state.inputB) {
		combinerJobs.delete(locationKey);
		return;
	}
	const fuelInfo = FUEL_TIERS[state.fuel.typeId];
	const merged = mergeEffects(state.inputA.effects ?? [], state.inputB.effects ?? []);
	const requiredTier = computeRequiredTier(state.inputA, state.inputB, merged);
	if (!fuelInfo || fuelInfo.tier < requiredTier) {
		combinerJobs.delete(locationKey);
		return;
	}
	state.fuel = null;
	state.inputA = null;
	state.inputB = null;
	state.output = { effects: job.mergedEffects.length > 0 ? job.mergedEffects : merged };
	saveCombinerState(locationKey, state);
	combinerJobs.delete(locationKey);
}

// ---------------------------------------------------------------------------
// Potion Combiner Chest UI (54-slot cross/T-layout + giant unclipped panels)
// ---------------------------------------------------------------------------

export function openCombinerUI(player, locationKey = `cmd:${player.id}`) {
	const state = getCombinerState(locationKey);
	const fuelInfo = state.fuel ? FUEL_TIERS[state.fuel.typeId] : null;
	const hasBoth = Boolean(state.inputA && state.inputB);
	const merged = hasBoth
		? mergeEffects(state.inputA.effects ?? [], state.inputB.effects ?? [])
		: [];
	const requiredTier = hasBoth ? computeRequiredTier(state.inputA, state.inputB, merged) : 1;
	const fuelTooWeak = Boolean(hasBoth && (!fuelInfo || fuelInfo.tier < requiredTier));
	const hasOutput = Boolean(state.output && Array.isArray(state.output.effects));

	const job = syncCombinerJob(locationKey, state);
	const isCombining = Boolean(job && !hasOutput);
	const barText = isCombining ? formatProgressBar(job.progress) : '';
	const framePct = isCombining ? snapProgressFrame(job.progress) : 25;

	const form = new ChestFormData('54').title('§l§5Potion Combiner');

	// Giant backdrop plates (layer 8 — behind all interactive slots & gauges, hover suppressed)
	form.button(4, PLATE_MARKER + ' ', [], TEX.bgTop, 1);
	form.button(40, PLATE_MARKER + ' ', [], TEX.bgMid, 1);

	// Vertical side trim pillars (layer 11 — cover left/right outer chest lines, hover suppressed)
	form.button(18, PILLAR_MARKER + ' ', [], TEX.pillar, 1);
	form.button(26, PILLAR_MARKER + ' ', [], TEX.pillar, 1);

	// Slot 22: Oversized fuel gauge (§o§v -> 48x48, layer 12)
	form.button(
		22,
		OVERSIZED_MARKER + (fuelInfo ? `${TIER_NAMES[fuelInfo.tier]} §7Fuel Ready` : '§8Fuel Gauge'),
		[
			fuelInfo
				? `§7Loaded: §f${prettifyItemId(state.fuel.typeId)}`
				: '§7Load fuel in Slot 13 (top middle).',
		],
		TEX.fuelGauge,
		1
	);

	// Slots 30 & 32: Oversized arrows -> 4-frame live Progress Bars while combining (§o§v -> 48x48, layer 12)
	if (isCombining) {
		form.button(
			30,
			OVERSIZED_MARKER + barText,
			[
				'§dInfusing Potion A...',
				barText,
				'§7Tap to refresh live progress.',
			],
			TEX.progressR[framePct],
			1
		);
		form.button(
			32,
			OVERSIZED_MARKER + barText,
			[
				'§dInfusing Potion B...',
				barText,
				'§7Tap to refresh live progress.',
			],
			TEX.progressL[framePct],
			1
		);
	} else {
		const arrowLoreA = hasBoth && fuelTooWeak
			? [`§cFuel too weak! Need Tier ${requiredTier}+.`]
			: ['§7Potion A flows to Core'];
		const arrowLoreB = hasBoth && fuelTooWeak
			? [`§cFuel too weak! Need Tier ${requiredTier}+.`]
			: ['§7Potion B flows to Core'];
		form.button(30, OVERSIZED_MARKER + '§d→', arrowLoreA, TEX.arrowR, 1);
		form.button(32, OVERSIZED_MARKER + '§d←', arrowLoreB, TEX.arrowL, 1);
	}

	// Core Slot 13: Fuel (Top Middle, interactive layer 16)
	if (state.fuel && fuelInfo) {
		form.button(
			13,
			`§6Fuel: §f${prettifyItemId(state.fuel.typeId)}`,
			[
				`${TIER_NAMES[fuelInfo.tier]}`,
				'',
				isCombining ? '§eRemoving cancels active combine.' : '§cTap to remove fuel.',
			],
			state.fuel.typeId,
			1,
			0,
			true
		);
	}

	// Core Slot 29: Potion Input A (Left Middle, interactive layer 16)
	if (state.inputA) {
		form.button(
			29,
			`§bPotion A: §f${state.inputA.name}`,
			[
				...(state.inputA.effects ?? []).map(formatEffectLine),
				'',
				isCombining ? '§eRemoving cancels active combine.' : '§cTap to remove Potion A.',
			],
			state.inputA.typeId === COMBINED_POTION_ID ? TEX.combinedPotion : state.inputA.typeId,
			1,
			0,
			state.inputA.isCombined
		);
	}

	// Core Slot 31: Combined Output (§o§v 48x48, layer 12) OR Ornate Alchemy Core (§o§x 64x64, layer 14)
	if (hasOutput) {
		const outEffects = state.output.effects;
		form.button(
			31,
			OVERSIZED_MARKER + `§d§lCombined Potion §7(${outEffects.length} Effects)`,
			[
				...outEffects.map(formatEffectLine),
				'',
				'§a§lTap to claim into inventory!',
			],
			TEX.combinedPotion,
			1,
			0,
			true
		);
	} else if (isCombining) {
		form.button(
			31,
			HUGE_MARKER + `§e§lInfusing... ${job.progress}%`,
			[
				barText,
				'§7--- Preview ---',
				...job.mergedEffects.slice(0, 6).map(formatEffectLine),
				'',
				'§eTap to refresh live progress.',
			],
			TEX.core,
			1,
			0,
			true
		);
	} else {
		form.button(
			31,
			HUGE_MARKER + '§d§lCombiner Core',
			[
				hasBoth
					? `§7Required Fuel: ${TIER_NAMES[requiredTier]}`
					: '§7Load Potion A (left) and Potion B (right).',
				hasBoth
					? `§7Loaded Fuel: ${fuelInfo ? TIER_NAMES[fuelInfo.tier] : '§cNone'}`
					: '§7Load Fuel in slot 13 (top).',
				...(merged.length > 0 ? ['§7--- Preview ---', ...merged.slice(0, 6).map(formatEffectLine)] : []),
				'',
				hasBoth && fuelTooWeak
					? `§cFuel too weak! Need Tier ${requiredTier}+.`
					: '§8Auto-combines once ready.',
			],
			TEX.core,
			1,
			0,
			false
		);
	}

	// Core Slot 33: Potion Input B (Right Middle, interactive layer 16)
	if (state.inputB) {
		form.button(
			33,
			`§bPotion B: §f${state.inputB.name}`,
			[
				...(state.inputB.effects ?? []).map(formatEffectLine),
				'',
				isCombining ? '§eRemoving cancels active combine.' : '§cTap to remove Potion B.',
			],
			state.inputB.typeId === COMBINED_POTION_ID ? TEX.combinedPotion : state.inputB.typeId,
			1,
			0,
			state.inputB.isCombined
		);
	}

	// Bottom Controls (interactive layer 16)
	form.button(45, '§6§lLoad Fuel', ['§7Pick fuel from inventory', '§8(Tier 1, 2, or 3)'], TEX.add, 1);
	form.button(47, '§b§lLoad Potion A', ['§7Pick Potion A from inventory'], TEX.add, 1);
	form.button(49, '§c§lExit', ['§7Close Potion Combiner'], TEX.exit, 1);
	form.button(51, '§b§lLoad Potion B', ['§7Pick Potion B from inventory'], TEX.add, 1);
	form.button(53, '§e§lFuel Tiers', ['§7View required fuel tiers', '§7for combining potions.'], TEX.settings, 1);

	form.show(player).then(res => {
		if (res.canceled) return;
		const sel = res.selection;

		if (sel === 49) return;
		if (sel === 53) return openFuelTiersHelp(player, locationKey);
		if (sel === 45) return openFuelPicker(player, locationKey);
		if (sel === 47) return openPotionPicker(player, locationKey, 'inputA');
		if (sel === 51) return openPotionPicker(player, locationKey, 'inputB');

		// Tap progress bars or decorative plates to refresh live state harmlessly
		if (sel === 4 || sel === 18 || sel === 26 || sel === 30 || sel === 32 || sel === 40) {
			return openCombinerUI(player, locationKey);
		}

		// Remove loaded items when tapping their slots (cancels any active combine)
		if (sel === 13 && state.fuel) {
			combinerJobs.delete(locationKey);
			giveMaterial(player, state.fuel.typeId, 1);
			state.fuel = null;
			saveCombinerState(locationKey, state);
			return openCombinerUI(player, locationKey);
		}
		if (sel === 29 && state.inputA) {
			combinerJobs.delete(locationKey);
			givePotionEntryBack(player, state.inputA);
			state.inputA = null;
			saveCombinerState(locationKey, state);
			return openCombinerUI(player, locationKey);
		}
		if (sel === 33 && state.inputB) {
			combinerJobs.delete(locationKey);
			givePotionEntryBack(player, state.inputB);
			state.inputB = null;
			saveCombinerState(locationKey, state);
			return openCombinerUI(player, locationKey);
		}

		// Slot 31: Claim ready combined potion output OR refresh/report status
		if (sel === 31) {
			const live = getCombinerState(locationKey);
			if (live.output && Array.isArray(live.output.effects)) {
				const outEffects = live.output.effects;
				live.output = null;
				saveCombinerState(locationKey, live);
				giveItemSafe(player, createCombinedPotionStack(outEffects));
				player.sendMessage(`§d[Combiner] §fClaimed Combined Potion (§b${outEffects.length} §feffects)!`);
				return openCombinerUI(player, locationKey);
			}
			const liveJob = combinerJobs.get(locationKey);
			if (liveJob) {
				return openCombinerUI(player, locationKey);
			}
			if (!live.inputA || !live.inputB) {
				player.sendMessage('§c[Combiner] Load both Potion A and Potion B first.');
			} else if (!live.fuel || !FUEL_TIERS[live.fuel.typeId]) {
				player.sendMessage('§c[Combiner] Load Fuel in the top slot first.');
			} else if (FUEL_TIERS[live.fuel.typeId].tier < requiredTier) {
				player.sendMessage(
					`§c[Combiner] Fuel too weak! Loaded ${TIER_NAMES[FUEL_TIERS[live.fuel.typeId].tier]}§c, needs Tier ${requiredTier}+.`
				);
			}
			return openCombinerUI(player, locationKey);
		}

		return openCombinerUI(player, locationKey);
	});
}

function openFuelPicker(player, locationKey) {
	const inv = player.getComponent('inventory')?.container;
	const found = [];
	if (inv) {
		const seen = new Set();
		for (let i = 0; i < inv.size; i++) {
			const item = inv.getItem(i);
			if (!item || !FUEL_TIERS[item.typeId] || seen.has(item.typeId)) continue;
			seen.add(item.typeId);
			found.push(item.typeId);
		}
	}

	if (found.length === 0) {
		player.sendMessage('§c[Combiner] No valid fuel found in inventory. Tap "Fuel Tiers" for valid fuels.');
		return openCombinerUI(player, locationKey);
	}

	const picker = new ActionFormData()
		.title('§l§6Load Combiner Fuel')
		.body('Select a fuel item from your inventory:');
	for (const id of found) {
		picker.button(`${prettifyItemId(id)}\n${TIER_NAMES[FUEL_TIERS[id].tier]}`);
	}
	picker.button('§cBack');

	picker.show(player).then(res => {
		if (res.canceled || res.selection >= found.length) return openCombinerUI(player, locationKey);
		const typeId = found[res.selection];
		const state = getCombinerState(locationKey);
		if (state.fuel) {
			giveMaterial(player, state.fuel.typeId, 1);
		}
		if (!removeMaterial(player, typeId, 1)) {
			player.sendMessage('§c[Combiner] Fuel item missing from inventory.');
			return openCombinerUI(player, locationKey);
		}
		combinerJobs.delete(locationKey);
		state.fuel = { typeId };
		saveCombinerState(locationKey, state);
		syncCombinerJob(locationKey, state);
		return openCombinerUI(player, locationKey);
	});
}

function openPotionPicker(player, locationKey, targetSlot) {
	const inv = player.getComponent('inventory')?.container;
	const choices = [];
	if (inv) {
		for (let i = 0; i < inv.size; i++) {
			const item = inv.getItem(i);
			if (!item || !POTION_TYPE_IDS.has(item.typeId)) continue;
			const parsed = extractPotionDataFromItem(item);
			if (parsed) {
				choices.push({ invSlot: i, data: parsed });
			}
		}
	}

	if (choices.length === 0) {
		player.sendMessage('§c[Combiner] No potions found in your inventory.');
		return openCombinerUI(player, locationKey);
	}

	const label = targetSlot === 'inputA' ? 'Potion A' : 'Potion B';
	const picker = new ActionFormData()
		.title(`§l§bLoad ${label}`)
		.body(`Select a potion from your inventory for ${label}:`);
	for (const c of choices) {
		picker.button(`${c.data.name}\n§7${c.data.effects.length} effect(s)`);
	}
	picker.button('§cBack');

	picker.show(player).then(res => {
		if (res.canceled || res.selection >= choices.length) return openCombinerUI(player, locationKey);
		const picked = choices[res.selection];
		const liveInv = player.getComponent('inventory')?.container;
		const liveItem = liveInv?.getItem(picked.invSlot);
		if (!liveItem || !POTION_TYPE_IDS.has(liveItem.typeId)) {
			player.sendMessage('§c[Combiner] Selected potion moved or missing.');
			return openCombinerUI(player, locationKey);
		}

		const state = getCombinerState(locationKey);
		if (state[targetSlot]) {
			givePotionEntryBack(player, state[targetSlot]);
		}

		const entry = extractPotionDataFromItem(liveItem);
		if (liveItem.amount <= 1) {
			liveInv.setItem(picked.invSlot, undefined);
		} else {
			liveItem.amount -= 1;
			liveInv.setItem(picked.invSlot, liveItem);
		}

		combinerJobs.delete(locationKey);
		state[targetSlot] = entry;
		saveCombinerState(locationKey, state);
		syncCombinerJob(locationKey, state);
		return openCombinerUI(player, locationKey);
	});
}

function openFuelTiersHelp(player, locationKey) {
	const help = new ActionFormData()
		.title('§l§eCombiner Fuel Tiers')
		.body(
			'§aTier 1 (Basic):§r Coal, Charcoal, Blaze Powder\n' +
			'§7Basic 2-effect combines (level I, short/normal duration).\n\n' +
			'§eTier 2 (Strong):§r Magma Cream, Ghast Tear, Lava Bucket\n' +
			'§7Level II+, 3 effects, or extended combined duration.\n\n' +
			'§dTier 3 (Master):§r Dragon Breath, Echo Shard, Nether Star\n' +
			'§7Level III+, 4+ effects, or re-combining a Combined Potion.\n\n' +
			'§8Tip: Rename vanilla potions (e.g. "Potion of Strength II") on an anvil if you want a specific effect detected by the combiner.'
		)
		.button('§aBack to Combiner');

	help.show(player).then(() => openCombinerUI(player, locationKey));
}

// ---------------------------------------------------------------------------
// Event Hooks: Progress Ticker + Block Interact + Combined Potion Drinking
// ---------------------------------------------------------------------------

export function initCombiner() {
	try {
		system.runInterval(() => {
			if (combinerJobs.size === 0) return;
			for (const [locationKey, job] of [...combinerJobs.entries()]) {
				const next = Math.min(100, job.progress + PROGRESS_STEP_AMOUNT);
				job.progress = next;
				if (next >= 100) {
					completeJobAtomically(locationKey, job);
				}
			}
		}, PROGRESS_INTERVAL_TICKS);
	} catch (err) {
		console.error('[Ultium Craft] Failed to start combiner progress interval:', err);
	}

	try {
		world.afterEvents.playerInteractWithBlock.subscribe(event => {
			const { player, block } = event;
			if (!player || block?.typeId !== COMBINER_BLOCK_ID) return;
			const loc = block.location;
			const key = `${block.dimension.id}:${loc.x},${loc.y},${loc.z}`;
			system.run(() => openCombinerUI(player, key));
		});
	} catch (err) {
		console.error('[Ultium Craft] Failed to subscribe to playerInteractWithBlock:', err);
	}

	try {
		world.afterEvents.itemCompleteUse.subscribe(event => {
			const { source, itemStack } = event;
			if (!source || source.typeId !== 'minecraft:player') return;
			if (itemStack?.typeId !== COMBINED_POTION_ID) return;

			const lore = typeof itemStack.getLore === 'function' ? itemStack.getLore() : [];
			const effects = parseEffectLore(lore);
			if (effects.length === 0) return;

			for (const eff of effects) {
				try {
					source.addEffect(eff.id, eff.ticks, {
						amplifier: eff.amp,
						showParticles: true,
					});
				} catch (err) {
					console.error(`[Ultium Craft] Failed to apply effect "${eff.id}":`, err);
				}
			}
			source.sendMessage(`§d[Ultium] §fApplied §b${effects.length} §fcombined potion effect(s)!`);
		});
	} catch (err) {
		console.error('[Ultium Craft] Failed to subscribe to itemCompleteUse:', err);
	}
}
