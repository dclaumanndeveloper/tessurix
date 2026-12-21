export const actions={
  favorite:{
    // Public demo: only changes a preference in the requesting browser.
    authorize:()=>true,
    validate:input=>input?.id===1 || input?.id===2,
    run({id},req,res){
      const current=/(?:^|; )tessurixFavorite=([12])(?:;|$)/.exec(req.headers.cookie??'')?.[1]
      const value=Number(current)===id?0:id
      res.setHeader('Set-Cookie','tessurixFavorite='+value+'; HttpOnly; SameSite=Strict; Path=/')
      return value
    }
  }
}
