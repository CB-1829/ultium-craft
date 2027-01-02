"""
Generates crisp custom PNG textures for Ultium Craft v1.7.0 (Potion Combiner):
  - 32x32 RGBA oversized UI icons -> RP/textures/items/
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
    img = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([8, 4, 23, 28], radius=4, fill=(40, 32, 55, 235), outline=(185, 165, 215, 255), width=2)
    d.rectangle([11, 2, 20, 5], fill=(150, 130, 185, 255))
    d.polygon([(16, 8), (21, 18), (19, 25), (12, 25), (10, 18)], fill=(255, 120, 25, 255))
    d.polygon([(16, 13), (19, 19), (18, 24), (13, 24), (12, 19)], fill=(255, 220, 70, 255))
    d.line([(11, 9), (11, 15)], fill=(255, 255, 255, 160), width=2)
    return img


def ui_arrow_right():
    img = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.polygon([(4, 12), (18, 12), (18, 6), (29, 16), (18, 26), (18, 20), (4, 20)],
              fill=(170, 85, 245, 255), outline=(85, 30, 145, 255))
    d.polygon([(6, 14), (19, 14), (19, 10), (25, 16), (19, 16)],
              fill=(225, 170, 255, 220))
    return img


def ui_arrow_left():
    return ui_arrow_right().transpose(Image.FLIP_LEFT_RIGHT)


def ui_combiner_core():
    img = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([2, 2, 29, 29], fill=(55, 28, 88, 240), outline=(215, 160, 255, 255), width=2)
    d.ellipse([6, 6, 25, 25], fill=(125, 55, 210, 255))
    d.ellipse([10, 10, 21, 21], fill=(90, 225, 245, 255))
    d.polygon([(16, 5), (18, 14), (27, 16), (18, 18), (16, 27), (14, 18), (5, 16), (14, 14)],
              fill=(255, 245, 190, 255))
    return img


def ui_combiner_frame():
    img = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.polygon([(16, 2), (29, 9), (26, 24), (16, 30), (6, 24), (3, 9)],
              fill=(75, 42, 115, 245), outline=(245, 195, 75, 255))
    d.ellipse([10, 10, 22, 22], fill=(165, 95, 245, 255), outline=(255, 225, 130, 255), width=2)
    d.ellipse([13, 13, 19, 19], fill=(255, 240, 175, 255))
    return img


def ui_combined_potion():
    img = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([13, 2, 18, 6], fill=(165, 115, 65, 255), outline=(95, 60, 30, 255))
    d.rectangle([12, 6, 19, 11], fill=(220, 235, 250, 235), outline=(110, 125, 150, 255))
    d.ellipse([6, 10, 25, 29], fill=(215, 230, 250, 210), outline=(110, 125, 150, 255), width=2)
    d.chord([8, 12, 23, 27], start=0, end=180, fill=(175, 65, 245, 255))
    d.chord([8, 12, 23, 27], start=110, end=230, fill=(65, 225, 235, 255))
    d.point([(11, 16), (12, 16), (11, 17)], fill=(255, 255, 255, 240))
    d.point([(20, 19), (21, 19)], fill=(255, 245, 150, 255))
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
    save(ui_combiner_core(), ITEMS_DIR, "ultium_combiner_core")
    save(ui_combiner_frame(), ITEMS_DIR, "ultium_combiner_frame")
    save(ui_combined_potion(), ITEMS_DIR, "ultium_combined_potion")

    save(block_top(), BLOCKS_DIR, "potion_combiner_top")
    save(block_side(), BLOCKS_DIR, "potion_combiner_side")
    save(block_front(), BLOCKS_DIR, "potion_combiner_front")
