/**
 * Ultium Craft — Potion Combiner (v1.7.3)
 * Block ID: `ultium:potion_combiner`
 * Output Item: `ultium:combined_potion` (effects encoded in lore `§8eff:<id>:<amp>:<ticks>`)
 *
 * 27-slot (3x9) zero-button layout with giant unclipped machine panels:
 *   Slot  4: Fuel slot (Top Middle, empty shows §o§v fuel gauge; tap to load/take back)
 *   Slot  9: Left vertical trim pipe (§o§s -> 24x72, layer 11, hover suppressed)
 *   Slot 11: Potion Input A (Left Middle, interactive layer 16; tap to load/take back)
 *   Slot 12: Arrow R / 4-frame Progress Bar R (§o§v -> 48x48, layer 12)
 *   Slot 13: Core (§o§x -> 64x64, layer 14) / Ready Combined Output (§o§v -> 48x48, layer 12; tap to claim)
 *   Slot 14: Arrow L / 4-frame Progress Bar L (§o§v -> 48x48, layer 12)
 *   Slot 15: Potion Input B (Right Middle, interactive layer 16; tap to load/take back)
 *   Slot 17: Right vertical trim pipe (§o§s -> 24x72, layer 11, hover suppressed)
 *   Slot 22: Giant machine backdrop plate (§o§p -> 164x56, layer 8, hover suppressed)
 *
 * Zero bottom control buttons — players close with the chest UI's built-in X button.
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
	// Atomically consume Fuel + Potion A + Potion B and store output in slot 13
	state.fuel = null;
	state.inputA = null;
	state.inputB = null;
	state.output = { effects: job.mergedEffects.length > 0 ? job.mergedEffects : merged };
	saveCombinerState(locationKey, state);
	combinerJobs.delete(locationKey);
}

// ---------------------------------------------------------------------------
// Potion Combiner Chest UI (27-slot zero-button direct-slot layout)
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

	const form = new ChestFormData('27').title('§l§5Potion Combiner');

	// Giant backdrop plate (layer 8 — behind all interactive slots & gauges, hover suppressed)
	// Centered horizontally on slot 22 across all 9 columns.
	form.button(22, PLATE_MARKER + ' ', [], TEX.bgTop, 1);

	// Vertical side trim pillars (layer 11 — exact vertical center of 3x9 grid, hover suppressed)
	form.button(9, PILLAR_MARKER + ' ', [], TEX.pillar, 1);
	form.button(17, PILLAR_MARKER + ' ', [], TEX.pillar, 1);

	// Slot 4: Fuel (Top Middle — direct tap to load or take back)
	if (state.fuel && fuelInfo) {
		form.button(
			4,
			`§6Fuel: §f${prettifyItemId(state.fuel.typeId)}`,
			[
				`${TIER_NAMES[fuelInfo.tier]}`,
				'',
				isCombining ? '§eTap to take back (cancels combine).' : '§cTap to take back fuel.',
			],
			state.fuel.typeId,
			1,
			0,
			true
		);
	} else {
		form.button(
			4,
			OVERSIZED_MARKER + '§6§lFuel Slot',
			[
				'§7Tap to load fuel from inventory.',
				'§aT1: §7Coal, Charcoal, Blaze Powder',
				'§eT2: §7Magma Cream, Ghast Tear, Lava',
				'§dT3: §7Dragon Breath, Echo Shard, Star',
			],
			TEX.fuelGauge,
			1
		);
	}

	// Slots 12 & 14: Oversized arrows -> 4-frame live Progress Bars while combining (§o§v -> 48x48, layer 12)
	if (isCombining) {
		form.button(
			12,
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
			14,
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
		form.button(12, OVERSIZED_MARKER + '§d→', arrowLoreA, TEX.arrowR, 1);
		form.button(14, OVERSIZED_MARKER + '§d←', arrowLoreB, TEX.arrowL, 1);
	}

	// Slot 11: Potion Input A (Left Middle — direct tap to load or take back)
	if (state.inputA) {
		form.button(
			11,
			`§bPotion A: §f${state.inputA.name}`,
			[
				...(state.inputA.effects ?? []).map(formatEffectLine),
				'',
				isCombining ? '§eTap to take back (cancels combine).' : '§cTap to take back Potion A.',
			],
			state.inputA.typeId === COMBINED_POTION_ID ? TEX.combinedPotion : state.inputA.typeId,
			1,
			0,
			state.inputA.isCombined
		);
	} else {
		form.button(
			11,
			'§b§lPotion A',
			['§7Tap to load a potion from inventory.'],
			TEX.add,
			1
		);
	}

	// Slot 13: Core (§o§x 64x64, layer 14) OR Ready Combined Potion Output (§o§v 48x48, layer 12)
	if (hasOutput) {
		const outEffects = state.output.effects;
		form.button(
			13,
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
			13,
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
			13,
			HUGE_MARKER + '§d§lCombiner Core',
			[
				hasBoth
					? `§7Required Fuel: ${TIER_NAMES[requiredTier]}`
					: '§7Tap Slots 11 & 15 to load potions.',
				hasBoth
					? `§7Loaded Fuel: ${fuelInfo ? TIER_NAMES[fuelInfo.tier] : '§cNone'}`
					: '§7Tap Slot 4 (top) to load fuel.',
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

	// Slot 15: Potion Input B (Right Middle — direct tap to load or take back)
	if (state.inputB) {
		form.button(
			15,
			`§bPotion B: §f${state.inputB.name}`,
			[
				...(state.inputB.effects ?? []).map(formatEffectLine),
				'',
				isCombining ? '§eTap to take back (cancels combine).' : '§cTap to take back Potion B.',
			],
			state.inputB.typeId === COMBINED_POTION_ID ? TEX.combinedPotion : state.inputB.typeId,
			1,
			0,
			state.inputB.isCombined
		);
	} else {
		form.button(
			15,
			'§b§lPotion B',
			['§7Tap to load a potion from inventory.'],
			TEX.add,
			1
		);
	}

	form.show(player).then(res => {
		if (res.canceled) return;
		const sel = res.selection;

		// Tap progress bars or decorative plates/pillars to refresh live state harmlessly
		if (sel === 9 || sel === 12 || sel === 14 || sel === 17 || sel === 22) {
			return openCombinerUI(player, locationKey);
		}

		// Slot 4: Load fuel when empty, take back fuel when filled
		if (sel === 4) {
			if (state.fuel) {
				combinerJobs.delete(locationKey);
				giveMaterial(player, state.fuel.typeId, 1);
				state.fuel = null;
				saveCombinerState(locationKey, state);
				return openCombinerUI(player, locationKey);
			}
			return openFuelPicker(player, locationKey);
		}

		// Slot 11: Load Potion A when empty, take back when filled
		if (sel === 11) {
			if (state.inputA) {
				combinerJobs.delete(locationKey);
				givePotionEntryBack(player, state.inputA);
				state.inputA = null;
				saveCombinerState(locationKey, state);
				return openCombinerUI(player, locationKey);
			}
			return openPotionPicker(player, locationKey, 'inputA');
		}

		// Slot 15: Load Potion B when empty, take back when filled
		if (sel === 15) {
			if (state.inputB) {
				combinerJobs.delete(locationKey);
				givePotionEntryBack(player, state.inputB);
				state.inputB = null;
				saveCombinerState(locationKey, state);
				return openCombinerUI(player, locationKey);
			}
			return openPotionPicker(player, locationKey, 'inputB');
		}

		// Slot 13: Claim ready combined potion output OR refresh/report status
		if (sel === 13) {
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
				player.sendMessage('§c[Combiner] Load both Potion A (slot 11) and Potion B (slot 15) first.');
			} else if (!live.fuel || !FUEL_TIERS[live.fuel.typeId]) {
				player.sendMessage('§c[Combiner] Load Fuel in slot 4 (top middle) first.');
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
		player.sendMessage('§c[Combiner] No valid fuel found in inventory (T1: Coal/Charcoal/Blaze Powder, T2: Magma Cream/Ghast Tear/Lava Bucket, T3: Dragon Breath/Echo Shard/Nether Star).');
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
