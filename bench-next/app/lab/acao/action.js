'use server'
import {cookies} from 'next/headers'
export async function favorite({id}){
  if(id!==1 && id!==2) throw Error('Invalid id')
  const store=await cookies()
  const value=Number(store.get('nextFavorite')?.value)===id?0:id
  store.set('nextFavorite',String(value),{httpOnly:true,sameSite:'strict',path:'/'})
  return value
}
