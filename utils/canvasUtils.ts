import { renderControlIcon } from './controlUtils'
import { Record } from './types'


// 颜色常量定义
export const COLOR_CABINET = '#B57474'
export const COLOR_WAREHOUSE = '#F59E0B'
export const COLOR_NON_OPERATING_FILL = '#D5D5D5'
export const COLOR_NON_OPERATING_STROKE = '#8A8A8A'
export const COLOR_DOOR = '#3B82F6'
export const COLOR_TEXT = '#64748B'
export const COLOR_WALL_FILL = '#EAEAEA'
export const COLOR_WALL_STROKE = '#8A8A8A'

// 尺寸常量定义
export const WALL_STROKE_WIDTH = 6.0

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
 * 1. 智能吸附计算器
 * 计算点到所有墙面线段的垂直距离，如果小于阈值，则吸附到最近的投影点并调整偏转角
 */
export function snapDoorToWall(
	doorPos: Point,
	segments: WallSegment[],
	threshold: number = 20.0
): Record<string, any> {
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

	const res = {} as Record<string, any>
	res['x'] = bestX
	res['y'] = bestY
	res['angle'] = bestAngle
	res['isSnapped'] = isSnapped
	return res
}

/**
 * 2. 多边形物理面积计算 (Shoelace 算法)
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
 * 3. 墙体线段生成器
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


/**
 * 绘制烟柜及其控制按钮
 */
export function drawCabinet(
	ctx: CanvasRenderingContext2D,
	cabX: number,
	cabY: number,
	angle: number,
	type: string,
	color: string,
	scale: number,
	scaleY: number,
	isActive: boolean,
	viewZoom: number,
	labelText: string = '烟柜'
) {
	ctx.save()
	ctx.translate(cabX, cabY)
	ctx.rotate(angle)

	ctx.fillStyle = color
	ctx.beginPath()

	if (labelText === '货架') {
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
	} else if (labelText === '仓库' || labelText === '非经营区域') {
		ctx.rect(-22.5 * scale, -15 * scaleY, 45 * scale, 30 * scaleY)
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
		ctx.rect(-22.5 * scale, -15 * scale, 45 * scale, 30 * scale)
	}
	if (labelText === '非经营区域') ctx.fillStyle = COLOR_NON_OPERATING_FILL
	ctx.fill()

	if (labelText === '非经营区域') {
		ctx.setLineDash([6, 4])
		ctx.strokeStyle = COLOR_NON_OPERATING_STROKE
		ctx.lineWidth = 1.5
		ctx.stroke()
		ctx.setLineDash([])
	} else if (labelText === '货架') {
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
	} else if (labelText !== '仓库') {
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
	ctx.fillStyle = labelText === '非经营区域' ? '#666666' : '#ffffff'
	const labelScale = scale
	ctx.font = labelText === '非经营区域' ? `bold ${Math.round(8 * labelScale)}px sans-serif` : `${Math.round(10 * labelScale)}px sans-serif`
	ctx.textAlign = 'center'
	ctx.textBaseline = 'middle'
	ctx.shadowColor = labelText === '非经营区域' ? 'transparent' : 'rgba(0, 0, 0, 0.8)'
	ctx.shadowBlur = 2
	ctx.shadowOffsetX = 1
	ctx.shadowOffsetY = 1
	if (labelText !== '货架') {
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
		const isShelf = labelText === '货架'
		const unitPx = 30.0 * scale * viewZoom / 100.0
		const halfW = isShelf ? 33 * unitPx : 22.5 * scale * viewZoom
		const halfH = isShelf ? 50 * unitPx : 15 * scaleY * viewZoom

		// 1. 连线到控制按钮 (实线，与物体同色)
		ctx.strokeStyle = color
		ctx.lineWidth = 1
		ctx.beginPath()
		ctx.moveTo(0, -halfH)
		ctx.lineTo(0, -halfH - 30)
		ctx.moveTo(0, halfH)
		ctx.lineTo(0, halfH + 30)
		ctx.stroke()

		// 2. 绘制旋转和移动按钮 (固定 30 屏幕像素偏移)
		renderControlIcon(ctx, 0, halfH + 30, 'drag', color)
		renderControlIcon(ctx, 0, -halfH - 30, 'rotate', color)

		// 3. 绘制 4 个角上的小正方形缩放手柄 (固定 5 屏幕像素)
		ctx.fillStyle = '#FFFFFF'
		ctx.strokeStyle = color
		ctx.lineWidth = 1
		const size = 5.0
		const clx = isShelf ? [-33 * unitPx, 29 * unitPx, 29 * unitPx, -33 * unitPx] : [-halfW, halfW, halfW, -halfW]
		const cly = isShelf ? [-36 * unitPx, -36 * unitPx, 50 * unitPx, 50 * unitPx] : [-halfH, -halfH, halfH, halfH]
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
		ctx.lineTo(0, -halfH - 30)
		ctx.moveTo(0, halfH)
		ctx.lineTo(0, halfH + 30)
		ctx.stroke()

		// 2. 绘制旋转和移动按钮 (固定偏移)
		renderControlIcon(ctx, 0, halfH + 30, 'drag', COLOR_DOOR)
		renderControlIcon(ctx, 0, -halfH - 30, 'rotate', COLOR_DOOR)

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
 * 4. 计算当前动态缩放比
 */
export function getCanvasScale(
	shapeType: string,
	params: Record<string, any>,
	canvasWidth: number,
	canvasHeight: number,
	padding: number
): number {
	if (shapeType === 'rect') {
		const rw = params['rectW'] as number
		const rh = params['rectH'] as number
		if (rw <= 0 || rh <= 0) return 40.0
		const scaleX = (canvasWidth - padding * 2) / rw
		const scaleY = (canvasHeight - padding * 2) / rh
		return Math.min(scaleX, scaleY)
	} else if (shapeType === 'trap' || shapeType === 'rightTrap' || shapeType === 'invTrap') {
		const tt = params['trapTop'] as number
		const tb = params['trapBottom'] as number
		const th = params['trapH'] as number
		const to = shapeType === 'rightTrap' ? 0.0 : (params['trapOffset'] as number)
		if (tt <= 0 || tb <= 0 || th <= 0) return 40.0
		const minX = Math.min(0.0, to)
		const maxX = Math.max(tb, to + tt)
		const actualW = maxX - minX
		const scaleX = (canvasWidth - padding * 2) / actualW
		const scaleY = (canvasHeight - padding * 2) / th
		return Math.min(scaleX, scaleY)
	}
	return 40.0
}

/**
 * 5. 计算当前房间顶点坐标
 */
export function getRoomVertices(
	shapeType: string,
	params: Record<string, any>,
	canvasWidth: number,
	canvasHeight: number,
	scale: number
): Point[] {
	const vertices: Point[] = []

	if (shapeType === 'rect') {
		const rw = params['rectW'] as number
		const rh = params['rectH'] as number
		const sw = rw * scale
		const sh = rh * scale
		const x0 = (canvasWidth - sw) / 2
		const y0 = (canvasHeight - sh) / 2

		vertices.push({ x: x0, y: y0 } as Point)
		vertices.push({ x: x0 + sw, y: y0 } as Point)
		vertices.push({ x: x0 + sw, y: y0 + sh } as Point)
		vertices.push({ x: x0, y: y0 + sh } as Point)
	} else if (shapeType === 'trap' || shapeType === 'rightTrap' || shapeType === 'invTrap') {
		const tt = params['trapTop'] as number
		const tb = params['trapBottom'] as number
		const th = params['trapH'] as number
		const to = shapeType === 'rightTrap' ? 0.0 : (params['trapOffset'] as number)

		const minX = Math.min(0.0, to)
		const maxX = Math.max(tb, to + tt)
		const actualW = maxX - minX

		const sw_top = tt * scale
		const sw_bottom = tb * scale
		const sh = th * scale
		const soff = to * scale
		const sw_max = actualW * scale
		const sminX = minX * scale

		const L = (canvasWidth - sw_max) / 2
		const T = (canvasHeight - sh) / 2

		vertices.push({ x: L + soff - sminX, y: T } as Point)
		vertices.push({ x: L + soff + sw_top - sminX, y: T } as Point)
		vertices.push({ x: L + sw_bottom - sminX, y: T + sh } as Point)
		vertices.push({ x: L - sminX, y: T + sh } as Point)
	}
	return vertices
}

/**
 * 6. 统一绘制面积数据标注方法 (右下角留边距)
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
 * 7. 统一绘制房间轮廓（包括填充背景和描边）
 */
export function drawRoomOutline(
	ctx: CanvasRenderingContext2D,
	vertices: Point[]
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
	ctx.lineWidth = WALL_STROKE_WIDTH
	ctx.lineJoin = 'round'
	ctx.beginPath()
	ctx.moveTo(vertices[0].x, vertices[0].y)
	for (let i = 1; i < vertices.length; i++) {
		ctx.lineTo(vertices[i].x, vertices[i].y)
	}
	ctx.closePath()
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

	// 烟柜图例 (铁锈红 COLOR_CABINET)
	ctx.fillStyle = COLOR_CABINET
	ctx.beginPath()
	ctx.arc(20, height - 12, 4, 0, Math.PI * 2)
	ctx.fill()

	ctx.fillStyle = COLOR_TEXT
	ctx.font = '10px sans-serif'
	ctx.textAlign = 'left'
	ctx.textBaseline = 'middle'
	ctx.fillText('烟柜', 30, height - 12)

	// 大门图例 (浅蓝色 COLOR_DOOR)
	ctx.fillStyle = COLOR_DOOR
	ctx.beginPath()
	ctx.arc(80, height - 12, 4, 0, Math.PI * 2)
	ctx.fill()

	ctx.fillStyle = COLOR_TEXT
	ctx.fillText('大门', 90, height - 12)

	// 仓库图例 (绿色 COLOR_WAREHOUSE)
	ctx.fillStyle = COLOR_WAREHOUSE
	ctx.beginPath()
	ctx.arc(140, height - 12, 4, 0, Math.PI * 2)
	ctx.fill()

	ctx.fillStyle = COLOR_TEXT
	ctx.fillText('仓库', 150, height - 12)

	ctx.restore()
}






