import type { Record } from '../../../../utils/types'

// 每次调用时再取实例，切换户型后不会继续调用已卸载的画布。
export function createCanvasCommands(resolve: () => ComponentPublicInstance | null) {
	const exportImage = (done: (path: string) => void) => {
		const canvas = resolve()
		if (canvas == null) {
			done('')
			return
		}
		canvas.$callMethod('exportImage', done)
	}

	const get3dData = () : Record<string, any> | null => {
		const canvas = resolve()
		if (canvas == null) return null
		return canvas.$callMethod('get3dData') as Record<string, any> | null
	}

	return {
		exportImage, get3dData,
		redraw: () => resolve()?.$callMethod('redraw'),
		consumeTouch: () => resolve()?.$callMethod('setFreeTouchConsumed', true),
		hitTestObject: (x: number, y: number) => {
			const canvas = resolve()
			return canvas != null && canvas.$callMethod('hitTestObject', x, y) as boolean
		},
		addDoor: () => resolve()?.$callMethod('addDoor'),
		addWarehouse: () => resolve()?.$callMethod('addWarehouse'),
		addShelf: () => resolve()?.$callMethod('addShelf'),
		addNonOperating: () => resolve()?.$callMethod('addNonOperating'),
		deleteSelected: () => resolve()?.$callMethod('deleteSelected')
	}
}
