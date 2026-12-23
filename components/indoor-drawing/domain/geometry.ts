import type { Record } from '../../../utils/types'

/**
 * 坐标点接口
 */
export interface Point {
	x: number
	y: number
}

/**
 * 墙面线段接口
 */
export interface WallSegment {
	p1: Point
	p2: Point
	angle: number // 弧度值
}

/**
 * 智能吸附计算器
 * 计算点到所有墙面线段的垂直距离，如果小于阈值，则吸附到最近的投影点并调整偏转角
 */
export function snapDoorToWall(
	doorPos: Point,
	segments: WallSegment[],
	threshold: number = 20.0
): Record<string, any> {
	let minDistance = 999999.0
	let bestX = doorPos.x
	let bestY = doorPos.y
	let bestAngle = 0.0
	let isSnapped = false

	for (let i = 0; i < segments.length; i++) {
		const seg = segments[i]
		const p1 = seg.p1
		const p2 = seg.p2

		// 计算线段向量与投影
		const abX = p2.x - p1.x
		const abY = p2.y - p1.y
		const apX = doorPos.x - p1.x
		const apY = doorPos.y - p1.y

		const abLenSq = abX * abX + abY * abY
		if (abLenSq == 0) continue

		// 投影比例 t 限制在 [0, 1] 之间
		let t = (apX * abX + apY * abY) / abLenSq
		t = Math.max(0.0, Math.min(1.0, t))

		// 墙面上最近的投影点
		const projX = p1.x + t * abX
		const projY = p1.y + t * abY

		// 计算门中心到投影点的距离
		const dx = doorPos.x - projX
		const dy = doorPos.y - projY
		const dist = Math.sqrt(dx * dx + dy * dy)

		if (dist < minDistance && dist < threshold) {
			minDistance = dist
			bestX = projX
			bestY = projY
			bestAngle = seg.angle
			isSnapped = true
		}
	}

	const res = {} as Record<string, any>
	res['x'] = bestX
	res['y'] = bestY
	res['angle'] = bestAngle
	res['isSnapped'] = isSnapped
	return res
}

/**
 * 多边形物理面积计算 (Shoelace 算法)
 * @param vertices 顶点数组
 * @param scale 像素与米比例尺 (例如 40.0 像素代表 1米)
 */
export function calculatePolygonArea(vertices: Point[], scale: number): number {
	const n = vertices.length
	if (n < 3) return 0.0

	let area = 0.0
	for (let i = 0; i < n; i++) {
		const j = (i + 1) % n
		area += vertices[i].x * vertices[j].y
		area -= vertices[j].x * vertices[i].y
	}

	const pixelArea = Math.abs(area) / 2.0
	return pixelArea / (scale * scale)
}

/**
 * 墙体线段生成器
 */
export function generateWallSegments(vertices: Point[]): WallSegment[] {
	const segments: WallSegment[] = []
	const n = vertices.length
	for (let i = 0; i < n; i++) {
		const p1 = vertices[i]
		const p2 = vertices[(i + 1) % n]
		const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x)
		segments.push({
			p1: p1,
			p2: p2,
			angle: angle
		} as WallSegment)
	}
	return segments
}
