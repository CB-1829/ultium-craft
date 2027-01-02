"""
Generates rich pixel-art custom PNG textures for Ultium Craft v1.7.2 (Potion Combiner):
  Alchemy / obsidian-and-brass/amethyst theme matching Ultium Craft.

Outputs:
  RP/textures/items/
    - ultium_combiner_bg_top.png          (164x56)  §o§p giant 9x3 upper machine backdrop
    - ultium_combiner_bg_mid.png          (164x56)  §o§p giant 9x3 mid/lower machine backdrop
    - ultium_combiner_bar_bottom.png      (164x24)  §o§w full 9-slot bottom dock frame
    - ultium_combiner_frame.png           (64x64)   §o§x centerpiece crest / header seal
    - ultium_combiner_fuel_gauge.png      (48x48)   §o§v vertical glowing fuel flame/beaker meter
    - ultium_combiner_arrow_l.png         (48x48)   §o§v thick glowing left arrow
    - ultium_combiner_arrow_r.png         (48x48)   §o§v thick glowing right arrow
    - ultium_combiner_progress_l_25.png   (48x48)   §o§v progress bar left 25%
    - ultium_combiner_progress_l_50.png   (48x48)   §o§v progress bar left 50%
    - ultium_combiner_progress_l_75.png   (48x48)   §o§v progress bar left 75%
    - ultium_combiner_progress_l_100.png  (48x48)   §o§v progress bar left 100%
    - ultium_combiner_progress_r_25.png   (48x48)   §o§v progress bar right 25%
    - ultium_combiner_progress_r_50.png   (48x48)   §o§v progress bar right 50%
    - ultium_combiner_progress_r_75.png   (48x48)   §o§v progress bar right 75%
    - ultium_combiner_progress_r_100.png  (48x48)   §o§v progress bar right 100%
    - ultium_combiner_progress_l.png      (48x48)   alias for 100%
    - ultium_combiner_progress_r.png      (48x48)   alias for 100%
    - ultium_combiner_core.png            (64x64)   §o§x ornate alchemy core pedestal
    - ultium_combined_potion.png          (64x64)   §o§v glowing swirl combined potion flask
    - ultium_combiner_pillar.png          (24x72)   §o§s vertical side trim pipe
  RP/textures/blocks/
    - potion_combiner_top.png             (16x16)
    - potion_combiner_side.png            (16x16)
    - potion_combiner_front.png           (16x16)

Usage:
  python3 scripts_tools/generate_v1_7_assets.py [output_rp_root]
Defaults to ./Chest-UI-main/Chest-UI-main/RP
"""
import os
import sys
from PIL import Image, ImageDraw

RP_ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
    "Chest-UI-main", "Chest-UI-main", "RP"
)
ITEMS_DIR = os.path.join(RP_ROOT, "textures", "items")
BLOCKS_DIR = os.path.join(RP_ROOT, "textures", "blocks")
os.makedirs(ITEMS_DIR, exist_ok=True)
os.makedirs(BLOCKS_DIR, exist_ok=True)

# Ultium Craft Obsidian / Brass / Amethyst palette
OBS_DARK = (24, 18, 36, 255)
OBS_MID = (42, 31, 60, 255)
OBS_LIGHT = (64, 48, 88, 255)
SLATE_PANEL = (34, 26, 48, 255)
BRASS_DARK = (128, 84, 34, 255)
BRASS_MID = (196, 142, 62, 255)
BRASS_HI = (246, 206, 118, 255)
AMETHYST_DARK = (92, 42, 165, 255)
AMETHYST_MID = (168, 88, 245, 255)
AMETHYST_HI = (224, 178, 255, 255)
CYAN_GLOW = (76, 232, 246, 255)
EMBER = (255, 116, 28, 255)
GOLD_GLOW = (255, 224, 88, 255)
EMERALD_GLOW = (88, 240, 148, 255)


def save(img, folder, name):
    path = os.path.join(folder, f"{name}.png")
    img.save(path, "PNG")
    print(f"Wrote {path} ({img.size[0]}x{img.size[1]})")


def draw_rivets(d, coords):
    for (x, y) in coords:
        d.rectangle([x, y, x + 2, y + 2], fill=BRASS_DARK)
        d.point((x, y), fill=BRASS_HI)


def draw_bezel(d, cx, cy, half_w=11, half_h=11, glow=AMETHYST_MID):
    d.rounded_rectangle(
        [cx - half_w - 2, cy - half_h - 2, cx + half_w + 2, cy + half_h + 2],
        radius=3,
        fill=OBS_DARK,
        outline=BRASS_MID,
        width=2,
    )
    d.rectangle(
        [cx - half_w, cy - half_h, cx + half_w, cy + half_h],
        fill=(18, 13, 28, 255),
        outline=glow,
        width=1,
    )


def ui_bg_top():
    img = Image.new("RGBA", (164, 56), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, 163, 55], radius=4, fill=OBS_DARK, outline=BRASS_MID, width=2)
    d.rectangle([3, 3, 160, 52], fill=SLATE_PANEL, outline=OBS_LIGHT, width=1)
    d.rectangle([6, 5, 157, 13], fill=OBS_MID, outline=BRASS_DARK, width=1)
    for rx in range(16, 148, 14):
        d.line([(rx, 9), (rx + 6, 9)], fill=AMETHYST_MID, width=1)
        d.point((rx + 3, 8), fill=AMETHYST_HI)
    d.rectangle([6, 24, 68, 31], fill=BRASS_DARK, outline=OBS_DARK, width=1)
    d.rectangle([8, 26, 67, 29], fill=AMETHYST_DARK)
    d.line([(10, 27), (66, 27)], fill=AMETHYST_HI, width=1)
    d.rectangle([96, 24, 157, 31], fill=BRASS_DARK, outline=OBS_DARK, width=1)
    d.rectangle([97, 26, 155, 29], fill=AMETHYST_DARK)
    d.line([(98, 27), (153, 27)], fill=AMETHYST_HI, width=1)
    d.rectangle([76, 39, 87, 55], fill=BRASS_DARK, outline=OBS_DARK, width=1)
    d.rectangle([79, 40, 84, 55], fill=EMBER)
    d.line([(81, 41), (81, 55)], fill=GOLD_GLOW, width=2)
    for gx in (18, 36, 118, 136):
        d.rounded_rectangle([gx, 16, gx + 12, 46], radius=2, fill=OBS_DARK, outline=OBS_LIGHT, width=1)
        for gy in range(20, 44, 5):
            d.line([(gx + 2, gy), (gx + 10, gy)], fill=AMETHYST_DARK, width=1)
    draw_bezel(d, 82, 28, half_w=10, half_h=10, glow=EMBER)
    draw_rivets(d, [(5, 5), (156, 5), (5, 48), (156, 48), (62, 16), (99, 16), (62, 40), (99, 40)])
    return img


def ui_bg_mid():
    img = Image.new("RGBA", (164, 56), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, 163, 55], radius=4, fill=OBS_DARK, outline=BRASS_MID, width=2)
    d.rectangle([3, 3, 160, 52], fill=SLATE_PANEL, outline=OBS_LIGHT, width=1)
    d.rectangle([4, 10, 159, 21], fill=BRASS_DARK, outline=OBS_DARK, width=1)
    d.rectangle([6, 13, 157, 18], fill=AMETHYST_DARK)
    d.line([(8, 15), (155, 15)], fill=CYAN_GLOW, width=2)
    d.line([(46, 28), (62, 42)], fill=AMETHYST_MID, width=2)
    d.line([(118, 28), (102, 42)], fill=AMETHYST_MID, width=2)
    d.line([(82, 27), (82, 46)], fill=BRASS_MID, width=3)
    d.line([(82, 27), (82, 45)], fill=GOLD_GLOW, width=1)
    d.rectangle([6, 36, 157, 50], fill=OBS_MID, outline=BRASS_DARK, width=1)
    for rx in range(14, 150, 16):
        d.rounded_rectangle([rx, 40, rx + 10, 46], radius=1, fill=OBS_DARK, outline=AMETHYST_DARK, width=1)
        d.line([(rx + 2, 43), (rx + 8, 43)], fill=AMETHYST_MID, width=1)
    draw_bezel(d, 46, 15, half_w=10, half_h=10, glow=CYAN_GLOW)
    draw_bezel(d, 82, 15, half_w=12, half_h=12, glow=AMETHYST_HI)
    draw_bezel(d, 118, 15, half_w=10, half_h=10, glow=CYAN_GLOW)
    draw_rivets(d, [(5, 5), (156, 5), (5, 48), (156, 48), (28, 30), (134, 30)])
    return img


def ui_bar_bottom():
    img = Image.new("RGBA", (164, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, 163, 23], radius=3, fill=OBS_DARK, outline=BRASS_MID, width=2)
    d.rectangle([3, 3, 160, 20], fill=OBS_MID, outline=OBS_LIGHT, width=1)
    d.line([(8, 6), (155, 6)], fill=AMETHYST_MID, width=1)
    d.line([(8, 17), (155, 17)], fill=AMETHYST_DARK, width=1)
    for x in (10, 46, 82, 118, 154):
        d.rounded_rectangle([x - 8, 4, x + 8, 19], radius=2, fill=OBS_DARK, outline=BRASS_DARK, width=1)
    draw_rivets(d, [(4, 4), (157, 4), (4, 17), (157, 17)])
    return img


def ui_pillar():
    img = Image.new("RGBA", (24, 72), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([2, 0, 21, 71], radius=3, fill=OBS_DARK, outline=BRASS_MID, width=2)
    d.rectangle([6, 4, 17, 67], fill=OBS_MID, outline=OBS_LIGHT, width=1)
    d.rectangle([9, 8, 14, 63], fill=AMETHYST_DARK)
    d.line([(11, 10), (11, 61)], fill=CYAN_GLOW, width=2)
    for by in (12, 34, 56):
        d.rectangle([2, by, 21, by + 5], fill=BRASS_MID, outline=OBS_DARK, width=1)
        d.line([(4, by + 1), (19, by + 1)], fill=BRASS_HI, width=1)
    draw_rivets(d, [(4, 4), (17, 4), (4, 65), (17, 65)])
    return img


def ui_fuel_gauge():
    img = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([10, 4, 37, 44], radius=6, fill=OBS_DARK, outline=BRASS_MID, width=3)
    d.rectangle([14, 2, 33, 7], fill=BRASS_MID, outline=BRASS_DARK, width=1)
    d.rectangle([14, 41, 33, 46], fill=BRASS_MID, outline=BRASS_DARK, width=1)
    d.rounded_rectangle([14, 9, 33, 39], radius=4, fill=(28, 22, 42, 235), outline=AMETHYST_HI, width=1)
    d.polygon([(24, 11), (31, 27), (29, 37), (18, 37), (16, 27)], fill=EMBER)
    d.polygon([(24, 18), (28, 29), (27, 36), (20, 36), (19, 29)], fill=GOLD_GLOW)
    d.polygon([(24, 24), (26, 31), (25, 35), (22, 35), (21, 31)], fill=(255, 252, 220, 255))
    for ty in (16, 23, 30):
        d.line([(14, ty), (18, ty)], fill=(255, 255, 255, 190), width=1)
    d.line([(30, 12), (30, 24)], fill=(255, 255, 255, 160), width=2)
    return img


def ui_arrow_right():
    img = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.polygon(
        [(3, 16), (25, 16), (25, 7), (45, 24), (25, 41), (25, 32), (3, 32)],
        fill=BRASS_MID,
        outline=OBS_DARK,
        width=2,
    )
    d.polygon(
        [(6, 19), (28, 19), (28, 12), (41, 24), (28, 36), (28, 29), (6, 29)],
        fill=AMETHYST_MID,
    )
    d.polygon(
        [(9, 21), (29, 21), (29, 16), (37, 24), (29, 24)],
        fill=AMETHYST_HI,
    )
    return img


def ui_arrow_left():
    return ui_arrow_right().transpose(Image.FLIP_LEFT_RIGHT)


def ui_progress_right(percent):
    img = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([2, 13, 45, 35], radius=5, fill=OBS_DARK, outline=BRASS_MID, width=2)
    d.rounded_rectangle([5, 16, 42, 32], radius=3, fill=(22, 16, 34, 245), outline=OBS_LIGHT, width=1)
    segments = [
        (7, 14, EMBER),
        (16, 23, GOLD_GLOW),
        (25, 32, CYAN_GLOW),
        (34, 40, EMERALD_GLOW),
    ]
    lit = max(1, min(4, percent // 25))
    for idx, (x0, x1, color) in enumerate(segments):
        if idx < lit:
            d.rounded_rectangle([x0, 18, x1, 30], radius=1, fill=color)
            d.line([(x0 + 1, 20), (x1 - 1, 20)], fill=(255, 255, 255, 180), width=1)
        else:
            d.rounded_rectangle([x0, 18, x1, 30], radius=1, fill=(40, 32, 56, 200))
    if percent >= 100:
        d.polygon([(40, 19), (44, 24), (40, 29)], fill=(255, 255, 220, 255))
    return img


def ui_progress_left(percent):
    return ui_progress_right(percent).transpose(Image.FLIP_LEFT_RIGHT)


def ui_combiner_core():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([2, 2, 61, 61], fill=OBS_DARK, outline=BRASS_MID, width=4)
    d.ellipse([8, 8, 55, 55], fill=OBS_MID, outline=AMETHYST_HI, width=2)
    d.ellipse([14, 14, 49, 49], fill=AMETHYST_DARK, outline=BRASS_HI, width=2)
    d.ellipse([20, 20, 43, 43], fill=CYAN_GLOW)
    d.polygon(
        [(32, 6), (36, 27), (57, 32), (36, 37), (32, 58), (28, 37), (7, 32), (28, 27)],
        fill=(255, 246, 198, 255),
    )
    d.ellipse([28, 28, 35, 35], fill=(255, 255, 255, 255))
    return img


def ui_combiner_frame():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.polygon(
        [(32, 2), (59, 17), (53, 49), (32, 62), (11, 49), (5, 17)],
        fill=OBS_DARK,
        outline=BRASS_HI,
        width=4,
    )
    d.polygon(
        [(32, 8), (53, 20), (48, 46), (32, 56), (16, 46), (11, 20)],
        fill=OBS_MID,
        outline=AMETHYST_MID,
        width=2,
    )
    d.ellipse([19, 19, 45, 45], fill=AMETHYST_MID, outline=BRASS_HI, width=3)
    d.ellipse([25, 25, 39, 39], fill=CYAN_GLOW)
    d.ellipse([29, 29, 35, 35], fill=(255, 250, 210, 255))
    return img


def ui_combined_potion():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([8, 16, 55, 62], fill=(168, 88, 245, 65))
    d.rounded_rectangle([26, 4, 37, 13], radius=2, fill=(165, 115, 65, 255), outline=(95, 60, 30, 255), width=2)
    d.rectangle([24, 12, 39, 23], fill=(220, 235, 250, 235), outline=(110, 125, 150, 255), width=3)
    d.ellipse([12, 20, 51, 59], fill=(215, 230, 250, 215), outline=BRASS_HI, width=3)
    d.chord([16, 24, 47, 55], start=0, end=180, fill=AMETHYST_MID)
    d.chord([16, 24, 47, 55], start=105, end=230, fill=CYAN_GLOW)
    d.ellipse([22, 35, 32, 45], fill=GOLD_GLOW)
    d.line([(20, 30), (22, 38)], fill=(255, 255, 255, 240), width=3)
    d.ellipse([38, 36, 43, 41], fill=(255, 250, 195, 250))
    return img


def block_top():
    img = Image.new("RGBA", (16, 16), (48, 38, 66, 255))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], outline=(165, 115, 65, 255))
    d.rectangle([2, 2, 13, 13], fill=(32, 24, 48, 255), outline=(115, 78, 165, 255))
    d.rectangle([7, 3, 8, 12], fill=(175, 95, 245, 255))
    d.rectangle([3, 7, 12, 8], fill=(80, 220, 240, 255))
    d.rectangle([6, 6, 9, 9], fill=(255, 215, 85, 255))
    return img


def block_side():
    img = Image.new("RGBA", (16, 16), (56, 44, 72, 255))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], outline=(35, 28, 48, 255))
    d.rectangle([0, 0, 15, 2], fill=(175, 110, 62, 255))
    d.rectangle([0, 13, 15, 15], fill=(140, 88, 50, 255))
    d.rectangle([2, 6, 4, 9], fill=(175, 95, 245, 255))
    d.rectangle([11, 6, 13, 9], fill=(175, 95, 245, 255))
    d.rectangle([6, 5, 9, 10], fill=(78, 62, 102, 255), outline=(42, 30, 58, 255))
    return img


def block_front():
    img = block_side()
    d = ImageDraw.Draw(img)
    d.rectangle([4, 4, 11, 11], fill=(25, 18, 38, 255), outline=(205, 135, 72, 255))
    d.rectangle([5, 6, 10, 10], fill=(145, 55, 235, 255))
    d.rectangle([6, 7, 9, 9], fill=(80, 230, 245, 255))
    d.point([(7, 8), (8, 8)], fill=(255, 245, 180, 255))
    return img


if __name__ == "__main__":
    save(ui_bg_top(), ITEMS_DIR, "ultium_combiner_bg_top")
    save(ui_bg_mid(), ITEMS_DIR, "ultium_combiner_bg_mid")
    save(ui_bar_bottom(), ITEMS_DIR, "ultium_combiner_bar_bottom")
    save(ui_pillar(), ITEMS_DIR, "ultium_combiner_pillar")

    save(ui_combiner_frame(), ITEMS_DIR, "ultium_combiner_frame")
    save(ui_fuel_gauge(), ITEMS_DIR, "ultium_combiner_fuel_gauge")
    save(ui_arrow_left(), ITEMS_DIR, "ultium_combiner_arrow_l")
    save(ui_arrow_right(), ITEMS_DIR, "ultium_combiner_arrow_r")
    save(ui_combiner_core(), ITEMS_DIR, "ultium_combiner_core")
    save(ui_combined_potion(), ITEMS_DIR, "ultium_combined_potion")

    for pct in (25, 50, 75, 100):
        save(ui_progress_left(pct), ITEMS_DIR, f"ultium_combiner_progress_l_{pct}")
        save(ui_progress_right(pct), ITEMS_DIR, f"ultium_combiner_progress_r_{pct}")
    save(ui_progress_left(100), ITEMS_DIR, "ultium_combiner_progress_l")
    save(ui_progress_right(100), ITEMS_DIR, "ultium_combiner_progress_r")

    save(block_top(), BLOCKS_DIR, "potion_combiner_top")
    save(block_side(), BLOCKS_DIR, "potion_combiner_side")
    save(block_front(), BLOCKS_DIR, "potion_combiner_front")
