import bpy,sys,math,os,json,numpy as np
from mathutils import Vector,Matrix
bpy.ops.wm.read_factory_settings(use_empty=True)
from ath import *
from ath import _tr
sc=bpy.context.scene
def mat(name,col,rough=.5,metal=0,spec=.5,coat=0,**k):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    b.inputs['Specular IOR Level'].default_value=spec; b.inputs['Coat Weight'].default_value=coat; return m
def hx(h): c=[int(h[i:i+2],16)/255 for i in(1,3,5)]; return tuple(x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in c)
M=dict(pad=mat('pad',hx('#14191c'),.48),padt=mat('padt',hx('#0E7F86'),.5),steel=mat('steel',hx('#3a444a'),.38,.75),chrome=mat('chrome',hx('#c9d1d4'),.18,1),
 rubber=mat('rubber',hx('#15191b'),.62),shoe=mat('shoe',hx('#e9eded'),.55),sole=mat('sole',hx('#c5cccd'),.6),cable=mat('cable',hx('#0b0d0e'),.45),frame=mat('frame',hx('#222b30'),.42,.5),
 shorts=mat('shorts',hx('#12666d'),.82,0,.25),plate=mat('plate',hx('#8d989c'),.35,.8),rope=mat('rope',hx('#d8d2c2'),.9))
def body_mat(name='body',base='#938d87',ro=.42,gl=.34):
    m=mat(name,hx(base),ro,0,.45); nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Subsurface Weight'].default_value=.0
    a=nt.nodes.new('ShaderNodeAttribute'); a.attribute_name='mus'
    mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs['A'].default_value=(*hx(base),1); mx.inputs['B'].default_value=(*hx('#dd3208'),1)
    nt.links.new(a.outputs['Fac'],mx.inputs['Factor']); nt.links.new(mx.outputs['Result'],b.inputs['Base Color'])
    b.inputs['Emission Color'].default_value=(*hx('#ff3c08'),1)
    ml=nt.nodes.new('ShaderNodeMath'); ml.operation='MULTIPLY'; ml.inputs[1].default_value=gl; ml.name='glow'
    nt.links.new(a.outputs['Fac'],ml.inputs[0]); nt.links.new(ml.outputs[0],b.inputs['Emission Strength']); return m
def link(o): sc.collection.objects.link(o); return o
def tomat(o,m,smooth=True):
    o.data.materials.clear(); o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth=smooth
    return o
def frame3(x,z):
    z=Vector(z).normalized(); x=Vector(x); x=(x-z*x.dot(z)).normalized(); y=z.cross(x); return Matrix((x,y,z)).transposed().to_4x4()
def box(size,m,loc=(0,0,0),x=(1,0,0),z=(0,0,1),bev=.012,seg=4):
    me=bpy.data.meshes.new('b'); s=[a/2 for a in size]
    vs=[(i*s[0],j*s[1],k*s[2]) for i in(-1,1) for j in(-1,1) for k in(-1,1)]
    me.from_pydata(vs,[],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]); o=link(bpy.data.objects.new('b',me)); o.matrix_world=Matrix.Translation(loc)@frame3(x,z)
    if bev: b=o.modifiers.new('v','BEVEL'); b.width=bev; b.segments=seg; b.harden_normals=False
    return tomat(o,m)
def cyl(a,b,r,m,seg=28,cap=.0):
    a=Vector(a);b=Vector(b); me=bpy.data.meshes.new('c'); L=1.
    vs=[(r*math.cos(2*math.pi*i/seg),r*math.sin(2*math.pi*i/seg),z) for z in(-.5,.5) for i in range(seg)]
    fs=[(i,(i+1)%seg,seg+(i+1)%seg,seg+i) for i in range(seg)]+[tuple(range(seg))[::-1],tuple(range(seg,2*seg))]
    me.from_pydata(vs,[],fs); o=link(bpy.data.objects.new('c',me)); tomat(o,m)
    for p in me.polygons[-2:]: p.use_smooth=False
    o['kind']=1; place(o,a,b); return o
def place(o,a,b):
    a=Vector(a);b=Vector(b); d=b-a; q=d.to_track_quat('Z','Y').to_matrix().to_4x4(); o.matrix_world=Matrix.Translation((a+b)/2)@q@Matrix.Diagonal((1,1,max(d.length,1e-4),1))
def join(parts,name):
    dg=bpy.context.evaluated_depsgraph_get(); V_=[];F_=[];mi=[];ms=[]
    for o in parts:
        me=o.evaluated_get(dg).to_mesh(); mw=o.matrix_world; k=len(V_); V_+= [tuple(mw@v.co) for v in me.vertices]
        m=o.data.materials[0]; 
        if m not in ms: ms.append(m)
        for p in me.polygons: F_.append([k+i for i in p.vertices]); mi.append((ms.index(m),p.use_smooth))
    for o in parts: bpy.data.objects.remove(o)
    me=bpy.data.meshes.new(name); me.from_pydata(V_,[],F_); [me.materials.append(m) for m in ms]
    for p,(i,s) in zip(me.polygons,mi): p.material_index=i; p.use_smooth=s
    o=link(bpy.data.objects.new(name,me)); return o
def dumbbell(w=.045,r=.052):
    ps=[cyl((0,0,-.075),(0,0,.075),.0155,M['chrome'])]
    for s in(-1,1):
        ps.append(cyl((0,0,s*.066),(0,0,s*(.066+.012)),.03,M['chrome']))
        o=cyl((0,0,s*.078),(0,0,s*(.078+w)),r,M['rubber'],40); o.data.transform(o.matrix_world.copy()); o.matrix_world=Matrix(); b=o.modifiers.new('v','BEVEL'); b.width=.009;b.segments=3; bpy.context.view_layer.update(); ps.append(o)
        ps.append(cyl((0,0,s*(.078+w-.001)),(0,0,s*(.078+w+.0015)),r*.55,M['plate'],40))
    bpy.context.view_layer.update(); return join(ps,'db')
def orient(o,loc,z,x=(1,0,0)):
    if abs(Vector(z).normalized().dot(Vector(x).normalized()))>.98: x=(0,1,0)
    o.matrix_world=Matrix.Translation(Vector(loc))@frame3(x,z)
def area(loc,tgt,size,e,col=(1,1,1),sy=None):
    l=bpy.data.lights.new('a','AREA'); l.energy=e; l.color=col; l.size=size
    if sy: l.shape='RECTANGLE'; l.size_y=sy
    o=link(bpy.data.objects.new('a',l)); d=Vector(tgt)-Vector(loc); o.matrix_world=Matrix.Translation(loc)@d.to_track_quat('-Z','Y').to_matrix().to_4x4(); return o
def room(cam,tgt,lens=50,wall=2.3):
    """floor + wall behind the subject as seen from the camera"""
    c=bpy.data.cameras.new('c'); c.lens=lens; o=link(bpy.data.objects.new('c',c)); d=Vector(tgt)-Vector(cam); o.matrix_world=Matrix.Translation(cam)@d.to_track_quat('-Z','Y').to_matrix().to_4x4(); sc.camera=o
    fl=mat('floor',hx('#2a3034'),.7,0,.35); nt=fl.node_tree; b=nt.nodes['Principled BSDF']; tc=nt.nodes.new('ShaderNodeTexCoord'); vo=nt.nodes.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value=95
    rp=nt.nodes.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].position=.10; rp.color_ramp.elements[0].color=(*hx('#4c565b'),1); rp.color_ramp.elements[1].position=.16; rp.color_ramp.elements[1].color=(*hx('#262c30'),1)
    nt.links.new(tc.outputs['Object'],vo.inputs['Vector']); nt.links.new(vo.outputs['Distance'],rp.inputs['Fac']); nt.links.new(rp.outputs['Color'],b.inputs['Base Color'])
    f=box((14,14,.02),fl,(0,0,-.0245),bev=0)
    h=Vector((d.x,d.y,0)).normalized(); wl=mat('wall',hx('#5b6a75'),.85,0,.2); wp=Vector((tgt[0],tgt[1],0))+h*wall
    box((16,.05,6),wl,(wp.x,wp.y,3),x=(-h.y,h.x,0),bev=0); box((16,.03,.10),mat('skirt',hx('#1c2327'),.6),(wp.x-h.x*.04,wp.y-h.y*.04,.035),x=(-h.y,h.x,0),bev=.004)
    r=Vector((h.y,-h.x,0)); t=Vector(tgt)
    area(t-h*2.2-r*2.0+Vector((0,0,2.3)),t,1.1,150,(1,.965,.92)); area(t-h*2.6+r*2.4+Vector((0,0,1.2)),t,2.2,24,(.86,.94,1))
    area(t+h*1.5+r*1.5+Vector((0,0,2.2)),t,1.0,130,(.72,.95,1)); area(t+h*1.5-r*1.8+Vector((0,0,2.0)),t,1.0,85,(1,.93,.86))
    area(wp-h*.9+Vector((0,0,3.4)),wp+Vector((0,0,.9)),3.,170,(.80,.93,1))
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(*hx('#8fa3ad'),1); w.node_tree.nodes['Background'].inputs[1].default_value=.22
def render_cfg(w=1280,h=720,spp=24):
    sc.render.engine='CYCLES'; c=sc.cycles; c.device='CPU'; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.05; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.max_bounces=4; c.diffuse_bounces=2; c.glossy_bounces=2; c.transmission_bounces=0; c.caustics_reflective=False; c.caustics_refractive=False
    sc.render.resolution_x=w; sc.render.resolution_y=h; sc.render.resolution_percentage=100; sc.render.use_persistent_data=True; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.compression=30
    sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Punchy'; sc.view_settings.exposure=float(os.environ.get('EXP','.5'))
class Athlete:
    def __init__(s,muscles):
        s.o=mesh('body',RB,[f for f in fb if not HID(f,RB)],body_mat()); s.sh=mesh('shorts',Vt,ft,body_mat('sh2','#12666d',.8,.25)); so=s.sh.modifiers.new('t','SOLIDIFY'); so.thickness=.004; so.offset=-1
        s.shoe=shoes((M['shoe'],M['sole'])); s.w=np.zeros(len(RB))
        for k,a in muscles.items(): s.w=np.maximum(s.w,MUS[k]*a)
        s.at=s.o.data.attributes.new('mus','FLOAT','POINT'); s.sw=np.zeros(len(Vt))
        for k in ('glutes','hams'):
            if k in muscles: s.sw=np.maximum(s.sw,_tr(k)*.85*muscles[k])
        s.a2=s.sh.data.attributes.new('mus','FLOAT','POINT')
    def set(s,p,glow=1.):
        R,P=solve(p); setv(s.o,B(R,P)); setv(s.sh,TT(R,P)); s.at.data.foreach_set('value',(s.w*glow).astype(np.float32)); s.o.data.update(); s.a2.data.foreach_set('value',(s.sw*glow).astype(np.float32)); s.sh.data.update()
        for sd in 'LR':
            r=R['foot.'+sd]; t=P['foot.'+sd]-r@J['foot.'+sd]; m=Matrix([[*r[i],t[i]] for i in range(3)]+[[0,0,0,1]]); s.shoe[sd].matrix_world=m
        return R,P
