import { DrawingState } from './drawingState'
import { Door, getBox } from '../domain/objects'
import { calculateDoorScaleAndPos, calculateCabinetScaleAndPos, calculateFreeRectScaleAndPos } from '../domain/controls'
import { Point, generateWallSegments, snapDoorToWall } from '../domain/geometry'
import { hitTest } from '../domain/hitTest'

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
	draw: () => void,
	emit: (event: string, touch: TouchEvent) => void
) {
	const { viewport, gesture } = state
	const viewZoom = () : number => props.freeViewport ? props.zoom : viewport.zoom
	const viewPanX = () : number => props.freeViewport ? props.panX : viewport.panX
	const viewPanY = () : number => props.freeViewport ? props.panY : viewport.panY
	const toObjectX = (x : number) : number => (x - viewPanX()) / viewZoom()
	const toObjectY = (y : number) : number => (y - viewPanY()) / viewZoom()

	const findHit = (x: number, y: number) =>
		hitTest(state.objects, state.selection, toObjectX(x), toObjectY(y), viewZoom())

	const hitTestObject = (x : number, y : number) : boolean => {
		if (!props.isClosed) return false
		return findHit(x, y) != null
	}

	const setFreeTouchConsumed = (v : boolean) => {
		gesture.freeTouchConsumed = v
	}

	const distanceBetweenTouches = (touches: TouchList) : number => {
		if (touches.length < 2) return 0.0
		const dx = touches[0].x - touches[1].x
		const dy = touches[0].y - touches[1].y
		return Math.sqrt(dx * dx + dy * dy)
	}

	const onTouchStart = (e : TouchEvent) => {
		gesture.freeTouchConsumed = false
		emit('canvas-touchstart', e)
		// free 模式下顶点拖拽与视口手势已由 free-canvas 处理，这里只接管物体交互
		if (props.freeViewport && gesture.freeTouchConsumed) return
		if (!props.freeViewport) {
			if (e.touches.length >= 2) {
				gesture.mode = 'pinch'
				gesture.startDistance = distanceBetweenTouches(e.touches)
				gesture.startZoom = viewZoom()
				gesture.startPanX = viewPanX()
				gesture.startPanY = viewPanY()
				return
			}
			if (e.touches.length === 1) {
				gesture.mode = 'pending'
				gesture.startX = e.touches[0].x
				gesture.startY = e.touches[0].y
				gesture.startPanX = viewPanX()
				gesture.startPanY = viewPanY()
			}
		}
		if (!props.isClosed) return
		if (e.touches.length === 0) return
		const touch = e.touches[0]
		const hit = findHit(touch.x, touch.y)
		state.interaction = hit
		if (hit != null) {
			state.selection = { kind: hit.kind, index: hit.index }
			if (hit.action === 'drag') draw()
			return
		}

		// 点击空白处，清除选中状态
		if (state.selection.kind !== 'none') {
			state.selection.kind = 'none'
			state.selection.index = -1
			draw()
		}
		if (gesture.mode === 'pending') gesture.mode = 'pan'
	}

	const onTouchMove = (e : TouchEvent) => {
		emit('canvas-touchmove', e)
		// free 模式下顶点拖拽或视口平移已由 free-canvas 消费，不再处理物体拖动
		if (props.freeViewport && gesture.freeTouchConsumed) return
		if (!props.freeViewport) {
			if (gesture.mode === 'pending' && state.interaction == null) {
				const dx = e.touches[0].x - gesture.startX
				const dy = e.touches[0].y - gesture.startY
				if (dx * dx + dy * dy > 25.0) gesture.mode = 'pan'
			}
			if (e.touches.length >= 2) {
				if (gesture.mode !== 'pinch') {
					gesture.mode = 'pinch'
					gesture.startDistance = distanceBetweenTouches(e.touches)
					gesture.startZoom = viewZoom()
					gesture.startPanX = viewPanX()
					gesture.startPanY = viewPanY()
				}
				const distance = distanceBetweenTouches(e.touches)
				if (gesture.startDistance > 0.0) {
					const centerX = (e.touches[0].x + e.touches[1].x) / 2.0
					const centerY = (e.touches[0].y + e.touches[1].y) / 2.0
					const nextZoom = Math.max(0.25, Math.min(4.0, gesture.startZoom * distance / gesture.startDistance))
					const startObjectX = (centerX - gesture.startPanX) / gesture.startZoom
					const startObjectY = (centerY - gesture.startPanY) / gesture.startZoom
					viewport.zoom = nextZoom
					viewport.panX = centerX - startObjectX * nextZoom
					viewport.panY = centerY - startObjectY * nextZoom
					draw()
				}
				return
			}
			if (e.touches.length === 1 && gesture.mode === 'pan') {
				viewport.panX = gesture.startPanX + e.touches[0].x - gesture.startX
				viewport.panY = gesture.startPanY + e.touches[0].y - gesture.startY
				draw()
				return
			}
		}
		if (!props.isClosed) return
		if (e.touches.length === 0) return
		const touch = e.touches[0]
		const hit = state.interaction
		if (hit == null) return
		const vx = toObjectX(touch.x)
		const vy = toObjectY(touch.y)

		if (hit.kind === 'door') {
			const door = state.objects.doors[hit.index]
			if (door == null) return
			state.isDoorManuallyPlaced = true
			if (hit.action === 'drag') {
				door.x = vx
				door.y = vy
				alignDoor(door, true)
			} else if (hit.action === 'rotate') {
				door.angle = Math.atan2(vy - door.y, vx - door.x) + Math.PI / 2
			} else {
				const size = calculateDoorScaleAndPos(vx, vy, hit.x, hit.y, door.angle, hit.handle)
				door.x = size['x'] as number
				door.y = size['y'] as number
				door.width = size['width'] as number
			}
		} else {
			const box = getBox(state.objects, hit.kind, hit.index)
			if (box == null) return
			if (hit.action === 'drag') {
				box.x = vx - hit.x
				box.y = vy - hit.y
			} else if (hit.action === 'rotate') {
				box.angle = Math.atan2(vy - box.y, vx - box.x) + Math.PI / 2
			} else if (hit.kind === 'nonOperating') {
				const size = calculateFreeRectScaleAndPos(vx, vy, hit.x, hit.y, box.angle, hit.handle, 20 / viewZoom())
				box.x = size['x'] as number
				box.y = size['y'] as number
				box.scale = size['scaleX'] as number
				box.scaleY = size['scaleY'] as number
			} else {
				const style = hit.kind === 'cabinet' ? props.cabinetStyle : 'default'
				const size = calculateCabinetScaleAndPos(vx, vy, hit.x, hit.y, box.angle, hit.handle, style)
				box.x = size['x'] as number
				box.y = size['y'] as number
				box.scale = size['scale'] as number
			}
		}
		draw()
	}

	// 拖动时优先吸附附近墙面，超出距离时仍贴最近墙。旋转结束时只调整有效投影。
	const alignDoor = (door: Door, dragging: boolean): boolean => {
		if (props.vertices.length < 3) return false
		const segments = generateWallSegments(props.vertices)
		let snap = snapDoorToWall(door, segments, dragging ? 60 / viewZoom() : 999999)
		if (!snap['isSnapped']) {
			if (!dragging) return false
			snap = snapDoorToWall(door, segments, 999999)
		}
		door.x = snap['x'] as number
		door.y = snap['y'] as number
		const wall = snap['angle'] as number
		const distance = (angle: number) => Math.abs(((door.angle - angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI)
		door.angle = distance(wall) < distance(wall + Math.PI) ? wall : wall + Math.PI
		return true
	}

	const onTouchEnd = (e: TouchEvent) => {
		emit('canvas-touchend', e)
		if (e.touches.length === 0) gesture.mode = 'none'
		const hit = state.interaction
		if (props.isClosed && hit?.kind === 'door' && hit.action === 'rotate') {
			const door = state.objects.doors[hit.index]
			if (door != null && alignDoor(door, false)) draw()
		}
		state.interaction = null
	}

	return { onTouchStart, onTouchMove, onTouchEnd, hitTestObject, setFreeTouchConsumed, viewZoom, viewPanX, viewPanY }
}
