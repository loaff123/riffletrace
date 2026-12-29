import {at,solve} from './engine.mjs'
import {bench,shoal,flume,high} from './examples.mjs'

const $ = id=>document.getElementById(id)
const examples = {bench,shoal,flume,high}
let report, selected, key, zh=false, full=false, dirty=false
const t=(en,cn)=>zh?cn:en
const fmt=(x,digits=5)=>Math.abs(x)>=1e6||x!==0&&Math.abs(x)<1e-4?
  x.toExponential(3):String(+x.toFixed(digits))
const circle=(x,y,r,fill,stroke)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2.3"/>`
const line=(x,y,X,Y,color='#dce7eb',options='')=>
  `<line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="${color}" ${options}/>`
const label=(x,y,s,anchor='middle')=>
  `<text class="tick" x="${x}" y="${y}" text-anchor="${anchor}">${s}</text>`
const linear=(a,b,u,v)=>x=>u+(v-u)*(x-a)/(b-a)

// Separate scales keep shallow channels visible. Include all calculated
// events among curve vertices, even where display sampling is sparse.
function frame(id,x0,x1,y0,y1,xTitle,yTitle) {
  const svg=$(id), w=Math.max(260,Math.round(svg.getBoundingClientRect().width))
  const h=id==='section'?188:228, small=w<420
  svg.setAttribute('viewBox',`0 0 ${w} ${h}`)
  svg.setAttribute('aria-label',yTitle+' / '+xTitle)
  const left=65,right=w-29,top=23,bottom=h-42
  const X=linear(x0,x1,left,right),Y=linear(y0,y1,bottom,top)
  let content=label(0,12,yTitle,'start')+label((left+right)/2,h-3,xTitle)
  function ticks(lo,hi,n) {
    const target=(hi-lo)/n
    const power=10**Math.floor(Math.log10(target))
    const step=[1,2,2.5,5,10].find(x=>x*power>=target)*power
    const values=[]
    for(let j=0;j<=n;j++) {
      const v=(Math.ceil(lo/step)+j)*step
      if(v<=hi+step*1e-10) values.push(+v.toPrecision(10))
    }
    return values
  }
  const tick=v=>v!==0&&(Math.abs(v)<.0001||Math.abs(v)>=1e6)?
    v.toExponential(2):String(+v.toPrecision(6))
  for(const y of ticks(y0,y1,5))
    content+=line(left,Y(y),right,Y(y))+label(left-7,Y(y)+4,tick(y),'end')
  for(const x of ticks(x0,x1,small?3:6))
    content+=line(X(x),top,X(x),bottom)+label(X(x),bottom+17,tick(x))
  content+=line(left,top,left,bottom,'#9bacb7')+line(left,bottom,right,bottom,'#9bacb7')
  return {svg,left,right,top,bottom,X,Y,content}
}
function section() {
  const {points}=report.input, end=points.at(-1)[0], high=Math.max(...points.map(p=>p[1]))
  const {svg,left,right,top,bottom,X,Y,content}=frame('section',0,end,0,high,
    t('Station · m','横距 · m'),t('Elevation · m','高程 · m'))
  const bed=points.map(([x,z])=>X(x)+','+Y(z)).join(' ')
  const y=Y(selected)
  svg.innerHTML=`<defs>
    <pattern id="earth" width="7" height="7" patternUnits="userSpaceOnUse">
      <rect width="7" height="7" fill="#f0e7d8"/>
      <path d="M0 7L7 0" stroke="#ddcdb1"/>
    </pattern>
    <linearGradient id="water" x2="0" y2="1">
      <stop stop-color="#7be4e8"/><stop offset="1" stop-color="#0a98b7"/>
    </linearGradient>
    <clipPath id="channel"><polygon points="${left},${top} ${bed} ${right},${top}"/></clipPath>
  </defs>${content}
  <polygon points="${left},${bottom} ${bed} ${right},${bottom}" fill="url(#earth)"/>
  <g clip-path="url(#channel)">
    <rect x="${left}" y="${y}" width="${right-left}" height="${bottom-y}" fill="url(#water)"/>
    ${line(left,y,right,y,'#00668a','stroke-width="3"')}
  </g>
  <polyline points="${bed}" fill="none" stroke="#253e48" stroke-width="2.5" stroke-linejoin="round"/>
  ${line(left,y,right,y,'#a1370a','stroke-dasharray="4 3" stroke-width="1.6"')}
  ${circle(left,y,4,'#b6440c','white')}`
}

function curve() {
  const {turns,alternates,input,limit}=report
  const E=h=>at(input,h).energy
  const depths=[...turns.map(x=>x.h),...alternates,...report.best,selected]
  let lo=Math.min(...depths),hi=Math.max(...depths)
  const margin=Math.max((hi-lo)*.18,.15*lo)
  lo=full?0:Math.max(0,lo-margin)
  hi=full?limit:Math.min(limit,hi+margin)
  const hs=[...depths,...input.points.map(p=>p[1]),lo,hi].filter(h=>h>=lo&&h<=hi)
  const floor=Math.min(...depths.map(E))
  const span=Math.max(...depths.map(E))-floor
  const range=Math.max(span*1.5,.035*floor,1e-9)
  const low=Math.max(0,floor-range*.15),high=floor+range
  const {svg,left,right,top,bottom,X,Y,content}=frame('curve',lo,hi,low,high,
    t('Depth · m','水深 · m'),t('Energy · m','比能 · m'))
  for(let i=1;i<320;i++) hs.push(lo+(hi-lo)*(i/320))
  const points=hs.sort((a,b)=>a-b).map(h=>X(h)+','+Math.max(-300,Y(E(h)??Infinity))).join(' ')
  const within=input.energy>=low&&input.energy<=high
  const target=within?line(left,Y(input.energy),right,Y(input.energy),'#8a51a1','stroke-width="2" stroke-dasharray="6 4"'):''
  const events=turns.map(({h,energy})=>circle(X(h),Y(energy),4,'#00676e','white')).join('')
  const hits=alternates.map(h=>circle(X(h),Y(input.energy),4.6,'white','#74438c')).join('')
  svg.innerHTML=content+`<defs><clipPath id="plot"><rect x="${left}" y="${top}" width="${right-left}" height="${bottom-top}"/></clipPath></defs>
    <g clip-path="url(#plot)">
      ${target}
      <polyline points="${points}" fill="none" stroke="#00676e" stroke-width="2.8" stroke-linejoin="round"/>
      ${line(X(selected),Y(E(selected)),X(selected),bottom,'#a1370a','stroke-dasharray="3 3"')}
    </g>${events}${hits}${circle(X(selected),Y(E(selected)),6.5,'#b6440c','white')}`
  $('target').textContent=t('Target ','目标 ')+input.energy+' m'
  $('window').textContent=t('Energy clipped to detail. ','纵轴仅显示局部。')+
    (within?t('Tap the plot to inspect.','点按曲线查看水位。'):t('Target outside view.','目标超出视图。'))
  svg.onclick=e=>{
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())
    const choose=linear(left,right,lo,hi)
    const snap=depths.slice(0,-1).sort((a,b)=>Math.abs(X(a)-pt.x)-Math.abs(X(b)-pt.x))[0]
    const h=Math.abs(X(snap)-pt.x)<8?snap:Math.max(lo,Math.min(hi,choose(pt.x)))
    if(h>=1e-12) inspect(h)
  }
}
function inspect(h) {
  selected=h
  const {energy,area,width}=at(report.input,h)
  $('level').max=report.limit
  $('level').value=String(h)
  const {points,q}=report.input
  let jump=0
  if(h<report.limit) for(let i=1;i<points.length;i++) {
    if(points[i][1]===h && points[i-1][1]===h)
      jump+=(Math.round(points[i][0]*1000)-Math.round(points[i-1][0]*1000))/1000
  }
  const fr=w=>fmt(q*Math.sqrt(w/(9.81*area**3)),6)
  $('diagnostic').textContent=jump?
    t('Fr below / above bench · ','滩面下方 / 上方的 Fr · ')+fr(width)+' / '+fr(width+jump):
    t('Surface width · ','水面宽度 · ')+fmt(width)+' m    ·    Fr '+fr(width)
  $('h').textContent=fmt(h,8)
  $('area').textContent=fmt(area)
  $('v').textContent=fmt(report.input.q/area)
  $('e').textContent=fmt(energy,7)
  for(const b of document.querySelectorAll('.row[value]')) b.setAttribute('aria-pressed',Number(b.value)===h)
  section()
  curve()
}
$('probe').onsubmit=e=>{
  e.preventDefault()
  if(!$('level').checkValidity()) {
    $('diagnostic').textContent=t('Depth range in metres · ','水深范围（米）· ')+'10⁻¹² – '+report.limit
    return
  }
  inspect($('level').valueAsNumber)
}
function row(h,title) {
  const button=document.createElement('button')
  button.className='row'
  button.value=String(h)
  button.innerHTML=(title?`<span>${title}</span>`:'')+`<b>${fmt(h,8)} m</b>`
  button.onclick=e=>{
    inspect(h)
    if(e.detail && matchMedia('(max-width:850px)').matches)
      $('section').closest('section').scrollIntoView({block:'start'})
  }
  return button
}
function render() {
  const {input,turns,alternates,limit,sampled,best,pooled}=report
  const n=turns.filter(x=>x.kind==='min').length
  $('source').textContent=key==='flume'?t('UK FCF 01 · ideal walls, example flow','英国 FCF 01 · 理想外墙与示例流量'):
    key==='custom'?t('Custom input','自定义输入'):t('Synthetic section','模拟断面')
  $('minimum').textContent=n
  $('coarse').textContent=sampled.length
  $('count').textContent=alternates.length
  $('compare').classList.toggle('warn',n!==sampled.length)
  $('compare').textContent=n===sampled.length?t('Same count','数量相同'):t('Counts differ','数量不同')
  const list=arr=>arr.map(h=>fmt(h,7)+' m').join(', ')
  $('sampled').textContent=t('Refined scan depths · ','扫描细化水深 · ')+(list(sampled)||'—')
  $('turns').replaceChildren(...turns.map(({h,energy,kind,corner})=>{
    const what={min:t('Min','极小'),max:t('Max','极大'),flat:t('Flat','驻点')}[kind]
    return row(h,what+(corner?t(' · step',' · 台阶'):'')+`<em>E ${fmt(energy,6)} m</em>`)
  }))
  $('bank').replaceChildren(row(limit,t('Lower bank','较低岸顶')))
  $('best').textContent=t('Lowest energy at ','比能最低处的水深为 ')+list(best)
  $('alternates').replaceChildren(...alternates.map(h=>row(h)))
  $('meaning').textContent=(alternates.length?t('Select a depth for ','选择水深查看 '):t('No depth in range at ','范围内无解，'))+'E = '+input.energy+' m'
  $('note').textContent=(pooled?t('Pools are combined. ','多处洼地合并计算。'):'')+
    t('One water level and uniform velocity (α = 1). Axes use different scales. Educational model only.',
      '统一水位、均匀速度（α = 1）。横纵比例不同。仅用于教学。')
  ranges(report.windows??[])
  inspect(selected)
}

function ranges(items) {
  $('rangeNote').textContent=items.length?
    t('Select to try the midpoint · 0.001 m³/s grid','点击试算中点 · 步长 0.001 m³/s'):
    t('None on the 0.001 m³/s grid.','步长 0.001 m³/s 时无此区间。')
  $('windows').replaceChildren(...items.map(({lo,hi,count})=>{
    const b=document.createElement('button')
    b.className='row'
    const q=Math.floor((Math.round(lo*1000)+Math.round(hi*1000))/2)/1000
    b.innerHTML=`<span>${lo===hi?lo:lo+' – '+hi} m³/s</span><b>${count} ${t('minima','处极小')}</b>`
    b.onclick=()=>{
      if(calculate({...report.input,q},key)) $('q').focus()
    }
    return b
  }))
}

function lock() {
  const editing=!$('editor').hidden
  $('run').disabled=editing
  for(const id of ['example','q','energy','edit']) $(id).disabled=editing
  $('report').disabled=editing||dirty
  $('work').inert=editing
  for(const button of $('windows').children) button.disabled=dirty
}
function edit(open) {
  $('editor').hidden=!open
  $('error').textContent=dirty?t('Showing previous results. Solve to update.','仍显示先前结果。请点击计算以更新。'):''
  lock()
  if(open) {
    const {q,points,energy}=report.input
    $('json').value=JSON.stringify({q,energy,points})
    $('json').focus()
    $('json').select()
  } else $('edit').focus()
}
function calculate(input,name) {
  try {
    report=solve(input)
  } catch(e) {
    $('error').textContent=t('Previous result retained. ','已保留先前结果。')+e.message
    $('example').value=key
    return false
  }
  $('error').textContent=''
  selected=report.best[0]
  key=name
  if(name==='custom') {
    examples.custom=report.input
    const option=$('example').querySelector('[value=custom]')
    option.hidden=option.disabled=false
  }
  $('example').value=name
  $('q').value=input.q
  $('energy').value=input.energy
  dirty=false
  if(!$('editor').hidden) edit(false)
  full=false
  $('zoom').setAttribute('aria-pressed','false')
  render()
  lock()
  return true
}
$('edit').onclick=()=>edit(true)
$('cancel').onclick=()=>edit(false)
$('apply').onclick=()=>{
  let data
  try {data=JSON.parse($('json').value)}
  catch {
    $('error').textContent=t('Invalid JSON. Check brackets and commas.','JSON 格式错误。请检查括号和逗号。')
    return
  }
  calculate(data?.input??data,'custom')
}
$('solve').oninput=()=>{
  dirty=true
  lock()
  $('error').textContent=t('Showing previous results. Solve to update.','仍显示先前结果。请点击计算以更新。')
}
$('solve').onsubmit=e=>{
  e.preventDefault()
  calculate({...report.input,q:$('q').valueAsNumber,energy:$('energy').valueAsNumber},key)
}
$('example').onchange=()=>calculate(examples[$('example').value],$('example').value)
$('zoom').onclick=()=>{
  full=!full
  $('zoom').setAttribute('aria-pressed',full)
  curve()
}
$('report').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}))
  a.download='riffletrace-'+key+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('help').onclick=()=>$('info').showModal()
$('close').onclick=()=>$('info').close()
$('language').onclick=()=>{
  zh=!zh
  document.documentElement.lang=zh?'zh-CN':'en'
  document.title='RiffleTrace · '+t('Specific energy','明渠比能分析')
  $('language').textContent=t('中文','English')
  $('language').lang=zh?'en':'zh-CN'
  document.querySelectorAll('[data-zh]').forEach(el=>{
    el.dataset.en??=el.textContent
    el.textContent=t(el.dataset.en,el.dataset.zh)
  })
  render()
  lock()
}
calculate(bench,'bench')
window.addEventListener('resize',()=>inspect(selected))
