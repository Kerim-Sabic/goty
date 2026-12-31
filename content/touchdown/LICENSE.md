# Touchdown source and licensing record

Checked on 31 December 2026.

## Natural Earth

[The publisher's terms](https://www.naturalearthdata.com/about/terms-of-use/) place Natural Earth data in the public domain, including commercial use and adaptation. Credit the work as “Made with Natural Earth”.

- [Natural Earth II with Shaded Relief and Water, 1:50m](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-natural-earth-2/) supplies the real terrain and bathymetry. [Version 3.2.0 source ZIP](https://naturalearth.s3.amazonaws.com/50m_raster/NE2_50M_SR_W.zip) has SHA-256 `7e0e07089b699a3cccad98dd1b2446390d8e3f8c5006359d477a329cebcafaa9`. The source readme and world file describe a geographic WGS84 raster, 10800×5400. The game uses recolored, filtered 4096×2048 and 1024×512 WebP textures with the original registration. There are no political borders.
- [Natural Earth populated places, 1:110m](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-populated-places/) provides the separate checks against the landing coordinates. [Source records](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_populated_places.geojson) have SHA-256 `a86028b083182b68c7620fc6e1a8a47ee547cb9cd2fb62ccbb78bea786440899`. The compiler reads the city ID and coordinates from record properties. No point geometry ships to the renderer.

## Wikidata

[Wikidata structured data](https://www.wikidata.org/wiki/Wikidata:Licensing) is offered under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). The [full legal code](https://creativecommons.org/publicdomain/zero/1.0/legalcode) applies to the source facts.

Each of the 96 entries in [places.json](places.json) has its QID, a direct Wikidata source link and the statement identifier for [coordinate location, P625](https://www.wikidata.org/wiki/Property:P625). The compiler selects the first preferred Earth coordinate, falling back to the first normal one, and records it to six decimal places. The score always uses that point. The other source provides a consistency check. Representative city centers vary. All pairs were within 11.69 km, with the largest difference for [Chicago](https://www.wikidata.org/wiki/Q1297#P625).

Labels come from Wikidata in English, Bosnian, Croatian and Serbian Cyrillic. The four manual display exceptions in [places.py](places.py) supply missing Latin labels for Oslo and Abuja and shorten the Croatian names for New York and Cape Town. Difficulty groups are game design choices.

## Original assets

The pin and wind-blown pennant are original Blender models scripted in [pins.py](../../art/touchdown/pins.py). The parachute and clouds reuse Witlands artwork. The public-domain and CC0 terms above describe the underlying public data only.
