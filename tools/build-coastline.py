"""Build shoreline tiles from the OSM split Web Mercator land shapefile."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack, closing
import gzip
import json
import math
import os
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import numpy as np
import shapefile
from pmtiles.reader import Reader
from pmtiles.tile import Compression, TileType, tileid_to_zxy, zxy_to_tileid
from pmtiles.writer import Writer
from shapely import box, clip_by_rect, disjoint_subset_union_all, from_wkb, make_valid, simplify, transform
from shapely.errors import GEOSException
from shapely.geometry import shape
from shapely.strtree import STRtree


# Maritimes, Gaspé, the Magdalen Islands, and Newfoundland.
REGION = (-69.8, 42.7, -52.5, 52.3)
PILOT_ZOOMS = (9, 10)
WORLD_ZOOMS = (6, 7, 8, 9, 10)
REGIONAL_TOLERANCE = {6: 0.35, 7: 0.28, 8: 0.21}
MIN_LAKE_PIXELS = {6: 9, 7: 6.25, 8: 6.25, 9: 2.25, 10: 1}
MERCATOR_EDGE = 20037508.342789244
WORLD = MERCATOR_EDGE * 2
MAX_LAT = math.degrees(math.atan(math.sinh(math.pi)))
WORLD_REGION = (-180, -MAX_LAT, 180, MAX_LAT)
WORLD_BOX = box(-MERCATOR_EDGE, -MERCATOR_EDGE, MERCATOR_EDGE, MERCATOR_EDGE)
WORLD_RIM = WORLD_BOX.boundary.buffer(1)
BLOCK_ZOOM = 6
BLOCK_MARGIN = WORLD / 2 ** min(PILOT_ZOOMS)
EXTENT = 4096
LOWER_AMAZON_WATER = Path(__file__).with_name("map-data") / "lower-amazon-water-3857.json.gz"


def tile_xy(lon, lat, zoom):
    count = 2 ** zoom
    return (int((lon + 180) / 360 * count),
            int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * count / 2))


def tile_ranges(region, zooms=PILOT_ZOOMS):
    west, south, east, north = region
    return {zoom: (*tile_xy(west, north, zoom), *tile_xy(east, south, zoom)) for zoom in zooms}


def tile_bounds(zoom, x, y):
    size = WORLD / 2 ** zoom
    left, top = x * size - MERCATOR_EDGE, MERCATOR_EDGE - y * size
    return left, top - size, left + size, top


def pieces(geometry, kind):
    if geometry.is_empty:
        return
    if geometry.geom_type == kind:
        yield geometry
    elif hasattr(geometry, "geoms"):
        for part in geometry.geoms:
            yield from pieces(part, kind)


def land_shapes(path, bounds=None):
    with ZipFile(path) as archive:
        source = next(name for name in archive.namelist() if name.lower().endswith(".shp"))
        with archive.open(source) as stream, shapefile.Reader(shp=stream) as reader:
            for feature in reader.iterShapes():
                if not feature.points:
                    continue
                if bounds:
                    left, bottom, right, top = bounds
                    x1, y1, x2, y2 = feature.bbox
                    if x2 < left or x1 > right or y2 < bottom or y1 > top:
                        continue
                geometry = shape(feature.__geo_interface__)
                yield geometry if geometry.is_valid else make_valid(geometry)


def lake_shapes(path):
    # HydroLAKES is geographic WGS84; the coastline is already in Web Mercator.
    def project(coords):
        lon, lat = coords.T
        radians = np.radians(np.clip(lat, -MAX_LAT, MAX_LAT))
        return np.column_stack((lon * MERCATOR_EDGE / 180,
                                np.arcsinh(np.tan(radians)) * MERCATOR_EDGE / math.pi))

    for geometry in land_shapes(path):
        projected = transform(geometry, project)
        yield projected if projected.is_valid else make_valid(projected)


def clip_geometry(geometry, bounds):
    # Rectangular clipping can leave a degenerate ring when a point lies
    # almost exactly on the edge. Use the full intersection for those cases.
    try:
        clipped = clip_by_rect(geometry, *bounds)
        if clipped.is_valid:
            return clipped
    except GEOSException:
        pass
    return geometry.intersection(box(*bounds))


def clipped_land(geometries, crop):
    bounds = crop.bounds
    parts = []
    for geometry in geometries:
        clipped = clip_geometry(geometry, bounds)
        parts.extend(pieces(clipped, "Polygon"))
    return disjoint_subset_union_all(parts)


def extract_land(path, coverage):
    # Leave room outside every pilot tile so the crop never becomes a shoreline.
    rectangles = [tile_bounds(z, x, y) for z, (l, t, r, b) in coverage.items()
                  for x, y in ((l - 1, t - 1), (r + 1, b + 1))]
    crop = box(min(r[0] for r in rectangles), min(r[1] for r in rectangles),
               max(r[2] for r in rectangles), max(r[3] for r in rectangles))
    land = clipped_land(land_shapes(path, crop.bounds), crop)
    if land.is_empty:
        raise ValueError("The source has no land polygons in the pilot area")
    return land


def svg_path(points, bounds, closed):
    left, _, right, top = bounds
    scale = EXTENT / (right - left)
    run = []
    for x, y in points:
        p = (round((x - left) * scale), round((top - y) * scale))
        if not run or p != run[-1]:
            run.append(p)
    if closed and run and run[0] == run[-1]:
        run.pop()
    if len(run) < (3 if closed else 2):
        return ""
    return "M" + " ".join(f"{x},{y}" for x, y in run) + ("Z" if closed else "")


def encode_tile(fill, coast):
    payload = json.dumps([fill, coast], separators=(",", ":")).encode()
    return gzip.compress(payload, compresslevel=6, mtime=0)


WATER_TILE = encode_tile("", "")
LAND_TILE = encode_tile(f"M0,0 {EXTENT},0 {EXTENT},{EXTENT} 0,{EXTENT}Z", "")


def draw_tiles(land, zoom, tiles, at_rim=False, lakes=None):
    # Cut fill and shoreline from the same simplified geometry. Block and tile
    # edges are outside the shoreline geometry, apart from the map's outer rim.
    metres_per_pixel = WORLD / (2 ** zoom * 256)
    tolerance = metres_per_pixel * REGIONAL_TOLERANCE.get(zoom, 0.15)
    polygons = list(pieces(land, "Polygon"))
    if zoom in REGIONAL_TOLERANCE:
        # Skip islands too small to see in regional views.
        minimum = metres_per_pixel * 0.75
        visible = []
        for polygon in polygons:
            left, bottom, right, top = polygon.bounds
            if max(right - left, top - bottom) >= minimum:
                visible.append(polygon)
        polygons = visible
    # Simplify each connected landmass separately to keep dense archipelagos fast.
    # Join any outlines that touch after simplification before drawing the fill.
    if not polygons:
        yield from ((tile_id, WATER_TILE) for tile_id, _, _ in tiles)
        return
    parts = simplify(polygons, tolerance, preserve_topology=True)
    simplified = disjoint_subset_union_all(parts)
    if lakes is not None:
        lake_tolerance = metres_per_pixel * (0.5 if zoom in REGIONAL_TOLERANCE else 0.25)
        water = simplify(list(pieces(lakes, "Polygon")), lake_tolerance, preserve_topology=True)
        simplified = simplified.difference(disjoint_subset_union_all(water))
        if simplified.is_empty:
            yield from ((tile_id, WATER_TILE) for tile_id, _, _ in tiles)
            return
    polygons = list(pieces(simplified, "Polygon"))
    outline = simplified.boundary
    if at_rim:
        outline = outline.difference(WORLD_RIM)
    shoreline = list(pieces(outline, "LineString"))
    fill_index, coast_index = STRtree(polygons), STRtree(shoreline)
    for tile_id, x, y in tiles:
        bounds = tile_bounds(zoom, x, y)
        crop = box(*bounds)
        fill, coast = [], []
        for i in fill_index.query(crop):
            clipped = clip_geometry(polygons[i], bounds)
            for polygon in pieces(clipped, "Polygon"):
                fill.append(svg_path(polygon.exterior.coords, bounds, True))
                fill.extend(svg_path(hole.coords, bounds, True) for hole in polygon.interiors)
        left, bottom, right, top = bounds
        # A tiny margin preserves segments that lie exactly on a tile edge.
        # It rounds away when coordinates are encoded.
        line_bounds = (left - 1e-7, bottom - 1e-7, right + 1e-7, top + 1e-7)
        for i in coast_index.query(crop):
            coast.extend(svg_path(line.coords, bounds, False)
                         for line in pieces(clip_geometry(shoreline[i], line_bounds), "LineString"))
        if fill or coast:
            yield tile_id, encode_tile("".join(fill), "".join(coast))
        else:
            yield tile_id, WATER_TILE


def prepare_tiles(land, coverage):
    for zoom, (left, top, right, bottom) in coverage.items():
        tiles = sorted((zxy_to_tileid(zoom, x, y), x, y)
                       for y in range(top, bottom + 1) for x in range(left, right + 1))
        yield from draw_tiles(land, zoom, tiles)


def index_polygons(geometries, database, description):
    print(f"Indexing the worldwide {description} polygons", flush=True)
    database.execute("CREATE TABLE land (id INTEGER PRIMARY KEY, geometry BLOB, area REAL)")
    database.execute("CREATE VIRTUAL TABLE bounds USING rtree(id, west, east, south, north)")
    batch = []

    def store_batch():
        with database:
            database.executemany("INSERT INTO land VALUES (?, ?, ?)", ((key, wkb, area) for key, wkb, area, _ in batch))
            database.executemany("INSERT INTO bounds VALUES (?, ?, ?, ?, ?)",
                                 ((key, west, east, south, north) for key, _, _, (west, south, east, north) in batch))
        batch.clear()

    for key, geometry in enumerate(geometries, 1):
        if not geometry.is_empty:
            batch.append((key, geometry.wkb, geometry.area, geometry.bounds))
            if len(batch) == 256:
                store_batch()
    store_batch()
    count = database.execute("SELECT count(*) FROM land").fetchone()[0]
    if not count:
        raise ValueError(f"The source had no {description} polygons")
    print(f"Indexed {count:,} {description} geometries", flush=True)


def load_block(database, bounds, inland_water=None, minimum_area=None):
    west, south, east, north = bounds
    crop = box(west - BLOCK_MARGIN, south - BLOCK_MARGIN, east + BLOCK_MARGIN, north + BLOCK_MARGIN)
    left, bottom, right, top = crop.bounds
    query = """
        SELECT land.geometry
        FROM bounds CROSS JOIN land ON land.id = bounds.id
        WHERE bounds.west <= ? AND bounds.east >= ? AND bounds.south <= ? AND bounds.north >= ?
    """
    parameters = (right, left, top, bottom)
    if minimum_area is not None:
        query += " AND land.area >= ?"
        parameters += (minimum_area,)
    rows = database.execute(query, parameters)
    land = clipped_land((from_wkb(row[0]) for row in rows), crop)
    # The marine coastline can close a river at its mouth. Subtract the
    # mapped channels before generating both the land fill and bank outlines.
    if inland_water is not None and inland_water.intersects(crop):
        land = land.difference(clip_geometry(inland_water, crop.bounds))
    return land


def zoom_start(zoom):
    return (4 ** zoom - 1) // 3


def render_blocks(database_url, zoom, start, stop, inland_water=None, lake_database_url=None):
    tiles_per_block = 4 ** (zoom - BLOCK_ZOOM)
    # Small lakes enter the map as they reach a visible size on the screen.
    minimum_lake_area = MIN_LAKE_PIXELS[zoom] * (WORLD / (2 ** zoom * 256)) ** 2
    result = []
    with ExitStack() as connections:
        database = connections.enter_context(closing(sqlite3.connect(database_url, uri=True)))
        lake_db = connections.enter_context(closing(sqlite3.connect(lake_database_url, uri=True))) if lake_database_url else None
        for index in range(start, stop):
            _, x, y = tileid_to_zxy(zoom_start(BLOCK_ZOOM) + index)
            bounds = tile_bounds(BLOCK_ZOOM, x, y)
            land = load_block(database, bounds, inland_water)
            # Descendants of a block are consecutive in PMTiles Hilbert order.
            first = zoom_start(zoom) + index * tiles_per_block
            ids = range(first, first + tiles_per_block)
            block = box(*bounds)
            if land.disjoint(block):
                result.extend((tile_id, WATER_TILE) for tile_id in ids)
                continue
            lakes = load_block(lake_db, bounds, minimum_area=minimum_lake_area) if lake_db is not None else None
            if lakes is not None and lakes.disjoint(block):
                lakes = None
            if lakes is None and land.covers(block):
                result.extend((tile_id, LAND_TILE) for tile_id in ids)
            else:
                at_rim = min(x, y) == 0 or max(x, y) == 2 ** BLOCK_ZOOM - 1
                tiles = ((tile_id, *tileid_to_zxy(tile_id)[1:]) for tile_id in ids)
                result.extend(draw_tiles(land, zoom, tiles, at_rim, lakes))
    return result


def worldwide_tiles(index_path, coverage, lake_index_path=None):
    database_url = index_path.resolve().as_uri() + "?mode=ro"
    lake_database_url = lake_index_path.resolve().as_uri() + "?mode=ro" if lake_index_path else None
    block_count = 4 ** BLOCK_ZOOM
    with gzip.open(LOWER_AMAZON_WATER, "rt", encoding="utf-8") as source:
        inland_water = shape(json.load(source))
    with ThreadPoolExecutor(max_workers=min(os.cpu_count() or 4, 8)) as pool:
        for zoom in coverage:
            print(f"Building worldwide coastline zoom {zoom}", flush=True)
            # Keep the queued blocks bounded and write completed blocks in tile ID order.
            for start in range(0, block_count, 64):
                stop = min(start + 64, block_count)
                jobs = [pool.submit(render_blocks, database_url, zoom, i, min(i + 8, stop), inland_water, lake_database_url)
                        for i in range(start, stop, 8)]
                for job in jobs:
                    yield from job.result()
                if stop % 512 == 0:
                    print(f"Zoom {zoom}: {stop:,}/{block_count:,} blocks", flush=True)


def write_archive(output, tiles, region, name, has_lakes=False):
    metadata = {
        "name": name,
        "format": "path-json",
        "attribution": "© OpenStreetMap contributors (ODbL)",
        "license": "https://www.openstreetmap.org/copyright",
        "source": "https://osmdata.openstreetmap.de/data/land-polygons.html",
    }
    if has_lakes:
        metadata["attribution"] += "; HydroLAKES (Messager et al., 2016; CC BY 4.0)"
        metadata["lake_source"] = "https://www.hydrosheds.org/products/hydrolakes"
        metadata["lake_license"] = "https://creativecommons.org/licenses/by/4.0/"
    with output.open("wb") as file:
        writer = Writer(file)
        for tile_id, payload in tiles:
            writer.write_tile(tile_id, payload)
        writer.finalize({
            "tile_type": TileType.UNKNOWN,
            "tile_compression": Compression.GZIP,
            "min_lon_e7": round(region[0] * 1e7), "min_lat_e7": round(region[1] * 1e7),
            "max_lon_e7": round(region[2] * 1e7), "max_lat_e7": round(region[3] * 1e7),
        }, metadata)


def verify_archive(output, coverage, worldwide, has_lakes=False):
    expected = sum((right - left + 1) * (bottom - top + 1) for left, top, right, bottom in coverage.values())
    samples = [("upper Bay of Fundy", -64.6, 45.74)]
    if worldwide:
        samples += [("San Francisco Bay", -122.466, 37.807), ("Rio de Janeiro", -43.16, -22.95),
                    ("Cape Town", 18.42, -33.917), ("Tokyo Bay", 139.80, 35.544)]
    with output.open("rb") as file:
        def read(offset, length):
            file.seek(offset)
            return file.read(length)

        archive = Reader(read)
        header = archive.header()
        if (header["addressed_tiles_count"] != expected or header["min_zoom"] != min(coverage)
                or header["max_zoom"] != max(coverage)):
            raise ValueError("Unexpected archive tile count")
        for zoom in coverage:
            for name, lon, lat in samples:
                payload = archive.get(zoom, *tile_xy(lon, lat, zoom))
                if payload is None or not all(json.loads(gzip.decompress(payload))):
                    raise ValueError(f"Expected land and coastline near {name} at zoom {zoom}")
            if worldwide:
                for name, lon, lat, expected_tile in [
                    ("open Pacific", -135, -20, WATER_TILE), ("Sahara", 10, 23, LAND_TILE),
                ]:
                    if archive.get(zoom, *tile_xy(lon, lat, zoom)) != expected_tile:
                        raise ValueError(f"Unexpected tile near {name} at zoom {zoom}")
        if has_lakes and archive.get(10, *tile_xy(-87.5, 47.6, 10)) != WATER_TILE:
            raise ValueError("Expected open water in the centre of Lake Superior")
    return expected


def build_archive(source, output, manifest, worldwide=False, lake_source=None):
    if worldwide:
        coverage = {zoom: (0, 0, 2 ** zoom - 1, 2 ** zoom - 1) for zoom in WORLD_ZOOMS}
        with TemporaryDirectory(prefix="coastline-index-", dir=output.parent) as temp:
            index_path = Path(temp, "land.sqlite")
            with closing(sqlite3.connect(index_path)) as database:
                index_polygons(land_shapes(source), database, "land")
            lake_index_path = None
            if lake_source:
                lake_index_path = Path(temp, "lakes.sqlite")
                with closing(sqlite3.connect(lake_index_path)) as database:
                    index_polygons(lake_shapes(lake_source), database, "lake")
            write_archive(output, worldwide_tiles(index_path, coverage, lake_index_path), WORLD_REGION,
                          "Family Observatory worldwide shorelines", bool(lake_source))
    else:
        coverage = tile_ranges(REGION)
        land = extract_land(source, coverage)
        write_archive(output, prepare_tiles(land, coverage), REGION, "Family Observatory coastline pilot")
    count = verify_archive(output, coverage, worldwide, bool(lake_source))
    config = {"archive": output.name, "tiles": coverage}
    if lake_source:
        config["lakes"] = True
    manifest.write_text(json.dumps(config, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Built {count:,} tiles, {output.stat().st_size:,} bytes", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True, help="Split Mercator land shapefile zip")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--worldwide", action="store_true", help="Build the full world at zoom levels 6 to 10")
    parser.add_argument("--lakes", type=Path, help="HydroLAKES polygon shapefile zip for the worldwide archive")
    args = parser.parse_args()
    if args.lakes and not args.worldwide:
        parser.error("--lakes requires --worldwide")
    build_archive(args.source, args.out, args.manifest, args.worldwide, args.lakes)
