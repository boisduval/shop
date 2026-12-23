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

test('切换梯形保留当前画布选择，切换矩形时重置', async () => {
	const drawing = useDrawing(() => null, () => {})
	drawing.selectedShape.value = 'trap'
	await nextTick()
	drawing.onSelectionChange(true)
	for (const shape of ['rightTrap', 'invTrap', 'trap', 'rect']) {
		drawing.selectedShape.value = shape
		await nextTick()
		assert.equal(drawing.hasDeletableSelection.value, shape !== 'rect')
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
