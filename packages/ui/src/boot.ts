/**
 * Inline script for <head>: applies the visitor's look before the first paint and
 * downloads only the active theme. Kept in plain ES5-style text because it is not bundled.
 */
export function bootScript(o: { themes: Record<string, string>; theme: string; embed: boolean }) {
  return `(function(d,w){
var e=d.documentElement,T=${JSON.stringify(o.themes)},E=${o.embed},s={},v={},q;
try{if(!E)s=JSON.parse(localStorage.getItem('wp.settings'))||{}}catch(_){}
try{q=new URLSearchParams(E?location.search:location.hash.slice(1));
var t=q.get('_theme'),a=q.get('_accent'),m=q.get('_mode');
if(T.hasOwnProperty(t))v.theme=t;if(/^[0-5]$/.test(a))v.accent=a;if(/^(light|dark)$/.test(m))v.mode=m}catch(_){}
w.__wp={over:v,themes:T,theme:'${o.theme}',embed:E};
function g(k,x,r){var y=v[k]||s[k];return typeof y==='string'&&r.test(y)?y:x}
function on(k,m){var y=g(k,'system',/^(on|off|system)$/);return y==='system'?matchMedia(m).matches:y==='on'}
var th=g('theme','auto',/^[a-z]+$/);if(!T.hasOwnProperty(th))th='${o.theme}';
var mo=g('mode','system',/^(light|dark)$/),D=e.dataset;
D.theme=th;D.mode=mo==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):mo;
D.accent=g('accent','0',/^[0-5]$/);D.text=g('text','normal',/^(large|xlarge)$/);D.density=g('density','comfortable',/^compact$/);
D.contrast=on('contrast','(prefers-contrast: more)')?'high':'normal';
D.motion=on('motion','(prefers-reduced-motion: reduce)')?'reduced':'full';D.js='';
d.write('<link id="theme-css" rel="stylesheet" href="'+T[th]+'">');
})(document,window)`.replace(/\n/g, '');
}
