// ─────────────────────────────────────────────────────────────────────────────
// Exhaust + intake option sets per bike, and the GEOMETRY → ACOUSTIC NETWORK compiler used by the
// physical engine-sound model (src/audio/physical/model.js).
//
//   import { exhaustOptions, intakeOptions, buildExhaust, buildIntake } from './exhausts.js';
//   exhaustOptions('xr650l')            → [{ id, name, brand, model, kind, status, virtual, confidence, sound, provenance, knobs }]
//   buildExhaust(engine, 'xr650l-fmf-q4', { discs, packing, insert, sparkArrestor })
//                                       → { paths: [{ segs, junc, outletD, share, popJ, src }], meta }
//   buildIntake(engine, 'xr650l-intake-stock') → { segs, junc, outletD, throttleJ, mouthGain, hissGain }
//
// The CATALOGUE block below is generated from research/sounds/EXHAUSTS.json (69 options + stock + intake
// mods, every geometry number with ± and basis) by tools/engine-lab.exhausts-gen.mjs. Each option's
// `sim` block there (dB_vs_stock etc.) is the catalogue author's ESTIMATE and is kept only as metadata for
// comparison: the sound here is computed from the GEOMETRY (lengths, diameters, can volume, core type,
// packing, discs, inserts) by the waveguide network, not from those numbers.
//
// Units: metres in the network specs, mm in the catalogue. Anything not in the catalogue is an
// engineering default tagged in `assumptions` (returned in meta) — e.g. internal chamber split of a
// stock multi-chamber can (no cutaway drawings exist for these bikes).
//
// BRAND RULE: only one real Akrapovič exists for these bikes (XR650R S-H6SO4-MTT, discontinued). The
// "Akrapovič-style (VIRTUAL)" options are sound-sim archetypes and must be shown as virtual, never as a
// real part (`virtual: true`, status 'virtual').
// ─────────────────────────────────────────────────────────────────────────────

// <generated-catalogue> — do not edit by hand; run `node tools/engine-lab.exhausts-gen.mjs`
// generated 2026-12-16 from research/sounds/EXHAUSTS.json (generated 2026-12-16)
export const CATALOGUE = {
  xr650r: {
    stock: {"id":"xr650r-stock","brand":"OEM","model":"Stock system","type":"stock","status":"oem","layout":"2-into-1, single silencer RIGHT","ports":2,"geometry":{"header_od_mm":38,"header_len_mm":1000,"canister_len_mm":480,"canister_od_mm":120,"outlet_mm":30,"core":"straight-through","packing":"fiberglass","collector_od_mm":45,"muffler_volume_l":4.5,"primary_len_mm":250},"notes":{"header_od_mm":[4,"est"],"collector_od_mm":[5,"est"],"header_len_mm":[150,"est"],"primary_len_mm":[80,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"],"muffler_volume_l":[1.5,"derived"]},"materials":"stainless head pipe; aluminium silencer body, steel spark-arrester/insert","weightKg":4,"sparkArrestor":true,"sound":"Big, hard, barky 650 thump even stock; un-corked (insert out) it becomes the loud open \"Baja\" bark the bike is famous for.","description":"Twin exhaust ports (RFVC head, 2 x 32 mm exhaust valves, 4 joint nuts) -> short 2-into-1 stainless head pipe down the RIGHT side -> repackable aluminium-body silencer with spark arrester high on the right under the side number plate. US (U) model: restrictive muffler insert (Honda P/N 18317-MBN-640) + airbox snorkel/restrictor + 40 mm carb spec; ED/DK (Europe) model is the \"open\" version (42 mm PE78C carb, #175 main).","confidence":"medium","dB":{"value":null,"method":"not published"},"variants":[{"id":"xr650r-stock-us-insert","name":"US stock with muffler insert 18317-MBN-640","sim":{"dB":0,"open":0.65,"bark":null,"crackle":null}},{"id":"xr650r-stock-uncorked","name":"Insert removed (ED-spec outlet) + snorkel out + #175 main","sim":{"dB":4,"open":0.85,"bark":0.95,"crackle":0.6}}],"sources":["research/xr650r/service-data.json (exhaust.headers, joint nuts)","https://www.thumpertalk.com/forums/topic/142044-moriwaki-xr650r-exhaust/","https://www.supermotojunkie.com/threads/uncorking-stock-xr650r-muffler.141486/","https://forums.4wdmechanix.com/topic/234-avoid-honda-xr650r-motorcycle-engine-damage%E2%80%94use-the-correct-main-and-pilot-jets/"]},
    options: [
      {"id":"xr650r-akrapovic-ti-slipon","brand":"Akrapovic","model":"Slip-On (titanium) S-H6SO4-MTT \"Racing exhaust for Honda XR 650\"","type":"slip-on (muffler + link pipe)","fits":"Honda XR650R 2000-2007 (\"all years\" per eBay catalogue)","status":"discontinued","confidence":"low","geometry":{"header_od_mm":38,"header_len_mm":1000,"canister_len_mm":430,"canister_od_mm":125,"outlet_mm":42,"core":"straight-through","packing":"fiberglass"},"notes":{"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"titanium sleeve + titanium link pipe (Akrapovic off-road slip-ons were titanium-only); end cap material unknown","weightKg":null,"dB":{"value":null,"method":"not found"},"sound":"Only real Akrapovic for any of the five bikes. Expect the typical Akrapovic off-road tone: deep, crisp, less raspy than disc mufflers; a YouTube sound clip exists (link only).","urls":["https://www.carpimoto.com/en-TW/Exhaust/14017_S-H6SO4-MTT-Akrapovic-Racing-Exhaust-for-Honda-XR-650-DISCONTINUED-PART-NO-MORE-AVAILABLE-.htm","https://www.ebay.com.au/p/702896835","https://www.youtube.com/watch?v=CfeqCxGgKKE"],"sim":{"dB":4,"open":0.85,"bark":0.9,"crackle":0.55}},
      {"id":"xr650r-fmf-q4","brand":"FMF","model":"Q4 spark-arrestor slip-on (XR650R 2000-07)","type":"slip-on","fits":"Honda XR650R 2000-2007","status":"current","confidence":"medium","geometry":{"header_od_mm":38,"header_len_mm":1000,"canister_len_mm":450,"canister_od_mm":110,"outlet_mm":38,"core":"baffled","packing":"fiberglass"},"notes":{"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"aluminium body, stainless mid-pipe and end cap","weightKg":2.8,"dB":{"value":96,"method":"maker claim \"max 96 dB, most models below 93 dB\"; SAE J1287 stationary (0.5 m / 20 in, 45 deg from outlet, half of rpm at peak power) - US off-road convention; maker did not state method explicitly"},"sound":"Quiet, deep, muffled thump - \"quiet performance\" muffler with chambers + baffles + multistage packing; less bark than stock un-corked.","urls":["https://www.sportbiketrackgear.com/fmf-honda-xr650r-2000-2007-q4-slip-on-muffler","https://fmfracing.com/products/q4-muffler-041597"],"sim":{"dB":-1,"open":0.55,"bark":0.6,"crackle":0.3}},
      {"id":"xr650r-fmf-powercore4","brand":"FMF","model":"PowerCore 4 spark-arrestor slip-on, item 041023","type":"slip-on","fits":"Honda XR650R 2000-2007","status":"current","confidence":"medium","geometry":{"header_od_mm":38,"header_len_mm":1000,"canister_len_mm":430,"canister_od_mm":105,"outlet_mm":42,"core":"straight-through","packing":"fiberglass"},"notes":{"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"aluminium body, stainless end cap / mid-pipe","weightKg":2.2,"dB":{"value":99,"method":"retailer: \"approximately 99 dB stock or about 94-96 dB with optional Quiet Insert\"; SAE J1287 stationary (0.5 m / 20 in, 45 deg from outlet, half of rpm at peak power) - US off-road convention; maker did not state method explicitly"},"sound":"Louder and sharper than the Q4: open, crackly thumper bark with strong popping on decel when lean.","urls":["https://www.fmfracing.com/products/powercore-4-041023","https://www.revzilla.com/motorcycle/fmf-powercore-4-slip-on-exhaust-honda-xr650r-2000-2007-"],"sim":{"dB":4,"open":0.85,"bark":0.95,"crackle":0.6}},
      {"id":"xr650r-fmf-powerbomb-q4","brand":"FMF","model":"PowerBomb stainless header 040021 (+ Q4 or PowerCore 4)","type":"full system (header + slip-on)","fits":"Honda XR650R 2000-2005 (per FMF page via search result)","status":"current","confidence":"medium","geometry":{"header_od_mm":41,"header_len_mm":1000,"canister_len_mm":450,"canister_od_mm":110,"outlet_mm":38,"core":"baffled","packing":"fiberglass","bomb_chamber":true},"notes":{"header_od_mm":[4,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"304 stainless header with expansion \"bomb\" chamber","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Bomb chamber smooths the sharp blowdown edge: a rounder, slightly deeper bark; more mid-range flow.","urls":["https://www.fmfracing.com/products/s-s-powerbomb-header-040021","https://partsgiant.com/p325342-fmf-stainless-steel-powerbomb-header"],"sim":{"dB":1,"open":0.6,"bark":0.75,"crackle":0.35}},
      {"id":"xr650r-procircuit-t4-full","brand":"Pro Circuit","model":"T-4 complete exhaust system 4H04650","type":"full system","fits":"Honda XR650R 2000-2007","status":"current","confidence":"medium","geometry":{"header_od_mm":42,"header_len_mm":1000,"canister_len_mm":440,"canister_od_mm":115,"outlet_mm":40,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[5,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"stainless head pipe, mid-pipe and end cap; brushed aluminium canister","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Crisp, loud race-bred bark; removable USFS screen (\"race tip\" when removed) - louder and more open without it.","urls":["https://www.revzilla.com/dirt-bike/pro-circuit-t-4-exhaust-system-honda-xr650r-2000-2007","https://www.greenlandmx.com/int/en/pro_circuit_t4_complete_exhaust_system_honda_xr_650_r_00-22/4H04650.html","https://mojomotosport.com/products/pro-circuit-t-4-exhaust-system-4h04650"],"sim":{"dB":5,"open":0.9,"bark":1,"crackle":0.6}},
      {"id":"xr650r-procircuit-t4-slipon","brand":"Pro Circuit","model":"T-4 slip-on","type":"slip-on","fits":"Honda XR650R 2000-2007","status":"current","confidence":"medium","geometry":{"header_od_mm":38,"header_len_mm":1000,"canister_len_mm":440,"canister_od_mm":115,"outlet_mm":40,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[4,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aluminium canister, stainless mid-pipe + end cap","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"As T-4 full but keeps the stock header: a bit less top-end rasp.","urls":["https://www.cyclegear.com/parts/pro-circuit-t-4-slip-on-exhaust-honda-xr650r-2000-2007"],"sim":{"dB":4,"open":0.85,"bark":0.9,"crackle":0.5}},
      {"id":"xr650r-biggun-evor-slipon","brand":"Big Gun","model":"EVO R slip-on 09-1632","type":"slip-on","fits":"Honda XR650R 2000-2007/08","status":"current","confidence":"medium","geometry":{"header_od_mm":38,"header_len_mm":1000,"canister_len_mm":420,"canister_od_mm":115,"outlet_mm":38,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[4,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"hard-anodised oval aluminium muffler, 304 stainless mid-pipe, red powder-coated stainless end tip","weightKg":null,"dB":{"value":97,"method":"maker claim \"96-98 dB track and trail legal (with Vortex insert sold separately)\""},"sound":"Loud, raw, raspy; Big Gun claims \"4-8 hp on most models\" (generic claim).","urls":["https://www.autobarn.net/products/big-gun-big-gun-00-08-honda-xr-650r-evo-r-series-slip-on-exhaust-t14-648013","https://www.socalpowersports.com/i-31915856-big-gun-evo-r-slip-on-09-1632.html"],"sim":{"dB":5,"open":0.9,"bark":1,"crackle":0.65}},
      {"id":"xr650r-dg-v2","brand":"DG Performance","model":"V2 slip-on","type":"slip-on","fits":"Honda XR650R 2000-2007","status":"current","confidence":"medium","geometry":{"header_od_mm":38,"header_len_mm":1000,"canister_len_mm":400,"canister_od_mm":105,"outlet_mm":38,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[4,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aluminium body, stainless inlet tube","weightKg":2.5,"dB":{"value":98,"method":"retailer: \"standard sound level approximately 98 dB\"; quiet cores reduce 1-6 dB"},"sound":"Loud, open; DG quiet cores (1.0-1.5 in) tune it from barky to near-stock.","urls":["https://www.revzilla.com/motorcycle/dg-performance-v2-slip-on-exhaust-honda-xr650r-2000-2007"],"sim":{"dB":5,"open":0.9,"bark":1,"crackle":0.6}},
      {"id":"xr650r-twobrothers-m7-vale","brand":"Two Brothers Racing","model":"M-7 V.A.L.E. slip-on 005-540406V (canister 005-54-206M)","type":"slip-on","fits":"Honda XR650R 2000-2007","status":"current","confidence":"high","geometry":{"header_od_mm":38,"header_len_mm":1000,"canister_len_mm":430,"canister_od_mm":110,"outlet_mm":40,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[4,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aluminium M-7 canister, stainless S-bend tube, X-Lite ring","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Open, deep \"M-7\" note; P-tip end caps trade 3-8 dB.","urls":["https://cdn.shopify.com/s/files/1/1391/6795/files/2000-07_Honda_TM_XR650R_Slip-on.pdf"],"sim":{"dB":4,"open":0.85,"bark":0.9,"crackle":0.5}},
      {"id":"xr650r-gpr-furore","brand":"GPR","model":"Homologated slip-on H.83 (Furore Nero / Satinox / Trioval)","type":"slip-on","fits":"Honda XR650R 2000-2008","status":"current","confidence":"high","geometry":{"header_od_mm":38,"header_len_mm":1000,"canister_len_mm":400,"canister_od_mm":120,"outlet_mm":45,"core":"straight-through","packing":"fiberglass","canister_minor_mm":90},"notes":{"canister_len_mm":[0,"maker"],"canister_od_mm":[0,"maker"],"canister_minor_mm":[0,"maker"],"outlet_mm":[8,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"Furore Nero: black aluminium body + CNC Avional caps; Satinox: brushed 304 stainless; Trioval: stainless tri-oval","weightKg":1.8,"dB":{"value":null,"method":"EU homologated (road-legal level with dB-killer fitted)"},"sound":"Road-homologated Italian can: deeper and fuller than stock with dB-killer, much louder without it.","urls":["https://kglracing.com/shop/exhausts_by_brand/gpr_2022/moto/honda/gpr_for_honda_xr_650_r_2000_08_homologated_slip-on_furore_nero","https://www.sixty61.com/collections/gpr-honda-exhausts/products/honda-xr650r-2000-2008-exhaust-gpr-slip-on-satinox"],"sim":{"dB":2,"open":0.7,"bark":0.8,"crackle":0.4}},
      {"id":"xr650r-supertrapp-ids2","brand":"SuperTrapp","model":"IDS2 Racing Series 3\" internal-disc 613-3651","type":"slip-on","fits":"Honda XR650R 2000-2007","status":"catalogued 2012 (likely discontinued)","confidence":"high","geometry":{"header_od_mm":38,"header_len_mm":1000,"canister_len_mm":400,"canister_od_mm":89,"outlet_mm":null,"core":"disc-stack","packing":"fiberglass","discs_default":12,"discs_min":4,"discs_max":18},"notes":{"canister_od_mm":[6,"est"],"canister_len_mm":[60,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"],"discs":[4,"est"]},"materials":"brushed aluminium canister, stainless internal discs, contoured end cap","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Disc-stack rasp, tunable: 4-6 discs ~ stock restriction (torquey, quiet), 12+ loud and crackly. Internal discs do not clog with mud.","urls":["http://www.vleonline.com/Counter%20PDF/CAT_39/EXHAUST/SUPERTRAPP_DIRT_EXHAUST_39_WEB.pdf"],"sim":{"dB":5,"open":0.85,"bark":0.95,"crackle":0.6}},
      {"id":"xr650r-whitebros-eseries","brand":"White Brothers","model":"E-Series elliptical disc muffler (S-Bend or Meg core)","type":"slip-on","fits":"manual lists XR600R/XR650L; XR650R version used per forums (fitment unverified)","status":"discontinued (used market)","confidence":"medium","geometry":{"header_od_mm":38,"header_len_mm":1000,"canister_len_mm":400,"canister_od_mm":115,"outlet_mm":null,"core":"disc-stack","packing":"fiberglass","discs_default":12,"discs_min":4,"discs_max":28,"core_od_mm":50.8},"notes":{"core_od_mm":[0,"maker"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"6063 extruded aluminium (or carbon) body, 304 stainless, end cap WITHOUT outlet hole (gas exits radially between discs)","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Loud, raspy, radial \"hiss-bark\" from the disc gaps; owners called it the number-one pipe for the 650R. Soots the rear fender.","urls":["https://www.xr600.de/pdfs/whitebrother.pdf","https://www.thumpertalk.com/forums/topic/184122-help-white-bros-e-series-exhaust-disc-question/","https://www.thumpertalk.com/reviews/product/42790-white-brothers-e-series-muffler/"],"sim":{"dB":7,"open":0.95,"bark":1,"crackle":0.7}},
      {"id":"xr650r-moriwaki","brand":"Moriwaki","model":"XR650R exhaust (details unknown)","type":"unknown","fits":"Honda XR650R","status":"historic, unverified","confidence":"low","geometry":{"header_od_mm":null,"header_len_mm":null,"canister_len_mm":null,"canister_od_mm":null,"outlet_mm":null,"core":null,"packing":null},"notes":{},"materials":"unknown","weightKg":null,"dB":{"value":null,"method":"unknown"},"sound":"Existence only (ThumperTalk thread title \"Moriwaki XR650R Exhaust\").","urls":["https://www.thumpertalk.com/forums/topic/142044-moriwaki-xr650r-exhaust/"],"sim":null},
      {"id":"xr650r-supertrapp-4in-universal","brand":"SuperTrapp","model":"4\" Aluminum Racing Series universal disc muffler (1.75\" core, part 412-17500)","type":"slip-on (universal, needs custom link pipe)","fits":"universal (any of the five bikes with a fabricated link pipe)","status":"current (2012 catalogue)","confidence":"medium","geometry":{"header_od_mm":38,"header_len_mm":1000,"canister_len_mm":330,"canister_od_mm":101.6,"outlet_mm":null,"core":"disc-stack","packing":"fiberglass","discs_default":8,"discs_min":4,"discs_max":22},"notes":{"canister_od_mm":[0,"maker"],"canister_len_mm":[60,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"],"discs":[0,"maker"]},"materials":"brushed aluminium canister, stainless discs (304)","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Classic 80s/90s thumper \"SuperTrapp bark\": raspy, crackly, very open at 12+ discs; tame and torquey at 4-6 discs. Discs ARE the spark arrestor.","urls":["http://www.vleonline.com/Counter%20PDF/CAT_39/EXHAUST/SUPERTRAPP_DIRT_EXHAUST_39_WEB.pdf"],"sim":{"dB":6,"open":0.8,"bark":0.9,"crackle":0.6}},
    ],
    intake: [
      {"id":"xr650r-intake-stock","name":"Stock airbox, lid + snorkel fitted","sound":"reference: intake honk well muffled; mostly exhaust heard from the saddle","sim":{"honk_scale":1,"hiss_scale":1,"airboxHz_scale":1},"jetting":"stock"},
      {"id":"xr650r-intake-snorkel-out","name":"Airbox snorkel / inlet restrictor removed, lid on","sound":"noticeably more induction honk/roar at part- to full-throttle; owners compare it to a car cold-air intake. Little change at idle.","sim":{"honk_scale":1.6,"hiss_scale":1.3,"airboxHz_scale":1.08},"jetting":"usually richer main/pilot needed; lean surge reported without"},
      {"id":"xr650r-intake-lid-off","name":"Airbox lid removed / holed, snorkel out","sound":"loud gulping intake bark on throttle openings, audible carb hiss and slide/air rush; becomes a large part of what the rider hears","sim":{"honk_scale":2.2,"hiss_scale":1.8,"airboxHz_scale":1.15},"jetting":"rejet required; water/dust ingress risk"},
      {"id":"xr650r-intake-pod","name":"Pod (cone) filter on the carb, airbox removed","sound":"no airbox Helmholtz resonance any more: induction noise becomes a raw, broadband snarl + strong hiss; loses the hollow \"honk\"","sim":{"honk_scale":0.6,"hiss_scale":2.5,"airboxHz_scale":1.6,"note":"airbox resonance largely disappears; boost broadband induction noise"},"jetting":"large rejet, often poor low-speed running"},
      {"id":"xr650r-intake-us-uncork","name":"US uncork: remove small rubber snorkel + rectangular plastic restrictor in airbox (+ muffler insert, #175 main / #68 pilot)","sound":"much freer induction roar and sharper exhaust bark; the famous \"uncorked 650R\"","sim":{"honk_scale":1.7,"hiss_scale":1.4,"airboxHz_scale":1.1},"jetting":"175 main is the ED factory jet; forum reports 165-175 depending on altitude/temp"},
      {"id":"xr650r-intake-twinair-powerflow","name":"Twin Air Powerflow kit (cage + filter, opens the airbox side)","sound":"louder intake snarl, similar to lid-off","sim":{"honk_scale":2,"hiss_scale":1.7,"airboxHz_scale":1.15},"jetting":"rejet"},
    ],
    notFound: ["FMF Megabomb","Yoshimura","Leo Vince, Arrow, Remus, Sebring, Devil, Giannelli, Staintune, Hindle, Delkevic, Black Widow, Wings, Scorpion"],
  },
  xr650l: {
    stock: {"id":"xr650l-stock","brand":"OEM","model":"Stock system","type":"stock","status":"oem","layout":"2-into-1, single silencer RIGHT","ports":2,"geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":560,"canister_od_mm":110,"outlet_mm":25,"core":"baffled","packing":"fiberglass","collector_od_mm":41,"secondary_od_mm":38,"muffler_volume_l":5},"notes":{"header_od_mm":[3,"est"],"collector_od_mm":[3,"est"],"secondary_od_mm":[3,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[30,"est"],"outlet_mm":[6,"est"],"muffler_volume_l":[1.5,"derived"]},"materials":"steel (chromed/black) header, painted steel silencer with heat shield","weightKg":6.4,"sparkArrestor":true,"sound":"Soft, muffled, low \"thud-thud\" thump with lots of mechanical clatter (air-cooled RFVC); very tame in stock form.","description":"RFVC twin exhaust ports (2 joint flanges, 4 nuts) -> two short primaries joining 2-into-1 in front of the engine -> single pipe along the RIGHT side -> large upswept steel silencer with heat shield + spark arrester under the right side panel. EPA street-legal, heavily muffled.","confidence":"medium","dB":{"value":80,"method":"US EPA street-motorcycle drive-by limit (40 CFR 205) - regulatory limit the bike was certified to; actual label not read"},"variants":[],"sources":["research/xr650l/MODELING-SHEET.md 3.6","https://procycle.us/product/3038","https://procycle.us/product/1090"]},
    options: [
      {"id":"xr650l-fmf-q4","brand":"FMF","model":"Q4 slip-on 041597","type":"slip-on","fits":"Honda XR650L 1993-2025","status":"current","confidence":"high","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":450,"canister_od_mm":110,"outlet_mm":38,"core":"baffled","packing":"fiberglass"},"notes":{"header_od_mm":[3,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aircraft-grade aluminium body, stainless mid-pipe + end cap","weightKg":2.77,"dB":{"value":96,"method":"maker \"max 96 dB, most models below 93 dB\"; SAE J1287 stationary (0.5 m / 20 in, 45 deg from outlet, half of rpm at peak power) - US off-road convention; maker did not state method explicitly"},"sound":"Quiet-performance: deeper and a little louder than stock, smooth, no harsh rasp.","urls":["https://procycle.us/product/1090","https://fmfracing.com/products/q4-muffler-041597","https://www.revzilla.com/motorcycle/fmf-q4-slip-on-exhaust-honda-xr650l-1993-2009-2012-2020"],"sim":{"dB":4,"open":0.55,"bark":0.6,"crackle":0.3}},
      {"id":"xr650l-fmf-powercore4","brand":"FMF","model":"PowerCore 4 slip-on 041596 (041425 with spark arrestor)","type":"slip-on","fits":"Honda XR650L 1993-2026","status":"current","confidence":"high","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":430,"canister_od_mm":105,"outlet_mm":42,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[3,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aluminium body, stainless end cap","weightKg":2.2,"dB":{"value":99,"method":"retailer \"approximately 99 dB stock or about 94 dB with optional Quiet Insert\" (insert page says ~96)"},"sound":"Louder than the Q4: open, punchy, popping thumper.","urls":["https://procycle.us/product/2893","https://fmfracing.com/products/powercore-4-041596"],"sim":{"dB":8,"open":0.85,"bark":0.9,"crackle":0.55}},
      {"id":"xr650l-fmf-powerbomb","brand":"FMF","model":"PowerBomb header (2-into-1 with \"bomb\" chamber)","type":"header","fits":"Honda XR600R/XR650L 1988-2020","status":"current","confidence":"high","geometry":{"header_od_mm":32,"header_len_mm":1050,"canister_len_mm":null,"canister_od_mm":null,"outlet_mm":null,"core":null,"packing":null,"bomb_chamber":true},"notes":{"header_od_mm":[3,"est"],"header_len_mm":[150,"est"]},"materials":"304 stainless","weightKg":null,"dB":{"value":null,"method":"n/a"},"sound":"Rounds off the blowdown edge; pairs with Q4/PowerCore.","urls":["https://procycle.us/product/1095","https://www.cyclegear.com/parts/fmf-powerbomb-header-honda-xr600r-xr650l-1988-2020"],"sim":{"dB":0,"open":null,"bark":0.8,"crackle":null}},
      {"id":"xr650l-procycle-proflow","brand":"ProCycle","model":"SS Pro-Flow 2-into-1 header (3-piece welded)","type":"header","fits":"Honda XR650L 1993-2027","status":"current","confidence":"high","geometry":{"header_od_mm":31.75,"header_len_mm":1050,"canister_len_mm":null,"canister_od_mm":null,"outlet_mm":null,"core":null,"packing":null,"collector_od_mm":44.45,"secondary_od_mm":41.28},"notes":{"header_od_mm":[0,"maker"],"collector_od_mm":[0,"maker"],"secondary_od_mm":[0,"maker"],"header_len_mm":[150,"est"]},"materials":"stainless steel, CNC mandrel-bent, made in USA","weightKg":null,"dB":{"value":null,"method":"n/a"},"sound":"Header only: slightly fuller, freer note.","urls":["https://procycle.us/product/3038"],"sim":{"dB":1,"open":null,"bark":0.6,"crackle":null}},
      {"id":"xr650l-yoshimura-rs2","brand":"Yoshimura","model":"RS-2 stainless slip-on (also full system 2235703)","type":"slip-on","fits":"Honda XR650L 1993-2021 (ProCycle) / 1995-2024 (RevZilla)","status":"current","confidence":"high","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":420,"canister_od_mm":115,"outlet_mm":38,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[3,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"diamond-shaped stainless sleeve, stainless cone end cap + tail pipe","weightKg":null,"dB":{"value":null,"method":"not published (Yoshimura does not list dB for all models)"},"sound":"Larger core + more packing volume = \"quieter system\"; owners: \"a bit louder than stock\", adds low/mid.","urls":["https://procycle.us/product/2733","https://www.yoshimura-rd.com/products/honda-xr650l-exhaust-system-2235703","https://www.revzilla.com/motorcycle/yoshimura-rs-2-slip-on-exhaust-honda-xr650l-1995-2024"],"sim":{"dB":4,"open":0.65,"bark":0.7,"crackle":0.35}},
      {"id":"xr650l-biggun-evor-full","brand":"Big Gun","model":"EVO R full system (also slip-on + header separately)","type":"full system","fits":"Honda XR600R/XR650L 1985/1993-2027","status":"current","confidence":"high","geometry":{"header_od_mm":36,"header_len_mm":1050,"canister_len_mm":420,"canister_od_mm":115,"outlet_mm":38,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[4,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"hard-anodised oval aluminium muffler, 304 stainless head/mid pipe, red powder-coated stainless end tip","weightKg":null,"dB":{"value":97,"method":"maker \"96-98 dB with Vortex insert\""},"sound":"\"sound tremendously better than stock\": loud, open, raspy.","urls":["https://procycle.us/product/1094","https://procycle.us/product/2912","https://procycle.us/product/2913"],"sim":{"dB":9,"open":0.9,"bark":1,"crackle":0.65}},
      {"id":"xr650l-biggun-exo","brand":"Big Gun","model":"EXO slip-on","type":"slip-on","fits":"Honda XR650L 1993-2023","status":"current","confidence":"low","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":400,"canister_od_mm":110,"outlet_mm":38,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[3,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"stainless/aluminium","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Open, loud.","urls":["https://www.revzilla.com/motorcycle/big-gun-exo-slip-on-exhaust-honda-xr650l-1993-2023"],"sim":{"dB":8,"open":0.85,"bark":0.95,"crackle":0.6}},
      {"id":"xr650l-dg-v2","brand":"DG Performance","model":"V2 slip-on","type":"slip-on","fits":"Honda XR650L 1993-2027","status":"current","confidence":"high","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":400,"canister_od_mm":105,"outlet_mm":38,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[3,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aluminium body, stainless inlet tube, TIG welded","weightKg":2.49,"dB":{"value":98,"method":"retailer \"approximately 98 dB\"; quiet cores -1..-6 dB"},"sound":"Loud, barky; tunable with quiet cores.","urls":["https://procycle.us/product/1166"],"sim":{"dB":9,"open":0.9,"bark":1,"crackle":0.6}},
      {"id":"xr650l-dg-rst","brand":"DG Performance","model":"RST (Reduced Sound Technology) slip-on","type":"slip-on","fits":"Honda XR650L 1993-2027","status":"current","confidence":"high","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":450,"canister_od_mm":110,"outlet_mm":32,"core":"baffled","packing":"fiberglass"},"notes":{"header_od_mm":[3,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aluminium body + end cap, stainless mid-pipe","weightKg":null,"dB":{"value":89,"method":"retailer \"Just 89 dB @ 3200 RPM\" (XR650L page; DR650 page says 84 dB) - stationary, distance not stated"},"sound":"Quietest DG; dual-sport friendly, mellow.","urls":["https://procycle.us/product/1091"],"sim":{"dB":2,"open":0.5,"bark":0.55,"crackle":0.25}},
      {"id":"xr650l-leovince-x3evo","brand":"LeoVince","model":"X3 EVO slip-on (also LV-X EVO)","type":"slip-on","fits":"Honda XR650L 1993-2027","status":"current","confidence":"high","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":400,"canister_od_mm":110,"outlet_mm":40,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[3,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"AISI 304 stainless body, 2x2 twill carbon end cap, USFS spark arrester","weightKg":null,"dB":{"value":null,"method":"not published for XR650L"},"sound":"\"Direct interior ... to unleash a deep sound\"; unmistakable at low revs.","urls":["https://procycle.us/product/3079","https://www.revzilla.com/motorcycle/leovince-lv-x-evo-slip-on-muffler-honda-xr650l-1993-2026"],"sim":{"dB":6,"open":0.8,"bark":0.85,"crackle":0.45}},
      {"id":"xr650l-procircuit-t4-slipon","brand":"Pro Circuit","model":"T-4 slip-on (XR600R/XR650L)","type":"slip-on","fits":"Honda XR600R/XR650L 1985-2018","status":"current","confidence":"medium","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":440,"canister_od_mm":115,"outlet_mm":40,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[3,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aluminium canister, stainless mid-pipe + end cap","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Race-style crisp bark.","urls":["https://www.cyclegear.com/parts/pro-circuit-t-4-slip-on-exhaust-honda-xr650l-xr600r-1985-2018","https://www.mxstore.com.au/p/Pro-Circuit-Honda-XR600R-XR650L-T4-Exhaust-Muffler/PC4H85600"],"sim":{"dB":8,"open":0.85,"bark":0.95,"crackle":0.55}},
      {"id":"xr650l-whitebros-eseries","brand":"White Brothers","model":"E-Series elliptical disc muffler (12 discs supplied)","type":"slip-on","fits":"Honda XR600R 85-87/91-98, XR650L 93-98 (manual)","status":"discontinued","confidence":"high","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":400,"canister_od_mm":115,"outlet_mm":null,"core":"disc-stack","packing":"fiberglass","discs_default":12,"discs_min":4,"discs_max":28,"core_od_mm":50.8},"notes":{"core_od_mm":[0,"maker"],"header_od_mm":[3,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"]},"materials":"6063 aluminium (or carbon) body, 304 stainless, CP titanium head pipes optional","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Loud radial disc rasp; 1998 test bike ran best with 6-15 discs.","urls":["https://www.xr600.de/pdfs/whitebrother.pdf"],"sim":{"dB":10,"open":0.95,"bark":1,"crackle":0.7}},
      {"id":"xr650l-supertrapp-ids2","brand":"SuperTrapp","model":"IDS2 3\" internal disc: Racing 613-3601 / Quiet 611-3601","type":"slip-on","fits":"Honda XR600R 85-87/91-00, XR650L 92-09","status":"catalogued 2012","confidence":"high","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":400,"canister_od_mm":89,"outlet_mm":null,"core":"disc-stack","packing":"fiberglass","discs_default":12,"discs_min":4,"discs_max":18},"notes":{"canister_od_mm":[6,"est"],"canister_len_mm":[60,"est"],"header_od_mm":[3,"est"],"header_len_mm":[150,"est"]},"materials":"brushed aluminium, stainless discs","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Tunable rasp; owners on XR650L found ~5 discs near stock restriction, 10+ loud.","urls":["http://www.vleonline.com/Counter%20PDF/CAT_39/EXHAUST/SUPERTRAPP_DIRT_EXHAUST_39_WEB.pdf","https://www.thumpertalk.com/forums/topic/806697-xr650l-with-supertrapp-ids2/","https://www.advrider.com/f/threads/supertrapp-too-loud-on-xr650l.971635/"],"sim":{"dB":8,"open":0.85,"bark":0.95,"crackle":0.6}},
      {"id":"xr650l-supertrapp-4in-813","brand":"SuperTrapp","model":"4\" Aluminum Racing Series external disc 813-3601","type":"slip-on","fits":"Honda XR600R 85-87 / 91-00, XR650L 92-09","status":"catalogued 2012","confidence":"high","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":330,"canister_od_mm":101.6,"outlet_mm":null,"core":"disc-stack","packing":"fiberglass","discs_default":8,"discs_min":4,"discs_max":22},"notes":{"canister_od_mm":[0,"maker"],"canister_len_mm":[60,"est"],"header_od_mm":[3,"est"],"header_len_mm":[150,"est"]},"materials":"brushed aluminium, external stainless discs","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Classic exposed-disc look and crackle; open end cap = +3-6 discs.","urls":["http://www.vleonline.com/Counter%20PDF/CAT_39/EXHAUST/SUPERTRAPP_DIRT_EXHAUST_39_WEB.pdf"],"sim":{"dB":9,"open":0.9,"bark":1,"crackle":0.7}},
      {"id":"xr650l-delkevic-350-oval-ss","brand":"Delkevic","model":"350 mm oval stainless silencer kit KIT04K4","type":"slip-on","fits":"Honda XR650L 1993-2023","status":"current","confidence":"high","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":350,"canister_od_mm":120,"outlet_mm":51,"core":"straight-through","packing":"fiberglass"},"notes":{"canister_len_mm":[0,"maker"],"outlet_mm":[5,"est"],"canister_od_mm":[15,"est"],"header_od_mm":[3,"est"],"header_len_mm":[150,"est"]},"materials":"stainless steel, removable dB-killer","weightKg":1.92,"dB":{"value":null,"method":"not published"},"sound":"Road-style can; deeper and louder than stock; dB-killer removable.","urls":["https://delkevic.co.uk/honda-xr650l-1993-2023-350mm-oval-stainless-exhaust-silencer-can-kit/"],"sim":{"dB":7,"open":0.8,"bark":0.85,"crackle":0.5}},
      {"id":"xr650l-delkevic-343-xoval-ti","brand":"Delkevic","model":"343 mm X-Oval titanium silencer kit KIT05K4","type":"slip-on","fits":"Honda XR650L 1993-2023","status":"current","confidence":"high","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":343,"canister_od_mm":120,"outlet_mm":51,"core":"straight-through","packing":"fiberglass"},"notes":{"canister_len_mm":[0,"maker"],"outlet_mm":[5,"est"],"canister_od_mm":[15,"est"],"header_od_mm":[3,"est"],"header_len_mm":[150,"est"]},"materials":"titanium sleeve; no spark arrestor available","weightKg":1.724,"dB":{"value":null,"method":"not published"},"sound":"Moderately aggressive (maker); closest Akrapovic-LOOKING real option for the XR650L (titanium oval).","urls":["https://delkevic.co.uk/honda-xr650l-1993-2023-343mm-x-oval-titanium-exhaust-silencer-can-kit/"],"sim":{"dB":8,"open":0.85,"bark":0.9,"crackle":0.55}},
      {"id":"xr650l-delkevic-reverse-cone","brand":"Delkevic","model":"Reverse-cone stainless silencer KIT50K4","type":"slip-on","fits":"Honda XR650L 1993-2023","status":"current","confidence":"high","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":300,"canister_od_mm":100,"outlet_mm":45,"core":"baffled","packing":"fiberglass"},"notes":{"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"],"header_od_mm":[3,"est"],"header_len_mm":[150,"est"]},"materials":"stainless steel, reverse-cone (classic megaphone-like) shape","weightKg":1.7,"dB":{"value":null,"method":"not published"},"sound":"Retro reverse-cone look; louder, hollower tone.","urls":["https://delkevic.co.uk/honda-xr650l-1993-2023-delkevic-reverse-cone-stainless-exhaust-silencer/"],"sim":{"dB":8,"open":0.85,"bark":0.9,"crackle":0.5}},
      {"id":"xr650l-akrapovic-style-virtual","brand":"Akrapovic-style (VIRTUAL)","model":"Titanium slip-on, carbon end cap (NOT a real product for this bike)","type":"slip-on (virtual)","fits":"none (no Akrapovic exists for XR650L)","status":"virtual","confidence":"low","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":400,"canister_od_mm":125,"outlet_mm":45,"core":"straight-through","packing":"fiberglass"},"notes":{"canister_len_mm":[20,"est"],"canister_od_mm":[20,"est"],"outlet_mm":[5,"est"],"header_od_mm":[3,"est"],"header_len_mm":[150,"est"]},"materials":"titanium sleeve, carbon end cap, stainless link pipe (as Akrapovic Slip-On Line)","weightKg":1.8,"dB":{"value":95,"method":"EST for sim (typical road-homologated Akrapovic slip-on with dB-killer ~ stock+3..5 dB)"},"sound":"Sim-only \"what an Akrapovic would sound like\": deep, crisp, refined - less rasp than disc mufflers, more bass than stock.","urls":["https://ktmdirect.co.uk/products/akrapovic-slip-on-exhaust-a60605979001","https://www.revzilla.com/motorcycle/akrapovic-slip-on-exhausts-suzuki-dr-z4s-sm-sm-plus-2025-2026"],"sim":{"dB":6,"open":0.8,"bark":0.85,"crackle":0.45}},
    ],
    intake: [
      {"id":"xr650l-intake-stock","name":"Stock airbox, lid + snorkel fitted","sound":"reference: intake honk well muffled; mostly exhaust heard from the saddle","sim":{"honk_scale":1,"hiss_scale":1,"airboxHz_scale":1},"jetting":"stock"},
      {"id":"xr650l-intake-snorkel-out","name":"Airbox snorkel / inlet restrictor removed, lid on","sound":"noticeably more induction honk/roar at part- to full-throttle; owners compare it to a car cold-air intake. Little change at idle.","sim":{"honk_scale":1.6,"hiss_scale":1.3,"airboxHz_scale":1.08},"jetting":"usually richer main/pilot needed; lean surge reported without"},
      {"id":"xr650l-intake-lid-off","name":"Airbox lid removed / holed, snorkel out","sound":"loud gulping intake bark on throttle openings, audible carb hiss and slide/air rush; becomes a large part of what the rider hears","sim":{"honk_scale":2.2,"hiss_scale":1.8,"airboxHz_scale":1.15},"jetting":"rejet required; water/dust ingress risk"},
      {"id":"xr650l-intake-pod","name":"Pod (cone) filter on the carb, airbox removed","sound":"no airbox Helmholtz resonance any more: induction noise becomes a raw, broadband snarl + strong hiss; loses the hollow \"honk\"","sim":{"honk_scale":0.6,"hiss_scale":2.5,"airboxHz_scale":1.6,"note":"airbox resonance largely disappears; boost broadband induction noise"},"jetting":"large rejet, often poor low-speed running"},
      {"id":"xr650l-intake-3x3","name":"\"3x3 mod\": cut ~3 x 3 in hole in airbox top (under seat) + remove snorkel, rejet (larger main, e.g. from #152) ","sound":"intake honk becomes clearly audible from the saddle; deeper induction \"whoomp\" on throttle","sim":{"honk_scale":1.9,"hiss_scale":1.5,"airboxHz_scale":1.12},"jetting":"rejet needed - owners: \"will hardly run\" if snorkel out without rejet"},
    ],
    notFound: ["Hindle, Arrow, Remus, Sebring, Devil, Giannelli, Staintune, Black Widow, Wings, Scorpion, GPR","Two Brothers M-7"],
  },
  nx650: {
    stock: {"id":"nx650-stock","brand":"OEM","model":"Stock system","type":"stock","status":"oem","layout":"2-into-2, twin silencers LEFT + RIGHT","ports":2,"geometry":{"header_od_mm":35,"header_len_mm":900,"canister_len_mm":400,"canister_od_mm":100,"outlet_mm":25,"core":"baffled","packing":"fiberglass","header_len_B_mm":1050,"muffler_volume_l_each":2.6,"silencers":2},"notes":{"header_od_mm":[4,"est"],"header_len_mm":[150,"est"],"header_len_B_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[6,"est"],"muffler_volume_l_each":[1,"derived"]},"materials":"chromed/black steel pipes, black steel silencers with chrome end caps","weightKg":5.5,"sparkArrestor":false,"sound":"Two pipes = two pulse paths of different length: a softer, richer, slightly \"doubled\" thump than the XR650L, stereo L/R at the rear.","description":"RFVC twin exhaust ports -> TWO separate header pipes, PIPE A 18320-MN9-000 and PIPE B 18321-MN9-000 (2-into-2), with heat protector 18325 -> TWO short upswept silencers: RIGHT 18310 and LEFT 18410, each with muffler protector 18355 (qty 2), high under the seat. Same system for all RD02 (1988-94); RD08 (1995/96-2002) is different.","confidence":"medium","dB":{"value":null,"method":"EU drive-by limit era 86/82 dB(A); stationary value not found"},"variants":[],"sources":["research/nx650/parts-catalogue_1988J_england.md F__2000","research/nx650/MODELING-SHEET.md"]},
    options: [
      {"id":"nx650-arrow-paris-dakar","brand":"Arrow","model":"Paris-Dakar Replica silencer 72602PD (homologated OM9)","type":"slip-on","fits":"Honda NX650 Dominator 1987-1993 (separate part for 1994-95)","status":"current","confidence":"high","geometry":{"header_od_mm":35,"header_len_mm":900,"canister_len_mm":450,"canister_od_mm":110,"outlet_mm":40,"core":"straight-through","packing":"fiberglass"},"notes":{"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[15,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"aluminium/stainless","weightKg":null,"dB":{"value":null,"method":"EU homologated (OM9); dB-killer: NO"},"sound":"Rally-replica can. Whether 72602PD is a pair or a single replacing both stock cans is not stated - check Arrow diagram.","urls":["https://kglracing.com/shop/exhausts_by_brand/arrow_2023/honda/arrow_for_honda_nx_650_dominator_1987-1993_paris-dakar_replica_silencer_homologated"],"sim":{"dB":3,"open":0.7,"bark":0.75,"crackle":0.4}},
      {"id":"nx650-gpr-midline-2in1","brand":"GPR","model":"Homologated mid-line 2-in-1 RHS (Furore Nero / Poppy / Ghisa / Satinox / Trioval) H.154","type":"mid system (2-into-1 conversion)","fits":"Honda NX650 Dominator 1988-2001","status":"current","confidence":"high","geometry":{"header_od_mm":35,"header_len_mm":900,"canister_len_mm":350,"canister_od_mm":120,"outlet_mm":45,"core":"straight-through","packing":"fiberglass","silencers":1},"notes":{"canister_len_mm":[0,"maker"],"canister_od_mm":[0,"maker"],"outlet_mm":[8,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"Furore: black aluminium + Avional caps; Satinox: 304 stainless","weightKg":null,"dB":{"value":null,"method":"EU homologated with dB-killer"},"sound":"Converts the twin system to ONE right-side can: the twin-pipe stereo character merges into a single, punchier bark.","urls":["https://kglracing.com/shop/exhausts_by_brand/gpr_2022/moto/honda/gpr_for_honda_dominator_nx_650_1988_01_homologated_mid-line_furore_nero"],"sim":{"dB":4,"open":0.75,"bark":0.85,"crackle":0.45}},
      {"id":"nx650-gpr-collettore","brand":"GPR","model":"Racing header (collettore) CO.H.154.DEC","type":"header","fits":"Honda NX650 Dominator 1988-2001","status":"current","confidence":"high","geometry":{"header_od_mm":38,"header_len_mm":900,"canister_len_mm":null,"canister_od_mm":null,"outlet_mm":null,"core":null,"packing":null},"notes":{"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"304 satin stainless, TIG","weightKg":null,"dB":{"value":null,"method":"racing"},"sound":"\"fits both original silencers and GPR pipes\".","urls":["https://kglracing.com/shop/exhausts_by_brand/gpr_2022/moto/honda/gpr_for_honda_dominator_nx_650_1988_01_racing_collettore"],"sim":{"dB":1,"open":null,"bark":0.6,"crackle":null}},
      {"id":"nx650-marving-amacal","brand":"Marving","model":"Amacal silencers H/AAA/401/BC (chrome + aluminium)","type":"slip-on (pair assumed)","fits":"Honda NX650 Dominator (RD02; separate \"95\" part for later)","status":"current","confidence":"medium","geometry":{"header_od_mm":35,"header_len_mm":900,"canister_len_mm":400,"canister_od_mm":100,"outlet_mm":35,"core":"baffled","packing":"fiberglass","silencers":2},"notes":{"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[15,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"chromed steel + aluminium sleeves","weightKg":null,"dB":{"value":null,"method":"homologated"},"sound":"Period Italian replacement pair; slightly freer than stock.","urls":["https://kglracing.com/shop/exhausts_by_brand/marving/honda/marving_silencers_honda_nx_650_dominator_amacal_100_chromium_aluminium"],"sim":{"dB":2,"open":0.55,"bark":0.6,"crackle":0.3}},
      {"id":"nx650-dominator-gp1","brand":"Dominator Exhaust (PL)","model":"GP1 slip-on with dB-killer medium, RD02 1988-1994","type":"slip-on","fits":"Honda NX650 RD02 1988-1994","status":"current","confidence":"low","geometry":{"header_od_mm":35,"header_len_mm":900,"canister_len_mm":null,"canister_od_mm":null,"outlet_mm":null,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"stainless (typical for brand)","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Budget aftermarket; twin or single not confirmed (page rate-limited).","urls":["https://msliders.com/products/honda-nx-650-dominator-rd02-1988-1994-exhaust-silencer-muffler-gp1-db-killer-medium","https://dominator.pl/en_US/c/NX-650-DOMINATOR-RD02-1988-1994/317"],"sim":null},
      {"id":"nx650-delkevic-twin","brand":"Delkevic","model":"Twin silencer system (historic listing)","type":"slip-on (pair)","fits":"RD02 (historic); current kits RD08 only","status":"historic","confidence":"low","geometry":{"header_od_mm":35,"header_len_mm":900,"canister_len_mm":350,"canister_od_mm":100,"outlet_mm":51,"core":"straight-through","packing":"fiberglass","silencers":2},"notes":{"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[5,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"stainless","weightKg":null,"dB":{"value":97,"method":"seller rating \"96-98 dB\" (method not stated)"},"sound":"Owner found it too loud. Current Delkevic site lists only NX650 1995-2002 (single can, 51 mm inlet, \"LOUD even with the DB killer\").","urls":["https://www.horizonsunlimited.com/hubb/honda-tech/nx650-dominator-exhaust-102682","https://delkevic.co.uk/honda-nx650-dominator-1995-2002-200mm-round-stainless-silencer-exhaust-kit/"],"sim":{"dB":8,"open":0.85,"bark":0.9,"crackle":0.55}},
      {"id":"nx650-xr650l-2into1-conversion","brand":"DIY (Honda XR650L/SLR650 header)","model":"XR650L 2-into-1 header + single silencer conversion","type":"full system (conversion)","fits":"NX650 (forum report)","status":"DIY","confidence":"low","geometry":{"header_od_mm":30,"header_len_mm":1050,"canister_len_mm":450,"canister_od_mm":110,"outlet_mm":38,"core":"straight-through","packing":"fiberglass","silencers":1},"notes":{"header_od_mm":[3,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"steel/stainless","weightKg":null,"dB":{"value":null,"method":"depends on can"},"sound":"HUBB: headers off SLR650/FMX650/XR600/XR650L fit (same engine family); opens up the whole XR650L slip-on catalogue.","urls":["https://www.horizonsunlimited.com/hubb/honda-tech/nx650-dominator-exhaust-102682"],"sim":{"dB":5,"open":0.8,"bark":0.85,"crackle":0.45}},
      {"id":"nx650-akrapovic-style-virtual","brand":"Akrapovic-style (VIRTUAL)","model":"Twin titanium slip-ons, carbon end caps (NOT a real product)","type":"slip-on (virtual pair)","fits":"none (no Akrapovic exists for NX650)","status":"virtual","confidence":"low","geometry":{"header_od_mm":35,"header_len_mm":900,"canister_len_mm":330,"canister_od_mm":110,"outlet_mm":40,"core":"straight-through","packing":"fiberglass","silencers":2},"notes":{"canister_len_mm":[40,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[5,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"titanium, carbon end caps","weightKg":2.6,"dB":{"value":null,"method":"virtual"},"sound":"Sim-only: keeps the twin-pipe stereo character with a crisper, deeper Akrapovic-type tone.","urls":[],"sim":{"dB":5,"open":0.8,"bark":0.8,"crackle":0.45}},
      {"id":"nx650-supertrapp-4in-universal","brand":"SuperTrapp","model":"4\" Aluminum Racing Series universal disc muffler (1.75\" core, part 412-17500)","type":"slip-on (universal, needs custom link pipe)","fits":"universal (any of the five bikes with a fabricated link pipe)","status":"current (2012 catalogue)","confidence":"medium","geometry":{"header_od_mm":35,"header_len_mm":900,"canister_len_mm":330,"canister_od_mm":101.6,"outlet_mm":null,"core":"disc-stack","packing":"fiberglass","discs_default":8,"discs_min":4,"discs_max":22},"notes":{"canister_od_mm":[0,"maker"],"canister_len_mm":[60,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"],"discs":[0,"maker"]},"materials":"brushed aluminium canister, stainless discs (304)","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Classic 80s/90s thumper \"SuperTrapp bark\": raspy, crackly, very open at 12+ discs; tame and torquey at 4-6 discs. Discs ARE the spark arrestor.","urls":["http://www.vleonline.com/Counter%20PDF/CAT_39/EXHAUST/SUPERTRAPP_DIRT_EXHAUST_39_WEB.pdf"],"sim":{"dB":6,"open":0.8,"bark":0.9,"crackle":0.6}},
    ],
    intake: [
      {"id":"nx650-intake-stock","name":"Stock airbox, lid + snorkel fitted","sound":"reference: intake honk well muffled; mostly exhaust heard from the saddle","sim":{"honk_scale":1,"hiss_scale":1,"airboxHz_scale":1},"jetting":"stock"},
      {"id":"nx650-intake-snorkel-out","name":"Airbox snorkel / inlet restrictor removed, lid on","sound":"noticeably more induction honk/roar at part- to full-throttle; owners compare it to a car cold-air intake. Little change at idle.","sim":{"honk_scale":1.6,"hiss_scale":1.3,"airboxHz_scale":1.08},"jetting":"usually richer main/pilot needed; lean surge reported without"},
      {"id":"nx650-intake-lid-off","name":"Airbox lid removed / holed, snorkel out","sound":"loud gulping intake bark on throttle openings, audible carb hiss and slide/air rush; becomes a large part of what the rider hears","sim":{"honk_scale":2.2,"hiss_scale":1.8,"airboxHz_scale":1.15},"jetting":"rejet required; water/dust ingress risk"},
      {"id":"nx650-intake-pod","name":"Pod (cone) filter on the carb, airbox removed","sound":"no airbox Helmholtz resonance any more: induction noise becomes a raw, broadband snarl + strong hiss; loses the hollow \"honk\"","sim":{"honk_scale":0.6,"hiss_scale":2.5,"airboxHz_scale":1.6,"note":"airbox resonance largely disappears; boost broadband induction noise"},"jetting":"large rejet, often poor low-speed running"},
      {"id":"nx650-intake-snorkel-out","name":"Snorkel removal (HUBB \"NX650 snorkel removal - good idea?\")","sound":"more induction noise; rejet advised","sim":{"honk_scale":1.5,"hiss_scale":1.25,"airboxHz_scale":1.06},"jetting":"rejet"},
    ],
    notFound: ["Devil","Sebring, Remus, Laser","Leo Vince","FMF, Yoshimura, Pro Circuit, Big Gun, DG, White Brothers, Two Brothers, Staintune, Hindle, Black Widow, Wings, Scorpion, Giannelli, Akrapovic"],
  },
  xt600: {
    stock: {"id":"xt600-stock","brand":"OEM","model":"Stock system","type":"stock","status":"oem","layout":"2-into-1, single silencer RIGHT","ports":2,"geometry":{"header_od_mm":38,"header_len_mm":1100,"canister_len_mm":520,"canister_od_mm":115,"outlet_mm":25,"core":"baffled","packing":"fiberglass","link_od_mm":45,"muffler_volume_l":5},"notes":{"header_od_mm":[4,"est"],"link_od_mm":[3,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[6,"est"],"muffler_volume_l":[1.5,"derived"]},"materials":"chromed/steel header, aluminium/silver-finish steel silencer with black end cap","weightKg":5,"sparkArrestor":false,"sound":"Classic 80s Yamaha 4-valve thump: hollow, slightly honky, more open than the Hondas, with loud valve tick and fin ring.","description":"Twin exhaust ports (2 port gaskets 5Y1-14613, 4 x M6 flange nuts) -> single header assembly 43F-14611 with two downpipes looping forward/down and merging (2-into-1) -> pipe back along the RIGHT side -> silencer 2KF-14711 high on the right under the side cover, heat shields 34K-14628 / 34L-14728, outlet (tail) pipe 2KF-14752.","confidence":"medium","dB":{"value":null,"method":"EU homologation 78/1015/EEC drive-by limit 86 dB(A) (>500 cc) / 82 dB(A) from ~1988-89; stationary value in papers (U.1) not found; \"usually below 95 dB(A)\" (motorradundreisen)"},"variants":[],"sources":["research/xt600/parts.json (EUR 2KF catalogue)","research/xt600/MODELING-SHEET.md","https://www.horizonsunlimited.com/hubb/yamaha-tech/exhaust-muffler-inlet-pipe-diameter-48416-print"]},
    options: [
      {"id":"xt600-gpr","brand":"GPR","model":"Homologated slip-on Y.58 (Furore Nero / Satinox / Trioval)","type":"slip-on","fits":"Yamaha XT600 E/K 1985-2002 (as listed - 2KF fit to be confirmed by dealer)","status":"current","confidence":"high","geometry":{"header_od_mm":38,"header_len_mm":1100,"canister_len_mm":400,"canister_od_mm":120,"outlet_mm":45,"core":"straight-through","packing":"fiberglass","canister_minor_mm":90},"notes":{"canister_len_mm":[0,"maker"],"canister_od_mm":[0,"maker"],"canister_minor_mm":[0,"maker"],"outlet_mm":[8,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"Furore: black aluminium + CNC Avional caps; Satinox: brushed 304 stainless; Trioval: stainless","weightKg":null,"dB":{"value":null,"method":"EU homologated with removable dB-killer"},"sound":"Fuller, deeper road-legal tone; loud with dB-killer out.","urls":["https://kglracing.com/shop/exhausts_by_brand/gpr_2022/moto/yamaha/gpr_for_yamaha_xt_600_-e-k_1985_02_homologated_slip-on_furore_nero"],"sim":{"dB":4,"open":0.7,"bark":0.8,"crackle":0.4}},
      {"id":"xt600-gpr-collettore","brand":"GPR","model":"Racing header (collettore) CO.Y.58.DEC","type":"header","fits":"Yamaha XT600 E/K 1985-2002","status":"current","confidence":"high","geometry":{"header_od_mm":40,"header_len_mm":1100,"canister_len_mm":null,"canister_od_mm":null,"outlet_mm":null,"core":null,"packing":null},"notes":{"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"304 stainless","weightKg":null,"dB":{"value":null,"method":"racing (not homologated)"},"sound":"Header only, racing use.","urls":["https://kglracing.com/shop/exhausts_by_brand/gpr_2022/moto/yamaha/gpr_for_yamaha_xt_600_-e-k_1985_02_racing_decat_system_collettore"],"sim":{"dB":1,"open":null,"bark":0.7,"crackle":null}},
      {"id":"xt600-marving-amacal","brand":"Marving","model":"Amacal silencer Y/AAA/34/BC (chrome + aluminium), XT600/Tenere 84-88","type":"slip-on","fits":"Yamaha XT600 / Tenere 1984-88 (2KF fit unverified)","status":"current","confidence":"medium","geometry":{"header_od_mm":38,"header_len_mm":1100,"canister_len_mm":450,"canister_od_mm":110,"outlet_mm":40,"core":"baffled","packing":"fiberglass"},"notes":{"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[15,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"chromed steel + aluminium sleeve","weightKg":null,"dB":{"value":null,"method":"homologated (Italy/EU)"},"sound":"Period-correct 80s Italian can; fuller than stock.","urls":["https://kglracing.com/shop/exhausts_by_brand/marving/yamaha/marving_silencer_yamaha_xt_600_tenere_84_88_amacal_100_chromium_aluminium"],"sim":{"dB":3,"open":0.6,"bark":0.7,"crackle":0.35}},
      {"id":"xt600-sebring-enduro","brand":"Sebring","model":"Enduro / Enduro G (gold) silencer, ABE variant 29043","type":"slip-on","fits":"XT600 43F/2KF (forum)","status":"discontinued (used market)","confidence":"low","geometry":{"header_od_mm":38,"header_len_mm":1100,"canister_len_mm":480,"canister_od_mm":120,"outlet_mm":40,"core":"baffled","packing":"fiberglass"},"notes":{"canister_len_mm":[60,"est"],"canister_od_mm":[20,"est"],"outlet_mm":[60,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"gold-anodised aluminium body (Enduro G), steel internals","weightKg":null,"dB":{"value":null,"method":"German ABE (road-legal) for 29043 only"},"sound":"Period German favourite; one 43F owner found it \"too loud with the original insert\". Larger resonance chamber can touch the front disc on 2KF if jumped.","urls":["https://xt-foren.de/xt-phpbb/viewtopic.php?t=156373","https://www.xt-foren.de/xt-phpbb/viewtopic.php?t=109514"],"sim":{"dB":5,"open":0.75,"bark":0.85,"crackle":0.45}},
      {"id":"xt600-devil-header","brand":"Devil","model":"Stainless header for XT600","type":"header","fits":"XT600 (43F/2KF per forum)","status":"discontinued (used market)","confidence":"low","geometry":{"header_od_mm":40,"header_len_mm":1100,"canister_len_mm":null,"canister_od_mm":null,"outlet_mm":null,"core":null,"packing":null},"notes":{"header_od_mm":[5,"est"],"header_len_mm":[150,"est"]},"materials":"stainless steel","weightKg":null,"dB":{"value":null,"method":"n/a"},"sound":"Forum: fitted without length problems; a can mount needed moving on a 43F.","urls":["https://www.kleinanzeigen.de/s-anzeige/xt600-sebring-auspuff-und-devil-kruemmer/3084146369-306-7526","https://forum.motorang.com/viewtopic.php?f=3&t=17913"],"sim":{"dB":1,"open":null,"bark":0.7,"crackle":null}},
      {"id":"xt600-laser","brand":"Laser","model":"Laser end silencer (period)","type":"slip-on","fits":"XT600 2KF (forum)","status":"discontinued","confidence":"low","geometry":{"header_od_mm":38,"header_len_mm":1100,"canister_len_mm":null,"canister_od_mm":null,"outlet_mm":null,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"unknown","weightKg":null,"dB":{"value":null,"method":"unknown"},"sound":"xt-foren: \"Den Laser Endtopf gibt es nirgends mehr zu kaufen\".","urls":["https://www.xt-foren.de/xt-phpbb/viewtopic.php?t=113743"],"sim":null},
      {"id":"xt600-leovince","brand":"LeoVince","model":"Leo Vince silencer for TT600 (fitted to 2KF)","type":"slip-on","fits":"TT600 part adapted to 2KF","status":"needs modification","confidence":"low","geometry":{"header_od_mm":38,"header_len_mm":1100,"canister_len_mm":null,"canister_od_mm":null,"outlet_mm":null,"core":null,"packing":null},"notes":{"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"unknown","weightKg":null,"dB":{"value":null,"method":"unknown"},"sound":"Forum: link pipe did not fit, needs rework + individual approval (Einzelabnahme).","urls":["https://www.xt-foren.de/xt-phpbb/viewtopic.php?t=113743"],"sim":null},
      {"id":"xt600-remus-typ80","brand":"Remus","model":"Typ 80 silencer (listing for XT600)","type":"slip-on","fits":"XT600 (variant unknown)","status":"used market","confidence":"low","geometry":{"header_od_mm":38,"header_len_mm":1100,"canister_len_mm":null,"canister_od_mm":null,"outlet_mm":null,"core":null,"packing":null},"notes":{"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"unknown","weightKg":null,"dB":{"value":null,"method":"unknown"},"sound":"Existence only; 2KF fit unverified.","urls":["https://www.kleinanzeigen.de/s-xt-600-auspuff/k0"],"sim":null},
      {"id":"xt600-arrow-paris-dakar","brand":"Arrow","model":"Paris-Dakar Replica silencer (XT600 Tenere 1986-92 / XT600E 1990-94 versions)","type":"slip-on","fits":"XT600 Tenere 86-92, XT600E 90-94 (not 2KF)","status":"current (other variants)","confidence":"medium","geometry":{"header_od_mm":38,"header_len_mm":1100,"canister_len_mm":450,"canister_od_mm":110,"outlet_mm":40,"core":"straight-through","packing":"fiberglass"},"notes":{"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[15,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"aluminium/steel","weightKg":null,"dB":{"value":null,"method":"unknown"},"sound":"Rally-replica look; listed for Tenere/XT600E, NOT for 2KF - shown for completeness.","urls":["https://kglracing.com/shop/exaust/motorbike_exhausts/yamaha/xt_600"],"sim":null},
      {"id":"xt600-delkevic","brand":"Delkevic","model":"Silencer kits (350/450 mm stainless/carbon, 343 X-oval Ti)","type":"slip-on","fits":"XT600E 1990-2005 (not 2KF)","status":"current (other variant)","confidence":"high","geometry":{"header_od_mm":38,"header_len_mm":1100,"canister_len_mm":350,"canister_od_mm":120,"outlet_mm":51,"core":"straight-through","packing":"fiberglass"},"notes":{"canister_len_mm":[0,"maker"],"canister_od_mm":[15,"est"],"outlet_mm":[5,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"stainless / carbon / titanium","weightKg":null,"dB":{"value":null,"method":"BSAU (UK) versions exist"},"sound":"Listed for XT600E 1990-2005 only - NOT 2KF.","urls":["https://delkevic.co.uk/yamaha-xt600e-1990-2005-343mm-x-oval-titanium-exhaust-silencer-can-kit/"],"sim":null},
      {"id":"xt600-akrapovic-style-virtual","brand":"Akrapovic-style (VIRTUAL)","model":"Titanium slip-on, carbon end cap (NOT a real product for this bike)","type":"slip-on (virtual)","fits":"none (no Akrapovic exists for XT600 2KF)","status":"virtual","confidence":"low","geometry":{"header_od_mm":38,"header_len_mm":1100,"canister_len_mm":400,"canister_od_mm":125,"outlet_mm":45,"core":"straight-through","packing":"fiberglass"},"notes":{"canister_len_mm":[40,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[5,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"titanium sleeve, carbon end cap","weightKg":1.8,"dB":{"value":null,"method":"virtual"},"sound":"Sim-only.","urls":[],"sim":{"dB":5,"open":0.8,"bark":0.85,"crackle":0.45}},
      {"id":"xt600-supertrapp-4in-universal","brand":"SuperTrapp","model":"4\" Aluminum Racing Series universal disc muffler (1.75\" core, part 412-17500)","type":"slip-on (universal, needs custom link pipe)","fits":"universal (any of the five bikes with a fabricated link pipe)","status":"current (2012 catalogue)","confidence":"medium","geometry":{"header_od_mm":38,"header_len_mm":1100,"canister_len_mm":330,"canister_od_mm":101.6,"outlet_mm":null,"core":"disc-stack","packing":"fiberglass","discs_default":8,"discs_min":4,"discs_max":22},"notes":{"canister_od_mm":[0,"maker"],"canister_len_mm":[60,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"],"discs":[0,"maker"]},"materials":"brushed aluminium canister, stainless discs (304)","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Classic 80s/90s thumper \"SuperTrapp bark\": raspy, crackly, very open at 12+ discs; tame and torquey at 4-6 discs. Discs ARE the spark arrestor.","urls":["http://www.vleonline.com/Counter%20PDF/CAT_39/EXHAUST/SUPERTRAPP_DIRT_EXHAUST_39_WEB.pdf"],"sim":{"dB":6,"open":0.8,"bark":0.9,"crackle":0.6}},
    ],
    intake: [
      {"id":"xt600-intake-stock","name":"Stock airbox, lid + snorkel fitted","sound":"reference: intake honk well muffled; mostly exhaust heard from the saddle","sim":{"honk_scale":1,"hiss_scale":1,"airboxHz_scale":1},"jetting":"stock"},
      {"id":"xt600-intake-snorkel-out","name":"Airbox snorkel / inlet restrictor removed, lid on","sound":"noticeably more induction honk/roar at part- to full-throttle; owners compare it to a car cold-air intake. Little change at idle.","sim":{"honk_scale":1.6,"hiss_scale":1.3,"airboxHz_scale":1.08},"jetting":"usually richer main/pilot needed; lean surge reported without"},
      {"id":"xt600-intake-lid-off","name":"Airbox lid removed / holed, snorkel out","sound":"loud gulping intake bark on throttle openings, audible carb hiss and slide/air rush; becomes a large part of what the rider hears","sim":{"honk_scale":2.2,"hiss_scale":1.8,"airboxHz_scale":1.15},"jetting":"rejet required; water/dust ingress risk"},
      {"id":"xt600-intake-pod","name":"Pod (cone) filter on the carb, airbox removed","sound":"no airbox Helmholtz resonance any more: induction noise becomes a raw, broadband snarl + strong hiss; loses the hollow \"honk\"","sim":{"honk_scale":0.6,"hiss_scale":2.5,"airboxHz_scale":1.6,"note":"airbox resonance largely disappears; boost broadband induction noise"},"jetting":"large rejet, often poor low-speed running"},
      {"id":"xt600-intake-duct-out","name":"Remove airbox inlet DUCT 34L-14437 (2KF 1987-88 part, deleted for 1989)","sound":"more honk from the twin-choke Teikei Y27PV intake; deeper \"whoomp\" when the secondary opens","sim":{"honk_scale":1.6,"hiss_scale":1.3,"airboxHz_scale":1.08},"jetting":"richer main advisable"},
    ],
    notFound: ["Giannelli","FMF, Yoshimura, Pro Circuit, Big Gun, DG, White Brothers, Two Brothers, Staintune, Hindle, Black Widow, Wings, Scorpion"],
  },
  dr650se: {
    stock: {"id":"dr650se-stock","brand":"OEM","model":"Stock system","type":"stock","status":"oem","layout":"single port, single silencer RIGHT","ports":1,"geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":560,"canister_od_mm":130,"outlet_mm":25,"core":"baffled","packing":"fiberglass","muffler_volume_l":6,"midjoint_id_mm":51},"notes":{"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[6,"est"],"muffler_volume_l":[2,"est"],"midjoint_id_mm":[3,"est"]},"materials":"steel head pipe (heat-tinted), steel oval silencer with aluminium-look cover","weightKg":4.6,"sparkArrestor":true,"sound":"Quiet, smooth, muted thud - the most muffled of the five; oil-cooled engine is also mechanically quiet.","description":"Single exhaust port -> 2-piece stainless/steel head pipe (1.5 in OD) in front of the crankcase, back along the RIGHT side -> mid-pipe joint -> long oval silencer with black end cap and spark arrester, upswept along the right subframe. Very muffled.","confidence":"medium","dB":{"value":80,"method":"US EPA street drive-by limit (regulatory, not measured); ProCycle notes LeoVince X3 (84 dB J1287) is \"a bit louder than stock\" -> stock ~80-83 dB J1287"},"variants":[],"sources":["https://procycle.us/model/suzuki/dr650/exhaust","https://delkevic.co.uk/suzuki-dr650se-1996-2023-full-exhaust-350mm-round-stainless-silencer-gl10/"]},
    options: [
      {"id":"dr650-fmf-q4","brand":"FMF","model":"Q4 slip-on","type":"slip-on","fits":"Suzuki DR650 1996-2027","status":"current","confidence":"high","geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":450,"canister_od_mm":110,"outlet_mm":38,"core":"baffled","packing":"fiberglass"},"notes":{"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aircraft-grade aluminium, stainless mid-pipe + end cap; removable spark arrestor + quiet insert","weightKg":2.77,"dB":{"value":96,"method":"maker \"max 96 dB (most models below 93 dB)\"; SAE J1287 stationary (0.5 m / 20 in, 45 deg from outlet, half of rpm at peak power) - US off-road convention; maker did not state method explicitly"},"sound":"Quiet performance - deeper, fuller than stock without drone.","urls":["https://procycle.us/product/229"],"sim":{"dB":6,"open":0.55,"bark":0.6,"crackle":0.3}},
      {"id":"dr650-fmf-q4-powerbomb","brand":"FMF","model":"Q4 + PowerBomb header full system","type":"full system","fits":"Suzuki DR650 1996-2027","status":"current","confidence":"high","geometry":{"header_od_mm":41,"header_len_mm":1000,"canister_len_mm":450,"canister_od_mm":110,"outlet_mm":38,"core":"baffled","packing":"fiberglass","bomb_chamber":true},"notes":{"header_od_mm":[3,"est"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"stainless header with expansion chamber, aluminium Q4","weightKg":null,"dB":{"value":96,"method":"maker Q4 rating"},"sound":"Popular owner combo (\"Q4 + Powerbomb\"); smooth, deeper, more mid.","urls":["https://procycle.us/product/226","https://procycle.us/product/218"],"sim":{"dB":6,"open":0.6,"bark":0.7,"crackle":0.3}},
      {"id":"dr650-fmf-powercore4","brand":"FMF","model":"PowerCore 4 slip-on","type":"slip-on","fits":"Suzuki DR650 1996-2027","status":"current","confidence":"high","geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":430,"canister_od_mm":105,"outlet_mm":42,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aluminium, stainless end cap, USFS spark arrester","weightKg":2.2,"dB":{"value":99,"method":"retailer \"approximately 99 dB stock or about 94 dB with optional Quiet Insert\""},"sound":"Louder than Q4, open bark.","urls":["https://procycle.us/product/2894"],"sim":{"dB":10,"open":0.85,"bark":0.9,"crackle":0.55}},
      {"id":"dr650-leovince-x3-enduro","brand":"LeoVince","model":"X3 Enduro slip-on","type":"slip-on","fits":"Suzuki DR650 1996-2027","status":"current","confidence":"high","geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":400,"canister_od_mm":110,"outlet_mm":38,"core":"reverse-flow","packing":"none"},"notes":{"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aluminium outer shell, TIG-welded stainless internals; \"no repacking required\" (semi-direct chamber design)","weightKg":3.86,"dB":{"value":84,"method":"MEASURED by ProCycle in-house, USFS / SAE J1287 procedure"},"sound":"\"Quiet too\": a bit louder than stock but far quieter than other aftermarket cans; mellow chambered tone.","urls":["https://procycle.us/product/234","https://leovince.com/en-us/product/1821-1750-x3-suzuki-dr-650-se-1996-2024"],"sim":{"dB":2,"open":0.45,"bark":0.5,"crackle":0.2}},
      {"id":"dr650-leovince-x3evo","brand":"LeoVince","model":"X3 EVO slip-on (also LV-X EVO)","type":"slip-on","fits":"Suzuki DR650 1996-2027","status":"current","confidence":"high","geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":400,"canister_od_mm":110,"outlet_mm":40,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"AISI 304 stainless body, carbon end cap","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"\"Direct interior ... deep sound\".","urls":["https://procycle.us/product/3078"],"sim":{"dB":7,"open":0.8,"bark":0.85,"crackle":0.45}},
      {"id":"dr650-dg-v2","brand":"DG Performance","model":"V2 slip-on","type":"slip-on","fits":"Suzuki DR650 1996-2027","status":"current","confidence":"high","geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":400,"canister_od_mm":105,"outlet_mm":38,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aluminium body, stainless inlet","weightKg":2.49,"dB":{"value":98,"method":"retailer \"approximately 98 dB\""},"sound":"Loud and open.","urls":["https://procycle.us/product/1166"],"sim":{"dB":11,"open":0.9,"bark":1,"crackle":0.6}},
      {"id":"dr650-dg-rst","brand":"DG Performance","model":"RST slip-on","type":"slip-on","fits":"Suzuki DR650 1996-2027","status":"current","confidence":"high","geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":450,"canister_od_mm":110,"outlet_mm":32,"core":"baffled","packing":"fiberglass"},"notes":{"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aluminium end cap, stainless mid-pipe","weightKg":3.49,"dB":{"value":84,"method":"retailer \"Just 84 dB @ 3200 RPM\" - stationary, distance not stated"},"sound":"Dual-sport quiet; mellow.","urls":["https://procycle.us/product/232"],"sim":{"dB":2,"open":0.45,"bark":0.5,"crackle":0.2}},
      {"id":"dr650-yoshimura-rs2","brand":"Yoshimura","model":"RS-2 stainless slip-on 116502C350","type":"slip-on","fits":"Suzuki DR650 1996-2026","status":"current","confidence":"high","geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":420,"canister_od_mm":115,"outlet_mm":38,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"stainless sleeve (aluminium muffler version also listed), stainless cone end cap + tail pipe, USFS arrester","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Deeper than stock, adds low/mid; still civil.","urls":["https://procycle.us/product/222","https://www.yoshimura-rd.com/products/suzuki-dr650-exhaust-system-116502c350","https://www.mxstore.com.au/p/Yoshimura-Suzuki-DR650-1996-21-RS-2-Stainless-Slip/YO-116502C350"],"sim":{"dB":5,"open":0.65,"bark":0.7,"crackle":0.35}},
      {"id":"dr650-twobrothers-s1r","brand":"Two Brothers Racing","model":"S1R slip-on (aluminium, black or carbon variants)","type":"slip-on","fits":"Suzuki DR650 1998-2015+","status":"current","confidence":"medium","geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":400,"canister_od_mm":110,"outlet_mm":45,"core":"straight-through","packing":"fiberglass"},"notes":{"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"],"canister_len_mm":[60,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[8,"est"]},"materials":"aluminium (black) or carbon sleeve, stainless","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Sporty, open; maker dyno sheet +2.24 hp.","urls":["https://www.revzilla.com/assets/0001/0740/two_brothers_s1_r_slip_on_exhaust_suzuki_dr650.pdf","https://twobros.com/products/suzuki-dr650-s1r-exhaust-two-brothers-racing"],"sim":{"dB":8,"open":0.85,"bark":0.9,"crackle":0.5}},
      {"id":"dr650-procycle-proflow","brand":"ProCycle","model":"SS Pro-Flow 2-piece header 1.75 in","type":"header","fits":"Suzuki DR650 1996-2027","status":"current","confidence":"high","geometry":{"header_od_mm":44.45,"header_len_mm":1000,"canister_len_mm":null,"canister_od_mm":null,"outlet_mm":null,"core":null,"packing":null},"notes":{"header_od_mm":[0,"maker"],"header_len_mm":[150,"est"]},"materials":"18-gauge stainless, CNC mandrel bent","weightKg":null,"dB":{"value":null,"method":"n/a"},"sound":"Header only: freer, slightly louder, more top-end (dyno chart on page).","urls":["https://procycle.us/product/2059"],"sim":{"dB":1,"open":null,"bark":0.6,"crackle":null}},
      {"id":"dr650-procycle-gsxr-midpipe","brand":"ProCycle (+ any Suzuki GSX-R/Hayabusa can)","model":"GSXR mid-pipe adapter kit + used GSX-R silencer","type":"slip-on (adapter)","fits":"Suzuki DR650 1996-2027","status":"current","confidence":"high","geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":450,"canister_od_mm":130,"outlet_mm":50,"core":"straight-through","packing":"fiberglass","midpipe_len_mm":432},"notes":{"midpipe_len_mm":[0,"maker"],"canister_len_mm":[80,"est"],"canister_od_mm":[20,"est"],"outlet_mm":[10,"est"],"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"]},"materials":"stainless mid-pipe; donor can stainless/aluminium/titanium","weightKg":null,"dB":{"value":null,"method":"depends on donor can"},"sound":"Big-volume road can: deep, quiet-ish, smooth; popular budget DR mod.","urls":["https://procycle.us/product/230"],"sim":{"dB":3,"open":0.6,"bark":0.65,"crackle":0.3}},
      {"id":"dr650-supertrapp","brand":"SuperTrapp","model":"IDS2 3\" Racing 613-5653 / Quiet 611-5653; 4\" aluminium 813-5653; E.A.R. 811-5653 (Euro 96-00)","type":"slip-on","fits":"Suzuki DR650S US 97-11 / Euro 1996 (IDS2); DR650S US 97-10 (4\")","status":"catalogued 2012","confidence":"high","geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":400,"canister_od_mm":89,"outlet_mm":null,"core":"disc-stack","packing":"fiberglass","discs_default":12,"discs_min":4,"discs_max":18},"notes":{"canister_od_mm":[6,"est"],"canister_len_mm":[60,"est"],"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"]},"materials":"brushed aluminium, stainless discs","weightKg":null,"dB":{"value":null,"method":"not published"},"sound":"Tunable disc rasp; IDS2 is a tunable silencer with spark arrestor (DRRiders).","urls":["http://www.vleonline.com/Counter%20PDF/CAT_39/EXHAUST/SUPERTRAPP_DIRT_EXHAUST_39_WEB.pdf","https://drriders.com/supertrapp-exhaust-t19712.html"],"sim":{"dB":10,"open":0.85,"bark":0.95,"crackle":0.6}},
      {"id":"dr650-delkevic-gl10-full","brand":"Delkevic","model":"Full exhaust, 350 mm round stainless GL10 silencer COM31BF","type":"full system","fits":"Suzuki DR650SE 1996-2023","status":"current","confidence":"high","geometry":{"header_od_mm":42,"header_len_mm":1000,"canister_len_mm":350,"canister_od_mm":100,"outlet_mm":51,"core":"straight-through","packing":"fiberglass"},"notes":{"canister_len_mm":[0,"maker"],"outlet_mm":[5,"est"],"canister_od_mm":[10,"est"],"header_od_mm":[4,"est"],"header_len_mm":[150,"est"]},"materials":"stainless steel","weightKg":3.96,"dB":{"value":null,"method":"not published"},"sound":"Road-style round can; louder, deeper.","urls":["https://delkevic.co.uk/suzuki-dr650se-1996-2023-full-exhaust-350mm-round-stainless-silencer-gl10/"],"sim":{"dB":9,"open":0.85,"bark":0.9,"crackle":0.5}},
      {"id":"dr650-delkevic-gl10-slipon","brand":"Delkevic","model":"350 mm round stainless GL10 slip-on kit KIT31G7","type":"slip-on","fits":"Suzuki DR650SE 1996-2024","status":"current","confidence":"high","geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":350,"canister_od_mm":100,"outlet_mm":51,"core":"straight-through","packing":"fiberglass"},"notes":{"canister_len_mm":[0,"maker"],"outlet_mm":[5,"est"],"canister_od_mm":[10,"est"],"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"]},"materials":"stainless steel","weightKg":2.58,"dB":{"value":null,"method":"not published"},"sound":"Louder than stock; road-can tone.","urls":["https://delkevic.co.uk/suzuki-dr650-se-1996-2024-350mm-round-stainless-exhaust-silencer-can-kit-gl10/"],"sim":{"dB":8,"open":0.8,"bark":0.85,"crackle":0.5}},
      {"id":"dr650-gpr","brand":"GPR","model":"Homologated slip-on (Furore Nero / Satinox / Trioval / Albus Ceramic), DR650SE SP46 1996-2011 and 2012-2016","type":"slip-on","fits":"Suzuki DR650SE 1996-2016 (also DR650 R/RS 1990-95)","status":"current","confidence":"medium","geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":400,"canister_od_mm":120,"outlet_mm":45,"core":"straight-through","packing":"fiberglass"},"notes":{"canister_len_mm":[50,"est"],"canister_od_mm":[0,"maker"],"outlet_mm":[8,"est"],"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"]},"materials":"aluminium (Furore) / 304 stainless (Satinox, Trioval) / ceramic-coated (Albus)","weightKg":null,"dB":{"value":null,"method":"EU homologated with dB-killer"},"sound":"Road-legal Italian can; deeper with dB-killer, loud without.","urls":["https://kglracing.com/shop/exaust/motorbike_exhausts/suzuki/dr_650"],"sim":{"dB":5,"open":0.7,"bark":0.8,"crackle":0.4}},
      {"id":"dr650-akrapovic-style-virtual","brand":"Akrapovic-style (VIRTUAL)","model":"Titanium slip-on, carbon end cap (NOT a real product for this bike)","type":"slip-on (virtual)","fits":"none (no Akrapovic exists for DR650)","status":"virtual","confidence":"low","geometry":{"header_od_mm":38.1,"header_len_mm":1000,"canister_len_mm":400,"canister_od_mm":125,"outlet_mm":45,"core":"straight-through","packing":"fiberglass"},"notes":{"canister_len_mm":[40,"est"],"canister_od_mm":[15,"est"],"outlet_mm":[5,"est"],"header_od_mm":[0.5,"maker"],"header_len_mm":[150,"est"]},"materials":"titanium sleeve, carbon end cap","weightKg":1.8,"dB":{"value":null,"method":"virtual"},"sound":"Sim-only. Closest REAL Akrapovic for a Suzuki big single: DR-Z4S/SM 2025-26 slip-on (different bike).","urls":["https://www.revzilla.com/motorcycle/akrapovic-slip-on-exhausts-suzuki-dr-z4s-sm-sm-plus-2025-2026"],"sim":{"dB":7,"open":0.8,"bark":0.85,"crackle":0.45}},
    ],
    intake: [
      {"id":"dr650se-intake-stock","name":"Stock airbox, lid + snorkel fitted","sound":"reference: intake honk well muffled; mostly exhaust heard from the saddle","sim":{"honk_scale":1,"hiss_scale":1,"airboxHz_scale":1},"jetting":"stock"},
      {"id":"dr650se-intake-snorkel-out","name":"Airbox snorkel / inlet restrictor removed, lid on","sound":"noticeably more induction honk/roar at part- to full-throttle; owners compare it to a car cold-air intake. Little change at idle.","sim":{"honk_scale":1.6,"hiss_scale":1.3,"airboxHz_scale":1.08},"jetting":"usually richer main/pilot needed; lean surge reported without"},
      {"id":"dr650se-intake-lid-off","name":"Airbox lid removed / holed, snorkel out","sound":"loud gulping intake bark on throttle openings, audible carb hiss and slide/air rush; becomes a large part of what the rider hears","sim":{"honk_scale":2.2,"hiss_scale":1.8,"airboxHz_scale":1.15},"jetting":"rejet required; water/dust ingress risk"},
      {"id":"dr650se-intake-pod","name":"Pod (cone) filter on the carb, airbox removed","sound":"no airbox Helmholtz resonance any more: induction noise becomes a raw, broadband snarl + strong hiss; loses the hollow \"honk\"","sim":{"honk_scale":0.6,"hiss_scale":2.5,"airboxHz_scale":1.6,"note":"airbox resonance largely disappears; boost broadband induction noise"},"jetting":"large rejet, often poor low-speed running"},
      {"id":"dr650-intake-snorkel-out","name":"Pop out the airbox snorkel (no cutting, no rejet)","sound":"slightly more induction noise; owner: no change in fuel mileage","sim":{"honk_scale":1.4,"hiss_scale":1.2,"airboxHz_scale":1.05},"jetting":"often left stock; jet kits usually also need airbox opening"},
    ],
    notFound: ["Staintune","Akrapovic","Arrow, Remus, Sebring, Devil, Giannelli, Hindle, Black Widow, Wings, Scorpion, Pro Circuit, White Brothers"],
  },
};
// </generated-catalogue>

const MM = 0.001;
const WALL = 1.2;                 // header wall thickness mm (EST ±0.3; stainless head pipe)
const CAN_WALL = 2.0;             // canister shell + packing retainer gap (EST)
// flow resistance of the packing between a perforated core and the shell gas, in units of the core's duct impedance
// ρc/A (CAL/EST ±1: fibreglass ≈ 10–30 kPa·s/m² over 20–30 mm, spread over the core's lateral area). Makes the
// packed shell an absorbing side branch at high frequency (see model.js J_VOLUME).
const PACK_RZ = 2;
const AIRBOX_L = { xr650r: 9, xr650l: 8, nx650: 7, xt600: 6, dr650se: 8 }; // litres, SYNTH-DESIGN §11.2 (EST ±3)

// White Brothers E-Series manual: discs → equivalent straight-through hole diameter (inches)
const DISC_TABLE = [[4, 0.96], [8, 1.36], [12, 1.66], [16, 1.92], [18, 2.03], [24, 2.35], [28, 2.54]];
export function discEquivalentDiameterMm(n) {
  const t = DISC_TABLE;
  if (n <= t[0][0]) return t[0][1] * 25.4 * Math.sqrt(Math.max(1, n) / t[0][0]);
  for (let i = 1; i < t.length; i++) {
    if (n <= t[i][0]) { const f = (n - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return 25.4 * (t[i - 1][1] + f * (t[i][1] - t[i - 1][1])); }
  }
  return t[t.length - 1][1] * 25.4 * Math.sqrt(n / t[t.length - 1][0]);
}

const lc = (s) => String(s || '').toLowerCase();

// Bikes outside the CATALOGUE (the friends' sound-only bikes: multi-cylinder or graph-native) are compiled by the
// branching-network compiler src/audio/physical/networks.js. The five catalogue bikes never reach it.
import { hasNetwork, networkOptions, networkIntakeOptions, buildNetwork, buildIntakeNetwork } from './physical/networks.js';

/** Every simulatable exhaust option for a bike (stock first, then aftermarket, then virtual references). */
export function exhaustOptions(bikeId) {
  const c = CATALOGUE[bikeId];
  if (!c) return hasNetwork(bikeId) ? networkOptions(bikeId) : [];
  const list = [];
  const st = c.stock;
  list.push(describe(bikeId, st, { id: `${bikeId}-stock`, name: 'Stock (OEM)', kind: 'stock' }));
  for (const v of st.variants || []) {
    list.push(describe(bikeId, st, {
      id: v.id, name: v.name, kind: 'stock-variant',
      knobs: v.id.endsWith('uncorked') ? { insert: false } : { insert: true },
    }));
  }
  for (const o of c.options) {
    const g = o.geometry || {};
    const headerOnly = /header/.test(lc(o.type)) && !g.core;
    if (!g.core && !headerOnly) continue; // existence-only entries (no geometry at all) are not simulatable
    list.push(describe(bikeId, o, {}));
  }
  list.push({
    id: `${bikeId}-straight`, name: 'Straight pipe (no silencer) — reference', brand: '—', model: 'open header',
    kind: 'virtual', status: 'virtual', virtual: true, confidence: 'n/a',
    sound: 'Physics reference: the stock header ending in open air. Illegal and extremely loud on a real bike.',
    provenance: 'virtual reference (no product)', knobs: {}, catalogueSim: null, geometry: {},
  });
  return list;
}

function describe(bikeId, o, over) {
  const g = o.geometry || {};
  const isVirtual = o.status === 'virtual' || /virtual/i.test(o.brand || '');
  const knobs = Object.assign({}, over.knobs || {});
  if (g.core === 'disc-stack') knobs.discs = g.discs_default || 8;
  if (g.packing && g.packing !== 'none') knobs.packing = 1;
  const est = Object.entries(o.notes || {}).filter(([, v]) => v[1] === 'est').map(([k, v]) => `${k}±${v[0]}`);
  return {
    id: over.id || o.id,
    name: over.name || `${o.brand} ${o.model}`,
    brand: o.brand, model: o.model,
    kind: over.kind || (/full/.test(lc(o.type)) ? 'full-system' : /header/.test(lc(o.type)) ? 'header' : 'slip-on'),
    type: o.type || 'stock',
    status: o.status, virtual: isVirtual, confidence: o.confidence || 'medium',
    core: g.core || null, packing: g.packing || null,
    sound: o.sound || '', materials: o.materials || '',
    geometry: g, geometryNotes: o.notes || {},
    provenance: `research/sounds/EXHAUSTS.json · ${bikeId} · ${over.id || o.id}` + (est.length ? ` · estimated: ${est.join(', ')}` : ''),
    urls: o.urls || o.sources || [],
    catalogueSim: o.sim || null,
    knobs,
  };
}

export function intakeOptions(bikeId) {
  const c = CATALOGUE[bikeId];
  if (!c) return hasNetwork(bikeId) ? networkIntakeOptions(bikeId) : [];
  const seen = new Set();
  return c.intake.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true))).map((i) => ({
    id: i.id, name: i.name, sound: i.sound, jetting: i.jetting, sim: i.sim,
    provenance: `research/sounds/EXHAUSTS.json · ${bikeId}.intake · ${i.id}`,
  }));
}

export function findExhaust(bikeId, id) {
  return exhaustOptions(bikeId).find((o) => o.id === id) || exhaustOptions(bikeId)[0];
}

// ── network building blocks (metres) ─────────────────────────────────────────
// loss: g = broadband gain per pass, k = fraction routed through the low-pass (HF loss), fc = its corner
const L_PIPE = { g: 0.995, k: 0.25, fc: 2600 };   // intake ducts (unchanged); exhaust ducts use ductLoss() below
const L_CHAMBER = { g: 0.985, k: 0.45, fc: 1400 };

// ── physical duct losses (exhaust) ───────────────────────────────────────────
// The waveguide applies one loss filter per segment PASS: broadband gain g + one-pole HF shelf of depth k at fc
// (|H| → 1 − k above fc). It used to be a fixed set per segment KIND (pipe 0.25 @ 2.6 kHz, chamber 0.45 @ 1.4 kHz, packed
// chamber 0.75 @ 900 Hz), independent of length and bore: a 9 cm tail tube lost as much as a 77 cm link pipe, and a
// reverberating chamber compounded −6.5 dB per pass at 2 kHz and −9.7 dB at 4 kHz. Measured (research/sounds/
// CALIBRATION.md §7) that took 7–9 dB off the stock-can exhaust at 1–4 kHz. Now each segment's per-pass loss is computed
// from its geometry and fitted (at 500 Hz and 3 kHz) by the same filter:
//   wall (Kirchhoff) loss α = √(πfν)·(1 + (γ−1)/√Pr)/(a·c) Np/m, ×1.5 for the pulsating turbulent flow (EST ±0.5),
//   ν(T) of exhaust gas at 650 K (header) / 500 K (muffler), EST ±100 K;
//   + packing lining (reflective chambers with packing): lined-duct attenuation 1.05·α_s^1.4·(P/S) dB/m (Sabine form)
//     with α_s(f) of 25 mm glass wool (0.1/0.3/0.65/0.9/0.95/0.95 at 125/250/500/1k/2k/4k Hz) on a fraction of the
//     wall (0.4 × packing condition, EST ±0.3: stock cans are partly packed, no cutaways). Saturates above ≈ 1 kHz.
// Straight-through and disc-stack cores keep their packing curve (CAL against the CRF250 + LeoVince recording).
const LINED_FRAC = 0.4;
const shelfDb = (k, fc, f) => { const x = f / fc, d = 1 + x * x, re = (1 - k) + k / d, im = -k * x / d; return -10 * Math.log10(re * re + im * im); };
const glassWoolAlpha = (f) => {
  const T = [[125, 0.1], [250, 0.3], [500, 0.65], [1000, 0.9], [2000, 0.95], [4000, 0.95]];
  if (f <= 125) return 0.1 * (f / 125) ** 2;
  for (let i = 1; i < T.length; i++) if (f <= T[i][0]) { const t = Math.log(f / T[i - 1][0]) / Math.log(T[i][0] / T[i - 1][0]); return T[i - 1][1] + (T[i][1] - T[i - 1][1]) * t; }
  return 0.95;
};
/** per-pass loss (dB) of a duct segment of length L, bore d (m) at gas temperature T (K), packed wall fraction `lined` */
export function ductLossDb(f, L, d, T, lined = 0) {
  const c = Math.sqrt(1.35 * 287 * T), rho = 101325 / (287 * T), nu = 1.8e-5 * Math.pow(T / 293, 0.7) / rho;
  const wall = 8.686 * L * 1.5 * Math.sqrt(Math.PI * f * nu) * (1 + 0.35 / Math.sqrt(0.7)) / (0.5 * d * c);
  const lin = lined > 0 ? 1.05 * Math.pow(glassWoolAlpha(f), 1.4) * (4 / d) * L * lined : 0;
  return wall + lin;
}
/** → { g, k, fc } of the model's loss filter matching ductLossDb at 60 Hz (g), 500 Hz and 3 kHz (shelf) */
export function ductLoss(L, d, T, lined = 0) {
  const d0 = ductLossDb(60, L, d, T, lined), dA = Math.max(0, ductLossDb(500, L, d, T, lined) - d0), dB = Math.max(1e-4, ductLossDb(3000, L, d, T, lined) - d0);
  let best = null;
  for (let ki = 1; ki <= 95; ki++) {
    const k = ki / 100;
    for (let fi = 0; fi <= 60; fi++) {
      const fc = 100 * Math.pow(2, fi / 8), e = (shelfDb(k, fc, 500) - dA) ** 2 + (shelfDb(k, fc, 3000) - dB) ** 2;
      if (!best || e < best.e) best = { k, fc, e };
    }
  }
  return { g: Math.pow(10, -d0 / 20), k: best.k, fc: Math.round(best.fc) };
}
const seg = (L, dMm, role, loss = L_PIPE) => ({ L: Math.max(0.012, L), d: dMm * MM, role, loss: { ...loss } });
const KL = { type: 'kl' };

/**
 * Compile an exhaust option into one or two waveguide paths.
 * @param {object} eng   engineFor(id, specs) from physical/bikes.js
 * @param {string} optionId
 * @param {{discs?:number, packing?:number, insert?:boolean, sparkArrestor?:boolean}} knobs
 */
export function buildExhaust(eng, optionId, knobs = {}) {
  const bikeId = eng.id;
  if (!CATALOGUE[bikeId] && hasNetwork(bikeId)) return buildNetwork(eng, optionId, knobs);
  const cat = CATALOGUE[bikeId];
  const opt = findExhaust(bikeId, optionId);
  const stockG = cat.stock.geometry;
  const assumptions = [];
  const isStockLike = opt.kind === 'stock' || opt.kind === 'stock-variant';
  const k = Object.assign({}, opt.knobs, knobs);
  const raw = opt.kind === 'virtual' ? {} : (opt.geometry || {});
  const headerOnly = opt.kind === 'header';
  // geometry used for the header (option header if given, else stock) and muffler (option can, else stock)
  const G = Object.assign({}, stockG);
  for (const key of ['header_od_mm', 'header_len_mm', 'collector_od_mm', 'secondary_od_mm', 'bomb_chamber']) if (raw[key] != null) G[key] = raw[key];
  const M = headerOnly || isStockLike ? Object.assign({}, stockG, { _stock: true }) : Object.assign({}, raw);
  if (M.canister_len_mm == null) { M.canister_len_mm = 400; assumptions.push('canister length default 400 mm (not in catalogue)'); }
  if (M.canister_od_mm == null) { M.canister_od_mm = 110; assumptions.push('canister OD default 110 mm (not in catalogue)'); }
  if (M.outlet_mm == null && M.core !== 'disc-stack') { M.outlet_mm = 38; assumptions.push('outlet default 38 mm'); }

  const silencers = raw.silencers || stockG.silencers || 1;
  const ports = cat.stock.ports || eng.exPorts || 1;
  const hdrID = Math.max(18, (G.header_od_mm || 38) - 2 * WALL);
  const hdrLen = (G.header_len_mm || 1000) * MM;
  const twinPaths = silencers >= 2 && ports >= 2;
  const straight = optionId.endsWith('-straight');

  const mkHeader = (lenM, label) => {
    const s = [], j = [];
    if (ports >= 2 && !twinPaths) {
      // two primaries in parallel → one equivalent duct of doubled area, then the collector/link pipe
      const Lp = (G.primary_len_mm || 280) * MM;
      if (!G.primary_len_mm) assumptions.push('primary length 280 ±80 mm (EST)');
      const linkID = Math.max(hdrID, (G.secondary_od_mm || G.link_od_mm || G.collector_od_mm || hdrID * 1.22 + 2 * WALL) - 2 * WALL);
      s.push(seg(Lp, hdrID * Math.SQRT2, 'header'));
      j.push(KL);
      const rest = Math.max(0.15, lenM - Lp);
      if (G.bomb_chamber) {
        s.push(seg(rest * 0.25, linkID, 'link')); j.push(KL);
        s.push(seg(0.15, 65, 'bomb', L_CHAMBER)); j.push(KL);
        s.push(seg(rest * 0.75 - 0.15, linkID, 'link'));
        assumptions.push('header "bomb" chamber Ø65 × 150 mm (EST)');
      } else s.push(seg(rest, linkID, 'link'));
    } else {
      if (G.bomb_chamber) {
        s.push(seg(lenM * 0.3, hdrID, 'header')); j.push(KL);
        s.push(seg(0.15, 65, 'bomb', L_CHAMBER)); j.push(KL);
        s.push(seg(lenM * 0.7 - 0.15, hdrID, 'header'));
        assumptions.push('header "bomb" chamber Ø65 × 150 mm (EST)');
      } else {
        // split so the pop source can sit ~35 % down the header
        s.push(seg(lenM * 0.35, hdrID, 'header')); j.push(KL);
        s.push(seg(lenM * 0.65, hdrID, 'header'));
      }
    }
    return { s, j, label };
  };

  const mkMuffler = (s, j, inletID) => {
    const Lc = M.canister_len_mm * MM;
    const Dc = Math.max(50, M.canister_od_mm - 2 * CAN_WALL);
    const pack = M.packing && M.packing !== 'none' ? Math.max(0, Math.min(1.2, k.packing == null ? 1 : +k.packing)) : 0;
    // lined-duct absorption per segment pass (one-pole HF loss). Fresh packing, 3 segments: ≈ 2 dB @250 Hz, 7 dB @500 Hz,
    // 13 dB @1 kHz, 18 dB @2 kHz — a SLIM motorcycle can (Ø45–50 mm perforated core, 20–30 mm of packing). CAL: the
    // previous 6/17/30 dB (large-shell textbook silencer) made every straight-through can darker than stock and 13 dB
    // (200–500 Hz) to 25 dB (0.5–2 kHz) darker than the only freely licensed aftermarket-can recording (CRF250 +
    // LeoVince), research/sounds/CALIBRATION.md. Worn packing (knob → 0) loses the absorption.
    const packLoss = { g: 0.99, k: Math.min(0.95, 0.15 + 0.4 * pack), fc: 500 + 700 * Math.max(0, 1 - pack), cal: true };
    const core = M.core || 'baffled';
    const add = (sg, jn = KL) => { j.push(jn); s.push(sg); };
    let outletD = (M.outlet_mm || inletID);
    let tailJ = null;
    if (straight) {
      add(seg(0.25, inletID, 'tail'));
      return { outletD: inletID, slot: 0 };
    }
    if (core === 'straight-through') {
      const dCore = M.core_od_mm ? M.core_od_mm - 2 : Math.max(inletID, Math.min(52, (M.outlet_mm || 45) + 2));
      const shellV = Math.max(0.3e-3, Math.PI / 4 * (Dc * MM) ** 2 * Lc - Math.PI / 4 * (dCore * MM) ** 2 * Lc);
      add(seg(0.04, dCore, 'core'));
      // perforated core in 3 lined segments; the packed shell couples through the perforate as a partial compliance
      for (let i = 0; i < 3; i++) {
        add(seg((Lc - 0.06) / 3, dCore, 'core', packLoss), i === 0 ? KL : { type: 'volume', V: shellV * 0.5 * 0.35, rz: pack > 0 ? PACK_RZ : 0 });
      }
      if (M.outlet_mm && Math.abs(M.outlet_mm - dCore) > 3) add(seg(0.03, M.outlet_mm, 'tail'));
      outletD = M.outlet_mm || dCore;
    } else if (core === 'disc-stack') {
      const dCore = M.core_od_mm ? M.core_od_mm - 2 : 48;
      const shellV = Math.max(0.3e-3, Math.PI / 4 * ((Dc * MM) ** 2 - (dCore * MM) ** 2) * Lc);
      const discs = Math.round(Math.max(M.discs_min || 1, Math.min(M.discs_max || 30, k.discs || M.discs_default || 8)));
      const dEq = discEquivalentDiameterMm(discs);
      add(seg(0.04, dCore, 'core'));
      add(seg(Lc * 0.5, dCore, 'core', packLoss));
      add(seg(Lc * 0.5 - 0.04, dCore, 'core', packLoss), { type: 'volume', V: shellV * 0.3, rz: pack > 0 ? PACK_RZ : 0 });
      // the disc stack: radial slots = non-linear orifice of the White Brothers equivalent area, then a short
      // virtual duct of that area which radiates (slots ~ a ring source; directivity ignored)
      add(seg(0.02, dEq, 'tail'), { type: 'orifice', d: dEq, cd: 0.78, L: 0.03 });
      tailJ = j.length - 1;
      outletD = dEq;
      assumptions.push(`disc stack: ${discs} discs → Ø${dEq.toFixed(1)} mm equivalent (White Brothers E-Series table), Cd 0.78 (EST)`);
      return { outletD, slot: discs, tailJ };
    } else {
      // reflective multi-chamber (stock, Q4-type baffled, reverse-flow): chambers linked by tubes.
      const stockCan = !!M._stock;
      // aftermarket "quiet-performance" baffled cans (FMF Q4 type) are 3-chamber reverse-flow designs too, with
      // larger link tubes and a USFS spark-arrestor screen at the tail (added below)
      const nCh = 3;
      // link-tube bore (EST ±4 mm: no cutaways; OEM cans of these 600–650 singles use ≈ header-bore perforated tubes)
      // reverse-flow cans (LeoVince X3 type): the visible tip is a sleeve over an internal outlet tube of return-tube bore
      // (≈ inlet bore, 30–36 mm, EST ±4 mm) that the gas enters after a 180° turn, modelled as a non-linear orifice,
      // Cd 0.75 → K ≈ 1.8 dynamic heads (Idelchik 180° return bend 1.5–2.2). Only the final return is lossy: making all
      // three returns orifices cost 13 % WOT torque at 5500 rpm (implausible for a performance slip-on); the final one
      // costs 2.5 %. CAL: before this the X3 (MEASURED 84 dB SAE J1287, "a bit louder than stock") was +6.7 dB(A) on stock
      // at WOT with the stock-like 38 mm tail; now +4.4 dB(A) and the darkest aftermarket can at WOT
      // (research/sounds/CALIBRATION.md, exhaust checks).
      const reverse = core === 'reverse-flow' && !stockCan;
      const tubeD = stockCan ? Math.max(34, Math.min(40, inletID))
        : reverse ? Math.max(30, Math.min(36, inletID))
          : Math.max(34, Math.min(42, (M.outlet_mm || 38) * 1.0));
      const turn = reverse ? { type: 'orifice', d: tubeD, cd: 0.75, L: 0.02 } : KL;
      const chLoss = { lined: LINED_FRAC * pack }; // physical loss computed below (ductLoss); worn packing → less lining
      const frac = nCh === 3 ? [0.30, 0.40, 0.30] : [0.55, 0.45];
      add(seg(0.08, Math.min(inletID + 4, 48), 'tube'));
      for (let i = 0; i < nCh; i++) {
        add(seg(Lc * frac[i] - 0.03, Dc, 'chamber', chLoss));
        if (i < nCh - 1) add(seg(0.12, tubeD, 'tube'));
      }
      assumptions.push(`${nCh}-chamber can: chamber split ${frac.map((f) => Math.round(f * 100)).join('/')} %, link tubes Ø${tubeD.toFixed(0)} mm (EST, no cutaway drawings)`);
      if (reverse) {
        add(seg(0.09, tubeD, 'tail'), turn);
        if ((M.outlet_mm || tubeD) > tubeD + 3) add(seg(0.03, M.outlet_mm, 'tail'));
        assumptions.push(`reverse-flow: final 180° return as orifice Ø${tubeD.toFixed(0)} mm Cd 0.75 (K ≈ 1.8), internal outlet tube Ø${tubeD.toFixed(0)} mm inside the Ø${M.outlet_mm || tubeD} mm tip (EST)`);
      } else add(seg(0.09, M.outlet_mm || 25, 'tail'));
      outletD = M.outlet_mm || (reverse ? tubeD : 25);
      if (!stockCan && k.sparkArrestor !== false) {
        j[j.length - 1] = { type: 'screen', open: 0.6, area: 4 };
        assumptions.push('quiet-core/spark-arrestor screen tube at the tail, open area 0.6, screen area 4 ±2 × outlet (EST)');
      }
    }
    // stock spark-arrestor screen and US XR650R insert (non-linear orifice) at the tail
    if (isStockLike && cat.stock.sparkArrestor && k.sparkArrestor !== false) {
      const last = s.length - 1;
      j[j.length - 1] = { type: 'screen', open: 0.55, area: 4 };
      assumptions.push('spark-arrestor screen tube open area 0.55, screen area 4 ±2 × outlet (EST)');
      void last;
    }
    if (isStockLike && bikeId === 'xr650r' && k.insert !== false) {
      add(seg(0.03, 30, 'tail'), { type: 'orifice', d: 22, cd: 0.8, L: 0.06 });
      outletD = 30;
      assumptions.push('US muffler insert 18317-MBN-640: Ø22 ±4 mm orifice (EST; ID not published)');
    }
    return { outletD, slot: 0, tailJ };
  };

  const paths = [];
  if (twinPaths) {
    const lens = [(G.header_len_mm || 900) * MM, (G.header_len_B_mm || stockG.header_len_B_mm || (G.header_len_mm || 900) * 1.15) * MM];
    for (let p = 0; p < 2; p++) {
      const h = mkHeader(lens[p], p ? 'B' : 'A');
      const mu = mkMuffler(h.s, h.j, hdrID);
      paths.push({ segs: h.s, junc: h.j, outletD: mu.outletD * MM, share: 0.5, popJ: 0, src: p ? 'B' : 'A', slot: mu.slot, tailJ: mu.tailJ });
    }
  } else {
    const h = mkHeader(hdrLen, 'A');
    const inlet = h.s[h.s.length - 1].d / MM;
    const mu = mkMuffler(h.s, h.j, inlet);
    paths.push({ segs: h.s, junc: h.j, outletD: mu.outletD * MM, share: 1, popJ: 0, src: 'A', slot: mu.slot, tailJ: mu.tailJ });
  }
  // physical per-length losses for every exhaust duct except the CAL packed cores (see ductLoss above)
  for (const p of paths) for (const sg of p.segs) {
    if (sg.loss && sg.loss.cal) continue;
    const T = sg.role === 'header' || sg.role === 'link' || sg.role === 'bomb' ? 650 : 500;
    sg.loss = ductLoss(sg.L, sg.d, T, (sg.loss && sg.loss.lined) || 0);
  }
  // x positions from the port (for gas temperature and the pipe visualisation)
  for (const p of paths) {
    let x = 0;
    for (const s of p.segs) { s.x0 = x; x += s.L; }
    p.length = x;
    p.muffler0 = p.segs.findIndex((s) => s.role !== 'header' && s.role !== 'link' && s.role !== 'bomb');
    if (p.muffler0 < 0) p.muffler0 = p.segs.length;
  }
  return {
    paths,
    meta: {
      optionId: opt.id, name: opt.name, brand: opt.brand, virtual: opt.virtual, core: M.core || (straight ? 'none' : null),
      knobs: k, assumptions, provenance: opt.provenance, catalogueSim: opt.catalogueSim,
    },
  };
}

/** Intake: runner → carb throttle orifice → boot → filter → airbox (lumped volume) → snorkel → mouth. */
export function buildIntake(eng, intakeId) {
  const bikeId = eng.id;
  if (!CATALOGUE[bikeId] && hasNetwork(bikeId)) return buildIntakeNetwork(eng, intakeId);
  const list = intakeOptions(bikeId);
  const opt = list.find((i) => i.id === intakeId) || list[0] || { id: 'stock', sim: {} };
  const sim = opt.sim || {};
  const id = lc(opt.id);
  const carbD = eng.carb.type === 'dual' ? Math.sqrt(2) * eng.carb.boreMm : eng.carb.boreMm;
  const V = (AIRBOX_L[bikeId] || 8) * 1e-3;
  const s = [], j = [];
  const add = (sg, jn = KL) => { if (s.length) j.push(jn); s.push(sg); };
  add(seg(0.20, Math.max(36, carbD - 2), 'runner')); // port + carb body (EST ±0.04 m)
  add(seg(0.10, carbD + 6, 'boot'), { type: 'orifice', d: carbD, cd: 0.8, L: 0.02, throttle: true });
  const throttleJ = 0;
  let outletD;
  const hz = sim.airboxHz_scale || 1;
  if (/pod/.test(id)) {
    add(seg(0.06, 90, 'filter'), { type: 'screen', open: 0.6 });
    outletD = 0.09;
  } else {
    add(seg(0.07, 90, 'plenum'), { type: 'screen', open: 0.5 });
    let snD = 50 * hz, snL = 0.13;
    let vol = V;
    if (/lid-off|powerflow|twinair/.test(id)) { vol = V * 0.6; snD = 105; snL = 0.03; }
    else if (/3x3/.test(id)) { snD = 80; snL = 0.03; }
    else if (/snorkel|duct|uncork/.test(id)) { snD = 58 * hz; snL = 0.06; }
    add(seg(snL, snD, 'snorkel'), { type: 'volume', V: vol });
    outletD = snD * MM;
  }
  let x = 0;
  for (const sg of s) { sg.x0 = x; x += sg.L; }
  return {
    segs: s, junc: j, outletD, throttleJ, length: x,
    // airbox mouth sits under seat/side covers: the honk scale from the catalogue is used as the occlusion
    // factor of that cover (lid off = mouth exposed), hiss scale as the venturi/filter hiss gain.
    mouthGain: sim.honk_scale || 1, hissGain: sim.hiss_scale || 1,
    meta: { intakeId: opt.id, name: opt.name, provenance: opt.provenance || '' },
  };
}

export const LISTENERS = ['rear', 'side', 'rider', 'front', 'onboard', 'exhaust'];
