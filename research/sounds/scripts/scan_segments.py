import sys,subprocess,numpy as np,math
p=sys.argv[1]; W=float(sys.argv[2]) if len(sys.argv)>2 else 2.0
SR=4000
x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,dtype=np.float32).astype(float)
n=int(W*SR); N=1<<int(math.ceil(math.log2(n*4))); f=np.fft.rfftfreq(N,1/SR); m=(f>25)&(f<700)
rows=[]
for s in range(0,len(x)-n,n):
    w=x[s:s+n]; r=20*math.log10(np.sqrt((w**2).mean())+1e-9)
    X=np.abs(np.fft.rfft((w-w.mean())*np.hanning(n),N)); i=np.argmax(X[m]); fp=f[m][i]
    # peak sharpness: peak / median in band
    sh=20*math.log10(X[m][i]/(np.median(X[m])+1e-12))
    rows.append((s/SR,r,fp,sh))
for t,r,fp,sh in rows: print(f"{t:7.1f} {r:6.1f} {fp:6.1f} {sh:5.1f}")
