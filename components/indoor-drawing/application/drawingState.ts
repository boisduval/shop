import { reactive } from 'vue'
import type { DrawingObjects, HitResult, Selection } from '../domain/objects'

// 每个画布实例独立持有数据。选择在松手后保留，当前操作仅在手势期间存在。
export function createDrawingState() {
	return reactive({
		canvasWidth: 300,
		canvasHeight: 300,
		objects: {
			doors: [],
			shelves: [],
			// 未闭合时隐藏烟柜，保留原有 3D 接口读取的最后位置。
			cabinet: { x: 150, y: 150, angle: 0, scale: 1 },
			cabinetVisible: false,
			warehouse: null,
			nonOperating: null
		} as DrawingObjects,
		selection: { kind: 'none', index: -1 } as Selection,
		interaction: null as HitResult | null,
		isDoorManuallyPlaced: false,
		isDoorDeletedByUser: false,
		viewport: { zoom: 1, panX: 0, panY: 0 },
		gesture: {
			mode: 'none', startX: 0, startY: 0, startZoom: 1,
			startPanX: 0, startPanY: 0, startDistance: 0,
			freeTouchConsumed: false
		}
	})
}

export type DrawingState = ReturnType<typeof createDrawingState>
