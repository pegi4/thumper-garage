import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from bl import *
s=reset(24)
L=[('fern_02',{'fern':'Alpha_2k.png'}),('nettle_plant',{'nettle':'Alpha_2k.png'}),('shrub_01',{'shrub':'Alpha_2k.png'}),('shrub_02',{'shrub':'Alpha_2k.png'}),('shrub_03',{'shrub':'Alpha_2k.png'}),('shrub_04',{'shrub':'Alpha_2k.png'}),('weed_plant_02',{'weed':'Alpha_2k.png'}),('grass_medium_01',{'grass':'Alpha_2k.png'}),('grass_medium_02',{'grass':'Alpha_2k.png'}),('fir_sapling',{'twigs':'twigs_alpha_2k.png'})]
for a,al in L:
    for o in list(bpy.data.objects):
        if o.name!='cam': bpy.data.objects.remove(o)
    obs=load(a,al); flat(obs); lo,hi=bounds(obs); print(a,[o.name for o in obs],lo,hi)
    w=max(hi[0]-lo[0],(hi[2]-lo[2])*2)*1.05; c=(lo+hi)/2
    B=camera(c,(0,1,0),(0,0,1),w,w/2,1000,500); col,n,ao,al=shoot(B)
    save('look_'+a,srgb(col)*al[...,None]+(1-al[...,None])*.75)
