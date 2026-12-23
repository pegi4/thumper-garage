import json,numpy as np,sys
from where import DL
def prim(asset,node,p):
    d=f'{DL}ph/{asset}/'; g=json.load(open(d+asset+'.gltf'))
    buf=np.memmap(d+g['buffers'][0]['uri'],np.uint8,'r')
    n=next(n for n in g['nodes'] if n['name']==node); pr=g['meshes'][n['mesh']]['primitives'][p]
    def acc(i):
        a=g['accessors'][i]; bv=g['bufferViews'][a['bufferView']]; t={5126:np.float32,5123:np.uint16,5125:np.uint32}[a['componentType']]; c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        o=bv.get('byteOffset',0)+a.get('byteOffset',0); return np.frombuffer(buf[o:o+a['count']*c*t().nbytes].tobytes(),t).reshape(-1,c)
    A=pr['attributes']; return acc(A['POSITION']),acc(A['NORMAL']),acc(A.get('TEXCOORD_0',A['POSITION'])),acc(pr['indices']).reshape(-1,3),n.get('translation',[0,0,0])
def comps(P,I):
    """connected components after welding equal positions"""
    _,w=np.unique(np.round(P*2e4).astype(np.int64)@np.array([1,1<<21,1<<42],dtype=np.int64),return_inverse=True); w=w.ravel()
    T=w[I]; m=w.max()+1; e=np.concatenate([T[:,[0,1]],T[:,[1,2]]]); L=np.arange(m)
    while True:
        a,b=L[e[:,0]],L[e[:,1]]; d=a!=b
        if not d.any(): break
        lo,hi=np.minimum(a[d],b[d]),np.maximum(a[d],b[d]); np.minimum.at(L,hi,lo)
        while True:
            J=L[L]
            if (J==L).all(): break
            L=J
    _,l=np.unique(L,return_inverse=True); return l.max()+1,l[w]
if __name__=='__main__':
    for a,n in (('fir_tree_01','fir_tree_01_a_LOD0'),('fir_tree_01','fir_tree_01_c_LOD0'),('fir_sapling_medium','fir_sapling_medium_a_LOD0')):
        for p in range(4):
            try: P,N,U,I,t=prim(a,n,p)
            except IndexError: break
            k,l=comps(P,I); c=np.bincount(l); print(n,p,len(P),'comps',k,'sizes',np.percentile(c,[5,50,95]).astype(int),c.max(),'t',t)
