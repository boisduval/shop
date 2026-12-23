import type { Point } from '../../domain/geometry'
import { pointDistance } from '../../domain/viewport'
import type { FreeFrame } from '../../domain/frames'
import { drawAreaText, drawSegmentLabel } from './canvas'

// 使用屏幕逻辑像素，避免小户型自动放大后墙线和标注过粗。
const WALL_WIDTH = 3.5
const PREVIEW_WIDTH = 2

export function renderFree(ctx: CanvasRenderingContext2D, width: number, height: number, frame: FreeFrame) {
	if (frame.points.length === 0) return

	// 1. Draw polygon (Fill and walls)
	ctx.save()
	if (frame.isClosed) {
		// Closed room fill
		ctx.fillStyle = '#EAEAEA'
		ctx.beginPath()
		ctx.moveTo(frame.points[0].x, frame.points[0].y)
		for (let i = 1; i < frame.points.length; i++) {
			ctx.lineTo(frame.points[i].x, frame.points[i].y)
		}
		ctx.closePath()
		ctx.fill()

		// Closed room walls
		ctx.strokeStyle = '#8A8A8A'
		ctx.lineWidth = WALL_WIDTH / frame.viewport.zoom
		ctx.lineJoin = 'round'
		ctx.lineCap = 'round'
		ctx.beginPath()
		ctx.moveTo(frame.points[0].x, frame.points[0].y)
		for (let i = 1; i < frame.points.length; i++) {
			ctx.lineTo(frame.points[i].x, frame.points[i].y)
		}
		ctx.closePath()
		ctx.stroke()
	} else {
		// Ordinary blue line path
		ctx.strokeStyle = '#3B66F5'
		ctx.lineWidth = PREVIEW_WIDTH / frame.viewport.zoom
		ctx.beginPath()
		ctx.moveTo(frame.points[0].x, frame.points[0].y)
		for (let i = 1; i < frame.points.length; i++) {
			ctx.lineTo(frame.points[i].x, frame.points[i].y)
		}
		ctx.stroke()
	}
	ctx.restore()

	// 2. Draw active rubber-band guide line if dragging
	if (frame.isDrawingNew && frame.tempEndPoint != null) {
		ctx.save()
		ctx.strokeStyle = '#3B66F5'
		ctx.lineWidth = PREVIEW_WIDTH / frame.viewport.zoom
		ctx.setLineDash([6, 4])
		ctx.beginPath()
		const lastPt = frame.points[frame.points.length - 1]
		ctx.moveTo(lastPt.x, lastPt.y)
		ctx.lineTo(frame.tempEndPoint!.x, frame.tempEndPoint!.y)
		ctx.stroke()
		ctx.setLineDash([])
		ctx.restore()
	}

	ctx.save()
	ctx.setTransform(uni.getWindowInfo().pixelRatio, 0, 0, uni.getWindowInfo().pixelRatio, 0, 0)
	// 3. Draw alignment guidelines
	if (frame.isSnapEnabled && frame.snappedGuide != null) {
		const guide = frame.snappedGuide!
		ctx.save()
		ctx.strokeStyle = '#f59e0b'
		ctx.lineWidth = 1.0
		ctx.setLineDash([5, 5])

		// Draw horizontal / vertical snap lines in screen space
		if (guide.hasX) {
			ctx.beginPath()
			ctx.moveTo(guide.refPtX, 0)
			ctx.lineTo(guide.refPtX, height)
			ctx.stroke()
		}
		if (guide.hasY) {
			ctx.beginPath()
			ctx.moveTo(0, guide.refPtY)
			ctx.lineTo(width, guide.refPtY)
			ctx.stroke()
		}

		// Draw reference vertex indicator circle
		ctx.beginPath()
		ctx.arc(guide.refPtX, guide.refPtY, 12, 0, Math.PI * 2)
		ctx.strokeStyle = '#f59e0b'
		ctx.lineWidth = 1.5
		ctx.setLineDash([])
		ctx.stroke()
		ctx.restore()
	}
	ctx.restore()
}

// 2D Annotations Rendering Function (Runs last to have highest z-index)
export function renderFreeLabels(ctx: CanvasRenderingContext2D, width: number, height: number, frame: FreeFrame) {
	if (frame.points.length === 0) return
	const vp = frame.viewport
	const n = frame.points.length
	// 只抵消缩放，保留画布平移。已绘制边和拖动中的边使用同一标注尺寸。
	ctx.save()
	ctx.scale(1 / vp.zoom, 1 / vp.zoom)
	const drawLength = (a: Point, b: Point) => {
		const x = (a.x + b.x) / 2 * vp.zoom
		const y = (a.y + b.y) / 2 * vp.zoom
		const meters = pointDistance(a, b) / frame.scale
		drawSegmentLabel(ctx, `${meters.toFixed(2)}m`, x, y)
	}
	const limit = frame.isClosed ? n : n - 1
	for (let i = 0; i < limit; i++) {
		drawLength(frame.points[i], frame.points[(i + 1) % n])
	}
	if (frame.isDrawingNew && frame.tempEndPoint != null) {
		drawLength(frame.points[n - 1], frame.tempEndPoint)
	}
	ctx.restore()

	ctx.save()
	if (!frame.isExporting) {
		for (let i = 0; i < n; i++) {
			const pt = frame.points[i]
			ctx.beginPath()
			if (frame.isClosed && i === frame.draggedVertexIndex) {
				ctx.arc(pt.x, pt.y, 10 / vp.zoom, 0, Math.PI * 2)
				ctx.fillStyle = 'rgba(59, 102, 245, 0.3)'
				ctx.fill()
			}
			ctx.beginPath()
			const isStartVertex = !frame.isClosed && i === 0 && n >= 3
			ctx.arc(pt.x, pt.y, (isStartVertex ? 8 : 4) / vp.zoom, 0, Math.PI * 2)
			ctx.fillStyle = isStartVertex ? '#ef4444' : '#3B66F5'
			ctx.fill()
			ctx.strokeStyle = '#ffffff'
			ctx.lineWidth = 1.5 / vp.zoom
			ctx.stroke()
		}
	}
	ctx.restore()

	if (frame.isClosed) {
		ctx.save()
		const dpr = uni.getWindowInfo().pixelRatio
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
		drawAreaText(ctx, frame.area, width, height)
		ctx.restore()
	}
}
