import json,subprocess,os
from where import DL as R
for a in ['fern_02','fir_sapling','fir_sapling_medium','fir_tree_01','grass_medium_01','grass_medium_02','nettle_plant','shrub_01','shrub_02','shrub_03','shrub_04','weed_plant_02','tree_small_02','island_tree_01','moss_01']:
    j=json.load(open(R+f'meta/f_{a}.json'))
    ks=[k for k in j if 'alpha' in k.lower() or 'mask' in k.lower() or 'opac' in k.lower()]
    print(a,[k for k in j],ks)
    for k in ks:
        for r in ('2k','1k'):
            if r in j[k]:
                f=j[k][r].get('png') or j[k][r].get('jpg');
                subprocess.run(['curl','-s','-A','asset-fetch/1.0',f['url'],'-o',R+f'ph/{a}/textures/{k}_{r}.'+f['url'].split('.')[-1]]); break
        # also 2k diffuse/nor for plants
