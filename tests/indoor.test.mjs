import assert from 'node:assert/strict'
import test from 'node:test'
import { getTrapezoidPreset, isTrapezoid } from '../utils/indoor/shapes.ts'
import { createNextShelf } from '../utils/indoor/shelves.ts'

test('三种梯形沿用原上底、下底和偏移，切换时不重置高度', () => {
	for (const [shape, top, bottom, offset] of [
		['trap', 30, 50, 10],
		['rightTrap', 30, 50, 0],
		['invTrap', 50, 30, -10]
	]) {
		assert.equal(isTrapezoid(shape), true)
		assert.deepEqual(getTrapezoidPreset(shape), { top, bottom, offset })
	}
})

test('矩形、自由绘图和未知类型不套用梯形参数', () => {
	for (const shape of ['rect', 'free', 'unknown']) {
		assert.equal(isTrapezoid(shape), false)
		assert.equal(getTrapezoidPreset(shape), null)
	}
})

test('首个货架按房间边界摆放', () => {
	assert.deepEqual(createNextShelf(300, 20, null), { x: 265, y: 95, angle: 0, scale: 1.35 })
})

test('后续货架沿用旋转和缩放，水平间距为旋转后的宽度加 12', () => {
	for (const [angle, width] of [[0, 19], [Math.PI / 2, 26], [-Math.PI / 4, 45 / Math.sqrt(2)]]) {
		const previous = Object.freeze({ x: 60, y: 80, angle, scale: 2 })
		const next = createNextShelf(300, 20, previous)
		assert.ok(Math.abs(next.x - (60 + width * 2 + 12)) < 1e-9)
		assert.equal(next.y, 80)
		assert.equal(next.angle, angle)
		assert.equal(next.scale, 2)
	}
})
