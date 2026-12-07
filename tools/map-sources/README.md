# Sources for the map in "Where They Lived"

`placenames-canada.csv`: 10,676 Canadian places (cities, villages, hamlets, First Nations communities) with English and
French names, province and coordinates. From "Geolocated placenames in Canada" (Natural Resources Canada, Canadian
Geographical Names Database, and Crown-Indigenous Relations and Northern Affairs Canada), Open Government Licence –
Canada, as packaged in the R package loon.data (github.com/great-northern-diver/loon.data, data/placenamesCanada.rda).

The other sources are npm packages and a Natural Earth file; see the top of `../build-map-data.js`.

`HydroRIVERS_v10_na_shp.zip`: HydroRIVERS v1.0, North America (Lehner & Grill 2013, HydroSHEDS), CC BY 4.0, from
https://www.hydrosheds.org/products/hydrorivers. `../build-map-rivers.py` makes `site/data/map/rivers-detail.json` from it:
the detailed rivers drawn instead of Natural Earth's in Atlantic Canada, New England, the St. Lawrence and Louisiana.
It is a large download (66 MB) and need not be committed.

`new-brunswick-*-free.shp.zip`, `nova-scotia-*-free.shp.zip`, `prince-edward-island-*-free.shp.zip`: OpenStreetMap
extracts from Geofabrik (https://download.geofabrik.de/north-america/canada.html), ODbL. `../build-map-water.py` makes
`site/data/map/water-detail.json` from their water areas: rivers wide enough to be areas (the Petitcodiac at Moncton),
reservoirs and lakes, drawn in the sea's colour close up. Other provinces or states can be added to the same command.
They are large downloads (20 to 180 MB each) and need not be committed.

The other HydroRIVERS regions (`HydroRIVERS_v10_af_`, `_ar_`, `_as_`, `_au_`, `_eu_`, `_gr_`, `_sa_`, `_si_shp.zip`, 9 to 108 MB
each), from the same page: `../build-map-rivers-world.py` makes `site/data/map/rivers-world.json` (rivers of 100 m3/s or
more) and `rivers-world-small.json` (10 to 100 m3/s) from all nine, drawn instead of Natural Earth's rivers everywhere.

Quebec (`quebec-*-free.shp.zip`, Geofabrik, 2.1 GB) is added to the `build-map-water.py` command too; only the St. Lawrence
valley, the lower St. Lawrence and the Magdalen Islands are taken from it (`BOXES` in that script).
