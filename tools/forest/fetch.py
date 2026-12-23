import json,os,subprocess,sys
from where import DL as R
UA='asset-fetch/1.0'
M={'fern_02':'1k','grass_medium_01':'1k','grass_medium_02':'1k','shrub_01':'1k','shrub_02':'1k','shrub_03':'1k','shrub_04':'1k','nettle_plant':'1k','weed_plant_02':'1k','dry_branches_medium_01':'1k','dead_tree_trunk':'1k','tree_stump_01':'1k','rock_moss_set_01':'1k','fir_sapling':'1k','fir_sapling_medium':'1k','tree_small_02':'1k','island_tree_01':'1k','fir_tree_01':'1k','root_cluster_02':'1k','moss_01':'1k'}
T=['asphalt_02','asphalt_04','worn_asphalt','forest_leaves_02','leaves_forest_ground','forrest_ground_01','forest_leaves_04','pine_bark','bark_brown_02','bark_platanus','brown_mud_leaves_01','knotted_pine_bark']
jobs=[]
for a,r in M.items():
    f=R+f'meta/f_{a}.json'
    if not os.path.exists(f): subprocess.run(['curl','-s','-A',UA,f'https://api.polyhaven.com/files/{a}','-o',f])
    x=json.load(open(f))['gltf'][r]['gltf']; d=R+'ph/'+a+'/'
    jobs.append((x['url'],d+a+'.gltf'))
    for k,v in x['include'].items():
        assert '..' not in k; jobs.append((v['url'],d+k))
for a in T:
    f=R+f'meta/t_{a}.json'
    subprocess.run(['curl','-s','-A',UA,f'https://api.polyhaven.com/files/{a}','-o',f])
    j=json.load(open(f)); d=R+'ph/tex/'
    for k in ('Diffuse','nor_gl','Rough','Displacement','AO'):
        if k in j: jobs.append((j[k]['2k']['jpg']['url'],d+f'{a}_{k}.jpg'))
f=R+'meta/h.json'; subprocess.run(['curl','-s','-A',UA,'https://api.polyhaven.com/files/misty_pines','-o',f])
jobs.append((json.load(open(f))['hdri']['2k']['hdr']['url'],R+'ph/misty_pines_2k.hdr'))
jobs.append((json.load(open(f))['hdri']['8k']['hdr']['url'],R+'ph/misty_pines_8k.hdr')) if 0 else None
for a in ['LeafSet024','LeafSet006','LeafSet007','LeafSet014','LeafSet011','LeafSet019','LeafSet010','LeafSet021','ScatteredLeaves001','ScatteredLeaves006','Foliage001','Foliage003','AsphaltDamageSet001']:
    jobs.append((f'https://ambientcg.com/get?file={a}_2K-PNG.zip',R+f'acg/{a}.zip'))
with open(R+'meta/dl.txt','w') as o:
    for u,p in filter(None,jobs):
        if os.path.exists(p) and os.path.getsize(p)>0: continue
        os.makedirs(os.path.dirname(p),exist_ok=True); o.write(f'url="{u}"\noutput="{p}"\n')
subprocess.run(['curl','-sL','--fail','--parallel','--parallel-max','8','-A',UA,'-K',R+'meta/dl.txt'])
for _,p in filter(None,jobs):
    if not os.path.exists(p): print('missing',p)
