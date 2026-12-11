#!/usr/bin/env python3
"""Lays the say-hello screenshots out as one board: a row per screen size, with the steps of
sending a message side by side and arrows between them, and a last row of the other states.

Run after scripts/shoot.mjs, from the project root, with a Python that has Pillow:

    /usr/bin/python3 scripts/board.py

Writes build/screenshots/hello-box-board.png and a JPEG copy beside it.

Two looks of the box side by side (shots from shoot.mjs --query "?hello=a" --out …/hello-a, and b):

    /usr/bin/python3 scripts/board.py --ab hello-a hello-b "A · glass rows" "B · liquid glass tiles"

Writes build/screenshots/hello-glass-board.png and a JPEG copy beside it.
"""
import sys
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
ROW_GAP = 70
ARROW_WIDTH = 64
RADIUS = 18

# The steps of sending a message, in order, and the states off that path.
FLOW = ["home", "topic", "review", "sending", "sent"]
MORE = ["wrong-email", "failed", "call"]
TITLE = "Say-hello box: menu, topic, the note, sending, sent"

# Each row: its label, the folder of shots, the part of each shot to keep (left, top, right,
# bottom as fractions of the shot), the height the steps are drawn at, and which steps.
ROWS = [
    ("375", "375", (0, 0, 1, 1), 620, FLOW),
    ("768", "768", (0, 0.50, 0.62, 1), 420, FLOW),
    ("1440", "1440", (0, 0.44, 0.36, 1), 440, FLOW),
    ("1440\nother\nstates", "1440", (0, 0.44, 0.36, 1), 440, MORE),
]

# The A/B of the box's look: fewer steps and smaller, so two versions fit side by side.
AB_OUT = ROOT / "build" / "screenshots" / "hello-glass-board.png"
AB_TITLE = "Say-hello box in glass: menu, topic, the note, sent"
AB_FLOW = ["home", "topic", "review", "sent"]
AB_ROWS = [
    ("375", "375", (0, 0.27, 1, 0.84), 420),
    ("768", "768", (0, 0.50, 0.62, 1), 330),
    ("1440", "1440", (0, 0.44, 0.36, 1), 340),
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


def step(folder, stem, crop, height, shots=SHOTS):
    path = shots / folder / f"{stem}.png"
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


def strip(folder, stems, crop, height, arrows, shots=SHOTS):
    """One version's steps in a row. Returns None when no shot exists."""
    tiles = [tile for tile in (step(folder, stem, crop, height, shots) for stem in stems) if tile]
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


def save(board, out):
    out.parent.mkdir(parents=True, exist_ok=True)
    board.save(out)
    small = board.resize((2400, round(board.height * 2400 / board.width)), Image.LANCZOS) if board.width > 2400 else board
    small.save(out.with_suffix(".jpg"), quality=82, optimize=True)
    print(f"{out} ({board.width}x{board.height})")
    print(f"{out.with_suffix('.jpg')} ({out.with_suffix('.jpg').stat().st_size // 1024} KB)")


def ab_board(folders, labels):
    """Two looks of the box: a column each, a row per screen size, the steps of a message in order."""
    column_gap = 90
    header_height = 56
    title_height = 80
    grid = []
    for label, folder, crop, height in AB_ROWS:
        cells = [strip(folder, AB_FLOW, crop, height, True, ROOT / "build" / "screenshots" / look) for look in folders]
        if all(cells):
            grid.append((label, cells))
    columns = [max(cells[index].width for _, cells in grid) for index in range(2)]

    width = MARGIN * 2 + ROW_LABEL_WIDTH + sum(columns) + column_gap
    height = MARGIN * 2 + title_height + header_height + sum(cells[0].height for _, cells in grid) + ROW_GAP * (len(grid) - 1)
    board = Image.new("RGB", (width, height), PAPER)
    draw = ImageDraw.Draw(board)
    left = MARGIN + ROW_LABEL_WIDTH
    starts = [left, left + columns[0] + column_gap]
    draw.text((left, MARGIN), AB_TITLE, font=font(38), fill=INK)
    for start, label in zip(starts, labels):
        draw.text((start, MARGIN + title_height), label, font=font(30), fill=INK)

    y = MARGIN + title_height + header_height
    for label, cells in grid:
        draw.text((MARGIN, y + 6), label, font=font(30), fill=INK_2)
        for start, cell in zip(starts, cells):
            board.paste(cell, (start, y))
        y += cells[0].height + ROW_GAP
    save(board, AB_OUT)


def main():
    if "--ab" in sys.argv:
        at = sys.argv.index("--ab")
        ab_board(sys.argv[at + 1 : at + 3], sys.argv[at + 3 : at + 5])
        return
    strips = [(label, strip(folder, steps, crop, height, steps is FLOW)) for label, folder, crop, height, steps in ROWS]
    strips = [(label, image) for label, image in strips if image]

    title_height = 80
    width = MARGIN * 2 + ROW_LABEL_WIDTH + max(image.width for _, image in strips)
    height = MARGIN * 2 + title_height + sum(image.height for _, image in strips) + ROW_GAP * (len(strips) - 1)

    board = Image.new("RGB", (width, height), PAPER)
    draw = ImageDraw.Draw(board)
    left = MARGIN + ROW_LABEL_WIDTH
    draw.text((left, MARGIN), TITLE, font=font(38), fill=INK)

    y = MARGIN + title_height
    for label, image in strips:
        draw.text((MARGIN, y + 6), label, font=font(30), fill=INK_2)
        board.paste(image, (left, y))
        y += image.height + ROW_GAP

    save(board, OUT)


if __name__ == "__main__":
    main()
