import type { Point } from './geometry'
import { BOX_SIZE, SHELF_SIZE, boxHeightScale, BoxObject, DrawingObjects } from './objects'

// 回焦在计算缩放之前执行，保留原有的门包围盒，避免缩放改变回焦范围。
const DOOR_FOCUS_HEIGHT = 6

export function getFocusPoints(vertices: Point[], objects: DrawingObjects): Point[] {
	const result : Point[] = []
	for (let i = 0; i < vertices.length; i++) result.push(vertices[i])
	// 只按物体本体计算包围盒，不把移动/旋转手柄及其连线算进去
	const addRotatedBox = (cx : number, cy : number, w : number, h : number, angle : number) => {
		const hw = w / 2.0
		const hh = h / 2.0
		const c = Math.cos(angle)
		const s = Math.sin(angle)
		const corners : number[][] = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]
		for (let i = 0; i < corners.length; i++) {
			const px = corners[i][0]
			const py = corners[i][1]
			result.push({ x: cx + px * c - py * s, y: cy + px * s + py * c } as Point)
		}
	}
	for (let i = 0; i < objects.doors.length; i++) {
		const door = objects.doors[i]
		addRotatedBox(door.x, door.y, door.width, DOOR_FOCUS_HEIGHT, door.angle)
	}
	const addBox = (box: BoxObject, size: { width: number, height: number }) => {
		addRotatedBox(box.x, box.y, size.width * box.scale, size.height * boxHeightScale(box), box.angle)
	}
	if (objects.cabinetVisible) addBox(objects.cabinet, BOX_SIZE)
	if (objects.warehouse != null) addBox(objects.warehouse, BOX_SIZE)
	for (const shelf of objects.shelves) addBox(shelf, SHELF_SIZE)
	if (objects.nonOperating != null) addBox(objects.nonOperating, BOX_SIZE)
	return result
}
