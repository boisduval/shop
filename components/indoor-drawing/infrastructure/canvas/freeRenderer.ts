import { Point } from '../../domain/geometry'
import { Viewport, SnappedGuide } from '../../domain/freeDrawing'
import { drawAreaText, drawSegmentLabel } from './canvas'

export interface FreeFrame {
	points: Point[]
	isClosed: boolean
	isDrawingNew: boolean
	tempEndPoint: Point | null
	isSnapEnabled: boolean
	snappedGuide: SnappedGuide | null
	isExporting: boolean
	draggedVertexIndex: number
	scale: number
	viewport: Viewport
	area: number
}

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
		ctx.lineWidth = 6.0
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
		ctx.lineWidth = 2.0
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
		ctx.lineWidth = 2.0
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
	const limit = frame.isClosed ? n : n - 1

	ctx.save()
	for (let i = 0; i < limit; i++) {
		const p1 = frame.points[i]
		const p2 = frame.points[(i + 1) % n]
		const midX = (p1.x + p2.x) / 2
		const midY = (p1.y + p2.y) / 2
		const distance = Math.sqrt((p2.x - p1.x) * (p2.x - p1.x) + (p2.y - p1.y) * (p2.y - p1.y))
		drawSegmentLabel(ctx, `${(distance / frame.scale).toFixed(2)}m`, midX, midY)
	}
	if (frame.isDrawingNew && frame.tempEndPoint != null) {
		const lastPt = frame.points[n - 1]
		const cur = frame.tempEndPoint!
		const midX = (lastPt.x + cur.x) / 2
		const midY = (lastPt.y + cur.y) / 2
		const distance = Math.sqrt((cur.x - lastPt.x) * (cur.x - lastPt.x) + (cur.y - lastPt.y) * (cur.y - lastPt.y))
		drawSegmentLabel(ctx, `${(distance / frame.scale).toFixed(2)}m`, midX, midY)
	}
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
