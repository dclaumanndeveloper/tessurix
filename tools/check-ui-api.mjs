import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import * as ui from '../dist/ui.js'
const imports=JSON.parse(await readFile('tools/shadcn-imports.json','utf8'))
const {components,source}=JSON.parse(await readFile('tools/shadcn-catalog.json','utf8'))
const cli=JSON.parse(execFileSync(process.execPath,['tools/tessurix.mjs','list','--json'],{encoding:'utf8'}))
assert.deepEqual(Object.keys(imports).sort(),[...components].sort())
const rows=[]
for(const slug of components){
 const mod=await import('../dist/ui-kit/'+slug+'.js')
 // biome-ignore lint/performance/noDynamicNamespaceImportAccess: compares every export
 const exposed=Object.keys(mod).filter(k=>typeof mod[k]==='function'&&typeof ui[k]==='function')
 assert(exposed.length&&cli.includes(slug),slug)
 const missing=imports[slug].filter(name=>!exposed.includes(name))
 rows.push({slug,exposed,missing,source:source+'/base/'+slug,status:!imports[slug].length?'manual':missing.length?'different':'sample'})
}
const count=status=>rows.filter(row=>row.status===status).length
const intro=[
 '# Tessurix UI · verificação do catálogo e da API',
 '',
 'Referência consultada em [All Components]('+source+'). Os '+rows.length+' componentes possuem módulo, exportação pública e entrada na CLI. Adicionais na CLI incluem '+cli.filter(k=>!components.includes(k)).join(', ')+'.',
 '',
 'A amostra de imports documentados encontrou diferenças de nomes em '+count('different')+' componentes. Em '+count('sample')+' os nomes da amostra existem. Outros '+count('manual')+' exigem análise manual. A comparação usa identificadores de exemplos, sem inferir equivalência de propriedades, eventos, teclado ou aparência. Uma diferença pode refletir um recurso implementado por props. Não é uma contagem de funcionalidades ausentes.',
 '',
 'O Accordion usa items, defaultOpen e onChange. Dialog recebe trigger, title e children. Select recebe options e pode usar o Combobox. Consumidores de APIs compostas precisam adaptar a implementação. Data Table e Date Picker são exemplos de composição no site. Typography reúne padrões tipográficos.',
 '',
 'As referências locais estão em tools/shadcn-catalog.json e tools/shadcn-imports.json. Atualize ambas antes de comparar com outra revisão do site. Execute node tools/check-ui-api.mjs após o build.',
 '',
 '| Componente | Exports Tessurix | Nomes da amostra sem export homônimo |',
 '| --- | --- | --- |'
]
await writeFile('UI-PARIDADE.md',[...intro,...rows.map(r=>'| ['+r.slug+']('+r.source+') | '+r.exposed.join(', ')+' | '+(r.missing.join(', ')||(r.status==='manual'?'Revisão manual':'Nenhum na amostra'))+' |')].join('\n')+'\n')
console.log({components:rows.length,different:count('different'),sample:count('sample'),manual:count('manual')})
