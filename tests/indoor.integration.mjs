import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import test from 'node:test'

// 使用 HBuilderX 自带的 Vue，按项目编译器的规则解析无扩展名的 TS 导入。
if (!process.env.HBUILDERX_HOME) throw new Error('请将 HBUILDERX_HOME 设置为 HBuilderX 安装目录')
const vue = pathToFileURL(process.env.HBUILDERX_HOME + '/plugins/uniapp-cli-vite/node_modules/vue/index.mjs')
registerHooks({
	resolve(specifier, context, next) {
		if (specifier === 'vue') return next(vue.href, context)
		if (specifier.startsWith('.') && !specifier.endsWith('.ts') && context.parentURL?.endsWith('.ts')) {
			return next(specifier + '.ts', context)
		}
		return next(specifier, context)
	}
})
const { createInteractionService } = await import('../components/indoor-drawing/application/interactionService.ts')
const { nextTick } = await import('vue')
const { createDrawingState } = await import('../components/indoor-drawing/application/drawingState.ts')
const { createObjectService } = await import('../components/indoor-drawing/application/objectService.ts')
const { useDrawing } = await import('../components/indoor-drawing/application/useDrawing.ts')
const { useFreeDrawing } = await import('../components/indoor-drawing/application/useFreeDrawing.ts')

const square = () => [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 200 }, { x: 0, y: 200 }]

test('仓库贴顶边靠右，避开 L 型缺角和梯形内收的右墙', () => {
	for (const [shapeType, vertices, right] of [
		['rect', square(), 200],
		['lShape', [{ x: 0, y: 0 }, { x: 80, y: 0 }, { x: 80, y: 90 }, { x: 200, y: 90 }, ...square().slice(2)], 80],
		['trap', [ ...square().slice(0, 2), { x: 100, y: 200 }, { x: 0, y: 200 } ], 185],
		['free', square().reverse(), 200]
	]) {
		const state = createDrawingState()
		const service = createObjectService(state, { shapeType, vertices }, () => {})
		service.initialize()
		assert.deepEqual(state.objects.warehouse, { x: right - 22.5, y: 15, angle: 0, scale: 1 })
		state.objects.warehouse.x = 25
		service.initialize()
		assert.equal(state.objects.warehouse.x, 25)
		service.handleAddWarehouse()
		assert.equal(state.objects.warehouse.x, right - 22.5)
	}
})

test('首次初始化和重新闭合时烟柜位于大门右上方，移动门后不跟随', () => {
	const state = createDrawingState()
	const service = createObjectService(state, { vertices: square() }, () => {})
	service.initialize()
	const { doors, cabinet } = state.objects
	assert.deepEqual([cabinet.x, cabinet.y], [97.5, 180])
	doors[0].x += 30
	service.initialize()
	assert.equal(state.objects.cabinet.x, 97.5)
	service.onClosureChange(false)
	service.onClosureChange(true)
	assert.deepEqual([state.objects.cabinet.x, state.objects.cabinet.y], [97.5, 180])
})

test('标准和自由画布在闭合后绘制整条斜线墙，移走、删除后恢复', async () => {
	const { renderScene } = await import('../components/indoor-drawing/infrastructure/canvas/renderer.ts')
	const state = createDrawingState()
	state.objects.cabinetVisible = false
	const calls = []
	const ctx = new Proxy({ canvas: { offsetWidth: 320, offsetHeight: 320 } }, {
		get: (target, key) => target[key] ?? ((...args) => calls.push([key, ...args]))
	})
	for (const freeViewport of [false, true]) {
		const props = { vertices: square(), isClosed: true, freeViewport, drawFn() {} }
		const draw = () => {
			calls.length = 0
			renderScene(ctx, props, state, { zoom: 2, panX: 0, panY: 0 })
			return calls.findIndex(call => call[0] === 'clip')
		}
		state.objects.nonOperating = { x: 100, y: -32.5, scale: 1, scaleY: 2, angle: 0 }
		const clip = draw()
		assert.ok(clip > 0)
		assert.deepEqual(calls[clip - 3], ['rect', 0, -3, 200, 6])
		const [, x, y] = calls[clip + 3]
		const [, x2, y2] = calls[clip + 4]
		assert.ok(x2 < x && y2 > y && x + y === x2 + y2)
		props.isClosed = false
		assert.equal(draw(), -1)
		props.isClosed = true
		state.objects.nonOperating.y = -29
		assert.equal(draw(), -1)
		state.objects.nonOperating.y = 34
		assert.equal(draw(), -1)
		state.objects.nonOperating.y = -33
		assert.equal(draw(), -1)
		state.objects.nonOperating = null
		assert.equal(draw(), -1)
	}
})

test('删除未手动移动的默认门后，修改尺寸不会重新生成门', () => {
	const state = createDrawingState()
	const props = { vertices: square() }
	const service = createObjectService(state, props, () => {})
	service.initialize()
	assert.equal(state.objects.doors.length, 1)
	state.selection = { kind: 'door', index: 0 }
	service.handleDeleteSelected()
	props.vertices[1].x += 20
	service.onVerticesChange()
	assert.equal(state.objects.doors.length, 0)
	service.handleAddDoor()
	assert.equal(state.objects.doors.length, 1)
})

test('重新进入梯形时重置预设参数和选择状态，保留高度', async () => {
	const drawing = useDrawing(() => null, () => {})
	drawing.selectedShape.value = 'trap'
	await nextTick()
	Object.assign(drawing.drawingParams.value, { trapTop: 50, trapBottom: 30, trapOffset: 0, trapH: 24 })
	drawing.onSelectionChange(true)
	drawing.selectedShape.value = 'rect'
	await nextTick()
	assert.equal(drawing.hasDeletableSelection.value, false)
	drawing.selectedShape.value = 'trap'
	await nextTick()
	const { trapTop, trapBottom, trapOffset, trapH } = drawing.drawingParams.value
	assert.deepEqual([trapTop, trapBottom, trapOffset, trapH], [30, 50, 10, 24])
})

test('梯形沿用用户设置的偏移和上下底尺寸', async () => {
	const { getRoomVertices } = await import('../components/indoor-drawing/domain/roomLayout.ts')
	for (const [trapTop, trapBottom, trapOffset] of [[30, 50, 0], [30, 50, 10], [50, 30, -10]]) {
		const [topLeft, topRight, bottomRight, bottomLeft] = getRoomVertices(
			'trap', { trapTop, trapBottom, trapOffset, trapH: 30 }, 400, 300, 4
		)
		assert.equal(topLeft.x - bottomLeft.x, trapOffset * 4)
		assert.equal(topRight.x - topLeft.x, trapTop * 4)
		assert.equal(bottomRight.x - bottomLeft.x, trapBottom * 4)
	}
})

test('双击空白墙边中点修改长度，单击和拖动不弹窗，清空沿用最后发布的面积', () => {
	const areas = []
	const requests = []
	const drawing = useFreeDrawing(() => {}, area => areas.push(area), (meters, apply) => {
		requests.push(meters)
		apply(6)
	})
	drawing.points.value = square()
	drawing.closeShape()
	const { zoom, panX, panY } = drawing.currentViewport.value
	const point = { x: 100 * zoom + panX, y: panY }
	const tap = () => {
		drawing.onTouchStart({ touches: [point] })
		drawing.onTouchEnd({ touches: [], changedTouches: [point] })
	}
	drawing.onTouchStart({ touches: [point] })
	for (const x of [point.x + 30, point.x]) drawing.onTouchMove({ touches: [{ x, y: point.y }] })
	drawing.onTouchEnd({ touches: [], changedTouches: [point] })
	tap()
	assert.deepEqual(requests, [])
	tap()
	assert.deepEqual(requests, [5])
	assert.equal(drawing.points.value[1].x, 240)
	drawing.undo()
	drawing.clear()
	assert.deepEqual(areas, [25, 27.5])
})

const { createViewportGesture } = await import('../components/indoor-drawing/application/viewportGesture.ts')

test('双指缩放保持中心，松开一指后从当前位置平移', () => {
	let viewport = { zoom: 1, panX: 0, panY: 0 }
	const gesture = createViewportGesture(() => viewport, next => { viewport = next })
	const touch = (...xs) => ({ touches: xs.map(x => ({ x, y: 50 })) })
	gesture.startPinch(touch(25, 75))
	gesture.move(touch(0, 100))
	assert.deepEqual(viewport, { zoom: 2, panX: -50, panY: -50 })
	assert.equal(gesture.end(touch(100)), true)
	gesture.move(touch(100))
	gesture.move(touch(115))
	assert.deepEqual(viewport, { zoom: 2, panX: -35, panY: -50 })
	assert.equal(gesture.end(touch()), true)
	assert.equal(gesture.move(touch(120)), false)
})

test('自由画布的顶点优先于物件，物件拖动不会平移视口', () => {
	const state = createDrawingState()
	const drawing = useFreeDrawing(() => {}, () => {}, () => {})
	drawing.points.value = square()
	drawing.closeShape()
	const initial = drawing.currentViewport.value
	const props = {
		...initial, freeViewport: true, isClosed: true, vertices: drawing.points.value,
		freeTouchStart: drawing.onTouchStart
	}
	const events = { 'canvas-touchmove': drawing.onTouchMove, 'canvas-touchend': drawing.onTouchEnd }
	const interaction = createInteractionService(state, props, () => {}, (name, event) => events[name](event))
	const start = (x, y) => interaction.onTouchStart({
		touches: [{ x: x * initial.zoom + initial.panX, y: y * initial.zoom + initial.panY }]
	})
	state.objects.shelves.push({ x: 0, y: 0, scale: 1, angle: 0 }, { x: 100, y: 100, scale: 1, angle: 0 })
	start(0, 0)
	assert.equal(state.interaction, null)
	assert.equal(drawing.freeFrame().draggedVertexIndex, 0)
	interaction.onTouchEnd({ touches: [], changedTouches: [] })
	start(100, 100)
	assert.deepEqual(state.selection, { kind: 'shelf', index: 1 })
	interaction.onTouchMove({ touches: [{ x: 170, y: 150 }] })
	assert.ok(state.objects.shelves[1].x > 100)
	assert.deepEqual(drawing.currentViewport.value, initial)
	interaction.onTouchEnd({ touches: [], changedTouches: [] })
	assert.equal(state.interaction, null)
})

test('所有户型的门和墙在缩放后等厚，门长度仍随视口缩放', async t => {
	const { renderScene } = await import('../components/indoor-drawing/infrastructure/canvas/renderer.ts')
	const { renderRect, renderTrap, renderLShape } = await import('../components/indoor-drawing/infrastructure/canvas/roomRenderer.ts')
	const { renderFree } = await import('../components/indoor-drawing/infrastructure/canvas/freeRenderer.ts')
	const { WALL_WIDTH, DOOR_HANDLE_DISTANCE } = await import('../components/indoor-drawing/domain/objects.ts')
	const { hitTest } = await import('../components/indoor-drawing/domain/hitTest.ts')
	globalThis.uni = { getWindowInfo: () => ({ pixelRatio: 2 }) }
	t.after(() => { delete globalThis.uni })
	const scene = createDrawingState()
	scene.objects.doors.push({ x: 100, y: 0, width: 40, angle: 0 })
	const params = { rectW: 40, rectH: 30, trapTop: 30, trapBottom: 50, trapOffset: 10, trapH: 30 }

	const renderers = { rect: renderRect, trap: renderTrap, lShape: renderLShape, free: renderFree }
	const { getRoomVertices } = await import('../components/indoor-drawing/domain/roomLayout.ts')
	for (const [shape, render] of Object.entries(renderers)) {
		const vertices = shape === 'lShape'
			? getRoomVertices(shape, { lTop: 25, lRight: 18, cutWidth: 15, cutHeight: 12 }, 360, 300, 4)
			: square()
		const frame = { shape, params, scale: 4, area: 1200, vertices, points: square(), isClosed: true }
		for (const zoom of [0.25, 1, 1.55, 2, 4]) {
			let wall, door
			const ctx = new Proxy({
				canvas: { offsetWidth: 360, offsetHeight: 300 },
				stroke() { wall ??= this.lineWidth * zoom },
				fillRect(x, y, width, height) { door ??= { width: width * zoom, height: height * zoom } }
			}, { get: (target, key) => target[key] ?? (() => {}) })
			const drawFn = (ctx, w, h, thickness) => render(ctx, w, h, frame, thickness)
			renderScene(ctx, { drawFn, isClosed: true, freeViewport: shape === 'free' }, scene, { zoom, panX: 0, panY: 0 })
			assert.ok(Math.abs(wall - WALL_WIDTH) < 1e-8, shape)
			assert.deepEqual(door, { width: 40 * zoom, height: wall }, shape)
			const selected = { kind: 'door', index: 0 }
			const hit = hitTest(scene.objects, selected, 100, -DOOR_HANDLE_DISTANCE / zoom, zoom)
			assert.equal(hit.action, 'rotate')
		}
	}
})

test('L 型按右上缺角绘制，六条墙可吸附，预览和导出使用当前轮廓和面积', async t => {
	const { useRoom } = await import('../components/indoor-drawing/application/useRoom.ts')
	const { generateWallSegments, snapDoorToWall } = await import('../components/indoor-drawing/domain/geometry.ts')
	const { renderLShape } = await import('../components/indoor-drawing/infrastructure/canvas/roomRenderer.ts')
	const { toThreeData } = await import('../components/indoor-drawing/infrastructure/three/threeAdapter.ts')
	const drawing = useDrawing(shape => ({
		$callMethod(method, done) {
			assert.equal(shape, 'lShape')
			assert.equal(method, 'exportImage')
			done('plan.png')
		}
	}), () => {})
	drawing.selectedShape.value = 'lShape'
	const room = useRoom(() => drawing.selectedShape.value, () => drawing.drawingParams.value, drawing.onAreaUpdate)
	const frame = room.getFrame(480, 380)
	assert.equal(frame.area, 1020)
	assert.deepEqual(frame.vertices.map(p => [p.x, p.y]), [
		[40, 40], [290, 40], [290, 160], [440, 160], [440, 340], [40, 340]
	])
	const walls = generateWallSegments(frame.vertices)
	assert.equal(walls.length, 6)
	for (const { p1, p2 } of walls) {
		const x = (p1.x + p2.x) / 2
		const y = (p1.y + p2.y) / 2
		const snap = snapDoorToWall({ x: x + (p1.x === p2.x ? 3 : 0), y: y + (p1.y === p2.y ? 3 : 0) }, walls)
		assert.deepEqual([snap.isSnapped, snap.x, snap.y], [true, x, y])
	}
	const state = createDrawingState()
	const service = createObjectService(state, { vertices: frame.vertices, shapeType: 'lShape' }, () => {})
	service.initialize()
	service.handleAddShelf()
	service.handleAddNonOperating()
	const preview = toThreeData(state, frame.vertices, 'default')
	assert.deepEqual(preview.vertices, frame.vertices)
	for (const item of [preview.warehouse, preview.shelf, preview.nonOperatingArea]) {
		assert.ok(item.x > 40 && item.x < 440 && item.y > 40 && item.y < 340)
		assert.ok(item.x < 290 || item.y > 160)
	}
	globalThis.uni = { getWindowInfo: () => ({ pixelRatio: 2 }) }
	t.after(() => { delete globalThis.uni })
	const labels = []
	const ctx = new Proxy({ fillText(text) { labels.push(text) } }, {
		get: (target, key) => target[key] ?? (() => {})
	})
	renderLShape(ctx, 480, 380, frame, 3.5)
	assert.deepEqual(labels, ['25m', '12m', '15m', '18m', 'S = 1020.00㎡'])
	drawing.drawingParams.value.cutWidth = 12.5
	await nextTick()
	assert.equal(room.getFrame(480, 380).area, 975)
	const result = await new Promise(resolve => drawing.exportDrawing(resolve))
	assert.deepEqual(result, { image: 'plan.png', calculatedArea: 975 })
})

test('L 型四条短边均为正数即可，内凹边可以长于外侧短边', async () => {
	const { lShapeError } = await import('../components/indoor-drawing/domain/shapes.ts')
	assert.equal(lShapeError(3, 8, 4.5, 2), '')
	for (const values of [[0, 8, 4, 3], [10, 8, -1, 3], [10, 0, 10, 3], [10, 8, 4, 0], [10, NaN, 4, 3]]) {
		assert.ok(lShapeError(...values))
	}
})
