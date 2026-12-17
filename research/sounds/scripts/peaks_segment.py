import sys,subprocess,numpy as np,math
p=sys.argv[1]; t0,t1=map(float,sys.argv[2].split(':')); fmax=float(sys.argv[3]) if len(sys.argv)>3 else 120
SR=8000
x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,dtype=np.float32).astype(float)
w=x[int(t0*SR):int(t1*SR)]; w=(w-w.mean())*np.hanning(len(w))
N=1<<int(math.ceil(math.log2(SR*20))); X=np.abs(np.fft.rfft(w,N)); f=np.fft.rfftfreq(N,1/SR)
m=(f>4)&(f<fmax); Xm=X[m]; fm=f[m]
pk=[i for i in range(2,len(Xm)-2) if Xm[i]==Xm[i-2:i+3].max()]
pk=sorted(pk,key=lambda i:-Xm[i])[:14]; ref=Xm[pk[0]]
print(' '.join(f"{fm[i]:.1f}Hz:{20*math.log10(Xm[i]/ref):.0f}" for i in sorted(pk)))
