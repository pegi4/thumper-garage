"""Split a Poly Haven fir into its real branches: root, tip, and which twigs belong to which branch."""
import numpy as np,sys
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from comp import prim,comps
def split(asset,node,pb,pt):
    P,N,U,I,_=prim(asset,node,pb); k,l=comps(P,I); c=np.bincount(l)
    main=np.where(c>=(40 if asset=='fir_tree_01' else 60))[0]
    B=[]
    for m in main:
        v=P[l==m]; r=np.hypot(v[:,0],v[:,2]); lo,hi=v[r<np.percentile(r,12)].mean(0),v[r>np.percentile(r,90)].mean(0)
        B.append((m,lo,hi,np.linalg.norm(hi-lo),v))
    pts=np.concatenate([b[4][::4] for b in B]); own=np.concatenate([np.full(len(b[4][::4]),i) for i,b in enumerate(B)])
    def near(C):
        o=np.empty(len(C),int)
        for s in range(0,len(C),4000):
            o[s:s+4000]=own[((C[s:s+4000,None]-pts[None])**2).sum(-1).argmin(1)]
        return o
    def cent(P,l,k): c=np.bincount(l,minlength=k); return np.stack([np.bincount(l,P[:,j],k)/c for j in range(3)],-1)
    wood=near(cent(P,l,k))[l]
    Pt,Nt,Ut,It,_=prim(asset,node,pt); kt,lt=comps(Pt,It); tw=near(cent(Pt,lt,kt))[lt]
    return dict(B=B,wood=(P,N,U,I,wood),twig=(Pt,Nt,Ut,It,tw))
if __name__=='__main__':
    for a,n,pb,pt in (('fir_tree_01','fir_tree_01_a_LOD0',0,2),('fir_tree_01','fir_tree_01_c_LOD0',0,1),('fir_tree_01','fir_tree_01_b_LOD0',0,2)):
        S=split(a,n,pb,pt); B=S['B']; cnt=np.bincount(S['twig'][4],minlength=len(B))//6
        print(n,len(B),'branches');
        for i in np.argsort([-b[3] for b in B])[::6]: print('  ',i,'len %.2f h %.1f dy %.2f twigs %d'%(B[i][3],B[i][1][1],B[i][2][1]-B[i][1][1],cnt[i]))
    P,N,U,I,t=prim('fir_sapling_medium','fir_sapling_medium_b_LOD0',0); k,l=comps(P,I); c=np.bincount(l); print(np.sort(c)[::-1][:60],k)
