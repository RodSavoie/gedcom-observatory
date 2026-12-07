"""Builds site/data/map/water-big.json and water-detail.json: rivers wide enough to be areas, reservoirs and lakes, for the
map in "Where They Lived", drawn in the sea's colour. water-big.json holds the great waters (the St. Lawrence, the rivers
around Montreal, the big lakes), shown from far out; water-detail.json holds the rest, shown only close up. The OSM coastline stops at the mouth of tidal rivers and
HydroLAKES leaves out many reservoirs, so without this layer the wide Petitcodiac at Moncton, or Turtle Creek Reservoir,
show only as a thin river line. Nothing here runs on the website.

Source: OpenStreetMap water areas (gis_osm_water_a_free_1) from Geofabrik's free shapefiles, ODbL,
  https://download.geofabrik.de/north-america/canada.html -> <province>-<date>-free.shp.zip, into tools/map-sources/
Run from this folder:
  pip install pyshp shapely
  python build-map-water.py ../site/data/map map-sources/new-brunswick-*-free.shp.zip map-sources/nova-scotia-*-free.shp.zip ...
  (quebec-*-free.shp.zip and ontario-*-free.shp.zip can be added; only the parts in BOXES below are taken from them)

Kept: OSM fclass water, riverbank and reservoir (no wetlands, no docks) of MIN_HA hectares or more and, for long thin
shapes, at least MIN_WIDTH metres wide on average (narrower streams are already HydroRIVERS lines). Each polygon is
simplified, its rings wound the way d3 wants them (outer ring clockwise), rounded to 1/q degree and delta-encoded:
  {"q": q, "polys": [[[x0, y0, dx1, dy1, ...], hole, ...], ...]}
A polygon goes to water-big.json if it is BIG_KM2 or more, or if its name matches BIG_NAMES (so that a great river cut into
small pieces in OpenStreetMap is not left patchy from far out).
Areas that touch or overlap are merged into one (the St. Lawrence river and estuary, the border lakes repeated in two
provinces' files), so no inner edge is drawn across the water.
"""
import json, math, re, sys, tempfile, zipfile
from pathlib import Path
import shapefile
from shapely.geometry import shape, Polygon, MultiPolygon
from shapely.geometry.polygon import orient
from shapely.validation import make_valid
from shapely.ops import unary_union
from shapely.strtree import STRtree

OUT = Path(sys.argv[1])
SRCS = [Path(p) for p in sys.argv[2:]]
KEEP = {'water', 'riverbank', 'reservoir'}
MIN_HA = 5           # smaller ponds would not show at the zoom where this layer appears
MIN_WIDTH = 50       # metres: a stream narrower than this stays a line
TOLERANCE = 0.0004   # degrees (about 40 m; under half a pixel at the deepest zoom)
Q = 4000             # positions rounded to 1/4000 degree (about 25 m)
BASE = 'gis_osm_water_a_free_1'
BIG_KM2 = 20         # a water area this large (km2) is shown from far out (water-big.json)
BIG_NAMES = re.compile(r"saint-laurent|saint laurent|st\.? lawrence|rivi[eè]re des prairies|mille[- ][iî]les|lac saint-pierre|"
                       r"lac saint-louis|deux[- ]montagnes|lac saint-fran[cç]ois|rivi[eè]re richelieu|rivi[eè]re saint-jean|saint john river", re.I)
# Large provinces: only the parts inside these boxes are kept (west, south, east, north, in degrees), so the map does not
# carry every lake of Quebec. A source whose file name starts with a key here is filtered; the others are kept whole.
BOXES = {
    'quebec': [(-74.8, 44.95, -69.6, 47.3),     # the St. Lawrence valley, Lac Saint-François to Île d'Orléans, with the Richelieu
               (-70.6, 46.7, -67.0, 49.4),      # the lower St. Lawrence: Côte-du-Sud, Kamouraska, Rimouski, the north shore
               (-62.1, 47.15, -61.3, 47.8)],    # the Magdalen Islands
    'ontario': [(-77.0, 43.9, -74.3, 45.6)],    # the St. Lawrence from Kingston to Cornwall
}

def hectares(g):
    return g.area * 111.32 ** 2 * math.cos(math.radians(g.centroid.y)) * 100

def width(g):
    # average width of a long shape, in metres: twice its area over its outline
    k = 111320 * math.cos(math.radians(g.centroid.y))
    return 2 * g.area * 111320 * k / max(g.length * (111320 + k) / 2, 1)

def ring(coords):
    pts = [(round(x * Q), round(y * Q)) for x, y in coords]
    out = [pts[0]]
    for p in pts[1:]:
        if p != out[-1]: out.append(p)
    if len(out) < 4: return None
    flat = [out[0][0], out[0][1]]
    for (x0, y0), (x1, y1) in zip(out, out[1:]): flat += [x1 - x0, y1 - y0]
    return flat

def boxes_for(src):
    for k, v in BOXES.items():
        if src.name.lower().startswith(k): return v
    return None

def km2(g):
    return hectares(g) / 100

polys, big, seen = [], [], set()
for src in SRCS:
    boxes = boxes_for(src)
    # the water layer is unpacked to a temporary folder and read from there: Quebec's is over 2 GB, too much to hold in memory
    tmp = tempfile.TemporaryDirectory()
    with zipfile.ZipFile(src) as z:
        for ext in ('.shp', '.shx', '.dbf'): z.extract(BASE + ext, tmp.name)
    r = shapefile.Reader(str(Path(tmp.name) / BASE))
    kept = 0
    # inside the boxes only (pyshp skips the other shapes without reading them), or the whole file
    found = (sr for b in boxes for sr in r.iterShapeRecords(bbox=b)) if boxes else r.iterShapeRecords()
    for sr in found:
        if sr.record['fclass'] not in KEEP or sr.record['osm_id'] in seen: continue
        g = shape(sr.shape.__geo_interface__)
        if not g.is_valid: g = make_valid(g)
        if hectares(g) < MIN_HA: continue
        seen.add(sr.record['osm_id'])
        great = km2(g) >= BIG_KM2 or bool(BIG_NAMES.search(sr.record['name'] or ''))
        g = g.simplify(TOLERANCE, preserve_topology=True)
        parts = [g] if isinstance(g, Polygon) else [p for p in getattr(g, 'geoms', []) if isinstance(p, Polygon)]
        for p in parts:
            if p.is_empty or hectares(p) < MIN_HA / 2 or width(p) < MIN_WIDTH: continue
            (big if great else polys).append(p); kept += 1
    r.close(); tmp.cleanup()
    print(src.name, kept, 'polygons', flush=True)

# Areas that touch or overlap are merged, so no inner edge is drawn across the water: OpenStreetMap maps the St. Lawrence
# as a river and an estuary that overlap near Cap Tourmente. A merged area is great if any of its pieces was.
u = unary_union(big + polys)
merged = list(getattr(u, 'geoms', [u]))
great_tree = STRtree(big)
encoded = {True: [], False: []}
for p in merged:
    if not isinstance(p, Polygon) or p.is_empty: continue
    great = any(p.intersects(big[i]) for i in great_tree.query(p))
    p = orient(p, sign=-1.0)   # outer ring clockwise, holes anticlockwise: what d3 expects
    rings = [ring(p.exterior.coords)] + [ring(h.coords) for h in p.interiors if hectares(Polygon(h)) >= 1]
    if rings[0] is None: continue
    encoded[great].append([x for x in rings if x])

for name, ps in (('water-big.json', encoded[True]), ('water-detail.json', encoded[False])):
    out = OUT / name
    out.write_text(json.dumps({'q': Q, 'polys': ps}, separators=(',', ':')))
    print(out, len(ps), 'polygons', sum(len(x) for p in ps for x in p) // 2, 'points', round(out.stat().st_size / 1e6, 2), 'MB')
