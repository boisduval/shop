import type { Point } from './geometry'
import type { Viewport } from './viewport'
import type { SnappedGuide } from './freeDrawing'
import type { Record } from '../../../utils/types'

export interface FreeFrame {
	points: Point[]
	isClosed: boolean
	isDrawingNew: boolean
	tempEndPoint: Point | null
	isSnapEnabled: boolean
	snappedGuide: SnappedGuide | null
	isExporting: boolean
	draggedVertexIndex: number
	scale: number
	viewport: Viewport
	area: number
}

export interface RoomFrame {
	vertices: Point[]
	scale: number
	area: number
	params: Record<string, any>
	shape: string
}
