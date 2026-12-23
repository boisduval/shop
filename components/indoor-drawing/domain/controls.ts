import { BOX_SIZE } from './objects'
import type { Point } from './geometry'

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
): { x: number, y: number, width: number } {
	const dist = Math.sqrt((tx - anchorX) * (tx - anchorX) + (ty - anchorY) * (ty - anchorY))
	const width = Math.max(20.0, dist)
	const offsetFactor = (draggedDoorEnd == 0) ? -0.5 : 0.5
	const x = anchorX + offsetFactor * width * Math.cos(doorAngle)
	const y = anchorY + offsetFactor * width * Math.sin(doorAngle)

	return { x, y, width }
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
): { x: number, y: number, scale: number } {
	const dist = Math.sqrt((tx - anchorX) * (tx - anchorX) + (ty - anchorY) * (ty - anchorY))

	let halfW = BOX_SIZE.width / 2
	const halfH = BOX_SIZE.height / 2
	if (type === 'l_shape' || type === 'l_shape_mirror') {
		halfW = 25.0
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

	return { x, y, scale: cs }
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
): { x: number, y: number, scaleX: number, scaleY: number } {
	const dx = tx - anchorX
	const dy = ty - anchorY
	const c = Math.cos(angle)
	const s = Math.sin(angle)
	const localX = dx * c + dy * s
	const localY = -dx * s + dy * c

	const scaleX = Math.max(minSize, Math.abs(localX)) / BOX_SIZE.width
	const scaleY = Math.max(minSize, Math.abs(localY)) / BOX_SIZE.height
	const oppIdx = (draggedCornerIndex + 2) % 4
	const halfW = BOX_SIZE.width / 2
	const halfH = BOX_SIZE.height / 2
	const oppX = [-halfW, halfW, halfW, -halfW][oppIdx] * scaleX
	const oppY = [-halfH, -halfH, halfH, halfH][oppIdx] * scaleY
	const x = anchorX - (oppX * c - oppY * s)
	const y = anchorY - (oppX * s + oppY * c)

	return { x, y, scaleX, scaleY }
}
