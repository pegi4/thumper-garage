import math,sys
# LH view: bike faces +x (right). image y down.
R=(1205.0,1594.4); F=(2306.1,1565.3)
WB=1475.0; rr=338.6; rf=346.7
dx=F[0]-R[0]; dy=-(F[1]-R[1])
ang_img=math.atan2(dy,dx); ang_true=math.atan2(rf-rr,WB)
rot=ang_true-ang_img
s=math.hypot(F[0]-R[0],F[1]-R[1])
k=math.hypot(WB,rf-rr)/s
def T(px,py):
    x=(px-R[0])*k; y=-(py-R[1])*k
    c,sn=math.cos(rot),math.sin(rot)
    return (x*c-y*sn, x*sn+y*c+rr)
print('scale mm/px',k,'rot deg',math.degrees(rot))
pts={}
for a in sys.argv[1:]:
    n,px,py=a.split(',');X,Y=T(float(px),float(py));print(f'{n:28s} x={X:7.0f} y={Y:7.0f}')
