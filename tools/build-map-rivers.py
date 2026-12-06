"""Builds site/data/map/rivers-detail.json: detailed rivers for the map in "Where They Lived", where Acadian and
French-Canadian families lived (Atlantic Canada, New England, the St. Lawrence) and in Louisiana. Nothing here runs on
the website. The site loads this file with the finer map (world-detail.json) once someone zooms in, and inside these
boxes draws these rivers instead of Natural Earth's.

Source: HydroRIVERS v1.0, North America (HydroSHEDS, Lehner & Grill 2013), CC BY 4.0,
  https://www.hydrosheds.org/products/hydrorivers -> HydroRIVERS_v10_na_shp.zip, into tools/map-sources/
Run from this folder:
  pip install pyshp shapely
  python build-map-rivers.py map-sources/HydroRIVERS_v10_na_shp.zip ../site/data/map

Kept: rivers with an average flow of 1 m3/s or more (HydroRIVERS flow classes 1 to 6). Each river gets a rank like
Natural Earth's (r, 0 the greatest) from its flow class, so the map shows the larger ones first and the smaller ones as
you zoom in. Reaches are joined into whole river lines, simplified, rounded to 0.0001 degree and delta-encoded:
  {"boxes": [[west, south, east, north], ...], "lines": [[r, x0, y0, dx1, dy1, ...], ...]}  (x, y in 1/q degree)
"""
import io, json, sys, zipfile
from pathlib import Path
import shapefile
from shapely.geometry import LineString

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else 'map-sources/HydroRIVERS_v10_na_shp.zip')
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else '../site/data/map')
BOXES = [(-80, 40, -52, 53.5),        # Atlantic Canada, New England, the St. Lawrence (the map's finer area)
         (-94.5, 28.8, -88.5, 33.2)]  # Acadian Louisiana
MAX_FLOW_CLASS = 6                     # 6: 1 to 10 m3/s
RANK = {1: 0, 2: 1, 3: 3, 4: 6, 5: 9, 6: 13}
TOLERANCE = {1: 0.002, 2: 0.002, 3: 0.002, 4: 0.002, 5: 0.003, 6: 0.004}   # degrees (0.002 is about 200 m)
Q = 4000   # positions rounded to 1/4000 degree (about 25 m)

def touches(bbox):
    x0, y0, x1, y1 = bbox
    return any(x1 >= a and x0 <= c and y1 >= b and y0 <= d for a, b, c, d in BOXES)

def reader(src):
    if src.suffix == '.zip':
        z = zipfile.ZipFile(src)
        name = next(n for n in z.namelist() if n.endswith('.shp'))
        base = name[:-4]
        return shapefile.Reader(shp=io.BytesIO(z.read(base + '.shp')), shx=io.BytesIO(z.read(base + '.shx')), dbf=io.BytesIO(z.read(base + '.dbf')))
    return shapefile.Reader(str(src))

reach = {}
for sr in reader(SRC).iterShapeRecords():
    rec = sr.record
    if rec['ORD_FLOW'] > MAX_FLOW_CLASS or not touches(sr.shape.bbox):
        continue
    reach[rec['HYRIV_ID']] = dict(down=rec['NEXT_DOWN'], cls=rec['ORD_FLOW'], up=rec['UPLAND_SKM'], pts=sr.shape.points)

# join reaches into rivers: each reach continues into its downstream reach when it is that reach's largest tributary of
# the same class
main_up = {}
for rid, r in reach.items():
    d = reach.get(r['down'])
    if d and d['cls'] == r['cls'] and (r['down'] not in main_up or reach[main_up[r['down']]]['up'] < r['up']):
        main_up[r['down']] = rid
lines = []
for rid, r in reach.items():
    if rid in main_up:
        continue   # not a river's first reach: it is reached by walking down from further upstream
    # walk downstream from this start
    cur_id = rid
    chain = []
    while True:
        cur = reach[cur_id]
        pts = cur['pts']
        chain.extend(pts if not chain else pts[1:])
        nxt = cur['down']
        if main_up.get(nxt) != cur_id:
            break
        cur_id = nxt
    lines.append((r['cls'], chain))

out = []
npts = 0
for cls, pts in lines:
    if len(pts) < 2:
        continue
    g = LineString(pts).simplify(TOLERANCE[cls], preserve_topology=False)
    coords = [(round(x * Q), round(y * Q)) for x, y in g.coords]
    dedup = [coords[0]] + [c for i, c in enumerate(coords[1:], 1) if c != coords[i - 1]]
    if len(dedup) < 2:
        continue
    flat = [RANK[cls], dedup[0][0], dedup[0][1]]
    for (ax, ay), (bx, by) in zip(dedup, dedup[1:]):
        flat += [bx - ax, by - ay]
    out.append(flat)
    npts += len(dedup)
OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'rivers-detail.json').write_text(json.dumps({'boxes': BOXES, 'q': Q, 'lines': out}, separators=(',', ':')))
print(f'{len(reach)} reaches -> {len(out)} river lines, {npts} points, {(OUT / "rivers-detail.json").stat().st_size / 1024:.0f} KB')
