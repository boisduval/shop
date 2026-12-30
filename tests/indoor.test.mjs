import assert from 'node:assert/strict'
import { calculatePolygonArea, connectedWalls, generateWallSegments, snapDoorToWall } from '../components/indoor-drawing/domain/geometry.ts'
import { fitViewportToPoints, pinchViewport } from '../components/indoor-drawing/domain/viewport.ts'
import { resizeEdge } from '../components/indoor-drawing/domain/freeDrawing.ts'
import { createCanvasCommands } from '../components/indoor-drawing/infrastructure/canvas/canvasCommands.ts'
import { toThreeData } from '../components/indoor-drawing/infrastructure/three/threeAdapter.ts'
import test from 'node:test'
import { getTrapezoidPreset, isTrapezoid } from '../components/indoor-drawing/domain/shapes.ts'
import { controlBounds, createNextShelf } from '../components/indoor-drawing/domain/objects.ts'

test('非经营区域仅在完全室外时关联墙边，允许外侧贴墙和小间隙', () => {
	const room = [{x: 0, y: 0}, {x: 160, y: 0}, {x: 160, y: 120}, {x: 0, y: 120}]
	const walls = (x, y, zoom = 1) => connectedWalls(room, {x, y}, 40, 30, 0, zoom).map(w => room.indexOf(w.p1))
	assert.deepEqual(walls(180, 60), [1])
	assert.deepEqual(walls(179.99, 60), [])
	assert.deepEqual(walls(140, 15), [])
	assert.deepEqual(walls(180, -15), [])
	assert.deepEqual(walls(185, 60), [1])
	assert.deepEqual(walls(185.01, 60), [])
	assert.deepEqual(walls(182.5, 60, 2), [1])
	assert.deepEqual(walls(182.51, 60, 2), [])
	assert.deepEqual(walls(-20, 60), [3])
})

test('四角和中心都在室外但覆盖房屋凸出部分时不关联任何墙边', () => {
	const room = [[0,0],[30,0],[30,-25],[40,-25],[40,0],[100,0],[100,100],[0,100]].map(([x,y]) => ({x,y}))
	assert.deepEqual(connectedWalls(room, {x: 50, y: -20}, 80, 40, 0, 1), [])
	assert.equal(connectedWalls(room, {x: 50, y: -45}, 80, 40, 0, 1).length, 1)
})

test('旋转后的真实轮廓决定接触长度，支持斜墙', () => {
	const room = [{x: 0, y: 0}, {x: 160, y: 0}, {x: 160, y: 120}, {x: 0, y: 120}]
	const diamond = y => connectedWalls(room, {x: 80, y}, 40, 40, Math.PI / 4, 1)
	assert.equal(diamond(-28).length, 0)
	assert.equal(diamond(-33).length, 0)
	assert.equal(diamond(-30).length, 1)
	const triangle = [{x: 0, y: 0}, {x: 100, y: 100}, {x: 0, y: 100}]
	assert.deepEqual(connectedWalls(triangle, {x: 56, y: 44}, 40, 10, Math.PI / 4, 1),
		[generateWallSegments(triangle)[0]])
})

test('梯形默认使用等腰参数', () => {
	assert.equal(isTrapezoid('trap'), true)
	assert.deepEqual(getTrapezoidPreset('trap'), { top: 30, bottom: 50, offset: 10 })
})

test('其他类型不套用梯形参数', () => {
	for (const shape of ['rect', 'free', 'rightTrap', 'invTrap', 'unknown']) {
		assert.equal(isTrapezoid(shape), false)
		assert.equal(getTrapezoidPreset(shape), null)
	}
})

test('首个货架按房间边界摆放', () => {
	assert.deepEqual(createNextShelf(300, 20, null), { x: 265, y: 95, angle: 0, scale: 1.35 })
})

test('后续货架沿用旋转和缩放，水平间距为旋转后的宽度加 12', () => {
	for (const [angle, width] of [[0, 19], [Math.PI / 2, 26], [-Math.PI / 4, 45 / Math.sqrt(2)]]) {
		const previous = Object.freeze({ x: 60, y: 80, angle, scale: 2 })
		const next = createNextShelf(300, 20, previous)
		assert.ok(Math.abs(next.x - (60 + width * 2 + 12)) < 1e-9)
		assert.equal(next.y, 80)
		assert.equal(next.angle, angle)
		assert.equal(next.scale, 2)
	}
})

test('闭合墙体、门投影与吸附阈值符合原行为', () => {
	const vertices = [{x: 0, y: 0}, {x: 160, y: 0}, {x: 160, y: 120}, {x: 0, y: 120}]
	assert.equal(calculatePolygonArea(vertices, 40), 12)
	const walls = generateWallSegments(vertices)
	assert.equal(walls.length, 4)
	assert.deepEqual(snapDoorToWall({x: 80, y: 19}, walls), {x: 80, y: 0, angle: 0, isSnapped: true})
	assert.equal(snapDoorToWall({x: 80, y: 20}, walls).isSnapped, false)
	assert.deepEqual(fitViewportToPoints([], 300, 300), {zoom: 1, panX: 0, panY: 0})
})

test('画布切换后命令读取新实例，未挂载时返回空结果', () => {
	let canvas = null
	const commands = createCanvasCommands(() => canvas)
	const calls = []
	commands.addDoor()
	assert.equal(commands.get3dData(), null)
	commands.exportImage(path => calls.push(path))
	canvas = { $callMethod: name => calls.push('rect:' + name) }
	commands.addShelf()
	canvas = { $callMethod: name => calls.push('free:' + name) }
	commands.deleteSelected()
	assert.deepEqual(calls, ['', 'rect:addShelf', 'free:deleteSelected'])
})

test('3D 适配保留像素坐标、多门、首扇门与首个货架', () => {
	const vertices = [{ x: 0, y: 0 }, { x: 160, y: 0 }, { x: 0, y: 120 }]
	const state = {
		canvasWidth: 375, canvasHeight: 300,
		objects: {
			cabinet: { x: 30, y: 30, scale: 1, angle: 0 },
			doors: [{ x: 70, y: 0, angle: 0, width: 40 }, { x: 120, y: 0, angle: 0, width: 30 }],
			shelves: [createNextShelf(300, 20, null)],
			warehouse: null, nonOperating: null
		}
	}
	const data = toThreeData(state, vertices, 'default')
	assert.deepEqual(data.vertices, vertices)
	assert.equal(data.width, 375)
	assert.equal(data.doors.length, 2)
	assert.equal(data.doorX, 70)
	assert.equal(data.doorWidth, 40)
	assert.deepEqual(data.shelf, data.shelves[0])
	assert.equal(data.warehouse, null)
	assert.equal(data.nonOperatingArea, null)
})

test('视口居中后，首尾点仍能按同一组参数还原', () => {
	const points = [{x: -20, y: 30}, {x: 140, y: 150}]
	const view = fitViewportToPoints(points, 380, 300, 40)
	assert.equal(60 * view.zoom + view.panX, 190)
	assert.equal(90 * view.zoom + view.panY, 150)
	for (const p of points) {
		const screenX = p.x * view.zoom + view.panX
		assert.ok(Math.abs((screenX - view.panX) / view.zoom - p.x) < 1e-9)
	}
})

test('货架手柄保留非对称边界，非经营区支持独立缩放', () => {
	assert.deepEqual(controlBounds('shelf', 1, 1, 2), {
		left: -33 * 0.6, right: 29 * 0.6, top: -36 * 0.6, bottom: 30
	})
	assert.deepEqual(controlBounds('nonOperating', 2, 3, 2), {
		left: -90, right: 90, top: -90, bottom: 90
	})
})

test('自由绘图修改普通边平移后续点，修改闭合边只移动末点', () => {
	const vertices = [{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 0, y: 4 }]
	assert.deepEqual(resizeEdge(vertices, 0, 10), [{ x: 0, y: 0 }, { x: 6, y: 8 }, { x: 3, y: 8 }])
	assert.deepEqual(resizeEdge(vertices, 2, 8), [vertices[0], vertices[1], { x: 0, y: 8 }])
	assert.deepEqual(vertices[2], { x: 0, y: 4 })
	const overlapping = [vertices[0], vertices[0], vertices[1]]
	assert.deepEqual(resizeEdge(overlapping, 0, 4), overlapping)
})

test('手势缩放限制在 0.25 到 4 倍，保持两指中心的画布坐标', () => {
	const initial = { zoom: 1, panX: 10, panY: 20 }
	for (const [distance, zoom] of [[10, 0.25], [200, 2], [500, 4]]) {
		const next = pinchViewport(initial, 100, { x: 50 - distance / 2, y: 80 }, { x: 50 + distance / 2, y: 80 })
		assert.deepEqual(next, { zoom, panX: 50 - 40 * zoom, panY: 80 - 60 * zoom })
	}
})
