// The look and the movement of the drawer. The names of the attributes are the ones that a project already uses in its CSS.
const D = '[data-vaul-drawer]'
const O = '[data-vaul-overlay]'
const H = '[data-vaul-handle]'
const snaps = (is: boolean) => `[data-vaul-snap-points=${is}]`
const time = '.5s'
const curve = 'cubic-bezier(.32,.72,0,1)'
const away = 'var(--initial-transform,100%)'

const side = (name: string, vertical: boolean, sign: 1 | -1) => {
  const me = `${D}[data-vaul-drawer-direction=${name}]`
  const at = (place: string) => (vertical ? `translate3d(0,${place},0)` : `translate3d(${place},0,0)`)
  const out = at(sign > 0 ? away : `calc(${away}*-1)`)
  const [start, end, length] = vertical ? ['top', 'bottom', 'height'] : ['left', 'right', 'width']
  const [near, far] = vertical ? ['left', 'right'] : ['top', 'bottom']
  return `${me}${snaps(false)}[data-state=open]{animation-name:vaul-from-${name}}
${me}${snaps(false)}[data-state=closed]{animation-name:vaul-to-${name}}
${me}${snaps(true)}{transform:${out}}
${me}[data-vaul-delayed-snap-points=true]{transform:${at('var(--snap-point-height,0)')}}
${me}::after{${sign > 0 ? start : end}:100%;${sign > 0 ? end : start}:initial;${near}:0;${far}:0;${length}:200%}
@keyframes vaul-from-${name}{from{transform:${out}}to{transform:translate3d(0,0,0)}}
@keyframes vaul-to-${name}{to{transform:${out}}}`
}

export const css = (): string => `${D}{touch-action:none;will-change:transform;transition:transform ${time} ${curve};animation-duration:${time};animation-timing-function:${curve}}
${side('bottom', true, 1)}
${side('top', true, -1)}
${side('left', false, -1)}
${side('right', false, 1)}
${D}:not([data-vaul-custom-container=true])::after{content:'';position:absolute;background:inherit}
${O}${snaps(false)}{animation-duration:${time};animation-timing-function:${curve}}
${O}${snaps(false)}[data-state=open]{animation-name:vaul-fade-in}
${O}[data-state=closed]{animation-name:vaul-fade-out}
${O}${snaps(true)}{opacity:1;transition:opacity ${time} ${curve}}
${O}${snaps(true)}:not([data-vaul-snap-points-overlay=true]):not([data-state=closed]){opacity:0}
${O}[data-vaul-snap-points-overlay=true]{opacity:1}
${D}:focus{outline:none}
[data-vaul-animate=false]{animation:none!important}
${H}{display:block;position:relative;opacity:.7;background:#e2e2e4;margin-left:auto;margin-right:auto;height:5px;width:32px;border-radius:1rem;touch-action:pan-y}
${H}:active,${H}:hover{opacity:1}
[data-vaul-handle-hitarea]{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:max(100%,2.75rem);height:max(100%,2.75rem);touch-action:inherit}
@media (hover:hover) and (pointer:fine){${D}{-webkit-user-select:none;user-select:none}}
@keyframes vaul-fade-in{from{opacity:0}to{opacity:1}}
@keyframes vaul-fade-out{to{opacity:0}}`
