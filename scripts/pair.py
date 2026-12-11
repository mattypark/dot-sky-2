#!/usr/bin/env python3
"""Sets clips side by side under a label each, for an A/B (or A/B/C) that moves.

Run from the project root, with a Python that has Pillow:

    /usr/bin/python3 scripts/pair.py out.mp4 "A · soft dot=a.mp4" "B · paper plane=b.mp4"

Each side is "label=clip". Several clips can make up one side, joined in order, with commas:
"A · soft dot=a-1.mp4,a-2.mp4". Shorter sides hold their last frame until the longest ends.
"""
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

PAPER = (243, 245, 248)
INK = (10, 10, 10)
FONT_PATHS = ["/System/Library/Fonts/SFNS.ttf", "/System/Library/Fonts/Helvetica.ttc"]
GAP = 24
LABEL_HEIGHT = 64
MARGIN = 24


def font(size):
    for path in FONT_PATHS:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default()


def size_of(clip):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", clip],
        check=True,
        capture_output=True,
        text=True,
    ).stdout.strip()
    width, height = out.split(",")[:2]
    return int(width), int(height)


def main():
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    out = sys.argv[1]
    sides = [(label, clips.split(",")) for label, clips in (side.split("=", 1) for side in sys.argv[2:])]
    width, height = size_of(sides[0][1][0])
    total = MARGIN * 2 + width * len(sides) + GAP * (len(sides) - 1)
    total += total % 2

    label = Image.new("RGB", (total, LABEL_HEIGHT), PAPER)
    draw = ImageDraw.Draw(label)
    for index, (text, _) in enumerate(sides):
        draw.text((MARGIN + index * (width + GAP), 18), text, fill=INK, font=font(26))

    with tempfile.TemporaryDirectory() as scratch:
        label_file = str(Path(scratch) / "label.png")
        label.save(label_file)
        paper = "0x%02X%02X%02X" % PAPER
        inputs = []
        graph = []
        columns = []
        for side, (_, clips) in enumerate(sides):
            first = len(inputs) // 2
            for clip in clips:
                inputs += ["-i", clip]
            ids = range(first, first + len(clips))
            graph += [f"[{n}:v]scale={width}:{height},setsar=1,fps=60[s{side}c{n}]" for n in ids]
            graph.append("".join(f"[s{side}c{n}]" for n in ids) + f"concat=n={len(clips)}:v=1:a=0[s{side}]")
            # Every side but the last carries the gap to its right.
            if side < len(sides) - 1:
                graph.append(f"[s{side}]pad={width + GAP}:{height}:0:0:color={paper}[p{side}]")
                columns.append(f"[p{side}]")
            else:
                columns.append(f"[s{side}]")
        graph += [
            "".join(columns) + f"hstack=inputs={len(sides)}[row]",
            f"[row]pad={total}:{height + MARGIN}:{MARGIN}:0:color={paper}[body]",
            f"[{len(inputs) // 2}:v][body]vstack=inputs=2:shortest=1,format=yuv420p[v]",
        ]
        subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *inputs, "-loop", "1", "-i", label_file, "-filter_complex", ";".join(graph), "-map", "[v]", "-c:v", "libx264", "-crf", "18", out],
            check=True,
        )
    print(out)


if __name__ == "__main__":
    main()
