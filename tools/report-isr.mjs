import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const prefix='benchmark-isr-hour'
const {summary,windows,seconds,cpu,node,next}=JSON.parse(readFileSync(prefix+'.json','utf8'))
const [l,n]=summary
if(l.name==='Lume'){
  windows.Tessurix=windows.Lume
  l.name='Tessurix'
}
assert.deepEqual(summary.map(r=>r.name),['Tessurix','Next'])
assert.equal(seconds,3600)
const sum=xs=>xs.reduce((a,b)=>a+b,0)
for(const r of summary){
  const rows=windows[r.name]
  assert(r.completed && r.elapsedMs>=seconds*1000 && r.revisions>=59)
  assert.equal(rows.length,60)
  assert.equal(r.issued,r.count+r.errorCount)
  assert.equal(sum(rows.map(w=>sum(Object.values(w.errors)))),r.errorCount)
  assert.equal(sum(Object.values(r.cache)),r.byRoute.ISR.count)
  assert.equal(sum(Object.values(r.byRoute).map(x=>x.count)),r.count)
  for(const route of Object.keys(r.byRoute)){
    assert.equal(sum(rows.map(w=>w.byRoute[route].count)),r.byRoute[route].count)
  }
  rows.forEach((w,i)=>assert.equal(w.minute,i+1))
}
const fmt=(v,digits=2)=>v.toLocaleString('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits})
const int=v=>fmt(v,0)
const isr=r=>r.byRoute.ISR.p95
const wins=windows.Tessurix.filter((w,i)=>isr(w)<isr(windows.Next[i])).length
const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function plot(title,get,unit){
  const lines=summary.map(r=>windows[r.name].map(get))
  const top=Math.ceil(Math.max(...lines.flat())/4)*4
  const y=v=>205-180*v/top
  const x=i=>75+800*i/59
  return `<h2>${title}</h2><svg viewBox="0 0 910 250" role="img" aria-label="${title}">
    ${[0,1,2,3,4].map(i=>`<path d="M75 ${y(i*top/4)}h800" stroke="#d9e3ea"/><text x="65" y="${y(i*top/4)+5}" text-anchor="end">${int(i*top/4)}</text>`).join('')}
    ${[1,10,20,30,40,50,60].map(i=>`<text x="${x(i-1)}" y="232" text-anchor="middle">${i}</text>`).join('')}
    ${lines.map((line,j)=>`<g stroke="${j?'#b84e10':'#007571'}" fill="none">
      <polyline stroke-width="3" ${j?'stroke-dasharray="7 3"':''} points="${line.map((v,i)=>x(i)+','+y(v)).join(' ')}"/>
      ${line.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="4" stroke="transparent" fill="transparent"><title>${summary[j].name} · min ${i+1} · ${fmt(v)} ${unit}</title></circle>`).join('')}
    </g>`).join('')}</svg>`
}
const row=(label,get)=>`<tr><th>${label}</th>${summary.map(r=>'<td>'+get(r)+'</td>').join('')}</tr>`
const html=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tessurix e Next.js | ISR em uma hora</title>
<style>body{font:16px/1.5 system-ui;background:#f4f7fa;color:#192e40;margin:0}main{max-width:940px;margin:auto;padding:4vw}
h1{font-size:clamp(32px,5vw,58px);line-height:1.1;margin:.4em 0}strong{color:#007571}b{color:#b84e10}
section{background:white;padding:3%;border-radius:16px;margin:22px 0;break-inside:avoid}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:7px;text-align:right;border-bottom:1px solid #e4ebef}
th:first-child{text-align:left}svg{width:100%;fill:#41546a}h2{font-size:19px}small{color:#465e72}details{overflow:auto}summary{cursor:pointer}</style>
<main><small>DESEMPENHO / 60 MINUTOS · ${escape(l.started.slice(0,10))} UTC</small>
<h1>ISR sob carga mista</h1>
<p>Em 60 minutos, o Tessurix registrou p95 de ISR inferior ao do Next.js em ${wins} janelas de um minuto.</p>
<section><table><tr><th>Métrica da hora</th><th><strong>Tessurix</strong></th><th><b>Next.js ${escape(next)}</b></th></tr>
${['p50','p95','p99','max'].map(k=>row('ISR · '+k+' (ms)',r=>fmt(r.byRoute.ISR[k]))).join('')}
${row('Respostas ISR',r=>int(r.byRoute.ISR.count))}
${row('Versões do catálogo',r=>int(r.revisions))}
${row('Respostas STALE',r=>int(r.cache.STALE??0))}
${row('SSR · p95 (ms)',r=>fmt(r.byRoute.SSR.p95))}
${row('Sessão · p95 (ms)',r=>fmt(r.byRoute.session.p95))}
${row('Vazão total (req/s)',r=>fmt(r.rps))}
${row('Respostas válidas',r=>int(r.count))}
${row('Erros',r=>int(r.errorCount))}
</table></section>
<section><strong>━━ Tessurix</strong>　<b>┄┄ Next.js</b>　·　Minutos no eixo horizontal
${plot('ISR · p95 por minuto (ms)',isr,'ms')}
${plot('Todas as rotas · vazão por minuto (req/s)',w=>w.rps,'req/s')}
</section>
<details><summary>Consultar os 60 intervalos</summary><table><tr><th>Min</th><th>Tessurix p95 ISR (ms)</th><th>Next p95 ISR (ms)</th><th>Tessurix req/s</th><th>Next req/s</th></tr>
${windows.Tessurix.map((w,i)=>{const z=windows.Next[i];return `<tr><th>${i+1}</th><td>${fmt(isr(w))}</td><td>${fmt(isr(z))}</td><td>${fmt(w.rps)}</td><td>${fmt(z.rps)}</td></tr>`}).join('')}</table></details>
<h2>Como interpretar</h2>
<p>Dois servidores simultâneos em localhost, cada um com 16 clientes de carga fechada. SSR de mil pedidos (50%), catálogo ISR com validade de 60 s (25%) e quatro sessões sintéticas (25%). Tessurix usa Redis com cache local curto. Next.js usa o cache padrão de produção.</p>
<p>Os percentis globais medem respostas HTTP válidas. O p95 inclui HIT e STALE. A regeneração ocorre em segundo plano. Uma versão pode atender várias respostas STALE. A vazão depende da concorrência pela CPU e inclui as três rotas.</p>
<small>${escape(cpu)} · Node ${escape(node)} · Início ${escape(l.started)} · Fim ${escape(l.finished)}</small></main></html>`
writeFileSync(prefix+'.html',html)
console.log({wins,p95Reduction:100*(1-isr(l)/isr(n)),throughputRatio:l.rps/n.rps})

