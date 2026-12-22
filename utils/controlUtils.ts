import { Record } from './types'

// 本地轻量坐标类型，避免与 canvasUtils 形成循环依赖
interface Point {
	x: number
	y: number
}

/**
 * 绘制 Fabric.js 风格的操作控制手柄图标
 */
export function renderControlIcon(
	ctx: CanvasRenderingContext2D,
	left: number,
	top: number,
	type: string,
	color: string
) {
	ctx.save()
	ctx.translate(left, top)

	// Draw circle background
	ctx.beginPath()
	ctx.arc(0, 0, 8, 0, Math.PI * 2)
	ctx.fillStyle = color
	ctx.fill()

	ctx.strokeStyle = '#ffffff'
	ctx.lineWidth = 1.2
	ctx.lineCap = 'round'
	ctx.lineJoin = 'round'

	if (type === 'drag') {
		// Horizontal line & arrows
		ctx.beginPath()
		ctx.moveTo(-5, 0)
		ctx.lineTo(5, 0)
		ctx.moveTo(-3, -2)
		ctx.lineTo(-5, 0)
		ctx.lineTo(-3, 2)
		ctx.moveTo(3, -2)
		ctx.lineTo(5, 0)
		ctx.lineTo(3, 2)

		// Vertical line & arrows
		ctx.moveTo(0, -5)
		ctx.lineTo(0, 5)
		ctx.moveTo(-2, -3)
		ctx.lineTo(0, -5)
		ctx.lineTo(2, -3)
		ctx.moveTo(-2, 3)
		ctx.lineTo(0, 5)
		ctx.lineTo(2, 3)
		ctx.stroke()
	} else if (type === 'rotate') {
		// Draw circular arrow icon
		ctx.beginPath()
		ctx.arc(0, 0.5, 4, -Math.PI / 4, Math.PI * 5 / 4)
		ctx.stroke()

		// Arrow head at the end
		ctx.beginPath()
		ctx.moveTo(0.5, -3.5)
		ctx.lineTo(4.5, -3.5)
		ctx.lineTo(4.5, 0.5)
		ctx.stroke()
	}

	ctx.restore()
}

/**
 * 计算大门旋转手柄在画布上的物理坐标
 */
export function getDoorRotationHandlePos(
	doorX: number,
	doorY: number,
	angle: number,
	handleDist: number
): Point {
	const rx_local = 0.0
	const ry_local = -handleDist
	const rx = doorX + rx_local * Math.cos(angle) - ry_local * Math.sin(angle)
	const ry = doorY + rx_local * Math.sin(angle) + ry_local * Math.cos(angle)
	return { x: rx, y: ry } as Point
}

/**
 * 根据拉伸端点计算大门拉伸后的宽度与中心点坐标
 */
export function calculateDoorScaleAndPos(
	tx: number,
	ty: number,
	anchorX: number,
	anchorY: number,
	doorAngle: number,
	draggedDoorEnd: number
): Record<string, number> {
	const dist = Math.sqrt((tx - anchorX) * (tx - anchorX) + (ty - anchorY) * (ty - anchorY))
	const width = Math.max(20.0, dist)
	const offsetFactor = (draggedDoorEnd == 0) ? -0.5 : 0.5
	const x = anchorX + offsetFactor * width * Math.cos(doorAngle)
	const y = anchorY + offsetFactor * width * Math.sin(doorAngle)
	
	const res = {} as Record<string, number>
	res['x'] = x
	res['y'] = y
	res['width'] = width
	return res
}

/**
 * 根据拖拽角计算烟柜等比缩放后的比例与中心点坐标
 */
export function calculateCabinetScaleAndPos(
	tx: number,
	ty: number,
	anchorX: number,
	anchorY: number,
	cabinetAngle: number,
	draggedCornerIndex: number,
	type: string
): Record<string, number> {
	const dist = Math.sqrt((tx - anchorX) * (tx - anchorX) + (ty - anchorY) * (ty - anchorY))
	
	let halfW = 22.5
	let halfH = 15.0
	if (type === 'l_shape' || type === 'l_shape_mirror') {
		halfW = 25.0
		halfH = 15.0
	}
	
	const initialDiag = Math.sqrt(halfW * halfW + halfH * halfH) * 2.0
	const cs = Math.max(0.4, dist / initialDiag)

	const oppIdx = (draggedCornerIndex + 2) % 4
	const clx_unscaled = [-halfW, halfW, halfW, -halfW]
	const cly_unscaled = [-halfH, -halfH, halfH, halfH]
	const alx_unscaled = clx_unscaled[oppIdx]
	const aly_unscaled = cly_unscaled[oppIdx]

	const x = anchorX - cs * (alx_unscaled * Math.cos(cabinetAngle) - aly_unscaled * Math.sin(cabinetAngle))
	const y = anchorY - cs * (alx_unscaled * Math.sin(cabinetAngle) + aly_unscaled * Math.cos(cabinetAngle))
	
	const res = {} as Record<string, number>
	res['x'] = x
	res['y'] = y
	res['scale'] = cs
	return res
}

/**
 * 非经营区域按物体局部坐标轴自由缩放：宽高独立，拖角时对角保持不动
 */
export function calculateFreeRectScaleAndPos(
	tx: number,
	ty: number,
	anchorX: number,
	anchorY: number,
	angle: number,
	draggedCornerIndex: number,
	minSize: number
): Record<string, number> {
	const dx = tx - anchorX
	const dy = ty - anchorY
	const c = Math.cos(angle)
	const s = Math.sin(angle)
	const localX = dx * c + dy * s
	const localY = -dx * s + dy * c

	const scaleX = Math.max(minSize, Math.abs(localX)) / 45.0
	const scaleY = Math.max(minSize, Math.abs(localY)) / 30.0
	const oppIdx = (draggedCornerIndex + 2) % 4
	const oppX = [-22.5, 22.5, 22.5, -22.5][oppIdx] * scaleX
	const oppY = [-15.0, -15.0, 15.0, 15.0][oppIdx] * scaleY
	const x = anchorX - (oppX * c - oppY * s)
	const y = anchorY - (oppX * s + oppY * c)

	const res = {} as Record<string, number>
	res['x'] = x
	res['y'] = y
	res['scaleX'] = scaleX
	res['scaleY'] = scaleY
	return res
}
