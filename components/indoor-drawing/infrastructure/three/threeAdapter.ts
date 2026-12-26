import type { DrawingObjects } from '../../domain/objects'

import type { Point } from '../../domain/geometry'
import type { Door, Shelf } from '../../domain/objects'
import type { Record } from '../../../../utils/types'

interface PreviewSource {
	objects: DrawingObjects
	canvasWidth: number
	canvasHeight: number
}

// 保留旧渲染器需要的像素坐标、首扇门和首个货架字段。
export function toThreeData(state: PreviewSource, vertices: Point[], cabinetStyle: string): Record<string, any> {
	const { doors, cabinet, warehouse, shelves, nonOperating } = state.objects
	const res = {} as Record<string, any>
	res['doors'] = doors.map((d : Door) => {
		const doorMap = {} as Record<string, any>
		doorMap['x'] = d.x
		doorMap['y'] = d.y
		doorMap['angle'] = d.angle
		doorMap['width'] = d.width
		return doorMap
	})
	if (doors.length > 0) {
		res['doorX'] = doors[0].x
		res['doorY'] = doors[0].y
		res['doorAngle'] = doors[0].angle
		res['doorWidth'] = doors[0].width
	}
	res['cabinetX'] = cabinet.x
	res['cabinetY'] = cabinet.y
	res['cabinetAngle'] = cabinet.angle
	res['cabinetScale'] = cabinet.scale
	res['cabinetStyle'] = cabinetStyle
	res['warehouse'] = warehouse == null ? null : { x: warehouse.x, y: warehouse.y, angle: warehouse.angle, scale: warehouse.scale }
	res['shelves'] = shelves.map((s : Shelf) => {
		const shelfMap = {} as Record<string, any>
		shelfMap['x'] = s.x
		shelfMap['y'] = s.y
		shelfMap['angle'] = s.angle
		shelfMap['scale'] = s.scale
		return shelfMap
	})
	res['shelf'] = shelves.length > 0 ? { x: shelves[0].x, y: shelves[0].y, angle: shelves[0].angle, scale: shelves[0].scale } : null
	res['nonOperatingArea'] = nonOperating == null ? null : {
		x: nonOperating.x, y: nonOperating.y, angle: nonOperating.angle,
		scaleX: nonOperating.scale, scaleY: nonOperating.scaleY
	}
	res['vertices'] = vertices
	res['width'] = state.canvasWidth
	res['height'] = state.canvasHeight
	return res
}
