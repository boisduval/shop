type Point = { x: number, y: number }
export type Marker = Point & { kind: string, name: string, distance: string, entranceDistance?: string }

export function formatDistance(input: string): string | null {
	const value = input.trim()
	if (!/^(?:\d+\.?\d{0,2}|\.\d{1,2})$/.test(value)) return null
	const parts = value.split('.')
	const meters = parts[0].replace(/^0+/, '') || '0'
	return meters + '.' + ((parts[1] || '') + '00').slice(0,2)
}
type Segment = { from: Point, to: Point, label: Point, name: string, junction?: Point }
const asphalt = '#50657e'
export const roadTypes = ['十字路口', '阶梯弯', 'T 路口', 'L 形弯', '斜向分叉', '直线道路']

function line(x: number, y: number, endX: number, endY: number, cx: number, cy: number, name: string = ''): Segment {
	return { from: { x, y }, to: { x: endX, y: endY }, label: { x: cx, y: cy }, name }
}

export function makeRoad(type: number): Segment[] {
	switch (type) {
		case 1: return [
			line(310,-20,310,200,310,90),
			line(310,200,95,200,202,200),
			line(95,200,95,420,95,310)
		]
		case 2: return [{ ...line(-20,180,420,180,85,180), junction:{x:200,y:180} }, line(200,180,200,420,200,310)]
		case 3: return [line(130,-20,130,300,130,152), line(130,300,420,300,275,300)]
		case 4: return [line(180,-20,180,200,180,90), line(180,200,420,390,290,287)]
		case 5: return [line(200,-20,200,420,200,200)]
		default: return [{ ...line(200,-20,200,420,200,85), junction:{x:200,y:200} }, line(-20,200,420,200,85,200)]
	}
}

// Always derive geometry from the template to avoid accumulating rounding errors.
export function transformRoad(source: Segment[], degrees: number, flipX: boolean, flipY: boolean): Segment[] {
	const radians = (degrees % 360)*Math.PI/180
	const cos = Math.cos(radians)
	const sin = Math.sin(radians)
	function project(p: Point): Point {
		const x = (p.x-200)*(flipX ? -1 : 1)
		const y = (p.y-200)*(flipY ? -1 : 1)
		return { x:200+x*cos-y*sin, y:200+x*sin+y*cos }
	}
	// Extend only open ends beyond the canvas diagonal, leaving bends connected.
	function endpoint(p: Point, other: Point): Point {
		if (p.x>=0 && p.x<=400 && p.y>=0 && p.y<=400) return project(p)
		const factor = 150/Math.hypot(p.x-other.x,p.y-other.y)
		return project({x:p.x+(p.x-other.x)*factor,y:p.y+(p.y-other.y)*factor})
	}
	return source.map(s => ({
		from:endpoint(s.from,s.to), to:endpoint(s.to,s.from),
		label:project(s.label), name:s.name,
		junction:s.junction ? project(s.junction) : undefined
	}))
}

function distance(p: Point, s: Segment) {
	const dx = s.to.x - s.from.x
	const dy = s.to.y - s.from.y
	const t = Math.max(0, Math.min(1, ((p.x-s.from.x)*dx + (p.y-s.from.y)*dy)/(dx*dx + dy*dy)))
	return Math.hypot(p.x-s.from.x-t*dx, p.y-s.from.y-t*dy)
}

export function roadAt(p: Point, road: Segment[]) {
	let best = 34
	let index = -1
	road.forEach((s,i) => {
		const d = distance(p,s)
		if (d < best) {
			best = d
			index = i
		}
	})
	return index
}

type Box = Point & { w: number, h: number }
export function containsPoint(box: Box, point: Point): boolean {
	return Math.abs(point.x-box.x) <= box.w/2 && Math.abs(point.y-box.y) <= box.h/2
}

function overlaps(a: Box, b: Box) {
	return Math.abs(a.x-b.x)*2 < a.w+b.w+4 && Math.abs(a.y-b.y)*2 < a.h+b.h+4
}

// Project the box onto the road normal and also check the two endpoint bounds.
function roadClearance(b: Box, s: Segment) {
	const dx = s.to.x-s.from.x
	const dy = s.to.y-s.from.y
	const normal = Math.abs((b.x-s.from.x)*dy-(b.y-s.from.y)*dx)
	const extent = (Math.abs(dy)*b.w+Math.abs(dx)*b.h)/2
	return Math.max(
		(normal-extent)/Math.hypot(dx,dy),
		Math.abs(b.x-(s.from.x+s.to.x)/2)-(b.w+Math.abs(dx))/2,
		Math.abs(b.y-(s.from.y+s.to.y)/2)-(b.h+Math.abs(dy))/2
	)-38
}

const compass = { x:76,y:42,w:140,h:72 }

export function nearbyDistance(markers: Marker[]): string {
	return markers.find(m => m.kind == '附近店铺')?.distance ?? ''
}

function intervalText(m: Marker, interval: string) {
	if (m.kind == '学校' && m.entranceDistance) return '进出通道口距离被勘验店铺'+m.entranceDistance+'米'
	return m.kind == '被勘验店铺' && interval ? '与周边最近零售点间距'+interval+'米' : ''
}

function calloutMarkers(markers: Marker[], interval: string) {
	const inspected = markers.filter(m => m.kind == '被勘验店铺' && !!interval)
	return inspected.concat(markers.filter(m => m.kind == '学校' && !!m.entranceDistance))
}

function pointerAnchor(label: Box, marker: Point): Point {
	if (marker.y == label.y) {
		return { x:label.x+Math.sign(marker.x-label.x)*label.w/2, y:label.y }
	}
	return {
		x:Math.max(label.x-label.w/2+13,Math.min(label.x+label.w/2-13,marker.x)),
		y:label.y+Math.sign(marker.y-label.y)*label.h/2
	}
}

export function dragPosition(x: number, y: number): Point {
	return { x:Math.max(16,Math.min(384,Math.round(x))), y:Math.max(16,Math.min(384,Math.round(y))) }
}

export function markerNameBox(m: Marker, focused: boolean): Box {
	const w = Math.min(200,12*(m.name || m.kind).length)
	const x = Math.max(w/2+3,Math.min(397-w/2,m.x))
	const y = m.y+(m.y>359 ? -1 : 1)*(focused ? 34 : 24)
	return { x,y,w,h:14 }
}

function markerBox(m: Marker): Box {
	const name = markerNameBox(m,true)
	const left = Math.min(m.x-15,name.x-name.w/2)
	const right = Math.max(m.x+15,name.x+name.w/2)
	const top = Math.min(m.y-15,name.y-name.h/2)
	const bottom = Math.max(m.y+15,name.y+name.h/2)
	return { x:(left+right)/2,y:(top+bottom)/2,w:right-left,h:bottom-top }
}

// Manual positions always win. Automatic placement still prefers a clear layout.
export function layout(markers: Marker[], road: Segment[], allowOverlap = false, shopDistance = nearbyDistance(markers)) {
	const occupied: Box[] = [compass]
	const labels: Box[] = []
	for (const m of markers) {
		const box = markerBox(m)
		if (!allowOverlap && occupied.some(b => overlaps(b,box))) return null
		occupied.push(box)
	}
	for (const m of calloutMarkers(markers,shopDistance)) {
		const interval = intervalText(m,shopDistance)
		const maxWidth = m.kind == '学校' ? 250 : 200
		const w = Math.min(maxWidth,Math.max(64,12+11*interval.length))
		const h = 26
		let chosen: Box | null = null
		let score = Infinity
		for (const gap of [20,30,44]) {
			const vertical = h/2+gap
			for (const dy of [-vertical,vertical,0]) {
				const horizontal = w/2+gap
				const offsets = dy == 0 ? [horizontal,-horizontal] : [0,w/2-14,14-w/2,horizontal,-horizontal]
				for (const dx of offsets) {
					const x = Math.max(w/2+3,Math.min(397-w/2,m.x+dx))
					const b = { x,y:m.y+dy,w,h }
					if (b.y<21 || b.y>379 || (dy == 0 && Math.abs(x-m.x)<horizontal)) continue
					let collisions = 0
					for (const o of occupied) {
						if (overlaps(b,o)) collisions++
					}
					if (collisions && !allowOverlap) continue
					const anchor = pointerAnchor(b,m)
					const leader = line(m.x,m.y,anchor.x,anchor.y,0,0,'')
					const crosses = markers.some(other => other !== m && distance(other,leader)<17)
					if (crosses && !allowOverlap) continue
					const onRoad = road.some(s => roadClearance(b,s)<0)
					const cost = Math.hypot(anchor.x-m.x,anchor.y-m.y) + (onRoad ? 6 : 0)
						+ collisions*1000 + (crosses ? 200 : 0)
					if (cost < score) {
						score = cost
						chosen = b
					}
				}
			}
		}
		if (!chosen) return null
		labels.push(chosen)
		occupied.push(chosen)
	}
	return labels
}

export function mapLabels(markers: Marker[], road: Segment[]) {
	return layout(markers,road,true)!
}

export function place(markers: Marker[], marker: Marker, road: Segment[]) {
	// Reserve the inspected shop's callout before choosing the nearby shop's position.
	const shopDistance = marker.kind == '附近店铺' ? marker.distance : nearbyDistance(markers)
	const existing = layout(markers,road,false,shopDistance)
	const occupied = [compass,...markers.map(markerBox),...(existing ?? layout(markers,road,true,shopDistance)!)]
	const inspected = markers.find(item => item.kind == '被勘验店铺')
	const inspectedLabel = marker.kind == '附近店铺' && shopDistance && inspected ? existing?.[0] : null
	const initialAnchor = inspectedLabel && inspected ? pointerAnchor(inspectedLabel,inspected) : null
	let fallback: Marker | null = null
	for (const allowRoad of [false,true]) {
		for (const y of [130,270,90,310,50,350,170,230,20,380]) {
			for (const x of [270,130,310,90,350,50,170,230,200,20,380]) {
				if (!allowRoad && road.some(s => distance({x,y},s)<52)) continue
				const candidate = { ...marker,x,y }
				if (!existing) {
					const box = markerBox(candidate)
					if (occupied.some(o => overlaps(o,box))) continue
					return candidate
				}
				const labels = layout([...markers,candidate],road)
				if (!labels) continue
				if (inspected && initialAnchor) {
					const anchor = pointerAnchor(labels[0],inspected)
					const originalGap = Math.hypot(initialAnchor.x-inspected.x,initialAnchor.y-inspected.y)
					if (Math.hypot(anchor.x-inspected.x,anchor.y-inspected.y) > originalGap+1) {
						if (!fallback) fallback = candidate
						continue
					}
				}
				return candidate
			}
		}
	}
	return fallback
}

export function renderMap(ctx: CanvasRenderingContext2D, road: Segment[], markers: Marker[], labels: Box[], location: string, selected: number) {
	ctx.save()
	ctx.fillStyle = '#eff5fb'
	ctx.fillRect(0,0,400,400)
	ctx.fillStyle = '#d5e1ef'
	for (let y=10;y<400;y+=20) {
		for (let x=10;x<400;x+=20) ctx.fillRect(x,y,1.5,1.5)
	}
	ctx.textBaseline = 'middle'
	ctx.textAlign = 'center'
	function stroke(s: Segment) {
		ctx.beginPath()
		ctx.moveTo(s.from.x,s.from.y)
		ctx.lineTo(s.to.x,s.to.y)
		ctx.stroke()
	}
	ctx.lineCap = 'round'
	for (const width of [76,66]) {
		ctx.lineWidth = width
		ctx.strokeStyle = width == 76 ? '#fff' : asphalt
		road.forEach(stroke)
	}
	ctx.lineCap = 'butt'
	ctx.strokeStyle = '#d2e0ef'
	ctx.lineWidth = 2
	ctx.setLineDash([13,12])
	road.forEach(stroke)
	ctx.setLineDash([])
	ctx.fillStyle = asphalt
	// Leave a gap in the dashed lines at the crossroad and T junction.
	for (const s of road) {
		const angle = Math.atan2(s.to.y-s.from.y,s.to.x-s.from.x)
		if (s.junction) {
			ctx.save()
			ctx.translate(s.junction.x,s.junction.y)
			ctx.rotate(angle)
			ctx.fillRect(-33,-33,66,66)
			ctx.restore()
		}
		if (!s.name) continue
		ctx.save()
		ctx.translate(s.label.x,s.label.y)
		ctx.fillStyle = asphalt
		const ux = Math.abs(Math.cos(angle))
		const uy = Math.abs(Math.sin(angle))
		const roomX = (Math.min(s.label.x,400-s.label.x)-13*uy)/Math.max(ux,0.001)
		const roomY = (Math.min(s.label.y,400-s.label.y)-13*ux)/Math.max(uy,0.001)
		const limit = Math.min(144,2*Math.min(roomX,roomY)-6)
		// Rotate text separately from geometry to keep the reading direction upright.
		const upright = angle > Math.PI/2 ? angle-Math.PI : angle < -Math.PI/2 ? angle+Math.PI : angle
		if (uy > ux) {
			ctx.rotate(upright > 0 ? upright-Math.PI/2 : upright+Math.PI/2)
			const step = Math.min(22,limit/s.name.length)
			const height = step*s.name.length+6
			ctx.fillRect(-13,-height/2,26,height)
			ctx.font = 'bold '+Math.min(17,step)+'px sans-serif'
			ctx.fillStyle = '#fff'
			for (let i=0;i<s.name.length;i++) ctx.fillText(s.name[i],0,(i-(s.name.length-1)/2)*step)
		} else {
			ctx.rotate(upright)
			ctx.font = 'bold 17px sans-serif'
			const w = Math.min(limit+6,ctx.measureText(s.name).width+16)
			ctx.fillRect(-w/2,-13,w,26)
			ctx.fillStyle = '#fff'
			ctx.fillText(s.name,0,0,limit-4)
		}
		ctx.restore()
	}

	ctx.save()
	ctx.translate(compass.x,compass.y)
	// Keep the fixed compass readable when a road crosses the top-left corner.
	if (road.some(s => roadClearance(compass,s) <= 0)) {
		ctx.fillStyle = 'rgba(239,245,251,0.96)'
		ctx.beginPath()
		ctx.moveTo(-60,-36)
		ctx.arcTo(70,-36,70,36,10)
		ctx.arcTo(70,36,-70,36,10)
		ctx.arcTo(-70,36,-70,-36,10)
		ctx.arcTo(-70,-36,70,-36,10)
		ctx.fill()
	}
	ctx.fillStyle = '#334e70'
	ctx.font = 'bold 13px sans-serif'
	ctx.fillText('北',0,-25)
	ctx.beginPath()
	ctx.moveTo(0,-16)
	ctx.lineTo(-10,10)
	ctx.lineTo(0,4)
	ctx.fill()
	ctx.fillStyle = '#5285ed'
	ctx.beginPath()
	ctx.moveTo(0,-16)
	ctx.lineTo(10,10)
	ctx.lineTo(0,4)
	ctx.fill()
	ctx.fillStyle = '#465e79'
	ctx.font = '11px sans-serif'
	ctx.fillText(location,0,24,132)
	ctx.restore()

	function fillBubble() {
		ctx.save()
		ctx.shadowColor = 'rgba(28,54,87,0.32)'
		ctx.shadowBlur = 12
		ctx.shadowOffsetY = 5
		ctx.fillStyle = '#fff'
		ctx.closePath()
		ctx.fill()
		ctx.restore()
	}

	ctx.font = '11px sans-serif'
	ctx.fillStyle = '#526782'
	let index = 0
	const shopDistance = nearbyDistance(markers)
	for (const m of calloutMarkers(markers,shopDistance)) {
		const b = labels[index++]
		if (!b) continue
		// Draw the pointer on the bottom edge in local coordinates.
		const dx = m.x-b.x
		const dy = m.y-b.y
		const side = dy == 0
		const w = (side ? b.h : b.w)/2
		const h = (side ? b.w : b.h)/2
		const offset = side ? 0 : dx*Math.sign(dy)
		const base = Math.max(13-w,Math.min(w-13,offset))
		const gap = (side ? Math.abs(dx) : Math.abs(dy))-h
		const length = Math.hypot(offset-base,gap)
		// Keep the pointer short even when the label has to sit farther away.
		const tail = length > 13 ? Math.min(8,length-13)/length : 0
		ctx.save()
		ctx.translate(b.x,b.y)
		ctx.rotate(side ? -Math.sign(dx)*Math.PI/2 : dy < 0 ? Math.PI : 0)
		ctx.beginPath()
		ctx.moveTo(-w+7,-h)
		ctx.arcTo(w,-h,w,h,7)
		ctx.arcTo(w,h,-w,h,7)
		ctx.lineTo(base+6,h)
		ctx.lineTo(base+(offset-base)*tail,h+gap*tail)
		ctx.lineTo(base-6,h)
		ctx.arcTo(-w,h,-w,-h,7)
		ctx.arcTo(-w,-h,w,-h,7)
		fillBubble()
		ctx.restore()
		ctx.fillText(intervalText(m,shopDistance),b.x,b.y,b.w-12)
	}
	function drawMarker(m: Marker, focused: boolean) {
		ctx.save()
		ctx.translate(m.x,m.y)
		const hospital = m.kind == '医院'
		const school = m.kind == '学校'
		const nearby = m.kind == '附近店铺'
		const reference = m.kind == '参照点'
		const radius = hospital || school || reference ? 14 : 10
		if (focused) {
			ctx.scale(1.2,1.2)
			const bubbleRadius = radius+5
			ctx.beginPath()
			ctx.arc(0,0,bubbleRadius,Math.PI*0.62,Math.PI*2.38)
			ctx.lineTo(0,bubbleRadius+6)
			fillBubble()
		}
		ctx.beginPath()
		ctx.arc(0,0,radius,0,Math.PI*2)
		const referenceColor = '#7c3fbd'
		ctx.fillStyle = hospital ? '#e8443f' : school ? '#2f86dd' : reference ? referenceColor : nearby ? '#fff' : '#f97316'
		ctx.fill()
		ctx.strokeStyle = nearby ? '#16a34a' : '#fff'
		ctx.lineWidth = nearby ? 3 : 2
		ctx.stroke()
		ctx.fillStyle = '#fff'
		if (hospital) {
			ctx.fillRect(-2,-8,4,16)
			ctx.fillRect(-8,-2,16,4)
		}
		if (school) {
			ctx.beginPath()
			ctx.moveTo(-10,-3)
			ctx.lineTo(0,-8)
			ctx.lineTo(10,-3)
			ctx.lineTo(0,2)
			ctx.fill()
			ctx.fillRect(-5,3,10,4)
			ctx.fillRect(8,-3,1,9)
		}
		if (reference) {
			ctx.beginPath()
			ctx.moveTo(0,-9)
			ctx.lineTo(9,0)
			ctx.lineTo(0,9)
			ctx.lineTo(-9,0)
			ctx.fill()
			ctx.beginPath()
			ctx.arc(0,0,3,0,Math.PI*2)
			ctx.fillStyle = referenceColor
			ctx.fill()
		}
		ctx.restore()
		const name = markerNameBox(m,focused)
		ctx.font = 'bold 12px sans-serif'
		ctx.fillStyle = '#1f2733'
		ctx.fillText(m.name || m.kind,name.x,name.y,name.w)
	}
	markers.forEach((m,i) => {
		if (i != selected) drawMarker(m,false)
	})
	if (selected >= 0) drawMarker(markers[selected],true)
	ctx.restore()
}
