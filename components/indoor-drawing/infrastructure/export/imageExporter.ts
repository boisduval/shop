import type { Record } from '../../../../utils/types'

// 查询必须限定在画布所属的组件实例内。
export function exportCanvasImage(
	instance: ComponentPublicInstance,
	canvasId: string,
	dpr: number,
	callback: (path: string) => void
) {
	uni.createSelectorQuery()
		.in(instance)
		.select('#' + canvasId)
		.fields({ node: true, size: true } as Record<string, any>)
		.exec((res: any[]) => {
			if (res.length === 0 || res[0] == null || res[0]['node'] == null) {
				console.error('Failed to select canvas node')
				callback('')
				return
			}

			const canvas = res[0]
			uni.canvasToTempFilePath({
				canvas: canvas['node'],
				destWidth: (canvas['width'] as number) * dpr * 2,
				destHeight: (canvas['height'] as number) * dpr * 2,
				fileType: 'png',
				success: (result) => callback(result.tempFilePath),
				fail: (error) => {
					console.error('canvasToTempFilePath fail:', error)
					callback('')
				}
			}, instance)
		})
}
