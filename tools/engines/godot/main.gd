extends Node3D
## Twin of src/features/moderation/engines/scene.ts: the same files, colours, people and camera, drawn by Godot.

const PEOPLE := 8
const MOST := 32
const CLIPS := ["idle", "run", "jump"]
const PACE := [1.0, 1.45, 1.0]

class Person:
	var root: Node3D
	var player: AnimationPlayer
	var clip := 0

var bench: JavaScriptObject
var world := World.new(0)
var people: Array[Person] = []
var kinds: Array[PackedScene] = []
var looks: Array[ShaderMaterial] = []
var camera := Camera3D.new()
var dome := MeshInstance3D.new()
var ball := MeshInstance3D.new()
var spots := MultiMesh.new()
var yaw := 0.0
var count := 0
var drawn := 0
var size := Vector2i.ZERO

func look(name_: String, pictures := {}) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/%s.gdshader" % name_)
	for k in pictures:
		m.set_shader_parameter(k, load("res://files/" + pictures[k]))
	return m

func _ready() -> void:
	RenderingServer.set_default_clear_color(Color.BLACK)
	camera.near = 0.3
	camera.far = 700.0
	add_child(camera)
	camera.current = true
	var street: Node3D = load("res://files/street.glb").instantiate()
	add_child(street)
	var by_name := {
		"solid": look("solid", {"map": "tiles.jpg", "light": "light.jpg"}), "glow": look("glow", {"map": "signs.jpg"}),
		"team": look("team"), "wire": look("wire"), "floor": look("floor", {"map": "asphalt.jpg", "light": "light.jpg"}),
	}
	for m: MeshInstance3D in street.find_children("*", "MeshInstance3D", true, false):
		m.material_override = by_name[String(m.name)]
	var sphere := SphereMesh.new()
	sphere.radius = 420.0
	sphere.height = 840.0
	sphere.radial_segments = 28
	sphere.rings = 15
	dome.mesh = sphere
	dome.material_override = look("sky")
	dome.material_override.render_priority = -1
	add_child(dome)
	var round_ := SphereMesh.new()
	round_.radius = World.BALL
	round_.height = World.BALL * 2.0
	round_.radial_segments = 40
	round_.rings = 23
	ball.mesh = round_
	ball.material_override = look("ball")
	add_child(ball)
	var flat := PlaneMesh.new()
	flat.size = Vector2.ONE
	spots.transform_format = MultiMesh.TRANSFORM_3D
	spots.mesh = flat
	spots.instance_count = MOST + 1
	spots.visible_instance_count = 0
	var ground := MultiMeshInstance3D.new()
	ground.multimesh = spots
	ground.material_override = look("spot")
	ground.custom_aabb = AABB(Vector3(-20, 0, -20), Vector3(40, 1, 40))
	add_child(ground)
	for i in PEOPLE:
		kinds.append(load("res://files/man%d.glb" % i))
		looks.append(look("man", {"map": "man%d.png" % i}))
	if OS.has_feature("web"):
		bench = JavaScriptBridge.get_interface("bench")

func person(i: int) -> Person:
	var p := Person.new()
	p.root = kinds[i % PEOPLE].instantiate()
	add_child(p.root)
	for m: MeshInstance3D in p.root.find_children("*", "MeshInstance3D", true, false):
		m.material_override = looks[i % PEOPLE]
		m.custom_aabb = AABB(Vector3(-1.2, -0.7, -1.2), Vector3(2.4, 3.4, 2.4))
	p.player = p.root.find_children("*", "AnimationPlayer", true, false)[0]
	for c in ["idle", "run"]:
		p.player.get_animation(c).loop_mode = Animation.LOOP_LINEAR
	p.player.play("idle")
	p.player.seek(fmod(i * 0.37, p.player.current_animation_length), true)
	return p

func set_count(n: int) -> void:
	count = n
	world = World.new(n)
	yaw = 0.0
	while people.size() < n:
		people.append(person(people.size()))
	for i in people.size():
		people[i].root.visible = i < n
		people[i].player.active = i < n

func _process(delta: float) -> void:
	var dt := minf(0.05, delta)
	var say := ["0", "0", "0", "0", "8", "1"]
	if bench:
		say = Array(String(bench.read()).split(","))
	if int(say[4]) != count:
		set_count(int(say[4]))
	var auto_: bool = say[5] == "1"
	yaw += dt * 0.15 if auto_ else float(say[3])
	var s := sin(yaw)
	var c := cos(yaw)
	var mx := float(say[0])
	var my := float(say[1])
	world.step(dt, not auto_, Vector3(mx * c + my * s, -mx * s + my * c, float(say[2])))
	for i in world.men.size():
		var m := world.men[i]
		var p := people[i]
		p.root.position = Vector3(m.x, m.y, m.z)
		p.root.rotation.y = m.yaw
		if p.clip != m.clip:
			p.clip = m.clip
			p.player.play(CLIPS[m.clip], 0.18, PACE[m.clip])
		var r := 1.5 / (1.0 + m.y * 0.5)
		spots.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3(r, 1, r)), Vector3(m.x, 0.03, m.z)))
	var b := world.ball
	var wide := World.BALL * 2.2 / (1.0 + (b.y - World.BALL) * 0.05)
	spots.set_instance_transform(world.men.size(), Transform3D(Basis.from_scale(Vector3(wide, 1, wide)), Vector3(b.x, 0.03, b.z)))
	spots.visible_instance_count = world.men.size() + 1
	ball.position = b
	var v := Vector3(world.ball_v.x, 0, world.ball_v.z)
	if v.length() > 0.01:
		ball.rotate(Vector3(v.z, 0, -v.x).normalized(), v.length() * dt / World.BALL)
	var now := get_window().size
	if now != size:
		size = now
		camera.fov = 50.0 if size.x > size.y else 70.0
	var at := Vector3(0, 1.5, 0) if world.men.is_empty() else Vector3(world.men[0].x, 1.5, world.men[0].z)
	camera.position = Vector3(at.x + s * 7.0, 3.6, at.z + c * 7.0)
	camera.look_at(at)
	dome.position = camera.position
	drawn += 1
	if drawn == 3 and bench:
		bench.ready()
