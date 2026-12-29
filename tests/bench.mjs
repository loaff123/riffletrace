import {cpus,arch,platform} from 'node:os'
import {performance} from 'node:perf_hooks'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {solve,sample,at} from '../engine.mjs'
import {bench,flume,shoal} from '../examples.mjs'

function rough(n,seed) {
  const points=Array.from({length:n+1},(_,i)=>{
    if(!i||i===n) return [i,100]
    seed=seed*16807%2147483647
    return [i,i===1?0:Math.floor(100000*seed/2147483647)/1000]
  })
  return {points,q:100000,energy:90}
}
const tie=structuredClone(bench)
tie.points[0][1]=tie.points.at(-1)[1]=4
const stress=JSON.parse(readFileSync('tests/high-banks.json'))
const profiles={bench,tie,flume,shoal,stress,rough500:rough(500,8000099),rough513:rough(513,8000100)}
const results={}
for(const [name,x] of Object.entries(profiles)) {
  const expected=solve(x)
  const minima=expected.turns.filter(t=>t.kind==='min').map(t=>t.h)
  const ms={solve:[],sample:[]}
  for(let i=0;i<7;i++) {
    for(const fn of i%2?[solve,sample]:[sample,solve]) {
      const start=performance.now(),r=fn(x)
      ms[fn.name].push(+(performance.now()-start).toFixed(4))
      assert.deepEqual(r,fn===solve?expected:expected.sampled)
    }
  }
  const median=t=>t.slice().sort((a,b)=>a-b)[3]
  results[name]={segments:x.points.length-1,bands:expected.bands,minima,sampled:expected.sampled,
    best:expected.best,bestEnergy:at(x,expected.best[0]).energy,
    sampledEnergy:expected.sampled.map(h=>at(x,h).energy),
    medianMs:{solve:median(ms.solve),sample:median(ms.sample)},ms}
}
const ablation={}
let multi=0
for(let j=1;j<=600;j++){
  const x={...bench,q:j/10},r=solve(x)
  const minima=r.turns.filter(t=>t.kind==='min')
  if(minima.length>=2) multi++
  for(const n of [30,60,120]){
    const a=ablation[n]??={countErrors:[],depthErrors:[],missedBest:[]}
    const depths=sample(x,r.limit,n)
    if(depths.length!==minima.length) a.countErrors.push(x.q)
    if(depths.length!==minima.length||minima.some(({h},i)=>Math.abs(depths[i]-h)>1e-6)) a.depthErrors.push(x.q)
    if(!depths.some(h=>r.best.some(z=>Math.abs(h-z)<=1e-6))) a.missedBest.push(x.q)
  }
}
const peakMiB=process.resourceUsage().maxRSS/1024
console.log(JSON.stringify({node:process.version,cpu:cpus()[0].model,os:platform(),arch:arch(),peakMiB,
  results,multi,ablation},null,2))
assert.ok(peakMiB<256 && Object.values(results).every(r=>r.medianMs.solve<2000))
assert.equal(results.tie.sampled.length,2)
assert.ok(results.stress.sampledEnergy[0]-results.stress.bestEnergy>.01)
assert.ok(multi>0&&ablation[30].depthErrors.length>0)
