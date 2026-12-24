"""Athlete: MakeHuman CC0 base mesh + rig weights, skinned in numpy (dual quaternions). Blender space: Z up, faces -Y, character left = +X, metres."""
import json,gzip,numpy as np
import os
D=os.environ['MPFB_DATA'].rstrip('/')+'/'
def load():
    V=[];F=[];g=None;grp={}
    for l in open(D+'3dobjs/base.obj'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('g '): g=l.split()[1]
        elif l.startswith('f '):
            f=[int(x.split('/')[0])-1 for x in l.split()[1:]]; F.append((g,f)); grp.setdefault(g,set()).update(f)
    V=np.array(V)
    def tgt(n,w):
        for l in gzip.open(D+'targets/macrodetails/'+n+'.target.gz','rt'):
            p=l.split()
            if len(p)==4 and p[0][0]!='#': V[int(p[0])]+=w*np.array([float(x) for x in p[1:]])
    tgt('caucasian-male-young',.5); tgt('african-male-young',.25); tgt('asian-male-young',.25)
    m=.97
    tgt('universal-male-young-maxmuscle-averageweight',m); tgt('universal-male-young-averagemuscle-averageweight',1-m); tgt('caucasian-male-young',0)
    tgt('proportions/male-young-maxmuscle-averageweight-idealproportions',.75)
    V=V*.1; V=np.stack([V[:,0],-V[:,2],V[:,1]],1)
    return V,F,{k:np.array(sorted(s)) for k,s in grp.items()}
V,F,G=load()
rig=json.load(open(D+'rigs/standard/rig.default_no_toes.json')); W=json.load(open(D+'rigs/standard/weights.default.json'))['weights']
def cube(n): return V[G[n]].mean(0)
def jp(b,e='head'):
    h=rig[b][e]; s=h['strategy']
    if s=='CUBE': return cube(h['cube_name'])
    if s=='VERTEX': return V[h['vertex_index']]
    return V[h['vertex_indices']].mean(0) if 'vertex_indices' in h else None
J={}
for b in rig:
    p=jp(b); 
    if p is not None: J[b]=p
# scale to 1.80 m, feet on z=0
body=G['body']; lo=V[body,2].min(); hi=V[body,2].max(); S=1.80/(hi-lo)
def nrm(p): q=np.array(p,float)*S; q[...,2]-=lo*S; return q
V=nrm(V); J={k:nrm(v) for k,v in J.items()}
MID={'upperarm02':('upperarm01','lowerarm01'),'lowerarm02':('lowerarm01','wrist'),'upperleg02':('upperleg01','lowerleg01'),'lowerleg02':('lowerleg01','foot')}
def parent_of(b): return rig[b]['parent']
