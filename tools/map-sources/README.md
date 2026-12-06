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
