import { Record } from '../../../../utils/types'
import { Point } from '../../domain/geometry'
import { drawRoomOutline, drawAreaText, COLOR_TEXT } from './canvas'

export interface RoomFrame {
	vertices: Point[]
	scale: number
	area: number
	params: Record<string, any>
	shape: string
}

export function renderRect(ctx: CanvasRenderingContext2D, width: number, height: number, room: RoomFrame) {
	const vertices = room.vertices
	if (vertices.length < 3) return

	// 1. 绘制房间背景与描边
	drawRoomOutline(ctx, vertices)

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

export function renderTrap(ctx: CanvasRenderingContext2D, width: number, height: number, room: RoomFrame) {
	const vertices = room.vertices
	if (vertices.length < 3) return

	// 1. 绘制房间背景与描边
	drawRoomOutline(ctx, vertices)

	// 3. 绘制标注文本
	ctx.fillStyle = COLOR_TEXT
	ctx.font = 'bold 12px sans-serif'

	const tt = room.params['trapTop'] as number
	const tb = room.params['trapBottom'] as number
	const th = room.params['trapH'] as number
	const to = room.shape === 'rightTrap' ? 0.0 : (room.params['trapOffset'] as number)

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
