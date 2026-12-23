import { touchPoint } from './viewportGesture'
import { panViewport, pinchViewport, pointDistance } from '../domain/viewport'
import type { DrawingState } from './drawingState'
import { type Door, getBox } from '../domain/objects'
import { calculateDoorScaleAndPos, calculateCabinetScaleAndPos, calculateFreeRectScaleAndPos } from '../domain/controls'
import { type Point, generateWallSegments, snapDoorToWall } from '../domain/geometry'
import { hitTest } from '../domain/hitTest'

export interface InteractionProps {
	vertices: Point[]
	isClosed: boolean
	freeViewport: boolean
	freeTouchStart?: (event: TouchEvent, hitObject: boolean) => boolean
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

	const beginPinch = (e: TouchEvent) => {
		gesture.mode = 'pinch'
		gesture.startDistance = pointDistance(touchPoint(e, 0), touchPoint(e, 1))
		gesture.initial = { ...viewport }
	}

	const onTouchStart = (e : TouchEvent) => {
		if (e.touches.length === 0) return
		if (!props.freeViewport && e.touches.length >= 2) {
			beginPinch(e)
			return
		}

		// 单指只查询一次。自由画布优先处理顶点和视口，物件继续使用同一命中结果。
		const touch = e.touches[0]
		const hit = props.isClosed && e.touches.length === 1 ? findHit(touch.x, touch.y) : null
		if (props.freeViewport && props.freeTouchStart?.(e, hit != null)) {
			state.interaction = null
			return
		}
		if (!props.isClosed) return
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
		if (!props.freeViewport) {
			gesture.mode = 'pan'
			gesture.start = touchPoint(e, 0)
			gesture.initial = { ...viewport }
		}
	}

	const onTouchMove = (e : TouchEvent) => {
		emit('canvas-touchmove', e)
		if (!props.freeViewport) {
			if (e.touches.length >= 2) {
				if (gesture.mode !== 'pinch') beginPinch(e)
				if (gesture.startDistance > 0) {
					const next = pinchViewport(gesture.initial, gesture.startDistance, touchPoint(e, 0), touchPoint(e, 1))
					Object.assign(viewport, next)
					draw()
				}
				return
			}
			if (e.touches.length === 1 && gesture.mode === 'pan') {
				const next = panViewport(gesture.initial, gesture.start, touchPoint(e, 0))
				viewport.panX = next.panX
				viewport.panY = next.panY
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
				door.x = size.x
				door.y = size.y
				door.width = size.width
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
				box.x = size.x
				box.y = size.y
				box.scale = size.scaleX
				box.scaleY = size.scaleY
			} else {
				const style = hit.kind === 'cabinet' ? props.cabinetStyle : 'default'
				const size = calculateCabinetScaleAndPos(vx, vy, hit.x, hit.y, box.angle, hit.handle, style)
				box.x = size.x
				box.y = size.y
				box.scale = size.scale
			}
		}
		draw()
	}

	// 拖动时优先吸附附近墙面，超出距离时仍贴最近墙。旋转结束时只调整有效投影。
	const alignDoor = (door: Door, dragging: boolean): boolean => {
		if (props.vertices.length < 3) return false
		const segments = generateWallSegments(props.vertices)
		let snap = snapDoorToWall(door, segments, dragging ? 60 / viewZoom() : 999999)
		if (!snap.isSnapped) {
			if (!dragging) return false
			snap = snapDoorToWall(door, segments, 999999)
		}
		door.x = snap.x
		door.y = snap.y
		const wall = snap.angle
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

	return { onTouchStart, onTouchMove, onTouchEnd, viewZoom, viewPanX, viewPanY }
}
