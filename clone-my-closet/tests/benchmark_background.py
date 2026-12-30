"""CPU comparison on controlled garment illustrations with known masks."""
import json
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from rembg import new_session

OUT = Path(__file__).parent / "background-results"


def samples():
    size = (512, 512)
    shirt = [(170, 90), (220, 75), (256, 103), (292, 75), (342, 90),
             (433, 175), (380, 225), (340, 190), (345, 420), (167, 420),
             (172, 190), (132, 225), (79, 175)]
    pants = [(170, 65), (342, 65), (360, 440), (270, 440), (256, 220),
             (242, 440), (152, 440)]
    for name, shape, color, print_pattern in [
        ("cream", shirt, (233, 216, 177), False),
        ("printed", shirt, (239, 222, 185), True),
        ("dark", pants, (35, 34, 44), False),
    ]:
        image = Image.new("RGB", size, "white")
        mask = Image.new("L", size)
        ImageDraw.Draw(mask).polygon(shape, fill=255)
        image.paste(color, mask=mask)
        if print_pattern:
            draw = ImageDraw.Draw(image)
            for x in (205, 256, 307):
                draw.ellipse((x-17, 190, x+17, 225), fill=(89, 58, 42))
                draw.ellipse((x-22, 193, x-11, 220), fill=(60, 42, 35))
                draw.ellipse((x+11, 193, x+22, 220), fill=(60, 42, 35))
        yield name, image, mask


def main():
    OUT.mkdir(exist_ok=True)
    results = {}
    for model in ("u2net", "isnet-general-use", "birefnet-general-lite"):
        start = time.perf_counter()
        session = new_session(model)
        load = time.perf_counter() - start
        rows = []
        for name, image, truth in samples():
            start = time.perf_counter()
            mask = session.predict(image)[0]
            elapsed = time.perf_counter() - start
            pred = np.asarray(mask) >= 128
            target = np.asarray(truth) >= 128
            iou = (pred & target).sum() / (pred | target).sum()
            recall = (pred & target).sum() / target.sum()
            rows.append(dict(sample=name, seconds=round(elapsed, 3), iou=round(float(iou), 3),
                             garment_retained=round(float(recall), 3)))
            image.save(OUT / f"{name}-original.png")
            cut = image.convert("RGBA")
            cut.putalpha(mask)
            cut.save(OUT / f"{name}-{model}.png")
        results[model] = dict(load_seconds=round(load, 3), samples=rows)
        del session
    (OUT / "metrics.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
