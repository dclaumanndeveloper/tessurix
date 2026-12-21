import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const smoke=process.argv.includes('--smoke')
const suffix=smoke?'-smoke':''
const stats=xs=>{
  const a=[...xs].sort((a,b)=>a-b)
  const p=q=>a[Math.ceil(q*a.length)-1]
  return {mean:a.reduce((s,x)=>s+x,0)/a.length,p50:p(.5),p95:p(.95),peak:a.at(-1)}
}
const historical=!existsSync('benchmark-solo-Tessurix'+suffix+'.json')
function analyze(name){
  const recorded=historical && name==='Tessurix'?'Lume':name
  const {cpu,logical,node,next,seconds,result:r,windows,samples,measured}=JSON.parse(readFileSync('benchmark-solo-'+recorded+suffix+'.json'))
  assert.equal(seconds,smoke?75:3600)
  assert(r.completed && r.elapsedMs>=seconds*1000 && r.name===recorded)
  r.name=name
  assert.equal(windows.length,Math.ceil(seconds/60))
  assert.equal(windows.reduce((s,w)=>s+w.count,0),r.count)
  assert.equal(r.issued,r.count+r.errorCount)
  assert.equal(Object.values(r.cache).reduce((s,x)=>s+x,0),r.byRoute.ISR.count)
  assert(measured.every(e=>e.ok && e.ms>0 && e.key==='/lab/catalogo'))
  assert(measured.length>=Math.max(1,Math.floor(seconds/60)-1))
  const start=Date.parse(r.started),end=Date.parse(r.finished)
  const rows=samples.filter(x=>x.at>=start && x.at<=end)
  const elapsed=rows.at(-1).at-rows[0].at
  const gap=Math.max(...rows.slice(1).map((x,i)=>x.at-rows[i].at))
  assert(elapsed>seconds*1000-4000 && rows.length>seconds*.9)
  function resource(c,m){
    const ticks=rows.at(-1)[c]-rows[0][c]
    const cpuMs=ticks/10000
    const corePct=100*cpuMs/elapsed
    const rss=stats(rows.map(x=>x[m]/1048576))
    assert(corePct>0 && rss.mean>0)
    return {corePct,hostPct:corePct/logical,cpuMsPerRequest:corePct*10/r.rps,rss}
  }
  return {cpu,logical,node,next,r,server:resource('cpu','rss'),redis:resource('redisCpu','redisRss'),
    samples:rows.length,gap,regenerations:measured.length,regenMs:stats(measured.map(e=>e.ms)),
    minutes:windows.map(w=>{
      const points=rows.filter(x=>Math.floor((x.at-start)/60000)===w.minute-1)
      const first=points[0],last=points.at(-1)
      return {minute:w.minute,rps:w.rps,p95:w.byRoute.ISR.p95,
        cpu:(last.cpu-first.cpu)/100/(last.at-first.at),rss:stats(points.map(x=>x.rss/1048576)).mean}
    })}
}
const pair=['Tessurix','Next'].map(analyze)
if(!smoke) assert(Date.parse(pair[0].r.finished)<Date.parse(pair[1].r.started))
for(const {minutes,...rest} of pair) console.log(JSON.stringify(rest))
writeFileSync('benchmark-solo'+suffix+'.json',JSON.stringify(pair,null,2))
const f=(n,d=2)=>n.toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d})
const row=(label,get,d=2)=>'<tr><th>'+label+'</th>'+pair.map(r=>'<td>'+f(get(r),d)+'</td>').join('')+'</tr>'
function chart(title,key){
  const values=pair.map(r=>r.minutes.map(m=>m[key]))
  const top=Math.ceil(Math.max(...values.flat())*1.05)
  const x=i=>65+i*800/(values[0].length-1)
  const y=v=>196-170*v/top
  return `<section><h2>${title}</h2><svg viewBox="0 0 900 238" role="img" aria-label="${title}">
  ${[0,.25,.5,.75,1].map(p=>`<path d="M65 ${y(p*top)}H865" stroke="#dae4ea"/><text x="55" y="${y(p*top)+5}" text-anchor="end">${f(p*top,1)}</text>`).join('')}
  ${values[0].map((_,i)=>i===0||(i+1)%10===0?`<text x="${x(i)}" y="222" text-anchor="middle">${i+1}</text>`:'').join('')}
  ${values.map((line,j)=>`<polyline fill="none" stroke="${j?'#b74712':'#00756b'}" stroke-width="3" stroke-dasharray="${j?'8 3':'none'}" points="${line.map((v,i)=>x(i)+','+y(v)).join(' ')}"/>
  ${line.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="transparent"><title>${pair[j].r.name} · min ${i+1} · ${f(v)}</title></circle>`).join('')}`).join('')}</svg></section>`
}
const html=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>ISR · Rodadas isoladas</title>
<style>body{font:16px/1.5 system-ui;background:#f2f6f7;color:#142943;margin:0}main{max-width:960px;margin:auto;padding:4vw}h1{font-size:clamp(28px,5vw,54px);line-height:1.1}h2{font-size:20px}small{color:#465b73}section{background:white;padding:3%;margin:18px 0;border-radius:14px;break-inside:avoid}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:6px;border-bottom:1px solid #e5ebf0}th:first-child{text-align:left}strong{color:#00756b}b{color:#b74712}svg{width:100%;fill:#405269}nav{position:sticky;top:0;background:#f2f6f7;padding:12px 0}</style>
<main><small>DESEMPENHO / ${smoke?'VALIDAÇÃO CURTA':'DUAS HORAS DE CARGA'}</small><h1>ISR em rodadas separadas</h1>
${historical?'<p>O Tessurix foi medido com o nome anterior, Lume. Os registros originais foram preservados.</p>':''}
${pair.map(p=>`<div>${p.r.name} · ${p.r.started} — ${p.r.finished}</div>`).join('')}
<section><table><tr><th>Métrica</th><th><strong>Tessurix</strong></th><th><b>Next.js ${pair[1].next}</b></th></tr>
${row('Respostas válidas',p=>p.r.count,0)}
${row('Erros',p=>p.r.errorCount,0)}
${row('Vazão mista (req/s)',p=>p.r.rps)}
${row('SSR p95 (ms)',p=>p.r.byRoute.SSR.p95)}
${row('Sessão p95 (ms)',p=>p.r.byRoute.session.p95)}
${row('ISR p95 HTTP (ms)',p=>p.r.byRoute.ISR.p95)}
${row('ISR p99 HTTP (ms)',p=>p.r.byRoute.ISR.p99)}
${row('Respostas STALE',p=>p.r.cache.STALE??0,0)}
${row('Regenerações medidas',p=>p.regenerations,0)}
${row('Regeneração p50 (ms)',p=>p.regenMs.p50,3)}
${row('Regeneração p95 (ms)',p=>p.regenMs.p95,3)}
${row('Regeneração máxima (ms)',p=>p.regenMs.peak,3)}
${['server','redis'].map(k=>`<tr><th colspan="3">${k==='server'?'Servidor web':'Redis'}</th></tr>
${row('CPU média (% da máquina)',p=>p[k].hostPct)}
${row('CPU por resposta válida (ms)',p=>p[k].cpuMsPerRequest,3)}
${row('Memória residente média (MiB)',p=>p[k].rss.mean)}
${row('Pico observado (MiB)',p=>p[k].rss.peak)}`).join('')}
</table></section>
<nav><strong>━━ Tessurix</strong>　<b>┄┄ Next.js</b>　·　Minutos desde o início de cada rodada</nav>
${chart('Vazão mista (req/s)','rps')}
${chart('Memória residente do servidor (MiB)','rss')}
${chart('CPU do servidor (% de um processador lógico)','cpu')}
${chart('ISR · p95 HTTP (ms)','p95')}
<h2>Método</h2>
<p>16 clientes em localhost, sem compressão. 50% SSR de mil pedidos, 25% ISR com validade de 60 segundos e 25% sessões sintéticas. O gerador fica fora das métricas de processo. A ordem fixa e o uso da máquina ao longo do tempo podem afetar o resultado.</p>
<p>O Windows informa o tempo acumulado de CPU e a memória residente aproximadamente a cada segundo. Na tabela, 100% equivale aos ${pair[0].logical} processadores lógicos. No gráfico, 100% equivale a um. O custo médio por resposta usa a vazão mista. A memória pode incluir páginas compartilhadas.</p>
<p>A regeneração cobre a produção do catálogo até o retorno da gravação no cache. Tessurix usa Redis e Next.js usa o cache padrão. O cronômetro exclui a espera pela primeira requisição após a expiração e o aquecimento. A resposta HTTP pode entregar a versão anterior enquanto a nova é gerada.</p></main></html>`
writeFileSync('benchmark-solo'+suffix+'.html',html)

