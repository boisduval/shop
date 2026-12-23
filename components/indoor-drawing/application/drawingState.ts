import { reactive } from 'vue'
import { Door, Shelf } from '../domain/objects'

// 每次画布挂载都创建新状态，和原组件的生命周期一致。
export function createDrawingState() {
	return reactive({
		canvasWidth: 300.0,
		canvasHeight: 300.0,

		// 大门交互与数组状态
		doors: [] as Door[],
		activeDoorIndex: -1,
		isDragging: false,
		isRotating: false,
		isScalingDoor: false,
		isDoorManuallyPlaced: false,
		isDoorDeletedByUser: false,

		// 烟柜交互状态
		cabinetX: 150.0,
		cabinetY: 150.0,
		cabinetAngle: 0.0,
		cabinetScale: 1.0,
		isDraggingCabinet: false,
		isRotatingCabinet: false,
		isScalingCabinet: false,
		isCabinetInitialized: false,

		// 仓库交互状态 (独立于货架)
		warehouseX: 150.0,
		warehouseY: 150.0,
		warehouseAngle: 0.0,
		warehouseScale: 1.0,
		isDraggingWarehouse: false,
		isRotatingWarehouse: false,
		isScalingWarehouse: false,
		isWarehouseInitialized: false,

		// 货架交互状态（独立于仓库，可新增多个）
		shelves: [] as Shelf[],
		activeShelfIndex: -1,
		isDraggingShelf: false,
		isRotatingShelf: false,
		isScalingShelf: false,
		// 非经营区域：中心点/角度与仓库一致，但宽高独立缩放
		nonOperatingX: 150.0,
		nonOperatingY: 150.0,
		nonOperatingAngle: 0.0,
		nonOperatingScaleX: 1.0,
		nonOperatingScaleY: 1.0,
		isDraggingNonOperating: false,
		isRotatingNonOperating: false,
		isScalingNonOperating: false,
		isNonOperatingInitialized: false,

		dragStartOffsetX: 0.0,
		dragStartOffsetY: 0.0,

		// 选中/激活的对象类型 ('none' | 'door' | 'cabinet' | 'warehouse')
		activeObjectType: 'none',

		// 缩放定位锚点
		anchorX: 0.0,
		anchorY: 0.0,
		draggedCornerIndex: 0,
		draggedDoorEnd: 0,

		viewportZoom: 1.0,
		viewportPanX: 0.0,
		viewportPanY: 0.0,
		gestureMode: 'none',
		gestureStartX: 0.0,
		gestureStartY: 0.0,
		gestureStartZoom: 1.0,
		gestureStartPanX: 0.0,
		gestureStartPanY: 0.0,
		gestureStartDistance: 0.0,
		// free 模式下由 free-canvas 决定这次触摸是顶点拖拽/视口平移还是物体交互
		freeTouchConsumed: false,
	})
}

export type DrawingState = ReturnType<typeof createDrawingState>
