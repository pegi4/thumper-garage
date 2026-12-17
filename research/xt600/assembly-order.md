# Yamaha XT600 2KF (1987–89): assembly / disassembly order

This file sets the order for the exploded view: what comes off first and which parts group together.

## Sources and confidence

- **[SI]**: 2KF-SI1, the *XT600 '87 Service Information* (official Yamaha, Italian, May 1987). In this file, "[SI] p.N" means printed manual page N; the PDF page is N+5. Page images are in `pages/2KF-SI1_ita_p-NN.png`, where NN is the PDF page. This document covers the 2KF only through exploded diagrams, specs, lubrication and cable routing. It has **no step-by-step procedures**. The procedures are in the base manual "XT600 Service Manual 2KF-MI1 / 2KF-ME1" (microfiche), which I did not find (see SOURCES.md).
- **[E90]**: the Yamaha XT600E/EA/EAC Service Manual (US, 1990, type 3TB/3UY family), in English with a text layer. The parallel agent downloaded it: `raw/angelofarina/XT600E_Workshop_Manual_verysmall.pdf`, text in `text/XT600E_workshop_manual_en.txt`. It is the closest English Yamaha manual with full procedures for the same 595 cc dry-sump SOHC 4-valve engine family. Its chapter order (ch. 3 p.3-2, ch. 4 p.4-1…4-75, ch. 6) is the template I adapted below.
- **[3AJ]**: 3AJ-SE1, the *XT600Z(U) '88 Service Information* (English). It has the same layout as [SI] and was used to check the terminology.
- **2KF vs XT600E differences** affect the order. The 2KF has **kick-start only**: no starter motor, starter idle gear or starter clutch, and the kickstarter shaft and ratchet sit in the right crankcase. The 2KF also differs in these ways:
  - The decompression cable is linked to the kickstarter ([SI] p.42).
  - The rear drum is replaced by a disc with a swingarm-mounted caliper bracket.
  - The swingarm is steel.
  - The oil tank is separate, at the rear above the engine under the seat ([SI] p.28 lubrication diagram).
  - It has a single Teikei Y27PV twin-choke carburettor.
  - Wheels are 21"/18" spoked with Daido aluminium rims.

  Steps marked *(2KF)* are my adaptation. Steps that exist only on the XT600E are left out.

## A. Bodywork and ancillaries (whole bike on stand)

Source: [E90] ch.3 "Seat, fuel tank and cover" p.3-2, and ch.4 "Engine removal" p.4-1…4-5.

1. Seat. Two bolts at the seat/frame (10 Nm, M6, [SI] p.50). This frees the semi-double seat assy 2KF-24770-00.
2. Side covers 1 (L) and 2 (R). These are push-in grommet covers, with M6 screws to the frame at 7 Nm.
3. Fuel tank: turn the fuel cock OFF, take off the fuel hose, then remove the tank bolt and lift the tank off its rear locating damper. The air scoops 1 and 2 (2KF-W2131/2132) come off with the tank or before it. The tank is 13.0 L.
4. Battery leads (negative first), then the battery (12V 4Ah) from its box.
5. Engine guard / skid plate (engine protector 2KF-W2147). Frame bolts are M6, 10 Nm.
6. Exhaust:
   - flange nuts at the head (M6, 10 Nm);
   - the clamp between the exhaust pipe and the muffler (M8, 20 Nm);
   - the muffler bolts (M8, 40 Nm).
   - Heat protectors are separate parts with Loctite screws (7 Nm).
7. Carburettor:
   - throttle cables 1 and 2 and the starter (choke) cable;
   - the joint clamps (M4, 2 Nm);
   - then pull the Y27PV out between the intake joint and the air-filter joint.
8. Clutch cable at the engine. Decompression cable at the head and kickstarter *(2KF)*.
9. Leads: CDI magneto coupler, neutral switch, sidestand switch; plug cap.
10. Oil hoses from the engine to the oil tank: union nuts M16, 50 Nm; hose bolts M6, 10 Nm. Drain the oil first: crankcase drain plug M14, 30 Nm, and oil tank drain bolt M8, 18 Nm.
11. Drive chain: remove the drive sprocket nut (M18, 110 Nm), then the sprocket and chain. The chain is a 520VC with 102 links.
12. Gear shift pedal (M6, 10 Nm) and kickstarter crank (M8, 20 Nm) *(2KF)*. Rear brake pedal/master-cylinder linkage only if it is in the way.
13. **Engine out.** Support the engine. Remove the engine mounting bolts: front bracket, upper (head) bracket, and rear lower/upper through-bolts. All are M10×1.25 at 64 Nm ([SI] p.49). Take out engine stays 1, 2 and 3, then lift the engine out to the right.

## B. Engine disassembly

The order follows [E90] ch.4 "Engine disassembly" p.4-6…4-20. Exploded diagrams are in [SI].

1. **Cylinder head side:**
   - tappet (valve adjusting) covers: intake bolted, exhaust M32 screw cap;
   - cylinder head cover bolts;
   - tachometer gear unit;
   - decompression lever.
   - [SI] p.13 (cylinder head), p.4 (valves and rocker arms).
2. **Cam chain tensioner:** cap bolt M16, then the body (M6). Bring the engine to TDC on compression. Remove the cam sprocket bolts (M7, 20 Nm), then the sprocket and camshaft. [SI] p.5.
3. **Cylinder head:** remove the M6 bolts first, then the M8 flange bolts, then the M10 stud nuts in reverse of the tightening sequence ([SI] p.46/51 drawing). Then the head and its gasket.
4. **Cylinder:** cap nuts M8 (22 Nm), nuts M10 (42 Nm), bolt M6. Then the cylinder, base gasket, dowels and cam chain guide (exhaust side). [SI] p.12.
5. **Piston:** circlips, piston pin, piston, then the rings (top, 2nd, oil). [SI] p.6.
6. **Left crankcase cover** (magneto cover, M6 bolts at 10 Nm). On the XT600E this step also removes the starter idle gear; the 2KF has none *(2KF)*.
7. **Right crankcase cover** (clutch side, M6 at 10 Nm). On the 2KF the kickstarter shaft passes through it.
8. **Clutch** ([SI] p.11):
   - clutch springs (5) and pressure plate bolts (M6, 8 Nm);
   - pressure plate and push rods;
   - friction plates (6 of type A and 2 of type B) alternating with 7 steel plates;
   - clutch boss nut (M20, 90 Nm), boss, thrust washer;
   - clutch housing (primary driven gear, 74 T).
9. **Primary drive gear nut** (M20, 120 Nm) and primary drive gear (31 T). **Balancer driven gear nut** (M16, 60 Nm) and balancer gear. [SI] p.6.
10. **Kickstarter** assembly *(2KF)*, [SI] p.10 "AVVIAMENTO": ratchet wheel guide (M6, 10 Nm), kick shaft with spring and ratchet, kick idle gear.
11. **Oil pump** (trochoid, M6 at 10 Nm) and oil pump drive gear. **Shift shaft / shift lever** with stopper lever (M6, 10 Nm). [SI] p.14 and p.8.
12. **AC magneto rotor** (nut M14, 90 Nm; use a flywheel puller), Woodruff key, stator and pickup coil (Loctite screws, 7 Nm), cam chain. [SI] p.24.
13. **Crankcase separation:**
    - remove the crankcase bolts (M6) in reverse of the numbered sequence ([SI] p.46/51: right case 10–14, left case 1–9);
    - remove the bearing stopper plates;
    - split the cases, lifting the right case off. [SI] p.9.
14. **Shifter:**
    - shift fork guide bars;
    - shift forks #1, #2 and #3;
    - shift cam (drum).
    - [SI] p.8.
15. **Transmission:** main axle and drive axle removed together. [SI] p.7. Gear tooth pairs are in `service-data.json`.
16. **Balancer shaft**, then **crankshaft** (needs a crankcase separating tool). Oil strainer. [SI] p.6 and p.14.
17. **Head sub-assemblies:**
    - rocker arm shafts (M6 bolt, 10 Nm) and rocker arms (2 intake, 2 exhaust);
    - valves: spring compressor, cotters, retainers, inner and outer springs, seats, valve stem seals, then the valves.
    - [SI] p.4.

Engine assembly is the exact reverse ([E90] p.4-41…4-75). The sub-assembly order is: valves → rocker arms → crankshaft + balancer (timing marks aligned) → transmission + shifter → oil strainer → crankcase → shift lever + oil pump → cam chain → magneto → kickstarter *(2KF)* → balancer gear / primary drive gear / clutch / oil filter → right cover → piston/cylinder → head → camshaft (timing) → tensioner → covers.

## C. Chassis disassembly (after the engine is out, or independently)

Source: [E90] ch.6, p.6-1…6-76. [SI] diagrams pp.16–23.

1. **Front wheel** ([SI] p.16):
   - speedometer cable, then the axle nut (M14, 110 Nm) and axle holder bolts (8 Nm);
   - wheel out;
   - collar/spacer, gear unit, then the disc (267 mm, bolted).
2. **Rear wheel** ([SI] p.17):
   - loosen the chain pullers (M8, 23 Nm), then the axle nut (M16, 90 Nm);
   - slide the wheel forward and drop the chain;
   - wheel out, with the caliper bracket (2KF-25819) staying in its slot on the swingarm *(2KF)*.
   - The hub carries the clutch hub (cush drive), the 39 T sprocket on studs, and the 220 mm disc.
3. **Brakes** ([SI] p.18–19):
   - front caliper off the fork (M10, 35 Nm);
   - front master cylinder;
   - rear caliper off its bracket (M10, 35 Nm);
   - rear master cylinder and reservoir on the frame;
   - hoses (union bolts).
4. **Front fork** ([SI] p.20):
   - loosen the upper bracket pinch bolts (M8, 23 Nm) and lower bracket pinch bolts (M8, 23 Nm);
   - pull the tubes down.
   - Fork tube disassembly order: cap bolt (M38, 23 Nm), spacer/seat, spring (414.5 mm), oil (537 cm³); then the damper rod bolt at the bottom of the outer tube (62 Nm, Loctite), dust seal, circlip, oil seal, outer tube.
5. **Handlebar and steering** ([SI] p.21):
   - handlebar holders (M8, 20 Nm), meters and main switch (7 Nm);
   - steering stem nut (M14, 95 Nm), then the upper bracket (handle crown);
   - ring nut (M25), then the under bracket with the stem;
   - taper roller bearings and races.
6. **Rear shock and swingarm** ([SI] p.22–23; the "New Monocross" linkage):
   - shock lower bolt to the relay arm (70 Nm per the diagram);
   - shock upper bolt to the frame (M12, 59 Nm);
   - connecting rod to frame (M10, 32 Nm);
   - relay arm to connecting rod (M10, 32 Nm);
   - relay arm to swingarm (M12, 59 Nm);
   - pivot shaft (M14, 85 Nm), then the swingarm (steel, 2KF);
   - finally the chain case (4 Nm), chain protector and chain guide (7 Nm), and the swingarm end bolt (3 Nm).
7. **Electrical** ([SI] p.24–27):
   - headlight with its bracket on the under bracket;
   - meter assembly;
   - flasher lights;
   - taillight;
   - CDI unit, ignition coil, rectifier/regulator, flasher relay, horn and fuse on the frame;
   - wire harness.
8. **Remaining frame furniture:**
   - footrests (rider M10 at 45 Nm, passenger M8 at 20 Nm);
   - sidestand bracket (M10, 40 Nm);
   - oil tank;
   - rear fender and licence bracket;
   - front fender (7 Nm);
   - air filter case (M6, 10 Nm).

## Suggested exploded-view layers (outermost first)

| Layer | Groups | Source |
|---|---|---|
| 0 | Seat; side covers L/R; fuel tank with air scoops 1/2; front fender; rear fender/licence bracket | [E90] 3-2, CMSNL fiche 0019/0020/0025/0026 |
| 1 | Battery and electrical box; headlight cowling/headlight; meters; flasher lights; taillight; horn | [SI] p.25-27 |
| 2 | Exhaust pipe + muffler + protectors; carburettor + air filter case/joints; oil tank + oil hoses | [SI] p.14-15, p.28-31 |
| 3 | Wheels (front, rear) with discs, calipers, sprocket, chain | [SI] p.16-19 |
| 4 | Front fork legs; handlebar + levers + cables; steering head (crowns, bearings) | [SI] p.20-21 |
| 5 | Rear shock + linkage; swingarm + chain guides | [SI] p.22-23 |
| 6 | Engine (as one unit) out of frame; footrests; stands; frame | [E90] 4-5 |
| 7 | Engine top end: tappet covers, head cover, camshaft, rockers, head, cylinder, piston | [SI] p.4-5, 12-13 |
| 8 | Engine sides: L cover + magneto; R cover + clutch + primary gears + balancer gear + kickstarter + oil pump | [SI] p.9-11, 14, 24 |
| 9 | Crankcase halves; transmission shafts; shift drum/forks; crankshaft; balancer | [SI] p.6-9 |
