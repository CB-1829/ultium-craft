"""
Generates crisp custom PNG textures for Ultium Craft v1.7.1 (Potion Combiner):
  - 64x64 RGBA oversized UI icons -> RP/textures/items/
  - 16x16 RGBA block textures     -> RP/textures/blocks/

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


def save(img, folder, name):
    path = os.path.join(folder, f"{name}.png")
    img.save(path, "PNG")
    print(f"Wrote {path} ({img.size[0]}x{img.size[1]})")


def ui_fuel_gauge():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([16, 8, 47, 57], radius=8, fill=(40, 32, 55, 240), outline=(185, 165, 215, 255), width=4)
    d.rectangle([22, 4, 41, 10], fill=(150, 130, 185, 255), outline=(90, 75, 120, 255), width=2)
    d.polygon([(32, 16), (42, 36), (38, 50), (25, 50), (21, 36)], fill=(255, 115, 20, 255))
    d.polygon([(32, 26), (38, 38), (36, 48), (27, 48), (25, 38)], fill=(255, 220, 65, 255))
    d.polygon([(32, 34), (35, 41), (34, 46), (29, 46), (28, 41)], fill=(255, 250, 200, 255))
    d.line([(22, 18), (22, 30)], fill=(255, 255, 255, 165), width=3)
    return img


def ui_arrow_right():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.polygon(
        [(8, 24), (36, 24), (36, 12), (58, 32), (36, 52), (36, 40), (8, 40)],
        fill=(170, 85, 245, 255),
        outline=(85, 30, 145, 255),
        width=2,
    )
    d.polygon(
        [(12, 28), (38, 28), (38, 20), (50, 32), (38, 32)],
        fill=(225, 170, 255, 225),
    )
    return img


def ui_arrow_left():
    return ui_arrow_right().transpose(Image.FLIP_LEFT_RIGHT)


def ui_progress_right():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([4, 20, 58, 44], radius=6, fill=(32, 24, 48, 240), outline=(240, 200, 80, 255), width=3)
    d.rounded_rectangle([9, 25, 21, 39], radius=2, fill=(95, 235, 145, 255))
    d.rounded_rectangle([24, 25, 36, 39], radius=2, fill=(115, 245, 195, 255))
    d.rounded_rectangle([39, 25, 51, 39], radius=2, fill=(255, 225, 95, 255))
    d.polygon([(52, 25), (56, 32), (52, 39)], fill=(255, 250, 205, 255))
    d.line([(10, 27), (49, 27)], fill=(255, 255, 255, 160), width=2)
    return img


def ui_progress_left():
    return ui_progress_right().transpose(Image.FLIP_LEFT_RIGHT)


def ui_combiner_core():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([4, 4, 59, 59], fill=(55, 28, 88, 245), outline=(215, 160, 255, 255), width=4)
    d.ellipse([12, 12, 51, 51], fill=(125, 55, 210, 255), outline=(185, 125, 245, 255), width=2)
    d.ellipse([20, 20, 43, 43], fill=(90, 225, 245, 255))
    d.polygon(
        [(32, 10), (36, 28), (54, 32), (36, 36), (32, 54), (28, 36), (10, 32), (28, 28)],
        fill=(255, 245, 190, 255),
    )
    return img


def ui_combiner_frame():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.polygon(
        [(32, 4), (58, 18), (52, 48), (32, 60), (12, 48), (6, 18)],
        fill=(75, 42, 115, 245),
        outline=(245, 195, 75, 255),
        width=4,
    )
    d.polygon(
        [(32, 10), (52, 21), (47, 45), (32, 54), (17, 45), (12, 21)],
        fill=(52, 28, 84, 240),
        outline=(180, 120, 240, 255),
        width=2,
    )
    d.ellipse([20, 20, 44, 44], fill=(165, 95, 245, 255), outline=(255, 225, 130, 255), width=3)
    d.ellipse([26, 26, 38, 38], fill=(255, 240, 175, 255))
    return img


def ui_combined_potion():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([26, 4, 37, 13], radius=2, fill=(165, 115, 65, 255), outline=(95, 60, 30, 255), width=2)
    d.rectangle([24, 12, 39, 23], fill=(220, 235, 250, 235), outline=(110, 125, 150, 255), width=3)
    d.ellipse([12, 20, 51, 59], fill=(215, 230, 250, 215), outline=(110, 125, 150, 255), width=3)
    d.chord([16, 24, 47, 55], start=0, end=180, fill=(175, 65, 245, 255))
    d.chord([16, 24, 47, 55], start=105, end=230, fill=(65, 225, 235, 255))
    d.ellipse([22, 35, 31, 44], fill=(255, 215, 90, 200))
    d.line([(20, 30), (22, 38)], fill=(255, 255, 255, 235), width=3)
    d.ellipse([38, 36, 43, 41], fill=(255, 250, 190, 245))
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
    save(ui_fuel_gauge(), ITEMS_DIR, "ultium_combiner_fuel_gauge")
    save(ui_arrow_left(), ITEMS_DIR, "ultium_combiner_arrow_l")
    save(ui_arrow_right(), ITEMS_DIR, "ultium_combiner_arrow_r")
    save(ui_progress_left(), ITEMS_DIR, "ultium_combiner_progress_l")
    save(ui_progress_right(), ITEMS_DIR, "ultium_combiner_progress_r")
    save(ui_combiner_core(), ITEMS_DIR, "ultium_combiner_core")
    save(ui_combiner_frame(), ITEMS_DIR, "ultium_combiner_frame")
    save(ui_combined_potion(), ITEMS_DIR, "ultium_combined_potion")

    save(block_top(), BLOCKS_DIR, "potion_combiner_top")
    save(block_side(), BLOCKS_DIR, "potion_combiner_side")
    save(block_front(), BLOCKS_DIR, "potion_combiner_front")
