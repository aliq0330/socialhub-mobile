"""Körebe, step 1: the owner's palace set (one mesh, 1.17 million triangles) as light pieces and as pictures of its front (docs/KOREBE.md).
Usage: python pieces.py <decor set .glb> <work folder>   -> <work>/split.blend, pieces.npz, front_{base,normal,mr}.png
"""
import bpy, math, numpy as np, os, subprocess, sys
from mathutils import Vector
W,H=2944,1536; X0,X1=-.98,.98; Z0=-.5113; Z1=Z0+(X1-X0)*H/W
SET,WORK=sys.argv[1:3]; mode=sys.argv[3] if len(sys.argv)>3 else ''
if not mode:
    os.makedirs(WORK,exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SET)
    ob=[o for o in bpy.data.objects if o.type=='MESH'][0]
    bpy.context.view_layer.objects.active=ob; ob.select_set(True)
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-6); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
    # the pieces are recognised by their place on the sheet: x and z (up) of the lower left and the upper right corner
    B=dict(curtain=(.353,.031,.636,.478),lattice=(-.171,.058,.096,.477),arch=(.101,.057,.371,.472),lantern=(-.243,-.308,-.082,.045),star=(.629,.114,.941,.449),carpet=(-.954,-.282,-.25,.015),spandrel=(.345,-.291,.587,.003),grid=None,rosette=(.71,-.276,.89,-.094),column=(-.307,.032,-.181,.483),frieze=(-.066,-.143,.321,.003),bracket=(.594,-.246,.802,.017),wainscot=(-.618,.055,-.308,.245),moulding=(-.055,-.242,.403,-.181),capital=(.828,-.097,.939,.013),plaster=(-.945,.057,-.625,.446))
    for o in [o for o in bpy.data.objects if o.type=='MESH']:
        c=[o.matrix_world@Vector(v) for v in o.bound_box]; q=(min(v.x for v in c),min(v.z for v in c),max(v.x for v in c),max(v.z for v in c))
        o.name=next((k for k,b in B.items() if b and all(abs(p-r)<.012 for p,r in zip(q,b))),f'p{len(o.data.polygons)}')
    bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/split.blend')
    # each picture in a Blender of its own, all at once
    jobs=[subprocess.Popen([sys.executable,os.path.abspath(__file__),SET,WORK,m]) for m in ('mesh','base','normal','mr')]
    sys.exit(max(j.wait() for j in jobs))
bpy.ops.wm.open_mainfile(filepath=f'{WORK}/split.blend'); s=bpy.context.scene
if mode=='mesh':
    BUD=dict(curtain=1500,lattice=2600,arch=2600,lantern=1500,star=760,rosette=420,column=420,frieze=170,spandrel=600,bracket=420,wainscot=230,moulding=90,capital=300)
    out={}
    objs=[o for o in bpy.data.objects if o.type=='MESH']
    bpy.ops.object.select_all(action='DESELECT')
    cu=[o for o in objs if o.name=='curtain' or o.name in('p12796','p7968','p6424','p4496','p3446')]
    # the folds of the curtain that came as pieces of their own go with it
    for o in cu: o.select_set(True)
    bpy.context.view_layer.objects.active=bpy.data.objects['curtain']; bpy.ops.object.join()
    for n,t in BUD.items():
        o=bpy.data.objects[n]; m=o.data
        bpy.context.view_layer.objects.active=o
        d=o.modifiers.new('d','DECIMATE'); 
        # what looks backwards is dropped first
        nv=len(m.polygons); no=np.empty(nv*3); m.polygons.foreach_get('normal',no); no=no.reshape(-1,3)
        import bmesh
        bm=bmesh.new(); bm.from_mesh(m); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.normal.y>.35],context='FACES'); bm.to_mesh(m); bm.free()
        d.ratio=min(1,t/len(m.polygons)); 
        dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg).to_mesh(); e.calc_loop_triangles()
        v=np.array([x.co for x in e.vertices]); f=np.array([x.vertices for x in e.loop_triangles])
        fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12
        f=f[fn[:,1]<.5]
        u=np.unique(f); r=np.full(len(v),-1); r[u]=np.arange(len(u)); v=v[u]; f=r[f]
        out[n+'_v']=v.astype(np.float32); out[n+'_f']=f.astype(np.int32); print(n,len(f),len(v),v.min(0).round(3),v.max(0).round(3),flush=True)
    np.savez(f'{WORK}/pieces.npz',**out)
else:
    s.render.engine='CYCLES'; s.cycles.samples=6; s.cycles.use_denoising=False; s.cycles.max_bounces=0
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=X1-X0; co=bpy.data.objects.new('c',c); s.collection.objects.link(co); co.location=((X0+X1)/2,-5,(Z0+Z1)/2); co.rotation_euler=(math.pi/2,0,0); s.camera=co
    s.view_settings.view_transform='Raw' if mode!='base' else 'Standard'
    mat=[m for m in bpy.data.materials if m.users and m.use_nodes][0]; nt=mat.node_tree; bs=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]
    em=nt.nodes.new('ShaderNodeEmission'); outn=[n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'][0]
    if mode=='base': nt.links.new(bs.inputs['Base Color'].links[0].from_socket,em.inputs[0])
    elif mode=='mr':
        cb=nt.nodes.new('ShaderNodeCombineColor'); 
        for a,b in(('Roughness',1),('Metallic',2)):
            i=bs.inputs[a]
            if i.links: nt.links.new(i.links[0].from_socket,cb.inputs[b])
            else: cb.inputs[b].default_value=i.default_value
        nt.links.new(cb.outputs[0],em.inputs[0])
    else:
        sp=nt.nodes.new('ShaderNodeSeparateXYZ'); g=nt.nodes.new('ShaderNodeNewGeometry')
        nl=bs.inputs['Normal'].links; nt.links.new(nl[0].from_socket if nl else g.outputs['Normal'],sp.inputs[0]); cb=nt.nodes.new('ShaderNodeCombineColor')
        for k,(ax,sg) in enumerate((('X',.5),('Z',.5),('Y',-.5))):
            ma=nt.nodes.new('ShaderNodeMath'); ma.operation='MULTIPLY_ADD'; ma.inputs[1].default_value=sg; ma.inputs[2].default_value=.5; nt.links.new(sp.outputs[ax],ma.inputs[0]); nt.links.new(ma.outputs[0],cb.inputs[k])
        nt.links.new(cb.outputs[0],em.inputs[0])
    nt.links.new(em.outputs[0],outn.inputs[0])
    s.world=bpy.data.worlds.new('w'); s.render.film_transparent=True
    s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
    s.render.resolution_x=W; s.render.resolution_y=H; s.render.filepath=f'{WORK}/front_{mode}.png'; bpy.ops.render.render(write_still=True)
