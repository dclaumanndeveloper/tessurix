// The look of hot-toast. :where() lets any class of the page win.
const pop = 'cubic-bezier(.175,.885,.32,1.275)'
const frames = (name: string, from: string, to: string) => `@keyframes tx-hot-${name}{0%{${from}}to{${to}}}`
export const hotToastStyle = (): string =>
  [
    ':where(.tx-hot-bar){display:flex;align-items:center;background:#fff;color:#363636;line-height:1.3;will-change:transform;box-shadow:0 3px 10px rgba(0,0,0,.1),0 3px 3px rgba(0,0,0,.05);max-width:350px;pointer-events:auto;padding:8px 10px;border-radius:8px}',
    '.tx-hot-text{display:flex;justify-content:center;margin:4px 10px;color:inherit;flex:1 1 auto;white-space:pre-line}',
    '.tx-hot-open{z-index:9999}.tx-hot-open>*{pointer-events:auto}',
    '.tx-hot-icon{position:relative;display:flex;justify-content:center;align-items:center;min-width:20px;min-height:20px}.tx-hot-icon>div+div{position:absolute}',
    `.tx-hot-own{position:relative;transform:scale(.6);opacity:.4;min-width:20px;animation:tx-hot-own .3s .12s ${pop} forwards}`,
    '.tx-hot-load{width:12px;height:12px;box-sizing:border-box;border:2px solid var(--b,#e0e0e0);border-right-color:var(--a,#616161);border-radius:100%;animation:tx-hot-turn 1s linear infinite}',
    `.tx-hot-check,.tx-hot-cross{width:20px;height:20px;opacity:0;border-radius:10px;position:relative;transform:rotate(45deg);animation:tx-hot-disc .3s .1s ${pop} forwards}`,
    '.tx-hot-check{background:var(--a,#61d345)}.tx-hot-cross{background:var(--a,#ff4b4b)}',
    '.tx-hot-check:after{content:"";box-sizing:border-box;animation:tx-hot-tick .2s .2s ease-out forwards;opacity:0;position:absolute;border:solid var(--b,#fff);border-width:0 2px 2px 0;bottom:6px;left:6px;height:10px;width:6px}',
    '.tx-hot-cross:after,.tx-hot-cross:before{content:"";animation:tx-hot-line .15s .15s ease-out forwards;position:absolute;border-radius:3px;opacity:0;background:var(--b,#fff);bottom:9px;left:4px;height:2px;width:12px}.tx-hot-cross:before{--r:90deg;animation-delay:.18s;transform:rotate(90deg)}',
    frames('own', 'transform:scale(.6);opacity:.4', 'transform:scale(1);opacity:1'),
    frames('turn', 'transform:rotate(0)', 'transform:rotate(1turn)'),
    frames('disc', 'transform:scale(0) rotate(45deg);opacity:0', 'transform:scale(1) rotate(45deg);opacity:1'),
    frames('line', 'transform:scale(0) rotate(var(--r,0deg));opacity:0', 'transform:scale(1) rotate(var(--r,0deg));opacity:1'),
    '@keyframes tx-hot-tick{0%{height:0;width:0;opacity:0}40%{height:0;width:6px;opacity:1}to{opacity:1;height:10px}}',
    ...['', '-'].flatMap((sign) => [
      frames('in' + sign, `transform:translate3d(0,${sign ? '' : '-'}200%,0) scale(.6);opacity:.5`, 'transform:translate3d(0,0,0) scale(1);opacity:1'),
      frames('out' + sign, 'transform:translate3d(0,0,-1px) scale(1);opacity:1', `transform:translate3d(0,${sign ? '' : '-'}150%,-1px) scale(.6);opacity:0`),
    ]),
    frames('show', 'opacity:0', 'opacity:1'),
    frames('hide', 'opacity:1', 'opacity:0'),
  ].join('')
