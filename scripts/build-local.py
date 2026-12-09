"""Build the private Tara HTML from the reviewed team library."""

import argparse
import base64
import hashlib
import io
import ipaddress
import json
from pathlib import Path
from urllib.parse import urlsplit
from build_thumbnails import thumbnail

from PIL import Image, ImageDraw, ImageFilter, ImageOps



ROOT = Path(__file__).resolve().parents[1]
MARKER = "const LOCAL_MATERIALS = null;"


def checked_image(directory, entry):
    source = directory / entry["source"]
    data = source.read_bytes()
    if hashlib.sha256(data).hexdigest() != entry["sha256"]:
        raise ValueError(f"Source differs from the reviewed file: {source}")
    return ImageOps.exif_transpose(Image.open(io.BytesIO(data)))


def inline_image(image):
    image = image.copy()
    image.thumbnail((650, 650), Image.Resampling.LANCZOS)
    stream = io.BytesIO()
    image.save(stream, "WEBP", quality=83, method=6)
    return "data:image/webp;base64," + base64.b64encode(stream.getvalue()).decode("ascii")


def wax_photo(image):
    crop = image.convert("RGB").crop((98, 62, 332, 307))
    mask = crop.convert("L").point(lambda value: 255 if value < 159 else 0)
    ImageDraw.floodfill(mask, (101, 116), 127)
    mask = mask.point(lambda value: 255 if value == 127 else 0)
    outside = ImageOps.invert(mask)
    ImageDraw.floodfill(outside, (0, 0), 127)
    mask = outside.point(lambda value: 0 if value == 127 else 255)
    left, top, right, bottom = mask.getbbox()
    crop.putalpha(mask.filter(ImageFilter.GaussianBlur(.55)))
    crop = crop.crop((left - 2, top - 2, right + 2, bottom + 2))
    crop.thumbnail((152, 152), Image.Resampling.LANCZOS)
    return crop


def build(team, add_ons, output, share_origin):
    manifest = json.loads((ROOT / "scripts/materials.json").read_text())
    roles = manifest["teamFolder"]
    actual = {str(path.relative_to(team)) for path in (team / "表情包").glob("*.png")}
    known = {entry["source"] for entry in roles if entry["source"].startswith("表情包/")}
    if actual != known:
        raise ValueError(f"Review the changed sticker inventory: {sorted(actual ^ known)}")

    catalogue = {"stickers": []}
    if share_origin:
        catalogue["shareOrigin"] = share_origin
    for entry in roles:
        role = entry["role"]
        if role not in {"sticker", "envelope", "wax"}:
            continue
        image = checked_image(team, entry)
        if role == "sticker":
            sticker = {key: entry[key] for key in ("id", "label", "fit")}
            catalogue["stickers"].append(dict(sticker,width=image.width,height=image.height,src=inline_image(image.convert("RGB"))))
        elif role == "envelope":
            catalogue["envelope"] = inline_image(image.convert("RGB").crop((875, 1349, 1262, 1547)))
        else:
            catalogue["wax"] = inline_image(wax_photo(image))

    for entry in manifest["addOns"]:
        image = checked_image(add_ons, entry)
        sticker = {key: entry[key] for key in ("id", "label", "fit", "peek", "key") if key in entry}
        catalogue["stickers"].append(dict(sticker,width=image.width,height=image.height,src=inline_image(image.convert("RGBA")),thumb=thumbnail(image)))

    html = (ROOT / "dist/index.html").read_text()
    if html.count(MARKER) != 1:
        raise ValueError("Expected exactly one local material boundary in index.html")
    payload = json.dumps(catalogue, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    html = html.replace(MARKER, f"const LOCAL_MATERIALS = {payload};")
    html = html.replace("<title>Tara · 来信候选 04</title>", "<title>Tara · 全素材来信 04</title>")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(html)
    print(f"Built {len(catalogue['stickers'])} stickers + the original envelope and seal in {output}")
    print(hashlib.sha256(output.read_bytes()).hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--team", type=Path, required=True)
    parser.add_argument("--add-ons", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    destinations = parser.add_mutually_exclusive_group()
    destinations.add_argument("--share-origin", help="Exact access-controlled HTTPS origin approved for these materials")
    destinations.add_argument("--local-test-origin", help="Exact private IPv4 HTTP origin served with the same-machine restriction")
    args = parser.parse_args()
    output_path = args.output.resolve()
    if output_path.is_relative_to(ROOT):
        parser.error("Keep the private material build outside the Git worktree")
    origin = args.share_origin or args.local_test_origin
    if origin:
        url = urlsplit(origin)
        if not url.hostname or url.username or url.password or url.path not in ("","/") or url.query or url.fragment:
            parser.error("Provide the exact preview origin, without a path")
        host = url.hostname.lower()
        if args.local_test_origin:
            try:
                address = ipaddress.IPv4Address(host)
            except ValueError:
                parser.error("Use a private IPv4 address for the same-machine HTTP test")
            ranges = ("10.0.0.0/8","172.16.0.0/12","192.168.0.0/16")
            if url.scheme != "http" or not any(address in ipaddress.ip_network(net) for net in ranges):
                parser.error("Use a private IPv4 HTTP origin for the same-machine test")
        elif url.scheme != "https":
            parser.error("The approved shared origin must use HTTPS")
        if ":" in host:
            host = f"[{host}]"
        default_port = 443 if url.scheme == "https" else 80
        origin = f"{url.scheme}://{host}" + (f":{url.port}" if url.port and url.port != default_port else "")
    build(args.team.resolve(), args.add_ons.resolve(), output_path, origin)
