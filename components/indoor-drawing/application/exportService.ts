import { DrawingState } from './drawingState'
import { exportCanvasImage } from '../infrastructure/export/imageExporter'

export function exportImageAfterRedraw(
	state: DrawingState,
	draw: () => void,
	ready: boolean,
	instance: ComponentPublicInstance,
	canvasId: string,
	dpr: number,
	done: (path: string) => void
) {
	if (state.activeObjectType !== 'none') {
		state.activeObjectType = 'none'
		state.activeDoorIndex = -1
		draw()
	}
	if (!ready) {
		done('')
		return
	}
	// 维持原有等待时间，避免选中手柄出现在图片里。
	setTimeout(() => exportCanvasImage(instance, canvasId, dpr, done), 100)
}
