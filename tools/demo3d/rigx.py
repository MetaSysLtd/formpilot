import numpy as np, scipy.sparse as sp
from body import *
def n(v): v=np.asarray(v,float); return v/np.linalg.norm(v)
def rot(ax,a):
    ax=n(ax); K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
def minrot(a,b):
    a=n(a);b=n(b);c=np.cross(a,b);s=np.linalg.norm(c);d=a@b
    if s<1e-8: return np.eye(3)
    return rot(c/s,np.arctan2(s,d))
def logm(R):
    a=np.arccos(np.clip((np.trace(R)-1)/2,-1,1))
    if a<1e-6: return np.zeros(3)
    return a/(2*np.sin(a))*np.array([R[2,1]-R[1,2],R[0,2]-R[2,0],R[1,0]-R[0,1]])
def slerp(A,B,t):
    w=logm(B@A.T); a=np.linalg.norm(w); return A if a<1e-7 else rot(w,a*t)@A
def fr(u,h):
    u=n(u); h=n(h-u*(h@u)); return np.stack([u,h,np.cross(u,h)],1)
# joints not resolved -> midpoints
for sd in 'LR':
    for m,(a,b) in MID.items():
        k=m+'.'+sd
        if k not in J: J[k]=(J[a+'.'+sd]+J[b+'.'+sd])/2
order=[];
def add(b):
    if b in order: return
    p=rig[b]['parent']
    if p: add(p)
    order.append(b)
for b in rig: add(b)
for b in order:
    if b not in J: J[b]=J[rig[b]['parent']]
JP=J
# weights
bi={b:i for i,b in enumerate(order)}
def up(b):
    while b not in bi: b=b.split('-')[0]+'-1'+b[-2:] if 0 else {'toe':'foot'}.get(b[:3],'root')+(b[-2:] if b[:3]=='toe' else '')
    return b
WM=np.zeros((len(V),len(order)))
for b,l in W.items():
    if not l: continue
    i=bi[up(b)]; a=np.array(l); np.add.at(WM[:,i],a[:,0].astype(int),a[:,1])
s=WM.sum(1); WM[s==0,bi['root']]=1; WM/=WM.sum(1,keepdims=True)
WS=sp.csr_matrix(WM)
# rest frames
RF={}
for sd,sg in (('L',1),('R',-1)):
    S_,E_,W_=J['upperarm01.'+sd],J['lowerarm01.'+sd],J['wrist.'+sd]
    pole=n(E_-(S_+W_)/2); u=n(E_-S_); f=n(W_-E_)
    k=J['finger3-1.'+sd]; fwd=n(k-W_); side=J['finger2-1.'+sd]-J['finger5-1.'+sd]; side=n(side-fwd*(side@fwd))
    nn=np.cross(fwd,side); tip=J['finger3-3.'+sd]-k
    if nn@tip<0: nn=-nn
    H_,K_,A_=J['upperleg01.'+sd],J['lowerleg01.'+sd],J['foot.'+sd]
    RF[sd]=dict(u=u,f=f,h=n(np.cross(u,-pole)),lu=np.linalg.norm(E_-S_),lf=np.linalg.norm(W_-E_),hand=np.stack([fwd,side,nn],1),
        tu=n(K_-H_),tf=n(A_-K_),th=n(np.cross(n(K_-H_),[0,1,0])),ltu=np.linalg.norm(K_-H_),ltf=np.linalg.norm(A_-K_),hl=np.linalg.norm(k-W_))
def ik(S,T,pole,l1,l2):
    d=T-S; L=np.linalg.norm(d); Lm=(l1+l2)*.9995; st=L>Lm; 
    if st: d=d*Lm/L; L=Lm
    u=d/L; a=(l1*l1-l2*l2+L*L)/(2*L); r=np.sqrt(max(l1*l1-a*a,0)); p=np.asarray(pole,float)-S if 0 else np.asarray(pole,float); p=n(p-u*(p@u))
    return S+u*a+p*r, S+d, p, st
GRIP=.085; PALM=.034
class Pose:
    """P: hip(xyz), Rh (pelvis rot), Rc (chest rot), Rhd (head rot); arms{sd:(grip point, elbow pole, fwd or None, side)}, legs{sd:(ankle, knee pole, foot fwd, foot up)}"""
    def __init__(s): s.arm={};s.leg={};s.Rh=s.Rc=np.eye(3);s.Rhd=None;s.hip=(J['upperleg01.L']+J['upperleg01.R'])/2;s.clav={'L':(0,0),'R':(0,0)};s.curl=1.0;s.info={}
def solve(p):
    R={};P={}; hc=(J['upperleg01.L']+J['upperleg01.R'])/2
    Rhd=p.Rc if p.Rhd is None else p.Rhd
    sp_={'spine05':.12,'spine04':.35,'spine03':.62,'spine02':.88,'spine01':1.}; nk={'neck01':.25,'neck02':.5,'neck03':.75,'head':1.}
    pre={}
    for b in order:
        par=rig[b]['parent']; base=b[:-2] if b[-2:] in('.L','.R') else b; sd=b[-1]
        if not par: R[b]=p.Rh; P[b]=np.asarray(p.hip)+p.Rh@(J[b]-hc); continue
        P[b]=P[par]+R[par]@(J[b]-J[par]); r=R[par]
        if base in sp_: r=slerp(p.Rh,p.Rc,sp_[base])
        elif base in nk: r=slerp(p.Rc,Rhd,nk[base])
        elif base=='clavicle':
            sg=1 if sd=='L' else -1; e,pr=p.clav[sd]; r=r@rot([0,1,0],-sg*e)@rot([0,0,1],-sg*pr)
        elif base=='upperarm01' and sd in p.arm:
            g,pole,fwd,side=p.arm[sd]; q=RF[sd]; S0=P[b]
            side=n(side); f=None if fwd is None else n(fwd); T=np.array(g,float)
            for _ in range(12):
                ff=f if f is not None else n(T-(pre.get('E'+sd,S0) if _ else S0))
                fw=n(ff-side*(ff@side)); c=np.stack([fw,side,np.cross(fw,side)*np.sign(np.linalg.det(q['hand']))],1)
                wr=np.array(g)-c[:,0]*GRIP-c[:,2]*PALM
                E_,wr2,po,st=ik(S0,wr,pole,q['lu'],q['lf']); pre['E'+sd]=E_; T=wr2 if f is None else T
                if f is None: T=E_+(wr2-E_)*2
            u=n(E_-S0); fo=n(wr2-E_); h=n(np.cross(u,-po)); hr=q['h']
            Rf=fr(u,h)@fr(q['u'],hr).T; Rsw=minrot(R[par]@q['u'],u)@R[par]; 
            tw=logm(Rf@Rsw.T)@u
            R[b]=rot(u,tw*.45)@Rsw; pre['ua'+sd]=Rf; Rl=fr(fo,h)@fr(q['f'],hr).T; pre['la'+sd]=Rl
            Rhn=c@q['hand'].T; tw2=logm(Rhn@(minrot(Rhn@q['f'],fo)@Rhn).T)@fo if 0 else None
            Ra=minrot(Rhn@q['f'],fo)@Rhn; t=logm(Ra@Rl.T)@fo; pre['lb'+sd]=rot(fo,t*.6)@Rl; pre['hd'+sd]=Rhn; pre['tw'+sd]=np.degrees(t)
            p.info[sd]=dict(elbow=np.degrees(np.arccos(np.clip(-u@fo,-1,1))),E=E_,S=S0,W=wr2,over=st,twist=np.degrees(t),utw=np.degrees(tw),wristbend=np.degrees(np.arccos(np.clip(c[:,0]@fo,-1,1)))); continue
        elif base=='upperarm02' and sd in p.arm: r=pre['ua'+sd]
        elif base=='lowerarm01' and sd in p.arm: r=pre['la'+sd]
        elif base=='lowerarm02' and sd in p.arm: r=pre['lb'+sd]
        elif base=='wrist' and sd in p.arm: r=pre['hd'+sd]
        elif base.startswith('finger') and sd in p.arm:
            fi,k=int(base[6]),int(base[-1]); hnd=RF[sd]['hand']; ax=np.cross(hnd[:,0],hnd[:,2])
            if fi>1: r=R[par]@rot(ax,np.radians([62,78,45][k-1])*p.curl)
            else: r=R[par]@(rot(hnd[:,0],np.radians(-38)*np.sign(np.linalg.det(hnd)))@rot(ax,np.radians(22)) if k==1 else rot(np.cross(n(J['finger1-3.'+sd]-J['finger1-2.'+sd]),hnd[:,2]*.35-hnd[:,1]),np.radians([0,42,46][k-1])))
        elif base=='upperleg01' and sd in p.leg:
            an,pole,ff,fu=p.leg[sd]; q=RF[sd]; K,A2,po,st=ik(P[b],np.array(an,float),pole,q['ltu'],q['ltf'])
            u=n(K-P[b]); fo=n(A2-K); h=n(np.cross(u,-po)); Rf=fr(u,h)@fr(q['tu'],q['th']).T
            Rsw=minrot(R[par]@q['tu'],u)@R[par]; tw=logm(Rf@Rsw.T)@u; r=rot(u,tw*.5)@Rsw; pre['ul'+sd]=Rf; pre['ll'+sd]=fr(fo,h)@fr(q['tf'],q['th']).T
            ff=n(ff); fu=np.array(fu,float); fu=n(fu-ff*(fu@ff)); pre['ft'+sd]=np.stack([np.cross(fu,ff),-ff,fu],1)
            p.info['k'+sd]=dict(knee=np.degrees(np.arccos(np.clip(-u@fo,-1,1))),K=K,over=st)
        elif base=='upperleg02' and sd in p.leg: r=pre['ul'+sd]
        elif base in('lowerleg01','lowerleg02') and sd in p.leg: r=pre['ll'+sd]
        elif base=='foot' and sd in p.leg: r=pre['ft'+sd]
        R[b]=r
    return R,P
def quat(R):
    K=np.array([[R[0,0]-R[1,1]-R[2,2],0,0,0],[R[0,1]+R[1,0],R[1,1]-R[0,0]-R[2,2],0,0],[R[0,2]+R[2,0],R[1,2]+R[2,1],R[2,2]-R[0,0]-R[1,1],0],[R[2,1]-R[1,2],R[0,2]-R[2,0],R[1,0]-R[0,1],np.trace(R)]])/3
    w,v=np.linalg.eigh(K); q=v[[3,0,1,2],-1]; return q if q[0]>=0 else -q
def qmul(a,b): return np.stack([a[...,0]*b[...,0]-(a[...,1:]*b[...,1:]).sum(-1),*(a[...,:1]*b[...,1:]+b[...,:1]*a[...,1:]+np.cross(a[...,1:],b[...,1:])).T],-1)
def skin(R,P,Vr=None,ws=None):
    Vr=V if Vr is None else Vr; ws=WS if ws is None else ws
    q=np.zeros((len(order),4)); d=np.zeros((len(order),4))
    for i,b in enumerate(order):
        a=quat(R[b]); par=rig[b]['parent']
        if par and a@q[bi[par]]<0: a=-a
        q[i]=a; t=P[b]-R[b]@J[b]; d[i]=.5*qmul(np.r_[0,t][None],a[None])[0]
    Q=ws@q; D_=ws@d; m=np.linalg.norm(Q,axis=1,keepdims=True); Q/=m; D_/=m
    qv=Q[:,1:]; w=Q[:,:1]
    ro=lambda x: x+2*np.cross(qv,np.cross(qv,x)+w*x)
    t=2*(w*D_[:,1:]-D_[:,:1]*qv+np.cross(qv,D_[:,1:]))
    return ro(Vr)+t, ro
def adj(faces,N):
    e=set()
    for f in faces:
        for a,b in zip(f,f[1:]+f[:1]): e.add((a,b)); e.add((b,a))
    e=np.array(list(e)); A=sp.csr_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(N,N)); dg=np.asarray(A.sum(1)).ravel(); dg[dg==0]=1
    iso=sp.diags((np.asarray(A.sum(1)).ravel()==0).astype(float)); M=sp.diags(1/dg)@A+iso; return .5*M+.5*sp.identity(N)
class Mush:
    def __init__(s,Vr,faces,ws,it=14): s.V=Vr;s.A=adj(faces,len(Vr));s.it=it;s.ws=ws;s.d=Vr-s.sm(Vr)
    def sm(s,X):
        for _ in range(s.it): X=s.A@X
        return X
    def __call__(s,R,P): X,ro=skin(R,P,s.V,s.ws); return s.sm(X)+ro(s.d)
