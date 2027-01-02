/**
 * Ultium Craft — Chest UIs (v1.6.0)
 * Uses direct custom RP texture paths (`textures/items/ultium_*`) so icons are
 * completely immune to Bedrock 26.33 numeric item-ID shifts in Chest-UI.
 *
 * UIs included:
 *   - /ultium:sell (54-slot double chest; truly empty queue slots + Add Item button)
 *   - /ultium:auction (alphabetical sort, Search + NPC/quick filters, multi-item bundles)
 *   - Set Price sub-UI (stacked Money + Shards + EMC + unlimited materials)
 *   - /ultium:vault [owner] [code] (multi-page chunked storage, Buy Next Page, Privacy Settings)
 *   - /ultium:admin (Admin/Owner hub: Economy, Roles, Auctions, Vault Inspector, Server Settings)
 *   - /ultium:stats [player] (54-slot double chest)
 */

import { world } from '@minecraft/server';
import { ActionFormData, ModalFormData } from '@minecraft/server-ui';
import { ChestFormData } from '../extensions/forms.js';
import {
	sellQueues,
	getAuctionDraft,
	resetAuctionDraft,
	hasAnyPrice,
	getAuctionItems,
	getAuctions,
	saveAuctions,
	generateAuctionId,
	getPlayerStats,
	updatePlayerStats,
	getSellPrice,
	countMaterial,
	removeMaterial,
	giveMaterial,
	getInventorySummary,
	getServerConfig,
	saveServerConfig,
	getPlayerVault,
	savePlayerVault,
	addVaultPage,
	canAccessVaultPage,
	getVaultOwnersRegistry,
	resolveVaultOwnerId,
	VAULT_SLOTS_PER_PAGE,
	formatNumber,
	formatDuration,
	formatPriceLines,
	prettifyItemId,
	SHARD_INTERVAL_SECONDS,
} from './data.js';
import { getPlayerRoles } from './roles.js';

// Custom Ultium Craft RP textures (immune to Bedrock 26.33 numeric ID shifts)
const TEX = {
	blank: 'textures/items/ultium_blank',
	prev: 'textures/items/ultium_prev',
	next: 'textures/items/ultium_next',
	exit: 'textures/items/ultium_exit',
	confirm: 'textures/items/ultium_confirm',
	cancel: 'textures/items/ultium_cancel',
	search: 'textures/items/ultium_search',
	settings: 'textures/items/ultium_settings',
	price: 'textures/items/ultium_price',
	admin: 'textures/items/ultium_admin',
	vault: 'textures/items/ultium_vault',
	buyPage: 'textures/items/ultium_buy_page',
	add: 'textures/items/ultium_add',
	bundle: 'textures/items/ultium_bundle',
};

// ===========================================================================
// /ultium:sell — 54-slot Double Chest (Layout.txt)
//   Empty queue slots are left genuinely EMPTY (no light_gray_stained_glass_pane).
//   Because Chest-UI hides empty buttons (text === ''), slot 51 holds a dedicated
//   "+ Add Item" button while tapping any queued item removes it.
//   Slots 0–35, 36–41, 45–50: Open item queue slots (48 slots)
//   Slots 42–44: Blank (transparent)
//   Slot 51: Add Item button
//   Slot 52: Exit button
//   Slot 53: Confirm Sell button
// ===========================================================================

const SELL_OPEN_SLOTS = [
	...Array.from({ length: 36 }, (_, i) => i),
	36, 37, 38, 39, 40, 41,
	45, 46, 47, 48, 49, 50,
];
const SELL_BLANK_SLOTS = [42, 43, 44];
const SELL_ADD_SLOT = 51;
const SELL_EXIT_SLOT = 52;
const SELL_CONFIRM_SLOT = 53;

function computeSellTotal(queue) {
	return queue.reduce((sum, entry) => sum + getSellPrice(entry.typeId) * entry.amount, 0);
}

export function openSellUI(player) {
	if (!sellQueues.has(player.id)) sellQueues.set(player.id, []);
	const queue = sellQueues.get(player.id);
	const totalValue = computeSellTotal(queue);

	const form = new ChestFormData('54').title('§l§6Ultium §8| §eSell Items');

	// Render ONLY queued items — empty queue slots stay completely empty!
	for (let i = 0; i < queue.length && i < SELL_OPEN_SLOTS.length; i++) {
		const slot = SELL_OPEN_SLOTS[i];
		const entry = queue[i];
		const unit = getSellPrice(entry.typeId);
		form.button(
			slot,
			`§f${prettifyItemId(entry.typeId)} §7x${formatNumber(entry.amount)}`,
			[
				`§8${entry.typeId}`,
				`§aUnit: §f$${formatNumber(unit)}`,
				`§aSubtotal: §f$${formatNumber(unit * entry.amount)}`,
				'',
				'§cTap to remove from queue',
			],
			entry.typeId,
			Math.min(Math.max(entry.amount, 1), 99)
		);
	}

	// Transparent blanks
	for (const slot of SELL_BLANK_SLOTS) {
		form.button(slot, ' ', [], TEX.blank, 1);
	}

	// Dedicated Add Item button (since empty slots in Chest-UI are non-clickable)
	form.button(
		SELL_ADD_SLOT,
		'§b§l+ Add Item',
		[
			`§7Queued: §f${queue.length}/${SELL_OPEN_SLOTS.length}`,
			'§7Tap to add items from inventory.',
		],
		TEX.add,
		1
	);

	form.button(SELL_EXIT_SLOT, '§c§lExit', ['§7Close without selling'], TEX.exit, 1);

	form.button(
		SELL_CONFIRM_SLOT,
		'§a§lConfirm Sell',
		[
			`§7Queued items: §f${queue.length}`,
			`§7Total payout: §a$${formatNumber(totalValue)}`,
			'',
			queue.length > 0 ? '§eTap to sell all queued items!' : '§cQueue is empty.',
		],
		TEX.confirm,
		1,
		0,
		queue.length > 0
	);

	form.show(player).then(response => {
		if (response.canceled) return;
		const sel = response.selection;

		if (sel === SELL_EXIT_SLOT) return;
		if (sel === SELL_ADD_SLOT) return openSellItemPicker(player);

		if (sel === SELL_CONFIRM_SLOT) {
			if (queue.length === 0) {
				player.sendMessage('§c[Ultium] Your sell queue is empty.');
				return openSellUI(player);
			}
			const totalsById = new Map();
			for (const entry of queue) {
				totalsById.set(entry.typeId, (totalsById.get(entry.typeId) ?? 0) + entry.amount);
			}
			for (const [typeId, needed] of totalsById.entries()) {
				const owned = countMaterial(player, typeId);
				if (owned < needed) {
					player.sendMessage(
						`§c[Ultium] Not enough ${prettifyItemId(typeId)} (need ${formatNumber(needed)}, have ${formatNumber(owned)}).`
					);
					return openSellUI(player);
				}
			}

			let payout = 0;
			let soldCount = 0;
			for (const [typeId, amt] of totalsById.entries()) {
				if (removeMaterial(player, typeId, amt)) {
					payout += getSellPrice(typeId) * amt;
					soldCount += amt;
				}
			}
			sellQueues.set(player.id, []);
			updatePlayerStats(player, s => { s.money += payout; });
			player.sendMessage(
				`§a[Ultium] §fSold §e${formatNumber(soldCount)} §fitem(s) for §a$${formatNumber(payout)}§f!`
			);
			return;
		}

		const openIdx = SELL_OPEN_SLOTS.indexOf(sel);
		if (openIdx !== -1 && queue[openIdx]) {
			queue.splice(openIdx, 1);
			return openSellUI(player);
		}
		return openSellUI(player);
	});
}

function openSellItemPicker(player) {
	const queue = sellQueues.get(player.id) ?? [];
	const invSummary = getInventorySummary(player);
	for (const entry of queue) {
		const left = (invSummary.get(entry.typeId) ?? 0) - entry.amount;
		if (left <= 0) invSummary.delete(entry.typeId);
		else invSummary.set(entry.typeId, left);
	}

	const entries = [...invSummary.entries()].sort((a, b) =>
		prettifyItemId(a[0]).localeCompare(prettifyItemId(b[0]))
	);
	if (entries.length === 0) {
		player.sendMessage('§c[Ultium] You have no available items to add.');
		return openSellUI(player);
	}

	const picker = new ActionFormData()
		.title('§l§6Pick Item to Sell')
		.body('Select an item from your inventory to queue:');

	for (const [typeId, amount] of entries) {
		picker.button(`${prettifyItemId(typeId)} (x${formatNumber(amount)})\n§a$${formatNumber(getSellPrice(typeId))} each`);
	}
	picker.button('§cBack');

	picker.show(player).then(res => {
		if (res.canceled || res.selection >= entries.length) return openSellUI(player);
		const [typeId, available] = entries[res.selection];

		const qtyModal = new ModalFormData()
			.title(`Queue ${prettifyItemId(typeId)}`)
			.textField(`Amount to sell (max ${formatNumber(available)}):`, String(available), {
				defaultValue: String(available),
			});

		qtyModal.show(player).then(qRes => {
			if (qRes.canceled) return openSellUI(player);
			const qty = Math.floor(Number(qRes.formValues[0]));
			if (!Number.isFinite(qty) || qty <= 0 || qty > available) {
				player.sendMessage(`§c[Ultium] Enter a number between 1 and ${formatNumber(available)}.`);
				return openSellUI(player);
			}
			if (queue.length >= SELL_OPEN_SLOTS.length) {
				player.sendMessage('§c[Ultium] Your sell queue is full.');
				return openSellUI(player);
			}
			queue.push({ typeId, amount: qty });
			return openSellUI(player);
		});
	});
}

// ===========================================================================
// /ultium:auction — 54-slot Double Chest
//   - Alphabetical sort by primary item display name
//   - Search button (slot 48) with quick category filters + Custom Text Search
//   - Multi-item bundle listings (backward-compatible with single-item listings)
//   Slots 0–35: Active listings (paginated)
//   Slots 36–44: Blank separator row
//   Slot 45: Previous Page
//   Slot 46: Exit
//   Slot 47: Clear Search (when filtered) / Blank
//   Slot 48: Search button
//   Slot 49: Blank
//   Slot 50: Sell Bundle (SL1) — opens Multi-Item Bundle sub-UI
//   Slot 51: Set Price (S1) — opens Set Price sub-UI
//   Slot 52: Confirm Listing (C2)
//   Slot 53: Next Page
// ===========================================================================

const AUC_PER_PAGE = 36;
const AUC_PREV_SLOT = 45;
const AUC_EXIT_SLOT = 46;
const AUC_CLEAR_SEARCH_SLOT = 47;
const AUC_SEARCH_SLOT = 48;
const AUC_SELL_SLOT = 50;
const AUC_SET_PRICE_SLOT = 51;
const AUC_CONFIRM_SLOT = 52;
const AUC_NEXT_SLOT = 53;

function getFilteredSortedAuctions(searchTerm) {
	const raw = getAuctions();
	const query = String(searchTerm ?? '').trim().toLowerCase();

	const filtered = raw.filter(auc => {
		if (!query) return true;
		const items = getAuctionItems(auc);
		if (auc.sellerName?.toLowerCase().includes(query)) return true;
		return items.some(
			it =>
				it.typeId.toLowerCase().includes(query) ||
				prettifyItemId(it.typeId).toLowerCase().includes(query)
		);
	});

	filtered.sort((a, b) => {
		const aName = prettifyItemId(getAuctionItems(a)[0]?.typeId ?? '');
		const bName = prettifyItemId(getAuctionItems(b)[0]?.typeId ?? '');
		return aName.localeCompare(bName);
	});

	return filtered;
}

export function openAuctionUI(player) {
	const draft = getAuctionDraft(player.id);
	const auctions = getFilteredSortedAuctions(draft.search);
	const totalPages = Math.max(1, Math.ceil(auctions.length / AUC_PER_PAGE));
	if (draft.page >= totalPages) draft.page = totalPages - 1;
	if (draft.page < 0) draft.page = 0;

	const start = draft.page * AUC_PER_PAGE;
	const pageItems = auctions.slice(start, start + AUC_PER_PAGE);

	const filterLabel = draft.search ? ` §e[${draft.search}]` : '';
	const form = new ChestFormData('54').title(
		`§l§6Auctions §8(${draft.page + 1}/${totalPages})${filterLabel}`
	);

	// Slots 0–35: Active listings (alphabetical)
	for (let i = 0; i < pageItems.length; i++) {
		const auc = pageItems[i];
		const items = getAuctionItems(auc);
		const first = items[0] ?? { typeId: 'minecraft:chest', amount: 1 };
		const isBundle = items.length > 1;
		const isMine = auc.sellerId === player.id;

		const title = isBundle
			? `§6Bundle: §f${prettifyItemId(first.typeId)} §7(+${items.length - 1} more)`
			: `§f${prettifyItemId(first.typeId)} §7x${formatNumber(first.amount)}`;

		const itemLines = items.map(
			it => `§b- ${prettifyItemId(it.typeId)} §7x${formatNumber(it.amount)}`
		);

		form.button(
			i,
			title,
			[
				`§8Seller: §f${auc.sellerName}`,
				'§7--- Items ---',
				...itemLines.slice(0, 6),
				...(itemLines.length > 6 ? [`§8...and ${itemLines.length - 6} more`] : []),
				'§7--- Price ---',
				...formatPriceLines(auc.price),
				'',
				isMine ? '§eYour listing (tap to cancel)' : '§aTap to inspect & buy',
			],
			isBundle ? TEX.bundle : first.typeId,
			isBundle ? 1 : Math.min(Math.max(first.amount, 1), 99)
		);
	}

	// Row 5 separator blanks
	for (let s = 36; s <= 44; s++) {
		form.button(s, ' ', [], TEX.blank, 1);
	}

	form.button(
		AUC_PREV_SLOT,
		draft.page > 0 ? '§ePrevious Page' : '§8Previous Page',
		[`§7Page ${draft.page + 1} / ${totalPages}`],
		TEX.prev,
		1
	);

	form.button(AUC_EXIT_SLOT, '§c§lExit', ['§7Close Auction House'], TEX.exit, 1);

	if (draft.search) {
		form.button(
			AUC_CLEAR_SEARCH_SLOT,
			'§c§lClear Search',
			[`§7Current filter: §f${draft.search}`, '§eTap to show all listings.'],
			TEX.cancel,
			1
		);
	} else {
		form.button(AUC_CLEAR_SEARCH_SLOT, ' ', [], TEX.blank, 1);
	}

	form.button(
		AUC_SEARCH_SLOT,
		'§b§lSearch Listings',
		[
			draft.search ? `§7Active: §e${draft.search}` : '§7Filter by category or keyword',
			'§8(Sorted alphabetically)',
		],
		TEX.search,
		1
	);

	form.button(49, ' ', [], TEX.blank, 1);

	// Slot 50: SL1 Multi-item Sell Bundle
	const bundleCount = draft.items.length;
	form.button(
		AUC_SELL_SLOT,
		bundleCount > 0 ? `§b§lSell Bundle (${bundleCount})` : '§b§lSell Items (SL1)',
		[
			...(bundleCount > 0
				? draft.items.slice(0, 6).map(it => `§f- ${prettifyItemId(it.typeId)} §7x${formatNumber(it.amount)}`)
				: ['§7No items selected yet.']),
			...(bundleCount > 6 ? [`§8...and ${bundleCount - 6} more`] : []),
			'',
			'§eTap to add/remove items.',
		],
		bundleCount > 0 ? TEX.bundle : TEX.add,
		1,
		0,
		bundleCount > 0
	);

	// Slot 51: S1 Set Price
	form.button(
		AUC_SET_PRICE_SLOT,
		'§6§lSet Price (S1)',
		[...formatPriceLines(draft.price), '', '§eTap to edit stacked prices'],
		TEX.price,
		1,
		0,
		hasAnyPrice(draft.price)
	);

	// Slot 52: C2 Confirm Listing
	const ready = bundleCount > 0 && hasAnyPrice(draft.price);
	form.button(
		AUC_CONFIRM_SLOT,
		ready ? '§a§lConfirm Listing' : '§7Confirm Listing',
		[
			bundleCount > 0 ? `§7Items queued: §f${bundleCount}` : '§cAdd items in SL1 first',
			hasAnyPrice(draft.price) ? '§aPrice configured' : '§cSet price in S1 first',
			'',
			ready ? '§eTap to post auction!' : '§8Set items and price first.',
		],
		TEX.confirm,
		1,
		0,
		ready
	);

	form.button(
		AUC_NEXT_SLOT,
		draft.page + 1 < totalPages ? '§eNext Page' : '§8Next Page',
		[`§7Page ${draft.page + 1} / ${totalPages}`],
		TEX.next,
		1
	);

	form.show(player).then(response => {
		if (response.canceled) return;
		const sel = response.selection;

		if (sel === AUC_EXIT_SLOT) return;
		if (sel === AUC_PREV_SLOT) {
			if (draft.page > 0) draft.page -= 1;
			return openAuctionUI(player);
		}
		if (sel === AUC_NEXT_SLOT) {
			if (draft.page + 1 < totalPages) draft.page += 1;
			return openAuctionUI(player);
		}
		if (sel === AUC_CLEAR_SEARCH_SLOT && draft.search) {
			draft.search = '';
			draft.page = 0;
			return openAuctionUI(player);
		}
		if (sel === AUC_SEARCH_SLOT) return openAuctionSearchUI(player);
		if (sel === AUC_SELL_SLOT) return openAuctionBundleUI(player);
		if (sel === AUC_SET_PRICE_SLOT) return openSetPriceUI(player);

		if (sel === AUC_CONFIRM_SLOT) {
			if (draft.items.length === 0) {
				player.sendMessage('§c[Ultium] Add at least one item in SL1 first.');
				return openAuctionUI(player);
			}
			if (!hasAnyPrice(draft.price)) {
				player.sendMessage('§c[Ultium] Set at least one price entry in S1 first.');
				return openAuctionUI(player);
			}
			// Aggregate & verify player owns ALL bundled items
			const totals = new Map();
			for (const it of draft.items) {
				totals.set(it.typeId, (totals.get(it.typeId) ?? 0) + it.amount);
			}
			for (const [typeId, needed] of totals.entries()) {
				const owned = countMaterial(player, typeId);
				if (owned < needed) {
					player.sendMessage(
						`§c[Ultium] Not enough ${prettifyItemId(typeId)} (need ${formatNumber(needed)}, have ${formatNumber(owned)}).`
					);
					return openAuctionUI(player);
				}
			}
			for (const [typeId, needed] of totals.entries()) {
				removeMaterial(player, typeId, needed);
			}

			const list = getAuctions();
			list.push({
				id: generateAuctionId(),
				sellerId: player.id,
				sellerName: player.name,
				items: draft.items.map(it => ({ ...it })),
				price: {
					money: draft.price.money ?? 0,
					shards: draft.price.shards ?? 0,
					emc: draft.price.emc ?? 0,
					materials: (draft.price.materials ?? []).map(m => ({ ...m })),
				},
				createdAt: Date.now(),
			});
			saveAuctions(list);
			resetAuctionDraft(player.id);
			player.sendMessage('§a[Ultium] §fYour auction listing is now live!');
			return openAuctionUI(player);
		}

		if (sel >= 0 && sel < pageItems.length) {
			return openAuctionConfirmBuy(player, pageItems[sel].id);
		}

		return openAuctionUI(player);
	});
}

/**
 * Auction Search Screen:
 * Bedrock NPC dialogue UI (`BP/dialogue/auction_search.json`) only supports buttons
 * (no free-text input). This screen mirrors those quick-filter buttons AND includes
 * a Custom Text Search button via ModalFormData for typed keyword/item-ID search.
 */
function openAuctionSearchUI(player) {
	const draft = getAuctionDraft(player.id);
	const form = new ActionFormData()
		.title('§l§6Auction Search')
		.body(
			'Pick a quick filter or type a custom search keyword.\n' +
			'§7(NPC dialogue scene also available at BP/dialogue/auction_search.json)'
		)
		.button('§aAll Listings (Clear Filter)')
		.button('§bCustom Text Search (Type Keyword)')
		.button('§eOres & Gems (diamond)')
		.button('§eConcrete & Blocks (concrete)')
		.button('§eNetherite Gear (netherite)')
		.button('§eFood & Farming (golden)')
		.button('§cBack');

	form.show(player).then(res => {
		if (res.canceled || res.selection === 6) return openAuctionUI(player);
		if (res.selection === 0) {
			draft.search = '';
			draft.page = 0;
			return openAuctionUI(player);
		}
		if (res.selection === 1) {
			const modal = new ModalFormData()
				.title('Search Auctions')
				.textField('Item name, ID, or seller:', 'diamond', {
					defaultValue: draft.search || '',
				});
			return modal.show(player).then(mRes => {
				if (!mRes.canceled) {
					draft.search = String(mRes.formValues[0] ?? '').trim();
					draft.page = 0;
				}
				return openAuctionUI(player);
			});
		}
		const presets = { 2: 'diamond', 3: 'concrete', 4: 'netherite', 5: 'golden' };
		draft.search = presets[res.selection] ?? '';
		draft.page = 0;
		return openAuctionUI(player);
	});
}

/** Multi-Item Bundle sub-UI (opened from SL1 in /ultium:auction). */
function openAuctionBundleUI(player) {
	const draft = getAuctionDraft(player.id);
	const form = new ChestFormData('54').title(
		`§l§6Auction Bundle §8(${draft.items.length}/36)`
	);

	for (let i = 0; i < draft.items.length && i < 36; i++) {
		const it = draft.items[i];
		form.button(
			i,
			`§f${prettifyItemId(it.typeId)} §7x${formatNumber(it.amount)}`,
			[`§8${it.typeId}`, '', '§cTap to remove from bundle'],
			it.typeId,
			Math.min(Math.max(it.amount, 1), 99)
		);
	}

	for (let s = 36; s <= 44; s++) form.button(s, ' ', [], TEX.blank, 1);

	form.button(45, '§b§l+ Add Item', ['§7Add another item stack', '§7from your inventory.'], TEX.add, 1);
	for (let s = 46; s <= 51; s++) form.button(s, ' ', [], TEX.blank, 1);
	form.button(52, '§c§lClear Bundle', ['§7Remove all queued items.'], TEX.cancel, 1);
	form.button(53, '§a§lBack / Save', ['§7Return to /ultium:auction'], TEX.confirm, 1, 0, true);

	form.show(player).then(res => {
		if (res.canceled || res.selection === 53) return openAuctionUI(player);
		const sel = res.selection;

		if (sel === 52) {
			draft.items = [];
			return openAuctionBundleUI(player);
		}
		if (sel === 45) return openAuctionBundleItemPicker(player);

		if (sel >= 0 && sel < draft.items.length) {
			draft.items.splice(sel, 1);
			return openAuctionBundleUI(player);
		}
		return openAuctionBundleUI(player);
	});
}

function openAuctionBundleItemPicker(player) {
	const draft = getAuctionDraft(player.id);
	const invSummary = getInventorySummary(player);
	for (const it of draft.items) {
		const left = (invSummary.get(it.typeId) ?? 0) - it.amount;
		if (left <= 0) invSummary.delete(it.typeId);
		else invSummary.set(it.typeId, left);
	}

	const entries = [...invSummary.entries()].sort((a, b) =>
		prettifyItemId(a[0]).localeCompare(prettifyItemId(b[0]))
	);
	if (entries.length === 0) {
		player.sendMessage('§c[Ultium] No available items left in inventory.');
		return openAuctionBundleUI(player);
	}

	const picker = new ActionFormData()
		.title('§l§6Add Item to Bundle')
		.body('Select an item from your inventory:');

	for (const [typeId, amount] of entries) {
		picker.button(`${prettifyItemId(typeId)} (x${formatNumber(amount)})`);
	}
	picker.button('§cBack');

	picker.show(player).then(res => {
		if (res.canceled || res.selection >= entries.length) return openAuctionBundleUI(player);
		const [typeId, available] = entries[res.selection];

		const qtyModal = new ModalFormData()
			.title(`Add ${prettifyItemId(typeId)}`)
			.textField(`Quantity (max ${formatNumber(available)}):`, String(available), {
				defaultValue: String(available),
			});

		qtyModal.show(player).then(qRes => {
			if (qRes.canceled) return openAuctionBundleUI(player);
			const qty = Math.floor(Number(qRes.formValues[0]));
			if (!Number.isFinite(qty) || qty <= 0 || qty > available) {
				player.sendMessage(`§c[Ultium] Enter a number between 1 and ${formatNumber(available)}.`);
				return openAuctionBundleUI(player);
			}
			if (draft.items.length >= 36) {
				player.sendMessage('§c[Ultium] Bundle is full (max 36 entries).');
				return openAuctionBundleUI(player);
			}
			draft.items.push({ typeId, amount: qty });
			return openAuctionBundleUI(player);
		});
	});
}

function openAuctionConfirmBuy(player, auctionId) {
	const auctions = getAuctions();
	const auc = auctions.find(a => a.id === auctionId);
	if (!auc) {
		player.sendMessage('§c[Ultium] That listing is no longer available.');
		return openAuctionUI(player);
	}
	const items = getAuctionItems(auc);
	const isMine = auc.sellerId === player.id;

	const itemText = items
		.map(it => `§b- ${prettifyItemId(it.typeId)} x${formatNumber(it.amount)} §8(${it.typeId})`)
		.join('\n');
	const breakdown = formatPriceLines(auc.price).join('\n');

	const confirm = new ActionFormData()
		.title(isMine ? '§l§eManage Listing' : '§l§6Confirm Purchase')
		.body(
			`§fSeller: §e${auc.sellerName}\n\n` +
			`§l§7Items Included (${items.length}):\n${itemText}\n\n` +
			`§l§7Price Breakdown:\n${breakdown}`
		);

	if (isMine) {
		confirm.button('§cCancel Listing & Return Items');
		confirm.button('§7Back');
	} else {
		confirm.button('§a§lBuy Now');
		confirm.button('§cCancel');
	}

	confirm.show(player).then(res => {
		if (res.canceled || res.selection !== 0) return openAuctionUI(player);

		const latest = getAuctions();
		const liveIdx = latest.findIndex(a => a.id === auctionId);
		if (liveIdx === -1) {
			player.sendMessage('§c[Ultium] That listing was already sold or removed.');
			return openAuctionUI(player);
		}
		const live = latest[liveIdx];
		const liveItems = getAuctionItems(live);

		if (isMine) {
			latest.splice(liveIdx, 1);
			saveAuctions(latest);
			for (const it of liveItems) giveMaterial(player, it.typeId, it.amount);
			player.sendMessage(`§e[Ultium] §fListing canceled. Returned ${liveItems.length} item stack(s).`);
			return openAuctionUI(player);
		}

		const buyerStats = getPlayerStats(player);
		const price = live.price;
		if (buyerStats.money < (price.money ?? 0)) {
			player.sendMessage(`§c[Ultium] Need $${formatNumber(price.money)} Money.`);
			return openAuctionUI(player);
		}
		if (buyerStats.shards < (price.shards ?? 0)) {
			player.sendMessage(`§c[Ultium] Need ${formatNumber(price.shards)} Shards.`);
			return openAuctionUI(player);
		}
		if (buyerStats.emc < (price.emc ?? 0)) {
			player.sendMessage(`§c[Ultium] Need ${formatNumber(price.emc)} EMC.`);
			return openAuctionUI(player);
		}
		for (const mat of price.materials ?? []) {
			const owned = countMaterial(player, mat.typeId);
			if (owned < mat.amount) {
				player.sendMessage(
					`§c[Ultium] Need ${formatNumber(mat.amount)} ${prettifyItemId(mat.typeId)} (have ${formatNumber(owned)}).`
				);
				return openAuctionUI(player);
			}
		}

		updatePlayerStats(player, s => {
			s.money -= price.money ?? 0;
			s.shards -= price.shards ?? 0;
			s.emc -= price.emc ?? 0;
			s.auctionsBought += 1;
		});
		for (const mat of price.materials ?? []) removeMaterial(player, mat.typeId, mat.amount);
		for (const it of liveItems) giveMaterial(player, it.typeId, it.amount);

		latest.splice(liveIdx, 1);
		saveAuctions(latest);

		const seller = world.getAllPlayers().find(p => p.id === live.sellerId);
		if (seller) {
			updatePlayerStats(seller, s => {
				s.money += price.money ?? 0;
				s.shards += price.shards ?? 0;
				s.emc += price.emc ?? 0;
				s.auctionsSold += 1;
			});
			for (const mat of price.materials ?? []) giveMaterial(seller, mat.typeId, mat.amount);
			seller.sendMessage(`§a[Ultium] §f${player.name} bought your auction listing!`);
		}

		player.sendMessage(`§a[Ultium] §fPurchase complete! Received ${liveItems.length} item stack(s).`);
		return openAuctionUI(player);
	});
}

// ===========================================================================
// Set Price sub-UI — 54-slot Chest UI (opened from S1 inside /ultium:auction)
// ===========================================================================

export function openSetPriceUI(player) {
	const draft = getAuctionDraft(player.id);
	const price = draft.price;
	const form = new ChestFormData('54').title('§l§6Set Auction Price');
	const slotActions = [];

	const addEntry = (texture, title, lore, action, stackVisual = 1) => {
		if (slotActions.length >= 36) return;
		const slot = slotActions.length;
		slotActions.push(action);
		form.button(slot, title, lore, texture, stackVisual);
	};

	if ((price.money ?? 0) > 0) {
		addEntry(TEX.price, `§aMoney: §f$${formatNumber(price.money)}`, ['§7Tap to edit or remove.'], { kind: 'money' });
	}
	if ((price.shards ?? 0) > 0) {
		addEntry('minecraft:amethyst_shard', `§dShards: §f${formatNumber(price.shards)}`, ['§7Tap to edit or remove.'], { kind: 'shards' });
	}
	if ((price.emc ?? 0) > 0) {
		addEntry('minecraft:nether_star', `§bEMC: §f${formatNumber(price.emc)}`, ['§7Tap to edit or remove.'], { kind: 'emc' });
	}
	for (let i = 0; i < (price.materials ?? []).length; i++) {
		const mat = price.materials[i];
		addEntry(
			mat.typeId,
			`§e${prettifyItemId(mat.typeId)}: §f${formatNumber(mat.amount)}`,
			[`§8${mat.typeId}`, '§7Tap to edit or remove.'],
			{ kind: 'material', index: i },
			Math.min(Math.max(mat.amount, 1), 99)
		);
	}

	for (let s = 36; s <= 44; s++) form.button(s, ' ', [], TEX.blank, 1);

	form.button(45, '§a§lAdd / Set Money', [`§7Current: §f$${formatNumber(price.money)}`], TEX.price, 1);
	form.button(46, '§d§lAdd / Set Shards', [`§7Current: §f${formatNumber(price.shards)}`], 'minecraft:amethyst_shard', 1);
	form.button(47, '§b§lAdd / Set EMC', [`§7Current: §f${formatNumber(price.emc)}`], 'minecraft:nether_star', 1);
	form.button(48, '§e§lAdd Material', ['§7Enter any item ID + quantity'], TEX.add, 1);
	form.button(49, '§6§lPick From Inventory', ['§7Quick-pick from inventory'], TEX.bundle, 1);
	form.button(50, ' ', [], TEX.blank, 1);
	form.button(51, ' ', [], TEX.blank, 1);
	form.button(52, '§c§lClear Price', ['§7Remove all price entries.'], TEX.cancel, 1);
	form.button(53, '§a§lBack / Save', ['§7Return to /ultium:auction'], TEX.confirm, 1, 0, true);

	form.show(player).then(res => {
		if (res.canceled || res.selection === 53) return openAuctionUI(player);
		const sel = res.selection;

		if (sel === 52) {
			draft.price = { money: 0, shards: 0, emc: 0, materials: [] };
			return openSetPriceUI(player);
		}
		if (sel === 45) return promptCurrencyAmount(player, 'money', 'Money', price.money);
		if (sel === 46) return promptCurrencyAmount(player, 'shards', 'Shards', price.shards);
		if (sel === 47) return promptCurrencyAmount(player, 'emc', 'EMC', price.emc);
		if (sel === 48) return promptAddMaterial(player);
		if (sel === 49) return openPriceMaterialInventoryPicker(player);

		if (sel >= 0 && sel < slotActions.length) {
			const entry = slotActions[sel];
			if (entry.kind === 'material') return promptEditMaterialEntry(player, entry.index);
			const label = entry.kind === 'money' ? 'Money' : entry.kind === 'shards' ? 'Shards' : 'EMC';
			return promptCurrencyAmount(player, entry.kind, label, price[entry.kind]);
		}
		return openSetPriceUI(player);
	});
}

function promptCurrencyAmount(player, field, label, current) {
	const draft = getAuctionDraft(player.id);
	const modal = new ModalFormData()
		.title(`Set ${label} Price`)
		.textField('Amount (enter 0 to remove):', String(current ?? 0), {
			defaultValue: String(current ?? 0),
		});

	modal.show(player).then(res => {
		if (res.canceled) return openSetPriceUI(player);
		const val = Math.floor(Number(res.formValues[0]));
		if (!Number.isFinite(val) || val < 0) {
			player.sendMessage('§c[Ultium] Please enter 0 or a positive whole number.');
			return openSetPriceUI(player);
		}
		draft.price[field] = val;
		return openSetPriceUI(player);
	});
}

function promptAddMaterial(player, defaultId = 'minecraft:gray_concrete') {
	const draft = getAuctionDraft(player.id);
	const modal = new ModalFormData()
		.title('Add Material Requirement')
		.textField('Item ID (vanilla or modded):', 'minecraft:gray_concrete', {
			defaultValue: defaultId,
		})
		.textField('Quantity:', '20000', { defaultValue: '1' });

	modal.show(player).then(res => {
		if (res.canceled) return openSetPriceUI(player);
		const typeId = String(res.formValues[0] ?? '').trim().toLowerCase();
		const qty = Math.floor(Number(res.formValues[1]));
		if (!typeId || !typeId.includes(':')) {
			player.sendMessage('§c[Ultium] Enter a valid namespaced item ID.');
			return openSetPriceUI(player);
		}
		if (!Number.isFinite(qty) || qty <= 0) {
			player.sendMessage('§c[Ultium] Quantity must be a positive whole number.');
			return openSetPriceUI(player);
		}
		const existing = draft.price.materials.find(m => m.typeId === typeId);
		if (existing) existing.amount = qty;
		else draft.price.materials.push({ typeId, amount: qty });
		return openSetPriceUI(player);
	});
}

function promptEditMaterialEntry(player, index) {
	const draft = getAuctionDraft(player.id);
	const entry = draft.price.materials[index];
	if (!entry) return openSetPriceUI(player);

	const modal = new ModalFormData()
		.title(`Edit ${prettifyItemId(entry.typeId)}`)
		.textField(`Quantity (0 to remove) — ${entry.typeId}:`, String(entry.amount), {
			defaultValue: String(entry.amount),
		});

	modal.show(player).then(res => {
		if (res.canceled) return openSetPriceUI(player);
		const qty = Math.floor(Number(res.formValues[0]));
		if (!Number.isFinite(qty) || qty < 0) {
			player.sendMessage('§c[Ultium] Please enter 0 or a positive whole number.');
			return openSetPriceUI(player);
		}
		if (qty === 0) draft.price.materials.splice(index, 1);
		else entry.amount = qty;
		return openSetPriceUI(player);
	});
}

function openPriceMaterialInventoryPicker(player) {
	const invSummary = getInventorySummary(player);
	const entries = [...invSummary.entries()];
	if (entries.length === 0) {
		player.sendMessage('§c[Ultium] Your inventory is empty.');
		return openSetPriceUI(player);
	}
	const picker = new ActionFormData()
		.title('§l§6Pick Material from Inventory')
		.body('Select an item type to add as a price requirement:');
	for (const [typeId, amount] of entries) {
		picker.button(`${prettifyItemId(typeId)} (have ${formatNumber(amount)})`);
	}
	picker.button('§cBack');
	picker.show(player).then(res => {
		if (res.canceled || res.selection >= entries.length) return openSetPriceUI(player);
		return promptAddMaterial(player, entries[res.selection][0]);
	});
}

// ===========================================================================
// /ultium:vault [owner] [code] — Multi-Page 54-slot Chest UI
// ===========================================================================

export function openVaultUI(viewer, ownerId = viewer.id, ownerName = viewer.name, pageIndex = 0, providedCode = '', adminBypass = false) {
	const vault = getPlayerVault(ownerId, ownerName);
	const totalPages = vault.pages.length;
	const safeIndex = Math.max(0, Math.min(pageIndex, totalPages - 1));
	const page = vault.pages[safeIndex];
	const isOwner = viewer.id === ownerId;

	if (!adminBypass) {
		const check = canAccessVaultPage(viewer, ownerId, page, providedCode);
		if (!check.allowed) {
			viewer.sendMessage(`§c[Ultium] Vault access denied: ${check.reason}`);
			return;
		}
	}

	const cfg = getServerConfig();
	const form = new ChestFormData('54').title(
		`§l§6${vault.ownerName}'s Vault §8(${safeIndex + 1}/${totalPages})`
	);

	// Slots 0–44: stored items (empty slots stay completely empty!)
	for (let i = 0; i < page.items.length && i < VAULT_SLOTS_PER_PAGE; i++) {
		const it = page.items[i];
		form.button(
			i,
			`§f${prettifyItemId(it.typeId)} §7x${formatNumber(it.amount)}`,
			[`§8${it.typeId}`, '', '§eTap to withdraw'],
			it.typeId,
			Math.min(Math.max(it.amount, 1), 99)
		);
	}

	// Row 6 controls (45–53)
	form.button(45, safeIndex > 0 ? '§ePrevious Page' : '§8Previous Page', [`§7Page ${safeIndex + 1} / ${totalPages}`], TEX.prev, 1);
	form.button(46, '§c§lExit', ['§7Close vault'], TEX.exit, 1);
	form.button(47, '§b§lDeposit Item', ['§7Store items from inventory', `§7Used: §f${page.items.length}/${VAULT_SLOTS_PER_PAGE}`], TEX.add, 1);
	form.button(48, ' ', [], TEX.blank, 1);
	form.button(49, ' ', [], TEX.blank, 1);
	form.button(50, '§6§lVisit Vault', ['§7Open another player\'s vault'], TEX.vault, 1);

	if (isOwner || adminBypass) {
		const modeLabel = page.access.mode === 'private' ? 'Private' : page.access.mode === 'selected' ? 'Selected Players' : 'Code Access';
		form.button(51, '§e§lSettings', [`§7Access: §f${modeLabel}`, '§8Tap to configure privacy'], TEX.settings, 1);
	} else {
		form.button(51, ' ', [], TEX.blank, 1);
	}

	form.button(52, ' ', [], TEX.blank, 1);

	if (safeIndex < totalPages - 1) {
		form.button(53, '§eNext Page', [`§7Page ${safeIndex + 1} / ${totalPages}`], TEX.next, 1);
	} else if (isOwner) {
		form.button(
			53,
			'§a§lBuy Next Page',
			[`§7Cost: §a$${formatNumber(cfg.vaultPageCost)}`, '§eTap to unlock a new page!'],
			TEX.buyPage,
			1,
			0,
			true
		);
	} else {
		form.button(53, ' ', [], TEX.blank, 1);
	}

	form.show(viewer).then(res => {
		if (res.canceled) return;
		const sel = res.selection;

		if (sel === 46) return;
		if (sel === 45) {
			if (safeIndex > 0) return openVaultUI(viewer, ownerId, vault.ownerName, safeIndex - 1, providedCode, adminBypass);
			return openVaultUI(viewer, ownerId, vault.ownerName, safeIndex, providedCode, adminBypass);
		}
		if (sel === 47) return openVaultDepositPicker(viewer, ownerId, vault.ownerName, safeIndex, providedCode, adminBypass);
		if (sel === 50) return promptVisitVault(viewer);
		if (sel === 51 && (isOwner || adminBypass)) {
			return openVaultSettingsUI(viewer, ownerId, vault.ownerName, safeIndex, providedCode, adminBypass);
		}
		if (sel === 53) {
			if (safeIndex < totalPages - 1) {
				return openVaultUI(viewer, ownerId, vault.ownerName, safeIndex + 1, providedCode, adminBypass);
			}
			if (isOwner) {
				const stats = getPlayerStats(viewer);
				const cost = getServerConfig().vaultPageCost;
				if (stats.money < cost) {
					viewer.sendMessage(`§c[Ultium] Need $${formatNumber(cost)} Money to buy another vault page.`);
					return openVaultUI(viewer, ownerId, vault.ownerName, safeIndex, providedCode, adminBypass);
				}
				updatePlayerStats(viewer, s => { s.money -= cost; });
				addVaultPage(ownerId, vault.ownerName);
				viewer.sendMessage(`§a[Ultium] §fPurchased Vault Page §e#${totalPages + 1}§f for §a$${formatNumber(cost)}§f!`);
				return openVaultUI(viewer, ownerId, vault.ownerName, totalPages, providedCode, adminBypass);
			}
			return openVaultUI(viewer, ownerId, vault.ownerName, safeIndex, providedCode, adminBypass);
		}

		// Withdraw item
		if (sel >= 0 && sel < page.items.length) {
			const it = page.items[sel];
			const modal = new ModalFormData()
				.title(`Withdraw ${prettifyItemId(it.typeId)}`)
				.textField(`Amount (max ${formatNumber(it.amount)}):`, String(it.amount), {
					defaultValue: String(it.amount),
				});
			return modal.show(viewer).then(mRes => {
				if (mRes.canceled) return openVaultUI(viewer, ownerId, vault.ownerName, safeIndex, providedCode, adminBypass);
				const qty = Math.floor(Number(mRes.formValues[0]));
				if (!Number.isFinite(qty) || qty <= 0 || qty > it.amount) {
					viewer.sendMessage(`§c[Ultium] Enter a number between 1 and ${formatNumber(it.amount)}.`);
					return openVaultUI(viewer, ownerId, vault.ownerName, safeIndex, providedCode, adminBypass);
				}
				const liveVault = getPlayerVault(ownerId, vault.ownerName);
				const livePage = liveVault.pages[safeIndex];
				const liveItem = livePage?.items[sel];
				if (!liveItem || liveItem.typeId !== it.typeId || liveItem.amount < qty) {
					viewer.sendMessage('§c[Ultium] Vault item changed. Please retry.');
					return openVaultUI(viewer, ownerId, vault.ownerName, safeIndex, providedCode, adminBypass);
				}
				if (qty >= liveItem.amount) livePage.items.splice(sel, 1);
				else liveItem.amount -= qty;
				savePlayerVault(ownerId, liveVault);
				giveMaterial(viewer, it.typeId, qty);
				return openVaultUI(viewer, ownerId, vault.ownerName, safeIndex, providedCode, adminBypass);
			});
		}

		return openVaultUI(viewer, ownerId, vault.ownerName, safeIndex, providedCode, adminBypass);
	});
}

function openVaultDepositPicker(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass) {
	const invSummary = getInventorySummary(viewer);
	const entries = [...invSummary.entries()].sort((a, b) =>
		prettifyItemId(a[0]).localeCompare(prettifyItemId(b[0]))
	);
	if (entries.length === 0) {
		viewer.sendMessage('§c[Ultium] Your inventory is empty.');
		return openVaultUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
	}

	const picker = new ActionFormData()
		.title('§l§6Deposit to Vault')
		.body('Select an item from your inventory:');
	for (const [typeId, amount] of entries) {
		picker.button(`${prettifyItemId(typeId)} (x${formatNumber(amount)})`);
	}
	picker.button('§cBack');

	picker.show(viewer).then(res => {
		if (res.canceled || res.selection >= entries.length) {
			return openVaultUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
		}
		const [typeId, available] = entries[res.selection];
		const modal = new ModalFormData()
			.title(`Deposit ${prettifyItemId(typeId)}`)
			.textField(`Amount (max ${formatNumber(available)}):`, String(available), {
				defaultValue: String(available),
			});

		modal.show(viewer).then(mRes => {
			if (mRes.canceled) return openVaultUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
			const qty = Math.floor(Number(mRes.formValues[0]));
			if (!Number.isFinite(qty) || qty <= 0 || qty > available) {
				viewer.sendMessage(`§c[Ultium] Enter a number between 1 and ${formatNumber(available)}.`);
				return openVaultUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
			}
			const liveVault = getPlayerVault(ownerId, ownerName);
			const livePage = liveVault.pages[pageIndex];
			const existing = livePage.items.find(i => i.typeId === typeId);
			if (!existing && livePage.items.length >= VAULT_SLOTS_PER_PAGE) {
				viewer.sendMessage('§c[Ultium] This vault page is full.');
				return openVaultUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
			}
			if (!removeMaterial(viewer, typeId, qty)) {
				viewer.sendMessage('§c[Ultium] Could not remove item from inventory.');
				return openVaultUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
			}
			if (existing) existing.amount += qty;
			else livePage.items.push({ typeId, amount: qty });
			savePlayerVault(ownerId, liveVault);
			return openVaultUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
		});
	});
}

function promptVisitVault(viewer) {
	const modal = new ModalFormData()
		.title('Visit Player Vault')
		.textField('Player username:', 'Steve', { defaultValue: '' })
		.textField('Access code (if required):', 'Optional', { defaultValue: '' });

	modal.show(viewer).then(res => {
		if (res.canceled) return;
		const name = String(res.formValues[0] ?? '').trim();
		const code = String(res.formValues[1] ?? '').trim();
		const resolved = resolveVaultOwnerId(name);
		if (!resolved) {
			viewer.sendMessage(`§c[Ultium] No vault found for "${name}".`);
			return;
		}
		openVaultUI(viewer, resolved.id, resolved.name, 0, code, false);
	});
}

function openVaultSettingsUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass) {
	const vault = getPlayerVault(ownerId, ownerName);
	const page = vault.pages[pageIndex];
	const access = page.access;

	const form = new ActionFormData()
		.title(`§l§eVault Page #${pageIndex + 1} Settings`)
		.body(
			`Current Access Mode: §f${access.mode.toUpperCase()}\n` +
			`Allowed Players: §f${access.allowedPlayers.length > 0 ? access.allowedPlayers.join(', ') : 'None'}\n` +
			`Access Code: §f${access.code || 'Not set'}`
		)
		.button('Set Private (Owner Only)')
		.button('Set Selected Players Mode')
		.button('Add Allowed Player')
		.button('Remove Allowed Player')
		.button('Set Code Access + Passcode')
		.button('§cBack to Vault');

	form.show(viewer).then(res => {
		if (res.canceled || res.selection === 5) {
			return openVaultUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
		}
		if (res.selection === 0) {
			page.access.mode = 'private';
			savePlayerVault(ownerId, vault);
			viewer.sendMessage('§a[Ultium] Vault page set to §fPrivate§a.');
			return openVaultSettingsUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
		}
		if (res.selection === 1) {
			page.access.mode = 'selected';
			savePlayerVault(ownerId, vault);
			viewer.sendMessage('§a[Ultium] Vault page set to §fSelected Players§a.');
			return openVaultSettingsUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
		}
		if (res.selection === 2) {
			const m = new ModalFormData()
				.title('Add Allowed Player')
				.textField('Player username:', 'Alex', { defaultValue: '' });
			return m.show(viewer).then(mr => {
				if (!mr.canceled) {
					const name = String(mr.formValues[0] ?? '').trim();
					if (name && !page.access.allowedPlayers.some(p => p.toLowerCase() === name.toLowerCase())) {
						page.access.allowedPlayers.push(name);
						savePlayerVault(ownerId, vault);
						viewer.sendMessage(`§a[Ultium] Added §f${name}§a to allowed players.`);
					}
				}
				return openVaultSettingsUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
			});
		}
		if (res.selection === 3) {
			if (page.access.allowedPlayers.length === 0) {
				viewer.sendMessage('§c[Ultium] No allowed players to remove.');
				return openVaultSettingsUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
			}
			const rm = new ActionFormData().title('Remove Allowed Player');
			for (const p of page.access.allowedPlayers) rm.button(`§cRemove ${p}`);
			rm.button('Back');
			return rm.show(viewer).then(rr => {
				if (!rr.canceled && rr.selection < page.access.allowedPlayers.length) {
					const [removed] = page.access.allowedPlayers.splice(rr.selection, 1);
					savePlayerVault(ownerId, vault);
					viewer.sendMessage(`§e[Ultium] Removed §f${removed}§e.`);
				}
				return openVaultSettingsUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
			});
		}
		if (res.selection === 4) {
			const m = new ModalFormData()
				.title('Set Vault Access Code')
				.textField('Access code (non-empty):', '1234', { defaultValue: access.code || '' });
			return m.show(viewer).then(mr => {
				if (!mr.canceled) {
					const code = String(mr.formValues[0] ?? '').trim();
					if (code) {
						page.access.mode = 'code';
						page.access.code = code;
						savePlayerVault(ownerId, vault);
						viewer.sendMessage('§a[Ultium] Vault page set to §fCode Access§a.');
					}
				}
				return openVaultSettingsUI(viewer, ownerId, ownerName, pageIndex, providedCode, adminBypass);
			});
		}
	});
}

// ===========================================================================
// /ultium:admin — Admin-Only Chest UI Hub (role:Admin or role:Owner)
// ===========================================================================

export function openAdminUI(player) {
	const roles = getPlayerRoles(player);
	if (!roles.includes('Admin') && !roles.includes('Owner')) {
		player.sendMessage('§c[Ultium] Permission denied.');
		return;
	}

	const form = new ChestFormData('54').title('§l§5Ultium Admin Hub');

	form.button(19, '§a§lEconomy Manager', ['§7Adjust any online player\'s', '§7Money, Shards, or EMC.'], TEX.price, 1);
	form.button(20, '§d§lRoles Manager', ['§7Add/remove role:* tags', '§7on online players.'], TEX.admin, 1);
	form.button(21, '§6§lAuction Manager', ['§7Inspect or force-remove', '§7active auction listings.'], TEX.bundle, 1);
	form.button(23, '§b§lVault Inspector', ['§7Audit any player\'s vaults', '§7(bypasses privacy locks).'], TEX.vault, 1);
	form.button(24, '§e§lServer Settings', ['§7Edit SHARDS_PER_HOUR,', '§7VAULT_PAGE_COST, & defaults.'], TEX.settings, 1);
	form.button(40, '§c§lExit', ['§7Close Admin Hub'], TEX.exit, 1);

	form.show(player).then(res => {
		if (res.canceled || res.selection === 40) return;
		if (res.selection === 19) return openAdminEconomyUI(player);
		if (res.selection === 20) return openAdminRolesUI(player);
		if (res.selection === 21) return openAdminAuctionManagerUI(player);
		if (res.selection === 23) return openAdminVaultInspectorUI(player);
		if (res.selection === 24) return openAdminServerSettingsUI(player);
		return openAdminUI(player);
	});
}

function openAdminEconomyUI(admin) {
	const players = world.getAllPlayers();
	const picker = new ActionFormData().title('§l§aEconomy Manager').body('Select an online player:');
	for (const p of players) {
		const s = getPlayerStats(p);
		picker.button(`${p.name}\n§a$${formatNumber(s.money)} §8| §d${formatNumber(s.shards)} Shards §8| §b${formatNumber(s.emc)} EMC`);
	}
	picker.button('§cBack');

	picker.show(admin).then(res => {
		if (res.canceled || res.selection >= players.length) return openAdminUI(admin);
		const target = players[res.selection];
		const stats = getPlayerStats(target);

		const modal = new ModalFormData()
			.title(`Edit ${target.name} Balances`)
			.textField('Money:', String(stats.money), { defaultValue: String(stats.money) })
			.textField('Shards:', String(stats.shards), { defaultValue: String(stats.shards) })
			.textField('EMC:', String(stats.emc), { defaultValue: String(stats.emc) });

		modal.show(admin).then(mr => {
			if (mr.canceled) return openAdminEconomyUI(admin);
			const money = Math.max(0, Math.floor(Number(mr.formValues[0]) || 0));
			const shards = Math.max(0, Math.floor(Number(mr.formValues[1]) || 0));
			const emc = Math.max(0, Math.floor(Number(mr.formValues[2]) || 0));
			updatePlayerStats(target, s => {
				s.money = money;
				s.shards = shards;
				s.emc = emc;
			});
			admin.sendMessage(`§a[Admin] Updated ${target.name}: $${formatNumber(money)}, ${formatNumber(shards)} Shards, ${formatNumber(emc)} EMC.`);
			return openAdminUI(admin);
		});
	});
}

function openAdminRolesUI(admin) {
	const players = world.getAllPlayers();
	const picker = new ActionFormData().title('§l§dRoles Manager').body('Select an online player:');
	for (const p of players) {
		const roles = getPlayerRoles(p);
		picker.button(`${p.name}\n§7Roles: ${roles.length ? roles.join(', ') : 'None'}`);
	}
	picker.button('§cBack');

	picker.show(admin).then(res => {
		if (res.canceled || res.selection >= players.length) return openAdminUI(admin);
		const target = players[res.selection];
		const presetRoles = ['Admin', 'Mod', 'Builder', 'VIP'];
		const current = getPlayerRoles(target);

		const menu = new ActionFormData()
			.title(`Roles: ${target.name}`)
			.body(`Current roles: §f${current.length ? current.join(', ') : 'None'}`);
		for (const r of presetRoles) {
			const has = current.includes(r);
			menu.button(`${has ? '§cRemove' : '§aAdd'} role:${r}`);
		}
		menu.button('§eAdd Custom role:* Tag');
		menu.button('§7Back');

		menu.show(admin).then(rr => {
			if (rr.canceled || rr.selection === presetRoles.length + 1) return openAdminRolesUI(admin);
			if (rr.selection < presetRoles.length) {
				const role = presetRoles[rr.selection];
				const tag = `role:${role}`;
				if (current.includes(role)) {
					target.removeTag(tag);
					admin.sendMessage(`§e[Admin] Removed ${tag} from ${target.name}.`);
				} else {
					target.addTag(tag);
					admin.sendMessage(`§a[Admin] Added ${tag} to ${target.name}.`);
				}
				return openAdminRolesUI(admin);
			}
			const custom = new ModalFormData()
				.title('Add Custom Role')
				.textField('Role name (without "role:" prefix):', 'Helper', { defaultValue: '' });
			return custom.show(admin).then(cr => {
				if (!cr.canceled) {
					const name = String(cr.formValues[0] ?? '').trim();
					if (name) {
						target.addTag(`role:${name}`);
						admin.sendMessage(`§a[Admin] Added role:${name} to ${target.name}.`);
					}
				}
				return openAdminRolesUI(admin);
			});
		});
	});
}

function openAdminAuctionManagerUI(admin) {
	const auctions = getAuctions();
	if (auctions.length === 0) {
		admin.sendMessage('§e[Admin] There are no active auction listings.');
		return openAdminUI(admin);
	}
	const listUI = new ActionFormData()
		.title('§l§6Auction Manager')
		.body(`Active listings: ${auctions.length}. Tap a listing to force-remove it:`);

	for (const auc of auctions) {
		const items = getAuctionItems(auc);
		const first = items[0] ? prettifyItemId(items[0].typeId) : 'Unknown';
		listUI.button(`${first} ${items.length > 1 ? `(+${items.length - 1})` : ''}\n§8Seller: ${auc.sellerName}`);
	}
	listUI.button('§cBack');

	listUI.show(admin).then(res => {
		if (res.canceled || res.selection >= auctions.length) return openAdminUI(admin);
		const auc = auctions[res.selection];
		const items = getAuctionItems(auc);

		const latest = getAuctions();
		const idx = latest.findIndex(a => a.id === auc.id);
		if (idx !== -1) {
			latest.splice(idx, 1);
			saveAuctions(latest);
			const seller = world.getAllPlayers().find(p => p.id === auc.sellerId);
			if (seller) {
				for (const it of items) giveMaterial(seller, it.typeId, it.amount);
				seller.sendMessage('§e[Ultium] An admin removed your auction listing and returned your items.');
			}
			admin.sendMessage(`§a[Admin] Removed listing by ${auc.sellerName}.`);
		}
		return openAdminAuctionManagerUI(admin);
	});
}

function openAdminVaultInspectorUI(admin) {
	const reg = getVaultOwnersRegistry();
	const entries = Object.entries(reg);
	if (entries.length === 0) {
		admin.sendMessage('§e[Admin] No player vaults registered yet.');
		return openAdminUI(admin);
	}
	const picker = new ActionFormData()
		.title('§l§bVault Inspector')
		.body('Select a player vault to inspect (bypasses privacy):');
	for (const [lowerName] of entries) picker.button(lowerName);
	picker.button('§cBack');

	picker.show(admin).then(res => {
		if (res.canceled || res.selection >= entries.length) return openAdminUI(admin);
		const [lowerName, ownerId] = entries[res.selection];
		openVaultUI(admin, ownerId, lowerName, 0, '', true);
	});
}

function openAdminServerSettingsUI(admin) {
	const cfg = getServerConfig();
	const modal = new ModalFormData()
		.title('§l§eServer Settings')
		.textField('SHARDS_PER_HOUR:', String(cfg.shardsPerHour), { defaultValue: String(cfg.shardsPerHour) })
		.textField('VAULT_PAGE_COST:', String(cfg.vaultPageCost), { defaultValue: String(cfg.vaultPageCost) })
		.textField('DEFAULT_SELL_PRICE:', String(cfg.defaultSellPrice), { defaultValue: String(cfg.defaultSellPrice) });

	modal.show(admin).then(res => {
		if (res.canceled) return openAdminUI(admin);
		saveServerConfig({
			shardsPerHour: Number(res.formValues[0]),
			vaultPageCost: Number(res.formValues[1]),
			defaultSellPrice: Number(res.formValues[2]),
		});
		admin.sendMessage('§a[Admin] Server settings saved!');
		return openAdminUI(admin);
	});
}

// ===========================================================================
// /ultium:stats [player] — 54-slot Double Chest (Layout.txt)
// ===========================================================================

const STATS_EXIT_SLOT = 40;

export function openStatsUI(viewer, target = viewer) {
	const stats = getPlayerStats(target);
	const roles = getPlayerRoles(target);
	const kdRatio = stats.deaths > 0 ? (stats.kills / stats.deaths).toFixed(2) : String(stats.kills);
	const nextShardIn = Math.max(0, SHARD_INTERVAL_SECONDS - (stats.shardProgress ?? 0));

	const form = new ChestFormData('54').title(`§l§6Stats §8| §f${target.name}`);

	form.button(
		13,
		`§l§e${target.name}`,
		[
			roles.length > 0 ? `§7Roles: §f${roles.join(', ')}` : '§7Roles: §8None',
			`§7Status: ${target.hasTag('afk') ? '§e[AFK]' : '§aOnline'}`,
		],
		'minecraft:player_head',
		1,
		0,
		true
	);

	form.button(19, '§a§lMoney', [`§f$${formatNumber(stats.money)}`], TEX.price, 1);
	form.button(20, '§d§lShards', [`§f${formatNumber(stats.shards)} Shards`, `§7Next payout: §f${formatDuration(nextShardIn)}`], 'minecraft:amethyst_shard', 1);
	form.button(21, '§b§lEMC', [`§f${formatNumber(stats.emc)} EMC`], 'minecraft:nether_star', 1);
	form.button(22, '§e§lPlaytime', [`§f${formatDuration(stats.playtime)}`], 'minecraft:clock', 1);
	form.button(23, '§7§lAFK Time', [`§f${formatDuration(stats.afkTime)}`], 'minecraft:red_bed', 1);
	form.button(24, '§c§lKills / Deaths', [`§aKills: §f${formatNumber(stats.kills)}`, `§cDeaths: §f${formatNumber(stats.deaths)}`, `§7K/D: §f${kdRatio}`], 'minecraft:diamond_sword', 1);
	form.button(25, '§6§lAuctions & Roles', [`§aSold: §f${formatNumber(stats.auctionsSold)}`, `§bBought: §f${formatNumber(stats.auctionsBought)}`, roles.length > 0 ? `§dRoles: §f${roles.join(', ')}` : '§dRoles: §8None'], TEX.bundle, 1);
	form.button(STATS_EXIT_SLOT, '§c§lExit', ['§7Close stats menu'], TEX.exit, 1);

	form.show(viewer).then(res => {
		if (res.canceled || res.selection === STATS_EXIT_SLOT) return;
		return openStatsUI(viewer, target);
	});
}
