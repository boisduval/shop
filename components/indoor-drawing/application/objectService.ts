import { DrawingState } from './drawingState'
import { Door, Shelf, createNextShelf } from '../domain/objects'
import { Point, generateWallSegments, snapDoorToWall } from '../domain/geometry'

// 顶点由组件实时提供，户型变化时不缓存上一次的边界。
export function createObjectService(state: DrawingState, props: { vertices: Point[] }, draw: () => void) {
	const getActiveShelf = () : Shelf | null => {
		if (state.activeShelfIndex >= 0 && state.activeShelfIndex < state.shelves.length) return state.shelves[state.activeShelfIndex]
		return null
	}

	// 矩形类物体（烟柜/仓库/货架/非经营区域）共用「中心点+角度+等比缩放」模型，
	// 这里集中存放类型到状态的映射，交互逻辑只写一份。
	const RECT_KINDS = ['cabinet', 'warehouse', 'shelf', 'nonOperating']
	const isRectKind = (kind : string) : boolean => {
		return kind === 'cabinet' || kind === 'warehouse' || kind === 'shelf' || kind === 'nonOperating'
	}
	const readRectObj = (kind : string) : { x: number, y: number, angle: number, scaleX: number, scaleY: number, initialized: boolean } => {
		if (kind === 'cabinet') return { x: state.cabinetX, y: state.cabinetY, angle: state.cabinetAngle, scaleX: state.cabinetScale, scaleY: state.cabinetScale, initialized: state.isCabinetInitialized }
		if (kind === 'warehouse') return { x: state.warehouseX, y: state.warehouseY, angle: state.warehouseAngle, scaleX: state.warehouseScale, scaleY: state.warehouseScale, initialized: state.isWarehouseInitialized }
		if (kind === 'shelf') {
			const shelf = getActiveShelf()
			if (shelf == null) return { x: 150.0, y: 150.0, angle: 0.0, scaleX: 1.0, scaleY: 1.0, initialized: false }
			return { x: shelf.x, y: shelf.y, angle: shelf.angle, scaleX: shelf.scale, scaleY: shelf.scale, initialized: true }
		}
		return { x: state.nonOperatingX, y: state.nonOperatingY, angle: state.nonOperatingAngle, scaleX: state.nonOperatingScaleX, scaleY: state.nonOperatingScaleY, initialized: state.isNonOperatingInitialized }
	}
	const writeRectObj = (kind : string, x : number, y : number, angle : number, scaleX : number, scaleY : number) => {
		if (kind === 'cabinet') {
			state.cabinetX = x
			state.cabinetY = y
			state.cabinetAngle = angle
			state.cabinetScale = scaleX
		} else if (kind === 'warehouse') {
			state.warehouseX = x
			state.warehouseY = y
			state.warehouseAngle = angle
			state.warehouseScale = scaleX
		} else if (kind === 'shelf') {
			const shelf = getActiveShelf()
			if (shelf != null) {
				shelf.x = x
				shelf.y = y
				shelf.angle = angle
				shelf.scale = scaleX
			}
		} else {
			state.nonOperatingX = x
			state.nonOperatingY = y
			state.nonOperatingAngle = angle
			state.nonOperatingScaleX = scaleX
			state.nonOperatingScaleY = scaleY
		}
	}
	const readRectFlags = (kind : string) : { dragging: boolean, rotating: boolean, scaling: boolean } => {
		if (kind === 'cabinet') return { dragging: state.isDraggingCabinet, rotating: state.isRotatingCabinet, scaling: state.isScalingCabinet }
		if (kind === 'warehouse') return { dragging: state.isDraggingWarehouse, rotating: state.isRotatingWarehouse, scaling: state.isScalingWarehouse }
		if (kind === 'shelf') return { dragging: state.isDraggingShelf, rotating: state.isRotatingShelf, scaling: state.isScalingShelf }
		return { dragging: state.isDraggingNonOperating, rotating: state.isRotatingNonOperating, scaling: state.isScalingNonOperating }
	}
	const setRectFlag = (kind : string, flag : string, value : boolean) => {
		if (kind === 'cabinet') {
			if (flag === 'dragging') state.isDraggingCabinet = value
			else if (flag === 'rotating') state.isRotatingCabinet = value
			else state.isScalingCabinet = value
		} else if (kind === 'warehouse') {
			if (flag === 'dragging') state.isDraggingWarehouse = value
			else if (flag === 'rotating') state.isRotatingWarehouse = value
			else state.isScalingWarehouse = value
		} else if (kind === 'shelf') {
			if (flag === 'dragging') state.isDraggingShelf = value
			else if (flag === 'rotating') state.isRotatingShelf = value
			else state.isScalingShelf = value
		} else {
			if (flag === 'dragging') state.isDraggingNonOperating = value
			else if (flag === 'rotating') state.isRotatingNonOperating = value
			else state.isScalingNonOperating = value
		}
	}
	const resetRectFlags = (kind : string) => {
		setRectFlag(kind, 'dragging', false)
		setRectFlag(kind, 'rotating', false)
		setRectFlag(kind, 'scaling', false)
	}
	const setRectInitialized = (kind : string, value : boolean) => {
		if (kind === 'cabinet') state.isCabinetInitialized = value
		else if (kind === 'warehouse') state.isWarehouseInitialized = value
		else if (kind === 'shelf') {
			if (!value) {
				state.shelves = []
				state.activeShelfIndex = -1
			}
		}
		else state.isNonOperatingInitialized = value
	}
	const hasRectInteraction = () : boolean => {
		for (let i = 0; i < RECT_KINDS.length; i++) {
			const flags = readRectFlags(RECT_KINDS[i])
			if (flags.dragging || flags.rotating || flags.scaling) return true
		}
		return false
	}
	const rectActionKind = (action : string) : string => {
		if (action === 'cabinet-rotate' || action === 'cabinet-drag' || action === 'cabinet-scale') return 'cabinet'
		if (action === 'warehouse-rotate' || action === 'warehouse-drag' || action === 'warehouse-scale') return 'warehouse'
		if (action === 'shelf-rotate' || action === 'shelf-drag' || action === 'shelf-scale') return 'shelf'
		if (action === 'nonOperating-rotate' || action === 'nonOperating-drag' || action === 'nonOperating-scale') return 'nonOperating'
		return ''
	}

	const initCabinet = () => {
		if (props.vertices.length > 0) {
			let minX = props.vertices[0].x
			let minY = props.vertices[0].y
			for (let i = 1; i < props.vertices.length; i++) {
				const pt = props.vertices[i]
				if (pt.x < minX) minX = pt.x
				if (pt.y < minY) minY = pt.y
			}
			state.cabinetX = minX + 30.0
			state.cabinetY = minY + 30.0
		} else {
			state.cabinetX = 150.0
			state.cabinetY = 150.0
		}
		state.cabinetScale = 1.0
		state.cabinetAngle = 0.0
		state.isCabinetInitialized = true
	}

	// 矩形类物体统一初始化：放在房间右上角，初始无旋转、缩放为 1
	const initRectObject = (kind : string) => {
		let x = 200.0
		let y = 100.0
		if (props.vertices.length > 0) {
			let maxX = props.vertices[0].x
			let minY = props.vertices[0].y
			for (let i = 1; i < props.vertices.length; i++) {
				const pt = props.vertices[i]
				if (pt.x > maxX) maxX = pt.x
				if (pt.y < minY) minY = pt.y
			}
			x = maxX - 35.0
			y = minY + 30.0
		}
		writeRectObj(kind, x, y, 0.0, 1.0, 1.0)
		setRectInitialized(kind, true)
	}

	const createDefaultDoor = () : Door => {
		let dx = 0.0
		let dy = 0.0
		let dAngle = 0.0
		const targetWidth = 40.0
		const targetThickness = 6.0

		if (props.vertices.length >= 3) {
			let minX = props.vertices[0].x
			let maxY = props.vertices[0].y
			for (let i = 1; i < props.vertices.length; i++) {
				const pt = props.vertices[i]
				if (pt.x < minX) minX = pt.x
				if (pt.y > maxY) maxY = pt.y
			}
			const offset = state.doors.length * 20.0
			dx = minX + 50.0 + offset
			dy = maxY

			const segments = generateWallSegments(props.vertices)
			const snapRes = snapDoorToWall({ x: dx, y: dy } as Point, segments, 999999.0)
			if (snapRes['isSnapped'] as boolean) {
				dx = snapRes['x'] as number
				dy = snapRes['y'] as number
				dAngle = snapRes['angle'] as number
			}
		}
		return {
			x: dx,
			y: dy,
			angle: dAngle,
			width: targetWidth,
			thickness: targetThickness
		} as Door
	}

	const initFirstDoor = () => {
		const defaultDoor = createDefaultDoor()
		if (state.doors.length === 0) {
			state.doors.push(defaultDoor)
		} else {
			state.doors[0] = defaultDoor
		}
	}

	const handleAddWarehouse = () => {
		initRectObject('warehouse')
		state.activeObjectType = 'warehouse'
		draw()
	}

	const handleAddShelf = () => {
		const bounds = getObjectBounds()
		const lastShelf = state.shelves.length > 0 ? state.shelves[state.shelves.length - 1] : null
		state.shelves.push(createNextShelf(bounds.maxX, bounds.minY, lastShelf))
		state.activeShelfIndex = state.shelves.length - 1
		state.activeObjectType = 'shelf'
		draw()
	}

	const handleAddNonOperating = () => {
		initRectObject('nonOperating')
		state.activeObjectType = 'nonOperating'
		draw()
	}

	const handleDeleteSelected = () => {
		if (state.activeObjectType === 'door' && state.activeDoorIndex >= 0 && state.activeDoorIndex < state.doors.length) {
			state.doors.splice(state.activeDoorIndex, 1)
			if (state.doors.length === 0) state.isDoorDeletedByUser = true
		} else if (state.activeObjectType === 'warehouse') {
			setRectInitialized('warehouse', false)
		} else if (state.activeObjectType === 'shelf' && state.activeShelfIndex >= 0 && state.activeShelfIndex < state.shelves.length) {
			state.shelves.splice(state.activeShelfIndex, 1)
		} else if (state.activeObjectType === 'nonOperating') {
			setRectInitialized('nonOperating', false)
		} else if (state.activeObjectType === 'cabinet') {
			initCabinet()
		}
		state.activeObjectType = 'none'
		state.activeDoorIndex = -1
		state.activeShelfIndex = -1
		draw()
	}

	const getObjectBounds = () : { minX: number, minY: number, maxX: number, maxY: number } => {
		if (props.vertices.length === 0) {
			return { minX: 20, minY: 20, maxX: state.canvasWidth - 20, maxY: state.canvasHeight - 20 }
		}
		let minX = props.vertices[0].x
		let minY = props.vertices[0].y
		let maxX = minX
		let maxY = minY
		for (let i = 1; i < props.vertices.length; i++) {
			const point = props.vertices[i]
			minX = Math.min(minX, point.x)
			minY = Math.min(minY, point.y)
			maxX = Math.max(maxX, point.x)
			maxY = Math.max(maxY, point.y)
		}
		return { minX: minX, minY: minY, maxX: maxX, maxY: maxY }
	}

	const handleAddDoor = () => {
		state.isDoorDeletedByUser = false
		state.doors.push(createDefaultDoor())
		state.activeObjectType = 'door'
		state.activeDoorIndex = state.doors.length - 1
		draw()
	}

	return {
		RECT_KINDS, isRectKind, readRectObj,
		writeRectObj, readRectFlags, setRectFlag,
		resetRectFlags, setRectInitialized, hasRectInteraction,
		rectActionKind, initCabinet, initRectObject,
		initFirstDoor, handleAddWarehouse, handleAddShelf,
		handleAddNonOperating, handleDeleteSelected, handleAddDoor
	}
}

export type ObjectService = ReturnType<typeof createObjectService>
