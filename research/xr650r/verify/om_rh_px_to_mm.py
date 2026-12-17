import math,sys
R=(2313.6,1610.7); F=(1183.2,1592.0)
WB=1475.0; rr=338.6; rf=346.7
dx=-(F[0]-R[0]); dy=-(F[1]-R[1])
rot=math.atan2(rf-rr,WB)-math.atan2(dy,dx)
k=math.hypot(WB,rf-rr)/math.hypot(dx,dy)
def T(px,py):
    x=-(px-R[0])*k; y=-(py-R[1])*k
    c,s=math.cos(rot),math.sin(rot); return (x*c-y*s, x*s+y*c+rr)
print('k',k,'rot',math.degrees(rot))
for a in sys.argv[1:]:
    n,px,py=a.split(',');X,Y=T(float(px),float(py));print(f'{n:28s} x={X:7.0f} y={Y:7.0f}')
