import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {verify} from '../cli.mjs'
import {bench,flume,shoal} from '../examples.mjs'

const root=resolve(process.env.STATIC_ROOT||'.')
const files={'index.html':'text/html','style.css':'text/css','app.mjs':'text/javascript',
  'examples.mjs':'text/javascript','engine.mjs':'text/javascript','LICENSE':'text/plain'}
const dir=resolve(process.env.CAPTURE||'dist/shots')
mkdirSync(dir,{recursive:true})
const disk=f=>readFileSync(resolve(root,f))
let server,url=process.argv[2]
if(!url) {
  server=createServer((req,res)=>{
    const file=req.url.slice('/riffletrace/'.length)||'index.html'
    if(!req.url.startsWith('/riffletrace/') || !Object.hasOwn(files,file))
      return res.writeHead(404).end()
    res.writeHead(200,{'content-type':files[file]+';charset=utf-8'})
    res.end(disk(file))
  })
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  url='http://127.0.0.1:'+server.address().port+'/riffletrace/'
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
console.log('Chromium',browser.version(),process.argv[2]||'local /riffletrace/')
try {
 for(const width of [1280,390,320]){
  const page=await browser.newPage({viewport:{width,height:width===1280?960:850},
    isMobile:width<500,hasTouch:width<500,acceptDownloads:true})
  page.setDefaultTimeout(8000)
  const errors=[],seen=new Set(),checks=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type())) errors.push(m.text())})
  page.on('requestfailed',r=>{if(!r.url().endsWith('/LICENSE')) errors.push(r.url())})
  page.on('response',r=>{
    if(!r.url().startsWith(url)||!r.ok()) errors.push([r.url(),r.status()])
    const f=r.url().slice(url.length)||'index.html'
    seen.add(f)
    if(f!=='LICENSE') checks.push(r.body().then(b=>b.equals(disk(f))).catch(()=>false))
  })
  const el=s=>page.locator('#'+s)
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width))
  async function download(button){
    const next=page.waitForEvent('download')
    await button.click()
    return await next
  }
  async function scan(){
    const v=await page.evaluate(async()=>(await window.axe.run()).violations.map(v=>[v.id,v.nodes.map(n=>n.target).slice(0,4)]))
    assert.deepEqual(v,[])
    await fit()
  }
  await page.goto(url)
  assert.deepEqual(errors,[])
  const read=id=>el(id).textContent()
  assert.equal(await read('count'),'4')
  assert.equal(await read('minimum'),'2')
  assert.equal(await read('coarse'),'1')
  assert.ok((await Promise.all(checks)).every(Boolean))
  await page.reload()
  await page.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core')})
  async function save(label,input){
    const path=dir+'/'+width+'-'+label+'.json'
    await (await download(el('report'))).saveAs(path)
    const data=JSON.parse(readFileSync(path))
    assert.deepEqual(data.input,input)
    assert.ok(verify(data))
    return data
  }
  await scan()
  await page.screenshot({path:dir+'/'+width+'-demo.png',fullPage:true})
  const demo=await save('demo',bench)
  const hits=page.locator('#alternates button')
  assert.equal(await hits.count(),4)
  for(const [i,h] of demo.alternates.entries()) {
    await hits.nth(i).press('Enter')
    assert.ok(Math.abs(+(await read('h'))-h)<1e-7)
    assert.equal(await hits.nth(i).getAttribute('aria-pressed'),'true')
  }
  await page.locator('#turns button').nth(1).click()
  assert.equal(await read('h'),'1.5')
  assert.match(await read('diagnostic'),/below .* above/)
  await el('level').fill('4.3')
  await el('level').press('Enter')
  assert.match(await read('diagnostic'),/range/)
  await el('level').fill('1.25')
  await el('level').press('Enter')
  assert.equal(await read('h'),'1.25')
  await el('zoom').press('Space')
  assert.equal(await el('zoom').getAttribute('aria-pressed'),'true')
  await el('help').click()
  await scan()
  await page.keyboard.press('Escape')
  await page.locator('#windows button').first().click()
  assert.equal(await el('q').inputValue(),'21.168')
  await el('q').fill('14.283')
  assert.ok(await el('report').isDisabled())
  await el('q').press('Enter')
  assert.equal(await read('minimum'),'1')
  await el('q').fill('14.284')
  await el('run').click()
  assert.equal(await read('minimum'),'2')
  await save('boundary',{...bench,q:14.284})
  await el('language').click()
  assert.equal(await page.locator('html').getAttribute('lang'),'zh-CN')
  await el('example').selectOption('high')
  assert.equal(await read('minimum'),'2')
  assert.equal(await read('coarse'),'1')
  assert.ok(Math.abs(+(await read('h'))-1.600990428)<1e-7)
  await el('example').selectOption('flume')
  assert.equal(await read('count'),'4')
  await scan()
  await page.screenshot({path:dir+'/'+width+'-zh.png',fullPage:true})
  await save('flume',flume)
  await el('example').selectOption('shoal')
  assert.match(await read('note'),/洼地/)
  await scan()
  await save('shoal',shoal)
  await el('edit').click()
  await el('json').fill('{"x":2}')
  await el('apply').click()
  assert.match(await read('error'),/INVALID/)
  await el('language').click()
  assert.ok(await el('report').isDisabled())
  await scan()
  await el('json').fill(JSON.stringify({...demo,alternates:[]}))
  await el('apply').press('Enter')
  assert.equal(await read('count'),'4')
  const custom={points:[[0,2],[0,0],[10,0],[10,2]],q:35.643,energy:1.635}
  await el('edit').click()
  await el('json').fill(JSON.stringify(custom))
  await el('apply').click()
  assert.equal(await read('count'),'1')
  await scan()
  await save('tangent',custom)
  await el('q').fill('1000')
  await el('run').click()
  assert.equal(await read('minimum'),'0')
  assert.equal(await read('count'),'0')
  assert.equal(await read('h'),'2')
  const license=page.locator('footer a')
  assert.equal(await license.getAttribute('href'),'./LICENSE')
  const bytes=await license.evaluate(async link=>{
    const response=await fetch(link.href)
    if(!response.ok) throw Error('License HTTP '+response.status)
    return Array.from(new Uint8Array(await response.arrayBuffer()))
  })
  assert.deepEqual(Buffer.from(bytes),disk('LICENSE'))
  assert.deepEqual(errors,[])
  assert.ok((await Promise.all(checks)).every(Boolean))
  for(const f of Object.keys(files)) if(f!=='LICENSE') assert.ok(seen.has(f))
  console.log(width,'reload, EN/ZH, six axe scans, keyboard, flow thresholds, 4 roots, tangent, capped, import, 5 JSON downloads, assets, clean console')
  await page.close()
 }
} finally {
 await browser.close()
 server?.close()
}
