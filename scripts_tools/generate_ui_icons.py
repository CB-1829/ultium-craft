"""
Generates crisp 16x16 pixel-art PNG icons for Ultium Craft custom UI items.
Writes PNGs to ./Chest-UI-main/Chest-UI-main/RP/textures/items/ by default,
or to a custom directory passed as argv[1].
"""
import os
import sys
from PIL import Image, ImageDraw

OUT_DIR = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
    "Chest-UI-main", "Chest-UI-main", "RP", "textures", "items"
)
os.makedirs(OUT_DIR, exist_ok=True)


def make_canvas():
    return Image.new("RGBA", (16, 16), (0, 0, 0, 0))


def save(img, name):
    path = os.path.join(OUT_DIR, f"{name}.png")
    img.save(path, "PNG")
    print(f"Wrote {path} ({img.size[0]}x{img.size[1]})")


def icon_blank():
    return make_canvas()


def icon_prev():
    img = make_canvas()
    d = ImageDraw.Draw(img)
    fill = (255, 215, 70, 255)
    shade = (195, 145, 25, 255)
    d.polygon([(2, 7), (8, 2), (8, 13)], fill=fill)
    d.rectangle([8, 5, 13, 10], fill=fill)
    d.line([(2, 8), (8, 13), (8, 10), (13, 10)], fill=shade)
    return img


def icon_next():
    return icon_prev().transpose(Image.FLIP_LEFT_RIGHT)


def icon_exit():
    img = make_canvas()
    d = ImageDraw.Draw(img)
    d.line([(3, 3), (12, 12)], fill=(220, 45, 45, 255), width=2)
    d.line([(12, 3), (3, 12)], fill=(220, 45, 45, 255), width=2)
    d.point([(4, 3), (11, 3)], fill=(255, 120, 120, 255))
    return img


def icon_confirm():
    img = make_canvas()
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([1, 1, 14, 14], radius=3, fill=(38, 155, 65, 255), outline=(22, 95, 38, 255))
    d.line([(4, 8), (7, 11), (12, 5)], fill=(255, 255, 255, 255), width=2)
    return img


def icon_cancel():
    img = make_canvas()
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([1, 1, 14, 14], radius=3, fill=(185, 42, 42, 255), outline=(120, 22, 22, 255))
    d.line([(4, 4), (11, 11)], fill=(255, 255, 255, 255), width=2)
    d.line([(11, 4), (4, 11)], fill=(255, 255, 255, 255), width=2)
    return img


def icon_search():
    img = make_canvas()
    d = ImageDraw.Draw(img)
    d.ellipse([2, 2, 10, 10], fill=(135, 215, 255, 190), outline=(45, 95, 165, 255))
    d.point([(4, 4), (5, 4)], fill=(255, 255, 255, 255))
    d.line([(9, 9), (13, 13)], fill=(155, 105, 55, 255), width=2)
    return img


def icon_settings():
    img = make_canvas()
    d = ImageDraw.Draw(img)
    gray = (175, 185, 195, 255)
    dark = (95, 105, 115, 255)
    d.rectangle([6, 1, 9, 14], fill=gray)
    d.rectangle([1, 6, 14, 9], fill=gray)
    d.rectangle([3, 3, 12, 12], fill=gray)
    d.ellipse([5, 5, 10, 10], fill=(0, 0, 0, 0), outline=dark)
    return img


def icon_price():
    img = make_canvas()
    d = ImageDraw.Draw(img)
    d.polygon([(2, 8), (6, 3), (13, 3), (13, 12), (6, 12)], fill=(250, 200, 50, 255), outline=(170, 115, 15, 255))
    d.ellipse([4, 6, 6, 8], fill=(80, 55, 10, 255))
    d.rectangle([8, 6, 11, 9], fill=(255, 240, 165, 255))
    return img


def icon_admin():
    img = make_canvas()
    d = ImageDraw.Draw(img)
    d.polygon([(8, 1), (14, 4), (12, 11), (8, 14), (4, 11), (2, 4)], fill=(140, 55, 205, 255), outline=(85, 25, 130, 255))
    d.polygon([(5, 9), (5, 6), (7, 7), (8, 4), (9, 7), (11, 6), (11, 9)], fill=(255, 215, 65, 255))
    return img


def icon_vault():
    img = make_canvas()
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([1, 1, 14, 14], radius=2, fill=(75, 90, 105, 255), outline=(40, 50, 60, 255))
    d.rectangle([3, 3, 12, 12], fill=(105, 120, 138, 255))
    d.ellipse([5, 5, 10, 10], fill=(225, 185, 55, 255), outline=(120, 90, 15, 255))
    d.point([(7, 7), (8, 7), (7, 8), (8, 8)], fill=(40, 50, 60, 255))
    return img


def icon_buy_page():
    img = make_canvas()
    d = ImageDraw.Draw(img)
    d.rectangle([3, 1, 12, 14], fill=(240, 240, 235, 255), outline=(90, 90, 95, 255))
    d.line([(5, 7), (10, 7)], fill=(35, 175, 75, 255), width=2)
    d.line([(8, 5), (8, 10)], fill=(35, 175, 75, 255), width=2)
    return img


def icon_add():
    img = make_canvas()
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([1, 1, 14, 14], radius=3, fill=(45, 165, 215, 255), outline=(20, 95, 135, 255))
    d.line([(4, 7), (11, 7)], fill=(255, 255, 255, 255), width=2)
    d.line([(7, 4), (7, 11)], fill=(255, 255, 255, 255), width=2)
    return img


def icon_bundle():
    img = make_canvas()
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([1, 3, 14, 13], radius=2, fill=(185, 120, 45, 255), outline=(105, 62, 18, 255))
    d.rectangle([1, 7, 14, 8], fill=(245, 200, 60, 255))
    d.rectangle([6, 6, 9, 10], fill=(255, 230, 120, 255))
    return img


ICONS = {
    "ultium_blank": icon_blank,
    "ultium_prev": icon_prev,
    "ultium_next": icon_next,
    "ultium_exit": icon_exit,
    "ultium_confirm": icon_confirm,
    "ultium_cancel": icon_cancel,
    "ultium_search": icon_search,
    "ultium_settings": icon_settings,
    "ultium_price": icon_price,
    "ultium_admin": icon_admin,
    "ultium_vault": icon_vault,
    "ultium_buy_page": icon_buy_page,
    "ultium_add": icon_add,
    "ultium_bundle": icon_bundle,
}

if __name__ == "__main__":
    for name, fn in ICONS.items():
        save(fn(), name)
