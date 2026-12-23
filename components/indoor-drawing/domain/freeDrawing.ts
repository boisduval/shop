import type { Point } from './geometry'


/**
 * 视口变换参数结构体
 */
export interface Viewport {
	zoom: number
	panX: number
	panY: number
}

export function fitViewportToPoints(points: Point[], width: number, height: number, padding: number = 32.0): Viewport {
	if (points.length === 0) return { zoom: 1.0, panX: 0.0, panY: 0.0 } as Viewport

	let minX = points[0].x
	let maxX = points[0].x
	let minY = points[0].y
	let maxY = points[0].y
	for (let i = 1; i < points.length; i++) {
		const point = points[i]
		minX = Math.min(minX, point.x)
		maxX = Math.max(maxX, point.x)
		minY = Math.min(minY, point.y)
		maxY = Math.max(maxY, point.y)
	}

	const boxWidth = Math.max(maxX - minX, 1.0)
	const boxHeight = Math.max(maxY - minY, 1.0)
	const availableWidth = Math.max(width - padding * 2.0, 1.0)
	const availableHeight = Math.max(height - padding * 2.0, 1.0)
	const zoom = Math.max(0.1, Math.min(4.0, Math.min(availableWidth / boxWidth, availableHeight / boxHeight)))
	const centerX = (minX + maxX) / 2.0
	const centerY = (minY + maxY) / 2.0
	return {
		zoom: zoom,
		panX: width / 2.0 - centerX * zoom,
		panY: height / 2.0 - centerY * zoom
	} as Viewport
}

/**
 * 智能吸附与对准辅助线结构体
 */
export interface SnappedGuide {
	x?: number
	y?: number
	refPtX: number
	refPtY: number
	hasX: boolean
	hasY: boolean
}

/**
 * 判断两次触摸是否构成双击
 * @param x 当前触摸X坐标
 * @param y 当前触摸Y坐标
 * @param previousX 上一次触摸X坐标
 * @param previousY 上一次触摸Y坐标
 * @param timestamp 当前触摸时间戳（毫秒）
 * @param previousTimestamp 上一次触摸时间戳（毫秒）
 * @param maxInterval 双击最大间隔（毫秒）
 * @param maxDistance 两次触摸的最大距离（像素）
 */
export function isDoubleTap(
	x: number,
	y: number,
	previousX: number,
	previousY: number,
	timestamp: number,
	previousTimestamp: number,
	maxInterval: number = 300,
	maxDistance: number = 30
): boolean {
	const elapsed = timestamp - previousTimestamp
	if (elapsed < 0 || elapsed > maxInterval) return false
	const dx = x - previousX
	const dy = y - previousY
	return dx * dx + dy * dy <= maxDistance * maxDistance
}

/**
 * 计算多边形所有顶点在画布中的外包矩形，并计算合理的缩放比 zoom 与平移量 pan，使图形保持在画布中心
 * @param points 顶点数组
 * @param isDrawingNew 是否处于新顶点绘制拉线状态
 * @param tempEndPoint 临时拉线终点
 * @param width 画布宽度
 * @param height 画布高度
 */
export function getFreeViewport(
	points: Point[],
	isDrawingNew: boolean,
	tempEndPoint: Point | null,
	width: number,
	height: number
): Viewport {
	// 如果顶点数量小于 2，返回默认视口，防止放置第一个点时视图跳动
	if (points.length < 2) {
		return { zoom: 1.0, panX: 0.0, panY: 0.0 } as Viewport
	}

	let minX = points[0].x
	let maxX = points[0].x
	let minY = points[0].y
	let maxY = points[0].y

	for (let i = 1; i < points.length; i++) {
		const pt = points[i]
		if (pt.x < minX) minX = pt.x
		if (pt.x > maxX) maxX = pt.x
		if (pt.y < minY) minY = pt.y
		if (pt.y > maxY) maxY = pt.y
	}

	// 如果正在拉线，将临时终点也纳入包围盒计算，防止拉线超出屏幕
	if (isDrawingNew && tempEndPoint != null) {
		const cur = tempEndPoint!
		if (cur.x < minX) minX = cur.x
		if (cur.x > maxX) maxX = cur.x
		if (cur.y < minY) minY = cur.y
		if (cur.y > maxY) maxY = cur.y
	}

	const boxW = maxX - minX
	const boxH = maxY - minY
	const boxCX = (minX + maxX) / 2
	const boxCY = (minY + maxY) / 2

	const padding = 40.0
	let zoomVal = 1.0

	// 计算自适应缩放比例（限制在 0.1~2.0 之间）
	if (boxW > 0 || boxH > 0) {
		const zoomX = (width - padding * 2) / Math.max(boxW, 1.0)
		const zoomY = (height - padding * 2) / Math.max(boxH, 1.0)
		zoomVal = Math.min(zoomX, zoomY)
		zoomVal = Math.max(0.1, Math.min(2.0, zoomVal))
	}

	// 视口居中平移量
	const panX = width / 2 - zoomVal * boxCX
	const panY = height / 2 - zoomVal * boxCY

	return { zoom: zoomVal, panX: panX, panY: panY } as Viewport
}

/**
 * 屏幕坐标磁吸吸附计算（吸附阈值 10px）
 * 计算输入点与所有已存在顶点在屏幕坐标系下的相对距离，若满足条件则强行对齐
 * @param tx 触屏X坐标
 * @param ty 触屏Y坐标
 * @param points 顶点数组
 * @param excludeIndex 计算吸附时需要排除的顶点索引（例如拖拽自身时排除自身）
 * @param vp 视口变换参数
 */
export function snapFreePoint(
	tx: number,
	ty: number,
	points: Point[],
	excludeIndex: number,
	vp: Viewport
): { snappedPt: Point, guide: SnappedGuide | null } {
	let snappedTx = tx
	let snappedTy = ty
	let guide = null as SnappedGuide | null

	let snappedX = false
	let snappedY = false
	let refPtX = 0.0
	let refPtY = 0.0

	const SNAP_THRESHOLD_PX = 10.0 // 吸附阈值 10px

	for (let i = 0; i < points.length; i++) {
		if (i === excludeIndex) continue
		const refPtVirtual = points[i]

		// 转换到屏幕坐标系进行距离判定
		const refPtScreenX = refPtVirtual.x * vp.zoom + vp.panX
		const refPtScreenY = refPtVirtual.y * vp.zoom + vp.panY

		// 水平磁吸对齐 (Y轴对齐)
		if (!snappedX && Math.abs(tx - refPtScreenX) < SNAP_THRESHOLD_PX) {
			snappedTx = refPtScreenX
			snappedX = true
			refPtX = refPtScreenX
			refPtY = refPtScreenY
		}
		// 垂直磁吸对齐 (X轴对齐)
		if (!snappedY && Math.abs(ty - refPtScreenY) < SNAP_THRESHOLD_PX) {
			snappedTy = refPtScreenY
			snappedY = true
			if (!snappedX) {
				refPtX = refPtScreenX
				refPtY = refPtScreenY
			}
		}
	}

	// 记录吸附辅助线数据
	if (snappedX || snappedY) {
		guide = {
			x: snappedX ? snappedTx : undefined,
			y: snappedY ? snappedTy : undefined,
			refPtX: refPtX,
			refPtY: refPtY,
			hasX: snappedX,
			hasY: snappedY
		} as SnappedGuide
	}

	// 将磁吸后的屏幕坐标重新转换回虚拟坐标空间存储
	const vx = (snappedTx - vp.panX) / vp.zoom
	const vy = (snappedTy - vp.panY) / vp.zoom

	return {
		snappedPt: { x: vx, y: vy } as Point,
		guide: guide
	}
}

// 修改普通边时平移后续顶点，修改闭合边时保持起点不动。
export function resizeEdge(points: Point[], index: number, length: number): Point[] {
	if (points.length < 3 || index < 0 || index >= points.length) return points
	const next = (index + 1) % points.length
	const a = points[index]
	const b = points[next]
	const dx = b.x - a.x
	const dy = b.y - a.y
	const oldLength = Math.sqrt(dx * dx + dy * dy)
	if (oldLength <= 0.1) return points

	const result = points.slice()
	const ratio = length / oldLength
	if (next === 0) {
		result[index] = { x: b.x - dx * ratio, y: b.y - dy * ratio } as Point
		return result
	}
	const shiftX = a.x + dx * ratio - b.x
	const shiftY = a.y + dy * ratio - b.y
	for (let i = next; i < points.length; i++) {
		result[i] = { x: points[i].x + shiftX, y: points[i].y + shiftY } as Point
	}
	return result
}
