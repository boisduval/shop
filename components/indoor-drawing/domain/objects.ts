export interface Door {
	x: number
	y: number
	angle: number
	width: number
	thickness: number
}

export interface Shelf {
	x: number
	y: number
	angle: number
	scale: number
}

// 在画布坐标系内摆放。首个货架靠右，后续货架沿用前一个的角度和缩放。
export function createNextShelf(maxX: number, minY: number, previous: Shelf | null): Shelf {
	if (previous == null) {
		return { x: maxX - 35.0, y: minY + 75.0, angle: 0.0, scale: 1.35 } as Shelf
	}

	const angle = previous.angle
	const width = (19.0 * Math.abs(Math.cos(angle)) + 26.0 * Math.abs(Math.sin(angle))) * previous.scale
	return {
		x: previous.x + width + 12.0,
		y: previous.y,
		angle: angle,
		scale: previous.scale
	} as Shelf
}
