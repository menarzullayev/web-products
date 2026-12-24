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
if(!E){var H=new Date().getHours();D.sun=H<5||H>20?'night':H<10?'morning':H<17?'day':'evening';
if(d.referrer.indexOf(location.origin+'/')!==0)D.arrive='';
var Q=function(u){return[].filter.call(d.querySelectorAll('a.calc-card,.recent a'),function(a){var r=a.getBoundingClientRect();return a.href===u&&r.bottom>0&&r.top<innerHeight&&r.width})[0]},
C=function(){return d.getElementById('cards')?null:d.getElementById('calculator')},
N=function(x,o){if(!x.viewTransition)return;if(D.motion==='reduced'){x.viewTransition.skipTransition();return}
x.viewTransition.ready.catch(function(){});var R=function(){if(o)o.style.viewTransitionName=''};
if(o){o.style.viewTransitionName='card';x.viewTransition.finished.then(R,R)}};
addEventListener('pageswap',function(x){var a=x.activation;N(x,a&&a.entry&&a.entry.url&&Q(a.entry.url)||C())});
addEventListener('pagereveal',function(x){var f=w.navigation&&navigation.activation&&navigation.activation.from;D.vt=C()?'in':'out';N(x,C()||f&&Q(f.url))})}
d.write('<link id="theme-css" rel="stylesheet" href="'+T[th]+'">');
})(document,window)`.replace(/\n/g, '');
}
