# Honda XR650R (RE01, 2000-2007) - disassembly / assembly order

Source (unless stated): Honda XR650R Service Manual, ED/U/DK edition, Feb 2000 (doc id `SM-2000-ED`,
`raw/cyclechaos-sm/Honda_XR650R_service_manual.pdf`). Page refs are printed manual pages, with PDF page numbers
in brackets (e.g. `2-2 [pdf 30]`). Assembly is always "reverse of removal" unless a note says otherwise.
Use this to drive the exploded-view sequence: each numbered level can only come off once everything above it is off.

## 0. Manual chapter structure (= Honda's own grouping of parts)

| Sec | Title | First page [pdf] | Notes |
|---|---|---|---|
| 1 | General information (specs, torques, tools, lube points, cable & harness routing) | 1-1 [5] | routing 1-20..1-22 [24-26] |
| 2 | Frame / body panels / exhaust system | 2-1 [29] | seat, side covers, shrouds, front fender, visor, rear fender/mud guard, fuel tank, sub-frame, exhaust, skid plate |
| 3 | Maintenance | 3-1 [41] | |
| 4 | Lubrication system (dry sump, oil in frame down tube) | 4-0 [66] diagram | oil strainer, oil pump, check valve, oil pipes |
| 5 | Fuel system | 5-0 [76] | air-cleaner housing, breather, carburetor |
| 6 | Cooling system | 6-0 [92] flow diagram | thermostat, radiators (x2), water pump, reserve tank |
| 7 | Engine removal/installation | 7-0 [106] | |
| 8 | Cylinder head / valves | 8-0 [116] | |
| 9 | Cylinder / piston | 9-0 [142] | |
| 10 | Clutch / kickstarter / gearshift linkage | 10-0 [152] | |
| 11 | Alternator | 11-0 [174] | |
| 12 | Crankcase / crankshaft / balancer | 12-0 [180] | |
| 13 | Transmission | 13-0 [198] | |
| 14 | Front wheel / suspension / steering | 14-0 [208] | |
| 15 | Rear wheel / suspension | 15-0 [238] | |
| 16 | Hydraulic brake | 16-0 [274] | |
| 17 | Electrical system | 17-0 [296] | ED/DK/U lighting incl. turn signals, horn, speedometer |
| 18 | Wiring diagrams | [313-317] | ED (313-314), DK (315-316), U (317) |
| 19 | Troubleshooting | 19-1 [319] | |

Each section's "N-0" page is an assembly illustration of that system (rendered in `pages/sm2000_p0xx_secN-*.png`).

## 1. Whole-bike exploded-view order (outer -> inner)

### Level A - body panels (section 2)
1. **Seat** - 2 bolts + collars; seat hooks onto a screw on the fuel tank front and a prong on the sub-frame tab. 2-2 [30]
2. **Side covers** - LH: fasteners only. RH: side-cover bolt + right seat bolt/collar. 2-2 [30]
3. **Radiator shrouds (L/R)** - screws + 1 bolt each. 2-2 [30]
4. **Front fender** - bolts, washers, collars (mounted under bottom bridge). 2-3 [31]
5. **Front visor (number plate / headlight cowl)** - bolts; prongs locate in holes on steering stem. 2-3 [31]
6. **Rear fender / mud guard** - disconnect turn-signal + tail/brake light connectors; remove bolts and the sub-frame
   support pipe together with the mud guard; remove rear brake reservoir from bracket; remove bolts and rear fender. 2-4 [32]
7. **Fuel tank** - seat off; breather tube off stem nut; fuel valve OFF, fuel line off; shroud bolts; tank mounting bolts;
   unhook rubber band; lift tank. 2-5 [33]
8. **Skid plate** - bolts. 2-11 [39]

### Level B - sub-frame & exhaust (section 2)
9. **Sub-frame (with air-cleaner housing attached)** - seat + RH side cover off; crankcase breather tube off air-cleaner housing;
   ignition control module (ICM) off air-cleaner housing; cut wire band, unplug taillight + AC regulator connectors; rear brake
   reservoir off, hose out of clamp; loosen muffler clamp; loosen carb connecting-tube band; remove LH lower sub-frame bolt +
   upper chain slider; remove upper and lower sub-frame bolts; pull sub-frame rearwards. 2-5..2-6 [33-34]
   Installation: sub-frame loosely on, simultaneously engaging muffler onto exhaust pipe and connecting tube onto carburetor. 2-7 [35]
10. **Muffler** - RH side cover, shrouds; loosen muffler clamp; muffler mounting bolts (2). 2-8 [36]
11. **Exhaust pipes (twin header: LH + RH pipes, 2 exhaust ports)** - radiator bolts out and radiators swung forward; loosen LH pipe clamp;
    joint nuts (2 per port) -> LH pipe, then RH pipe; gaskets. 2-9 [37]. Install: joint nuts FIRST, then clamps, then mounting bolts. 2-10 [38]
12. **Air-cleaner housing** (off the removed sub-frame) - side covers, filter element, sub-frame; screws + mud guard; bolts. 5-4 [80]

### Level C - systems on the running engine (sections 5, 6, 4)
13. **Carburetor (Keihin PE78, piston valve)** - fuel tank off; throttle-cable guide screw, disconnect 2 throttle cables;
    drain float bowl; loosen insulator band; remove carb to the RIGHT; remove overflow/drain/air-vent tubes. 5-5 [81]
14. **Coolant reserve tank** - skid plate, mounting bolt, tab off frame hook, siphon tube. 6-12 [104]
15. **Thermostat housing** (in the line, behind steering head) - tank off, drain coolant, cover bolts. 6-6 [98]
16. **Radiators (L + R)** - tank off, drain coolant, bolts. 6-8..6-9 [100-101]
17. **Water pump** (RH crankcase cover). 6-10 [102]
18. **Oil pipes (inlet/outlet between frame down-tube tank and crankcase)** - drain oil, skid plate, RH shroud, RH radiator grill,
    oil-pipe set plate bolts; pipe bolts with sealing washers. 4-7..4-8 [73-74]

### Level D - engine out of frame (section 7, 7-3..7-5 [109-111])
Prerequisites: drain oil and coolant; remove seat, fuel tank, skid plate, exhaust pipes, carburetor, coolant reserve tank, drive sprocket
(drive sprocket: loosen axle, slacken chain, sprocket cover + chain protector, setting plate bolts, rotate plate, remove sprocket, 7-2 [108]).
Disconnect: spark plug cap, thermostat-housing-to-head water pipe, decompressor cable, clutch cable, head-cover breather tube,
crankcase breather tube, alternator + pulse-generator connectors, water hose at pump cover; remove oil-pipe set plate and oil pipes;
right footpeg (2 bolts); brake pedal pivot bolt + return spring.
Then, with a stand under the engine:
1. upper hanger plates (10 mm bolt + 8 mm bolts/cap nuts)
2. front hanger plates (10 mm + 8 mm)
3. rear hanger plate (10 mm + 8 mm)
4. lower hanger plate (10 mm + 8 mm)
5. swingarm pivot bolt (passes through the engine cases)
6. engine lifts out to the RIGHT side of the frame.
Install: pivot bolt first, all fasteners loose, then torque rear -> lower -> front -> upper -> swingarm pivot nut (7-5..7-6 [111-112]).

### Level E - top end (sections 8, 9; can be done with engine in frame)
1. Cylinder head cover: spark plug, coolant drain, fuel tank, plug cap, oil-tank breather tube, upper hanger plate,
   valve hole caps (4), LH crankcase cover (to turn crank to TDC), 6 mm bolts (8), 8 mm bolts (2)+sealing washers, dowels, camshaft hole cap. 8-4..8-5 [120-121]
2. Cover disassembly: rocker arm shafts, rocker arms + wave washers (rocker arm shafts IN and EX). 8-6 [122]
3. Cam chain tensioner (2 bolts) -> cam sprocket off camshaft flange -> camshaft + sprocket; bearing set pin. 8-7..8-8 [123-124]
4. Cylinder head: 4 x 10 mm nuts + washers, 5 mm socket bolt; gasket, dowels. 8-10 [126]. Off-bench: insulator (carb boot), water hose joint, valves (cotters, retainers, springs inner/outer). 8-11 [127]
5. Cylinder: cam chain guide, 2 x 6 mm cylinder bolts, cylinder, gasket, dowel pins (one with O-ring). 9-3 [145]
6. Piston: pin clips, pin, piston; oil jet + O-rings. 9-4 [146]

### Level F - right side (section 10; engine in frame possible)
1. Right crankcase cover: drain oil, skid plate, right footpeg, brake pedal, kickstarter pedal bolt + pedal; cover bolts (11) and nut; gasket, dowels, orifice/O-ring. 10-11..10-12 [163-164]
2. Clutch: clutch cover + O-ring; 4 spring bolts (criss-cross), springs, pressure plate + bearing, lifter rod tip + rod; 7 friction discs (6 A + 1 B) and 6 plates; lock nut (staked), lock washer, thrust washer, clutch centre; thrust washer, clutch outer, outer guide; lifter lever/spring/washer. 10-3..10-5 [155-157]
3. Primary drive gear: gear holder, lock nut, lock washer, primary drive gear. 10-13 [165-166]
4. Kickstarter: idle gear, flange bushing, thrust washer, return spring, spring seat, ratchet, snap ring/washer/pinion. 10-15 [167-168]
5. Gearshift cam: stopper arm pivot bolt, stopper arm, collar, return spring; cam bolt, cam, dowel pin. 10-20 [172]
6. Oil pump (in RH cover): oil filter cover, stopper ring, pump shaft, inner/outer rotor A, set plate, pump plate, inner/outer rotor B. 4-3 [69]

### Level G - left side (section 11)
1. Left crankcase cover: seat, wire band, wire from clamp; 4 bolts; dowels, gasket. 11-2 [176]
2. Stator + ignition pulse generator (3 + 2 bolts) with wire grommet; flywheel bolt; flywheel (puller); woodruff key. 11-3 [177]

### Level H - bottom end (sections 12, 13; engine out, all of D-G removed + water pump)
1. Dowels, relief valve, orifice/O-rings, oil strainer screen; lower cam chain tensioner bolt + tensioner; cam chain + cam chain drive sprocket. 12-3 [183]
2. 13 crankcase bolts (criss-cross); separate with LEFT case down; dowels, orifice; reed valve. 12-3..12-4 [183-184]
3. Transmission: shift fork shaft, shift forks (3), gearshift spindle, mainshaft + countershaft as an assembly, shift drum. 13-3 [201]
4. Crankshaft + balancer shaft from left case. 12-5 [185]; then bearings/seals. 12-7.. [187-191]

### Level I - chassis (sections 14, 15, 16)
- Front wheel: raise wheel, speedometer cable (ED/DK/U), loosen axle holder nuts (4), pull axle. 14-4 [212]
- Fork legs: front visor, front wheel, brake hose clamp, front caliper (hang, hose connected), speedo cable clamp; loosen top then bottom pinch bolts; slide fork out. 14-9 [217]
- Handlebar: tank breather tube, wire bands, LH switch housing, clutch lever holder/lever, LH grip; engine stop switch bracket, master cylinder holder, throttle cable roller cover, cable roller, throttle housing, throttle grip; handlebar upper holders. 14-21..14-22 [229-230]
- Steering stem: front wheel, front fender, caliper, visor, speedometer, handlebar; stem nut + washer; top bridge + fork legs; adjusting nut; stem; dust seal, upper taper bearing; races. 14-25 [233]
- Rear wheel: raise wheel, axle nut + washer, chain adjusters, pull axle; side collars (R, L); brake disc; driven sprocket (6 bolts/nuts). 15-4..15-6 [242-244]
- Shock absorber: seat, sub-frame (!), shock-arm-to-link bolt, lower then upper mount bolts; shock exits upward. 15-9..15-10 [247-248]
- Shock linkage: side stand, shock arm bolt (link side), shock lower mount, shock arm bolt (swingarm side), shock link bolt (frame side). 15-24..15-25 [262-263]
- Swingarm: rear wheel, shock arm bolts (swingarm side), brake hose guides, rear caliper off slide rail, drive chain guide, swingarm pivot bolt (pivot uses a 28 mm adjusting bolt + 28 mm lock nut, see 15-33), swingarm; chain slider. 15-29..15-31 [267-269]
- Brakes (sec 16): front master cylinder (lever pivot, hose oil bolt, holder), rear master cylinder (2 bolts, reservoir hose snap ring), calipers (oil bolt, mounting bolts / slide rail), pads (pin plug, pin), brake pedal (pivot bolt, return spring, cotter pin, joint pin). 16-5..16-19 [279-293]

## 2. Notes useful for modelling
- Engine leaves the frame to the right; carburetor removed to the right.
- Sub-frame carries air-cleaner housing, ICM, AC regulator connectors, rear brake reservoir; its removal is required for shock removal.
- Exhaust: two separate header pipes (LH and RH ports) joined by clamp into a single muffler on the right.
- Twin radiators (L/R) on the frame spars; thermostat housing and reserve tank separate.
- Oil reservoir is the frame down tube (oil strainer M27 at down tube, drain bolt M8) - dry sump.
- Torques and thread diameters for every fastener listed above: see `service-data.json` section `torque_values`.
