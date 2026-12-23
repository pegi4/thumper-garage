# dl/bake/cockpit.npz -> assets/cockpit.bin.gz : one little-endian block, header in JSON
import numpy as np, json, gzip
from where import DL,OUT as AS; z=np.load(DL+'bake/cockpit.npz'); names=[str(n) for n in z['names']]; v,n,c,f=z['v'],z['n'],z['c'],z['f']; ni=c[:,6].astype(int); out=[]; H={'nodes':{}}; o=0
def add(b):
    global o; b=b+b'\0'*(-len(b)%4); out.append(b); a=o; o+=len(b); return a
for i,k in enumerate(names):
    if k[-1]=='L' and k[:-1]+'R' in names or k=='clutch': continue
    m=ni==i; ix=np.where(m)[0]; re=-np.ones(len(v),int); re[ix]=np.arange(len(ix)); t=re[f[m[f[:,0]]]]
    # vertex order as first used: compresses and caches better
    u,fi=np.unique(t.ravel(),return_index=True); od=u[np.argsort(fi)]; rk=np.empty(len(od),int); rk[od]=np.arange(len(od)); t=rk[t]; ix=ix[od]; P=v[ix]; lo,hi=P.min(0),P.max(0); s=(hi-lo).max()/65535
    q=np.round((P-lo)/s).astype(np.uint16); C=np.sqrt(np.clip(c[ix,:3],0,1)); A=np.c_[C,z['ao'][ix]]; B=np.c_[c[ix,3],c[ix,4],c[ix,5],z['cur'][ix]]
    H['nodes'][k]=dict(n=len(ix),c=int(t.size),lo=lo.tolist(),s=float(s),p=add(q.tobytes()),nr=add(np.round(n[ix]*127).astype(np.int8).tobytes()),a=add(np.round(np.clip(A,0,1)*255).astype(np.uint8).tobytes()),b=add(np.round(np.clip(B,0,1)*255).astype(np.uint8).tobytes()),i=add(t.astype(np.uint32 if len(ix)>65535 else np.uint16).tobytes()),u32=bool(len(ix)>65535))
    print(k,len(ix),t.size//3)
for k in ('wrist','elbow','mcp','mcpaxis','brake','leverup','dash','grip'): H[k]=z[k].tolist()
h=json.dumps(H).encode(); h+=b' '*(-(len(h)+4)%4); b=len(h).to_bytes(4,'little')+h+b''.join(out); g=gzip.compress(b,9); open(AS+'cockpit.bin','wb').write(g); print(len(b),len(g))
