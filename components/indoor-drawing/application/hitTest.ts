import { DrawingState } from './drawingState'
import { ObjectService } from './objectService'
import { getDoorRotationHandlePos } from '../domain/controls'

export function createHitTest(state: DrawingState, objects: ObjectService, viewZoom: () => number, cabinetStyle: () => string) {
	const { isRectKind, readRectObj, RECT_KINDS } = objects

	// 通用四角命中：命中返回角索引并把对角点写入 anchor，未命中返回 -1
	const hitTestCorners = (vx : number, vy : number, xs : number[], ys : number[], radius : number) : number => {
		for (let i = 0; i < 4; i++) {
			const dx = vx - xs[i]
			const dy = vy - ys[i]
			if (Math.sqrt(dx * dx + dy * dy) < radius) {
				const opp = (i + 2) % 4
				state.anchorX = xs[opp]
				state.anchorY = ys[opp]
				return i
			}
		}
		return -1
	}

	// 纯命中测试：返回动作名，不修改选中状态。free-canvas 用它判断触摸是否落在物体上，
	// 避免把物体拖动误判成视口平移。命中手柄时同时写入锚点供后续拖动使用。
	const hitTestObjectAction = (vx : number, vy : number) : string => {
		if (state.activeObjectType === 'door' && state.activeDoorIndex >= 0 && state.activeDoorIndex < state.doors.length) {
			const door = state.doors[state.activeDoorIndex]
			// 手柄为屏幕固定大小，命中位置需按 1/viewZoom 折算到模型坐标
			const doorHandleDist = door.thickness / 2.0 + 30.0 / viewZoom()
			const rp = getDoorRotationHandlePos(door.x, door.y, door.angle, doorHandleDist)
			if (Math.sqrt((vx - rp.x) * (vx - rp.x) + (vy - rp.y) * (vy - rp.y)) < 25 / viewZoom()) return 'door-rotate'
			const dp = getDoorRotationHandlePos(door.x, door.y, door.angle, -doorHandleDist)
			if (Math.sqrt((vx - dp.x) * (vx - dp.x) + (vy - dp.y) * (vy - dp.y)) < 25 / viewZoom()) return 'door-drag'

			const dAngle = door.angle
			const dw = door.width
			const dgx1 = door.x - dw / 2.0 * Math.cos(dAngle)
			const dgy1 = door.y - dw / 2.0 * Math.sin(dAngle)
			const dgx2 = door.x + dw / 2.0 * Math.cos(dAngle)
			const dgy2 = door.y + dw / 2.0 * Math.sin(dAngle)
			if (Math.sqrt((vx - dgx1) * (vx - dgx1) + (vy - dgy1) * (vy - dgy1)) < 20 / viewZoom()) {
				state.draggedDoorEnd = 0
				state.anchorX = dgx2
				state.anchorY = dgy2
				return 'door-scale'
			} else if (Math.sqrt((vx - dgx2) * (vx - dgx2) + (vy - dgy2) * (vy - dgy2)) < 20 / viewZoom()) {
				state.draggedDoorEnd = 1
				state.anchorX = dgx1
				state.anchorY = dgy1
				return 'door-scale'
			}
		}

		if (isRectKind(state.activeObjectType)) {
			const kind = state.activeObjectType
			const rect = readRectObj(kind)
			if (rect.initialized) {
				const isShelf = kind === 'shelf'
				// 手柄按屏幕固定大小绘制，命中位置折算回模型坐标
				const handleDist = 15.0 * rect.scaleY + 30.0 / viewZoom()
				const cDragX = rect.x - handleDist * Math.sin(rect.angle)
				const cDragY = rect.y + handleDist * Math.cos(rect.angle)
				const cRotX = rect.x + handleDist * Math.sin(rect.angle)
				const cRotY = rect.y - handleDist * Math.cos(rect.angle)
				if (Math.sqrt((vx - cRotX) * (vx - cRotX) + (vy - cRotY) * (vy - cRotY)) < 25 / viewZoom()) return kind + '-rotate'
				if (Math.sqrt((vx - cDragX) * (vx - cDragX) + (vy - cDragY) * (vy - cDragY)) < 25 / viewZoom()) {
					state.dragStartOffsetX = vx - rect.x
					state.dragStartOffsetY = vy - rect.y
					return kind + '-drag'
				}

				const shelfUnit = 30 * rect.scaleX / 100
				const clx = isShelf ? [-33 * shelfUnit, 29 * shelfUnit, 29 * shelfUnit, -33 * shelfUnit] : [-22.5 * rect.scaleX, 22.5 * rect.scaleX, 22.5 * rect.scaleX, -22.5 * rect.scaleX]
				const cly = isShelf ? [-36 * shelfUnit, -36 * shelfUnit, 50 * shelfUnit, 50 * shelfUnit] : [-15 * rect.scaleY, -15 * rect.scaleY, 15 * rect.scaleY, 15 * rect.scaleY]
				const xs : number[] = []
				const ys : number[] = []
				for (let i = 0; i < 4; i++) {
					xs.push(rect.x + clx[i] * Math.cos(rect.angle) - cly[i] * Math.sin(rect.angle))
					ys.push(rect.y + clx[i] * Math.sin(rect.angle) + cly[i] * Math.cos(rect.angle))
				}
				const cornerIdx = hitTestCorners(vx, vy, xs, ys, 20 / viewZoom())
				if (cornerIdx >= 0) {
					state.draggedCornerIndex = cornerIdx
					return kind + '-scale'
				}
			}
		}

		for (let i = 0; i < state.doors.length; i++) {
			const door = state.doors[i]
			if (Math.sqrt((vx - door.x) * (vx - door.x) + (vy - door.y) * (vy - door.y)) < 25.0 / viewZoom()) {
				state.activeDoorIndex = i
				return 'door-drag'
			}
		}

		for (let i = 0; i < RECT_KINDS.length; i++) {
			const kind = RECT_KINDS[i]
			if (kind === 'shelf') {
				for (let j = 0; j < state.shelves.length; j++) {
					const shelf = state.shelves[j]
					const dx = vx - shelf.x
					const dy = vy - shelf.y
					if (Math.sqrt(dx * dx + dy * dy) < 30.0 / viewZoom()) {
						state.activeShelfIndex = j
						state.dragStartOffsetX = dx
						state.dragStartOffsetY = dy
						return 'shelf-drag'
					}
				}
				continue
			}
			const rect = readRectObj(kind)
			if (!rect.initialized) continue
			const dx = vx - rect.x
			const dy = vy - rect.y
			if (Math.sqrt(dx * dx + dy * dy) < 30.0 / viewZoom()) {
				state.dragStartOffsetX = dx
				state.dragStartOffsetY = dy
				return kind + '-drag'
			}
		}
		return 'none'
	}

	return hitTestObjectAction
}
