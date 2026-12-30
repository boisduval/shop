import assert from 'node:assert/strict'
import test from 'node:test'
import { renderMap, layout, mapLabels, dragPosition, makeRoad, transformRoad, place, roadAt, roadTypes, formatDistance } from '../utils/outdoor.ts'

test('a reference point draws its own symbol and a plain name', () => {
	const road = makeRoad(0)
	const shop = { kind:'被勘验店铺',x:85,y:115,name:'店铺',distance:'' }
	const point = place([shop],{ kind:'参照点',name:'公交站',distance:'' },road)
	assert.ok(point)
	const markers = [shop,point]
	const labels = mapLabels(markers,road)
	assert.deepEqual(labels,[])
	const calls = []
	const ctx = new Proxy({measureText:()=>({width:70})}, { get: (o,key) => o[key] ?? ((...args) => calls.push([key,...args])) })
	renderMap(ctx,road,markers,labels,'',-1)
	assert.deepEqual(calls.filter(c => c[0] === 'fillText' && c[1] === point.name),[
		['fillText',point.name,point.x,point.y+24,36]
	])
	assert.ok(calls.some(c => c[0] === 'moveTo' && c[1] === 0 && c[2] === -9))
})

test('dragging across markers and the compass keeps callouts and allows new markers', () => {
	const road = makeRoad(0)
	const shop = { kind:'被勘验店铺',x:76,y:42,name:'店铺',distance:'' }
	for (const x of [40,65,76,87,120,200]) {
		const school = { kind:'学校',...dragPosition(x,42),name:'',distance:'',entranceDistance:'20.00' }
		const markers = [shop,school,{kind:'附近店铺',x:290,y:290,name:'邻店',distance:'30.00'}]
		const labels = mapLabels(markers,road)
		assert.equal(labels.length,2)
		assert.equal(school.x,x)
		for (const b of labels) {
			assert.ok(b.x >= b.w/2 && b.x <= 400-b.w/2 && b.y >= b.h/2 && b.y <= 400-b.h/2)
		}
		const added = place(markers,{ kind:'医院',name:'',distance:'' },road)
		assert.ok(added && markers.every(m => Math.hypot(m.x-added.x,m.y-added.y)>30))
	}
})

test('dragging past one edge keeps movement on the other axis', () => {
	assert.deepEqual(dragPosition(-20,110),{ x:16,y:110 })
	assert.deepEqual(dragPosition(-10,170),{ x:16,y:170 })
	assert.deepEqual(dragPosition(420,420),{ x:384,y:384 })
})

test('compass and coordinates stay at top left when a road crosses them', () => {
	const calls = []
	const ctx = new Proxy({measureText:()=>({width:70})}, { get: (o,key) => o[key] ?? ((...args) => calls.push([key,...args])) })
	const coords = '106.266000, 38.471300'
	renderMap(ctx,transformRoad(makeRoad(0),45,false,false),[],[],coords,-1)
	assert.deepEqual(calls.findLast(c => c[0] === 'translate'),['translate',76,42])
	const north = calls.findIndex(c => c[1] === '北')
	assert.ok(north > calls.findLastIndex(c => c[0] === 'stroke'))
	assert.ok(calls.slice(0,north).some(c => c[0] === 'arcTo'))
	assert.equal(calls.filter(c => c[1] === coords).length,1)
})

test('straight road starts vertical and spans the canvas after rotation', () => {
	const source = makeRoad(roadTypes.indexOf('直线道路'))
	assert.equal(source.length, 1)
	const vertical = transformRoad(source,0,false,false)
	const horizontal = transformRoad(source,90,false,false)
	for (const edge of [0,400]) {
		assert.equal(roadAt({x:200,y:edge},vertical),0)
		assert.equal(roadAt({x:edge,y:200},vertical),-1)
		assert.equal(roadAt({x:edge,y:200},horizontal),0)
	}
})

test('rotation and screen-axis flips preserve editable segments on all roads', () => {
	for (const type of roadTypes.keys()) {
		const source = makeRoad(type)
		source[0].name = '长安街'
		for (const degrees of [0,1,37,45,90,135,180,270,359]) {
			const rotated = transformRoad(source,degrees,false,false)
			const x = transformRoad(source,-degrees,true,false)
			const y = transformRoad(source,-degrees,false,true)
			rotated.forEach((segment,i) => {
				for (const key of ['from','to','label']) {
					const p = segment[key]
					assert.ok(Math.hypot(x[i][key].x-(400-p.x),x[i][key].y-p.y)<1e-8)
					assert.ok(Math.hypot(y[i][key].x-p.x,y[i][key].y-(400-p.y))<1e-8)
				}
			})
			for (const road of [rotated,x,y,transformRoad(source,degrees,true,true)]) {
				assert.equal(road[0].name,'长安街')
				road.forEach((s,i) => assert.equal(roadAt(s.label,road),i))
			}
		}
		assert.deepEqual(transformRoad(source,360,false,false),transformRoad(source,0,false,false))
	}
})

test('rotated crossroad reaches the corners and bent roads stay connected', () => {
	const cross = transformRoad(makeRoad(0),45,false,false)
	for (const x of [0,400]) for (const y of [0,400]) assert.ok(roadAt({x,y},cross)>=0)
	for (const type of [1,3,4]) {
		const road = transformRoad(makeRoad(type),73,true,false)
		for (let i=1;i<road.length;i++) assert.deepEqual(road[i-1].to,road[i].from)
	}
})

test('distances are nonnegative with two decimal places', () => {
	for (const [input, expected] of [['0','0.00'],['12','12.00'],['.5','0.50'],['001.09','1.09']]) {
		assert.equal(formatDistance(input), expected)
	}
	for (const input of ['', '.', '-1', '1.234', '1米', '1e3', '1..2']) assert.equal(formatDistance(input), null)
})

test('selection scales around the marker center and export keeps normal size', () => {
	const calls = []
	const ctx = new Proxy({}, { get: (_,key) => (...args) => calls.push([key,...args]) })
	const marker = { kind:'医院', x:123, y:234 }
	renderMap(ctx, [], [marker], [], '', 0)
	const i = calls.findIndex(([key]) => key === 'scale')
	assert.deepEqual(calls.slice(i-1,i+1), [['translate',123,234],['scale',1.2,1.2]])
	assert.deepEqual(calls.filter(([key]) => key === 'arc').map(call => call.slice(1,4)), [[0,0,19],[0,0,14]])
	assert.ok(calls.some(([key,x,y]) => key === 'lineTo' && x === 0 && y === 25))
	calls.length = 0
	renderMap(ctx, [], [marker], [], '', -1)
	assert.ok(!calls.some(([key]) => key === 'scale'))
	assert.equal(calls.filter(([key]) => key === 'arc').length, 1)
})

test('all roads have independently editable, hittable segments', () => {
	assert.equal(roadTypes.length, 6)
	for (const type of roadTypes.keys()) {
		const road = makeRoad(type)
		road.forEach((segment, i) => {
			assert.equal(roadAt(segment.label, road), i)
			segment.name = String(i)
		})
		assert.equal(new Set(road.map(s => s.name)).size, road.length)
		assert.ok(makeRoad(type).every(s => s.name === ''))
	}
})

test('mixed markers have distinct positions and unobstructed distance callouts', () => {
	for (const type of roadTypes.keys()) {
		const road = makeRoad(type)
		const markers = [{ kind:'被勘验店铺', x:85, y:115, name:'被勘验店铺', distance:'' }]
		for (const kind of ['附近店铺','医院','学校',...Array(5).fill('参照点')]) {
			const marker = place(markers, { kind, name:'附近便利店', distance:kind === '附近店铺' ? '70' : '' }, road)
			assert.ok(marker)
			markers.push(marker)
		}
		const labels = layout(markers, road)
		assert.equal(labels.length,1)
		assert.equal(labels[0].h,26)
		for (const b of labels) {
			assert.ok(b.x >= b.w/2 && b.x <= 400-b.w/2 && b.y >= b.h/2 && b.y <= 400-b.h/2)
			for (const m of markers) {
				assert.ok(Math.abs(m.x-b.x) >= b.w/2+15 || Math.abs(m.y-b.y) >= b.h/2+15)
			}
		}
		assert.equal(layout([...markers, markers[0]], road), null)
	}
})

test('the wide interval label stays near the inspected shop on the default road', () => {
	const road = transformRoad(makeRoad(0),0,false,false)
	const shop = { kind:'被勘验店铺',x:85,y:115,name:'被勘验店铺',distance:'' }
	assert.deepEqual(layout([shop],road),[])
	const neighbor = place([shop],{ kind:'附近店铺',x:0,y:0,name:'附近便利店',distance:'30.00' },road)
	assert.ok(neighbor)
	const [label] = layout([shop,neighbor],road)
	assert.ok(Math.abs(label.x-shop.x)<30)
	assert.ok(Math.abs(label.y-shop.y)-label.h/2<=44)
	assert.deepEqual(label,layout([shop,{...neighbor,x:310,y:310}],road)[0])
})

test('all marker names are plain text and only distances appear in callouts', () => {
	const markers = [
		{kind:'被勘验店铺',x:85,y:115,name:'主店',distance:'99.00'},
		{kind:'附近店铺',x:290,y:115,name:'邻店',distance:'30.00'},
		{kind:'医院',x:85,y:290,name:'',distance:''},
		{kind:'学校',x:290,y:290,name:'第一小学',distance:'',entranceDistance:'20.00'}
	]
	const calls = []
	const ctx = new Proxy({}, { get: (_,key) => (...args) => calls.push([key,...args]) })
	const road = makeRoad(0)
	const labels = layout(markers,road)
	renderMap(ctx,road,markers,labels,'未获取定位',-1)
	const text = calls.filter(c => c[0] === 'fillText')
	assert.equal(labels.length,2)
	for (const marker of markers) {
		const name = marker.name || marker.kind
		assert.deepEqual(text.filter(c => c[1] === name), [['fillText',name,marker.x,marker.y+24,12*name.length]])
	}
	const [shopLabel,schoolLabel] = labels
	assert.deepEqual(text.find(c => c[1] === '与周边最近零售点间距30.00米'),
		['fillText','与周边最近零售点间距30.00米',shopLabel.x,shopLabel.y,shopLabel.w-12])
	assert.ok(!text.some(c => c[1].includes('99.00')))
	assert.deepEqual(text.find(c => c[1] === '进出通道口距离被勘验店铺20.00米'),
		['fillText','进出通道口距离被勘验店铺20.00米',schoolLabel.x,schoolLabel.y,schoolLabel.w-12])
	assert.ok(!text.some(c => c[1] === '学校'))
	assert.ok(!text.some(c => !c[1] || c[1].includes('道路')))
})

test('removing a nearby shop clears only its interval and a new shop uses its own distance', () => {
	const road = makeRoad(0)
	const markers = [
		{kind:'被勘验店铺',x:85,y:115,name:'主店',distance:''},
		{kind:'学校',x:290,y:290,name:'小学',distance:'',entranceDistance:'20.00'}
	]
	function distances() {
		const text = []
		const ctx = new Proxy({}, { get: (_,key) => key === 'fillText' ? value => text.push(value) : () => {} })
		renderMap(ctx,road,markers,mapLabels(markers,road),'',-1)
		return text.filter(value => value.endsWith('米'))
	}
	const school = '进出通道口距离被勘验店铺20.00米'
	markers.push(place(markers,{kind:'附近店铺',name:'甲店',distance:'30.00'},road))
	assert.deepEqual(distances(),['与周边最近零售点间距30.00米',school])
	markers[2].distance = '35.00'
	assert.deepEqual(distances(),['与周边最近零售点间距35.00米',school])
	markers.splice(2,1)
	assert.equal(mapLabels(markers,road).length,1)
	assert.deepEqual(distances(),[school])
	markers.push(place(markers,{kind:'附近店铺',name:'乙店',distance:'12.50'},road))
	assert.deepEqual(distances(),['与周边最近零售点间距12.50米',school])
})
