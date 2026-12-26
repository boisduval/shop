export function lShapeError(width: number, height: number, cutWidth: number, cutHeight: number): string {
	if (![width, height, cutWidth, cutHeight].every(value => Number.isFinite(value) && value > 0)) {
		return '尺寸必须大于 0'
	}
	if (cutWidth >= width) return '缺角宽度必须小于总宽度'
	if (cutHeight >= height) return '缺角高度必须小于总高度'
	return ''
}

export interface TrapezoidPreset {
	top: number
	bottom: number
	offset: number
}

// 切换到梯形时重置上底、下底和偏移，保留已输入的高度。
export function getTrapezoidPreset(shape: string): TrapezoidPreset | null {
	if (!isTrapezoid(shape)) return null
	return { top: 30, bottom: 50, offset: 10 } as TrapezoidPreset
}

export function isTrapezoid(shape: string): boolean {
	return shape === 'trap'
}
