type Point = { x: number, y: number }
export type Marker = Point & { kind: string, name: string, distance: string }

export function formatDistance(input: string): string | null {
	const value = input.trim()
	if (!/^(?:\d+\.?\d{0,2}|\.\d{1,2})$/.test(value)) return null
	const parts = value.split('.')
	const meters = parts[0].replace(/^0+/, '') || '0'
	return meters + '.' + ((parts[1] || '') + '00').slice(0,2)
}
type Segment = { from: Point, to: Point, label: Point, name: string, junction?: Point }
const asphalt = '#50657e'
export const roadTypes = ['十字路口', '阶梯弯', 'T 路口', 'L 形弯', '斜向分叉']

function line(x: number, y: number, endX: number, endY: number, cx: number, cy: number, name: string): Segment {
	return { from: { x, y }, to: { x: endX, y: endY }, label: { x: cx, y: cy }, name }
}

export function makeRoad(type: number): Segment[] {
	switch (type) {
		case 1: return [
			line(310,-20,310,200,310,90,'上段'),
			line(310,200,95,200,202,200,'中段'),
			line(95,200,95,420,95,310,'下段')
		]
		case 2: return [{ ...line(-20,180,420,180,85,180,'横向道路'), junction:{x:200,y:180} }, line(200,180,200,420,200,310,'纵向道路')]
		case 3: return [line(130,-20,130,300,130,152,'纵向道路'), line(130,300,420,300,275,300,'横向道路')]
		case 4: return [line(180,-20,180,200,180,90,'纵向道路'), line(180,200,420,390,290,287,'斜向道路')]
		default: return [{ ...line(200,-20,200,420,200,85,'纵向道路'), junction:{x:200,y:200} }, line(-20,200,420,200,85,200,'横向道路')]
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

// First clear corner wins: top left, top right, bottom left, bottom right.
const corners = [
	{ x:76,y:42,w:140,h:72 }, { x:324,y:42,w:140,h:72 },
	{ x:76,y:358,w:140,h:72 }, { x:324,y:358,w:140,h:72 }
]

export function compassCorner(road: Segment[], markers: Marker[], labels: Box[]) {
	let best = corners[0]
	let score = Infinity
	for (const box of corners) {
		let cost = 0
		for (const m of markers) {
			if (overlaps(box,{x:m.x,y:m.y,w:46,h:58})) cost += 1000
		}
		for (const label of labels) if (overlaps(box,label)) cost += 1000
		for (const s of road) {
			const clearance = roadClearance(box,s)
			if (clearance < 4) cost += 100+4-clearance
			if (overlaps(box,{x:s.label.x,y:s.label.y,w:28,h:28})) cost += 200
		}
		if (cost == 0) return box
		if (cost < score-0.001) {
			best = box
			score = cost
		}
	}
	return best
}

// Reserve space for every icon before placing callouts. Prefer short leaders on open ground.
export function layout(markers: Marker[], road: Segment[]) {
	const occupied: Box[] = []
	const labels: Box[] = []
	for (const m of markers) {
		const box = { x:m.x,y:m.y,w:30,h:30 }
		if (occupied.some(b => overlaps(b,box))) return null
		occupied.push(box)
	}
	const compass = compassCorner(road,markers,[])
	for (const m of markers) {
		if (m.kind != '附近店铺' && m.kind != '被勘验店铺') continue
		const w = Math.min(132, Math.max(64, 12 + 12*Math.max(m.name.length,m.distance.length+1)))
		let chosen: Box | null = null
		let score = Infinity
		for (const dy of [-40,40,0,-60,60]) {
			for (const dx of [0,w/2+23,-w/2-23, w/2-14,14-w/2]) {
				const b = { x:m.x+dx,y:m.y+dy,w,h:m.kind == '被勘验店铺' ? 26 : 36 }
				if (b.x<w/2+3 || b.x>397-w/2 || b.y<21 || b.y>379 || occupied.some(o => overlaps(b,o))) continue
				const leader = line(m.x,m.y,b.x,b.y,0,0,'')
				if (markers.some(other => other !== m && distance(other,leader)<17)) continue
				const onRoad = road.some(s => roadClearance(b,s)<0)
				const cost = Math.hypot(dx,dy) + (onRoad ? 150 : 0) + (overlaps(b,compass) ? 300 : 0)
				if (cost < score) {
					score = cost
					chosen = b
				}
			}
		}
		if (!chosen) return null
		labels.push(chosen)
		occupied.push(chosen)
	}
	return labels
}

export function place(markers: Marker[], marker: Marker, road: Segment[]) {
	for (const allowRoad of [false,true]) {
		for (const y of [130,270,90,310,50,350,170,230,20,380]) {
			for (const x of [270,130,310,90,350,50,170,230,200,20,380]) {
				if (!allowRoad && road.some(s => distance({x,y},s)<52)) continue
				const candidate = { ...marker,x,y }
				if (layout([...markers,candidate],road)) return candidate
			}
		}
	}
	return null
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

	const corner = compassCorner(road,markers,labels)
	ctx.save()
	ctx.translate(corner.x,corner.y)
	// A diagonal crossroad can pass through all four corners.
	if (road.some(s => roadClearance(corner,s) <= 0)) {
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

	let index = 0
	for (const m of markers) {
		if (m.kind != '附近店铺' && m.kind != '被勘验店铺') continue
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
		const tail = 1-13/length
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
		ctx.font = 'bold 12px sans-serif'
		ctx.fillStyle = '#1f2733'
		ctx.fillText(m.name,b.x,m.kind == '被勘验店铺' ? b.y : b.y-7,b.w-12)
		if (m.kind == '被勘验店铺') continue
		ctx.font = '11px sans-serif'
		ctx.fillStyle = '#526782'
		ctx.fillText(m.distance+'米',b.x,b.y+8,b.w-12)
	}
	function drawMarker(m: Marker, focused: boolean) {
		ctx.save()
		ctx.translate(m.x,m.y)
		const hospital = m.kind == '医院'
		const school = m.kind == '学校'
		const nearby = m.kind == '附近店铺'
		const radius = hospital || school ? 14 : 10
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
		ctx.fillStyle = hospital ? '#e8443f' : school ? '#2f86dd' : nearby ? '#fff' : '#f97316'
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
		ctx.restore()
	}
	markers.forEach((m,i) => {
		if (i != selected) drawMarker(m,false)
	})
	if (selected >= 0) drawMarker(markers[selected],true)
	ctx.restore()
}
