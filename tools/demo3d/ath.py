"""Blender objects for the athlete: body (matte mannequin with working-muscle glow), shorts, shoes, eyes."""
import bpy, numpy as np
from rigx import *
def compact(faces):
    idx=np.unique(np.concatenate([np.array(f) for f in faces])); m={int(a):i for i,a in enumerate(idx)}; return idx,[[m[a] for a in f] for f in faces]
fb=[f for g,f in F if g in('body','helper-l-eye','helper-r-eye')]
ft=[f for g,f in F if g=='helper-tights' and V[f,2].mean()<1.082 and V[f,2].mean()>.60]
bidx,fb=compact(fb); tidx,ft=compact(ft)
HID=lambda f,X:all(.69<X[i,2]<(1.062 if X[i,1]>.02 else 1.045) and abs(X[i,0])<.27 for i in f)
def vnorm(X,faces):
    N=np.zeros_like(X)
    for f in faces: 
        c=np.cross(X[f[1]]-X[f[0]],X[f[2]]-X[f[0]]); N[f]+=c
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
B=Mush(V[bidx],fb,WS[bidx],6)
Tn=vnorm(V[tidx],ft); Vt=V[tidx].copy(); A_=adj(ft,len(Vt))
for _ in range(6): Vt=A_@Vt
hem=np.clip((.86-Vt[:,2])/.24,0,1)[:,None]; Vt=Vt+Tn*(.012+.010*hem)
from scipy.spatial import cKDTree as _KD
_Nb0=vnorm(V[bidx],fb); _kd=_KD(V[bidx])
for _ in range(3):
    _,_i=_kd.query(Vt,k=5); _dd=np.einsum('ijk,ijk->ij',Vt[:,None]-V[bidx][_i],_Nb0[_i]).min(1); Vt=Vt+Tn*np.clip(.013-_dd,0,.05)[:,None]; Vt=.6*Vt+.4*(A_@Vt)
_w=np.clip((Vt[:,2]-.93)/.06,0,1)[:,None]; _,_i=_kd.query(Vt,k=5); _t=(V[bidx][_i]+_Nb0[_i]*.0085).mean(1); _t[:,2]=Vt[:,2]; Vt=Vt*(1-_w)+_t*_w
_c={}
for f in ft:
    for a,b in zip(f,f[1:]+f[:1]): k=(min(a,b),max(a,b)); _c[k]=_c.get(k,0)+1
_b=np.array(sorted({i for k,v in _c.items() if v==1 for i in k})); 
for i in _b: Vt[i,2]=1.068 if Vt[i,2]>.85 else .615
# leg weights only follow thigh/pelvis
TT=Mush(Vt,ft,WS[tidx],16)
RB=V[bidx]
def ell(c,r,both=True,front=None):
    x=RB.copy(); 
    if both: x[:,0]=np.abs(x[:,0])
    d=np.sqrt((((x-np.array(c))/np.array(r))**2).sum(1)); return np.clip((1.18-d)/.36,0,1)
Nb=vnorm(RB,fb)
def ss(a): return a*a*(3-2*a)
def cap(a,b,r):
    x=RB.copy(); x[:,0]=np.abs(x[:,0]); a=np.array(a);b=np.array(b); t=np.clip(((x-a)@(b-a))/((b-a)@(b-a)),0,1); d=np.linalg.norm(x-(a+t[:,None]*(b-a)),axis=1); return np.clip((r*1.25-d)/(r*.75),0,1)
SH,EL,WR=J['upperarm01.L'],J['lowerarm01.L'],J['wrist.L']; HP,KN=J['upperleg01.L'],J['lowerleg01.L']
fr_=np.clip(-Nb[:,1]*2+.6,0,1); bk=np.clip(Nb[:,1]*2+.5,0,1)
# elbow-flexion side of the upper arm (biceps) vs the back (triceps), from the rest elbow bend
bend=n(n(WR-EL)-n(EL-SH)*(n(WR-EL)@n(EL-SH))); Nm=Nb.copy(); Nm[:,0]=np.where(RB[:,0]<0,-Nb[:,0],Nb[:,0]); bf=Nm@bend
MUS={
 'chest':ss(np.maximum(ell((.085,-.11,1.375),(.105,.09,.075)),ell((.15,-.08,1.40),(.06,.07,.05))))*fr_,
 'upperchest':ss(ell((.095,-.09,1.405),(.115,.10,.055)))*fr_,
 'frontdelt':ss(ell(tuple(SH+np.array([.012,-.045,.0])),(.05,.05,.07)))*fr_,
 'reardelt':ss(ell(tuple(SH+np.array([.012,.05,.0])),(.062,.055,.062)))*bk,
 'upperback':ss(ell((.075,.10,1.40),(.085,.07,.10)))*bk,
 'lats':ss(np.maximum(ell((.125,.06,1.27),(.075,.09,.14)),ell((.075,.09,1.18),(.07,.06,.12))))*np.clip(bk+np.clip(Nm[:,0]*1.6-.5,0,1),0,1),
 'biceps':ss(cap(SH+(EL-SH)*.40,SH+(EL-SH)*.80,.060))*np.clip(bf*2.4+.1,0,1),
 'triceps':ss(cap(SH+(EL-SH)*.30,SH+(EL-SH)*.70,.060))*np.clip(-bf*2.4-.1,0,1),
 'glutes':ss(ell((.09,.085,.93),(.10,.09,.10)))*bk,
 'hams':ss(cap(HP+(KN-HP)*.25,KN+(HP-KN)*.12,.10))*bk,
}
def _tr(k):
    from scipy.spatial import cKDTree
    d,i=cKDTree(RB).query(Vt,k=6); return MUS[k][i].mean(1)
def mesh(name,X,faces,mat,sub=1):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in X],[],faces); me.polygons.foreach_set('use_smooth',[True]*len(faces)); me.materials.append(mat)
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    if sub: m=o.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=sub
    return o
def setv(o,X): o.data.vertices.foreach_set('co',np.asarray(X,np.float32).ravel()); o.data.update()
def shoes(mats):
    """shoe shape from the foot itself: voxel blob, smoothed, flat sole; rigid on the foot bone"""
    out={}
    for sd in 'LR':
        ids=[i for i,v in enumerate(RB) if v[2]<.112 and (v[0]>0)==(sd=='L') and abs(v[0])>.05]; s=set(ids); m={a:i for i,a in enumerate(ids)}
        fs=[[m[a] for a in f] for f in fb if all(a in s for a in f)]
        X=RB[ids].copy(); X+=Nb[ids]*.012
        me=bpy.data.meshes.new('sh'); me.from_pydata([tuple(p) for p in X],[],fs); o=bpy.data.objects.new('shoe'+sd,me); bpy.context.scene.collection.objects.link(o)
        so=o.modifiers.new('so','SOLIDIFY'); so.thickness=.02; so.offset=-1
        rm=o.modifiers.new('r','REMESH'); rm.mode='VOXEL'; rm.voxel_size=.005
        sm=o.modifiers.new('m','SMOOTH'); sm.factor=.7; sm.iterations=34
        dg=bpy.context.evaluated_depsgraph_get(); me2=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
        Y=np.array([v.co[:] for v in me2.vertices]); Y[:,2]=np.maximum(Y[:,2],-.012)
        fl=Y[:,2]<.016; c=Y[fl].mean(0); Y[fl,:2]=c[:2]+(Y[fl,:2]-c[:2])*1.045
        me2.vertices.foreach_set('co',Y.astype(np.float32).ravel()); me2.materials.clear(); me2.materials.append(mats[0]); me2.materials.append(mats[1])
        for p in me2.polygons: p.use_smooth=True; p.material_index=1 if np.mean([Y[i,2] for i in p.vertices])<.012 else 0
        o=bpy.data.objects.new('shoe'+sd,me2); bpy.context.scene.collection.objects.link(o); out[sd]=o
    return out
