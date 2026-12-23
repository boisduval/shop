import { drawDoor, drawCabinet, drawLegends, COLOR_CABINET, COLOR_WAREHOUSE, COLOR_NON_OPERATING_STROKE } from './canvas'
import type { Viewport } from '../../domain/freeDrawing'
import { Door, Shelf } from '../../domain/objects'

type DrawLayer = (ctx: CanvasRenderingContext2D, width: number, height: number) => void

export interface CanvasLayers {
	drawFn: DrawLayer
	drawLabelsFn?: DrawLayer
	isClosed: boolean
	freeViewport: boolean
	cabinetStyle: string
}

interface Scene {
	isCabinetInitialized: boolean
	cabinetX: number
	cabinetY: number
	cabinetAngle: number
	cabinetScale: number
	activeObjectType: string
	isWarehouseInitialized: boolean
	warehouseX: number
	warehouseY: number
	warehouseAngle: number
	warehouseScale: number
	shelves: Shelf[]
	activeShelfIndex: number
	isNonOperatingInitialized: boolean
	nonOperatingX: number
	nonOperatingY: number
	nonOperatingAngle: number
	nonOperatingScaleX: number
	nonOperatingScaleY: number
	doors: Door[]
	isDragging: boolean
	activeDoorIndex: number
	isRotating: boolean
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
		if (scene.isCabinetInitialized) {
			drawCabinet(
				ctx,
				scene.cabinetX,
				scene.cabinetY,
				scene.cabinetAngle,
				props.cabinetStyle,
				COLOR_CABINET,
				scene.cabinetScale,
				scene.cabinetScale,
				scene.activeObjectType === 'cabinet',
				viewport.zoom
			)
		}

		if (scene.isWarehouseInitialized) {
			drawCabinet(
				ctx,
				scene.warehouseX,
				scene.warehouseY,
				scene.warehouseAngle,
				'default',
				COLOR_WAREHOUSE,
				scene.warehouseScale,
				scene.warehouseScale,
				scene.activeObjectType === 'warehouse',
				viewport.zoom,
				'warehouse'
			)
		}

		for (let i = 0; i < scene.shelves.length; i++) {
			const shelf = scene.shelves[i]
			drawCabinet(
				ctx,
				shelf.x,
				shelf.y,
				shelf.angle,
				'default',
				'#6BAF92',
				shelf.scale,
				shelf.scale,
				scene.activeObjectType === 'shelf' && scene.activeShelfIndex === i,
				viewport.zoom,
				'shelf'
			)
		}

		if (scene.isNonOperatingInitialized) {
			drawCabinet(
				ctx,
				scene.nonOperatingX,
				scene.nonOperatingY,
				scene.nonOperatingAngle,
				'default',
				COLOR_NON_OPERATING_STROKE,
				scene.nonOperatingScaleX,
				scene.nonOperatingScaleY,
				scene.activeObjectType === 'nonOperating',
				viewport.zoom,
				'nonOperating'
			)
		}

		for (let i = 0; i < scene.doors.length; i++) {
			const door = scene.doors[i]
			drawDoor(
				ctx,
				door.x,
				door.y,
				door.angle,
				door.width,
				door.thickness,
				scene.isDragging && scene.activeDoorIndex === i,
				scene.isRotating && scene.activeDoorIndex === i,
				scene.activeObjectType === 'door' && scene.activeDoorIndex === i,
				viewport.zoom
			)
		}

	}

	// 标注在物体之后绘制，层级高于物体
	if (props.drawLabelsFn != null) {
		props.drawLabelsFn!(ctx, canvas.offsetWidth, canvas.offsetHeight)
	}
	ctx.restore()
	if (!props.freeViewport && props.isClosed) drawLegends(ctx, canvas.offsetWidth, canvas.offsetHeight)
}
