# Honda XR650L: disassembly and assembly order (for the exploded-view sequence)

Primary source: **SM93**, the Honda XR650L Service Manual for the 1993 model year (c) 1992. The local copy is `raw/archive-org-honda-xr650l-sm/Honda_XR650L_Service_Manual.pdf` and the OCR text is `text/xr650l-sm-1993-ocr.txt`. Page images are `pages/sm1993-p-NNN.png`, where NNN is the PDF page.
Each Honda procedure table gives a numbered **Removal Order**. Installation is always "the reverse order of removal". Page references below use the format book page (PDF page).
Part counts in brackets come from the CMSNL fiche in `fiche/cmsnl-xr650l-1998-usa-partslist.json`. They are labelled "fiche Fxx/Exx".

## 0. Manual chapter structure (= the top-level grouping)
| Sec | Title | Start page | Content relevant to the explode order |
|---|---|---|---|
| 1 | General Information | 1-1 (p7) | specs, torques, lube points, **cable & harness routing 1-21..1-26 (p27-32)**, emission/vacuum hose labels (p33-36) |
| 2 | Frame/Body Panels/Exhaust | 2-1 (p37) | seat/side covers, fuel tank+shrouds, rear fender, exhaust, engine guard |
| 3 | Maintenance | 3-1 (p45) | service access guide (which parts must come off for each job) p46-47 |
| 4 | Lubrication | 4-1 (p53) | oil pump (right side, in-frame), strainers |
| 5 | Fuel System | 5-1 (p60) | carburetor, air cleaner case, tube routing p67, PCV/evap |
| 6 | Engine Removal/Installation | 6-1 (p74) | drive sprocket, ASV, engine out to the right |
| 7 | Clutch | 7-1 (p80) | right crankcase cover, clutch, primary gear, gearshift cam |
| 8 | Cylinder Head/Valves | 8-1 (p90) | head cover (rockers live in the cover), camshaft, head, valves |
| 9 | Cylinder/Piston | 9-1 (p100) | |
| 10 | Crankshaft/Transmission | 10-1 (p104) | crankcase split, gearbox, crank, balancer |
| 11 | Front Wheel/Suspension/Steering | 11-1 (p118) | handlebar, front wheel, forks, steering stem |
| 12 | Rear Wheel/Suspension | 12-1 (p133) | rear wheel, shock, Pro-Link linkage, swingarm |
| 13 | Brake System | 13-1 (p153) | pads, master cylinders, calipers, rear pedal |
| 14 | Charging/Alternator | 14-1 (p165) | battery, left crankcase cover, stator, flywheel |
| 15 | Ignition | 15-1 (p175) | CDI, coil, pulse generator |
| 16 | Electric Starter/Starter Clutch | 16-1 (p183) | starter gears, motor, one-way clutch |
| 17 | Lights/Meters/Switches | 17-1 (p193) | headlight, visor, headlight stay, meters, switches |
| 18 | Wiring Diagram | 18-1 (p201) | diagram 0030Z-MY6-6700 |
| 19 | Troubleshooting | (p203) | |

## 1. Whole-vehicle teardown sequence (exploded-view levels)
This order chains the "Requisite Service" prerequisites in each procedure.

### Level A: bodywork and ancillaries (Sec 2, 17, 5)
1. **Side covers L/R**: bolt and quick screws. Then the **seat strap**, the **seat mounting bolt** and the **seat**. Ref 2-2 (p38).
2. **Fuel tank**: shroud screws (x4) and shroud bolts (x2), then the **R/L shrouds**. Then the fuel tube, the tank bolt/collar and the **fuel tank**. Ref 2-3 (p39).
3. **Rear fender group**: harness clip, tail-light connector, tool bag, tail/brake light assy, turn signals, **rear fender** (bolts), then the **rear fender frame** (subframe-like stay). Ref 2-4/2-5 (p40-41). The seat comes off first.
4. **Exhaust**: mud guard, exhaust joint nuts (x4), muffler bolts rear/front, muffler band bolt, **muffler assy**, heat guard plate, **exhaust pipe assy**, gaskets. Ref 2-6/2-7 (p42-43).
5. **Engine guard (skid plate)**: front mounting bolts, then the rest. Ref 2-8 (p44).
6. **Headlight group**: front visor (bolt/collar x2), grommets, headlight mount bolts (x2), bulb socket, **headlight assy**. Ref 17-3 (p195). Then the **headlight stay** (connectors, turn relay, harness, throttle cables, meter nuts, speedo cable). Ref 17-5 (p197). Then the **meters** and **ignition switch** (p198-199).
7. **Front fender**: speedometer clamp, horn connectors, 4 fender bolts, fender. This step is part of the steering stem procedure 11-14/11-15 (p131-132).

### Level B: intake (Sec 5)
8. **Carburetor**: separator tube, breather separator, AICV vacuum tube (USA), No.11/No.5 tubes, by-starter (choke) cable, throttle cables, rear brake reservoir bolt and reservoir (kept upright), connecting tube band (loosen), insulator band. The **carburetor** comes out to the RIGHT. Ref 5-4/5-5 (p63-64).
9. **Air cleaner case**: mud guard (x2 bolts), breather tubes, air suction hose (USA), harness bands, connecting tube band, case bolts (x3)/ground cable. The **air cleaner case** comes out to the LEFT. Ref 5-9 (p68).

### Level C: engine removal (Sec 6)
Prerequisites: drive sprocket/ASV, fuel tank, carburetor, exhaust, engine guard, rear brake pedal, and the PCV (California only).
10. **ASV (air suction valve, USA)**: AICV tube, air suction hose, air injection pipe bolts (x4), ASV nuts, **ASV/hose assy**, ASV stay. Ref 6-2/6-3 (p75-76).
11. **Drive sprocket**: gearshift pedal pinch bolt, **gearshift pedal**, sprocket cover bolts (x2), **drive sprocket cover**, setting plate bolts (x2), setting plate, **drive sprocket 15T** ("OUT" mark outward). Ref p76.
12. **Engine**: alternator/neutral connectors, clutch cable clamp, holder and cable, spark plug cap, pulse generator connector, head-cover breather tube, starter cable, ground cable, rear brake light switch, hose setting plate, **oil hoses x2** (to the frame oil tank), **engine hanger brackets x5** (8 mm x6 and 10 mm x5 fasteners), engine lower mounting bolts/collars x2. The **engine** comes out of the frame to the RIGHT. Ref 6-4/6-5 (p77-78).

### Level D: chassis (Sec 11, 12, 13)
13. **Handlebar**: wire band, mirrors, clutch switch wire, clutch lever bracket/holder, left switch, throttle housing, throttle cable, **throttle grip**, engine stop switch, brake light switch wire, master cylinder holder and **front master cylinder**, then the **handlebar** (upper holders 8 mm x4). Ref 11-2/11-3 (p119-120).
14. **Front wheel**: speedometer cable screw and cable, axle holder nuts (loosen), **axle**, **front wheel**, side collar, **speedometer gearbox**. Ref 11-4/11-5 (p121-122). Wheel disassembly: dust seals x2, speedo gear retainer, hub cover (4 screws), **brake disc** (4 bolts/nuts), bearings 6003 x2 with a distance collar between them. Ref 11-6/11-7 (p123-124).
15. **Forks**: brake hose clamp, front **caliper** (2 bracket bolts; hang it, do not let it hang on the hose), upper pinch bolts (loosen), lower pinch bolts, **fork leg** pulled down. Ref 11-8/11-9 (p125-126). Fork internals are on pp.11-10..11-13 (p127-130). The spring goes in "tightly wound coil end facing down".
16. **Steering stem**: speedo clamp, horn, **front fender**, horn stay, turn-signal/brake-hose holders, steering stem nut, washer, **top bridge**, lock washer, adjustment nut, dust seal, **steering stem/bottom bridge**, taper bearings (upper and lower). Ref 11-14/11-15 (p131-132).
17. **Rear wheel**: axle nut/washer, right chain adjuster, stopper plate, **axle**, left adjuster, chain off the sprocket, **rear wheel**, side collars. Ref 12-2/12-3 (p134-135). The caliper bracket stays on the swingarm hanger rail. Wheel disassembly is on 12-4 (p136): disc (4 bolts), **driven sprocket 45T** (6 bolts/10 mm U-nuts), bearings.
18. **Shock absorber**: upper mounting bolt, shock link-to-arm bolt, dust seal caps, lower mounting bolt (raise the swingarm). The **shock** leaves toward the upper left (reservoir inclined right). Ref 12-6/12-7 (p138-139).
19. **Pro-Link linkage**: bolt cover, shock arm-to-swingarm bolt (12 mm), **shock arm**, dust seal caps, shock link-to-frame bolt, **shock link** ("MN1" mark to the left). Ref 12-12 (p144). Internals: 4 needle bearings in the link, 2 needle bearings + 1 spherical bearing in the arm. Ref p145.
20. **Swingarm**: rear brake hose from its clamps, drive chain cover (x2 bolt/collar), chain guide, mud guard, air-cleaner breather tube, linkage bolts, shock lower bolt, **swingarm pivot bolt**, linkage, **swingarm**. Ref 12-16/12-17 (p148-149). Disassembly order: brake disc guard, chain slider, centre collar, pivot thrust bushings, needle bearings (p150).
21. **Brakes** (Sec 13): pad pin plug, pad pins, pads (p154-155). Front master cylinder p156. Front caliper: oil bolt, washers, hose, pads, mounting bolts, **caliper**, pad spring, **bracket**, retainer, pin boots, pin bolts, **pistons x2**, seals (p158-159). Rear master cylinder p160-161. Rear caliper with **1 piston** (p162-163). **Rear brake pedal**: switch spring, cotter/joint pin, return spring, cotter/washer, pedal (p164).

### Level E: engine teardown, engine in or out of the frame (Sec 4, 7, 8, 9, 14, 15, 16, 10)
The SM states (6-1, p74) that these can be serviced **in the frame**: oil pump, carburetor, clutch/gearshift cam, camshaft, cylinder head, cylinder/piston, alternator, pulse generator, starter clutch and starter motor. These need **engine removal**: transmission, shift forks, gearshift spindle, shift drum, crankshaft and balancer.

Right side:
22. **Right crankcase cover**: oil pipe bolt/sealing washers, cover bolts/nuts (8/3), brake light switch holder, **right crankcase cover**, gasket, dowels x2. Ref 7-2 (p81). The **oil pump** is on this cover/right side: driven gear, collar/O-ring, oil pipe, O-rings, pump bolts x2, **oil pump assy** (2 trochoid rotor sets A/B), orifice, snap ring, seal. Ref 4-3 (p55-56).
23. **Clutch**: pressure plate bolts x4, **springs x4**, **pressure plate**/bearing, lifter rod tip, lifter rod, **friction discs x7, steel plates x6** (fiche E07: 7/6), clutch lock nut (18 mm, 120 N-m, staked), lock washer, **clutch centre**, plain washer, **clutch outer**, outer guide. Lifter arm parts are in the right cover. Ref 7-4/7-5 (p83-84).
24. **Primary drive**: oil pump driven gear, primary drive gear nut (18 mm, 110 N-m), washer ("OUT SIDE"), oil pump drive gear, **pulse generator rotor**, **primary drive gear**. Ref 7-7 (p86). Gearshift cam group: stopper arm bolt, **stopper arm**, return spring, cam bolt, **gearshift cam (plate)**. Ref 7-9 (p88).
25. **Pulse generator**: 3P connector, 2 bolts. Ref 15-8 (p182).

Top end:
26. **Cylinder head cover** (it carries the rockers): breather tube, carb insulator (3 bolts)/O-ring, oil bolts x2 and sealing washers x4, pipe stay bolts, **external oil pass pipe**, **upper engine hanger plates x2**, head cover bolts (2 with 10 mm heads, 11 with 8 mm heads), **cylinder head cover assy** (slides off toward the intake), gasket, dowels. Ref 8-2/8-3 (p91-92). The TDC "T" mark must be aligned first.
27. **Rocker arms (inside the cover)**: EX sub-rocker shafts x2, copper washers, **EX sub-rockers x2** + wave washers, IN sub-rocker shafts x2, **IN sub-rockers x2**, **rocker arm shafts x2**, **rocker arms x4 (letter coded A-D)**. Ref 8-4/8-5 (p93-94).
28. **Camshaft**: tensioner shaft bolt, cam sprocket bolts (tensioner locked with tool 07973-MG30003), **cam sprocket** + cam chain, chain wired up, **camshaft** (ball bearings x2, decompressor), tensioner shaft, **cam chain tensioner**/spring, bearing set pins, stopper/spring. Ref 8-6 (p95). Installation is on p96-97.
29. **Cylinder head**: head nuts x2 (6 mm), **head bolts x6 (9 mm, 36 N-m)**, gasket, dowels, **cylinder head**. Ref 8-9 (p98). Head disassembly (valves, springs, guides) is on p99.
30. **Cylinder/piston**: chain guide, cylinder bolts (2 with 8 mm heads, 4 with 12 mm heads = 10 mm thread), washers, **cylinder**, gasket, dowels, piston pin clips, **piston pin**, **piston** ("IN" toward the intake). Rings: top, second, side rails x2, spacer. Ref 9-2/9-3 (p101-102).

Left side:
31. **Left crankcase cover / alternator**: alternator connectors, gearshift pedal, drive sprocket cover, neutral switch wire, clutch cable/bolt, cover bolts (x7)/clamp, **left crankcase cover** (the stator is inside it), dowels. **Flywheel**: washer, **starter drive gear** ("OUT"), shaft, washer, rotor bolt (12 mm, 125 N-m), washer, **flywheel** (puller), washer, woodruff key. Cover disassembly: wire clamp, grommet, stator bolts x3, **stator**. Ref 14-8/14-9 (p172-173).
32. **Starter reduction gears**: starter gear cover (5 bolts), dowels, gasket, reduction gear + shaft, idle gear + shaft, washers. Ref 16-5 (p187). **Starter motor**: clutch cable bracket bolt, cable nut, mounting bolts/ground, **starter motor**, rubber, O-ring. Ref 16-6 (p188). **Starter clutch**: behind the flywheel; driven gear, needle bearing, one-way clutch (6 Torx T-40 bolts). Ref 16-8..16-10 (p190-192).

Bottom end (engine out of the frame):
33. **Crankcase separation**: tensioner bolt/collar, **cam chain tensioner (lower)**, washer, **cam chain**, **cam chain drive sprocket**, right crankcase bolts x2, left crankcase bolts x8 (6 mm), **right crankcase half** (lifted off with the left half down), gasket, dowels. Ref 10-2/10-3 (p105-106).
34. **Transmission**: gearshift spindle assy, shift fork bolt/lock washer, **shift fork shaft**, **shift forks R / C / L** (marked R, CC, L), **shift drum**, **mainshaft + countershaft removed together**, springs, snap ring. Ref 10-4..10-6 (p107-109).
   - Countershaft order: washer, **C2 (28T)**, bushing, washer, **C1 (32T)**, bushing, washer, **C4 (23T)**, snap ring, spline washer, **C3 (25T)**, bushing, **C5 (21T)**, countershaft. Ref 10-9 (p112).
   - Mainshaft order: washer, **M2** (printed 16T, ratio 28/17 implies 17T), snap ring, spline washer, **M5 (25T)**, bushing, spline washer, snap ring, **M3 (20T)**, snap ring, spline washer, **M4 (23T)**, bushing, **mainshaft with integral M1 (12T)**. Ref 10-11 (p114).
35. **Crankshaft and balancer**: **balancer assy**, **crankshaft assy**, crank bearing, bearing plate. Balancer: snap ring, cone washer, outer driven gear, spring, inner driven gear (scissor gear). Ref 10-12/10-13 (p115-117).

## 2. Suggested exploded-view staging for the app
1. Body panels (seat, side covers, shrouds, tank, fenders, visor/headlight, skid plate)
2. Exhaust (pipe, muffler, heat shields)
3. Intake (carburetor, air box), electrics (battery box, CDI, regulator, harness)
4. Controls (handlebar, levers, master cylinder, switches, cables)
5. Wheels (front, rear, discs, sprockets, chain)
6. Front end (calipers, forks, triple clamps, steering stem)
7. Rear end (shock, linkage, swingarm)
8. Engine out (as one unit)
9. Engine covers (L cover + stator, R cover + oil pump, sprocket cover)
10. Top end (head cover with rockers, camshaft, head, valves, cylinder, piston)
11. Clutch stack, primary drive, starter gears, flywheel
12. Cases split: gearbox shafts, forks, drum, crank, balancer
13. Bare frame (it carries the oil tank in its down tube/spine: oil hoses, frame strainer)

## 3. Routing references (needed for realism)
- Cable & harness routing: SM 1-21..1-26, page images `pages/sm1993-p-027.png` to `sm1993-p-032.png`. These cover the throttle (2 cables), choke, clutch and speedometer cables, the front and rear brake hoses, the head breather tube, the main harness, CDI, regulator, side-stand switch wire, AICV/air-suction hoses, turn-signal wires, and the evap tubes No.1-No.11 (California).
- Carburetor tube routing: SM 5-8, `pages/sm1993-p-067.png`.
- Vacuum hose routing label (California): SM 1-30, `pages/sm1993-p-036.png`.
- Lubrication system diagram (dry-sump flow through the frame oil tank): SM 4-2, `pages/sm1993-p-054.png`.
- Wiring diagram: `pages/sm1993-p-201.png`, plus a 300 dpi version at `pages/sm1993-wiring-diagram-0030Z-MY6-6700-300dpi-201.png`.
