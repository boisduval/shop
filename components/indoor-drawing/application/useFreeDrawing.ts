import { ref, computed } from 'vue'
import { Point, calculatePolygonArea } from '../domain/geometry'
import { FreeFrame } from '../infrastructure/canvas/freeRenderer'
import { Viewport, SnappedGuide, getFreeViewport, fitViewportToPoints, snapFreePoint, isDoubleTap } from '../domain/freeDrawing'

export function useFreeDrawing(
	getCanvas: () => ComponentPublicInstance | null,
	notifyArea: (area: number) => void
) {
	// State Management
	const points = ref<Point[]>([])
	const isClosed = ref(false)
	const isDrawingNew = ref(false)
	const tempEndPoint = ref<Point | null>(null)
	const hitRadius = ref(20.0)
	const isSnapEnabled = ref(true)
	const isExporting = ref(false)

	// Custom segment editing states
	const clickedSideIndex = ref(-1)
	const startTouchX = ref(0.0)
	const startTouchY = ref(0.0)
	const lastSideTapX = ref(0.0)
	const lastSideTapY = ref(0.0)
	const lastSideTapTime = ref(0.0)

	// Step 2: Vertex Dragging after Closure States
	const isDraggingVertex = ref(false)
	const draggedVertexIndex = ref(-1)
	const isPanningViewport = ref(false)
	const isPinchingViewport = ref(false)
	const viewportStartX = ref(0.0)
	const viewportStartY = ref(0.0)
	const viewportStartPanX = ref(0.0)
	const viewportStartPanY = ref(0.0)
	const viewportStartZoom = ref(1.0)
	const viewportStartDistance = ref(0.0)

	// Canvas dimensions (updated reactively in drawFree)
	const canvasWidth = ref(300.0)
	const canvasHeight = ref(300.0)

	// Snapping guideline information
	const snappedGuide = ref<SnappedGuide | null>(null)

	const SCALE = 40.0 // 40px = 1m

	// Bounding Box, Zoom & Pan calculations
	const getViewport = () : Viewport => {
		if (isClosed.value && focusedViewport.value != null) return focusedViewport.value!
		return getFreeViewport(points.value, isDrawingNew.value, tempEndPoint.value, canvasWidth.value, canvasHeight.value)
	}

	const focusedViewport = ref<Viewport | null>(null)
	const currentViewport = computed(() : Viewport => {
		if (isClosed.value && focusedViewport.value != null) return focusedViewport.value!
		return getViewport()
	})

	const onViewportChange = (viewport: Viewport) => {
		focusedViewport.value = viewport
	}

	// Status tip text helper
	const statusTipText = computed(() : string => {
		if (isClosed.value) {
			return '已闭合。拖动顶点调整形状'
		}
		if (points.value.length === 0) {
			return '点击画布放置起点'
		}
		return '按住蓝点拖动拉出线条，连接起点闭合'
	})

	// Calculate area using the Shoelace formula
	const calculateArea = () : number => {
		if (points.value.length < 3) return 0.0
		return calculatePolygonArea(points.value, SCALE)
	}

	// Snapping function in screen coordinates
	const snapScreenPoint = (tx : number, ty : number, excludeIndex : number) : Point => {
		const vp = getViewport()
		if (!isSnapEnabled.value) {
			// Directly project screen point to virtual space without snapping
			snappedGuide.value = null
			const vx = (tx - vp.panX) / vp.zoom
			const vy = (ty - vp.panY) / vp.zoom
			return { x: vx, y: vy } as Point
		}
		const res = snapFreePoint(tx, ty, points.value, excludeIndex, vp)
		snappedGuide.value = res.guide
		return res.snappedPt
	}

	// Handlers
	const touchDistance = (e: TouchEvent) : number => {
		if (e.touches.length < 2) return 0.0
		const dx = e.touches[0].x - e.touches[1].x
		const dy = e.touches[0].y - e.touches[1].y
		return Math.sqrt(dx * dx + dy * dy)
	}

	const onTouchStart = (e : TouchEvent) => {
		if (isClosed.value && e.touches.length >= 2) {
			isPinchingViewport.value = true
			isPanningViewport.value = false
			viewportStartDistance.value = touchDistance(e)
			viewportStartZoom.value = currentViewport.value.zoom
			viewportStartPanX.value = currentViewport.value.panX
			viewportStartPanY.value = currentViewport.value.panY
			// 双指缩放由本组件处理，base 不再做物体命中
			getCanvas()?.$callMethod('setFreeTouchConsumed', true)
			return
		}
		if (isClosed.value && e.touches.length === 1) {
			const touchX = e.touches[0].x
			const touchY = e.touches[0].y
			let hitVertex = false
			for (let i = 0; i < points.value.length; i++) {
				const point = points.value[i]
				const screenX = point.x * currentViewport.value.zoom + currentViewport.value.panX
				const screenY = point.y * currentViewport.value.zoom + currentViewport.value.panY
				const dx = touchX - screenX
				const dy = touchY - screenY
				if (dx * dx + dy * dy < hitRadius.value * hitRadius.value) {
					hitVertex = true
					break
				}
			}
			if (hitVertex) {
				// 顶点拖拽由本组件处理
				getCanvas()?.$callMethod('setFreeTouchConsumed', true)
			} else {
				// 未命中顶点时先问 base 是否命中门/烟柜/仓库/货架/非经营区域，
				// 命中则交给 base 拖动物体，未命中才平移视口
				let hitObject = false
				if (getCanvas() != null) {
					hitObject = getCanvas()!.$callMethod('hitTestObject', touchX, touchY) as boolean
				}
				if (!hitObject) {
					isPanningViewport.value = true
					viewportStartX.value = touchX
					viewportStartY.value = touchY
					viewportStartPanX.value = currentViewport.value.panX
					viewportStartPanY.value = currentViewport.value.panY
					getCanvas()?.$callMethod('setFreeTouchConsumed', true)
					return
				}
			}
		}
		if (e.touches.length === 0) return
		const touch = e.touches[0]
		const tx = touch.x
		const ty = touch.y

		// Record initial touch coordinates
		startTouchX.value = tx
		startTouchY.value = ty

		const vp = getViewport()

		if (isClosed.value) {
			// Closed Shape: Vertex Dragging detection
			for (let i = 0; i < points.value.length; i++) {
				const ptVirtual = points.value[i]
				const px = ptVirtual.x * vp.zoom + vp.panX
				const py = ptVirtual.y * vp.zoom + vp.panY
				const dist = Math.sqrt((tx - px) * (tx - px) + (ty - py) * (ty - py))

				if (dist < hitRadius.value) {
					isDraggingVertex.value = true
					draggedVertexIndex.value = i
					redraw()
					return // Hit vertex: intercept event
				}
			}
			return // Did not hit vertex: return early to delegate to base-shape-canvas
		}

		if (points.value.length === 0) {
			// First point
			points.value.push({ x: tx, y: ty } as Point)
			redraw()
		} else {
			// Check if touch is near the last vertex to start drawing a new line
			const lastPtVirtual = points.value[points.value.length - 1]
			const lastPtScreenX = lastPtVirtual.x * vp.zoom + vp.panX
			const lastPtScreenY = lastPtVirtual.y * vp.zoom + vp.panY
			const dist = Math.sqrt((tx - lastPtScreenX) * (tx - lastPtScreenX) + (ty - lastPtScreenY) * (ty - lastPtScreenY))

			// Double touch protection: only allow drawing start from the last vertex
			if (dist < hitRadius.value) {
				isDrawingNew.value = true
				tempEndPoint.value = { x: lastPtVirtual.x, y: lastPtVirtual.y } as Point
				redraw()
			}
		}
	}

	const onTouchMove = (e : TouchEvent) => {
		if (isClosed.value && isPinchingViewport.value && e.touches.length === 1) {
			isPinchingViewport.value = false
			isPanningViewport.value = true
			viewportStartX.value = e.touches[0].x
			viewportStartY.value = e.touches[0].y
			viewportStartPanX.value = currentViewport.value.panX
			viewportStartPanY.value = currentViewport.value.panY
		}
		if (isClosed.value && isPinchingViewport.value && e.touches.length >= 2) {
			const distance = touchDistance(e)
			if (viewportStartDistance.value > 0.0) {
				const centerX = (e.touches[0].x + e.touches[1].x) / 2.0
				const centerY = (e.touches[0].y + e.touches[1].y) / 2.0
				const nextZoom = Math.max(0.25, Math.min(4.0, viewportStartZoom.value * distance / viewportStartDistance.value))
				const startX = (centerX - viewportStartPanX.value) / viewportStartZoom.value
				const startY = (centerY - viewportStartPanY.value) / viewportStartZoom.value
				focusedViewport.value = { zoom: nextZoom, panX: centerX - startX * nextZoom, panY: centerY - startY * nextZoom } as Viewport
				redraw()
			}
			return
		}
		if (isClosed.value && isPanningViewport.value && e.touches.length === 1) {
			focusedViewport.value = {
				zoom: currentViewport.value.zoom,
				panX: viewportStartPanX.value + e.touches[0].x - viewportStartX.value,
				panY: viewportStartPanY.value + e.touches[0].y - viewportStartY.value
			} as Viewport
			redraw()
			return
		}
		if (e.touches.length === 0) return
		const touch = e.touches[0]
		const tx = touch.x
		const ty = touch.y

		if (isClosed.value) {
			if (isDraggingVertex.value && draggedVertexIndex.value !== -1) {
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
		const wasViewportGesture = isPanningViewport.value || isPinchingViewport.value
		if (e.touches.length === 0) {
			isPanningViewport.value = false
			isPinchingViewport.value = false
		}
		if (wasViewportGesture) return
		const touchList = e.changedTouches
		if (isClosed.value) {
			if (isDraggingVertex.value) {
				isDraggingVertex.value = false
				draggedVertexIndex.value = -1
				snappedGuide.value = null
				notifyArea(Math.round(calculateArea() * 100) / 100)
				redraw()
			} else {
				// Click wall segment check
				if (touchList.length > 0) {
					const touch = touchList[0]
					const tx = touch.x
					const ty = touch.y
					const travel = Math.sqrt((tx - startTouchX.value) * (tx - startTouchX.value) + (ty - startTouchY.value) * (ty - startTouchY.value))

					// Less than 5px is treated as a Tap click
					if (travel < 5.0) {
						const vp = getViewport()
						const vx = (tx - vp.panX) / vp.zoom
						const vy = (ty - vp.panY) / vp.zoom
						const n = points.value.length

						for (let i = 0; i < n; i++) {
							const p1 = points.value[i]
							const p2 = points.value[(i + 1) % n]
							const midX = (p1.x + p2.x) * vp.zoom / 2 + vp.panX
							const midY = (p1.y + p2.y) * vp.zoom / 2 + vp.panY
							const dx = tx - midX
							const dy = ty - midY
							if (dx * dx + dy * dy <= 20.0 * 20.0) {
								const now = Date.now()
								const isDoubleClick = isDoubleTap(
									tx,
									ty,
									lastSideTapX.value,
									lastSideTapY.value,
									now,
									lastSideTapTime.value,
									300,
									10
								)
								lastSideTapX.value = tx
								lastSideTapY.value = ty
								lastSideTapTime.value = now
								if (isDoubleClick) {
									clickedSideIndex.value = i
									const distVirtual = Math.sqrt((p2.x - p1.x) * (p2.x - p1.x) + (p2.y - p1.y) * (p2.y - p1.y))
									const curLenM = distVirtual / SCALE
									lastSideTapTime.value = 0.0
									uni.showModal({
										title: '修改边长',
										placeholderText: '请输入新边长(m)',
										editable: true,
										content: curLenM.toFixed(2),
										success: (res) => {
											if (res.confirm && res.content != null) {
												const valM = parseFloat(res.content!)
												if (!isNaN(valM) && valM > 0) {
													applyNewLength(valM)
												}
											}
										}
									})
								}
								break
							}
						}
					}
				}
			}
			return
		}

		const vp = getViewport()

		if (isDrawingNew.value && tempEndPoint.value != null) {
			const endPtVirtual = tempEndPoint.value!
			const endPtScreenX = endPtVirtual.x * vp.zoom + vp.panX
			const endPtScreenY = endPtVirtual.y * vp.zoom + vp.panY

			// Closure check: either distance is close OR snapped directly to the start point points[0]
			const startPtVirtual = points.value[0]
			const startPtScreenX = startPtVirtual.x * vp.zoom + vp.panX
			const startPtScreenY = startPtVirtual.y * vp.zoom + vp.panY
			const dist = Math.sqrt((endPtScreenX - startPtScreenX) * (endPtScreenX - startPtScreenX) + (endPtScreenY - startPtScreenY) * (endPtScreenY - startPtScreenY))

			let shouldClose = dist < hitRadius.value
			// Fix: compare the actual snapped virtual position to points[0] instead of guide.refPtX/Y.
			// guide.refPtX/Y only reflects the first vertex that triggered axis-snapping, NOT the
			// snapped endpoint itself — causing false closure when the X axis aligns with the start
			// point while Y aligns with a different vertex (producing a crosshair on the start point).
			if (!shouldClose && snappedGuide.value != null) {
				const snapDistVirtual = Math.sqrt(
					(endPtVirtual.x - startPtVirtual.x) * (endPtVirtual.x - startPtVirtual.x) +
					(endPtVirtual.y - startPtVirtual.y) * (endPtVirtual.y - startPtVirtual.y)
				)
				if (snapDistVirtual * vp.zoom < hitRadius.value) {
					shouldClose = true
				}
			}

			if (shouldClose && points.value.length >= 3) {
				isClosed.value = true
				tempEndPoint.value = null
				focusedViewport.value = fitViewportToPoints(points.value, canvasWidth.value, canvasHeight.value, 32.0)
				notifyArea(Math.round(calculateArea() * 100) / 100)
			} else {
				points.value.push(endPtVirtual)
			}
		}

		isDrawingNew.value = false
		tempEndPoint.value = null
		snappedGuide.value = null
		redraw()
	}

	const applyNewLength = (valM : number) => {
		const valPX = valM * SCALE
		const i = clickedSideIndex.value
		if (i === -1 || points.value.length < 3) return
		const n = points.value.length
		const j = (i + 1) % n

		const p1 = points.value[i]
		const p2 = points.value[j]

		const dx = p2.x - p1.x
		const dy = p2.y - p1.y
		const oldLen = Math.sqrt(dx * dx + dy * dy)

		if (oldLen > 0.1) {
			const ratio = valPX / oldLen
			if (j !== 0) {
				// Branch A: shift all subsequent points
				const shiftX = (p1.x + dx * ratio) - p2.x
				const shiftY = (p1.y + dy * ratio) - p2.y
				for (let k = j; k < n; k++) {
					points.value[k] = {
						x: points.value[k].x + shiftX,
						y: points.value[k].y + shiftY
					} as Point
				}
			} else {
				// Branch B: only scale p1 relative to p2
				points.value[i] = {
					x: p2.x + (p1.x - p2.x) * ratio,
					y: p2.y + (p1.y - p2.y) * ratio
				} as Point
			}
		}

		notifyArea(Math.round(calculateArea() * 100) / 100)
		redraw()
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
		notifyArea(Math.round(calculateArea() * 100) / 100)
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
		isDraggingVertex.value = false
		draggedVertexIndex.value = -1
		tempEndPoint.value = null
		snappedGuide.value = null
		redraw()
	}

	// Redraw trigger
	const redraw = () => {
		if (getCanvas() != null) {
			getCanvas()!.$callMethod('redraw')
		}
	}

	// Main free canvas drawing function (Draws room shape first)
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
