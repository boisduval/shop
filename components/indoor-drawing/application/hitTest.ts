import type { DrawingState } from './drawingState'
import type { ObjectService } from './objectService'
import { BOX_SIZE, HANDLE_GAP, controlBounds } from '../domain/objects'
import { getDoorRotationHandlePos } from '../domain/controls'

export interface HitResult {
	kind: string
	action: string
	index: number
	handle: number
	// 移动时为触点相对中心的偏移，缩放时为对侧锚点。
	x: number
	y: number
}

function result(kind: string, action: string, index: number, x = 0, y = 0, handle = -1): HitResult {
	return { kind, action, index, x, y, handle }
}

// 查询只读。先判定已选对象的手柄，再按原有对象顺序检测本体。
export function createHitTest(state: DrawingState, objects: ObjectService, viewZoom: () => number) {
	const { isRectKind, readRectObj, RECT_KINDS } = objects
	return (vx: number, vy: number): HitResult | null => {
		const zoom = viewZoom()
		const near = (x: number, y: number, radius: number): boolean => {
			const dx = vx - x
			const dy = vy - y
			return Math.sqrt(dx * dx + dy * dy) < radius / zoom
		}

		const kind = state.activeObjectType
		const index = state.activeDoorIndex
		if (kind === 'door' && index >= 0 && index < state.doors.length) {
			const door = state.doors[index]
			const distance = door.thickness / 2 + HANDLE_GAP / zoom
			const rotate = getDoorRotationHandlePos(door.x, door.y, door.angle, distance)
			const drag = getDoorRotationHandlePos(door.x, door.y, door.angle, -distance)
			if (near(rotate.x, rotate.y, 25)) return result(kind, 'rotate', index)
			if (near(drag.x, drag.y, 25)) return result(kind, 'drag', index)

			const dx = door.width / 2 * Math.cos(door.angle)
			const dy = door.width / 2 * Math.sin(door.angle)
			if (near(door.x - dx, door.y - dy, 20)) return result(kind, 'scale', index, door.x + dx, door.y + dy, 0)
			if (near(door.x + dx, door.y + dy, 20)) return result(kind, 'scale', index, door.x - dx, door.y - dy, 1)
		}

		if (isRectKind(kind)) {
			const rect = readRectObj(kind)
			if (rect.initialized) {
				const item = kind === 'shelf' ? state.activeShelfIndex : -1
				const sin = Math.sin(rect.angle)
				const cos = Math.cos(rect.angle)
				const distance = BOX_SIZE.height / 2 * rect.scaleY + HANDLE_GAP / zoom
				if (near(rect.x + distance * sin, rect.y - distance * cos, 25)) return result(kind, 'rotate', item)
				if (near(rect.x - distance * sin, rect.y + distance * cos, 25)) {
					return result(kind, 'drag', item, vx - rect.x, vy - rect.y)
				}
				const box = controlBounds(kind, rect.scaleX, rect.scaleY, 1)
				const xs = [box.left, box.right, box.right, box.left]
				const ys = [box.top, box.top, box.bottom, box.bottom]
				const x = (i: number) => rect.x + xs[i] * cos - ys[i] * sin
				const y = (i: number) => rect.y + xs[i] * sin + ys[i] * cos
				for (let i = 0; i < 4; i++) {
					if (near(x(i), y(i), 20)) {
						const opposite = (i + 2) % 4
						return result(kind, 'scale', item, x(opposite), y(opposite), i)
					}
				}
			}
		}

		for (let i = 0; i < state.doors.length; i++) {
			const door = state.doors[i]
			if (near(door.x, door.y, 25)) return result('door', 'drag', i)
		}

		for (const target of RECT_KINDS) {
			if (target === 'shelf') {
				for (let i = 0; i < state.shelves.length; i++) {
					const shelf = state.shelves[i]
					if (near(shelf.x, shelf.y, 30)) return result(target, 'drag', i, vx - shelf.x, vy - shelf.y)
				}
			} else {
				const rect = readRectObj(target)
				if (rect.initialized && near(rect.x, rect.y, 30)) {
					return result(target, 'drag', -1, vx - rect.x, vy - rect.y)
				}
			}
		}
		return null
	}
}
