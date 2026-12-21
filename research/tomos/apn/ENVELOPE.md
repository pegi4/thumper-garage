# APN 6 length and overhangs

The 1,820 mm specification and 1,180 mm wheelbase imply **640 mm of combined overhang**. The assembled model measures 1,766.745 mm at rest, leaving a 53.255 mm discrepancy. The reference material does not identify which end accounts for it.

| Part | Measured reach from the axle plane |
|---|---:|
| Rear mudguard | 301.000 mm behind |
| Rear tyre | 285.745 mm behind |
| Tail lamp | 239.500 mm behind |
| Front tyre | 285.745 mm ahead |

## What the sources establish

The [1986 APN 6 entry in Jomologia](https://jomologia.hr/Detalji?id=42436&redniBroj=0) lists 1,820 mm overall and 2.5 × 18 tyres at both ends. The wheelbase field is blank, and the entry gives no distances from the axles to the ends. It corroborates the length for the 18-inch type without resolving the 53 mm discrepancy.

The [technical instructions](SOURCES.md) show the rear mudguard behind the tyre and the front tyre ahead of the front mudguard. In Sl. 2 on printed page 4, approximate horizontal coordinates in the 1920 × 988 scan are rear axle 187, front axle 757, rear guard 50 and front tyre 898 pixels. Scaling by wheelbase suggests about 284 mm behind and 292 mm ahead. That gives 1,756 mm overall. The model's silhouette already uses this drawing, so the estimate provides no independent cross-check.

The 1986 factory leaflet shows the appropriate 18-inch type from the right. The rear carrier appears to extend slightly behind the tyre. The axle centres lie at different heights in the image and the carrier, lamp and tread sit at different depths. Perspective prevents a reliable estimate in millimetres. Neither source supports adding 53 mm to a particular part.

## Further checks

For a matching early APN 6 at rest, record the wheelbase and the horizontal distances from each axle plane to the outermost physical point. Identify each part, the tyre sizes and any fitted accessories. A square-on long-lens photo with a separate scale and axle markers could help. Check which equipment the published length includes.

Run `node tools/perf/apn-envelope.mjs` to repeat the measurement on the current model. The script transforms each visible vertex, including instanced parts, and reports the eight furthest assemblies at each end. The precision shown describes the mesh coordinates only.
