# Third-party notices

Family Observatory bundles the following, each under its own licence. Their licence texts
travel with the files.

| What | Where | Licence | Licence text |
|---|---|---|---|
| D3 (data-driven documents), by Mike Bostock | `site/js/vendor/d3.min.js` | ISC | `site/js/vendor/LICENSE-d3.txt` |
| Roboto font, by The Roboto Project Authors | `site/fonts/roboto-*.woff2` | SIL Open Font Licence 1.1 | `site/fonts/OFL.txt` |
| Oswald font (Gilt design), by The Oswald Project Authors | `site/fonts/oswald-*.woff2` | SIL Open Font Licence 1.1 | `site/fonts/OFL-Oswald.txt` |
| topojson-client, by Mike Bostock | `site/js/vendor/topojson-client.min.js` | ISC | `site/js/vendor/LICENSE-topojson-client.txt` |

## Map data (Where They Lived, Map)

The files in `site/data/map/` are built by `tools/build-map-data.js` from these sources:

| What | Used for | Licence |
|---|---|---|
| Natural Earth, 1:10m countries (via the world-atlas package), states and provinces, lakes and rivers | the base map | Public domain |
| Natural Earth, 1:10m bathymetry, glaciated areas and Antarctic ice shelves | the sea's depth and the ice in the map's Colours layer | Public domain |
| Protomaps [PMTiles](https://github.com/protomaps/PMTiles), JavaScript 4.5.0 and Python 3.8.1 | browser range reader and build-time writer for the worldwide archive | BSD 3-Clause |
| [fflate](https://github.com/101arrowz/fflate), bundled with PMTiles JS | decoding the PMTiles directory | MIT |
| © OpenStreetMap contributors, [split land polygons](https://osmdata.openstreetmap.de/data/land-polygons.html) | detailed shoreline tiles worldwide. The map credit links to the published archive | [ODbL](https://www.openstreetmap.org/copyright) |
| © OpenStreetMap contributors, [Protomaps basemap water polygons](https://docs.protomaps.com/basemaps/layers) | lower Amazon and Pará waterways in the shoreline archive | [ODbL](https://www.openstreetmap.org/copyright) |
| [HydroLAKES](https://www.hydrosheds.org/products/hydrolakes), Messager et al. (2016), [DOI 10.1038/ncomms13603](https://doi.org/10.1038/ncomms13603) | lake and reservoir shorelines reprojected, simplified and tiled for the detailed map | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [PyShp](https://github.com/GeospatialPython/pyshp) and [Shapely](https://github.com/shapely/shapely) | build-time reading and clipping of the shoreline polygons | MIT and BSD 3-Clause |
| NOAA National Centers for Environmental Information, ETOPO 2022 Global Relief Model (doi:10.25921/fd45-gt74) | Relief WebP tiles, including 15 arc-second detail in Atlantic Canada | Free to use and redistribute |
| Copernicus DEM GLO-30, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved | Detailed relief tiles (zoom 9 and 10) in the regions listed in tools/build-detail-hillshade.py | Free of charge, worldwide, with this attribution |
| [tifffile](https://github.com/cgohlke/tifffile) and [imagecodecs](https://github.com/cgohlke/imagecodecs) | build-time reading of the GLO-30 GeoTIFFs | BSD 3-Clause |
| ETOPO1 (NOAA, public domain), as the 10 arc-minute grid prepared by Fatiando a Terra (github.com/fatiando-data/earth-topography-10arcmin, doi:10.5281/zenodo.5882203) | the map's Relief layer, traced from it; credited on the map when the layer is on | CC BY 4.0 |
| GeoNames, cities500 (via the cities-500-structured package) and region names (via cities.json) | place names and coordinates worldwide | Creative Commons Attribution 4.0 (geonames.org) |
| Geolocated placenames in Canada, Natural Resources Canada and Crown-Indigenous Relations and Northern Affairs Canada (via the R package loon.data) | Canadian villages and hamlets | Open Government Licence – Canada |
| Découpage administratif, Etalab / INSEE | every French commune and its département | Licence Ouverte 2.0 |
| i18n-iso-countries | country names in English and French | MIT |

The map credits Natural Earth, GeoNames, Natural Resources Canada and INSEE in its corner, as these licences ask.
The Acadian, colonial and old French place names and their positions in `site/js/geo.js` were added by hand.
The old colonial borders (`site/data/map/history.json`) were drawn for this site in `tools/build-map-history.js`, from treaty lines cut out of Natural Earth's provinces and states.

## Not covered by the MIT licence

The MIT licence in `LICENSE` covers the code. These personal items are included so the site
works as it does on cognitiveoverload.com, but they are not offered for reuse:

- the portrait `site/img/rod-savoie.jpg`
- the Cognitive Overload "CO" logo (`site/img/co-logo.svg` and the copy inside `site/index.html`)
- the text of the About Me and Contact me pages (`site/js/aboutme.js`, `site/js/contact.js`)

If you build your own site from this code, please replace them with your own.
