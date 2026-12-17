import math
bikes={ # bore stroke rod CR IVC_ABDC dIn nIn dEx nEx liftIn liftEx  spec_comp_kPa
 'xr650r':(100,82.6,140,10.0,45,37,2,32,2,9.5,9.0,1100),
 'xr650l':(100,82,140,8.3,40,36,2,31,2,8.5,8.0,None),
 'nx650': (100,82,140,8.3,40,36,2,31,2,8.5,8.0,1226),
 'xt600': (95,84,146,8.5,50,37,2,32,2,8.4,8.2,1100),
 'dr650se':(100,82,140,9.5,47,33,2,28,2,8.6,8.0,850),
}
def V(th,B,S,l,CR):
    r=S/2; Vd=math.pi/4*B*B*S; Vc=Vd/(CR-1)
    x=r*(1-math.cos(th))+l-math.sqrt(l*l-(r*math.sin(th))**2)
    return Vc+math.pi/4*B*B*x, Vd, Vc
for k,(B,S,l,CR,ivc,di,ni,de,ne,li,le,pc) in bikes.items():
    Vtdc,Vd,Vc=V(0,B,S,l,CR)
    Vivc,_,_=V(math.radians(180+ivc),B,S,l,CR)
    ecr=Vivc/Vc
    A=math.pi/4*B*B
    curt_in=ni*math.pi*di*li; curt_ex=ne*math.pi*de*le
    thr_in=ni*math.pi/4*(0.9*di)**2; thr_ex=ne*math.pi/4*(0.9*de)**2
    p1=101.3
    out=[]
    for n in (1.30,1.20):
        out.append(round(p1*ecr**n))
    # gauge
    print(f"{k}: Vd={Vd/1000:.1f}cc Vc={Vc/1000:.1f}cc lam={S/2/l:.3f} Apist={A/100:.1f}cm2 effCR(IVC@1mm)={ecr:.2f} pmax_abs(n1.3,1.2)={out} kPa -> gauge {[o-101 for o in out]} spec={pc} | curtain IN {curt_in/100:.1f}cm2 EX {curt_ex/100:.1f} | AinMax/Ap={curt_in/A:.3f} | Hz idle fire")
