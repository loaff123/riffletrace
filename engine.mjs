// Queries for the graph and the independent sampled baseline use direct integration.
export function at({points,q},h) {
  let area=0,width=0
  for(let i=1;i<points.length;i++) {
    const [x,a]=points[i-1], [y,b]=points[i], u=h-Math.min(a,b), dz=Math.abs(a-b)
    if(u<=0) continue
    const w=(Math.round(y*1000)-Math.round(x*1000))/1000*(u>=dz ? 1 : u/dz)
    width+=w
    area+=w*(u-Math.min(dz,u)/2)
  }
  return {h,area,width,energy:area?h+(q/area)**2/19.62:null}
}

function requireField(ok,name) {if(!ok) throw Error('INVALID: '+name)}
function mm(v,max) {
  return typeof v==='number' && v>=0 && v<=max && Math.round(v*1000)/1000===v
}
function validate(input) {
  requireField(input && Object.keys(input).sort().join(',')==='energy,points,q','fields')
  const {points,q,energy}=input
  requireField(mm(q,1e5)&&q>0,'q')
  requireField(mm(energy,1e3)&&energy>0,'energy')
  requireField(Array.isArray(points)&&points.length>=3&&points.length<=514,'points')
  let floor=Infinity
  for(const [i,p] of points.entries()) {
    requireField(Array.isArray(p)&&p.length===2&&mm(p[0],1e4)&&mm(p[1],100),'points['+i+']')
    floor=Math.min(floor,p[1])
    if(!i) continue
    const [x,z]=points[i-1]
    requireField(p[0]>x || (p[0]===x && p[1]!==z &&
      (i<2 || points[i-2][0]!==x || (z-points[i-2][1])*(p[1]-z)>0)),'station '+i)
  }
  const limit=Math.min(points[0][1],points.at(-1)[1])
  requireField(limit>0&&floor===0&&points[0][0]===0&&points.at(-1)[0]>0,'banks or origin')
  return limit
}

const abs=x=>x<0n?-x:x
function gcd(a,b) {
  while(b) [a,b]=[b,a%b]
  return abs(a)
}
function multiply(a,b) {
  const c=Array(a.length+b.length-1).fill(0n)
  a.forEach((x,i)=>b.forEach((y,j)=>c[i+j]+=x*y))
  return c
}
const scale=(a,s)=>a.map(x=>x*s)
const sign=x=>x>0n?1:x<0n?-1:0
const first=a=>sign(a.find(x=>x!==0n))
const last=a=>sign(a.findLast(x=>x!==0n))
function variations(b) {
  let prev=0,n=0
  for(const v of b) if(v) {
    const s=sign(v)
    if(prev&&s!==prev) n++
    prev=s
  }
  return n
}

// Bernstein coefficients on [0,1] multiplied by degree factorial.
const fac=[1n,1n,2n,6n,24n,120n,720n]
function bernstein(p) {
  const n=p.length-1
  return p.map((_,i)=>{
    let v=0n
    for(let j=0;j<=i;j++) v+=p[j]*fac[i]/fac[i-j]*fac[n-j]
    return v
  })
}
function split(b) {
  const left=[],right=[]
  for(let r=b;r.length;r=r.slice(1).map((x,i)=>x+r[i])) {
    const k=BigInt(r.length-1)
    left.push(r[0]<<k)
    right.push(r.at(-1)<<k)
  }
  return [left,right.reverse()]
}

// Only needed when a cluster has not separated after 60 subdivisions.
// A common root of p and its first k-1 derivatives consumes at least k
// variations in the original interval. Polynomial remainders are primitive.
function primitive(a) {
  while(a.length&&!a.at(-1)) a.pop()
  const g=a.reduce(gcd,0n)
  return a.map(x=>x/g)
}
function repeated(p,k) {
  let a=primitive(p.slice())
  while(--k) {
    let b=primitive(a.slice(1).map((x,i)=>x*BigInt(i+1)))
    while(b.length) {
      while(a.length>=b.length) {
        const shift=a.length-b.length
        a=primitive(a.map((x,i)=>x*b.at(-1)-(b[i-shift]??0n)*a.at(-1)))
      }
      ;[a,b]=[b,a]
    }
    if(a.length<2) return []
  }
  return bernstein(a)
}
function unresolved() {throw Error('PRECISION: indistinguishable depths. Adjust the inputs.')}
function roots(p,emit) {
  function search(b,i,level) {
    const v=variations(b)
    if(!v) return
    if(level===60) {
      if(v>1) {
        let d=repeated(p,v)
        if(!d.length) unresolved()
        for(let j=level-1;j>=0;j--) d=split(d)[Number((i>>BigInt(j))&1n)]
        if(variations(d)!==1) unresolved()
      }
      emit((Number(i)+.5)/2**level,first(b),last(b))
      return
    }
    const [l,r]=split(b),j=i*2n
    search(l,j,level+1)
    if(!r[0]) emit(Number(j+1n)/2**(level+1),last(l),first(r))
    search(r,j+1n,level+1)
  }
  const b=bernstein(p)
  search(b,0n,0)
  return b
}

// Exact sweep. Width is piecewise affine with a jump at each horizontal
// shelf. A common denominator keeps area and width integral in mm units.
function* sweep(points,limit) {
  const events=new Map()
  function event(z) {
    if(!events.has(z)) events.set(z,{slope:0n,jump:0n})
    return events.get(z)
  }
  let d=2n
  const pts=points.map(p=>p.map(x=>BigInt(Math.round(x*1000))))
  for(let i=1;i<pts.length;i++) {
    const dz=abs(pts[i][1]-pts[i-1][1])
    if(dz) d=d/gcd(d,dz)*dz
  }
  d*=2n
  for(let i=1;i<pts.length;i++) {
    const [x,a]=pts[i-1],[y,b]=pts[i],w=(y-x)*d
    if(a===b) event(a).jump+=w
    else {
      const low=a<b?a:b,high=a+b-low,m=w/(high-low)
      event(low).slope+=m
      event(high).slope-=m
    }
  }
  const end=BigInt(Math.round(1000*limit))
  const levels=[...events.keys()].filter(z=>z<=end).sort((a,b)=>sign(a-b))
  let area=0n,width=0n,m=0n
  for(let i=0;i<levels.length-1;i++) {
    const z=levels[i],dz=levels[i+1]-z,{slope,jump}=event(z)
    width+=jump
    m+=slope
    const a=[area,width*dz,m*dz*dz/2n]
    yield {z,dz,a,t:[width,m*dz],d,m,jump:jump>0n}
    area+=a[1]+a[2]
    width+=m*dz
  }
}

export function sample(input,limit=validate(input),n=30) {
  const energy=h=>at(input,h).energy??Infinity
  const values=Array.from({length:n+1},(_,i)=>energy(i*limit/n))
  const out=[]
  for(let i=1;i<n;i++) {
    if(!(values[i]<values[i-1]&&values[i]<values[i+1])) continue
    let l=(i-1)*limit/n,r=(i+1)*limit/n
    for(let k=0;k<76;k++) {
      const a=(2*l+r)/3,b=(l+2*r)/3
      if(energy(a)<energy(b)) r=b
      else l=a
    }
    out.push((l+r)/2)
  }
  return out
}

// For a smooth band let W = g A³/T. The sign of W' is the sign of
// B = 3 T² - A m, m = dT/dh, with B' = 5 T m >= 0. A minimum of
// energy lies on the increasing part of W. Count all such branches
// on the permitted discharge lattice without scanning 100 million flows.
function windows(bands) {
  const changes=new Map()
  function change(x,delta) {changes.set(x,(changes.get(x)||0)+delta)}
  // First integer flow index satisfying x^power * den >= num
  // (or strictly > when strict). x counts 0.001 m³/s.
  function threshold(num,den,strict,power=2n) {
    let l=1,r=100000001
    if(strict) num++
    while(l<r) {
      const x=Math.floor((l+r)/2)
      if((BigInt(x)*1000000n)**power*den>=num) r=x
      else l=x+1
    }
    return l
  }
  const starts=({a,t,m})=>3n*t[0]**2n-a[0]*m>=0n
  for(const [i,band] of bands.entries()) {
    const {a,t,m,d}=band, A=a[0]+a[1]+a[2], T=t[0]+t[1]
    if(3n*T*T<=A*m) continue
    const next=bands[i+1]
    // Count a shared vertex once only for a continuous, rising crossing.
    const include=next && !next.jump && starts(next)
    const end=threshold(9810n*A**3n,T*d*d,include)
    let start
    if(!a[0]) start=1
    else if(starts(band)) start=threshold(9810n*a[0]**3n,t[0]*d*d,true)
    else {
      // At B=0, T²=C/5 and A=3C/(5m), C=2mA0-T0² (physical units).
      const c=2n*m*a[0]-t[0]**2n
      start=threshold(9810n**2n*3n**6n*c**5n,5n**5n*m**6n*d**4n,true,4n)
    }
    if(start<end) {
      change(start,1)
      change(end,-1)
    }
  }
  const out=[]
  let count=0,prev=1
  for(const [index,delta] of [...changes].sort(([a],[b])=>a-b)) {
    if(!delta) continue
    if(count>=2&&prev<index) out.push({lo:prev/1000,hi:(index-1)/1000,count})
    count+=delta
    prev=index
  }
  return out
}

export function solve(input) {
  const limit=validate(input)
  const {q,points,energy}=input
  const q2=(BigInt(Math.round(1000*q))*1000000n)**2n
  const head=BigInt(Math.round(energy*1000))
  const turns=[],alternates=[]
  function add(h,l,r,corner) {
    const kind=l===r?'flat':l<r?'min':'max'
    turns.push({h,energy:at(input,h).energy,kind,corner})
  }
  let prev
  const pieces=[...sweep(points,limit)]
  for(const {z,dz,a,t,d,jump} of pieces) {
    const lo=Number(z)/1000, hi=Number(z+dz)/1000
    const depth=x=>{
      const h=(Number(z)+x*Number(dz))/1000
      if(!(lo<h&&h<hi)) unresolved()
      return h
    }
    const a2=multiply(a,a),factor=q2*d*d
    const f=scale(multiply(a2,a),9810n)
    f[0]-=factor*t[0]
    f[1]-=factor*t[1]
    const b=bernstein(f)
    if(prev && (!prev.at(-1)||!b[0]||last(prev)!==first(b)))
      add(lo,last(prev),first(b),jump)
    roots(f,(x,l,r)=>add(depth(x),l,r,false))
    prev=b
    const p=scale(multiply(a2,[z-head,dz]),19620n)
    p[0]+=factor
    const end=roots(p,x=>alternates.push(depth(x)))
    if(!end.at(-1)) alternates.push(hi)
  }
  for(const seq of [turns.map(t=>t.h),alternates])
    if(seq.some((h,i)=>i&&h<=seq[i-1])) unresolved()
  const candidates=turns.filter(t=>t.kind==='min')
  if(last(prev)<0) candidates.push(at(input,limit))
  const low=Math.min(...candidates.map(t=>t.energy))
  const best=candidates.filter(t=>t.energy-low<=1e-12*Math.max(1,low)).map(t=>t.h)
  let rising=false,pooled=false
  for(let i=1;i<points.length;i++) {
    const a=Math.min(limit,points[i-1][1]),b=Math.min(limit,points[i][1])
    if(rising&&b<a) pooled=true
    if(b>a) rising=true
  }
  return {input:structuredClone(input),limit,pooled,turns,best,alternates,sampled:sample(input,limit),bands:pieces.length,windows:windows(pieces)}
}
