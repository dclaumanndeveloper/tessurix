import {h,signal,controlled} from '../runtime.js'
import {reactView,react as r} from '../interop.js'
import * as Select from '@radix-ui/react-select'
import {ComposedChart,Bar,Line,XAxis,YAxis,Tooltip,ResponsiveContainer} from 'recharts'
import {Sidebar,DataTable,Chart,Button} from '../ui.js'
export const title='Composição avançada · Tessurix UI'
export default function Advanced(){
 const choice=signal('Design')
 const options=['Design','Produto','Engenharia']
 const values=options.map((name,i)=>({name,value:i+2,goal:i+3}))
 const rows=options.flatMap((name,i)=>[[name,i+1],[name,i+5]])
 const columns=['Área','Pontos']
 return <main class="tx-stack p-6 max-w-3xl mx-auto">
 <h1>{title}</h1>
 <div class="tx-row"><Sidebar label="Primeiro painel">Projetos</Sidebar><Sidebar label="Segundo painel">Pessoas</Sidebar></div>
 <h2>Área</h2>
 {reactView(()=>r(Select.Root,{value:choice.get(),onValueChange:choice.set},
 r(Select.Trigger,{'aria-label':'Escolha uma área',className:'tx-btn outline'},r(Select.Value),r(Select.Icon)),
 r(Select.Portal,null,r(Select.Content,{className:'tx-panel',position:'popper'},r(Select.Viewport,null,
 r(Select.Group,null,r(Select.Label,null,'Áreas'),...options.map(name=>r(Select.Item,{key:name,value:name,className:'tx-btn ghost'},r(Select.ItemText,null,name),r(Select.ItemIndicator,null,'✓')))))))),
 <span>{choice.get()}</span>,choice.bind(v=>v))}
 {controlled(choice,value=><Button onClick={()=>choice.set(options[(options.indexOf(value)+1)%options.length]!)}>Avançar de {value}</Button>)}
 <Chart title="Pontos e metas" values={values} series={[{label:'Meta',values:values.map(d=>d.goal)}]} plot={reactView(()=>r(ResponsiveContainer,{width:'100%',height:260},r(ComposedChart,{data:values,title:'Pontos e metas'},r(XAxis,{dataKey:'name',stroke:'currentColor',tick:{fill:'currentColor'}}),r(YAxis,{stroke:'currentColor',tick:{fill:'currentColor'}}),r(Tooltip),r(Bar,{dataKey:'value',fill:'#7251bf',isAnimationActive:false}),r(Line,{dataKey:'goal',stroke:'#15867a',isAnimationActive:false}))))}/>
 <DataTable caption="Por área" columns={columns} rows={rows} groupBy={0} editable={[1]} onEdit={(row,col,value)=>{rows[row]![col]=value}}/>
 <DataTable caption="Sob demanda" renderCell={value=><strong>{value}</strong>} columns={columns} rows={rows.slice(0,2)} pageSize={2} remote={async({page,pageSize,query,sort,descending,signal})=>{
 await new Promise(resolve=>setTimeout(resolve,query==='atrasado'?350:20))
 signal.throwIfAborted()
 const filtered=rows.filter(row=>row.join(' ').toLowerCase().includes(query.toLowerCase()))
 if(sort>=0)filtered.sort((a,b)=>String(a[sort]).localeCompare(String(b[sort]),'pt-BR',{numeric:true})*(descending?-1:1))
 return {total:filtered.length,rows:filtered.slice(page*pageSize,(page+1)*pageSize)}
 }}/>
 </main>
}
