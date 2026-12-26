import { ref, watch } from 'vue'
import type { Record } from '../../../utils/types'
import type { DrawingResult } from '../types'
import { createCanvasCommands } from '../infrastructure/canvas/canvasCommands'
import { getTrapezoidPreset, isTrapezoid } from '../domain/shapes'

export function useDrawing(
	resolveCanvas: (shape: string) => ComponentPublicInstance | null,
	notifyArea: (area: number) => void
) {
	const selectedShape = ref('rect')
	const selectedCabinetStyle = ref('default')
	const drawingParams = ref<Record<string, any>>({
		rectW: 40,
		rectH: 30,
		trapTop: 30,
		trapBottom: 50,
		trapH: 30,
		trapOffset: 10
	})

	const currentArea = ref(1200.0)
	const hasDeletableSelection = ref(false)

	const onSelectionChange = (hasSelection: boolean) => {
		hasDeletableSelection.value = hasSelection
	}

	watch(selectedShape, (newShape, oldShape) => {
		// 三种梯形共用画布，选中状态继续由原画布维护。
		if (!isTrapezoid(oldShape) || !isTrapezoid(newShape)) hasDeletableSelection.value = false
		const preset = getTrapezoidPreset(newShape)
		if (preset == null) return

		drawingParams.value['trapTop'] = preset.top
		drawingParams.value['trapBottom'] = preset.bottom
		drawingParams.value['trapOffset'] = preset.offset
	})

	const commands = createCanvasCommands(() => resolveCanvas(selectedShape.value))

	const show3dPreview = ref(false)
	const activeRoomData = ref<Record<string, any>>({})

	const open3dPreview = () => {
		const canvas = resolveCanvas(selectedShape.value)
		if (canvas == null) {
			uni.showToast({ title: '画布未准备好', icon: 'none' })
			return
		}

		const data = commands.get3dData()
		if (data == null) {
			uni.showToast({ title: '无法获取户型数据', icon: 'none' })
			return
		}

		activeRoomData.value = data
		show3dPreview.value = true
	}

	const onAreaUpdate = (area : number) => {
		currentArea.value = area
		notifyArea(area)
	}

	const exportDrawing = (done : (result : DrawingResult) => void) => {
		commands.exportImage((path: string) => {
			done({ image: path, calculatedArea: currentArea.value } as DrawingResult)
		})
	}

	return {
		selectedShape, selectedCabinetStyle, drawingParams,
		hasDeletableSelection, onSelectionChange, onAreaUpdate,
		handleAddDoor: commands.addDoor,
		handleAddShelf: commands.addShelf,
		handleAddNonOperating: commands.addNonOperating,
		handleDeleteSelected: commands.deleteSelected,
		open3dPreview, activeRoomData,
		show3dPreview, exportDrawing
	}
}
