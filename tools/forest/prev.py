import numpy as np,glob,sys
from PIL import Image
def srgb(x): return np.where(x<=.0031308,x*12.92,1.055*np.power(np.maximum(x,1e-6),1/2.4)-.055)
fs=[f for g in sys.argv[2:] for f in sorted(glob.glob('dl/bake/'+g))]; ims=[]
for f in fs:
    d=np.load(f); al=d['al'].astype(float)[...,None]; c=srgb(d['col'].astype(float))*al+(1-al)*.75; n=(d['n'].astype(float)*.5+.5)*al+(1-al)*.75; a=np.repeat(d['ao'].astype(float)[...,None],3,-1)*al+(1-al)*.75
    ims.append(Image.fromarray((np.concatenate([c,n,a],0 if c.shape[0]<c.shape[1] else 1)*255).clip(0,255).astype(np.uint8)))
W=max(i.width for i in ims);H=max(i.height for i in ims);n=int(np.ceil(len(ims)**.5*1.2)); S=Image.new('RGB',(W*n,H*-(-len(ims)//n)))
for i,m in enumerate(ims): S.paste(m,(i%n*W,i//n*H))
S.thumbnail((2400,2000)); S.save(sys.argv[1])
