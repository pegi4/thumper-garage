"""Engine-order analysis for multi-cylinder recordings (numpy only). Reads audio via ffmpeg (data only).
usage: python3 -I orders.py <audio> <ncyl_firings_per_cycle> <ffmin> <ffmax> [--seg t0:t1] [--win 3]
ffmin/ffmax: search range of the mean FIRING frequency (Hz) = rpm/120*nfire.
Finds the most stationary window (or uses --seg), estimates the firing frequency ff by a harmonic sum,
sets the 720-deg cycle frequency fc = ff/nfire, reports cycle harmonics k=1..4*nfire (dB re strongest) and their
SNR above the local spectral floor, plus the energy ratio of the non-firing orders (k not a multiple of nfire)."""
import sys, json, subprocess, math
import numpy as np
a=sys.argv[1:]; path=a[0]; nf=int(a[1]); ffmin=float(a[2]); ffmax=float(a[3])
seg=None; win=3.0; i=4
while i<len(a):
    if a[i]=='--seg': seg=tuple(map(float,a[i+1].split(':'))); i+=2
    elif a[i]=='--win': win=float(a[i+1]); i+=2
    else: i+=1
SR=16000
raw=subprocess.run(['ffmpeg','-v','error','-i',path,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
x=np.frombuffer(raw,dtype=np.float32).astype(float); dur=len(x)/SR
W=int(win*SR)
if seg: best=(int(seg[0]*SR),int(seg[1]*SR))
else:
    hop=SR//4; best=None; bs=1e9; ef=int(0.05*SR)
    for s in range(0,max(1,len(x)-W),hop):
        w=x[s:s+W]; r=np.sqrt((w**2).mean())
        if r<1e-3: continue
        e=np.sqrt(np.convolve(w**2,np.ones(ef)/ef,'valid')[::ef]); sc=e.std()/(e.mean()+1e-12)
        if sc<bs: bs=sc; best=(s,s+W)
w=x[best[0]:best[1]]; w=w-w.mean(); w=w*np.hanning(len(w))
N=1<<int(math.ceil(math.log2(SR*20)))
X=np.abs(np.fft.rfft(w,N)); f=np.fft.rfftfreq(N,1/SR)
def amp(fr,tol):
    m=(f>fr-tol)&(f<fr+tol); return X[m].max() if m.any() else 0.0
def floor(fr,half):
    m=(f>fr-half)&(f<fr+half); return np.median(X[m]) if m.any() else 1e-12
best_ff=None; bsc=-1e9
for ff in np.arange(ffmin,ffmax,0.02):
    K=int(min(8,3000/ff)); s=sum(math.log(amp(k*ff,0.015*ff*k**0.5)+1e-9) for k in range(1,K+1))/K
    if s>bsc: bsc=s; best_ff=ff
# refine (fz6-fix 2026-12-17). The coarse score is FLAT over ff' within about ±0.015/sqrt(k) of the true ff (every
# window still holds its peak), and the strict '>' kept the LOWEST ff of that plateau: a systematic −0.5 % bias. On a
# steady-rpm render the cycle lines are narrower than the ±0.03·fc reading window from k ≈ 8 up, so they were read off
# the line (k9–16 came out 20–40 dB low on the FZ6 model at 4966 rpm). Fix: least-squares fit f_k = k·ff to the actual
# peak frequencies of the firing harmonics found by the coarse search (amplitude-weighted, parabolic peak interpolation).
def peakf(fr,tol):
    m=np.where((f>fr-tol)&(f<fr+tol))[0]
    if len(m)<3: return fr,0.0
    i=m[np.argmax(X[m])]
    if 0<i<len(X)-1:
        a,b,c=math.log(X[i-1]+1e-30),math.log(X[i]+1e-30),math.log(X[i+1]+1e-30); d=a-2*b+c
        dx=0.5*(a-c)/d if d<0 else 0.0
    else: dx=0.0
    return f[i]+dx*(f[1]-f[0]),X[i]
K0=int(min(8,3000/best_ff)); num=0.0; den=0.0
for k in range(1,K0+1):
    fk,ak=peakf(k*best_ff,0.015*best_ff*k**0.5); w=ak*ak*k*k; num+=w*fk/k; den+=w
ff=num/den if den>0 else best_ff
fc=ff/nf; K=4*nf
h=[amp(k*fc,0.03*fc) for k in range(1,K+1)]
fl=[floor(k*fc,0.5*fc) for k in range(1,K+1)]
ref=max(h)
hdb=[round(20*math.log10(v/ref+1e-12),1) for v in h]
snr=[round(20*math.log10(v/(fl[j]+1e-12)),1) for j,v in enumerate(h)]
firing=sum(v*v for k,v in enumerate(h,1) if k%nf==0); other=sum(v*v for k,v in enumerate(h,1) if k%nf!=0)
# spectral centroid 60 Hz-8 kHz and band tilt re 60-200 Hz
P=X**2
def band(lo,hi):
    m=(f>=lo)&(f<hi); return P[m].sum()
b0=band(60,200)
tilt={f"{lo}-{hi}":round(10*math.log10(band(lo,hi)/b0+1e-20),1) for lo,hi in [(200,500),(500,1000),(1000,2000),(2000,4000),(4000,8000)]}
m=(f>=60)&(f<8000); cen=float((f[m]*P[m]).sum()/P[m].sum())
out={'file':path.split('/')[-1],'durationS':round(dur,2),'segmentS':[round(best[0]/SR,2),round(best[1]/SR,2)],'firingsPerCycle':nf,
 'firingFreqHz':round(ff,2),'cycleFreqHz':round(fc,3),'rpm':round(120*fc),
 'cycleHarmonics_dB':hdb,'cycleHarmonicsSNR_dB':snr,'nonFiringOverFiring_dB':round(10*math.log10(other/firing+1e-20),1),
 'centroid60_8k_Hz':round(cen),'tilt_dB_re_60_200':tilt}
print(json.dumps(out))
