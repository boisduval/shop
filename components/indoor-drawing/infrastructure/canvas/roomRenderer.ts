import type { RoomFrame } from '../../domain/frames'
import { drawRoomOutline, drawAreaText, COLOR_TEXT } from './canvas'

export function renderRect(ctx: CanvasRenderingContext2D, width: number, height: number, room: RoomFrame, wallWidth: number) {
	const vertices = room.vertices
	if (vertices.length < 3) return

	// 1. 绘制房间背景与描边
	drawRoomOutline(ctx, vertices, wallWidth)

	const rw = room.params['rectW'] as number
	const rh = room.params['rectH'] as number
	const sw = rw * room.scale
	const sh = rh * room.scale
	const x0 = (width - sw) / 2
	const y0 = (height - sh) / 2

	// 3. 绘制标注文本
	ctx.fillStyle = COLOR_TEXT
	ctx.font = 'bold 12px sans-serif'

	// 长度标注
	ctx.fillText(`${rw}m`, width / 2 - 10, y0 - 15)

	// 宽度标注
	ctx.save()
	ctx.translate(x0 - 15, height / 2)
	ctx.rotate(-Math.PI / 2)
	ctx.fillText(`${rh}m`, -10, 0)
	ctx.restore()

	ctx.save()
	const dpr = uni.getWindowInfo().pixelRatio
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
	drawAreaText(ctx, room.area, width, height)
	ctx.restore()
}

export function renderTrap(ctx: CanvasRenderingContext2D, width: number, height: number, room: RoomFrame, wallWidth: number) {
	const vertices = room.vertices
	if (vertices.length < 3) return

	// 1. 绘制房间背景与描边
	drawRoomOutline(ctx, vertices, wallWidth)

	// 3. 绘制标注文本
	ctx.fillStyle = COLOR_TEXT
	ctx.font = 'bold 12px sans-serif'

	const tt = room.params['trapTop'] as number
	const tb = room.params['trapBottom'] as number
	const th = room.params['trapH'] as number
	const to = room.params['trapOffset'] as number

	const minX = Math.min(0.0, to)
	const maxX = Math.max(tb, to + tt)
	const actualW = maxX - minX

	const scale = room.scale
	const sw_top = tt * scale
	const sw_bottom = tb * scale
	const sh = th * scale
	const soff = to * scale
	const sw_max = actualW * scale
	const sminX = minX * scale

	const L = (width - sw_max) / 2
	const T = (height - sh) / 2

	// 上底标注
	const topMidX = L + (soff + sw_top / 2.0 - sminX)
	ctx.fillText(`${tt}m`, topMidX - 10, T - 15)

	// 下底标注
	const bottomMidX = L + (sw_bottom / 2.0 - sminX)
	ctx.fillText(`${tb}m`, bottomMidX - 10, T + sh + 20)

	// 高度标注
	ctx.fillText(`${th}m`, L - 25, T + sh / 2 + 4)

	// 面积数据标注
	drawAreaText(ctx, room.area, width, height)
}

export function renderLShape(ctx: CanvasRenderingContext2D, width: number, height: number, room: RoomFrame, wallWidth: number) {
	const vertices = room.vertices
	if (vertices.length !== 6) return
	drawRoomOutline(ctx, vertices, wallWidth)

	ctx.save()
	ctx.fillStyle = COLOR_TEXT
	ctx.font = 'bold 12px sans-serif'
	ctx.textAlign = 'center'
	ctx.textBaseline = 'middle'
	for (let i = 0; i < vertices.length; i++) {
		const start = vertices[i]
		const end = vertices[(i + 1) % vertices.length]
		const dx = end.x - start.x
		const dy = end.y - start.y
		const length = Math.abs(dx) + Math.abs(dy)
		if (length === 0) continue
		// 顺时针轮廓沿外法线偏移，内凹两边的尺寸落在缺角内。
		const x = (start.x + end.x) / 2 + 14 * dy / length
		const y = (start.y + end.y) / 2 - 14 * dx / length
		ctx.save()
		ctx.translate(x, y)
		if (dy !== 0) ctx.rotate(-Math.PI / 2)
		ctx.fillText(Number((length / room.scale).toFixed(6)) + 'm', 0, 0)
		ctx.restore()
	}
	ctx.restore()

	ctx.save()
	const dpr = uni.getWindowInfo().pixelRatio
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
	drawAreaText(ctx, room.area, width, height)
	ctx.restore()
}
