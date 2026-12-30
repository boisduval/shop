import type { DrawingState } from './drawingState'
import { BOX_SIZE, type Door, type Selection, createNextShelf } from '../domain/objects'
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

	// L 型右上方是缺角，非经营区域从内凹横墙下方开始摆放。
	const rightSideTop = (minY: number) => {
		if (props.shapeType === 'lShape' && props.vertices.length === 6) return props.vertices[2].y
		return minY
	}

	const initCabinet = () => {
		const door = objects.doors[0]
		const gap = 5
		let x = 150
		let y = 150
		if (door != null) {
			x = door.x + (door.width + BOX_SIZE.width) / 2 + gap
			y = door.y - BOX_SIZE.height / 2 - gap
		} else if (props.vertices.length) {
			const bounds = getObjectBounds()
			x = bounds.minX + 30
			y = bounds.minY + 30
		}
		objects.cabinet = { x, y, angle: 0, scale: 1 }
		objects.cabinetVisible = true
	}

	const initWarehouse = (top: number) => {
		const points = props.vertices
		if (points.length < 3) {
			objects.warehouse = { x: 200, y: 100, angle: 0, scale: 1 }
			return
		}
		// 最高点相邻的边中优先取水平边，同高时取最右一段。
		let right = -1
		let next = -1
		let slope = Infinity
		let angle = 0
		for (let i = 0; i < points.length; i++) {
			const j = (i + 1) % points.length
			if (Math.min(points[i].y, points[j].y) !== top || points[i].x === points[j].x) continue
			const r = points[i].x > points[j].x ? i : j
			const l = r === i ? j : i
			const a = Math.atan2(points[r].y - points[l].y, points[r].x - points[l].x)
			if (Math.abs(a) > slope || (Math.abs(a) === slope && right >= 0 && points[r].x <= points[right].x)) continue
			right = r
			next = (r + (r === j ? 1 : -1) + points.length) % points.length
			slope = Math.abs(a)
			angle = a
		}
		if (right < 0) return
		const end = points[right]
		const cos = Math.cos(angle)
		const sin = Math.sin(angle)
		// 右墙向内倾斜时，按仓库底角的位置向左退让。
		const dx = points[next].x - end.x
		const dy = points[next].y - end.y
		const depth = dy * cos - dx * sin
		const inset = depth > 0 ? Math.max(0, -(dx * cos + dy * sin) * Math.min(1, BOX_SIZE.height / depth)) : 0
		const offset = BOX_SIZE.width / 2 + inset
		const x = end.x - offset * cos - BOX_SIZE.height / 2 * sin
		const y = end.y - offset * sin + BOX_SIZE.height / 2 * cos
		objects.warehouse = { x, y, angle, scale: 1 }
	}

	const initRectObject = (kind: 'warehouse' | 'nonOperating') => {
		const bounds = getObjectBounds()
		if (kind === 'warehouse') return initWarehouse(bounds.minY)
		const top = rightSideTop(bounds.minY)
		let x = props.vertices.length ? bounds.maxX - 35 : 200
		let y = props.vertices.length ? top + 30 : 100
		if (props.shapeType === 'lShape') {
			x = Math.max(bounds.minX + 25, x - 60)
			y = top + Math.min(30, (bounds.maxY - top) / 2)
		}
		objects.nonOperating = { x, y, angle: 0, scale: 1, scaleY: 1 }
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
			initFirstDoor()
			initCabinet()
			initRectObject('warehouse')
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
			// 首个货架放在左侧长边内。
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
