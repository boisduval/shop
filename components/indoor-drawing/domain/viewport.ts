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


export function pointDistance(a: Point, b: Point): number {
	const dx = a.x - b.x
	const dy = a.y - b.y
	return Math.sqrt(dx * dx + dy * dy)
}

// 保持双指中心对应的画布坐标不变，缩放范围与回焦范围分别计算。
export function pinchViewport(initial: Viewport, startDistance: number, a: Point, b: Point): Viewport {
	const centerX = (a.x + b.x) / 2
	const centerY = (a.y + b.y) / 2
	const zoom = Math.max(0.25, Math.min(4, initial.zoom * pointDistance(a, b) / startDistance))
	const x = (centerX - initial.panX) / initial.zoom
	const y = (centerY - initial.panY) / initial.zoom
	return { zoom, panX: centerX - x * zoom, panY: centerY - y * zoom }
}

export function panViewport(initial: Viewport, start: Point, current: Point): Viewport {
	return {
		zoom: initial.zoom,
		panX: initial.panX + current.x - start.x,
		panY: initial.panY + current.y - start.y
	}
}
