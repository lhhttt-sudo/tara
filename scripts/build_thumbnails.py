import base64
import io
import json
from pathlib import Path

from PIL import Image


def thumbnail(image):
    image = image.convert("RGBA")
    alpha = image.getchannel("A").point(lambda value: 255 if value > 16 else 0)
    bounds = alpha.getbbox()
    if bounds:
        image = image.crop(bounds)
    image.thumbnail((152, 152), Image.Resampling.LANCZOS)
    result = Image.new("RGBA", (176, 176))
    result.alpha_composite(image, ((176-image.width)//2, (176-image.height)//2))
    output = io.BytesIO()
    result.save(output, "WEBP", quality=85, method=6)
    return "data:image/webp;base64," + base64.b64encode(output.getvalue()).decode("ascii")


if __name__ == "__main__":
    scripts = Path(__file__).resolve().parent
    release = json.loads((scripts / "release-artwork.json").read_text())
    published = json.loads((scripts / "user-stickers.json").read_text())
    pictures = {
        item["id"]: Image.open(scripts.parent / "assets/original" / item["file"])
        for item in release["stickers"]
    }
    for item in published:
        bitmap = io.BytesIO(base64.b64decode(item["src"].split(",", 1)[1]))
        pictures[item["id"]] = Image.open(bitmap)
    thumbs = {identity: thumbnail(image) for identity, image in pictures.items()}
    (scripts / "sticker-thumbnails.json").write_text(json.dumps(thumbs, separators=(",", ":")) + "\n")
