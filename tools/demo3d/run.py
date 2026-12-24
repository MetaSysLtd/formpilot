"""python3 run.py <exercise> still 0,0.5,1   |   python3 run.py <exercise> film"""
import sys
import ex as X, time, numpy as np
from ex import *
name=sys.argv[1]; mode=sys.argv[2]
e=getattr(X,name)(); e.build(); at=Athlete(e.mus); room(e.cam,e.tgt,e.lens,getattr(e,'wall',2.3))
def info(p): return {k:{a:(round(float(b),0) if np.ndim(b)==0 else np.round(b,2).tolist()) for a,b in v.items() if a in('elbow','knee','twist','utw','wristbend','over','E')} for k,v in p.info.items()}
os.makedirs(os.getcwd()+f'/out/{name}',exist_ok=True)
if mode=='still':
    w=int(sys.argv[4]) if len(sys.argv)>4 else 640; render_cfg(w,w*9//16,int(os.environ.get("SPP","6")))
    for t in [float(x) for x in sys.argv[3].split(',')]:
        p=e.pose(t); at.set(p,.55+.45*t); print(t,info(p)); t0=time.time(); sc.render.filepath=os.getcwd()+f'/out/{name}/s_{t:.2f}.png'; bpy.ops.render.render(write_still=True); print('sec',time.time()-t0)

if mode=='film':
    import cv2
    W_,H_=960,540; N=72; ease=lambda u: .5-.5*math.cos(math.pi*u); d=os.getcwd()+f'/out/{name}/f'; os.makedirs(d,exist_ok=True)
    def shot(t,f): at.set(e.pose(t),.5+.5*t); sc.render.filepath=f; bpy.ops.render.render(write_still=True); return cv2.imread(f)
    sc.render.use_border=False
    render_cfg(320,180,4); ims=[shot(t,f'/tmp/{name}_p.png').astype(np.int16) for t in(0,.2,.4,.6,.8,1)]
    D=np.max([np.abs(a-ims[0]).max(2) for a in ims[1:]],0); ys,xs=np.where(cv2.morphologyEx((D>10).astype(np.uint8),cv2.MORPH_OPEN,np.ones((2,2)))>0)
    x0,x1,y0,y1=max(xs.min()-6,0)/320,min(xs.max()+7,320)/320,max(ys.min()-6,0)/180,min(ys.max()+7,180)/180
    render_cfg(W_,H_,40); sc.cycles.adaptive_threshold=.02
    bf=os.getcwd()+f'/out/{name}/base.png'; base=shot(0,bf).astype(np.float32)
    render_cfg(W_,H_,9); sc.cycles.adaptive_threshold=.08; r=sc.render; r.use_border=True; r.use_crop_to_border=False; r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=x0,x1,1-y1,1-y0
    print('border',round(x1-x0,2),round(y1-y0,2)); box_=np.zeros((H_,W_),np.float32); box_[int(y0*H_)+3:int(y1*H_)-3,int(x0*W_)+3:int(x1*W_)-3]=1; box_=cv2.GaussianBlur(box_,(0,0),2)*(box_>0)
    for k in range(N):
        o=f'{d}/{k:03d}.png'
        if os.path.exists(o): continue
        t0=time.time(); im=shot(ease(k/(N-1)),f'/tmp/{name}_r.png').astype(np.float32); df=cv2.blur(np.abs(im-base).max(2),(5,5)); m=cv2.GaussianBlur(cv2.dilate(np.clip((df-2.5)/4,0,1),np.ones((9,9))),(0,0),2.5)*box_; m=m[...,None]
        cv2.imwrite(o,np.clip(base*(1-m)+im*m+.5,0,255).astype(np.uint8)); print('f',k,round(time.time()-t0,1),flush=True)
    print('DONE',flush=True)
