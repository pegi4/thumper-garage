# SM 610 engine mount and exhaust assembly

## Front engine mount

The original frame cheeks passed through both side covers. The bolts sat about 51 mm from the plate hole axes. The revised mount uses one transverse 10 mm shank through an 11 mm bore in the two 9 mm frame cheeks and a split 32 mm cast seat on the crankcase halves. The seat is at x = 940 mm and y = 370 mm in bike coordinates, with contact faces at z = ±78.5 mm. These locations and dimensions are visual estimates. The frame and case retain their original OEM fiche references.

The plate-to-rail weld footprints and cast seat-to-case joins are intentional. The cheeks meet the cast seat at their inner planes. The flange head and nut seat at the outer planes. The triangle check found that plate/cover crossings fell from 134 left and 112 right to zero. Fastener/cover crossings fell from 116 left and 36 right to zero. The test also verified an open bore along the bolt axis and retained the cover-to-crankcase gasket joins.

## Header clearance

The left primary splay now drops below the left radiator before passing around the cradle tube. Stock and optional full-system exhausts use the same bend definitions. The port, Ø33 mm primaries, Ø46 mm collector, and left silencer exit retain their geometry. The modeled primary-to-port and two-into-one joint overlaps are intentional.

The triangle audit checked each primary in stock and GPR full-system configurations at rest and at both 39° steering stops with 250 mm front and 290 mm rear suspension travel. All 12 combinations cleared the frame, side covers, crankcases, radiator assemblies, tires, and swingarm. The original left-header/frame overlap had 268 intersecting triangle pairs at rest. The revised path has zero.

## Coolant return

The right coolant return now turns inboard below the radiator and runs behind the front cradle. It retains the 24 mm visual hose diameter and the existing connections at the radiator and cylinder. The mesh checks found that the original return crossed both the right header and the cradle. The revised return clears both headers and the cradle in both exhaust configurations. Its remaining overlaps are at the modeled radiator outlet and crossover junction and the cylinder hose connection. The bend layout is estimated.

## Timing drive

The timing chain, guides, and upper sprocket were visible through the original case at some assembled garage angles. The upper sprocket also crossed the right cradle rail. The revised model places both sprockets, the chain, and the guides on a shared timing plane 65 mm right of centre, 14 mm inboard of the previous estimate. A removable cam-drive cover closes the exposed tunnel. The crank and cam centres, chain pitch and tooth counts retain their original values, so the 2:1 reduction and valve motion are preserved.

The geometry regression checks the reported garage rays, nearby views at multiple crank phases, and the X-ray classification of the cover. The chain links still advance in X-ray, and the cover separates with its own offset in the exploded view. The deck plates and gaskets have apertures for the links. The casing dimensions are estimates. The simplified interior faces of the cylinder, head, and rocker box still overlap some links in X-ray, as they did in the previous model.

The 15-phase triangle audit found no intersections between the moving links and the new cover or gasket apertures. The cover also clears the cradle rail, mount hardware, headers, collector, and coolant hoses.

## Verification

The Node geometry and configurator tests cover the mount seat and bore, the shared stock and workshop primary paths, and header clearance at the steering and suspension limits, including the coolant hoses. The voice, powertrain, and rider-fit tests also passed. Local triangle audit and reproducer files are under `build/iteration-03/sm610/enclosure`.
