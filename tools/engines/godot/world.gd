class_name World
extends RefCounted
## Twin of src/features/moderation/engines/world.ts: the same numbers in the same order.

const HALF := 10.0
const SPEED := 7.0
const GRAVITY := 24.0
const JUMP := 8.5
const BALL := 2.0

class Man:
	var x := 0.0
	var y := 0.0
	var z := 0.0
	var vy := 0.0
	var yaw := 0.0
	var gx := 0.0
	var gz := 0.0
	var wait := 0.0
	var hop := 0.0
	var clip := 0
	var seed := 1

	func random() -> float:
		seed = (seed * 16807) % 2147483647
		return seed / 2147483647.0

	func goal() -> void:
		gx = (random() * 2.0 - 1.0) * HALF
		gz = (random() * 2.0 - 1.0) * HALF

var men: Array[Man] = []
var ball := Vector3(0, 8, 0)
var ball_v := Vector3(2, 0, 1)

func _init(count: int) -> void:
	for i in count:
		var m := Man.new()
		m.seed = 1000 + i * 7919
		m.goal()
		m.x = m.gx
		m.z = m.gz
		m.goal()
		m.hop = 1.0 + m.random() * 4.0
		men.append(m)
	# the first one stands in front of everybody
	if count > 0:
		men[0].x = 0.0
		men[0].z = HALF
		men[0].yaw = PI

## steer: x, z, jump (1 or 0); steered = false: the first one runs by itself.
func step(dt: float, steered: bool, steer: Vector3) -> void:
	for i in men.size():
		var m := men[i]
		var dx := 0.0
		var dz := 0.0
		var jump := false
		if i == 0 and steered:
			dx = steer.x
			dz = steer.y
			jump = steer.z > 0.5
		else:
			var ax := m.gx - m.x
			var az := m.gz - m.z
			var far := sqrt(ax * ax + az * az)
			if m.wait > 0.0:
				m.wait -= dt
				if m.wait <= 0.0:
					m.goal()
			elif far < 1.0:
				m.wait = 0.2 + m.random() * 1.2
			else:
				dx = ax / far
				dz = az / far
			m.hop -= dt
			if m.hop <= 0.0:
				jump = true
				m.hop = 1.5 + m.random() * 4.0
		var long := sqrt(dx * dx + dz * dz)
		if long > 1.0:
			dx /= long
			dz /= long
		m.x += dx * SPEED * dt
		m.z += dz * SPEED * dt
		if long > 0.1:
			var turn := atan2(dx, dz) - m.yaw
			turn -= round(turn / TAU) * TAU
			m.yaw += turn * minf(1.0, dt * 12.0)
		if jump and m.y <= 0.0:
			m.vy = JUMP
		m.vy -= GRAVITY * dt
		m.y += m.vy * dt
		if m.y <= 0.0:
			m.y = 0.0
			m.vy = 0.0
		m.clip = 2 if m.y > 0.05 else (1 if long > 0.1 else 0)
	# nobody stands in somebody else
	for i in men.size():
		var a := men[i]
		for j in range(i + 1, men.size()):
			var b := men[j]
			var dx := b.x - a.x
			var dz := b.z - a.z
			var d2 := dx * dx + dz * dz
			if d2 >= 0.81 or d2 < 1e-6:
				continue
			var d := sqrt(d2)
			var k := (0.9 - d) / d / 2.0
			a.x -= dx * k
			a.z -= dz * k
			b.x += dx * k
			b.z += dz * k
		a.x = clampf(a.x, -HALF, HALF)
		a.z = clampf(a.z, -HALF, HALF)
		var to := ball - Vector3(a.x, a.y + 0.9, a.z)
		var d := to.length()
		if d < BALL + 0.6 and d > 0.01:
			ball_v.x += to.x / d * 40.0 * dt
			ball_v.z += to.z / d * 40.0 * dt
			ball_v.y += 30.0 * dt
	ball_v.y -= GRAVITY * dt
	var drag := 1.0 - 0.5 * dt
	ball_v.x *= drag
	ball_v.z *= drag
	ball += ball_v * dt
	if ball.y < BALL:
		ball.y = BALL
		ball_v.y = absf(ball_v.y) * 0.72
	if absf(ball.x) > HALF:
		ball.x = signf(ball.x) * HALF
		ball_v.x *= -0.8
	if absf(ball.z) > HALF:
		ball.z = signf(ball.z) * HALF
		ball_v.z *= -0.8
