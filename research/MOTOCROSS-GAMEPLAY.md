# Motocross handling notes · 20 December 2026

## What we can learn

- [MX Simulator](https://mxsimulator.com/) gives the player direct control of leaning, throttle and clutch, and derives tricks from the simulation. The useful question here is whether the same inputs that help a landing also change the rider and the motorcycle visibly.
- [MX vs. ATV Reflex](https://store.steampowered.com/app/55140/) separates rider movement from bike control. On a phone, make an existing thumb movement do that job so it remains possible to steer and hold the throttle with two fingers.
- [MX Bikes](https://www.mx-bikes.com/?page=about) simulates changes to the terrain. Try a short, repeatable corner with one persistent rut before attempting deformation across the whole world. Verify visible ground and wheel contact against each other.
- [X-Moto](https://github.com/xmoto/xmoto) demonstrates how a compact obstacle sequence can reward repeated attempts. Its 2D mechanics would require substantial adaptation for a 3D motorcycle with independent suspension.

These are design references. Thumper Garage uses its own track, art, camera, physics, and control code.

## Implemented pass

- Hold Gas normally to accelerate. The first 10 CSS pixels of vertical movement are ignored. Slide up to shift weight forward or down to shift it back. The input rises progressively to full deflection at 36 pixels. Steering and body movement can be combined. Pointer cancellation, menu entry, rotation, blur and returning the thumb to the starting position release the gesture.
- This feeds the existing pitch input, air torque and animated rider. The same mechanics apply to keyboard and controller. There is no scripted jump or forced wheelie.
- Airtime still earns points independently of landing quality. The clean bonus requires at least half a second in the air, a touchdown within 18° of the ground, lean below 0.35 radians through the settling interval and both wheels down when the interval ends. These are game tuning values. Nose-high and nose-low feedback identifies the direction of a miss.
- Tests cover downward slopes, a pitch mismatch that the suspension subsequently corrects, one-wheel landings, crash cancellation, combinations and a continuous stunt-park run. The Chrome touch test moves the throttle pointer while steering, then cancels all touches and checks for neutral input.

## Next playtest

Compare three attempts at one table jump on the same bike. Keep the approach speed and line similar. Try neutral, then a short forward movement and a short backward movement. Check that the rider motion is legible from the chase camera and the landing result reflects the actual slope. Record accidental gestures during normal cornering before tightening the dead zone or changing the balance assists.
