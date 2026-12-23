import { DrawingState } from './drawingState'
import { ObjectService } from './objectService'
import { calculateDoorScaleAndPos, calculateCabinetScaleAndPos, calculateFreeRectScaleAndPos } from '../domain/controls'
import { Point, generateWallSegments, snapDoorToWall } from '../domain/geometry'
import { createHitTest } from './hitTest'

export interface InteractionProps {
	vertices: Point[]
	isClosed: boolean
	freeViewport: boolean
	cabinetStyle: string
	zoom: number
	panX: number
	panY: number
}

export function createInteractionService(
	state: DrawingState,
	props: InteractionProps,
	objects: ObjectService,
	draw: () => void,
	emit: (event: string, touch: TouchEvent) => void
) {
	const {
		RECT_KINDS, readRectObj, writeRectObj, readRectFlags,
		setRectFlag, resetRectFlags, hasRectInteraction
	} = objects
	const viewZoom = () : number => props.freeViewport ? props.zoom : state.viewportZoom
	const viewPanX = () : number => props.freeViewport ? props.panX : state.viewportPanX
	const viewPanY = () : number => props.freeViewport ? props.panY : state.viewportPanY
	const toObjectX = (x : number) : number => (x - viewPanX()) / viewZoom()
	const toObjectY = (y : number) : number => (y - viewPanY()) / viewZoom()

	const hitTestObjectAction = createHitTest(state, objects, viewZoom)

	// 统一清除所有物体的拖动/旋转/缩放中间状态
	const resetInteractionFlags = () => {
		state.isDragging = false
		state.isRotating = false
		state.isScalingDoor = false
		for (let i = 0; i < RECT_KINDS.length; i++) resetRectFlags(RECT_KINDS[i])
	}

	const hitTestObject = (x : number, y : number) : boolean => {
		if (!props.isClosed) return false
		return hitTestObjectAction(toObjectX(x), toObjectY(y)) != null
	}

	const setFreeTouchConsumed = (v : boolean) => {
		state.freeTouchConsumed = v
	}

	const distanceBetweenTouches = (touches: TouchList) : number => {
		if (touches.length < 2) return 0.0
		const dx = touches[0].x - touches[1].x
		const dy = touches[0].y - touches[1].y
		return Math.sqrt(dx * dx + dy * dy)
	}

	const onTouchStart = (e : TouchEvent) => {
		state.freeTouchConsumed = false
		emit('canvas-touchstart', e)
		// free 模式下顶点拖拽与视口手势已由 free-canvas 处理，这里只接管物体交互
		if (props.freeViewport && state.freeTouchConsumed) return
		if (!props.freeViewport) {
			if (e.touches.length >= 2) {
				state.gestureMode = 'pinch'
				state.gestureStartDistance = distanceBetweenTouches(e.touches)
				state.gestureStartZoom = viewZoom()
				state.gestureStartPanX = viewPanX()
				state.gestureStartPanY = viewPanY()
				return
			}
			if (e.touches.length === 1) {
				state.gestureMode = 'pending'
				state.gestureStartX = e.touches[0].x
				state.gestureStartY = e.touches[0].y
				state.gestureStartPanX = viewPanX()
				state.gestureStartPanY = viewPanY()
			}
		}
		if (!props.isClosed) return
		if (e.touches.length === 0) return
		const touch = e.touches[0]
		const vx = toObjectX(touch.x)
		const vy = toObjectY(touch.y)
		const hit = hitTestObjectAction(vx, vy)
		if (hit != null) {
			state.activeObjectType = hit.kind
			if (hit.kind === 'door') state.activeDoorIndex = hit.index
			if (hit.kind === 'shelf') state.activeShelfIndex = hit.index
			if (hit.action === 'scale') {
				state.anchorX = hit.x
				state.anchorY = hit.y
				if (hit.kind === 'door') state.draggedDoorEnd = hit.handle
				else state.draggedCornerIndex = hit.handle
			} else if (hit.action === 'drag') {
				state.dragStartOffsetX = hit.x
				state.dragStartOffsetY = hit.y
			}
			if (hit.kind === 'door') {
				state.isDragging = hit.action === 'drag'
				state.isRotating = hit.action === 'rotate'
				state.isScalingDoor = hit.action === 'scale'
			} else {
				setRectFlag(hit.kind, hit.action === 'drag' ? 'dragging' : hit.action === 'rotate' ? 'rotating' : 'scaling', true)
			}
			if (hit.action === 'drag') draw()
			return
		}

		// 点击空白处，清除选中状态
		if (state.activeObjectType !== 'none') {
			state.activeObjectType = 'none'
			state.activeDoorIndex = -1
			state.activeShelfIndex = -1
			draw()
		}
		if (state.gestureMode === 'pending') state.gestureMode = 'pan'
	}

	const onTouchMove = (e : TouchEvent) => {
		emit('canvas-touchmove', e)
		// free 模式下顶点拖拽或视口平移已由 free-canvas 消费，不再处理物体拖动
		if (props.freeViewport && state.freeTouchConsumed) return
		if (!props.freeViewport) {
			if (state.gestureMode === 'pending' && !state.isDragging && !state.isRotating && !state.isScalingDoor && !hasRectInteraction()) {
				const dx = e.touches[0].x - state.gestureStartX
				const dy = e.touches[0].y - state.gestureStartY
				if (dx * dx + dy * dy > 25.0) state.gestureMode = 'pan'
			}
			if (e.touches.length >= 2) {
				if (state.gestureMode !== 'pinch') {
					state.gestureMode = 'pinch'
					state.gestureStartDistance = distanceBetweenTouches(e.touches)
					state.gestureStartZoom = viewZoom()
					state.gestureStartPanX = viewPanX()
					state.gestureStartPanY = viewPanY()
				}
				const distance = distanceBetweenTouches(e.touches)
				if (state.gestureStartDistance > 0.0) {
					const centerX = (e.touches[0].x + e.touches[1].x) / 2.0
					const centerY = (e.touches[0].y + e.touches[1].y) / 2.0
					const nextZoom = Math.max(0.25, Math.min(4.0, state.gestureStartZoom * distance / state.gestureStartDistance))
					const startObjectX = (centerX - state.gestureStartPanX) / state.gestureStartZoom
					const startObjectY = (centerY - state.gestureStartPanY) / state.gestureStartZoom
					state.viewportZoom = nextZoom
					state.viewportPanX = centerX - startObjectX * nextZoom
					state.viewportPanY = centerY - startObjectY * nextZoom
					draw()
				}
				return
			}
			if (e.touches.length === 1 && state.gestureMode === 'pan') {
				state.viewportPanX = state.gestureStartPanX + e.touches[0].x - state.gestureStartX
				state.viewportPanY = state.gestureStartPanY + e.touches[0].y - state.gestureStartY
				draw()
				return
			}
		}
		if (!props.isClosed) return
		if (e.touches.length === 0) return
		const touch = e.touches[0]
		const tx = touch.x
		const ty = touch.y

		// Translate screen coordinates to virtual coordinates
		const vx = toObjectX(tx)
		const vy = toObjectY(ty)

		if (state.isDragging && state.activeDoorIndex >= 0 && state.activeDoorIndex < state.doors.length) {
			state.isDoorManuallyPlaced = true
			const door = state.doors[state.activeDoorIndex]
			let nextX = vx
			let nextY = vy
			let nextAngle = door.angle

			if (props.vertices.length >= 3) {
				const segments = generateWallSegments(props.vertices)
				const snapRes = snapDoorToWall({ x: vx, y: vy } as Point, segments, 60.0 / viewZoom())
				if (snapRes['isSnapped'] as boolean) {
					nextX = snapRes['x'] as number
					nextY = snapRes['y'] as number

					const wallAngle = snapRes['angle'] as number
					const currentAngle = door.angle
					const diff1 = ((currentAngle - wallAngle + Math.PI * 3.0) % (Math.PI * 2.0)) - Math.PI
					const diff2 = ((currentAngle - (wallAngle + Math.PI) + Math.PI * 3.0) % (Math.PI * 2.0)) - Math.PI
					if (Math.abs(diff1) < Math.abs(diff2)) {
						nextAngle = wallAngle
					} else {
						nextAngle = wallAngle + Math.PI
					}
				} else {
					const forceSnapRes = snapDoorToWall({ x: vx, y: vy } as Point, segments, 999999.0)
					nextX = forceSnapRes['x'] as number
					nextY = forceSnapRes['y'] as number

					const wallAngle = forceSnapRes['angle'] as number
					const currentAngle = door.angle
					const diff1 = ((currentAngle - wallAngle + Math.PI * 3.0) % (Math.PI * 2.0)) - Math.PI
					const diff2 = ((currentAngle - (wallAngle + Math.PI) + Math.PI * 3.0) % (Math.PI * 2.0)) - Math.PI
					if (Math.abs(diff1) < Math.abs(diff2)) {
						nextAngle = wallAngle
					} else {
						nextAngle = wallAngle + Math.PI
					}
				}
			}

			door.x = nextX
			door.y = nextY
			door.angle = nextAngle
			draw()
		} else if (state.isRotating && state.activeDoorIndex >= 0 && state.activeDoorIndex < state.doors.length) {
			state.isDoorManuallyPlaced = true
			const door = state.doors[state.activeDoorIndex]
			const dx = vx - door.x
			const dy = vy - door.y
			const rawAngle = Math.atan2(dy, dx) + Math.PI / 2
			door.angle = rawAngle
			draw()
		} else if (state.isScalingDoor && state.activeDoorIndex >= 0 && state.activeDoorIndex < state.doors.length) {
			state.isDoorManuallyPlaced = true
			const door = state.doors[state.activeDoorIndex]
			const doorRes = calculateDoorScaleAndPos(vx, vy, state.anchorX, state.anchorY, door.angle, state.draggedDoorEnd)
			door.x = doorRes['x'] as number
			door.y = doorRes['y'] as number
			door.width = doorRes['width'] as number
			draw()
		} else {
			let rectHandled = false
			for (let i = 0; i < RECT_KINDS.length; i++) {
				const kind = RECT_KINDS[i]
				const flags = readRectFlags(kind)
				if (!flags.dragging && !flags.rotating && !flags.scaling) continue
				const rect = readRectObj(kind)
				if (flags.dragging) {
					writeRectObj(kind, vx - state.dragStartOffsetX, vy - state.dragStartOffsetY, rect.angle, rect.scaleX, rect.scaleY)
				} else if (flags.rotating) {
					writeRectObj(kind, rect.x, rect.y, Math.atan2(vy - rect.y, vx - rect.x) + Math.PI / 2.0, rect.scaleX, rect.scaleY)
				} else if (kind === 'nonOperating') {
					const res = calculateFreeRectScaleAndPos(vx, vy, state.anchorX, state.anchorY, rect.angle, state.draggedCornerIndex, 20.0 / viewZoom())
					writeRectObj(kind, res['x'] as number, res['y'] as number, rect.angle, res['scaleX'] as number, res['scaleY'] as number)
				} else {
					const styleType = kind === 'cabinet' ? props.cabinetStyle : 'default'
					const res = calculateCabinetScaleAndPos(vx, vy, state.anchorX, state.anchorY, rect.angle, state.draggedCornerIndex, styleType)
					writeRectObj(kind, res['x'] as number, res['y'] as number, rect.angle, res['scale'] as number, res['scale'] as number)
				}
				draw()
				rectHandled = true
				break
			}
			if (rectHandled) return
		}
	}

	const onTouchEnd = (e : TouchEvent) => {
		emit('canvas-touchend', e)
		if (e.touches.length === 0) {
			state.gestureMode = 'none'
		}
		if (!props.isClosed) return
		if (state.isRotating && state.activeDoorIndex >= 0 && state.activeDoorIndex < state.doors.length && props.vertices.length >= 3) {
			const door = state.doors[state.activeDoorIndex]
			const segments = generateWallSegments(props.vertices)
			const snapRes = snapDoorToWall({ x: door.x, y: door.y } as Point, segments, 999999.0)
			if (snapRes['isSnapped'] as boolean) {
				door.x = snapRes['x'] as number
				door.y = snapRes['y'] as number

				const wallAngle = snapRes['angle'] as number
				const currentAngle = door.angle
				const diff1 = ((currentAngle - wallAngle + Math.PI * 3.0) % (Math.PI * 2.0)) - Math.PI
				const diff2 = ((currentAngle - (wallAngle + Math.PI) + Math.PI * 3.0) % (Math.PI * 2.0)) - Math.PI
				if (Math.abs(diff1) < Math.abs(diff2)) {
					door.angle = wallAngle
				} else {
					door.angle = wallAngle + Math.PI
				}
				draw()
			}
		}

		resetInteractionFlags()
	}

	return { onTouchStart, onTouchMove, onTouchEnd, hitTestObject, setFreeTouchConsumed, viewZoom, viewPanX, viewPanY }
}
