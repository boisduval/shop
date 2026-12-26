import type { DrawingState } from './drawingState'
import { type Door, type Selection, createNextShelf } from '../domain/objects'
import { type Point, generateWallSegments, snapDoorToWall } from '../domain/geometry'

export function createObjectService(state: DrawingState, props: { vertices: Point[], shapeType?: string }, draw: () => void) {
	const objects = state.objects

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

	// L 型右上方是缺角，右侧物件从内凹横墙下方开始摆放。
	const rightSideTop = (minY: number) => {
		if (props.shapeType === 'lShape' && props.vertices.length === 6) return props.vertices[2].y
		return minY
	}

	const initCabinet = () => {
		const bounds = getObjectBounds()
		const x = props.vertices.length ? bounds.minX + 30 : 150
		const y = props.vertices.length ? bounds.minY + 30 : 150
		objects.cabinet = { x, y, angle: 0, scale: 1 }
		objects.cabinetVisible = true
	}

	const initRectObject = (kind: 'warehouse' | 'nonOperating') => {
		const bounds = getObjectBounds()
		const top = rightSideTop(bounds.minY)
		let x = props.vertices.length ? bounds.maxX - 35 : 200
		let y = props.vertices.length ? top + 30 : 100
		if (props.shapeType === 'lShape') {
			if (kind === 'nonOperating') x = Math.max(bounds.minX + 25, x - 60)
			y = top + Math.min(30, (bounds.maxY - top) / 2)
		}
		if (kind === 'warehouse') objects.warehouse = { x, y, angle: 0, scale: 1 }
		if (kind === 'nonOperating') objects.nonOperating = { x, y, angle: 0, scale: 1, scaleY: 1 }
	}

	const createDefaultDoor = (): Door => {
		let x = 0
		let y = 0
		let angle = 0
		if (props.vertices.length >= 3) {
			const bounds = getObjectBounds()
			x = bounds.minX + 50 + objects.doors.length * 20
			y = bounds.maxY
			const snap = snapDoorToWall({ x, y } as Point, generateWallSegments(props.vertices), 999999)
			if (snap.isSnapped) {
				x = snap.x
				y = snap.y
				angle = snap.angle
			}
		}
		return { x, y, angle, width: 40 } as Door
	}

	const initFirstDoor = () => {
		objects.doors[0] = createDefaultDoor()
	}

	const initialize = () => {
		if (props.vertices.length >= 3 && objects.doors.length === 0 && !state.isDoorDeletedByUser) initFirstDoor()
		if (!objects.cabinetVisible) initCabinet()
		if (objects.warehouse == null) initRectObject('warehouse')
	}

	const onClosureChange = (closed: boolean) => {
		if (!closed) {
			objects.doors = []
			objects.cabinetVisible = false
			objects.warehouse = null
			objects.nonOperating = null
			state.selection = { kind: 'none', index: -1 }
		} else if (props.vertices.length >= 3) {
			state.isDoorDeletedByUser = false
			initCabinet()
			initRectObject('warehouse')
			initFirstDoor()
		}
		draw()
	}

	const onVerticesChange = () => {
		if (props.vertices.length < 3) return
		if (!state.isDoorDeletedByUser && (objects.doors.length === 0 || !state.isDoorManuallyPlaced)) {
			initFirstDoor()
		}
		draw()
	}

	const select = (kind: Selection['kind'], index: number = -1) => {
		state.selection = { kind, index }
		draw()
	}

	const handleAddDoor = () => {
		state.isDoorDeletedByUser = false
		objects.doors.push(createDefaultDoor())
		select('door', objects.doors.length - 1)
	}

	const handleAddShelf = () => {
		const bounds = getObjectBounds()
		const shelves = objects.shelves
		const previous = shelves.length > 0 ? shelves[shelves.length - 1] : null
		const shelf = createNextShelf(bounds.maxX, bounds.minY, previous)
		if (previous == null && props.shapeType === 'lShape' && props.vertices.length === 6) {
			// 首个货架放在左侧长边内，避免与右侧仓库重叠。
			shelf.x = bounds.minX + Math.min(35, (props.vertices[1].x - bounds.minX) / 2)
			shelf.y = bounds.minY + Math.min(75, (bounds.maxY - bounds.minY) / 2)
		}
		shelves.push(shelf)
		select('shelf', shelves.length - 1)
	}

	const addArea = (kind: 'warehouse' | 'nonOperating') => {
		initRectObject(kind)
		select(kind)
	}

	const handleDeleteSelected = () => {
		const { kind, index } = state.selection
		if (kind === 'door' && objects.doors[index] != null) {
			objects.doors.splice(index, 1)
			if (objects.doors.length === 0) state.isDoorDeletedByUser = true
		} else if (kind === 'shelf' && objects.shelves[index] != null) {
			objects.shelves.splice(index, 1)
		} else if (kind === 'warehouse') {
			objects.warehouse = null
		} else if (kind === 'nonOperating') {
			objects.nonOperating = null
		} else if (kind === 'cabinet') {
			initCabinet()
		}
		select('none')
	}

	return {
		initialize, onClosureChange, onVerticesChange,
		handleAddDoor, handleAddShelf, handleDeleteSelected,
		handleAddWarehouse: () => addArea('warehouse'),
		handleAddNonOperating: () => addArea('nonOperating')
	}
}
