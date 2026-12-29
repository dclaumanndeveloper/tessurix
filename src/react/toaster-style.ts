// The look of the toaster. The names of the attributes and of the variables are the ones that a project already changes in its CSS.
const T = '[data-sonner-toaster]'
const t = '[data-sonner-toast]'
const s = `${t}[data-styled=true]`
const dark = `${T}[data-sonner-theme=dark]`
const light = `${T}[data-sonner-theme=light]`
const shadow = '0 4px 12px rgba(0,0,0,.1)'

const margins = (dir: string, icon: string, svg: string, button: string, close: string, move: string) =>
  `html[dir=${dir}],${T}[dir=${dir}]{--toast-icon-margin-start:${icon.replace(' ', ';--toast-icon-margin-end:')};--toast-svg-margin-start:${svg.replace(' ', ';--toast-svg-margin-end:')};--toast-button-margin-start:${button.replace(' ', ';--toast-button-margin-end:')};--toast-close-button-start:${close.replace(' ', ';--toast-close-button-end:')};--toast-close-button-transform:translate(${move},-35%)}`
const colors = (names: Record<string, string>) =>
  Object.entries(names)
    .map(([name, values]) => values.split('|').map((value, at) => `--${name}-${['bg', 'border', 'text'][at]}:${/^[#v]/.test(value) ? value : `hsl(${value})`}`).join(';'))
    .join(';')
const swipes = { left: ['X', '-'], right: ['X', '+'], up: ['Y', '-'], down: ['Y', '+'] }

export const toasterStyle = (): string =>
  [
    margins('ltr', '-3px 4px', '-1px 0px', 'auto 0', '0 unset', '-35%'),
    margins('rtl', '4px -3px', '0px -1px', '0 auto', 'unset 0', '35%'),
    `${T}{position:fixed;width:var(--width);font-family:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica Neue,Arial,Noto Sans,sans-serif,Apple Color Emoji,Segoe UI Emoji,Segoe UI Symbol,Noto Color Emoji;${[99, 97.3, 95.1, 93, 90.9, 88.7, 85.8, 78, 56.1, 52.3, 43.5, 9].map((value, at) => `--gray${at + 1}:hsl(0,0%,${value}%)`).join(';')};--border-radius:8px;box-sizing:border-box;padding:0;margin:0;list-style:none;outline:none;z-index:999999999;transition:transform .4s ease}`,
    ...['right', 'left'].map((x) => `${T}[data-x-position=${x}]{${x}:var(--offset-${x})}${t}[data-x-position=${x}]{${x}:0}`),
    `${T}[data-x-position=center]{left:50%;transform:translateX(-50%)}`,
    ...['top', 'bottom'].map((y) => `${T}[data-y-position=${y}]{${y}:var(--offset-${y})}`),
    `${t}{--y:translateY(100%);--lift-amount:calc(var(--lift)*var(--gap));z-index:var(--z-index);position:absolute;opacity:0;transform:var(--y);touch-action:none;transition:transform .4s,opacity .4s,height .4s,box-shadow .2s;box-sizing:border-box;outline:none;overflow-wrap:anywhere}`,
    `${s}{padding:16px;background:var(--normal-bg);border:1px solid var(--normal-border);color:var(--normal-text);border-radius:var(--border-radius);box-shadow:${shadow};width:var(--width);font-size:13px;display:flex;align-items:center;gap:6px}`,
    `${t}:focus-visible{box-shadow:${shadow},0 0 0 2px rgba(0,0,0,.2)}`,
    `${t}[data-y-position=top]{top:0;--y:translateY(-100%);--lift:1}${t}[data-y-position=bottom]{bottom:0;--lift:-1}`,
    `${s} [data-description]{font-weight:400;line-height:1.4;color:#3f3f3f}[data-rich-colors=true]${s} [data-description]{color:inherit}${dark} [data-description]{color:hsl(0,0%,91%)}`,
    `${s} [data-title]{font-weight:500;line-height:1.5;color:inherit}`,
    `${s} [data-icon]{display:flex;height:16px;width:16px;position:relative;justify-content:flex-start;align-items:center;flex-shrink:0;margin-left:var(--toast-icon-margin-start);margin-right:var(--toast-icon-margin-end)}`,
    `${t}[data-promise=true] [data-icon]>svg{opacity:0;transform:scale(.8);transform-origin:center;animation:sonner-fade-in .3s ease forwards}`,
    `${s} [data-icon]>*{flex-shrink:0}${s} [data-icon] svg{margin-left:var(--toast-svg-margin-start);margin-right:var(--toast-svg-margin-end)}`,
    `${s} [data-content]{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}`,
    `${s} [data-button]{border-radius:4px;padding-left:8px;padding-right:8px;height:24px;font-size:12px;color:var(--normal-bg);background:var(--normal-text);margin-left:var(--toast-button-margin-start);margin-right:var(--toast-button-margin-end);border:none;font-weight:500;cursor:pointer;outline:none;display:flex;align-items:center;flex-shrink:0;transition:opacity .4s,box-shadow .2s}`,
    `${s} [data-button]:focus-visible{box-shadow:0 0 0 2px rgba(0,0,0,.4)}`,
    `${s} [data-cancel]{color:var(--normal-text);background:rgba(0,0,0,.08)}${dark} ${s} [data-cancel]{background:rgba(255,255,255,.3)}`,
    `${s} [data-close-button]{position:absolute;left:var(--toast-close-button-start);right:var(--toast-close-button-end);top:0;height:20px;width:20px;display:flex;justify-content:center;align-items:center;padding:0;color:var(--normal-text);background:var(--normal-bg);border:1px solid var(--normal-border);transform:var(--toast-close-button-transform);border-radius:50%;cursor:pointer;z-index:1;transition:opacity .1s,background .2s,border-color .2s}`,
    `${s} [data-close-button]:focus-visible{box-shadow:${shadow},0 0 0 2px rgba(0,0,0,.2)}${s} [data-disabled=true]{cursor:not-allowed}`,
    `${s}:hover [data-close-button]:hover{background:var(--gray2);border-color:var(--gray5)}`,
    // What is around a toast still counts as it, so it does not close under the pointer.
    `${t}[data-swiping=true]:before{content:"";position:absolute;left:-100%;right:-100%;height:100%;z-index:-1}`,
    `${t}[data-y-position=top][data-swiping=true]:before{bottom:50%;transform:scaleY(3) translateY(50%)}${t}[data-y-position=bottom][data-swiping=true]:before{top:50%;transform:scaleY(3) translateY(-50%)}`,
    `${t}[data-swiping=false][data-removed=true]:before{content:"";position:absolute;inset:0;transform:scaleY(2)}`,
    `${t}[data-expanded=true]:after{content:"";position:absolute;left:0;height:calc(var(--gap) + 1px);bottom:100%;width:100%}`,
    `${t}[data-mounted=true]{--y:translateY(0);opacity:1}`,
    `${t}[data-expanded=false][data-front=false]{--scale:var(--toasts-before)*.05 + 1;--y:translateY(calc(var(--lift-amount)*var(--toasts-before))) scale(calc(-1*var(--scale)));height:var(--front-toast-height)}`,
    `${t}>*{transition:opacity .4s}${t}[data-expanded=false][data-front=false][data-styled=true]>*{opacity:0}`,
    `${t}[data-visible=false]{opacity:0;pointer-events:none}`,
    `${t}[data-mounted=true][data-expanded=true]{--y:translateY(calc(var(--lift)*var(--offset)));height:var(--initial-height)}`,
    `${t}[data-removed=true][data-front=true][data-swipe-out=false]{--y:translateY(calc(var(--lift)*-100%));opacity:0}`,
    `${t}[data-removed=true][data-front=false][data-swipe-out=false][data-expanded=true]{--y:translateY(calc(var(--lift)*var(--offset) + var(--lift)*-100%));opacity:0}`,
    `${t}[data-removed=true][data-front=false][data-swipe-out=false][data-expanded=false]{--y:translateY(40%);opacity:0;transition:transform .5s,opacity .2s}`,
    `${t}[data-removed=true][data-front=false]:before{height:calc(var(--initial-height) + 20%)}`,
    `${t}[data-swiping=true]{transform:var(--y) translateY(var(--swipe-amount-y,0px)) translateX(var(--swipe-amount-x,0px));transition:none}`,
    `${t}[data-swiped=true]{-webkit-user-select:none;user-select:none}`,
    ...Object.entries(swipes).map(([to, [axis, sign]]) => {
      const at = `transform:var(--y) translate${axis}(`
      const from = `var(--swipe-amount-${axis?.toLowerCase()})`
      return `${t}[data-swipe-out=true][data-swipe-direction=${to}]{animation:swipe-out-${to} .2s ease-out forwards}@keyframes swipe-out-${to}{0%{${at}${from});opacity:1}to{${at}calc(${from} ${sign} 100%));opacity:0}}`
    }),
    `@media (max-width:600px){${T}{position:fixed;right:var(--mobile-offset-right);left:var(--mobile-offset-left);width:100%}${T}[dir=rtl]{left:calc(var(--mobile-offset-left)*-1)}${T} ${t}{left:0;right:0;width:calc(100% - var(--mobile-offset-left)*2)}${T}[data-x-position=left]{left:var(--mobile-offset-left)}${T}[data-y-position=bottom]{bottom:var(--mobile-offset-bottom)}${T}[data-y-position=top]{top:var(--mobile-offset-top)}${T}[data-x-position=center]{left:var(--mobile-offset-left);right:var(--mobile-offset-right);transform:none}}`,
    `${light}{${colors({ normal: '#fff|var(--gray4)|var(--gray12)', success: '143,85%,96%|145,92%,87%|140,100%,27%', info: '208,100%,97%|221,91%,93%|210,92%,45%', warning: '49,100%,97%|49,91%,84%|31,92%,45%', error: '359,100%,97%|359,100%,94%|360,100%,45%' })}}`,
    `${light} ${t}[data-invert=true]{${colors({ normal: '#000|0,0%,20%|var(--gray1)' })}}${dark} ${t}[data-invert=true]{${colors({ normal: '#fff|var(--gray3)|var(--gray12)' })}}`,
    `${dark}{--normal-bg-hover:hsl(0,0%,12%);--normal-border-hover:hsl(0,0%,25%);${colors({ normal: '#000|0,0%,20%|var(--gray1)', success: '150,100%,6%|147,100%,12%|150,86%,65%', info: '215,100%,6%|223,43%,17%|216,87%,65%', warning: '64,100%,6%|60,100%,9%|46,87%,65%', error: '358,76%,10%|357,89%,16%|358,100%,81%' })}}`,
    `${dark} ${t} [data-close-button]{background:var(--normal-bg);border-color:var(--normal-border);color:var(--normal-text)}${dark} ${t} [data-close-button]:hover{background:var(--normal-bg-hover);border-color:var(--normal-border-hover)}`,
    ...['success', 'info', 'warning', 'error'].map((type) => {
      const one = `[data-rich-colors=true]${t}[data-type=${type}]`
      return `${one},${one} [data-close-button]{background:var(--${type}-bg);border-color:var(--${type}-border);color:var(--${type}-text)}`
    }),
    '.sonner-loading-wrapper{--size:16px;height:var(--size);width:var(--size);position:absolute;inset:0;z-index:10}.sonner-loading-wrapper[data-visible=false]{transform-origin:center;animation:sonner-fade-out .2s ease forwards}',
    '.sonner-spinner{position:relative;top:50%;left:50%;height:var(--size);width:var(--size)}',
    '.sonner-loading-bar{animation:sonner-spin 1.2s linear calc(var(--i)*.1s - 1.2s) infinite;transform:rotate(calc(var(--i)*30deg)) translate(146%);background:var(--gray11);border-radius:6px;height:8%;left:-10%;position:absolute;top:-3.9%;width:24%}',
    '@keyframes sonner-fade-in{0%{opacity:0;transform:scale(.8)}to{opacity:1;transform:scale(1)}}@keyframes sonner-fade-out{0%{opacity:1;transform:scale(1)}to{opacity:0;transform:scale(.8)}}@keyframes sonner-spin{0%{opacity:1}to{opacity:.15}}',
    `@media (prefers-reduced-motion){${t},${t}>*,.sonner-loading-bar{transition:none!important;animation:none!important}}`,
    '.sonner-loader{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);transform-origin:center;transition:opacity .2s,transform .2s}.sonner-loader[data-visible=false]{opacity:0;transform:scale(.8) translate(-50%,-50%)}',
  ].join('')
