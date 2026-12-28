import { drawDoor, drawCabinet, drawLegends, drawHatchedWall } from './canvas'
import { connectedWalls, type Point } from '../../domain/geometry'
import { BOX_SIZE } from '../../domain/objects'
import type { Viewport } from '../../domain/viewport'
import { WALL_WIDTH, boxHeightScale, type BoxKind, type BoxObject, type DrawingObjects, type HitResult, type Selection } from '../../domain/objects'

type DrawLayer = (ctx: CanvasRenderingContext2D, width: number, height: number, wallWidth: number) => void

export interface CanvasLayers {
	vertices: Point[]
	drawFn: DrawLayer
	drawLabelsFn?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void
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
	const wallWidth = WALL_WIDTH / viewport.zoom
	props.drawFn(ctx, canvas.offsetWidth, canvas.offsetHeight, wallWidth)

	if (props.isClosed) {
		const { objects, selection, interaction } = scene
		const drawBox = (kind: BoxKind, box: BoxObject, index: number = -1) => {
			const selected = selection.kind === kind && selection.index === index
			const style = kind === 'cabinet' ? props.cabinetStyle : 'default'
			drawCabinet(ctx, box.x, box.y, box.angle, style,
				box.scale, boxHeightScale(box), selected, viewport.zoom, kind)
		}
		if (objects.cabinetVisible) drawBox('cabinet', objects.cabinet)
		if (objects.warehouse != null) drawBox('warehouse', objects.warehouse)
		for (let i = 0; i < objects.shelves.length; i++) {
			drawBox('shelf', objects.shelves[i], i)
		}
		const area = objects.nonOperating
		if (area != null) {
			drawBox('nonOperating', area)
			const walls = connectedWalls(props.vertices, area, BOX_SIZE.width * area.scale,
				BOX_SIZE.height * boxHeightScale(area), area.angle, viewport.zoom)
			for (const wall of walls) drawHatchedWall(ctx, wall, viewport.zoom)
		}
		for (let i = 0; i < objects.doors.length; i++) {
			const door = objects.doors[i]
			const action = interaction?.kind === 'door' && interaction.index === i ? interaction.action : ''
			drawDoor(ctx, door.x, door.y, door.angle, door.width, wallWidth,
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
