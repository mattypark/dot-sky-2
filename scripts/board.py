#!/usr/bin/env python3
"""Lays the say-hello screenshots out as one board: A beside B, a row per screen size, and the
steps of sending a message side by side with arrows between them.

Run after scripts/shoot.mjs, from the project root, with a Python that has Pillow:

    /usr/bin/python3 scripts/board.py

Writes build/screenshots/hello-box-board.png and a JPEG copy beside it.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "build" / "screenshots" / "hello"
OUT = ROOT / "build" / "screenshots" / "hello-box-board.png"

PAPER = (243, 245, 248)
INK = (10, 10, 10)
INK_2 = (94, 101, 115)
FONT_PATHS = ["/System/Library/Fonts/SFNS.ttf", "/System/Library/Fonts/Helvetica.ttc"]

MARGIN = 70
ROW_LABEL_WIDTH = 150
COLUMN_GAP = 90
ROW_GAP = 70
ARROW_WIDTH = 64
RADIUS = 18

# The steps shown for each version, in order.
FLOW = {
    "A": ["a-home", "a-message", "a-email", "a-sent"],
    "B": ["b-home", "b-topic", "b-review", "b-sent"],
}
MORE = {
    "A": ["a-wrong-email", "a-failed"],
    "B": ["b-call", "b-news", "b-news-sent"],
}
COLUMN_TITLES = {
    "A": "A · one new option: Send me a message",
    "B": "B · a menu: message with a topic, call, newsletter, question",
}

# Each row: its label, the folder of shots, the part of each shot to keep (left, top, right,
# bottom as fractions of the shot) and the height the steps are drawn at.
ROWS = [
    ("375", "375", (0, 0, 1, 1), 620, FLOW),
    ("768", "768", (0, 0.50, 0.62, 1), 420, FLOW),
    ("1440", "1440", (0, 0.44, 0.36, 1), 440, FLOW),
    ("1440\nother\nstates", "1440", (0, 0.44, 0.36, 1), 440, MORE),
]


def font(size):
    for path in FONT_PATHS:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default()


def rounded(image):
    mask = Image.new("L", image.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, image.width - 1, image.height - 1], RADIUS, fill=255)
    tile = Image.new("RGB", image.size, PAPER)
    tile.paste(image, (0, 0), mask)
    return tile


def step(folder, stem, crop, height):
    path = SHOTS / folder / f"{stem}.png"
    if not path.exists():
        print(f"missing: {path}")
        return None
    shot = Image.open(path).convert("RGB")
    left, top, right, bottom = crop
    part = shot.crop((round(shot.width * left), round(shot.height * top), round(shot.width * right), round(shot.height * bottom)))
    return rounded(part.resize((round(part.width * height / part.height), height), Image.LANCZOS))


def arrow(height):
    tile = Image.new("RGB", (ARROW_WIDTH, height), PAPER)
    draw = ImageDraw.Draw(tile)
    middle = height // 2
    draw.line([(14, middle), (ARROW_WIDTH - 16, middle)], fill=INK_2, width=3)
    draw.line([(ARROW_WIDTH - 28, middle - 10), (ARROW_WIDTH - 16, middle), (ARROW_WIDTH - 28, middle + 10)], fill=INK_2, width=3, joint="curve")
    return tile


def strip(folder, stems, crop, height, arrows):
    """One version's steps in a row. Returns None when no shot exists."""
    tiles = [tile for tile in (step(folder, stem, crop, height) for stem in stems) if tile]
    if not tiles:
        return None
    gap = ARROW_WIDTH if arrows else 24
    width = sum(tile.width for tile in tiles) + gap * (len(tiles) - 1)
    row = Image.new("RGB", (width, height), PAPER)
    x = 0
    for index, tile in enumerate(tiles):
        row.paste(tile, (x, 0))
        x += tile.width
        if index < len(tiles) - 1:
            if arrows:
                row.paste(arrow(height), (x, 0))
            x += gap
    return row


def main():
    strips = []
    for label, folder, crop, height, steps in ROWS:
        strips.append((label, {name: strip(folder, steps[name], crop, height, steps is FLOW) for name in ("A", "B")}))

    column_width = max(image.width for _, row in strips for image in row.values() if image)
    title_height = 80
    width = MARGIN * 2 + ROW_LABEL_WIDTH + column_width * 2 + COLUMN_GAP
    height = MARGIN * 2 + title_height + sum(max(image.height for image in row.values() if image) for _, row in strips) + ROW_GAP * (len(strips) - 1)

    board = Image.new("RGB", (width, height), PAPER)
    draw = ImageDraw.Draw(board)
    columns = {"A": MARGIN + ROW_LABEL_WIDTH, "B": MARGIN + ROW_LABEL_WIDTH + column_width + COLUMN_GAP}
    for name, x in columns.items():
        draw.text((x, MARGIN), COLUMN_TITLES[name], font=font(38), fill=INK)

    y = MARGIN + title_height
    for label, row in strips:
        draw.text((MARGIN, y + 6), label, font=font(30), fill=INK_2)
        for name, image in row.items():
            if image:
                board.paste(image, (columns[name], y))
        y += max(image.height for image in row.values() if image) + ROW_GAP

    OUT.parent.mkdir(parents=True, exist_ok=True)
    board.save(OUT)
    small = board.resize((2400, round(board.height * 2400 / board.width)), Image.LANCZOS)
    small.save(OUT.with_suffix(".jpg"), quality=82, optimize=True)
    print(f"{OUT} ({board.width}x{board.height})")
    print(f"{OUT.with_suffix('.jpg')} ({OUT.with_suffix('.jpg').stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
