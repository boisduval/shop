import { createViewportGesture } from './viewportGesture'
import { ref, computed } from 'vue'
import { type Point, calculatePolygonArea } from '../domain/geometry'
import type { FreeFrame } from '../domain/frames'
import { type Viewport, type SnappedGuide, getFreeViewport, fitViewportToPoints, snapFreePoint, resizeEdge, isDoubleTap } from '../domain/freeDrawing'

interface FreeCanvasActions {
	redraw: () => void
	consumeTouch: () => void
	hitTestObject: (x: number, y: number) => boolean
}

export function useFreeDrawing(
	canvas: FreeCanvasActions,
	notifyArea: (area: number) => void,
	requestLength: (meters: number, apply: (value: number) => void) => void
) {
	const redraw = canvas.redraw
	const points = ref<Point[]>([])
	const isClosed = ref(false)
	const isDrawingNew = ref(false)
	const tempEndPoint = ref<Point | null>(null)
	const hitRadius = 20.0
	const isSnapEnabled = ref(true)
	const isExporting = ref(false)

	let tapStart: Point | null = null
	let lastTap: Point | null = null
	let lastTapTime = 0

	// 手指移出点击范围后，即使回到起点也只算拖动。
	const cancelTapIfMoved = (x: number, y: number) => {
		if (tapStart == null) return
		const dx = x - tapStart.x
		const dy = y - tapStart.y
		if (dx * dx + dy * dy >= 25) {
			tapStart = null
			lastTap = null
		}
	}

	const draggedVertexIndex = ref(-1)
	const canvasWidth = ref(300.0)
	const canvasHeight = ref(300.0)

	const snappedGuide = ref<SnappedGuide | null>(null)

	const SCALE = 40.0 // 40px = 1m

	const getViewport = () : Viewport => {
		if (isClosed.value && focusedViewport.value != null) return focusedViewport.value!
		return getFreeViewport(points.value, isDrawingNew.value, tempEndPoint.value, canvasWidth.value, canvasHeight.value)
	}

	const focusedViewport = ref<Viewport | null>(null)
	const currentViewport = computed(getViewport)

	const onViewportChange = (viewport: Viewport) => {
		focusedViewport.value = viewport
	}

	const statusTipText = computed(() : string => {
		if (isClosed.value) {
			return '已闭合。拖动顶点调整形状'
		}
		if (points.value.length === 0) {
			return '点击画布放置起点'
		}
		return '按住蓝点拖动拉出线条，连接起点闭合'
	})

	const calculateArea = () : number => {
		if (points.value.length < 3) return 0.0
		return calculatePolygonArea(points.value, SCALE)
	}

	const publishArea = () => notifyArea(Math.round(calculateArea() * 100) / 100)

	const snapScreenPoint = (tx : number, ty : number, excludeIndex : number) : Point => {
		const vp = getViewport()
		if (!isSnapEnabled.value) {
			snappedGuide.value = null
			const vx = (tx - vp.panX) / vp.zoom
			const vy = (ty - vp.panY) / vp.zoom
			return { x: vx, y: vy } as Point
		}
		const res = snapFreePoint(tx, ty, points.value, excludeIndex, vp)
		snappedGuide.value = res.guide
		return res.snappedPt
	}

	const gesture = createViewportGesture(getViewport, (viewport: Viewport) => {
		onViewportChange(viewport)
		redraw()
	})

	const onTouchStart = (e : TouchEvent) => {
		tapStart = null
		if (isClosed.value && e.touches.length >= 2) {
			lastTap = null
			gesture.startPinch(e)
			canvas.consumeTouch()
			return
		}
		if (e.touches.length === 0) return
		const tx = e.touches[0].x
		const ty = e.touches[0].y
		const vp = getViewport()

		// 闭合后优先拖动顶点，其次操作物件，空白处平移。
		if (isClosed.value) {
			const index = points.value.findIndex((point: Point) => {
				const dx = tx - (point.x * vp.zoom + vp.panX)
				const dy = ty - (point.y * vp.zoom + vp.panY)
				return dx * dx + dy * dy < hitRadius * hitRadius
			})
			if (index >= 0) {
				canvas.consumeTouch()
				draggedVertexIndex.value = index
				redraw()
				return
			}
			tapStart = { x: tx, y: ty }
			if (!canvas.hitTestObject(tx, ty)) {
				gesture.startPan(e)
				canvas.consumeTouch()
			}
			return
		}

		if (points.value.length === 0) {
			points.value.push({ x: tx, y: ty } as Point)
			redraw()
		} else {
			const lastPtVirtual = points.value[points.value.length - 1]
			const lastPtScreenX = lastPtVirtual.x * vp.zoom + vp.panX
			const lastPtScreenY = lastPtVirtual.y * vp.zoom + vp.panY
			const dist = Math.sqrt((tx - lastPtScreenX) * (tx - lastPtScreenX) + (ty - lastPtScreenY) * (ty - lastPtScreenY))

			if (dist < hitRadius) {
				isDrawingNew.value = true
				tempEndPoint.value = { x: lastPtVirtual.x, y: lastPtVirtual.y } as Point
				redraw()
			}
		}
	}

	const onTouchMove = (e : TouchEvent) => {
		if (e.touches.length === 0) return
		const touch = e.touches[0]
		const tx = touch.x
		const ty = touch.y

		if (isClosed.value) {
			cancelTapIfMoved(tx, ty)
			if (gesture.move(e)) return
			if (draggedVertexIndex.value !== -1) {
				const snappedVirtualPt = snapScreenPoint(tx, ty, draggedVertexIndex.value)
				points.value[draggedVertexIndex.value] = snappedVirtualPt
				redraw()
			}
			return
		}

		if (isDrawingNew.value) {
			const snappedVirtualPt = snapScreenPoint(tx, ty, -1)
			tempEndPoint.value = snappedVirtualPt
			redraw()
		}
	}

	const onTouchEnd = (e : TouchEvent) => {
		// 墙边可以和物件重叠，先识别点击，再结束平移或物件手势。
		if (tapStart != null && e.changedTouches.length > 0) {
			const touch = e.changedTouches[0]
			cancelTapIfMoved(touch.x, touch.y)
			if (tapStart != null) checkEdgeTap(touch.x, touch.y)
		}
		tapStart = null
		if (gesture.end(e)) return
		if (isClosed.value) {
			if (draggedVertexIndex.value >= 0) {
				draggedVertexIndex.value = -1
				snappedGuide.value = null
				publishArea()
				redraw()
			}
			return
		}

		const vp = getViewport()

		if (isDrawingNew.value && tempEndPoint.value != null) {
			const endPtVirtual = tempEndPoint.value!
			const endPtScreenX = endPtVirtual.x * vp.zoom + vp.panX
			const endPtScreenY = endPtVirtual.y * vp.zoom + vp.panY

			const startPtVirtual = points.value[0]
			const startPtScreenX = startPtVirtual.x * vp.zoom + vp.panX
			const startPtScreenY = startPtVirtual.y * vp.zoom + vp.panY
			const dist = Math.sqrt((endPtScreenX - startPtScreenX) * (endPtScreenX - startPtScreenX) + (endPtScreenY - startPtScreenY) * (endPtScreenY - startPtScreenY))

			let shouldClose = dist < hitRadius
			// 按吸附后的实际端点判断闭合，避免两条参考线来自不同顶点时误判。
			if (!shouldClose && snappedGuide.value != null) {
				const snapDistVirtual = Math.sqrt(
					(endPtVirtual.x - startPtVirtual.x) * (endPtVirtual.x - startPtVirtual.x) +
					(endPtVirtual.y - startPtVirtual.y) * (endPtVirtual.y - startPtVirtual.y)
				)
				if (snapDistVirtual * vp.zoom < hitRadius) {
					shouldClose = true
				}
			}

			if (shouldClose && points.value.length >= 3) {
				isDrawingNew.value = false
				closeShape()
				return
			}
			points.value.push(endPtVirtual)
		}

		isDrawingNew.value = false
		tempEndPoint.value = null
		snappedGuide.value = null
		redraw()
	}

	const checkEdgeTap = (x: number, y: number) => {
		const vp = getViewport()
		const vertices = points.value
		for (let i = 0; i < vertices.length; i++) {
			const a = vertices[i]
			const b = vertices[(i + 1) % vertices.length]
			const offsetX = x - ((a.x + b.x) * vp.zoom / 2 + vp.panX)
			const offsetY = y - ((a.y + b.y) * vp.zoom / 2 + vp.panY)
			if (offsetX * offsetX + offsetY * offsetY > hitRadius * hitRadius) continue

			const now = Date.now()
			const doubleTap = lastTap != null && isDoubleTap(x, y, lastTap.x, lastTap.y, now, lastTapTime, 300, 10)
			lastTap = doubleTap ? null : { x, y }
			lastTapTime = now
			if (!doubleTap) return

			const length = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y))
			requestLength(length / SCALE, (meters: number) => {
				if (!isClosed.value || points.value !== vertices) return
				points.value = resizeEdge(vertices, i, meters * SCALE)
				publishArea()
				redraw()
			})
			return
		}
	}

	const toggleSnap = () => {
		isSnapEnabled.value = !isSnapEnabled.value
	}

	const closeShape = () => {
		if (points.value.length < 3) return
		isClosed.value = true
		focusedViewport.value = fitViewportToPoints(points.value, canvasWidth.value, canvasHeight.value, 32.0)
		tempEndPoint.value = null
		snappedGuide.value = null
		publishArea()
		redraw()
	}

	const undo = () => {
		snappedGuide.value = null
		isDrawingNew.value = false
		tempEndPoint.value = null

		if (isClosed.value) {
			isClosed.value = false
			focusedViewport.value = null
			redraw()
			return
		}

		if (points.value.length > 0) {
			points.value.pop()
			redraw()
		}
	}

	const clear = () => {
		points.value = []
		isClosed.value = false
		focusedViewport.value = null
		isDrawingNew.value = false
		draggedVertexIndex.value = -1
		tempEndPoint.value = null
		snappedGuide.value = null
		redraw()
	}

	const freeFrame = () : FreeFrame => {
		return {
			points: points.value,
			isClosed: isClosed.value,
			isDrawingNew: isDrawingNew.value,
			tempEndPoint: tempEndPoint.value,
			isSnapEnabled: isSnapEnabled.value,
			snappedGuide: snappedGuide.value,
			isExporting: isExporting.value,
			draggedVertexIndex: draggedVertexIndex.value,
			scale: SCALE,
			viewport: getViewport(),
			area: calculateArea()
		} as FreeFrame
	}

	return {
		points, isClosed, isSnapEnabled, isExporting, statusTipText,
		currentViewport, onViewportChange, toggleSnap, closeShape, undo, clear,
		onTouchStart, onTouchMove, onTouchEnd, redraw, freeFrame, canvasWidth, canvasHeight
	}
}
