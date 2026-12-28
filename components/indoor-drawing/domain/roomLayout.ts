import type { Record } from '../../../utils/types'
import type { Point } from './geometry'
import { isTrapezoid } from './shapes'

function lShapeSize(params: Record<string, any>) {
	return {
		width: (params['lTop'] as number) + (params['cutWidth'] as number),
		height: (params['cutHeight'] as number) + (params['lRight'] as number)
	}
}

/**
 * 计算当前动态缩放比
 */
export function getCanvasScale(
	shapeType: string,
	params: Record<string, any>,
	canvasWidth: number,
	canvasHeight: number,
	padding: number
): number {
	if (shapeType === 'rect' || shapeType === 'lShape') {
		const size = shapeType === 'lShape' ? lShapeSize(params) : {
			width: params['rectW'] as number,
			height: params['rectH'] as number
		}
		const rw = size.width
		const rh = size.height
		if (rw <= 0 || rh <= 0) return 40.0
		const scaleX = (canvasWidth - padding * 2) / rw
		const scaleY = (canvasHeight - padding * 2) / rh
		return Math.min(scaleX, scaleY)
	} else if (isTrapezoid(shapeType)) {
		const tt = params['trapTop'] as number
		const tb = params['trapBottom'] as number
		const th = params['trapH'] as number
		const to = params['trapOffset'] as number
		if (tt <= 0 || tb <= 0 || th <= 0) return 40.0
		const minX = Math.min(0.0, to)
		const maxX = Math.max(tb, to + tt)
		const actualW = maxX - minX
		const scaleX = (canvasWidth - padding * 2) / actualW
		const scaleY = (canvasHeight - padding * 2) / th
		return Math.min(scaleX, scaleY)
	}
	return 40.0
}

/**
 * 计算当前房间顶点坐标
 */
export function getRoomVertices(
	shapeType: string,
	params: Record<string, any>,
	canvasWidth: number,
	canvasHeight: number,
	scale: number
): Point[] {
	const vertices: Point[] = []

	if (shapeType === 'rect') {
		const rw = params['rectW'] as number
		const rh = params['rectH'] as number
		const sw = rw * scale
		const sh = rh * scale
		const x0 = (canvasWidth - sw) / 2
		const y0 = (canvasHeight - sh) / 2

		vertices.push({ x: x0, y: y0 } as Point)
		vertices.push({ x: x0 + sw, y: y0 } as Point)
		vertices.push({ x: x0 + sw, y: y0 + sh } as Point)
		vertices.push({ x: x0, y: y0 + sh } as Point)
	} else if (shapeType === 'lShape') {
		const size = lShapeSize(params)
		const left = (canvasWidth - size.width * scale) / 2
		const top = (canvasHeight - size.height * scale) / 2
		const right = canvasWidth - left
		const bottom = canvasHeight - top
		const innerX = right - params['cutWidth'] * scale
		const innerY = top + params['cutHeight'] * scale

		// 从左上角顺时针，第二、三条边围出右上缺角。
		vertices.push({ x: left, y: top } as Point)
		vertices.push({ x: innerX, y: top } as Point)
		vertices.push({ x: innerX, y: innerY } as Point)
		vertices.push({ x: right, y: innerY } as Point)
		vertices.push({ x: right, y: bottom } as Point)
		vertices.push({ x: left, y: bottom } as Point)
	} else if (isTrapezoid(shapeType)) {
		const tt = params['trapTop'] as number
		const tb = params['trapBottom'] as number
		const th = params['trapH'] as number
		const to = params['trapOffset'] as number

		const minX = Math.min(0.0, to)
		const maxX = Math.max(tb, to + tt)
		const actualW = maxX - minX

		const sw_top = tt * scale
		const sw_bottom = tb * scale
		const sh = th * scale
		const soff = to * scale
		const sw_max = actualW * scale
		const sminX = minX * scale

		const L = (canvasWidth - sw_max) / 2
		const T = (canvasHeight - sh) / 2

		vertices.push({ x: L + soff - sminX, y: T } as Point)
		vertices.push({ x: L + soff + sw_top - sminX, y: T } as Point)
		vertices.push({ x: L + sw_bottom - sminX, y: T + sh } as Point)
		vertices.push({ x: L - sminX, y: T + sh } as Point)
	}
	return vertices
}
