"""Convert hand-read pixel positions on the BMW 2025 studio right-side photo P90579160 (4092x2893)
into project coordinates (m; +X forward, +Y up, rear axle x=0, ground y=0).
Calibration: circle fits of both tyre silhouettes (fit_wheels.py): rear (974.8,1891.8) r=434.5 px,
front (3076.9,1913.5) r=409.8 px; ground line y=2324.8 px (mean of both tangents; tilt 3 px over 2100 px = 0.08 deg, ignored).
Scale: mean of rear tyre 180/55 ZR17 (nominal OD 629.8 mm) and front 120/70 ZR17 (nominal OD 599.8 mm)
-> 0.72825 mm/px. Axle distance 2102.2 px -> wheelbase 1531 mm (press kit 2024: 1535; MR database 2025: 1523).
Point readings are by eye on grid overlays (grid_overlay.py), tolerance per point in px.
Usage: python3 -I sideview_points.py <out.json>"""
import sys, json
S = (629.8 / (2 * 434.5) + 599.8 / (2 * 409.8)) / 2 / 1000  # m per px
X0, G = 974.8, 2324.8
P = [  # name, px, py, tol_px, note
    ('rear_axle', 974.8, 1891.8, 2, 'circle fit'),
    ('front_axle', 3076.9, 1913.5, 2, 'circle fit'),
    ('front_tyre_front_extreme', 3486.7, 1913.5, 3, 'front axle + fitted radius'),
    ('rear_tyre_rear_extreme', 540.3, 1891.8, 3, 'rear axle - fitted radius'),
    ('swingarm_pivot_est', 1785, 1840, 20, 'round boss with dark centre inside the silver footrest-plate casting, assumed pivot shaft end'),
    ('silencer_outlet_end_cap_centre', 1030, 1760, 30, 'dark faceted end cap at rear-upper end of silencer, right side'),
    ('silencer_body_rear_upper_corner', 1140, 1715, 20, 'silver body upper edge at end-cap joint'),
    ('silencer_body_front_lower', 1720, 2105, 20, 'front-lower end of silver silencer body where it meets the under-engine pre-silencer'),
    ('pre_silencer_box_rear', 2000, 2060, 20, 'silver under-engine box (pre-silencer/catalyst housing), rear end'),
    ('pre_silencer_box_front', 2350, 2060, 20, 'same, front end'),
    ('header_lowest_bend', 2560, 2015, 15, 'front headers turn rearward'),
    ('header_front_vertical_run_top', 2600, 1720, 20, 'headers leave the exhaust ports (front of cylinder head), visible below fairing'),
    ('clutch_cover_centre_RH', 2080, 1800, 15, 'large round cover with BMW logo (RH)'),
    ('water_pump_cover_centre_RH', 2330, 1840, 15, 'smaller round cover ahead of clutch cover'),
    ('seat_lowest_point_top_surface', 1680, 1205, 15, 'rider seat'),
    ('tank_top', 2050, 935, 15, 'highest point of tank/cover'),
    ('hand_guard_outer_end', 1960, 830, 20, 'hand protector end (std from 2025)'),
    ('mirror_top', 2045, 515, 15, 'RH mirror top'),
    ('windscreen_top', 2700, 465, 15, 'standard screen, low position as photographed'),
    ('fairing_nose_front', 3060, 1190, 15, 'front fairing tip / headlight'),
    ('front_fender_front_tip', 3200, 1650, 20, 'beak of front mudguard'),
    ('tail_tip_top', 640, 1150, 20, 'tail/indicator unit rear tip'),
    ('licence_plate_holder_lowest', 590, 1345, 20, 'number-plate holder bottom, no plate fitted'),
]
out = {'image': 'raw/press-fullres/P90579160.jpg (BMW Group PressClub P90579160, "The new BMW F 900 XR (11/2024)", Racing Red, right side)',
       'scale_mm_per_px': round(S * 1000, 5), 'ground_y_px': G, 'rear_axle_x_px': X0, 'tag': 'estimated',
       'note': 'Studio photo/CGI at long focal length; residual perspective unknown. Wheelbase implied by axle distance: %.0f mm.' % (2102.2 * S * 1000),
       'points': []}
for n, px, py, tol, note in P:
    out['points'].append({'name': n, 'px': [px, py], 'x_m': round((px - X0) * S, 4), 'y_m': round((G - py) * S, 4),
                          'tol_m': round(max(tol * S, 0.005) + 0.01 * abs((px - X0) * S), 3), 'note': note})
json.dump(out, open(sys.argv[1], 'w'), indent=1)
for p in out['points']: print(f"{p['name']:40s} x={p['x_m']:+.3f} y={p['y_m']:.3f} ±{p['tol_m']}")
print(out['note'])
