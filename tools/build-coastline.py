"""Build the opt-in shoreline pilot from the OSM split Web Mercator land shapefile."""
import argparse
import gzip
import json
import math
from pathlib import Path
from zipfile import ZipFile

import shapefile
from pmtiles.reader import Reader
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer
from shapely import box, make_valid, union_all
from shapely.geometry import shape
from shapely.strtree import STRtree


# Maritimes, Gaspé, the Magdalen Islands, and Newfoundland.
REGION = (-69.8, 42.7, -52.5, 52.3)
ZOOMS = (9, 10)
MERCATOR_EDGE = 20037508.342789244
WORLD = MERCATOR_EDGE * 2
EXTENT = 4096


def tile_xy(lon, lat, zoom):
    count = 2 ** zoom
    return (int((lon + 180) / 360 * count),
            int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * count / 2))


def tile_ranges(region, zooms=ZOOMS):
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


def extract_land(path, coverage):
    # Leave room outside every pilot tile so the crop never becomes a shoreline.
    rectangles = [tile_bounds(z, x, y) for z, (l, t, r, b) in coverage.items()
                  for x, y in ((l - 1, t - 1), (r + 1, b + 1))]
    crop = box(min(r[0] for r in rectangles), min(r[1] for r in rectangles),
               max(r[2] for r in rectangles), max(r[3] for r in rectangles))
    with ZipFile(path) as archive:
        source = next(name for name in archive.namelist() if name.lower().endswith(".shp"))
        left, bottom, right, top = crop.bounds
        with archive.open(source) as stream, shapefile.Reader(shp=stream) as reader:
            parts = []
            for feature in reader.iterShapes():
                if not feature.points:
                    continue
                x1, y1, x2, y2 = feature.bbox
                if x2 < left or x1 > right or y2 < bottom or y1 > top:
                    continue
                geometry = shape(feature.__geo_interface__)
                if not geometry.is_valid:
                    geometry = make_valid(geometry)
                if geometry.intersects(crop):
                    parts.extend(pieces(geometry.intersection(crop), "Polygon"))
    land = union_all(parts)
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


def prepare_tiles(land, coverage):
    for zoom, (left, top, right, bottom) in coverage.items():
        # Simplify once per zoom, then cut the fill and true coastline from the
        # same geometry. Tile edges will never become part of the coast stroke.
        simplified = land.simplify(WORLD / (2 ** zoom * 256) * 0.15, preserve_topology=True)
        polygons = list(pieces(simplified, "Polygon"))
        shoreline = list(pieces(simplified.boundary, "LineString"))
        fill_index, coast_index = STRtree(polygons), STRtree(shoreline)
        for y in range(top, bottom + 1):
            for x in range(left, right + 1):
                bounds = tile_bounds(zoom, x, y)
                crop = box(*bounds)
                fill, coast = [], []
                for i in fill_index.query(crop, predicate="intersects"):
                    for polygon in pieces(polygons[i].intersection(crop), "Polygon"):
                        fill.append(svg_path(polygon.exterior.coords, bounds, True))
                        fill.extend(svg_path(hole.coords, bounds, True) for hole in polygon.interiors)
                for i in coast_index.query(crop, predicate="intersects"):
                    coast.extend(svg_path(line.coords, bounds, False)
                                 for line in pieces(shoreline[i].intersection(crop), "LineString"))
                payload = json.dumps(["".join(fill), "".join(coast)], separators=(",", ":")).encode()
                yield (zxy_to_tileid(zoom, x, y), gzip.compress(payload, mtime=0))


def build_archive(source, output, manifest):
    coverage = tile_ranges(REGION)
    land = extract_land(source, coverage)
    tiles = sorted(prepare_tiles(land, coverage))
    if not tiles:
        raise ValueError("No coastline tiles were produced")
    with output.open("wb") as file:
        writer = Writer(file)
        for tile_id, payload in tiles:
            writer.write_tile(tile_id, payload)
        writer.finalize({
            "tile_type": TileType.UNKNOWN,
            "tile_compression": Compression.GZIP,
            "min_lon_e7": round(REGION[0] * 1e7), "min_lat_e7": round(REGION[1] * 1e7),
            "max_lon_e7": round(REGION[2] * 1e7), "max_lat_e7": round(REGION[3] * 1e7),
        }, {
            "name": "Family Observatory coastline pilot",
            "format": "path-json",
            "attribution": "© OpenStreetMap contributors (ODbL)",
            "license": "https://www.openstreetmap.org/copyright",
            "source": "https://osmdata.openstreetmap.de/data/land-polygons.html",
        })
    with output.open("rb") as file:
        def read(offset, length):
            file.seek(offset)
            return file.read(length)
        archive = Reader(read)
        if archive.header()["addressed_tiles_count"] != len(tiles):
            raise ValueError("Unexpected archive tile count")
        for zoom in coverage:
            x, y = tile_xy(-64.6, 45.74, zoom)
            fill, coast = json.loads(gzip.decompress(archive.get(zoom, x, y)))
            if not fill or not coast:
                raise ValueError("Expected a land and coastline tile near the upper Bay of Fundy")
    config = {"archive": output.name, "tiles": coverage}
    manifest.write_text(json.dumps(config, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Built {len(tiles):,} tiles, {output.stat().st_size:,} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True, help="Split Mercator land shapefile zip")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    args = parser.parse_args()
    build_archive(args.source, args.out, args.manifest)
