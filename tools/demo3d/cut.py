"""python3 cut.py <exercise> ...   joins the rendered frames into demos/<exercise>.mp4 and .jpg"""
import sys,cv2,numpy as np,subprocess,os,json
T={'leg_press_high':(3,1,2,.5)}; OX={}  # shift of the 16:10 crop, in pixels
FP=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../demos/')
def mid(a,b):
    ga,gb=[cv2.cvtColor(x,cv2.COLOR_BGR2GRAY) for x in(a,b)]; d=cv2.DISOpticalFlow_create(2); f=d.calc(ga,gb,None); g=d.calc(gb,ga,None); h,w=ga.shape; X,Y=np.meshgrid(np.arange(w,dtype=np.float32),np.arange(h,dtype=np.float32))
    A=cv2.remap(a,X-f[...,0]*.5,Y-f[...,1]*.5,cv2.INTER_LINEAR); B=cv2.remap(b,X-g[...,0]*.5,Y-g[...,1]*.5,cv2.INTER_LINEAR); return cv2.addWeighted(A,.5,B,.5,0)
for n in sys.argv[1:]:
    F=[cv2.imread(f'out/{n}/f/{k:03d}.png') for k in range(72)]; up,ho,dn,re=T.get(n,(2,1,3,.5))
    x=48+OX.get(n,0); F=[f[:,x:x+864] for f in F]; slow=list(F); fast=[]
    for i in range(48):
        x=i*71/47; k=int(x); r=x-k; fast.append(F[k] if r<.25 else F[min(k+1,71)] if r>.75 else mid(F[k],F[k+1]))
    a,b=(fast,slow[::-1]) if up<dn else (slow,fast[::-1]); seq=a+[F[-1]]*int(24*ho)+b+[F[0]]*int(24*re)
    p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s','864x540','-r','24','-i','-','-c:v','libx264','-preset','veryslow','-crf','21','-pix_fmt','yuv420p','-movflags','+faststart','-an',FP+n+'.mp4'],stdin=subprocess.PIPE)
    for f in seq: p.stdin.write(f.tobytes())
    p.stdin.close(); p.wait(); cv2.imwrite(FP+n+'.jpg',F[0],[cv2.IMWRITE_JPEG_QUALITY,84]); print(n,len(seq)/24,os.path.getsize(FP+n+'.mp4')//1024,'KB',os.path.getsize(FP+n+'.jpg')//1024)
