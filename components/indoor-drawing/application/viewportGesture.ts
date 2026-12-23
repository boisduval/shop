import type { Viewport } from '../domain/freeDrawing'

// 只保存当前手势起点，无需参与 Vue 的响应式更新。
export function createViewportGesture(getViewport: () => Viewport, update: (viewport: Viewport) => void) {
	let mode = ''
	let startX = 0
	let startY = 0
	let startDistance = 0
	let initial: Viewport = { zoom: 1, panX: 0, panY: 0 }

	const touchDistance = (e: TouchEvent) : number => {
		if (e.touches.length < 2) return 0.0
		const dx = e.touches[0].x - e.touches[1].x
		const dy = e.touches[0].y - e.touches[1].y
		return Math.sqrt(dx * dx + dy * dy)
	}

	const startPan = (e: TouchEvent) => {
		mode = 'pan'
		startX = e.touches[0].x
		startY = e.touches[0].y
		initial = getViewport()
	}

	const startPinch = (e: TouchEvent) => {
		mode = 'pinch'
		startDistance = touchDistance(e)
		initial = getViewport()
	}

	const move = (e: TouchEvent): boolean => {
		if (mode === 'pinch' && e.touches.length === 1) startPan(e)
		if (mode === 'pinch' && e.touches.length >= 2) {
			if (startDistance <= 0) return true
			const centerX = (e.touches[0].x + e.touches[1].x) / 2
			const centerY = (e.touches[0].y + e.touches[1].y) / 2
			const zoom = Math.max(0.25, Math.min(4, initial.zoom * touchDistance(e) / startDistance))
			const x = (centerX - initial.panX) / initial.zoom
			const y = (centerY - initial.panY) / initial.zoom
			update({ zoom, panX: centerX - x * zoom, panY: centerY - y * zoom })
			return true
		}
		if (mode === 'pan' && e.touches.length === 1) {
			update({
				zoom: getViewport().zoom,
				panX: initial.panX + e.touches[0].x - startX,
				panY: initial.panY + e.touches[0].y - startY
			})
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
