import { type BoxKind, BOX_SIZE, HANDLE_GAP, DOOR_HANDLE_DISTANCE, controlBounds } from '../../domain/objects'
import type { Point, WallSegment } from '../../domain/geometry'
import { renderControlIcon } from './controlIcon'

// 颜色常量定义
const objectStyles = {
	cabinet: { label: '烟柜', color: '#B57474' },
	warehouse: { label: '仓库', color: '#F59E0B' },
	shelf: { label: '货架', color: '#6BAF92' },
	nonOperating: { label: '非经营区域', color: '#8A8A8A' },
	door: { label: '大门', color: '#3B82F6' }
}
const COLOR_NON_OPERATING_FILL = '#D5D5D5'
const COLOR_DOOR = objectStyles.door.color
export const COLOR_TEXT = '#64748B'
export const COLOR_WALL_FILL = '#EAEAEA'
export const COLOR_WALL_STROKE = '#8A8A8A'

export function drawHatchedWall(ctx: CanvasRenderingContext2D, wall: WallSegment, zoom: number) {
	const dx = wall.p2.x - wall.p1.x
	const dy = wall.p2.y - wall.p1.y
	const length = Math.sqrt(dx * dx + dy * dy)
	const half = 6 / zoom
	const step = 7 / zoom
	ctx.save()
	ctx.translate(wall.p1.x, wall.p1.y)
	ctx.rotate(wall.angle)
	ctx.beginPath()
	ctx.rect(0, -half, length, 2 * half)
	ctx.fillStyle = '#FFFFFF'
	ctx.fill()
	ctx.strokeStyle = '#666666'
	ctx.lineWidth = 1 / zoom
	ctx.stroke()
	ctx.clip()

	// 保留裁剪框，恢复画布方向。x + y 为常量的线始终向左下倾斜。
	ctx.rotate(-wall.angle)
	const top = Math.min(0, dy) - half
	const bottom = Math.max(0, dy) + half
	const start = Math.min(0, dx + dy) - 2 * half
	const end = Math.max(0, dx + dy) + 2 * half
	ctx.beginPath()
	for (let k = start; k <= end; k += step) {
		ctx.moveTo(k - top, top)
		ctx.lineTo(k - bottom, bottom)
	}
	ctx.stroke()
	ctx.restore()
}

// 柜体、货架和区域共用绘制顺序及操作手柄。
export function drawCabinet(
	ctx: CanvasRenderingContext2D,
	cabX: number,
	cabY: number,
	angle: number,
	type: string,
	scale: number,
	scaleY: number,
	isActive: boolean,
	viewZoom: number,
	kind: BoxKind
) {
	ctx.save()
	ctx.translate(cabX, cabY)
	const { label: labelText, color } = objectStyles[kind]
	ctx.rotate(angle)

	ctx.fillStyle = color
	ctx.beginPath()

	if (kind === 'shelf') {
		const unit = 30 * scale / 100
		const mapX = (x: number) : number => (x - 38) * unit
		const mapY = (y: number) : number => (y - 50) * unit
		ctx.moveTo(mapX(5), mapY(96))
		ctx.lineTo(mapX(5), mapY(29))
		ctx.bezierCurveTo(mapX(5), mapY(21.5), mapX(9), mapY(15.5), mapX(14.5), mapY(14.2))
		ctx.bezierCurveTo(mapX(18.5), mapY(13.2), mapX(21.5), mapY(15), mapX(25.5), mapY(18.5))
		ctx.bezierCurveTo(mapX(28.5), mapY(21.3), mapX(30.2), mapY(23.6), mapX(32.5), mapY(24))
		ctx.lineTo(mapX(67), mapY(24))
		ctx.lineTo(mapX(67), mapY(100))
		ctx.lineTo(mapX(5), mapY(100))
		ctx.closePath()
	} else if (kind === 'warehouse' || kind === 'nonOperating') {
		ctx.rect(-BOX_SIZE.width / 2 * scale, -BOX_SIZE.height / 2 * scaleY, BOX_SIZE.width * scale, BOX_SIZE.height * scaleY)
	} else if (type === 'l_shape') {
		ctx.moveTo(-20.0 * scale, -15 * scale)
		ctx.lineTo(-5.0 * scale, -15 * scale)
		ctx.lineTo(-5.0 * scale, 0)
		ctx.lineTo(20.0 * scale, 0)
		ctx.lineTo(20.0 * scale, 15 * scale)
		ctx.lineTo(-20.0 * scale, 15 * scale)
		ctx.closePath()
	} else if (type === 'l_shape_mirror') {
		ctx.moveTo(5.0 * scale, -15 * scale)
		ctx.lineTo(20.0 * scale, -15 * scale)
		ctx.lineTo(20.0 * scale, 15 * scale)
		ctx.lineTo(-20.0 * scale, 15 * scale)
		ctx.lineTo(-20.0 * scale, 0)
		ctx.lineTo(5.0 * scale, 0)
		ctx.closePath()
	} else {
		ctx.rect(-BOX_SIZE.width / 2 * scale, -BOX_SIZE.height / 2 * scale, BOX_SIZE.width * scale, BOX_SIZE.height * scale)
	}
	if (kind === 'nonOperating') ctx.fillStyle = COLOR_NON_OPERATING_FILL
	ctx.fill()

	if (kind === 'nonOperating') {
		ctx.setLineDash([6, 4])
		ctx.strokeStyle = objectStyles.nonOperating.color
		ctx.lineWidth = 1.5
		ctx.stroke()
		ctx.setLineDash([])
	} else if (kind === 'shelf') {
		ctx.save()
		ctx.strokeStyle = '#477B68'
		ctx.lineWidth = Math.max(1, 4.2 * (30 * scale / 100))
		ctx.stroke()
		const unit = 30 * scale / 100
		const mapX = (x: number) : number => (x - 38) * unit
		const mapY = (y: number) : number => (y - 50) * unit
		ctx.strokeStyle = '#477B68'
		ctx.lineWidth = Math.max(1, 3.8 * unit)
		ctx.beginPath()
		ctx.moveTo(mapX(34), mapY(26))
		ctx.lineTo(mapX(34), mapY(99))
		ctx.moveTo(mapX(34), mapY(45))
		ctx.lineTo(mapX(66), mapY(45))
		ctx.moveTo(mapX(34), mapY(75))
		ctx.lineTo(mapX(66), mapY(75))
		ctx.moveTo(mapX(7), mapY(94))
		ctx.lineTo(mapX(31), mapY(70))
		ctx.lineTo(mapX(34), mapY(68))
		ctx.stroke()
		ctx.fillStyle = '#ffffff'
		ctx.font = `600 ${Math.max(8, Math.round(16 * unit))}px sans-serif`
		ctx.textAlign = 'center'
		ctx.textBaseline = 'middle'
		ctx.fillText('货', mapX(19), mapY(46))
		ctx.fillText('架', mapX(19), mapY(64))
		ctx.restore()
	} else if (kind !== 'warehouse') {
		const depthX = 7 * scale
		const depthY = -6 * scale
		const left = (type === 'default' ? -22.5 : -20) * scale
		const right = (type === 'default' ? 22.5 : 20) * scale
		const top = -15 * scale
		const bottom = 15 * scale
		const armX = (type === 'l_shape' ? -5 : 5) * scale
		const outline : number[][] = type === 'default'
			? [[left, top], [right, top], [right, bottom], [left, bottom]]
			: type === 'l_shape'
				? [[left, top], [armX, top], [armX, 0], [right, 0], [right, bottom], [left, bottom]]
				: [[armX, top], [right, top], [right, bottom], [left, bottom], [left, 0], [armX, 0]]
		const trace = (ox: number = 0, oy: number = 0) => {
			ctx.beginPath()
			for (let i = 0; i < outline.length; i++) {
				const px = outline[i][0] + ox
				const py = outline[i][1] + oy
				if (i === 0) ctx.moveTo(px, py)
				else ctx.lineTo(px, py)
			}
			ctx.closePath()
		}
		ctx.lineJoin = 'round'
		ctx.lineWidth = Math.max(1, scale)
		ctx.strokeStyle = '#754645'

		const rightFaceTop = type === 'default' ? top : (type === 'l_shape' ? 0 : top)
		ctx.beginPath()
		ctx.moveTo(right, rightFaceTop)
		ctx.lineTo(right + depthX, rightFaceTop + depthY)
		ctx.lineTo(right + depthX, bottom + depthY)
		ctx.lineTo(right, bottom)
		ctx.closePath()
		ctx.fillStyle = '#D29B98'
		ctx.fill()
		ctx.strokeStyle = '#B57474'
		ctx.stroke()
		ctx.strokeStyle = '#754645'
		ctx.stroke()

		const topEdges : number[][][] = type === 'default'
			? [[[left, top], [right, top]]]
			: type === 'l_shape'
				? [[[left, top], [armX, top]], [[armX, 0], [right, 0]]]
				: [[[armX, top], [right, top]], [[left, 0], [armX, 0]]]
		for (let i = 0; i < topEdges.length; i++) {
			const a = topEdges[i][0]
			const b = topEdges[i][1]
			ctx.beginPath()
			ctx.moveTo(a[0], a[1])
			ctx.lineTo(b[0], b[1])
			ctx.lineTo(b[0] + depthX, b[1] + depthY)
			ctx.lineTo(a[0] + depthX, a[1] + depthY)
			ctx.closePath()
			ctx.fillStyle = '#D29B98'
			ctx.fill()
			ctx.strokeStyle = '#754645'
			ctx.stroke()
		}
		// 左 L 高柜右侧面（凹口内可见）
		if (type === 'l_shape') {
			ctx.beginPath()
			ctx.moveTo(armX, top)
			ctx.lineTo(armX + depthX, top + depthY)
			ctx.lineTo(armX + depthX, depthY)
			ctx.lineTo(armX, 0)
			ctx.closePath()
			ctx.fillStyle = '#D29B98'
			ctx.fill()
			ctx.strokeStyle = '#754645'
			ctx.stroke()
		}
		trace()
		ctx.fillStyle = color
		ctx.fill()
		ctx.strokeStyle = '#754645'
		ctx.stroke()
	}

	// 绘制文字
	ctx.fillStyle = kind === 'nonOperating' ? '#666666' : '#ffffff'
	const labelScale = scale
	ctx.font = kind === 'nonOperating' ? `bold ${Math.round(8 * labelScale)}px sans-serif` : `${Math.round(10 * labelScale)}px sans-serif`
	ctx.textAlign = 'center'
	ctx.textBaseline = 'middle'
	ctx.shadowColor = kind === 'nonOperating' ? 'transparent' : 'rgba(0, 0, 0, 0.8)'
	ctx.shadowBlur = 2
	ctx.shadowOffsetX = 1
	ctx.shadowOffsetY = 1
	if (kind !== 'shelf') {
		if (type === 'l_shape' || type === 'l_shape_mirror') {
			ctx.fillText(labelText, 0, 7.5 * scale)
		} else {
			ctx.fillText(labelText, 0, 0)
		}
	}
	// 重置阴影，避免影响后续绘制的控制按钮/手柄
	ctx.shadowColor = 'transparent'
	ctx.shadowBlur = 0
	ctx.shadowOffsetX = 0
	ctx.shadowOffsetY = 0

	if (isActive) {
		// 手柄与连线按屏幕像素绘制：抵消 viewZoom 后，1 单位即 1 屏幕像素，
		// 因此不随视口缩放或物体 scale 改变。物体本体坐标已乘 scale，这里物体边缘需换算回屏幕像素。
		ctx.save()
		ctx.scale(1.0 / viewZoom, 1.0 / viewZoom)
		const bounds = controlBounds(kind, scale, scaleY, viewZoom)
		const halfH = bounds.bottom

		// 1. 连线到控制按钮 (实线，与物体同色)
		ctx.strokeStyle = color
		ctx.lineWidth = 1
		ctx.beginPath()
		ctx.moveTo(0, -halfH)
		ctx.lineTo(0, -halfH - HANDLE_GAP)
		ctx.moveTo(0, halfH)
		ctx.lineTo(0, halfH + HANDLE_GAP)
		ctx.stroke()

		// 2. 绘制旋转和移动按钮 (固定 30 屏幕像素偏移)
		renderControlIcon(ctx, 0, halfH + HANDLE_GAP, 'drag', color)
		renderControlIcon(ctx, 0, -halfH - HANDLE_GAP, 'rotate', color)

		// 3. 绘制 4 个角上的小正方形缩放手柄 (固定 5 屏幕像素)
		ctx.fillStyle = '#FFFFFF'
		ctx.strokeStyle = color
		ctx.lineWidth = 1
		const size = 5.0
		const clx = [bounds.left, bounds.right, bounds.right, bounds.left]
		const cly = [bounds.top, bounds.top, bounds.bottom, bounds.bottom]
		for (let i = 0; i < 4; i++) {
			ctx.fillRect(clx[i] - size / 2.0, cly[i] - size / 2.0, size, size)
			ctx.strokeRect(clx[i] - size / 2.0, cly[i] - size / 2.0, size, size)
		}
		ctx.restore()
	}

	ctx.restore()
}

/**
 * 绘制大门及其手柄
 */
export function drawDoor(
	ctx: CanvasRenderingContext2D,
	doorX: number,
	doorY: number,
	angle: number,
	width: number,
	thickness: number,
	isDragging: boolean,
	isRotating: boolean,
	isActive: boolean,
	viewZoom: number
) {
	ctx.save()
	ctx.translate(doorX, doorY)
	ctx.rotate(angle)

	// 绘制大门矩形 (浅蓝色 COLOR_DOOR)
	ctx.fillStyle = COLOR_DOOR
	ctx.fillRect(-width / 2, -thickness / 2, width, thickness)

	if (isActive) {
		// 手柄与连线按屏幕像素绘制，抵消 viewZoom 后保持固定大小
		ctx.save()
		ctx.scale(1.0 / viewZoom, 1.0 / viewZoom)
		const halfH = thickness / 2.0 * viewZoom
		const halfW = width / 2.0 * viewZoom

		// 1. 连线到旋转和移动按钮 (实线，与大门同色)
		ctx.strokeStyle = COLOR_DOOR
		ctx.lineWidth = 1
		ctx.beginPath()
		ctx.moveTo(0, -halfH)
		ctx.lineTo(0, -DOOR_HANDLE_DISTANCE)
		ctx.moveTo(0, halfH)
		ctx.lineTo(0, DOOR_HANDLE_DISTANCE)
		ctx.stroke()

		// 2. 绘制旋转和移动按钮 (固定偏移)
		renderControlIcon(ctx, 0, DOOR_HANDLE_DISTANCE, 'drag', COLOR_DOOR)
		renderControlIcon(ctx, 0, -DOOR_HANDLE_DISTANCE, 'rotate', COLOR_DOOR)

		// 3. 绘制左右两端拉伸手柄 (固定 5 屏幕像素)
		ctx.fillStyle = '#FFFFFF'
		ctx.strokeStyle = COLOR_DOOR
		ctx.lineWidth = 1
		const size = 5.0
		ctx.fillRect(-halfW - size / 2.0, -size / 2.0, size, size)
		ctx.strokeRect(-halfW - size / 2.0, -size / 2.0, size, size)
		ctx.fillRect(halfW - size / 2.0, -size / 2.0, size, size)
		ctx.strokeRect(halfW - size / 2.0, -size / 2.0, size, size)
		ctx.restore()
	}

	ctx.restore()
}
/**
 * 统一绘制面积数据标注方法 (右下角留边距)
 */
export function drawAreaText(
	ctx: CanvasRenderingContext2D,
	area: number,
	width: number,
	height: number
) {
	ctx.fillStyle = COLOR_TEXT
	ctx.font = 'bold 12px sans-serif'
	ctx.fillText(`S = ${area.toFixed(2)}㎡`, width - 95, height - 12)
}

/**
 * 统一绘制房间轮廓（包括填充背景和描边）
 */
export function drawRoomOutline(
	ctx: CanvasRenderingContext2D,
	vertices: Point[],
	wallWidth: number
) {
	if (vertices.length < 3) return

	// 绘制填充背景
	ctx.fillStyle = COLOR_WALL_FILL
	ctx.beginPath()
	ctx.moveTo(vertices[0].x, vertices[0].y)
	for (let i = 1; i < vertices.length; i++) {
		ctx.lineTo(vertices[i].x, vertices[i].y)
	}
	ctx.closePath()
	ctx.fill()

	// 绘制墙线描边
	ctx.strokeStyle = COLOR_WALL_STROKE
	ctx.lineWidth = wallWidth
	ctx.lineJoin = 'round'
	ctx.stroke()
}

/**
 * 绘制左下角图例
 */
export function drawLegends(
	ctx: CanvasRenderingContext2D,
	width: number,
	height: number
) {
	ctx.save()

	// 烟柜图例
	ctx.fillStyle = objectStyles.cabinet.color
	ctx.beginPath()
	ctx.arc(20, height - 12, 4, 0, Math.PI * 2)
	ctx.fill()

	ctx.fillStyle = COLOR_TEXT
	ctx.font = '10px sans-serif'
	ctx.textAlign = 'left'
	ctx.textBaseline = 'middle'
	ctx.fillText(objectStyles.cabinet.label, 30, height - 12)

	// 大门图例
	ctx.fillStyle = COLOR_DOOR
	ctx.beginPath()
	ctx.arc(80, height - 12, 4, 0, Math.PI * 2)
	ctx.fill()

	ctx.fillStyle = COLOR_TEXT
	ctx.fillText(objectStyles.door.label, 90, height - 12)

	// 仓库图例
	ctx.fillStyle = objectStyles.warehouse.color
	ctx.beginPath()
	ctx.arc(140, height - 12, 4, 0, Math.PI * 2)
	ctx.fill()

	ctx.fillStyle = COLOR_TEXT
	ctx.fillText(objectStyles.warehouse.label, 150, height - 12)

	ctx.restore()
}

/**
 * 绘制带半透明白色背景垫底的长度标注文本，防止与墙线、背景混淆
 * @param ctx 2D绘图上下文
 * @param text 标注文本 (如 3.2m)
 * @param x 绘制中点X坐标
 * @param y 绘制中点Y坐标
 */
export function drawSegmentLabel(
	ctx: CanvasRenderingContext2D,
	text: string,
	x: number,
	y: number
) {
	ctx.font = '10px sans-serif'
	const textWidth = ctx.measureText(text).width
	const labelW = textWidth + 6
	const labelH = 13

	// 绘制遮挡保护背景矩形
	ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'
	ctx.fillRect(x - labelW / 2, y - labelH / 2, labelW, labelH)

	// 绘制文字
	ctx.fillStyle = '#64748b'
	ctx.textAlign = 'center'
	ctx.textBaseline = 'middle'
	ctx.fillText(text, x, y)
}
