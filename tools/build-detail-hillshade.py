"""Build a PMTiles archive of detailed shaded relief, zoom levels 9 and 10, for the places Acadian families lived.

Land comes from Copernicus GLO-30 (1 arc-second, about 30 m), averaged to 2 arc-seconds; the sea floor comes from
the same NOAA ETOPO 2022 15 arc-second grids as the worldwide relief. Both are lit by hillshade.py at the same
physical scales as the worldwide relief, with one extra, finer pass for the detail, so the map keeps its look as it
zooms past level 8. Tiles are made in blocks of one zoom-7 tile (8 x 8 tiles at level 10); blocks with no land are
left out, and the blocks that are kept are listed in the archive's metadata and in the manifest the site reads.

Run from the tools folder:
    python build-detail-hillshade.py --glo-cache path/to/glo30 --source-cache path/to/noaa --out detail.pmtiles
Missing source files are downloaded into the two caches. --sample builds the one block around Grand-Pré from
whatever is already in the caches, without downloading.
"""
import argparse
import importlib.util
import json
import math
import shutil
import sqlite3
import tempfile
import time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from contextlib import closing
from functools import lru_cache
from io import BytesIO
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

import numpy as np
import tifffile
from PIL import Image
from pmtiles.reader import Reader
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer

from hillshade import WORLD_PASSES, TILE, Grid, hillshade, latitude, shaded_image

_spec = importlib.util.spec_from_file_location("world_relief", Path(__file__).with_name("build-global-hillshade.py"))
world = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(world)

# The places drawn in detail: (west, south, east, north) in degrees. Add a line to cover another place.
# Only blocks with some land are built, so a box can take in open water freely.
REGIONS = {
    "Maritimes, Gaspé, Îles-de-la-Madeleine, Saint-Pierre-et-Miquelon": (-70.0, 43.0, -55.8, 49.6),
    "St. Lawrence: Montréal, Trois-Rivières, Bécancour, Nicolet, Québec, the estuary, Anticosti, the North Shore": (-74.6, 45.0, -59.0, 50.6),
    "US east coast: New England": (-73.8, 40.9, -66.9, 47.5),
    "US east coast: New York to Virginia": (-78.0, 36.5, -72.0, 41.5),
    "US east coast: the Carolinas and Georgia": (-82.0, 30.0, -75.4, 36.6),
    "Gulf of Mexico: Florida to Texas (Acadiana included), Mexico, Yucatán": (-98.5, 17.8, -80.0, 31.6),
    "Caribbean: Cuba, the Bahamas, Jamaica, Cayman Islands": (-85.2, 17.5, -72.5, 27.4),
    "Caribbean: Hispaniola (Haiti, Dominican Republic), Puerto Rico, Virgin Islands": (-74.6, 17.4, -64.2, 20.2),
    "Caribbean: the Lesser Antilles": (-65.0, 11.9, -59.3, 18.6),
    "Caribbean: Trinidad and Tobago": (-62.0, 10.0, -60.4, 11.4),
    "French Guiana and the lower Amazon": (-54.8, -3.0, -47.65, 6.0),
    "Azores": (-31.5, 36.8, -24.8, 39.9),
    "United Kingdom": (-8.2, 49.8, 1.9, 61.0),
    "France, with Corsica": (-5.3, 41.3, 9.7, 51.2),
}
SAMPLE_REGION = (-64.4, 45.1, -64.3, 45.2)   # Grand-Pré: its block alone
BLOCK_ZOOM, MIN_ZOOM, MAX_ZOOM = 7, 9, 10
STEP = 2 / 3600                               # the detail grid: 2 arc-seconds, from 1 arc-second GLO-30 averaged 2 x 2
SCALE = world.CELL_DEGREES / STEP             # detail cells per 15 arc-second cell
# Lighting: the worldwide relief's two passes, nearly at full strength so the broad shading matches level 8, under a
# finer pass for what GLO-30 adds (chosen by comparing previews of the Annapolis Valley and the Minas Basin).
# Sigmas are in 15 arc-second cells (hillshade multiplies them by SCALE).
DETAIL_PASSES = ((.25, .30, 1.4),) + tuple((sigma, weight * .85, exaggeration) for sigma, weight, exaggeration in WORLD_PASSES)
BUFFER = math.ceil(4 * max(sigma for sigma, _, _ in DETAIL_PASSES) * SCALE) + 4
GLO_URL = "https://copernicus-dem-30m.s3.amazonaws.com/{0}/{0}.tif"
GLO_CELLS = 3600
ATTRIBUTION = ("Copernicus DEM GLO-30: © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided "
               "under COPERNICUS by the European Union and ESA; all rights reserved. NOAA National Centers for "
               "Environmental Information, ETOPO 2022 (doi:10.25921/fd45-gt74)")


def glo_name(lon, lat):
    """the GLO-30 file for the 1-degree cell whose south-west corner is lon, lat"""
    return (f"Copernicus_DSM_COG_10_{'N' if lat >= 0 else 'S'}{abs(lat):02d}_00_"
            f"{'E' if lon >= 0 else 'W'}{abs(lon):03d}_00_DEM")


def fetch_glo(folder, lon, lat):
    """download one GLO-30 cell and keep only its 2 arc-second grid, in whole quarter-metres, compressed (about 3 MB
    instead of 35, to spare the build machine's disk; the rounding changes no tile pixel); a cell with no file is
    open sea, remembered with an empty .sea marker"""
    name = glo_name(lon, lat)
    path, sea = folder / (name + ".npz"), folder / (name + ".sea")
    if path.is_file() or sea.is_file() or (folder / (name + ".tif")).is_file():
        return
    temporary = folder / (name + ".part")
    for attempt in range(3):
        try:
            with urlopen(GLO_URL.format(name), timeout=120) as response, temporary.open("wb") as target:
                shutil.copyfileobj(response, target, length=1024 * 1024)
                expected = response.headers.get("Content-Length")
                if expected and target.tell() != int(expected):
                    raise OSError("Incomplete GLO-30 download")
            heights = read_glo_file(temporary, lon, lat)
            quarters = np.clip(np.rint(heights * 4), -32768, 32767).astype(np.int16)
            np.savez_compressed(folder / (name + ".tmp.npz"), z=quarters)
            (folder / (name + ".tmp.npz")).replace(path)
            temporary.unlink()
            return
        except HTTPError as error:
            temporary.unlink(missing_ok=True)
            if error.code in (403, 404):
                sea.touch()
                return
            if attempt == 2:
                raise
        except (URLError, OSError, ValueError):
            temporary.unlink(missing_ok=True)
            if attempt == 2:
                raise
        time.sleep(2 ** attempt)


def read_glo_file(path, lon, lat):
    """GLO-30 heights for one cell at 2 arc-seconds (1800 x 1800), north row first, checked against its geotags.
    North of 50 degrees the files have fewer columns (2400 between 50 and 60), each covering more longitude; their
    rows are averaged in pairs and their columns are resampled by area to the same 2 arc-second grid."""
    with tifffile.TiffFile(path) as tif:
        page = tif.pages[0]
        scale = page.tags["ModelPixelScaleTag"].value
        tie = page.tags["ModelTiepointTag"].value
        z = page.asarray().astype(np.float32)
    rows, columns = z.shape
    if rows != GLO_CELLS or columns not in (3600, 2400, 1800, 1200) or not (
            math.isclose(scale[1], 1 / GLO_CELLS) and math.isclose(scale[0], 1 / columns)):
        raise ValueError(f"Unexpected GLO-30 layout in {path.name}: {z.shape}, {scale[:2]}")
    # The tie point is the north-west corner of the cell, give or take half a sample (the files mark their
    # samples as points). Either way the samples run from the corner, evenly spaced.
    if abs(tie[3] - lon) > 1 / columns or abs(tie[4] - (lat + 1)) > 1 / GLO_CELLS:
        raise ValueError(f"Unexpected GLO-30 position in {path.name}: {tie[3:5]}")
    z[~np.isfinite(z)] = 0
    z = z.reshape(GLO_CELLS // 2, 2, columns).mean(axis=1)
    out = GLO_CELLS // 2
    if columns == 2 * out:
        return z.reshape(out, out, 2).mean(axis=2)
    # area-weighted resampling along each row: the running total of heights, read at the new cell edges
    total = np.concatenate([np.zeros((z.shape[0], 1), np.float64), np.cumsum(z, axis=1, dtype=np.float64)], axis=1)
    edges = np.arange(out + 1) * (columns / out)
    whole = np.minimum(np.floor(edges).astype(int), columns - 1)
    part = edges - whole
    at_edges = total[:, whole] + part * (total[:, whole + 1] - total[:, whole])
    return (np.diff(at_edges, axis=1) * (out / columns)).astype(np.float32)


@lru_cache(maxsize=16)
def read_glo(folder, lon, lat):
    """a cell's 2 arc-second grid: from the build's .npz, or from a GeoTIFF put in the cache by hand"""
    name = glo_name(lon, lat)
    if (folder / (name + ".npz")).is_file():
        with np.load(folder / (name + ".npz")) as stored:
            return stored["z"].astype(np.float32) / 4
    if (folder / (name + ".tif")).is_file():
        return read_glo_file(folder / (name + ".tif"), lon, lat)
    return None


def block_samples(block_x, block_y):
    """longitudes and latitudes of the level-10 pixel centres in one zoom-7 block"""
    side = TILE << (MAX_ZOOM - BLOCK_ZOOM)
    samples = (np.arange(side, dtype=np.float64) + .5) / side
    count = 1 << BLOCK_ZOOM
    return (block_x + samples) / count * 360 - 180, latitude((block_y + samples) / count)


def detail_grid(glo_folder, etopo_folder, lon, lat):
    """2 arc-second heights around the samples: GLO-30 on land, ETOPO 2022 below sea level and where GLO-30 has no
    file (open sea), so the coast comes from GLO-30 and the sea floor carries on under it"""
    west = math.floor(lon[0] / STEP) * STEP - BUFFER * STEP
    north = math.ceil(lat[0] / STEP) * STEP + BUFFER * STEP
    columns = math.ceil((lon[-1] - west) / STEP) + BUFFER + 1
    rows = math.ceil((north - lat[-1]) / STEP) + BUFFER + 1
    cell_lon = west + (np.arange(columns) + .5) * STEP
    cell_lat = north - (np.arange(rows) + .5) * STEP
    etopo = world.elevation_grid(etopo_folder, cell_lon, cell_lat)
    sea_floor = np.minimum(etopo.sample(cell_lon, cell_lat), 0).astype(np.float32)
    land = np.full((rows, columns), np.nan, dtype=np.float32)
    for cell_south in range(math.floor(cell_lat[-1]), math.floor(cell_lat[0]) + 1):
        for cell_west in range(math.floor(cell_lon[0]), math.floor(cell_lon[-1]) + 1):
            heights = read_glo(glo_folder, cell_west, cell_south)
            if heights is None:
                continue
            # where this cell's 1800 x 1800 samples fall in the grid
            c0 = round((cell_west - west) / STEP)
            r0 = round((north - (cell_south + 1)) / STEP)
            x0, x1 = max(0, c0), min(columns, c0 + heights.shape[1])
            y0, y1 = max(0, r0), min(rows, r0 + heights.shape[0])
            if x0 < x1 and y0 < y1:
                land[y0:y1, x0:x1] = heights[y0 - r0:y1 - r0, x0 - c0:x1 - c0]
    z = np.where(np.isfinite(land) & (land > 0), land, sea_floor)
    return Grid(z, west + STEP / 2, north - STEP / 2, STEP)


def render_block(job):
    glo_folder, etopo_folder, block_x, block_y = job
    lon, lat = block_samples(block_x, block_y)
    grid = detail_grid(glo_folder, etopo_folder, lon, lat)
    hillshade(grid, passes=DETAIL_PASSES, scale=SCALE)
    shade = grid.sample(lon, lat)
    side = 1 << (MAX_ZOOM - BLOCK_ZOOM)
    tiles = []
    for zoom in range(MAX_ZOOM, MIN_ZOOM - 1, -1):
        for y in range(side):
            for x in range(side):
                image = shaded_image(shade[y * TILE:(y + 1) * TILE, x * TILE:(x + 1) * TILE])
                stream = BytesIO()
                image.save(stream, format="WEBP", lossless=True, method=3)
                tiles.append((zxy_to_tileid(zoom, block_x * side + x, block_y * side + y), stream.getvalue()))
        half = shade.shape[0] // 2
        shade = shade.reshape(half, 2, half, 2).mean(axis=(1, 3))
        side //= 2
    return tiles


def tile_of(lon, lat, zoom):
    count = 1 << zoom
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2
    return min(count - 1, int((lon + 180) / 360 * count)), min(count - 1, int(y * count))


def blocks_for(boxes):
    blocks = set()
    for west, south, east, north in boxes:
        x0, y0 = tile_of(west, north, BLOCK_ZOOM)
        x1, y1 = tile_of(east, south, BLOCK_ZOOM)
        blocks.update((x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1))
    return sorted(blocks)


def block_cells(block_x, block_y):
    """the GLO-30 1-degree cells (south-west corners) a block needs, buffer included"""
    lon, lat = block_samples(block_x, block_y)
    pad = (BUFFER + 2) * STEP
    return [(x, y) for y in range(math.floor(lat[-1] - pad), math.floor(lat[0] + pad) + 1)
            for x in range(math.floor(lon[0] - pad), math.floor(lon[-1] + pad) + 1)]


def has_land(glo_folder, block):
    lon, lat = block_samples(*block)
    return any((glo_folder / (glo_name(x, y) + ".npz")).is_file() or (glo_folder / (glo_name(x, y) + ".tif")).is_file()
               for y in range(math.floor(lat[-1]), math.floor(lat[0]) + 1)
               for x in range(math.floor(lon[0]), math.floor(lon[-1]) + 1))


def etopo_files(blocks):
    names = set()
    for block in blocks:
        lon, lat = block_samples(*block)
        pad = (BUFFER + 2) * STEP + world.BUFFER * world.CELL_DEGREES
        for y in (lat[0] + pad, lat[-1] - pad):
            for x in (lon[0] - pad, lon[-1] + pad):
                column = math.floor((x + 180) / 15) % world.LONGITUDE_FILES
                row = math.floor((90 - y) / 15)
                names.add(world.source_name(column, row))
    return sorted(names)


def verify_archive(path, blocks):
    with path.open("rb") as file:
        def get_bytes(offset, length):
            file.seek(offset)
            return file.read(length)
        reader = Reader(get_bytes)
        header = reader.header()
        per_block = sum(4 ** (zoom - BLOCK_ZOOM) for zoom in range(MIN_ZOOM, MAX_ZOOM + 1))
        if (header["addressed_tiles_count"] != per_block * len(blocks) or header["min_zoom"] != MIN_ZOOM
                or header["max_zoom"] != MAX_ZOOM or header["tile_type"] != TileType.WEBP):
            raise ValueError("Detail archive has unexpected coverage or encoding")
        metadata = reader.metadata()
        if metadata.get("format") != "webp" or sorted(map(tuple, metadata.get("blocks", []))) != sorted(blocks):
            raise ValueError("Detail archive has unexpected metadata")
        for block_x, block_y in (blocks[0], blocks[-1]):
            for zoom in (MIN_ZOOM, MAX_ZOOM):
                factor = 1 << (zoom - BLOCK_ZOOM)
                pixels = reader.get(zoom, block_x * factor, block_y * factor)
                with Image.open(BytesIO(pixels)) as image:
                    image.load()
                    if image.size != (TILE, TILE) or image.format != "WEBP":
                        raise ValueError(f"Invalid tile {zoom}/{block_x * factor}/{block_y * factor}")


def build_archive(glo_folder, etopo_folder, output, workers, blocks):
    jobs = [(glo_folder, etopo_folder, x, y) for x, y in blocks]
    with tempfile.TemporaryDirectory(dir=output.parent) as temporary:
        temporary = Path(temporary)
        with closing(sqlite3.connect(temporary / "tiles.sqlite")) as db:
            db.execute("PRAGMA journal_mode = OFF")
            db.execute("CREATE TABLE tiles (id INTEGER PRIMARY KEY, image BLOB NOT NULL)")
            with ProcessPoolExecutor(max_workers=workers) as pool:
                for i, tiles in enumerate(pool.map(render_block, jobs), 1):
                    db.executemany("INSERT INTO tiles VALUES (?, ?)", tiles)
                    print(f"Rendered {i}/{len(jobs)} detail blocks", flush=True)
            db.commit()
            archive = temporary / output.name
            lons = [block_samples(*block)[0] for block in blocks]
            lats = [block_samples(*block)[1] for block in blocks]
            with archive.open("wb") as file:
                writer = Writer(file)
                for tile_id, pixels in db.execute("SELECT id, image FROM tiles ORDER BY id"):
                    writer.write_tile(tile_id, pixels)
                writer.finalize({
                    "tile_type": TileType.WEBP,
                    "tile_compression": Compression.NONE,
                    "min_zoom": MIN_ZOOM, "max_zoom": MAX_ZOOM,
                    "min_lon_e7": round(min(l[0] for l in lons) * 1e7), "max_lon_e7": round(max(l[-1] for l in lons) * 1e7),
                    "min_lat_e7": round(min(l[-1] for l in lats) * 1e7), "max_lat_e7": round(max(l[0] for l in lats) * 1e7),
                }, {
                    "name": "Family Observatory detailed relief",
                    "format": "webp",
                    "attribution": ATTRIBUTION,
                    "blocks": [list(block) for block in blocks],
                })
        verify_archive(archive, blocks)
        archive.replace(output)
    print(f"{output} · {output.stat().st_size:,} bytes, {len(blocks)} blocks", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--glo-cache", type=Path, required=True)
    parser.add_argument("--source-cache", type=Path, required=True, help="ETOPO 2022 15 arc-second GeoTIFFs")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, help="also write the blocks as JSON, for the site's manifest")
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--sample", action="store_true", help="only the block around Grand-Pré, from the caches")
    args = parser.parse_args()
    glo_folder, etopo_folder = args.glo_cache.resolve(), args.source_cache.resolve()
    blocks = blocks_for([SAMPLE_REGION] if args.sample else REGIONS.values())
    if not args.sample:
        glo_folder.mkdir(parents=True, exist_ok=True)
        etopo_folder.mkdir(parents=True, exist_ok=True)
        cells = sorted({cell for block in blocks for cell in block_cells(*block)})
        with ThreadPoolExecutor(max_workers=6) as pool:
            for i, _ in enumerate(pool.map(lambda cell: fetch_glo(glo_folder, *cell), cells), 1):
                if i == len(cells) or i % 25 == 0:
                    print(f"GLO-30 cells checked: {i}/{len(cells)}", flush=True)
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(world.fetch_source, [etopo_folder / name for name in etopo_files(blocks)]))
    blocks = [block for block in blocks if has_land(glo_folder, block)]
    if not blocks:
        raise SystemExit("No block has any GLO-30 land in the cache")
    print(f"{len(blocks)} blocks with land", flush=True)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    build_archive(glo_folder, etopo_folder, args.out.resolve(), args.workers, blocks)
    if args.manifest:
        args.manifest.write_text(json.dumps({"minZoom": MIN_ZOOM, "maxZoom": MAX_ZOOM, "blockZoom": BLOCK_ZOOM,
                                             "blocks": [list(block) for block in blocks]}) + "\n")


if __name__ == "__main__":
    main()
