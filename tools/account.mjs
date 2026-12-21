import {accountFor,newSecret,factor} from '../ssr/auth.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import {createInterface} from 'node:readline/promises'
import {Writable} from 'node:stream'
if(!process.stdin.isTTY) throw Error('Use um terminal interativo')
const name=process.argv[2]
if(!name) throw Error('Use pnpm auth:init nome')
const output=new Writable({write(_chunk,_enc,done){done()}})
const rl=createInterface({input:process.stdin,output,terminal:true})
try{
  process.stdout.write('Senha local (14 a 256 caracteres, entrada oculta): ')
  const password=await rl.question('')
  process.stdout.write('\nRepita a senha: ')
  if(password!==await rl.question('')) throw Error('Senhas diferentes')
  const secret=newSecret()
  const totp=factor(name,secret)
  process.stdout.write('\nTessurix '+name+' · TOTP 30s, 6 dígitos. Guarde a chave no autenticador: '+secret+'\nConfirme o código: ')
  const token=await rl.question('')
  if(totp.validate({token,window:1})===null) throw Error('Código inválido')
  const account=await accountFor(name,password,secret)
  await mkdir('.tessurix/users',{recursive:true})
  await writeFile('.tessurix/users/'+Buffer.from(name).toString('hex')+'.json',JSON.stringify(account),{flag:'wx',mode:0o600})
  console.log('\nConta criada. Reinicie o servidor.')
}finally{rl.close()}

