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
