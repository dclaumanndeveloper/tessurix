import {build} from 'esbuild'
import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
import {version} from 'react'
import {cpus} from 'node:os'

const virtual=process.argv.includes('--virtual')
const bundles={}
for(const [name,file] of Object.entries({Tessurix:'tessurix.js',React:virtual?'virtual.jsx':'react.jsx'})){
  const result=await build({entryPoints:['bench-list/'+file],bundle:true,write:false,
    minify:true,format:'iife',globalName:'framework',jsx:'automatic',
    tsconfigRaw:{compilerOptions:{jsx:'react-jsx'}},define:{'process.env.NODE_ENV':'"production"'}})
  bundles[name]=result.outputFiles[0].text
}

async function run(browser,name,size){
  const page=await browser.newPage()
  try {
    const cdp=await page.context().newCDPSession(page)
    async function memory(){
      await cdp.send('HeapProfiler.collectGarbage')
      const {usedSize,embedderHeapUsedSize}=await cdp.send('Runtime.getHeapUsage')
      const {nodes}=await cdp.send('Memory.getDOMCounters')
      return {usedSize,embedderHeapUsedSize,nodes}
    }
    await page.setContent('<style>ul{padding:0}li{display:grid;grid-template-columns:10% 40% 25% 25%;height:26px}</style><main></main>')
    await page.addScriptTag({content:bundles[name]})
    await page.evaluate(({n,virtual})=>{
      const options=virtual?{height:520,rowHeight:26,overscan:4}:undefined
      if(virtual) document.querySelector('style').textContent+='ul{margin:0}div{overflow-anchor:none}'
      const host=document.querySelector('main')
      const make=k=>Array.from({length:k},(_,i)=>({id:i+1,name:'Cliente '+(100000+i),
        total:'R$ '+((i*7919)%100000),status:'Aberto'}))
      const warm=framework.create(host,options)
      warm.render(make(200))
      void host.offsetHeight
      warm.stop()
      let rows=make(n),app
      window.step=op=>{
        const start=performance.now()
        if(op==='mount'){
          app=framework.create(host,options)
          app.render(rows)
        }else if(op==='edit'){
          const changed=[]
          rows=rows.map((r,i)=>{
            if(i%10) return r
            const next={...r,status:'Pago'}
            changed.push(next)
            return next
          })
          app.edit(rows,changed)
        }else if(op==='stop'){
          app.stop()
          app=null
          rows=make(n)
        }else{
          if(op==='sort') rows=rows.slice().sort((a,b)=>b.id-a.id)
          if(op==='delete') rows=rows.filter(r=>r.id%5!==0)
          if(op==='filter') rows=rows.filter(r=>/[0246]$/.test(r.name))
          app.render(rows)
        }
        const height=host.offsetHeight
        const ms=performance.now()-start
        if(op==='stop'){
          if(host.childElementCount) throw Error('Unmount failed')
          return {ms}
        }
        const ul=host.querySelector('ul')
        const list=ul.children
        const total=rows.length
        const offset=virtual?ul.parentElement.scrollTop:0
        const from=virtual?Math.max(0,Math.floor(offset/26)-4):0
        const to=virtual?Math.min(total,Math.ceil(offset/26)+24):total
        if(virtual && ul.parentElement.scrollHeight!==26*total) throw Error('Scroll height')
        if(list.length!==to-from || host.querySelector('h2').textContent!=='Pedidos · '+rows.length) throw Error('Count')
        for(let i=0;i<list.length;i++){
          const r=rows[i+from], cells=list[i].children
          if(cells.length!==4 || cells[0].textContent!==String(r.id) || cells[1].textContent!==r.name ||
            cells[2].textContent!==r.total || cells[3].textContent!==r.status) throw Error('Row '+i)
        }
        if(virtual){
          const viewport=ul.parentElement
          for(const y of [total*13,total*26,0]){
            viewport.scrollTop=y
            viewport.dispatchEvent(new Event('scroll'))
            const first=Math.max(0,Math.floor(viewport.scrollTop/26)-4)
            const last=Math.min(total,Math.ceil(viewport.scrollTop/26)+24)
            if(list.length!==last-first) throw Error('Window size')
            for(let j=0;j<list.length;j++){
              const r=rows[first+j]
              if(list[j].textContent!==String(r.id)+r.name+r.total+r.status) throw Error('Scroll mismatch')
            }
          }
        }
        return {ms,height,count:rows.length}
      }
    },{n:size,virtual})
    const baseline=await memory()
    const result={name,size,baseline}
    for(const op of ['mount','edit','sort','delete','filter','stop']){
      result[op]=await page.evaluate(key=>window.step(key),op)
      if(op==='mount'||op==='stop'){
        const heap=await memory()
        result[op].heap=heap
        result[op].jsMiB=(heap.usedSize-baseline.usedSize)/1048576
      }
    }
    return result
  } finally {await page.close()}
}

const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
const samples=[],summary=[]
try{
  for(const size of [1000,10000]){
    for(let i=0;i<6;i++){
      for(const name of i%2?['React','Tessurix']:['Tessurix','React']){
        samples.push(await run(browser,name,size))
      }
    }
    for(const name of ['Tessurix','React']){
      const subset=samples.filter(r=>r.name===name&&r.size===size)
      const median=fn=>{
        const nums=subset.map(fn).sort((a,b)=>a-b)
        return +((nums[2]+nums[3])/2).toFixed(2)
      }
      const row={size,name}
      for(const op of ['mount','edit','sort','delete','filter','stop']) row[op]=median(r=>r[op].ms)
      row.jsMiB=median(r=>r.mount.jsMiB)
      row.afterMiB=median(r=>r.stop.jsMiB)
      summary.push(row)
      console.log(row)
    }
  }
  await writeFile(virtual?'benchmark-virtual.json':'benchmark-list.json',JSON.stringify({cpu:cpus()[0].model,react:version,browser:browser.version(),summary,samples},null,2))
}finally{await browser.close()}

