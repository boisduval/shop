import { ref, watch } from 'vue'
import { Record } from '../../../utils/types'
import { DrawingResult } from '../types'
import { getTrapezoidPreset } from '../domain/shapes'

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

	watch(selectedShape, (newShape) => {
		hasDeletableSelection.value = false
		const preset = getTrapezoidPreset(newShape)
		if (preset == null) return

		drawingParams.value['trapTop'] = preset.top
		drawingParams.value['trapBottom'] = preset.bottom
		drawingParams.value['trapOffset'] = preset.offset
	})

	const callActiveCanvas = (method : string) => {
		const canvas = resolveCanvas(selectedShape.value)
		if (canvas != null) canvas.$callMethod(method)
	}

	const handleAddDoor = () => callActiveCanvas('addDoor')
	const handleAddShelf = () => callActiveCanvas('addShelf')
	const handleAddNonOperating = () => callActiveCanvas('addNonOperating')
	const handleDeleteSelected = () => callActiveCanvas('deleteSelected')

	const show3dPreview = ref(false)
	const activeRoomData = ref<Record<string, any>>({})

	const open3dPreview = () => {
		const canvas = resolveCanvas(selectedShape.value)
		if (canvas == null) {
			uni.showToast({ title: '画布未准备好', icon: 'none' })
			return
		}

		const data = canvas.$callMethod('get3dData') as Record<string, any> | null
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
		const finish = (path : string) => {
			done({ image: path, calculatedArea: currentArea.value } as DrawingResult)
		}
		const canvas = resolveCanvas(selectedShape.value)
		if (canvas == null) {
			finish('')
			return
		}
		canvas.$callMethod('exportImage', finish)
	}

	return {
		selectedShape, selectedCabinetStyle, drawingParams,
		hasDeletableSelection, onSelectionChange, onAreaUpdate,
		handleAddDoor, handleAddShelf, handleAddNonOperating,
		handleDeleteSelected, open3dPreview, activeRoomData,
		show3dPreview, exportDrawing
	}
}
