import { type Viewport, panViewport, pinchViewport, pointDistance } from '../domain/viewport'
import type { Point } from '../domain/geometry'

export function touchPoint(e: TouchEvent, index: number): Point {
	const touch = e.touches[index]
	return { x: touch.x, y: touch.y }
}

// 只保存当前手势起点，无需参与 Vue 的响应式更新。
export function createViewportGesture(getViewport: () => Viewport, update: (viewport: Viewport) => void) {
	let mode = ''
	let start = { x: 0, y: 0 }
	let startDistance = 0
	let initial: Viewport = { zoom: 1, panX: 0, panY: 0 }

	const startPan = (e: TouchEvent) => {
		mode = 'pan'
		start = touchPoint(e, 0)
		initial = getViewport()
	}

	const startPinch = (e: TouchEvent) => {
		mode = 'pinch'
		startDistance = pointDistance(touchPoint(e, 0), touchPoint(e, 1))
		initial = getViewport()
	}

	const move = (e: TouchEvent): boolean => {
		if (mode === 'pinch' && e.touches.length === 1) startPan(e)
		if (mode === 'pinch' && e.touches.length >= 2) {
			if (startDistance <= 0) return true
			update(pinchViewport(initial, startDistance, touchPoint(e, 0), touchPoint(e, 1)))
			return true
		}
		if (mode === 'pan' && e.touches.length === 1) {
			const next = panViewport(initial, start, touchPoint(e, 0))
			update({ ...next, zoom: getViewport().zoom })
			return true
		}
		return false
	}

	const end = (e: TouchEvent): boolean => {
		const active = mode !== ''
		if (e.touches.length === 0) mode = ''
		return active
	}

	return { startPan, startPinch, move, end }
}
