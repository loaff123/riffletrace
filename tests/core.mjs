import {readFileSync} from "node:fs"
import assert from 'node:assert/strict'
import {solve,at} from '../engine.mjs'
import {verify} from '../cli.mjs'
import {flume,bench,shoal,high} from '../examples.mjs'
const close=(a,b)=>assert.ok(Math.abs(a-b)<=1e-12*Math.max(1,Math.abs(b)),a+' vs '+b)
const rectangle={points:[[0,2],[0,0],[10,0],[10,2]],energy:1.635,q:35.643}
const tangent=solve(rectangle)
assert.equal(tangent.turns.length,1)
close(tangent.best[0],Math.cbrt(rectangle.q**2/(9.81*100)))
assert.deepEqual(tangent.alternates,[1.09])
for(const [energy,n] of [[1.634,0],[1.636,2]]) assert.equal(solve({...rectangle,energy}).alternates.length,n)
assert.equal(at(rectangle,0).energy,null)
const shallow={q:.001,energy:1,points:[[0,1],[9999.995,1],[9999.995,0],[9999.996,0],[9999.996,1]]}
const low=solve(shallow).turns[0]
close(low.energy,1.5*low.h)
const narrow=solve({q:35642.999,energy:1.635,points:[[0,1.09],[0,0],[10000,0],[10000,1.09]]})
assert.equal(narrow.best.length,1)
assert.ok(narrow.best[0]<1.09)
// Analytic area on either side of the laboratory floodplain.
for(const h of [.001,.08,.15,.151,.2,.35]){
  const d=at(flume,h)
  close(d.area,h<=.15?h*(1.5+h):.2475+10*(h-.15))
  close(d.width,h<=.15?1.5+2*h:10)
}
const report=solve(bench)
assert.deepEqual(report.turns.map(t=>t.kind),['min','max','min'])
assert.equal(report.turns[1].corner,true)
assert.equal(report.alternates.length,4)
assert.equal(report.sampled.length,1)
assert.deepEqual(report.windows,[{lo:14.284,hi:28.052,count:2}])
for(const h of report.alternates) close(at(bench,h).energy,bench.energy)
assert.equal(solve(shoal).pooled,true)
const mirror={...bench,points:bench.points.map(([x,y])=>[34-x,y]).reverse()}
const extra={...bench,points:[bench.points[0],[1.5,2.875],...bench.points.slice(1)]}
for(const input of [mirror,extra]) {
  const r=solve(input)
  assert.deepEqual(r.windows,report.windows)
  assert.deepEqual(r.alternates,report.alternates)
}
for(const mutate of [r=>r.alternates.pop(),r=>r.turns.splice(1,1),r=>r.windows[0].hi+=.001,
  r=>r.best.push(4.25),r=>r.input.points[0][1]=4,r=>r.sampled.push(3)]) {
  const bad=structuredClone(report)
  mutate(bad)
  assert.equal(verify(bad),false)
}
assert.ok(verify(report))
for(const p of [null,{},[],{...bench,q:0},{...bench,q:1.2345},{...bench,energy:Infinity},
  {...bench,q:'20'},{...bench,other:1},{...bench,energy:-3},{...bench,q:100001},
  ...[[],[[1,1],[2,0],[3,1]],[[0,1],[0,0],[0,1]],[[0,1],[1,2],[2,1]],
  [[0,2],[1,0],[1,0],[2,1]],[[0,2],[2,0],[1,1]],[[0,2],[2,.0001],[3,0],[4,5]],
  [[0,1],[1,0],[2,0]],[[0,1],[1,0],[10001,1]],Array(515).fill([0,0])].map(points=>({...bench,points}))])
  assert.throws(()=>solve(p),/INVALID/)
console.log('Passed rectangle, shelf, cap, narrow offset, FCF geometry, reflection, subdivision, invalid inputs and six mutations')
assert.deepEqual(high,JSON.parse(readFileSync('tests/high-banks.json')))
const stress=solve(high)
assert.ok(at(high,stress.sampled[0]).energy-at(high,stress.best[0]).energy>.01)
