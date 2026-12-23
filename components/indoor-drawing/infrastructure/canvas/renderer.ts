import { drawDoor, drawCabinet, drawLegends, COLOR_CABINET, COLOR_WAREHOUSE, COLOR_NON_OPERATING_STROKE } from './canvas'
import type { Viewport } from '../../domain/freeDrawing'
import { boxHeightScale, BoxObject, DrawingObjects, HitResult, Selection } from '../../domain/objects'

type DrawLayer = (ctx: CanvasRenderingContext2D, width: number, height: number) => void

export interface CanvasLayers {
	drawFn: DrawLayer
	drawLabelsFn?: DrawLayer
	isClosed: boolean
	freeViewport: boolean
	cabinetStyle: string
}

interface Scene {
	objects: DrawingObjects
	selection: Selection
	interaction: HitResult | null
}

// 保持原有覆盖顺序，先绘房间和物件，再绘标注与图例。
export function renderScene(ctx: CanvasRenderingContext2D, props: CanvasLayers, scene: Scene, viewport: Viewport) {
	const canvas = ctx.canvas
	ctx.clearRect(0, 0, canvas.offsetWidth, canvas.offsetHeight)
	ctx.save()
	ctx.translate(viewport.panX, viewport.panY)
	ctx.scale(viewport.zoom, viewport.zoom)
	// 传递 css 逻辑宽高，而不是乘以 dpr 后的物理像素宽高
	props.drawFn(ctx, canvas.offsetWidth, canvas.offsetHeight)

	if (props.isClosed) {
		const { objects, selection, interaction } = scene
		const drawBox = (kind: string, box: BoxObject, color: string, index: number = -1) => {
			const selected = selection.kind === kind && selection.index === index
			const style = kind === 'cabinet' ? props.cabinetStyle : 'default'
			drawCabinet(ctx, box.x, box.y, box.angle, style, color,
				box.scale, boxHeightScale(box), selected, viewport.zoom, kind)
		}
		if (objects.cabinetVisible) drawBox('cabinet', objects.cabinet, COLOR_CABINET)
		if (objects.warehouse != null) drawBox('warehouse', objects.warehouse, COLOR_WAREHOUSE)
		for (let i = 0; i < objects.shelves.length; i++) {
			drawBox('shelf', objects.shelves[i], '#6BAF92', i)
		}
		if (objects.nonOperating != null) drawBox('nonOperating', objects.nonOperating, COLOR_NON_OPERATING_STROKE)
		for (let i = 0; i < objects.doors.length; i++) {
			const door = objects.doors[i]
			const action = interaction?.kind === 'door' && interaction.index === i ? interaction.action : ''
			drawDoor(ctx, door.x, door.y, door.angle, door.width, door.thickness,
				action === 'drag', action === 'rotate', selection.kind === 'door' && selection.index === i, viewport.zoom)
		}
	}

	// 标注在物体之后绘制，层级高于物体
	if (props.drawLabelsFn != null) {
		props.drawLabelsFn!(ctx, canvas.offsetWidth, canvas.offsetHeight)
	}
	ctx.restore()
	if (!props.freeViewport && props.isClosed) drawLegends(ctx, canvas.offsetWidth, canvas.offsetHeight)
}
