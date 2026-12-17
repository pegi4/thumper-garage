# Derive 2KF side-view geometry (project frame: +X fwd, +Y up, +Z rider's right, ground y=0, rear axle x=0). Metres.
import math
eps = math.radians(27.25); trail = 0.109; WB = 1.440           # OEM 2KF-SI1 p.37/p.36
Rf = (533.4 + 2*76.2)/2000                                      # 3.00-21 nominal, derived
Rr = (457.2 + 2*0.95*116.84)/2000                               # 4.60-18, aspect ~0.95 estimated
s, c = math.sin(eps), math.cos(eps)
u = (-s, c)                                                     # steering-axis direction (upwards, rearwards)
offset = Rf*s - trail*c
print(f"Rf={Rf:.4f} Rr={Rr:.4f} offset={offset*1000:.1f} mm")
FA = (WB, Rf); RA = (0.0, Rr)
G = (WB + trail, 0.0)                                           # steering axis ground point
def axis_at_y(y): t = y / c; return (G[0] - s*t, y)
for y in (0.90, 1.07):
    print('steering axis at y=%.2f -> x=%.4f' % (y, axis_at_y(y)[0]))
# fork leg centreline through axle (assumes axle on leg centreline -> triple-clamp offset = total offset)
Lf = 0.850                                                      # estimated axle -> top of fork cap, extended
for t, name in ((0.640, 'lower clamp centre'), (0.830, 'upper clamp centre'), (Lf, 'fork cap top')):
    print(f"fork leg t={t:.3f} {name}: ({FA[0]-s*t:.4f}, {FA[1]+c*t:.4f})")
# chain / sprocket centre distance
p = 0.015875; N1, N2, L = 15, 39, 102
A = (N2 - N1)/(2*math.pi)
x = ((L - (N1+N2)/2) + math.sqrt((L - (N1+N2)/2)**2 - 8*A*A)) / 4
C = x*p; print(f"sprocket centre distance C={C*1000:.1f} mm")
# swingarm: assumed pivot 45 mm behind and 20 mm above countershaft (estimated), pivot height 0.43 (estimated)
piv_y = 0.430; cs_dy = -0.020
cs_y = piv_y + cs_dy
cs_x = math.sqrt(C**2 - (cs_y - Rr)**2)
piv_x = cs_x - 0.045
SA = math.hypot(piv_x, piv_y - Rr)
print(f"countershaft=({cs_x:.4f},{cs_y:.4f}) pivot=({piv_x:.4f},{piv_y:.4f}) swingarm length={SA*1000:.1f} mm angle={math.degrees(math.atan2(piv_y-Rr,piv_x)):.1f} deg")
print(f"PCD front {p/math.sin(math.pi/N1)*1000:.2f} rear {p/math.sin(math.pi/N2)*1000:.2f}")
print(f"tyre extents: rear-most x={-Rr:.4f}, front-most x={WB+Rf:.4f}, tyre span={WB+Rf+Rr:.4f}, overall 2.210 -> {2.210-(WB+Rf+Rr):.4f} m beyond tyres")
print(f"mean rear leverage {235/82:.2f}")
