import { computed, ref, watch } from 'vue'
import { Record } from '../../../utils/types'
import { calculatePolygonArea } from '../domain/geometry'
import { getCanvasScale, getRoomVertices } from '../domain/roomLayout'
import type { RoomFrame } from '../infrastructure/canvas/roomRenderer'

// 规则户型共用画布尺寸、顶点与面积。户型切换时读取最新参数。
export function useRoom(
	getShape: () => string,
	getParams: () => Record<string, any>,
	notifyArea: (area: number) => void
) {
	const padding = 40.0
	const width = ref(300.0)
	const height = ref(300.0)
	const scale = computed(() => getCanvasScale(getShape(), getParams(), width.value, height.value, padding))
	const roomVertices = computed(() => getRoomVertices(getShape(), getParams(), width.value, height.value, scale.value))
	const area = computed(() => calculatePolygonArea(roomVertices.value, scale.value))

	watch(area, value => notifyArea(Math.round(value * 100) / 100), { immediate: true })

	const getFrame = (canvasWidth: number, canvasHeight: number): RoomFrame => {
		width.value = canvasWidth
		height.value = canvasHeight
		return {
			vertices: roomVertices.value,
			scale: scale.value,
			area: area.value,
			params: getParams(),
			shape: getShape()
		} as RoomFrame
	}

	return { roomVertices, getFrame }
}
