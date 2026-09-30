"""Export approved transparent cutouts as static WebP (no frontend renderer)."""

from argparse import ArgumentParser
from pathlib import Path
from PIL import Image


parser = ArgumentParser()
parser.add_argument("--hero", type=Path, required=True)
parser.add_argument("--impression", type=Path, required=True)
args = parser.parse_args()
assets = Path(__file__).resolve().parents[1] / "frontend" / "assets"
for source, name in (
    (args.hero, "profile-hero-reference-wave-v3.webp"),
    (args.impression, "profile-impression-reference-wave-v3.webp"),
):
    with Image.open(source) as image:
        if image.mode != "RGBA" or image.getchannel("A").getextrema()[0] != 0:
            raise ValueError(f"{source.name}: real transparent alpha is required")
        output = assets / name
        image.save(output, "WEBP", quality=94, method=6)
        with Image.open(output) as exported:
            assert exported.getchannel("A").getextrema()[0] == 0
        print(f"{name}: {image.width}x{image.height}, {output.stat().st_size} bytes, alpha OK")
