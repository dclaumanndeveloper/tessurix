try{
  const theme=localStorage.getItem('tessurix-theme')
  if(['light','dark','contrast'].includes(theme)) document.documentElement.dataset.theme=theme
}catch{}
