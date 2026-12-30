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
): { x: number, y: number, angle: number, isSnapped: boolean } {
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

	return { x: bestX, y: bestY, angle: bestAngle, isSnapped }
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

const WALL_GAP = 10
const MIN_CONTACT = 5

// 在非经营区域的局部坐标中检查中心是否在室内，且没有墙穿过矩形内部。
// 允许贴边。仅检查四角会漏掉凹形户型中伸入矩形的缺口。
function fullyInsideRoom(vertices: Point[], center: Point, width: number, height: number, angle: number): boolean {
	const c = Math.cos(angle)
	const s = Math.sin(angle)
	const halfW = width / 2 - 1e-8
	const halfH = height / 2 - 1e-8
	if (vertices.length < 3 || halfW <= 0 || halfH <= 0) return false
	const local = vertices.map(p => {
		const x = p.x - center.x
		const y = p.y - center.y
		return { x: x * c + y * s, y: y * c - x * s }
	})
	let inside = false
	for (let i = 0; i < local.length; i++) {
		const a = local[i]
		const b = local[(i + 1) % local.length]
		const dx = b.x - a.x
		const dy = b.y - a.y
		if ((a.y > 0) !== (b.y > 0) && a.x - a.y * dx / dy > 0) inside = !inside

		// 分离轴检测：矩形的两个轴和墙段法线。
		if (Math.min(a.x, b.x) >= halfW || Math.max(a.x, b.x) <= -halfW ||
			Math.min(a.y, b.y) >= halfH || Math.max(a.y, b.y) <= -halfH) continue
		if (Math.abs(a.x * dy - a.y * dx) < halfW * Math.abs(dy) + halfH * Math.abs(dx)) return false
	}
	return inside
}

// 只统计落在墙边容差带内的矩形部分，避免旋转后的外接框误触相邻墙。
export function connectedWalls(vertices: Point[], center: Point, width: number, height: number, angle: number, zoom: number): WallSegment[] {
	const result: WallSegment[] = []
	if (!fullyInsideRoom(vertices, center, width, height, angle)) return result
	const gap = WALL_GAP / zoom
	const minLength = MIN_CONTACT / zoom
	for (const wall of generateWallSegments(vertices)) {
		const dx = center.x - wall.p1.x
		const dy = center.y - wall.p1.y
		const cos = Math.cos(wall.angle)
		const sin = Math.sin(wall.angle)
		const length = (wall.p2.x - wall.p1.x) * cos + (wall.p2.y - wall.p1.y) * sin
		if (length < minLength) continue

		// 以墙起点为原点，x 沿墙，y 为到墙的有向距离。
		const x = dx * cos + dy * sin
		const y = dy * cos - dx * sin
		const c = Math.cos(angle - wall.angle)
		const s = Math.sin(angle - wall.angle)
		const u = { x: width * c / 2, y: width * s / 2 }
		const v = { x: -height * s / 2, y: height * c / 2 }
		const corners = [
			{ x: x - u.x - v.x, y: y - u.y - v.y },
			{ x: x + u.x - v.x, y: y + u.y - v.y },
			{ x: x + u.x + v.x, y: y + u.y + v.y },
			{ x: x - u.x + v.x, y: y - u.y + v.y }
		]
		let left = length
		let right = 0
		for (let i = 0; i < 4; i++) {
			const a = corners[i]
			const b = corners[(i + 1) % 4]
			if (Math.abs(a.y) <= gap + 1e-8) {
				left = Math.min(left, a.x)
				right = Math.max(right, a.x)
			}
			// 加入矩形边与容差带两侧的交点。
			for (const limit of [-gap, gap]) {
				if ((a.y < limit) === (b.y < limit)) continue
				const hit = a.x + (b.x - a.x) * (limit - a.y) / (b.y - a.y)
				left = Math.min(left, hit)
				right = Math.max(right, hit)
			}
		}
		if (Math.min(length, right) - Math.max(0, left) >= minLength - 1e-8) result.push(wall)
	}
	return result
}
