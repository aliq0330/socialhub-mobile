import bpy, bmesh, math, os
from mathutils import Vector, Matrix, Euler
import os; R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))+'/'
F=R+'assets/fonts/games/'
OUT=R+'.expo/renkli-mockup/'; os.makedirs(OUT,exist_ok=True)
def lin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]+[1]
_m={}
def M(h,rough=.28,metal=0,coat=.5,emit=0,alpha=1,bump=None):
    k=(h,rough,metal,coat,emit,alpha,bump)
    if k in _m: return _m[k]
    m=bpy.data.materials.new(h); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; I=b.inputs
    I['Base Color'].default_value=lin(h); I['Roughness'].default_value=rough; I['Metallic'].default_value=metal
    I['Coat Weight'].default_value=coat; I['Coat Roughness'].default_value=.08
    if not metal and alpha==1: I['Subsurface Weight'].default_value=.12; I['Subsurface Radius'].default_value=(.12,.08,.08); I['Subsurface Scale'].default_value=.4
    if emit: I['Emission Color'].default_value=lin(h); I['Emission Strength'].default_value=emit
    if alpha<1: I['Transmission Weight'].default_value=1-alpha; I['IOR'].default_value=1.3
    if bump:
        n=m.node_tree.nodes; v=n.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=bump; bp=n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.55; bp.inputs['Distance'].default_value=.05
        tc=n.new('ShaderNodeTexCoord'); m.node_tree.links.new(tc.outputs['Object'],v.inputs['Vector']); m.node_tree.links.new(v.outputs['Distance'],bp.inputs['Height']); m.node_tree.links.new(bp.outputs['Normal'],I['Normal'])
    _m[k]=m; return m
GOLD=lambda:M('#FFC02E',.2,.75,.6)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); _m.clear()
def fin(o,mat,loc=(0,0,0),rot=(0,0,0),scale=(1,1,1),smooth=True):
    o.location=loc; o.rotation_euler=[math.radians(a) for a in rot]; o.scale=scale if hasattr(scale,'__len__') else (scale,)*3
    if mat and hasattr(o.data,'materials'): o.data.materials.clear(); o.data.materials.append(mat)
    if smooth and o.type=='MESH': o.data.shade_smooth()
    return o
def mesh(name,v,f):
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],f); me.update(); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); return o
def box(s,mat,loc=(0,0,0),rot=(0,0,0),bevel=.08,seg=6):
    bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object; o.scale=s; bpy.ops.object.transform_apply(location=False,rotation=False)
    b=o.modifiers.new('b','BEVEL'); b.width=min(bevel,min(s)*.49); b.segments=seg; b.limit_method='NONE'
    return fin(o,mat,loc,rot)
def sph(r,mat,loc=(0,0,0),scale=(1,1,1),rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=32,radius=r); return fin(bpy.context.object,mat,loc,rot,scale)
def lathe(p,mat,loc=(0,0,0),rot=(0,0,0),scale=1,n=64):
    v=[];f=[]
    for r,z in p:
        for i in range(n): a=2*math.pi*i/n; v.append((r*math.cos(a),r*math.sin(a),z))
    for j in range(len(p)-1):
        for i in range(n): k=(i+1)%n; f.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    f.append(tuple(range(n))[::-1]); f.append(tuple((len(p)-1)*n+i for i in range(n)))
    return fin(mesh('l',v,f),mat,loc,rot,scale)
def cyl(r,h,mat,loc=(0,0,0),rot=(0,0,0),bevel=.05):
    b=min(bevel,h/2,r); q=[(0.0001,-h/2)]
    for i in range(7): a=math.pi/2*i/6; q.append((r-b+b*math.sin(a),-h/2+b-b*math.cos(a)))
    q+=[(x,-z) for x,z in reversed(q)]
    return lathe(q,mat,loc,rot)
def smoothp(p,n=8):
    out=[]
    for i in range(len(p)-1):
        a,b,c,d=p[max(i-1,0)],p[i],p[i+1],p[min(i+2,len(p)-1)]
        for k in range(n):
            t=k/n; out.append(tuple(.5*((2*b[j])+(-a[j]+c[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(-a[j]+3*b[j]-3*c[j]+d[j])*t**3) for j in range(len(b))))
    out.append(tuple(p[-1])); return out
def slathe(p,mat,loc=(0,0,0),rot=(0,0,0),scale=1): return lathe([(max(r,.0001),z) for r,z in smoothp(p)],mat,loc,rot,scale)
def tor(Rr,r,mat,loc=(0,0,0),rot=(0,0,0),scale=(1,1,1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=Rr,minor_radius=r,major_segments=96,minor_segments=24); return fin(bpy.context.object,mat,loc,rot,scale)
def tube(pts,r,mat,closed=False,loc=(0,0,0),rot=(0,0,0),radii=None):
    c=bpy.data.curves.new('t','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=8; c.use_fill_caps=True; s=c.splines.new('NURBS' if False else 'POLY'); s.points.add(len(pts)-1)
    for i,p in enumerate(pts): s.points[i].co=(*p,1); s.points[i].radius=radii[i] if radii else 1
    s.use_cyclic_u=closed; s.use_smooth=True; o=bpy.data.objects.new('t',c); bpy.context.collection.objects.link(o); fin(o,mat,loc,rot)
    if not closed:
        for e,q in ((pts[0],0),(pts[-1],-1)):
            k=sph(r*(radii[q] if radii else 1)*1.0,mat); k.parent=o; k.location=e
    return o
def extr(pts,depth,mat,loc=(0,0,0),rot=(90,0,0),bevel=.05,scale=1,holes=()):
    c=bpy.data.curves.new('e','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; c.extrude=max(depth/2-bevel,0.001); c.bevel_depth=bevel; c.bevel_resolution=5; c.offset=-bevel
    for q in (pts,*holes):
        s=c.splines.new('POLY'); s.points.add(len(q)-1)
        for i,p in enumerate(q): s.points[i].co=(p[0],p[1],0,1)
        s.use_cyclic_u=True; s.use_smooth=True
    o=bpy.data.objects.new('e',c); bpy.context.collection.objects.link(o); return fin(o,mat,loc,rot,scale)
def text(t,font,size,depth,mat,loc=(0,0,0),rot=(90,0,0),bevel=.02):
    c=bpy.data.curves.new('x','FONT'); c.body=t; c.font=bpy.data.fonts.load(F+font+'.ttf'); c.size=size; c.extrude=max(depth/2-bevel,.001); c.bevel_depth=bevel; c.bevel_resolution=4; c.align_x='CENTER'; c.align_y='CENTER'
    o=bpy.data.objects.new('x',c); bpy.context.collection.objects.link(o); fin(o,mat); bpy.context.view_layer.update()
    b=[Vector(p) for p in o.bound_box]; cx=(min(p.x for p in b)+max(p.x for p in b))/2; cy=(min(p.y for p in b)+max(p.y for p in b))/2
    e=bpy.data.objects.new('g',None); bpy.context.collection.objects.link(e); o.parent=e; o.location=(-cx,-cy,0); fin(e,None,loc,rot); return e
def grp(objs,loc=(0,0,0),rot=(0,0,0),scale=1):
    e=bpy.data.objects.new('g',None); bpy.context.collection.objects.link(e)
    for o in objs:
        if o.parent is None: o.parent=e
    return fin(e,None,loc,rot,scale)
def heart(s=1,n=60): return [(s*.0625*16*math.sin(t)**3, s*.0625*(13*math.cos(t)-5*math.cos(2*t)-2*math.cos(3*t)-math.cos(4*t))) for t in [2*math.pi*i/n for i in range(n)]]
def spade(s=1):
    h=[(x,-y) for x,y in heart(s)]; h=[(x,y+.05*s) for x,y in h]
    return h
def star(r=1,k=.5,n=5,rot=90): return [((r if i%2==0 else r*k)*math.cos(math.radians(rot+i*180/n)),(r if i%2==0 else r*k)*math.sin(math.radians(rot+i*180/n))) for i in range(2*n)]
def soft(p,it=3):
    for _ in range(it): p=[q for i in range(len(p)) for q in ((.75*p[i][0]+.25*p[(i+1)%len(p)][0],.75*p[i][1]+.25*p[(i+1)%len(p)][1]),(.25*p[i][0]+.75*p[(i+1)%len(p)][0],.25*p[i][1]+.75*p[(i+1)%len(p)][1]))]
    return p
def rrect(w,h,r,n=8):
    o=[]
    for cx,cy,a in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        o+=[(cx+r*math.cos(math.radians(a+90*i/n)),cy+r*math.sin(math.radians(a+90*i/n))) for i in range(n+1)]
    return o
def circ(r,n=48,cx=0,cy=0): return [(cx+r*math.cos(2*math.pi*i/n),cy+r*math.sin(2*math.pi*i/n)) for i in range(n)]
def die(s,mat,pip,loc=(0,0,0),rot=(0,0,0)):
    o=[box((s,s,s),mat,bevel=s*.2)]; g=s*.25; q=s/2; r=s*.095
    P={1:[(0,0)],2:[(-g,-g),(g,g)],3:[(-g,-g),(0,0),(g,g)],4:[(-g,-g),(g,g),(-g,g),(g,-g)],5:[(-g,-g),(g,g),(-g,g),(g,-g),(0,0)],6:[(-g,-g),(-g,0),(-g,g),(g,-g),(g,0),(g,g)]}
    for n,fn in ((5,lambda a,b:(a,-q,b)),(6,lambda a,b:(a,b,q)),(3,lambda a,b:(q,a,b)),(4,lambda a,b:(-q,a,b)),(2,lambda a,b:(a,q,b)),(1,lambda a,b:(a,b,-q))):
        for a,b in P[n]:
            p=fn(a,b); k=[.35 if abs(abs(c)-q)<1e-6 else 1 for c in p]; o.append(sph(r,pip,p,k))
    return grp(o,loc,rot)
def pawn(mat,loc=(0,0,0),s=1,rot=(0,0,0)):
    return slathe([(0,0),(.36,0),(.42,.06),(.40,.16),(.27,.26),(.18,.5),(.145,.72),(.24,.76),(.24,.82),(.16,.85),(.24,.93),(.285,1.08),(.24,1.24),(.12,1.33),(0,1.35)],mat,loc,rot,s)
def glb(p,mat=None):
    b=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=R+p); return [o for o in bpy.data.objects if o not in b]
def aim(o,t): o.rotation_euler=(Vector(t)-o.location).to_track_quat('-Z','Y').to_euler()
def area(loc,size,power,color,t=(0,0,0)):
    l=bpy.data.lights.new('a','AREA'); l.shape='DISK'; l.size=size; l.energy=power; l.color=lin(color)[:3]; o=bpy.data.objects.new('a',l); bpy.context.collection.objects.link(o); o.location=loc; aim(o,t); return o
def bounds(cam):
    dg=bpy.context.evaluated_depsgraph_get(); mw=cam.matrix_world.inverted(); xs=[];ys=[];ws=[]
    for o in bpy.context.scene.objects:
        if o.type not in('MESH','CURVE','FONT') or o.hide_render: continue
        e=o.evaluated_get(dg); me=e.to_mesh()
        if me is None: continue
        T=mw@o.matrix_world; W=o.matrix_world
        st=max(1,len(me.vertices)//900)
        for vi in range(0,len(me.vertices),st):
            v=me.vertices[vi]
            p=T@v.co; xs.append(p.x/-p.z); ys.append(p.y/-p.z); ws.append(W@v.co)
        e.to_mesh_clear()
    return min(xs),max(xs),min(ys),max(ys),ws
def shoot(name,res=520,yaw=-18,pitch=18,fov=16,samples=30,rim='#B57BFF',pad=1.04,fixed=None,threads=2,gain=1):
    sc=bpy.context.scene; bpy.context.view_layer.update()
    cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); bpy.context.collection.objects.link(cam); sc.camera=cam; cam.data.angle=math.radians(fov)
    d=Vector((math.sin(math.radians(yaw))*math.cos(math.radians(pitch)),-math.cos(math.radians(yaw))*math.cos(math.radians(pitch)),math.sin(math.radians(pitch))))
    rot=(-d).to_track_quat('-Z','Y'); cam.rotation_euler=rot.to_euler(); T=math.tan(math.radians(fov)/2)
    if fixed: cam.location=d*(fixed/T); size=fixed; ctr=Vector((0,0,0))
    else:
        ctr=Vector((0,0,0)); dist=12
        cam.location=ctr+d*dist; bpy.context.view_layer.update(); ws=bounds(cam)[4]
        mn=[min(w[i] for w in ws) for i in range(3)]; mx=[max(w[i] for w in ws) for i in range(3)]; ctr=Vector([(a+b)/2 for a,b in zip(mn,mx)]); size=max(b-a for a,b in zip(mn,mx))/2; dist=size/T*1.5
        for _ in range(6):
            cam.location=ctr+d*dist; bpy.context.view_layer.update(); x0,x1,y0,y1,_w=bounds(cam)
            r=rot.to_matrix(); ctr=ctr+(r.col[0]*((x0+x1)/2)+r.col[1]*((y0+y1)/2))*dist; dist*=max(x1-x0,y1-y0)*pad/(2*T)
        cam.location=ctr+d*dist
    s=size; k=s*s*.6*gain
    rr=Matrix.Rotation(math.radians(yaw),3,'Z')
    P=lambda x,y,z: ctr+rr@Vector((x*s,y*s,z*s))
    area(P(-3.2,-3.6,4.2),4*s,520*k,'#FFF6E8',ctr); area(P(3.8,-2.2,1.2),3.4*s,150*k,'#FFE3F4',ctr)
    area(P(2.6,3.2,2.6),2.6*s,520*k,rim,ctr); area(P(-3.2,2.6,.6),2.2*s,260*k,'#7FE3FF',ctr); area(P(0,-1.5,-4),4*s,90*k,'#FFD6A8',ctr)
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.82,.8,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.5*gain
    sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.cycles.max_bounces=6; sc.cycles.use_adaptive_sampling=True
    sc.render.threads_mode='FIXED'; sc.render.threads=threads
    sc.render.film_transparent=True; sc.render.resolution_x=sc.render.resolution_y=res; sc.view_settings.view_transform='Standard'; sc.view_settings.look='None'
    sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'; sc.render.filepath=OUT+name+'.png'; bpy.ops.render.render(write_still=True)
def puffy(pts,h,mat,loc=(0,0,0),rot=(90,0,0),scale=1,c=(0,0),rings=14,flat=1.0):
    n=len(pts); v=[(c[0],c[1],h),(c[0],c[1],-h)]; f=[]
    idx=lambda s,k,i:2+s*rings*n+(k-1)*n+i%n
    for s in(1,-1):
        for k in range(1,rings+1):
            t=math.sin(math.pi/2*k/rings); z=h*math.sqrt(max(0,1-t*t))**flat
            for p in pts: v.append((c[0]+(p[0]-c[0])*t,c[1]+(p[1]-c[1])*t,s*z))
    for s in(0,1):
        for i in range(n):
            q=(s,idx(s,1,i),idx(s,1,i+1)); f.append(q if s==0 else q[::-1])
            for k in range(1,rings): q=(idx(s,k,i),idx(s,k+1,i),idx(s,k+1,i+1),idx(s,k,i+1)); f.append(q if s==0 else q[::-1])
    o=mesh('p',v,f); m=o.modifiers.new('w','WELD'); m.merge_threshold=.002; return fin(o,mat,loc,rot,scale)
