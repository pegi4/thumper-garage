# Tomos t14_t15: sound and tuning sources

## Sound

### Freely licensed
No family-specific recording was found on Freesound or Wikimedia Commons. Nothing was downloaded, and `../sounds/raw/` was not written for this family.

| source | id | title | licence | model | note |
|---|---|---|---|---|---|
| Freesound | 699628 (user dibko) | "Old Tomos" | CC BY 4.0 | unknown Tomos | candidate generic 2-stroke Tomos idle/rev; model not stated, so check before use |
| Freesound | 787922 (klankbeeld) | Tomos Automatic | not recorded | Automatic (other family) | not this family; licence not checked |

### Paid
asoundeffect.com "Tomos APN-4 1973" costs about USD 55. It is a different family (APN 4), with the same 38x43 base engine as the 14.

### YouTube (links only, never downloaded)
URL form: `https://www.youtube.com/watch?v=<id>`

| model | video ids |
|---|---|
| 14 TL | ElMdwo5i5tU, IwzltVMiCTk, 5qNCCHsQUdQ (14TL 1980), RXd-Me-tj2w (1973) |
| 14 TLS | QxYU-Xdz20E, QEKEm6c-CvI, id8O0UauIto (first start), PXseZoD9u2A |
| Colibri 14 (1972) | K3BH3rGJ-SA |
| 15 SL | tVPsjArojPw, DU8oSsAk8O4, DMupOubbgUg, 88iNgtOBOpQ, JAdqKAqhViw |
| 15 SLH | sRmrjugzpIY |
| 15 SLC | JQglys8RfE8 (1979 original), SqLIJkBNDt0, M1EY_fjW_EU, sj2u0M0COCg |
| Colibri 15 Sport | XWAwIyZgxlg (first start), xoxziBl5sec |
| 15 Sprint | 1itCfdSWvWk (Elektronic Sprint 1975), 86eKUzB_4C8 |
| 90 Electronic | 5mxELzst8vE, I1H7PqTVqwA (0-60), 55g0R4Nv4Mg, WOuS-f4gQh8, 8KFayIl0izQ (factory ad), 9gNr4DhtPV8 |
| 4L | tShzFN4yRjA, KizcFovEIdc (15 mm Bing + Homoet 4P exhaust), MYv3WgD-yR4 (1974), TA8SsWp3T24 (1969), CMEKOzgogA8 and TfrmX8RZk_w (PowerDynamo ignition) |
| 14 M | 654_KNxFoF4 (Airsal 74 cc kit) |

### Sound model inputs from factory data
Use `service-data.json` for these:
- rpm at peak power: 14 at 6500, 15/Sprint at 8200, 90E at 7500, 4L at a maximum of 6500;
- km/h per 1000 rpm per gear, from the overall ratios;
- the ram-air 15 versus the fan-cooled 14 (the fan adds whine);
- intake silencer on the 15/Sprint.

## Tuning

### Factory ladder
All steps are factory data; see service-data.json.

| step | CR | carb | main jet | cooling | power |
|---|---|---|---|---|---|
| 14 | 9:1 | Bing 1/13/11 | 70 | forced air (fan) | 4.2 KM @ 6500 |
| 15 SL / Sprint | 11:1 | Bing 1/18/23 | 85 / 75 | ram air | 6 KM @ 8200 |
| Cross 50 Junior | | | | | 7.5 KM @ 7500 (BR1976, other family) |
| 90 Electronic | | | | 48x48 | 9 KS @ 7500 |

### Community (tomosforum, NL; `raw/tomosforum/wt_*.json`)
- *Carburateur opboren naar 15mm*: boring the 4L/14 Bing from 12/13 mm to 14-15 mm.
- *Cilinder tunen*; *Poortmap en Timingen berekenen* I and II: method for measuring port timing with a degree disc, squish and head skimming. No stock port-timing values are given.
- *Puch cilinder op Tomos monteren* I and II: fitting a Puch cylinder to the Tomos 38x43 case.
- *Uitlaat kiezen*: exhaust choice, including Homoet expansion chambers.
- *Opvoeren in het algemeen*: general tuning.

### Kits
- **Cylinder.** Airsal 74 cc on a 14 M (video 654_KNxFoF4). Airsal Tomos kits are listed by mofakult.de and tomoshop.nl; these are A35-oriented, so check fit for the old 38x43 case.
- **Exhaust.** Homoet 4P on a 4L (video KizcFovEIdc).
- **Ignition.** PowerDynamo (videos CMEKOzgogA8, TfrmX8RZk_w).
- **Sprockets.** Factory options already cover the useful range:
  - front: 13 (15/SLC) and 14 (14);
  - rear: 32 standard, 34 (APN 4 and 4L option), 30 (4L option).

### Gap
Stock port timing and port maps for the 14 and 15 cylinders were not found in any public source.
