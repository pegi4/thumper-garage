# sanity test of yt_analyse jitter metrics on synthetic firing trains (known jitter)
import sys, numpy as np, subprocess, json, os
SR=48000
def make(rpm, nf, jit, ejit, offs, dur=8, seed=1):
    rng=np.random.default_rng(seed); x=np.zeros(int(dur*SR)); fc=rpm/120; t=0.05
    c=0
    while t<dur-0.1:
        for o in offs:
            tt=t+o/fc+rng.normal(0,jit)/(fc*nf)
            a=1+rng.normal(0,ejit)
            i=int(tt*SR); n=int(0.012*SR); k=np.arange(n)
            p=a*np.exp(-k/(0.002*SR))*np.sin(2*np.pi*(300+200*(o>0.3))*k/SR)
            x[i:i+n]+=p[:len(x[i:i+n])]
        t+=1/fc
    x+=rng.normal(0,0.01,len(x)); x/=np.abs(x).max()*1.3
    return x
out=sys.argv[1]
for name,rpm,nf,offs in [('i4',1300,4,[0,.25,.5,.75]),('t270',1300,2,[0,.375]),('i4hi',6000,4,[0,.25,.5,.75])]:
    for jit in [0.0,0.02,0.05]:
        x=make(rpm,nf,jit,0.1,offs)
        p=f'{out}/syn_{name}_{jit}.f32'; x.astype(np.float32).tofile(p)
        w=f'{out}/syn_{name}_{jit}.wav'
        subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i',p,w]); os.remove(p)
