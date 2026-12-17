import json, numpy as np, sys
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Rot
import os; d = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rim_edges.json')))
P_r = np.array(d['rear']['pts']); P_f = np.array(d['front']['pts'])
W, H = 2000, 1325; cx, cy = W/2, H/2
FL = float(sys.argv[1]) if len(sys.argv) > 1 else 10.0   # rim flange height mm
RR = 0.4572/2 + FL/1000; RF = 0.5334/2 + FL/1000
FIXF = float(sys.argv[2]) if len(sys.argv) > 2 else 2373.0
WB = 1.440; RAKE = np.radians(27.25); TRAIL = 0.109; RRAX = 0.340  # rear axle height (for axis placement)
u = np.array([-np.sin(RAKE), np.cos(RAKE), 0.0])
A = np.array([WB + TRAIL, -RRAX, 0.0])      # steering axis at ground, rear-axle-origin frame
def rodrigues(v, k, ang):
    return v*np.cos(ang) + np.cross(k, v)*np.sin(ang) + k*np.dot(k, v)*(1-np.cos(ang))
def cam(p):
    f = p[0]; R = Rot.from_rotvec(p[1:4]).as_matrix(); t = p[4:7]
    K = np.array([[f,0,cx],[0,f,cy],[0,0,1.0]]); return K, R, t
def wheel_frames(p):
    a, steer = p[7], p[8]
    rear = (np.zeros(3), np.array([1.,0,0]), np.array([0,1.,0]))
    fc = np.array([WB*np.cos(a), WB*np.sin(a), 0.0])
    e1, e2 = np.array([1.,0,0]), np.array([0,1.,0])
    fc = A + rodrigues(fc - A, u, steer); e1 = rodrigues(e1, u, steer); e2 = rodrigues(e2, u, steer)
    return rear, (fc, e1, e2)
def sampson(P, K, R, t, frame, r):
    o, e1, e2 = frame
    Hm = K @ np.stack([R@e1, R@e2, R@o + t], 1)
    Q = np.diag([1.0, 1.0, -r*r])
    Hi = np.linalg.inv(Hm); C = Hi.T @ Q @ Hi
    X = np.c_[P, np.ones(len(P))]
    v = np.einsum('ni,ij,nj->n', X, C, X); g = 2*(X @ C)[:, :2]
    return v/np.linalg.norm(g, axis=1)
ZAX = float(sys.argv[3]) if len(sys.argv) > 3 else 0.115
AX_R = np.array([415.0, 865.0]); AX_F = np.array([1694.0, 958.0])   # axle-end pixels (read on zoomed crops)
def proj(p, X):
    K, R, t = cam(p); x = K @ (R @ X + t); return x[:2]/x[2]
def res(p):
    K, R, t = cam(p); rf, ff = wheel_frames(p)
    fc, e1, e2 = ff; ez = np.cross(e1, e2)
    ra = proj(p, np.array([0, 0, ZAX])) - AX_R
    fa = proj(p, fc + ez*ZAX) - AX_F
    return np.concatenate([sampson(P_r, K, R, t, rf, RR), sampson(P_f, K, R, t, ff, RF), ra/2, fa/2])
def init(C, T, f):
    z = T - C; z /= np.linalg.norm(z)
    x = np.cross(z, [0,1,0]); x /= np.linalg.norm(x); y = np.cross(z, x)
    R = np.stack([x, y, z]); return [f, *Rot.from_matrix(R).as_rotvec(), *(-R @ C), 0.0, 0.0]
lb = [FIXF-0.5]+[-np.inf]*6+[-0.03, -0.9]; ub = [FIXF+0.5]+[np.inf]*6+[0.03, 0.9]
best = None
for C in [(2.6,1.2,2.6),(2.0,1.0,3.0),(3.0,1.0,2.0),(1.8,1.3,2.2),(1.5,1.0,2.5),(2.5,1.5,1.8),(1.2,1.1,3.0),(0.8,1.0,3.5),(1.0,0.6,2.5)]:
    for f in [FIXF]:
        for st in [0.0, 0.3, -0.3]:
            p0 = init(np.array(C, float), np.array([0.7, 0.0, 0.0]), f); p0[8] = st
            try: r = least_squares(res, p0, x_scale='jac', max_nfev=2000, bounds=(lb, ub))
            except Exception: continue
            rms = np.sqrt((r.fun**2).mean())
            if best is None or rms < best[0]: best = (rms, r.x)
rms, p = best
K, R, t = cam(p); C = -R.T @ t
print(f'flange {FL} mm: rms px {rms:.3f}  f {p[0]:.0f}  alpha {np.degrees(p[7]):.3f} deg  steer {np.degrees(p[8]):.2f} deg  cam centre {C.round(3)}')
json.dump({'params': p.tolist(), 'rms': rms, 'RR': RR, 'RF': RF, 'WB': WB, 'flange_mm': FL}, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), f'camera_fl{FL:g}_z{ZAX:g}.json'), 'w'))
