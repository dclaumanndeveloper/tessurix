import assert from 'node:assert/strict'

async function request(url,expected){
  const start=performance.now()
  const response=await fetch(url,{headers:{'accept-encoding':'identity'}})
  const cache=response.headers.get('x-tessurix-cache')??response.headers.get('x-nextjs-cache')
  let first,body=''
  const decoder=new TextDecoder()
  for await(const part of response.body){
    body+=decoder.decode(part,{stream:true})
    if(first===undefined && body.includes('<h1>Fluxo</h1>')) first=performance.now()-start
  }
  const total=performance.now()-start
  assert.equal(response.status,200,url)
  assert(body.includes(expected),url+' missing '+expected)
  return {total,first,cache}
}

async function interactions(browser,base){
  const page=await browser.newPage()
  page.setDefaultTimeout(5000)
  try{
    await page.goto(base+'/lab',{waitUntil:'networkidle'})
    const measure=async (selector,done)=>page.evaluate(({selector,done})=>{
      return new Promise((resolve,reject)=>{
        const nav=document.querySelector('nav')
        const el=document.querySelector(selector)
        const observer=new MutationObserver(()=>{
          if(!document.querySelector(done.selector)?.textContent.includes(done.text)) return
          const elapsed=performance.now()-start
          observer.disconnect()
          clearTimeout(timer)
          if(nav!==document.querySelector('nav')) reject(Error('Layout replaced'))
          else resolve(elapsed)
        })
        const timer=setTimeout(()=>reject(Error('Missing '+done.text)),5000)
        observer.observe(document.body,{subtree:true,childList:true,characterData:true})
        const start=performance.now()
        el.click()
      })
    },{selector,done})
    const spa=await measure('main a',{selector:'h1',text:'Catálogo'})
    await page.goto(base+'/lab/acao',{waitUntil:'networkidle'})
    const action=await measure('button',{selector:'[role=status]',text:'Favorito salvo'})
    return {spa,action}
  }finally{await page.close()}
}

export async function suite(browser,urls){
  const samples=[],summary=[]
  for(let i=-2;i<12;i++){
    for(const name of i%2?['Next','Tessurix']:['Tessurix','Next']){
      const base=new URL(urls[name]).origin
      const ssg=await request(base+'/lab','<h1>Laboratório</h1>')
      const isr=await request(base+'/lab/catalogo','<h1>Catálogo</h1>')
      const report=await request(base+'/lab/relatorio','pedidos no relatório')
      const flow=await request(base+'/lab/fluxo','Dados recebidos')
      assert(flow.first!==undefined)
      const ui=await interactions(browser,base)
      if(i>=0) samples.push({name,round:i,ssg:ssg.total,isr:isr.total,cache:isr.cache,
        report:report.total,shell:flow.first,complete:flow.total,...ui})
    }
  }
  for(const name of Object.keys(urls)){
    const row={name}
    for(const key of ['ssg','isr','report','shell','complete','spa','action']){
      const times=samples.filter(s=>s.name===name).map(s=>s[key]).sort((a,b)=>a-b)
      row[key]=+((times[5]+times[6])/2).toFixed(2)
    }
    summary.push(row)
  }
  console.table(summary)
  return {summary,samples}
}
