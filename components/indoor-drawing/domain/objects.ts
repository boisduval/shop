// 货架的图形不对称。摆放与回焦沿用近似包围盒，手柄沿用原始图形的四角。
export const SHELF_SIZE = { width: 19, height: 26 }
export const BOX_SIZE = { width: 45, height: 30 }
export const HANDLE_GAP = 30

// 墙线与门共用屏幕厚度，门的长度仍按户型坐标缩放。
export const WALL_WIDTH = 3.5
export const DOOR_HANDLE_DISTANCE = WALL_WIDTH / 2 + HANDLE_GAP

export type BoxKind = 'cabinet' | 'warehouse' | 'shelf' | 'nonOperating'
export type ObjectKind = BoxKind | 'door'
export type InteractionAction = 'drag' | 'rotate' | 'scale'

export function controlBounds(kind: BoxKind, scaleX: number, scaleY: number, zoom: number) {
	if (kind === 'shelf') {
		const unit = 30 * scaleX * zoom / 100
		return { left: -33 * unit, right: 29 * unit, top: -36 * unit, bottom: 50 * unit }
	}
	const x = BOX_SIZE.width / 2 * scaleX * zoom
	const y = BOX_SIZE.height / 2 * scaleY * zoom
	return { left: -x, right: x, top: -y, bottom: y }
}

export interface Door {
	x: number
	y: number
	angle: number
	width: number
}

export interface BoxObject {
	x: number
	y: number
	angle: number
	scale: number
	// 非经营区域允许独立调整高度，其余物件等比缩放。
	scaleY?: number
}

export type Shelf = BoxObject

export interface DrawingObjects {
	doors: Door[]
	shelves: Shelf[]
	cabinet: BoxObject
	cabinetVisible: boolean
	warehouse: BoxObject | null
	nonOperating: BoxObject | null
}

export interface Selection {
	kind: ObjectKind | 'none'
	index: number
}

export interface HitResult extends Selection {
	kind: ObjectKind
	action: InteractionAction
	handle: number
	// 移动时为触点相对中心的偏移，缩放时为对侧锚点。
	x: number
	y: number
}

export function getBox(objects: DrawingObjects, kind: Selection['kind'], index: number): BoxObject | null {
	switch (kind) {
		case 'cabinet': return objects.cabinetVisible ? objects.cabinet : null
		case 'warehouse': return objects.warehouse
		case 'nonOperating': return objects.nonOperating
		case 'shelf': return objects.shelves[index] ?? null
		default: return null
	}
}

export function boxHeightScale(box: BoxObject): number {
	return box.scaleY ?? box.scale
}

// 在画布坐标系内摆放。首个货架靠右，后续货架沿用前一个的角度和缩放。
export function createNextShelf(maxX: number, minY: number, previous: Shelf | null): Shelf {
	if (previous == null) {
		return { x: maxX - 35.0, y: minY + 75.0, angle: 0.0, scale: 1.35 } as Shelf
	}

	const angle = previous.angle
	const width = (SHELF_SIZE.width * Math.abs(Math.cos(angle)) + SHELF_SIZE.height * Math.abs(Math.sin(angle))) * previous.scale
	return {
		x: previous.x + width + 12.0,
		y: previous.y,
		angle: angle,
		scale: previous.scale
	} as Shelf
}
