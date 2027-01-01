/**
 * Ultium Craft — Chest UIs
 * Built using `ChestFormData` from `../extensions/forms.js` matching `Layout.txt` slot-for-slot.
 * Updated for `@minecraft/server-ui` 2.0.0 (`ModalFormData.textField` options object).
 *
 * UIs included:
 *   - /ultium:sell (54-slot double chest) + Item Picker sub-UI
 *   - /ultium:auction (54-slot double chest) + Confirm Purchase sub-UI + SL1 Item Picker
 *   - Set Price sub-UI (54-slot double chest opened from S1 inside /auction)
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
	formatNumber,
	formatDuration,
	formatPriceLines,
	prettifyItemId,
	SHARD_INTERVAL_SECONDS,
} from './data.js';
import { getPlayerRoles } from './roles.js';

// Shared visual button textures
const BLANK_TEX = 'minecraft:black_stained_glass_pane';
const EXIT_TEX = 'minecraft:barrier';
const CONFIRM_TEX = 'minecraft:lime_stained_glass_pane';
const CANCEL_TEX = 'minecraft:red_stained_glass_pane';
const PREV_TEX = 'minecraft:arrow';
const NEXT_TEX = 'minecraft:arrow';
const EMPTY_SLOT_TEX = 'minecraft:light_gray_stained_glass_pane';

// ===========================================================================
// /ultium:sell — 54-slot Double Chest (Layout.txt)
//   Slots 0–35 (rows 1–4): Open item queue slots
//   Slots 36–41 (row 5 left) & 45–50 (row 6 left): Open item queue slots
//   Slots 42–44 & 51: B1 blank filler item
//   Slot 52: E1 Exit button
//   Slot 53: C1 Confirm sell button
// ===========================================================================

const SELL_OPEN_SLOTS = [
	...Array.from({ length: 36 }, (_, i) => i), // 0–35
	36, 37, 38, 39, 40, 41,                     // row 5 left
	45, 46, 47, 48, 49, 50,                     // row 6 left
];
const SELL_BLANK_SLOTS = [42, 43, 44, 51];
const SELL_EXIT_SLOT = 52;
const SELL_CONFIRM_SLOT = 53;

/** Computes total Money value of a player's sell queue. */
function computeSellTotal(queue) {
	return queue.reduce((sum, entry) => sum + getSellPrice(entry.typeId) * entry.amount, 0);
}

export function openSellUI(player) {
	if (!sellQueues.has(player.id)) sellQueues.set(player.id, []);
	const queue = sellQueues.get(player.id);
	const totalValue = computeSellTotal(queue);

	const form = new ChestFormData('54').title('§l§6Ultium §8| §eSell Items');

	// Render open queue slots
	for (let i = 0; i < SELL_OPEN_SLOTS.length; i++) {
		const slot = SELL_OPEN_SLOTS[i];
		const entry = queue[i];
		if (entry) {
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
		} else {
			form.button(
				slot,
				'§7+ Add Item',
				['§8Tap to pick an item', '§8from your inventory.'],
				EMPTY_SLOT_TEX,
				1
			);
		}
	}

	// B1 blanks
	for (const slot of SELL_BLANK_SLOTS) {
		form.button(slot, ' ', [], BLANK_TEX, 1);
	}

	// E1 Exit
	form.button(SELL_EXIT_SLOT, '§c§lExit', ['§7Close without selling'], EXIT_TEX, 1);

	// C1 Confirm sell
	form.button(
		SELL_CONFIRM_SLOT,
		'§a§lConfirm Sell',
		[
			`§7Queued items: §f${queue.length}`,
			`§7Total payout: §a$${formatNumber(totalValue)}`,
			'',
			queue.length > 0 ? '§eTap to sell all queued items!' : '§cQueue is empty.',
		],
		CONFIRM_TEX,
		1,
		0,
		queue.length > 0
	);

	form.show(player).then(response => {
		if (response.canceled) return;
		const sel = response.selection;

		if (sel === SELL_EXIT_SLOT) return;

		if (sel === SELL_CONFIRM_SLOT) {
			if (queue.length === 0) {
				player.sendMessage('§c[Ultium] Your sell queue is empty.');
				return openSellUI(player);
			}
			// Aggregate by typeId to ensure player has enough of each item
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

			// Remove items & pay out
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

		// Open slot tapped
		const openIdx = SELL_OPEN_SLOTS.indexOf(sel);
		if (openIdx !== -1) {
			if (queue[openIdx]) {
				queue.splice(openIdx, 1);
				return openSellUI(player);
			}
			return openSellItemPicker(player);
		}

		// Any other slot (blank) keeps menu open
		return openSellUI(player);
	});
}

function openSellItemPicker(player) {
	const queue = sellQueues.get(player.id) ?? [];
	const invSummary = getInventorySummary(player);
	// Subtract already-queued quantities
	for (const entry of queue) {
		const left = (invSummary.get(entry.typeId) ?? 0) - entry.amount;
		if (left <= 0) invSummary.delete(entry.typeId);
		else invSummary.set(entry.typeId, left);
	}

	const entries = [...invSummary.entries()];
	if (entries.length === 0) {
		player.sendMessage('§c[Ultium] You have no available items to add.');
		return openSellUI(player);
	}

	const picker = new ActionFormData()
		.title('§l§6Pick Item to Sell')
		.body('Select an item from your inventory to queue:');

	for (const [typeId, amount] of entries) {
		const unit = getSellPrice(typeId);
		picker.button(`${prettifyItemId(typeId)} (x${formatNumber(amount)})\n§a$${formatNumber(unit)} each`);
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
// /ultium:auction — 54-slot Double Chest (Layout.txt)
//   Slots 0–35 (rows 1–4): Active auction listings (paginated)
//   Slots 36–44 (row 5): All B1 blank separator row
//   Slot 45: N1 Previous Page
//   Slot 46: E1 Exit
//   Slots 47–49: B1 Blank
//   Slot 50: SL1 Empty sell slot (choose item stack from inventory to list)
//   Slot 51: S1 Set Price button (opens Set Price sub-UI)
//   Slot 52: C2 Confirm sell listing
//   Slot 53: N2 Next Page
// ===========================================================================

const AUC_PER_PAGE = 36;
const AUC_PREV_SLOT = 45;
const AUC_EXIT_SLOT = 46;
const AUC_SELL_SLOT = 50;
const AUC_SET_PRICE_SLOT = 51;
const AUC_CONFIRM_SLOT = 52;
const AUC_NEXT_SLOT = 53;

export function openAuctionUI(player) {
	const draft = getAuctionDraft(player.id);
	const auctions = getAuctions();
	const totalPages = Math.max(1, Math.ceil(auctions.length / AUC_PER_PAGE));
	if (draft.page >= totalPages) draft.page = totalPages - 1;
	if (draft.page < 0) draft.page = 0;

	const start = draft.page * AUC_PER_PAGE;
	const pageItems = auctions.slice(start, start + AUC_PER_PAGE);

	const form = new ChestFormData('54').title(
		`§l§6Auctions §8(${draft.page + 1}/${totalPages})`
	);

	// Slots 0–35: Active listings
	for (let i = 0; i < pageItems.length; i++) {
		const auc = pageItems[i];
		const isMine = auc.sellerId === player.id;
		form.button(
			i,
			`§f${prettifyItemId(auc.item.typeId)} §7x${formatNumber(auc.item.amount)}`,
			[
				`§8Seller: §f${auc.sellerName}`,
				'§7--- Price ---',
				...formatPriceLines(auc.price),
				'',
				isMine ? '§eYour listing (tap to cancel)' : '§aTap to inspect & buy',
			],
			auc.item.typeId,
			Math.min(Math.max(auc.item.amount, 1), 99)
		);
	}

	// Row 5 (36–44): B1 blank separator row
	for (let s = 36; s <= 44; s++) {
		form.button(s, ' ', [], BLANK_TEX, 1);
	}

	// Slot 45: N1 Previous Page
	form.button(
		AUC_PREV_SLOT,
		draft.page > 0 ? '§e◀ Previous Page' : '§8◀ Previous Page',
		[`§7Page ${draft.page + 1} / ${totalPages}`],
		PREV_TEX,
		1
	);

	// Slot 46: E1 Exit
	form.button(AUC_EXIT_SLOT, '§c§lExit', ['§7Close Auction House'], EXIT_TEX, 1);

	// Slots 47–49: B1 Blank
	for (let s = 47; s <= 49; s++) {
		form.button(s, ' ', [], BLANK_TEX, 1);
	}

	// Slot 50: SL1 Empty/selected sell slot
	if (draft.item) {
		form.button(
			AUC_SELL_SLOT,
			`§b${prettifyItemId(draft.item.typeId)} §7x${formatNumber(draft.item.amount)}`,
			[
				`§8${draft.item.typeId}`,
				'§7Selected for listing.',
				'§eTap to change item.',
			],
			draft.item.typeId,
			Math.min(Math.max(draft.item.amount, 1), 99),
			0,
			true
		);
	} else {
		form.button(
			AUC_SELL_SLOT,
			'§b§lSell Slot (SL1)',
			['§7Tap to pick an item stack', '§7from your inventory to list.'],
			EMPTY_SLOT_TEX,
			1
		);
	}

	// Slot 51: S1 Set Price button
	const priceLines = formatPriceLines(draft.price);
	form.button(
		AUC_SET_PRICE_SLOT,
		'§6§lSet Price (S1)',
		[...priceLines, '', '§eTap to edit stacked prices'],
		'minecraft:name_tag',
		1,
		0,
		hasAnyPrice(draft.price)
	);

	// Slot 52: C2 Confirm listing
	const ready = Boolean(draft.item && hasAnyPrice(draft.price));
	form.button(
		AUC_CONFIRM_SLOT,
		ready ? '§a§lConfirm Listing' : '§7Confirm Listing',
		[
			draft.item
				? `§7Item: §f${prettifyItemId(draft.item.typeId)} x${formatNumber(draft.item.amount)}`
				: '§cMissing item in SL1',
			hasAnyPrice(draft.price)
				? '§aPrice configured'
				: '§cMissing price in S1',
			'',
			ready ? '§eTap to post auction!' : '§8Set item and price first.',
		],
		CONFIRM_TEX,
		1,
		0,
		ready
	);

	// Slot 53: N2 Next Page
	form.button(
		AUC_NEXT_SLOT,
		draft.page + 1 < totalPages ? '§eNext Page ▶' : '§8Next Page ▶',
		[`§7Page ${draft.page + 1} / ${totalPages}`],
		NEXT_TEX,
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

		if (sel === AUC_SELL_SLOT) {
			return openAuctionItemPicker(player);
		}

		if (sel === AUC_SET_PRICE_SLOT) {
			return openSetPriceUI(player);
		}

		if (sel === AUC_CONFIRM_SLOT) {
			if (!draft.item) {
				player.sendMessage('§c[Ultium] Select an item in SL1 first.');
				return openAuctionUI(player);
			}
			if (!hasAnyPrice(draft.price)) {
				player.sendMessage('§c[Ultium] Set at least one price entry in S1 first.');
				return openAuctionUI(player);
			}
			if (!removeMaterial(player, draft.item.typeId, draft.item.amount)) {
				player.sendMessage('§c[Ultium] You no longer have enough of that item in your inventory.');
				return openAuctionUI(player);
			}

			const list = getAuctions();
			list.push({
				id: generateAuctionId(),
				sellerId: player.id,
				sellerName: player.name,
				item: { ...draft.item },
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

		// Listing clicked
		if (sel >= 0 && sel < pageItems.length) {
			return openAuctionConfirmBuy(player, pageItems[sel].id);
		}

		return openAuctionUI(player);
	});
}

function openAuctionItemPicker(player) {
	const draft = getAuctionDraft(player.id);
	const invSummary = getInventorySummary(player);
	const entries = [...invSummary.entries()];

	if (entries.length === 0) {
		player.sendMessage('§c[Ultium] Your inventory is empty.');
		return openAuctionUI(player);
	}

	const picker = new ActionFormData()
		.title('§l§6Select Item to Auction')
		.body('Choose an item from your inventory for slot SL1:');

	for (const [typeId, amount] of entries) {
		picker.button(`${prettifyItemId(typeId)} (x${formatNumber(amount)})`);
	}
	picker.button('§cBack');

	picker.show(player).then(res => {
		if (res.canceled || res.selection >= entries.length) return openAuctionUI(player);
		const [typeId, available] = entries[res.selection];

		const qtyModal = new ModalFormData()
			.title(`List ${prettifyItemId(typeId)}`)
			.textField(`Quantity to list (max ${formatNumber(available)}):`, String(available), {
				defaultValue: String(available),
			});

		qtyModal.show(player).then(qRes => {
			if (qRes.canceled) return openAuctionUI(player);
			const qty = Math.floor(Number(qRes.formValues[0]));
			if (!Number.isFinite(qty) || qty <= 0 || qty > available) {
				player.sendMessage(`§c[Ultium] Enter a number between 1 and ${formatNumber(available)}.`);
				return openAuctionUI(player);
			}
			draft.item = { typeId, amount: qty };
			return openAuctionUI(player);
		});
	});
}

function openAuctionConfirmBuy(player, auctionId) {
	const auctions = getAuctions();
	const idx = auctions.findIndex(a => a.id === auctionId);
	if (idx === -1) {
		player.sendMessage('§c[Ultium] That listing is no longer available.');
		return openAuctionUI(player);
	}
	const auc = auctions[idx];
	const isMine = auc.sellerId === player.id;

	const breakdown = formatPriceLines(auc.price).join('\n');
	const confirm = new ActionFormData()
		.title(isMine ? '§l§eManage Listing' : '§l§6Confirm Purchase')
		.body(
			`§fItem: §b${prettifyItemId(auc.item.typeId)} x${formatNumber(auc.item.amount)}\n` +
			`§8(${auc.item.typeId})\n` +
			`§fSeller: §e${auc.sellerName}\n\n` +
			`§l§7Price Breakdown:\n${breakdown}`
		);

	if (isMine) {
		confirm.button('§cCancel Listing & Return Item');
		confirm.button('§7Back');
	} else {
		confirm.button('§a§lBuy Now');
		confirm.button('§cCancel');
	}

	confirm.show(player).then(res => {
		if (res.canceled || res.selection !== 0) return openAuctionUI(player);

		// Re-fetch latest auctions to prevent double-buy
		const latest = getAuctions();
		const liveIdx = latest.findIndex(a => a.id === auctionId);
		if (liveIdx === -1) {
			player.sendMessage('§c[Ultium] That listing was already sold or removed.');
			return openAuctionUI(player);
		}
		const live = latest[liveIdx];

		if (isMine) {
			latest.splice(liveIdx, 1);
			saveAuctions(latest);
			giveMaterial(player, live.item.typeId, live.item.amount);
			player.sendMessage(`§e[Ultium] §fListing canceled. Returned §b${prettifyItemId(live.item.typeId)} x${formatNumber(live.item.amount)}§f.`);
			return openAuctionUI(player);
		}

		// Verify buyer can afford ALL currencies & materials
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

		// Deduct currencies & materials from buyer
		updatePlayerStats(player, s => {
			s.money -= price.money ?? 0;
			s.shards -= price.shards ?? 0;
			s.emc -= price.emc ?? 0;
			s.auctionsBought += 1;
		});
		for (const mat of price.materials ?? []) {
			removeMaterial(player, mat.typeId, mat.amount);
		}

		// Give auctioned item to buyer
		giveMaterial(player, live.item.typeId, live.item.amount);

		// Remove listing
		latest.splice(liveIdx, 1);
		saveAuctions(latest);

		// Pay seller if online
		const seller = world.getAllPlayers().find(p => p.id === live.sellerId);
		if (seller) {
			updatePlayerStats(seller, s => {
				s.money += price.money ?? 0;
				s.shards += price.shards ?? 0;
				s.emc += price.emc ?? 0;
				s.auctionsSold += 1;
			});
			for (const mat of price.materials ?? []) {
				giveMaterial(seller, mat.typeId, mat.amount);
			}
			seller.sendMessage(
				`§a[Ultium] §f${player.name} bought your §b${prettifyItemId(live.item.typeId)} x${formatNumber(live.item.amount)}§f!`
			);
		}

		player.sendMessage(
			`§a[Ultium] §fPurchased §b${prettifyItemId(live.item.typeId)} x${formatNumber(live.item.amount)}§f!`
		);
		return openAuctionUI(player);
	});
}

// ===========================================================================
// Set Price sub-UI — 54-slot Chest UI (opened from S1 inside /auction)
//   Top slots (0–35): Stacked price entries (Money, Shards, EMC, + unlimited materials)
//   Tap an entry to edit its amount or remove it.
//   Row 36–44: B1 blank separator row
//   Bottom controls (45–53):
//     45: Add/Set Money
//     46: Add/Set Shards
//     47: Add/Set EMC
//     48: Add Material (ModalFormData for item ID + quantity)
//     49: Quick-Pick Material from Inventory
//     50–51: B1 Blank
//     52: Clear Price
//     53: Back / Save to /auction
// ===========================================================================

export function openSetPriceUI(player) {
	const draft = getAuctionDraft(player.id);
	const price = draft.price;
	const form = new ChestFormData('54').title('§l§6Set Auction Price');

	/** @type {Array<{ kind: 'money'|'shards'|'emc'|'material', index?: number }>} */
	const slotActions = [];

	const addEntry = (texture, title, lore, action, stackVisual = 1) => {
		if (slotActions.length >= 36) return;
		const slot = slotActions.length;
		slotActions.push(action);
		form.button(slot, title, lore, texture, stackVisual);
	};

	if ((price.money ?? 0) > 0) {
		addEntry(
			'minecraft:gold_ingot',
			`§aMoney: §f$${formatNumber(price.money)}`,
			['§7Tap to edit amount or remove.'],
			{ kind: 'money' }
		);
	}
	if ((price.shards ?? 0) > 0) {
		addEntry(
			'minecraft:amethyst_shard',
			`§dShards: §f${formatNumber(price.shards)}`,
			['§7Tap to edit amount or remove.'],
			{ kind: 'shards' }
		);
	}
	if ((price.emc ?? 0) > 0) {
		addEntry(
			'minecraft:nether_star',
			`§bEMC: §f${formatNumber(price.emc)}`,
			['§7Tap to edit amount or remove.'],
			{ kind: 'emc' }
		);
	}
	for (let i = 0; i < (price.materials ?? []).length; i++) {
		const mat = price.materials[i];
		addEntry(
			mat.typeId,
			`§e${prettifyItemId(mat.typeId)}: §f${formatNumber(mat.amount)}`,
			[`§8${mat.typeId}`, '§7Tap to edit amount or remove.'],
			{ kind: 'material', index: i },
			Math.min(Math.max(mat.amount, 1), 99)
		);
	}

	// Row 5 (36–44): B1 blanks
	for (let s = 36; s <= 44; s++) {
		form.button(s, ' ', [], BLANK_TEX, 1);
	}

	// Bottom controls
	form.button(45, '§a§lAdd / Set Money', [`§7Current: §f$${formatNumber(price.money)}`], 'minecraft:gold_ingot', 1);
	form.button(46, '§d§lAdd / Set Shards', [`§7Current: §f${formatNumber(price.shards)}`], 'minecraft:amethyst_shard', 1);
	form.button(47, '§b§lAdd / Set EMC', [`§7Current: §f${formatNumber(price.emc)}`], 'minecraft:nether_star', 1);
	form.button(48, '§e§lAdd Material', ['§7Enter any item ID + quantity', '§8e.g. minecraft:gray_concrete / 20000'], 'minecraft:chest', 1);
	form.button(49, '§6§lPick From Inventory', ['§7Quick-pick a material', '§7from your inventory.'], 'minecraft:ender_chest', 1);
	form.button(50, ' ', [], BLANK_TEX, 1);
	form.button(51, ' ', [], BLANK_TEX, 1);
	form.button(52, '§c§lClear Price', ['§7Remove all price entries.'], CANCEL_TEX, 1);
	form.button(53, '§a§lBack / Save', ['§7Return to /auction'], CONFIRM_TEX, 1, 0, true);

	form.show(player).then(res => {
		if (res.canceled) return openAuctionUI(player);
		const sel = res.selection;

		if (sel === 53) return openAuctionUI(player);

		if (sel === 52) {
			draft.price = { money: 0, shards: 0, emc: 0, materials: [] };
			return openSetPriceUI(player);
		}

		if (sel === 45) return promptCurrencyAmount(player, 'money', 'Money', price.money);
		if (sel === 46) return promptCurrencyAmount(player, 'shards', 'Shards', price.shards);
		if (sel === 47) return promptCurrencyAmount(player, 'emc', 'EMC', price.emc);
		if (sel === 48) return promptAddMaterial(player);
		if (sel === 49) return openPriceMaterialInventoryPicker(player);

		// Existing price entry clicked -> edit or remove
		if (sel >= 0 && sel < slotActions.length) {
			const entry = slotActions[sel];
			if (entry.kind === 'material') {
				return promptEditMaterialEntry(player, entry.index);
			}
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
		.textField(`Amount (enter 0 to remove):`, String(current ?? 0), {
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
		.textField('Quantity:', '20000', {
			defaultValue: '1',
		});

	modal.show(player).then(res => {
		if (res.canceled) return openSetPriceUI(player);
		const typeId = String(res.formValues[0] ?? '').trim().toLowerCase();
		const qty = Math.floor(Number(res.formValues[1]));

		if (!typeId || !typeId.includes(':')) {
			player.sendMessage('§c[Ultium] Enter a valid namespaced item ID (e.g., minecraft:gray_concrete).');
			return openSetPriceUI(player);
		}
		if (!Number.isFinite(qty) || qty <= 0) {
			player.sendMessage('§c[Ultium] Quantity must be a positive whole number.');
			return openSetPriceUI(player);
		}

		const existing = draft.price.materials.find(m => m.typeId === typeId);
		if (existing) {
			existing.amount = qty;
		} else {
			draft.price.materials.push({ typeId, amount: qty });
		}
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
		if (qty === 0) {
			draft.price.materials.splice(index, 1);
		} else {
			entry.amount = qty;
		}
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
		const [typeId] = entries[res.selection];
		return promptAddMaterial(player, typeId);
	});
}

// ===========================================================================
// /ultium:stats [player] — 54-slot Double Chest (Layout.txt)
//   Slot 13: P1 Player skull/avatar item with target username as title
//   Slots 19–25: ST1–ST7 7 stat items
//   Slot 40: E1 Exit button
// ===========================================================================

const STATS_EXIT_SLOT = 40;

export function openStatsUI(viewer, target = viewer) {
	const stats = getPlayerStats(target);
	const roles = getPlayerRoles(target);
	const kdRatio = stats.deaths > 0 ? (stats.kills / stats.deaths).toFixed(2) : String(stats.kills);
	const nextShardIn = Math.max(0, SHARD_INTERVAL_SECONDS - (stats.shardProgress ?? 0));

	const form = new ChestFormData('54').title(`§l§6Stats §8| §f${target.name}`);

	// Slot 13: P1 Player skull/avatar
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

	// Slots 19–25: ST1–ST7
	form.button(
		19,
		'§a§lMoney',
		[`§f$${formatNumber(stats.money)}`],
		'minecraft:gold_ingot',
		1
	);

	form.button(
		20,
		'§d§lShards',
		[
			`§f${formatNumber(stats.shards)} Shards`,
			`§7Next hourly payout: §f${formatDuration(nextShardIn)}`,
		],
		'minecraft:amethyst_shard',
		1
	);

	form.button(
		21,
		'§b§lEMC',
		[`§f${formatNumber(stats.emc)} EMC`],
		'minecraft:nether_star',
		1
	);

	form.button(
		22,
		'§e§lPlaytime',
		[`§f${formatDuration(stats.playtime)}`],
		'minecraft:clock',
		1
	);

	form.button(
		23,
		'§7§lAFK Time',
		[`§f${formatDuration(stats.afkTime)}`],
		'minecraft:red_bed',
		1
	);

	form.button(
		24,
		'§c§lKills / Deaths',
		[
			`§aKills: §f${formatNumber(stats.kills)}`,
			`§cDeaths: §f${formatNumber(stats.deaths)}`,
			`§7K/D: §f${kdRatio}`,
		],
		'minecraft:diamond_sword',
		1
	);

	form.button(
		25,
		'§6§lAuctions & Roles',
		[
			`§aSold: §f${formatNumber(stats.auctionsSold)}`,
			`§bBought: §f${formatNumber(stats.auctionsBought)}`,
			roles.length > 0 ? `§dRoles: §f${roles.join(', ')}` : '§dRoles: §8None',
		],
		'minecraft:chest',
		1
	);

	// Slot 40: E1 Exit
	form.button(STATS_EXIT_SLOT, '§c§lExit', ['§7Close stats menu'], EXIT_TEX, 1);

	form.show(viewer).then(res => {
		if (res.canceled || res.selection === STATS_EXIT_SLOT) return;
		return openStatsUI(viewer, target);
	});
}
