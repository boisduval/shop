export interface TrapezoidPreset {
	top: number
	bottom: number
	offset: number
}

// 切换梯形只重置上底、下底和偏移，保留已输入的高度。
export function getTrapezoidPreset(shape: string): TrapezoidPreset | null {
	switch (shape) {
		case 'trap':
			return { top: 30, bottom: 50, offset: 10 } as TrapezoidPreset
		case 'rightTrap':
			return { top: 30, bottom: 50, offset: 0 } as TrapezoidPreset
		case 'invTrap':
			return { top: 50, bottom: 30, offset: -10 } as TrapezoidPreset
		default:
			return null
	}
}

export function isTrapezoid(shape: string): boolean {
	return getTrapezoidPreset(shape) != null
}
