from scene import *
def lerp(a,b,t): return np.array(a,float)*(1-t)+np.array(b,float)*t
def basis(up,front):  # chest frame from body-up and body-front world vectors
    z=n(up); y=-n(np.array(front,float)-z*(np.array(front,float)@z)); return np.stack([np.cross(y,z),y,z],1)
def shoulders(p):
    R,P=solve(p); return {s:P['upperarm01.'+s] for s in 'LR'}
sgn={'L':1,'R':-1}
def bench(parts_angle,loc,seat=True): pass
class Ex: labels=('LIFT','HOLD','LOWER','RESET'); tempo=(2,1,3,.5); lens=50
# ---------- lying presses ----------
class db_bench_press(Ex):
    labels=('PRESS','HOLD','LOWER','RESET'); mus={'chest':1,'frontdelt':.55,'triceps':.5}; cam=(1.85,-2.95,1.80); tgt=(-.10,0,.58); lens=42
    inc=0
    def build(s):
        m=M; L=1.26; box((L,.29,.075),m['pad'],(-.36,0,.425),bev=.03); box((L-.06,.20,.02),m['frame'],(-.36,0,.378),bev=.004)
        for x in(.12,-.84):
            box((.06,.06,.36),m['frame'],(x,0,.19),bev=.006); box((.07,.46,.045),m['frame'],(x,0,.01),bev=.008)
        box((.92,.05,.05),m['frame'],(-.36,0,.13),bev=.006); s.db={k:dumbbell() for k in 'LR'}
        s.up=np.array([-1,0,0.]); s.fr=np.array([0,0,1.]); s.hip=np.array([.02,0,.565])
    def base(s):
        p=Pose(); p.Rh=p.Rc=basis(s.up,s.fr); p.hip=s.hip; p.Rhd=basis(s.up-s.fr*.20,s.fr)
        for k in 'LR': p.leg[k]=((.50,sgn[k]*.27,.088),(.5,sgn[k]*.25,1),(1,sgn[k]*.22,0),(0,0,1)); p.clav[k]=(0,-.10)
        return p
    def pose(s,t):
        p=s.base(); sh=shoulders(p)
        dn=np.cross(s.up,[0,1,0]) ; feet=-s.up*1.0
        feet=n(np.array([1,0,0.])) if s.inc==0 else n(np.array([1,0,-.0]))
        for k in 'LR':
            g=sgn[k]; S_=sh[k]; u=n(feet*.68+np.array([0,g*.72,0])+np.array([0,0,-.10])); E0=S_+u*RF[k]['lu']; W0=E0+np.array([0.0,-g*.015,1.])*RF[k]['lf']; G0=W0+np.array([0,0,GRIP+.0])
            G1=S_+np.array([.05,-g*.035,RF[k]['lu']+RF[k]['lf']+GRIP-.022]); 
            G=lerp(G0,G1,t); G[1]+=g*.03*math.sin(math.pi*t)
            pole=lerp(E0-(S_+W0)/2,(.45,g*.75,-.1),t); side=n(lerp((-.38,-g*1,0),(-.12,-g*1,0),t)); p.arm[k]=(G,pole,None,side); s.d(k,G,side)
        return p
    def d(s,k,G,side): orient(s.db[k],G,side,(1,0,0))
    chk=('L',)
class incline_db_press(db_bench_press):
    mus={'upperchest':1,'frontdelt':.7,'triceps':.4}; cam=(1.95,-3.15,1.75); tgt=(-.05,0,.74); inc=30; lens=41
    def build(s):
        a=math.radians(30); s.up=np.array([-math.cos(a),0,math.sin(a)]); s.fr=np.array([math.sin(a),0,math.cos(a)]); s.hip=np.array([.02,0,.60]); m=M
        c=s.hip-s.fr*.138+s.up*.43; box((.90,.29,.075),m['pad'],c,x=s.up,z=s.fr,bev=.03); box((.84,.20,.02),m['frame'],c-s.fr*.047,x=s.up,z=s.fr,bev=.004)
        z=n((-.12,0,1)); box((.36,.31,.075),m['pad'],(.13,0,.435),x=(1,0,.12),z=z,bev=.03)
        box((1.15,.05,.05),m['frame'],(-.33,0,.10),bev=.006); box((.06,.06,.34),m['frame'],(.12,0,.23),bev=.006)
        for x in(.22,-.88): box((.07,.5,.045),m['frame'],(x,0,.01),bev=.008); 
        cyl((-.80,0,.12),tuple(s.hip-s.fr*.20+s.up*.62),.024,m['steel']); cyl((-.33,0,.12),tuple(s.hip-s.fr*.20+s.up*.30),.024,m['steel']); s.db={k:dumbbell() for k in 'LR'}
# ---------- seated / pulls ----------
class incline_curl(Ex):
    labels=('CURL','SQUEEZE','LOWER','RESET'); mus={'biceps':1}; cam=(2.2,-3.0,1.45); tgt=(-.02,0,.70); lens=43
    def build(s):
        a=math.radians(60); s.up=np.array([-math.cos(a),0,math.sin(a)]); s.fr=np.array([math.sin(a),0,math.cos(a)]); s.hip=np.array([.02,0,.60]); m=M
        c=s.hip-s.fr*.138+s.up*.42; box((.90,.27,.075),m['pad'],c,x=s.up,z=s.fr,bev=.03); box((.84,.18,.02),m['frame'],c-s.fr*.047,x=s.up,z=s.fr,bev=.004)
        box((.38,.31,.075),m['pad'],(.14,0,.44),x=(1,0,.06),z=(-.06,0,1),bev=.03); box((1.0,.05,.05),m['frame'],(-.22,0,.10),bev=.006); box((.06,.06,.34),m['frame'],(.12,0,.23),bev=.006)
        for x in(.24,-.70): box((.07,.5,.045),m['frame'],(x,0,.01),bev=.008)
        cyl((-.62,0,.12),tuple(s.hip-s.fr*.20+s.up*.55),.024,m['steel']); s.db={k:dumbbell(.036,.045) for k in 'LR'}
    def pose(s,t):
        p=Pose(); p.Rh=p.Rc=basis(s.up,s.fr); p.hip=s.hip; p.Rhd=basis(s.up-s.fr*.20,s.fr)
        for k in 'LR': p.leg[k]=((.53,sgn[k]*.22,.088),(.5,sgn[k]*.2,1),(1,sgn[k]*.15,0),(0,0,1)); p.clav[k]=(-.03,-.10)
        sh=shoulders(p)
        for k in 'LR':
            g=sgn[k]; u=n((0,g*.20,-1)); E_=sh[k]+u*RF[k]['lu']; th=math.radians(12+118*t); f=n((math.sin(th),g*(.12+.22*math.sin(th)),-math.cos(th))); side=n(np.array([0,g,0])-f*(f[1]*g)); pn=np.array([math.cos(th),0,math.sin(th)])
            W_=E_+f*RF[k]['lf']; G=W_+f*GRIP+pn*PALM; p.arm[k]=(G,E_-(sh[k]+W_)/2+np.array([-.02,0,-.0]),f,side); orient(s.db[k],G,side,(1,0,0))
        return p
class lat_pulldown(Ex):
    labels=('PULL','SQUEEZE','RETURN','RESET'); mus={'lats':1,'upperback':.35,'biceps':.35}; cam=(2.5,3.0,1.75); tgt=(0,-.22,1.10); lens=35
    def build(s):
        m=M; s.hip=np.array([0,0.03,.60]); box((.36,.42,.07),m['pad'],(0,-.02,.47),bev=.028); box((.07,.07,.42),m['frame'],(0,-.05,.22),bev=.006); box((.07,1.25,.05),m['frame'],(0,-.42,.012),bev=.008); box((.55,.07,.05),m['frame'],(0,.17,.012),bev=.008)
        for sg in(-1,1): cyl((sg*.03,-.36,.715),(sg*.24,-.36,.715),.055,m['pad'],36)
        box((.05,.05,.70),m['frame'],(0,-.46,.36),bev=.006); box((.05,.12,.05),m['frame'],(0,-.41,.70),bev=.006)
        for sg in(-1,1): box((.06,.06,2.35),m['frame'],(sg*.17,-1.0,1.17),bev=.006)
        for i in range(11): box((.26,.12,.036),m['plate'] if i<7 else m['steel'],(0,-1.0,.10+i*.042),bev=.004)
        box((.42,.08,.08),m['frame'],(0,-1.0,2.36),bev=.008); box((.07,.98,.08),m['frame'],(0,-.56,2.36),bev=.008); s.pu=(0,-.20,2.27); cyl((-.02,-.20,2.27),(.02,-.20,2.27),.055,m['steel'],36); cyl((0,-1.0,.56),(0,-1.0,2.3),.004,m['cable'])
        s.c=cyl((0,0,0),(0,0,1),.0045,m['cable'],10); s.bar=[cyl((0,0,0),(0,0,1),.014,m['chrome']) for _ in range(3)]; s.gr=[cyl((0,0,0),(0,0,1),.0175,m['rubber']) for _ in range(2)]
    def pose(s,t):
        p=Pose(); a=math.radians(10); p.Rh=basis((0,math.sin(a*.6),math.cos(a*.6)),(0,-1,0)); p.Rc=basis((0,math.sin(a),math.cos(a)),(0,-1,.0)); p.Rhd=basis((0,.06,1),(0,-1,.05)); p.hip=s.hip
        for k in 'LR':
            p.leg[k]=((sgn[k]*.19,-.50,.088),(sgn[k]*.25,-1,.9),(sgn[k]*.18,-1,0),(0,0,1)); p.clav[k]=(math.radians(20*(1-t)-6*t),-.12*t)
        sh=shoulders(p); S_=sh['L']; top=np.array([.40,-.17,0]); r=RF['L']['lu']+RF['L']['lf']+GRIP-.018; top[2]=S_[2]+math.sqrt(r*r-(.40-S_[0])**2-(top[1]-S_[1])**2); bot=np.array([.40,-.175,S_[2]-.045])
        for k in 'LR':
            g=sgn[k]; G=lerp(top,bot,t); G[1]-=.035*math.sin(math.pi*t); G[0]*=g; pole=lerp((g*.9,-.25,-.2),(g*.35,.30,-1),min(1,t*1.15)); side=n((-g*1,0,-.10)); p.arm[k]=(G,pole,None,side)
        G=lerp(top,bot,t); G[1]-=.035*math.sin(math.pi*t); y,z=G[1],G[2]; place(s.bar[0],(-.30,y,z+.035),(.30,y,z+.035)); 
        for i,g in enumerate((-1,1)): place(s.bar[1+i],(g*.298,y,z+.0355),(g*.56,y,z-.045)); place(s.gr[i],(g*.33,y,z+.025),(g*.52,y,z-.033))
        place(s.c,(0,s.pu[1]+.0,s.pu[2]),(0,y,z+.04)); return p
# ---------- standing cables ----------
def tower(x,y,zp,face):
    m=M; box((.12,.12,2.3),m['frame'],(x,y,1.15),bev=.01); box((.42,.42,.05),m['frame'],(x,y,.012),bev=.01)
    d=np.array(face,float); c=np.array([x,y,zp])+d*.10; box((.10,.10,.14),m['steel'],c-d*.02,bev=.01); q=np.cross(d,[0,0,1]); w=c+d*.055; cyl(w-q*.015,w+q*.015,.036,m['chrome'],32); return w+d*.03
def handle():
    m=M; ps=[cyl((0,0,-.06),(0,0,.06),.0165,m['rubber'])]; return join(ps,'h')
class Fly(Ex):
    def cables(s): s.h={k:handle() for k in 'LR'}; s.c={k:cyl((0,0,0),(0,0,1),.0042,M['cable'],10) for k in 'LR'}; s.st={k:[cyl((0,0,0),(0,0,1),.005,M['cable'],8) for _ in range(2)] for k in 'LR'}
    def rig(s,k,G,side,pu):
        orient(s.h[k],G,side,(1,0,0)); G=np.array(G); d=n(np.array(pu)-G); a=G+d*.135
        for q,sg in zip(s.st[k],(-1,1)): place(q,G+side*sg*.058,a)
        place(s.c[k],a,pu)
class cable_crossover(Fly):
    labels=('HUG','SQUEEZE','OPEN','RESET'); mus={'chest':1,'frontdelt':.35}; cam=(1.15,-4.6,1.65); tgt=(0,.02,1.02); lens=40
    def build(s): s.pu={k:tower(sgn[k]*1.38,-.12,2.02,(-sgn[k],0,0)) for k in 'LR'}; s.cables()
    def pose(s,t):
        p=Pose(); a=math.radians(15); p.Rh=basis((0,-math.sin(a*.85),math.cos(a*.85)),(0,-1,-.2)); p.Rc=basis((0,-math.sin(a),math.cos(a)),(0,-1,-.2)); p.Rhd=basis((0,-.12,1),(0,-1,-.12)); p.hip=np.array([0,.06,.925])
        p.leg['L']=((.13,-.24,.088),(.12,-1,.05),(.10,-1,0),(0,0,1)); p.leg['R']=((-.15,.36,.118),(-.12,-1,.05),(-.18,-1,-.14),(0,0,1))
        for k in 'LR': p.clav[k]=(0,lerp(-.10,.22,t))
        sh=shoulders(p); 
        for k in 'LR':
            g=sgn[k]; q=RF[k]; r=s.reach(q,155); S_=sh[k]; d0=n((g*1,-.10,-.06)); E1=np.array([g*.035,0,1.03]); y=math.sqrt(max(r*r-(E1[0]-S_[0])**2-(E1[2]-S_[2])**2,0)); d1=n(np.array([E1[0]-S_[0],-y,E1[2]-S_[2]]))
            w=np.arccos(d0@d1); d=(math.sin((1-t)*w)*d0+math.sin(t*w)*d1)/math.sin(w); G=S_+d*r; pole=lerp((0,1,-.55),(g*1,.15,.1),t); side=n(lerp((0,-.35,1),(0,-.75,.75),t)); p.arm[k]=(G,pole,None,side); p.hold=1; f=None
            s.rig(k,G,s.perp(side,d),s.pu[k])
        return p
    def perp(s,side,d): return n(side-d*(side@d))
    def reach(s,q,deg):
        l=q['lf']+GRIP; return math.sqrt(q['lu']**2+l*l-2*q['lu']*l*math.cos(math.radians(deg)))
class cable_reverse_fly(cable_crossover):
    labels=('OPEN','SQUEEZE','RETURN','RESET'); mus={'reardelt':1,'upperback':.6}; cam=(-1.2,4.35,2.1); tgt=(0,-.10,1.0); lens=43
    def build(s): s.pu={k:tower(sgn[k]*1.38,-.42,1.46,(-sgn[k],0,0)) for k in 'LR'}; s.cables()
    def pose(s,t):
        p=Pose(); p.Rh=p.Rc=basis((0,0,1),(0,-1,0)); p.hip=np.array([0,0,.955])
        for k in 'LR': p.leg[k]=((sgn[k]*.17,.0,.088),(sgn[k]*.15,-1,0),(sgn[k]*.2,-1,0),(0,0,1)); p.clav[k]=(-.03,lerp(.20,-.28,t))
        sh=shoulders(p)
        for k in 'LR':
            g=sgn[k]; r=s.reach(RF[k],157); S_=sh[k]; d0=n((-g*.40,-1,-.03+g*.05)); d1=n((g*1,-.12,-.03)); w=np.arccos(d0@d1); d=(math.sin((1-t)*w)*d0+math.sin(t*w)*d1)/math.sin(w); G=S_+d*r
            pole=lerp((g*1,-.1,-.25),(0,1,-.25),t); side=n((0,0,1)); p.arm[k]=(G,pole,None,side); s.rig(k,G,s.perp(side,d),s.pu['R' if k=='L' else 'L'])
        return p
class face_pull(Ex):
    labels=('PULL','SQUEEZE','RETURN','RESET'); mus={'reardelt':1,'upperback':.65}; cam=(3.0,2.7,1.95); tgt=(0,-.42,1.0); lens=38
    def build(s): s.pu=tower(0,-1.62,1.68,(0,1,0)); s.rp={k:[cyl((0,0,0),(0,0,1),.0125,M['rope'],16) for _ in range(2)]+[cyl((0,0,0),(0,0,1),.024,M['rubber'],24)] for k in 'LR'}; s.c=cyl((0,0,0),(0,0,1),.0042,M['cable'],10); s.ring=cyl((0,0,0),(0,0,1),.02,M['chrome'],24)
    def pose(s,t):
        p=Pose(); a=math.radians(4); p.Rh=p.Rc=basis((0,math.sin(a),math.cos(a)),(0,-1,0)); p.Rhd=basis((0,.02,1),(0,-1,0)); p.hip=np.array([0,.02,.950]); 
        p.leg['L']=((.16,-.13,.088),(.15,-1,0),(.15,-1,0),(0,0,1)); p.leg['R']=((-.16,.16,.092),(-.15,-1,0),(-.2,-1,0),(0,0,1))
        for k in 'LR': p.clav[k]=(math.radians(lerp(2,9,t)),lerp(.24,-.26,t))
        sh=shoulders(p); mid=[]
        for k in 'LR':
            g=sgn[k]; q=RF[k]; S_=sh[k]
            u0=n((-g*.12,-1,.10)); f0=n((-g*.12,-1,.30)); u1=n((g*1,.10,.02)); f1=n((-g*.40,-.42,1))
            e=t; u=n(lerp(u0,u1,e)+np.array([0,-.35*math.sin(math.pi*e),0])*0); w=np.arccos(u0@u1); u=(math.sin((1-e)*w)*u0+math.sin(e*w)*u1)/math.sin(w)
            w=np.arccos(f0@f1); f=(math.sin((1-e)*w)*f0+math.sin(e*w)*f1)/math.sin(w); E_=S_+u*q['lu']; W_=E_+f*q['lf']
            side=n(lerp((0,.30,1),(g*.05,1,.22),t)); side=n(side-f*(side@f)); pn=np.cross(f,side)*np.sign(np.linalg.det(q['hand'])); G=W_+f*GRIP+pn*PALM; p.arm[k]=(G,E_-(S_+W_)/2,f,side)
            mid.append(G); s.g=getattr(s,'g',{}); s.g[k]=(G,side)
        c=(mid[0]+mid[1])/2; ring=c+n(np.array(s.pu)-c)*lerp(.20,.24,t); place(s.c,ring,s.pu); place(s.ring,ring-np.array([.012,0,0]),ring+np.array([.012,0,0]))
        for k in 'LR': G,side=s.g[k]; place(s.rp[k][0],ring,G-side*.055); place(s.rp[k][1],G-side*.057,G+side*.075); place(s.rp[k][2],G+side*.062,G+side*.095)
        return p
# ---------- prone ----------
class rear_delt_fly(cable_crossover):
    labels=('OPEN','SQUEEZE','LOWER','RESET'); mus={'reardelt':1,'upperback':.6}; cam=(-1.75,-2.75,2.25); tgt=(-.05,0,.64); lens=41
    def build(s):
        a=math.radians(30); s.up=np.array([math.cos(a),0,math.sin(a)]); s.fr=np.array([math.sin(a),0,-math.cos(a)]); s.hip=np.array([-.30,0,.70]); m=M; nn_=-s.fr
        c=s.hip+s.fr*.155+s.up*.34; box((.72,.28,.075),m['pad'],c,x=s.up,z=nn_,bev=.03); box((.66,.18,.02),m['frame'],c+s.fr*.047,x=s.up,z=nn_,bev=.004)
        box((1.15,.05,.05),m['frame'],(.02,0,.08),bev=.006); 
        for x in(-.50,.56): box((.07,.46,.045),m['frame'],(x,0,.01),bev=.008)
        cyl((-.12,0,.10),tuple(c+s.fr*.05-s.up*.22),.026,m['steel']); cyl((.36,0,.10),tuple(c+s.fr*.05+s.up*.18),.026,m['steel']); s.db={k:dumbbell(.026,.038) for k in 'LR'}
    def pose(s,t):
        p=Pose(); p.Rh=p.Rc=basis(s.up,s.fr); p.Rhd=basis(s.up+np.array([0,0,.0]),s.fr); p.hip=s.hip
        for k in 'LR': p.leg[k]=((-.93,sgn[k]*.20,.125),(.25,sgn[k]*.1,-1),(1,0,-.28),(0,0,1)); p.clav[k]=(0,lerp(.18,-.28,t))
        sh=shoulders(p)
        for k in 'LR':
            g=sgn[k]; r=s.reach(RF[k],160); S_=sh[k]; d0=n((0,g*.10,-1)); d1=n((.10,g*1,-.0)); w=np.arccos(d0@d1); d=(math.sin((1-t)*w)*d0+math.sin(t*w)*d1)/math.sin(w); G=S_+d*r
            pole=lerp((-.2,g*1,.1),(-.35,0,1),t); side=n(s.up-d*(s.up@d)); p.arm[k]=(G,pole,None,side); orient(s.db[k],G,side,(0,1,0))
        return p
# ---------- leg press ----------
class leg_press_high(Ex):
    labels=('LOWER','HOLD','PRESS','RESET'); tempo=(3,1,2,.5); mus={'glutes':1,'hams':1}; cam=(.95,-3.9,1.25); tgt=(.13,0,.78); lens=41
    def build(s):
        m=M; s.d=n((1,0,1)); a=math.radians(38); s.up=np.array([-math.cos(a),0,math.sin(a)]); s.fr=np.array([math.sin(a),0,math.cos(a)]); s.hip=np.array([-.33,0,.47]); 
        c=s.hip-s.fr*.152+s.up*.44; box((.92,.44,.08),m['pad'],c,x=s.up,z=s.fr,bev=.03); z=n((-.42,0,1)); box((.36,.44,.08),m['pad'],(-.21,0,.335),x=(1,0,.42),z=z,bev=.03)
        for y in(-.40,.40):
            cyl((-.06,y,.36),(1.12,y,1.54),.030,m['chrome']); box((.07,.07,1.54),m['frame'],(1.12,y,.77),bev=.008); box((.06,.06,.36),m['frame'],(-.04,y,.19),bev=.006); box((2.05,.07,.06),m['frame'],(.13,y,.012),bev=.008); box((.06,.06,.66),m['frame'],(-.86,y*.6,.36),bev=.006)
            cyl((-.262,y*.775,.30),(-.158,y*.775,.47),.016,m['rubber']); cyl((-.262,y*.775,.30),(-.262,y*.5,.27),.013,m['steel'])
        for x in(-.86,1.12): box((.07,.87,.06),m['frame'],(x,0,.012),bev=.008)
        box((.06,.6,.06),m['frame'],(-.86,0,.68),bev=.006); box((.5,.30,.05),m['frame'],(-.25,0,.25),x=(1,0,.42),z=z,bev=.006); box((.05,.05,.24),m['frame'],(-.2,0,.13),bev=.006)
        tu=np.array([-s.d[2],0,s.d[0]]); s.tu=tu; ps=[box((.62,.62,.035),m['steel'],-tu*.04,x=tu,z=-s.d,bev=.01)]
        for i in range(7): ps.append(box((.012,.56,.008),m['rubber'],-tu*.04+tu*(-.26+i*.086)-s.d*.02,x=tu,z=-s.d,bev=.002))
        for y in(-.40,.40): ps.append(box((.24,.10,.10),m['frame'],np.array([0,y,0])-tu*.352+s.d*.05,x=s.d,z=tu,bev=.012)); ps.append(box((.06,.06,.36),m['frame'],np.array([0,y,0])-tu*.19+s.d*.055,x=s.d,z=tu,bev=.008)); ps.append(cyl(np.array([0,y,0])-tu*.02+s.d*.10,np.array([0,y*1.42,0])-tu*.02+s.d*.10,.022,m['chrome'])); ps.append(cyl(np.array([0,y*1.12,0])-tu*.02+s.d*.10,np.array([0,y*1.25,0])-tu*.02+s.d*.10,.17,m['rubber'],48))
        ps.append(box((.10,.80,.06),m['frame'],-tu*.02+s.d*.055,x=tu,z=-s.d,bev=.01)); bpy.context.view_layer.update(); s.sl=join(ps,'sled')
        s.o0=np.array([.40,0,.66])
    def pose(s,t):
        p=Pose(); p.Rh=p.Rc=basis(s.up,s.fr); p.Rhd=basis(s.up+np.array([.10,0,.05]),s.fr); p.hip=s.hip; tu=s.tu; H=s.hip
        # platform line: heel contact stays on a 45 degree rail
        off=.17; A=lambda q: H+s.d*q+tu*off
        l=RF['L']['ltu']+RF['L']['ltf']; far=math.sqrt((l*.985)**2-off**2-.0); near=.60
        q=far+(near-far)*t; 
        for k in 'LR':
            an=A(q)+np.array([0,sgn[k]*.15,0]); an=np.array([an[0],-sgn[k]*0+0,an[2]]); an[1]=(1 if k=='R' else -1)*-.15 if 0 else 0
            an[1]=s.lat(k)*.155; p.leg[k]=(an,(-.35,s.lat(k)*.22,1),n(tu+np.array([0,s.lat(k)*.12,0])),-s.d); p.clav[k]=(-.05,-.05)
        c=A(q)+s.d*(.088+.006); s.sl.matrix_world=Matrix.Translation(Vector(c-tu*(-.01)-tu*.10))
        sh=shoulders(p)
        for k in 'LR': y=s.lat(k)*.31; p.arm[k]=((-.20,y,.40),(-.6,s.lat(k)*.5,-.2),None,(.6,0,1))
        return p
    def lat(s,k): return s.sgnL if k=='L' else -s.sgnL
    sgnL=1
ALL=[db_bench_press,incline_db_press,cable_crossover,lat_pulldown,face_pull,incline_curl,leg_press_high,cable_reverse_fly,rear_delt_fly]
