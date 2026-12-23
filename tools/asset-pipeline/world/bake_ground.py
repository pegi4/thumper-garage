"""Ground, sky and grass textures of the ride world from CC0 photo sources (see src/sim/world/assets/CREDITS.md).
  build/dl holds the downloads. RGB = colour, A = height (never 0, so premultiplied decoders keep the colour)."""
import numpy as np, os, subprocess, glob, sys
from PIL import Image
D='build/dl/'; O='src/sim/world/assets/'
lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4); enc=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.clip(a,1e-9,None)**(1/2.4)-.055)
def blur(a,s):
    f=np.fft.rfftfreq(a.shape[1]); g=np.fft.fftfreq(a.shape[0])[:,None]; k=np.exp(-2*(np.pi*s)**2*(f*f+g*g))
    return np.fft.irfft2(np.fft.rfft2(a)*k,a.shape)
def ground(name,col,dsp,mean,sat=1.,flat=.75,contrast=1.,cav=0.,stones=None,q=(76,70)):
    """flat: how much of the slow colour drift is removed (tiling), mean: target linear mean colour"""
    c=Image.open(glob.glob(D+col)[0]).convert('RGB').resize((1024,1024),Image.LANCZOS); a=lin(np.asarray(c)/255.)
    h=np.asarray(Image.open(glob.glob(D+dsp)[0]).convert('F').resize((1024,1024),Image.LANCZOS)).astype(float)
    h=h-.8*blur(h,120)+.8*h.mean(); lo,hi=np.percentile(h,[1,99]); h=np.clip((h-lo)/(hi-lo),0,1)
    L=a@[.3,.55,.15]; Lb=blur(L,110 if name!='dirt' else 34); a=a*(1-flat+flat*L.mean()/np.clip(Lb,1e-3,None))[...,None]
    L=(a@[.3,.55,.15])[...,None]; a=L+(a-L)*sat; m=a.reshape(-1,3).mean(0); a=a/m; a=np.clip(a,0,None)**contrast; a=a/a.reshape(-1,3).mean(0)
    # crevices of the scan as painted relief: phones have no slope maps
    if cav:
        k=1+cav*np.clip((h-blur(h,4))*2.4+(h-blur(h,14))*.5,-.55,.8); a=a*k[...,None]; a=a/a.reshape(-1,3).mean(0)
    a=np.clip(a*np.array(mean),0,1)
    if stones:                                     # loose limestone from a second scan
        t=lin(np.asarray(Image.open(glob.glob(D+stones[0])[0]).convert('RGB').resize((1024,1024),Image.LANCZOS))/255.); d=np.asarray(Image.open(glob.glob(D+stones[1])[0]).convert('F').resize((1024,1024),Image.LANCZOS)); d=(d-blur(d,14)); d=d/d.std()
        g=t@[.3,.55,.15]; m=blur(((g>.20)&(t[...,0]/np.clip(t[...,2],1e-3,None)<1.75)).astype(float)*(d>.4),1.); m=np.clip((m-.35)/.3,0,1); print('stones',m.mean())
        rim=np.clip(blur(m,2.5)-m,0,1); a=a*(1-.8*rim)[...,None]; a=a*(1-m[...,None])+(t*np.array([1.0,.93,.80])*1.15)*m[...,None]; h=np.clip(h*(1-m)+m*np.clip(.72+.1*d,0,1),0,1)
    img=np.dstack([enc(a),.2+.8*h]); im=Image.fromarray((img*255+.5).clip(0,255).astype(np.uint8),'RGBA')
    for px,sfx,qq in ((1024,'hi',q[0]),(512,'lo',q[1])):
        p=f'{O}{name}-{sfx}.webp'; im.resize((px,px),Image.LANCZOS).save(p,'WEBP',quality=qq,alpha_quality=60 if px>600 else 40,method=6,exact=True); print(p,os.path.getsize(p)//1024)
def sky():
    f=glob.glob(D+'kloofendal_38d*/*4k.hdr')[0]
    raw=subprocess.run(['ffmpeg','-v','error','-i',f,'-f','rawvideo','-pix_fmt','gbrpf32le','-'],capture_output=True,check=True).stdout
    a=np.frombuffer(raw,'<f4').reshape(3,2048,4096)[[2,0,1]].transpose(1,2,0)[:1056].astype(float)   # sky half + a little below the horizon
    L=a@[.2126,.7152,.0722]; y,x=np.unravel_index(np.argmax(blur(np.minimum(L,2000),6)),L.shape); print('sun az px',x,'el',90-y/2048*180,'median',np.median(L),'p99',np.percentile(L,99))
    a=np.roll(a,2048-x,axis=1)                                    # sun at u = 0.5
    k=.24/np.median(L[:900]); a=a*k; L=(a@[.2126,.7152,.0722])[...,None]; a=np.clip(L+(a-L)*1.35,0,None)*np.array([.93,1.0,1.06]); print('gain',k)
    a=np.minimum(a/(1+a),.94)                                     # shader undoes this: v = s / (1 - s)
    a=np.clip(enc(np.clip(a,0,1)),0,1); im=Image.fromarray((a*255+.5).astype(np.uint8),'RGB')
    for w,h,s,q in ((4096,1056,'hi',86),(2048,528,'lo',76)):
        p=f'{O}sky-{s}.webp'; im.resize((w,h),Image.LANCZOS).save(p,'WEBP',quality=q,method=6); print(p,os.path.getsize(p)//1024)
if __name__=='__main__':
    w=sys.argv[1:] or ['ground','sky']
    if 'ground' in w:
        ground('grass','Grass004/*Color.jpg','Grass004/*Displacement.jpg',(.112,.150,.040),sat=.92,flat=.9)
        ground('dirt','farm_soil/*diff_2k.jpg','farm_soil/*disp_2k.png',(.185,.122,.073),sat=.95,flat=.95,contrast=.95,cav=.8,stones=('dry_ground_rocks/*diff_2k.jpg','dry_ground_rocks/*disp_2k.png'))
        ground('gravel','rocky_gravel/*diff_2k.jpg','rocky_gravel/*disp_2k.png',(.33,.300,.250),sat=.10,flat=.8,contrast=.8,cav=.6)
        ground('rock','rock_face_03/*diff_2k.jpg','rock_face_03/*disp_2k.png',(.29,.275,.245),sat=.35,flat=.8,contrast=1.1)
        ground('litter','leaves_forest_ground/*diff_2k.jpg','leaves_forest_ground/*disp_2k.png',(.115,.074,.040),sat=.8,flat=.85)
    if 'sky' in w: sky()
