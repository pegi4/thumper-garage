import sys, json
from PIL import Image
import numpy as np
root=sys.argv[1]
pts={'P90579160':{'racing_red_tank_side':(2150,1075),'racing_red_tail':(1450,1370),'grill_mineralgrey_matt':(2620,1330),'silencer_body':(1250,1870),'engine_black':(2150,1800)},
     'P90579158':{'lightwhite_tank_side':(2150,1075),'racingblue_lower_fairing':(2500,1480),'racingblue_tail':(1450,1370),'rim_red':(3080,2160)},
     'P90579159':{'blackstorm_tank_side':(2150,1075),'blackstorm_tail':(1450,1370),'grill':(2620,1330)}}
out={}
for f,d in pts.items():
    a=np.asarray(Image.open(f'{root}/raw/press-fullres/{f}.jpg').convert('RGB')).astype(float)
    for k,(x,y) in d.items():
        p=a[y-12:y+13,x-12:x+13].reshape(-1,3); m=np.median(p,0); s=p.std(0).mean()
        out[f'{f}:{k}']={'px':[x,y],'srgb':'#%02x%02x%02x'%tuple(int(round(v)) for v in m),'patch_sd':round(float(s),1)}
print(json.dumps(out,indent=1))
