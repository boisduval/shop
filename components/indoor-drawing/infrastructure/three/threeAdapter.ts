import type { DrawingState } from '../../application/drawingState'
import type { Point } from '../../domain/geometry'
import type { Door, Shelf } from '../../domain/objects'
import type { Record } from '../../../../utils/types'

// 保留旧渲染器需要的像素坐标、首扇门和首个货架字段。
export function toThreeData(state: DrawingState, vertices: Point[], cabinetStyle: string): Record<string, any> {
	const res = {} as Record<string, any>
	res['doors'] = state.doors.map((d : Door) => {
		const doorMap = {} as Record<string, any>
		doorMap['x'] = d.x
		doorMap['y'] = d.y
		doorMap['angle'] = d.angle
		doorMap['width'] = d.width
		return doorMap
	})
	if (state.doors.length > 0) {
		res['doorX'] = state.doors[0].x
		res['doorY'] = state.doors[0].y
		res['doorAngle'] = state.doors[0].angle
		res['doorWidth'] = state.doors[0].width
	}
	res['cabinetX'] = state.cabinetX
	res['cabinetY'] = state.cabinetY
	res['cabinetAngle'] = state.cabinetAngle
	res['cabinetScale'] = state.cabinetScale
	res['cabinetStyle'] = cabinetStyle
	res['warehouse'] = state.isWarehouseInitialized ? { x: state.warehouseX, y: state.warehouseY, angle: state.warehouseAngle, scale: state.warehouseScale } : null
	res['shelves'] = state.shelves.map((s : Shelf) => {
		const shelfMap = {} as Record<string, any>
		shelfMap['x'] = s.x
		shelfMap['y'] = s.y
		shelfMap['angle'] = s.angle
		shelfMap['scale'] = s.scale
		return shelfMap
	})
	res['shelf'] = state.shelves.length > 0 ? { x: state.shelves[0].x, y: state.shelves[0].y, angle: state.shelves[0].angle, scale: state.shelves[0].scale } : null
	res['nonOperatingArea'] = state.isNonOperatingInitialized ? { x: state.nonOperatingX, y: state.nonOperatingY, angle: state.nonOperatingAngle, scaleX: state.nonOperatingScaleX, scaleY: state.nonOperatingScaleY } : null
	res['vertices'] = vertices
	res['width'] = state.canvasWidth
	res['height'] = state.canvasHeight
	return res
}
