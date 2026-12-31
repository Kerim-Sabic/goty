// The Studio V2 page: one self-contained HTML file. It loads nothing from the
// network or the disk, and its Content-Security-Policy stops it from connecting
// anywhere. tools/studio-ui.mjs is the script that drives it.
import {createHash} from 'node:crypto'

const CSS=String.raw`
*{box-sizing:border-box}
:root{color-scheme:light dark;
 --ink:#101A2B;--ink-2:#44536B;--ink-3:#5C6A82;--plane:#EEF3FA;--surface:#FFFFFF;--raised:#F5F8FC;--line:#D6DFEB;--line-2:#AEBBCF;
 --gold:#FFC21A;--gold-hi:#FFD65C;--gold-lip:#D99400;--focus:#6C4DF6;
 --a:#1369C4;--b:#F28C28;--grid:#E3E9F2;--axis:#B5C1D3;
 --ok:#0B6B53;--ok-bg:#E3F7F1;--bad:#A8271B;--bad-bg:#FFE9E6;--off:#5C6A82;--off-bg:#E9EEF5;
 --tab-on:#101A2B;--tab-on-ink:#FFFFFF;--shadow:0 1px 2px rgba(16,26,43,.06),0 8px 24px rgba(16,26,43,.06)}
@media (prefers-color-scheme:dark){:root{
 --ink:#EEF3FA;--ink-2:#B4C0D4;--ink-3:#93A1B8;--plane:#0B1220;--surface:#131D30;--raised:#18243A;--line:#26344C;--line-2:#42536F;
 --a:#338CED;--b:#E76624;--grid:#1F2B42;--axis:#42536F;
 --ok:#6BE0C2;--ok-bg:#12352F;--bad:#FF9A8E;--bad-bg:#3F1E1D;--off:#93A1B8;--off-bg:#1D2940;
 --tab-on:#FFC21A;--tab-on-ink:#101A2B;--shadow:0 1px 2px rgba(0,0,0,.3)}}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--plane);color:var(--ink);font:400 1rem/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
h1,h2,h3,.figure,.brand-name{font-family:Bricolage,system-ui,sans-serif;font-weight:800;letter-spacing:-.022em;line-height:1.12;margin:0}
h1{font-size:clamp(1.65rem,1.1rem + 2.4vw,2.6rem);max-width:21ch}
h2{font-size:1.3rem}
h3{font-size:1.05rem}
p{margin:0}
.label,button,select,input,textarea,th,.tag,dt,.tabs,.chip,summary{font-family:Onest,system-ui,sans-serif;font-weight:600}
button,select,input,textarea{font-size:1rem;color:inherit}
:focus-visible{outline:3px solid var(--focus);outline-offset:2px;border-radius:6px}
.skip{position:absolute;left:-999px;top:8px;background:var(--surface);padding:10px 14px;border-radius:10px;z-index:9}
.skip:focus{left:8px}
.wrap{max-width:1180px;margin:0 auto;padding:0 20px}
.top{background:var(--surface);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 24px;padding-top:12px;padding-bottom:12px}
.brand{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 10px}
.brand-name{font-size:1.45rem}
.brand-tag{font-family:Onest,system-ui,sans-serif;font-weight:600;font-size:.8rem;letter-spacing:.08em;text-transform:uppercase;background:var(--gold);color:#101A2B;border-radius:6px;padding:2px 8px;box-shadow:0 2px 0 var(--gold-lip)}
.tabs{display:flex;flex-wrap:wrap;gap:4px;background:var(--raised);border:1px solid var(--line);border-radius:14px;padding:4px;flex:1 1 320px;max-width:560px;min-width:0}
.tabs button{flex:1;overflow-wrap:break-word;min-height:44px;
border:0;border-radius:10px;background:transparent;color:var(--ink-2);padding:6px 10px;cursor:pointer;line-height:1.15}
.tabs button:hover{color:var(--ink)}
.tabs button[aria-selected=true]{background:var(--tab-on);color:var(--tab-on-ink)}
main{padding:28px 0 56px}
[role=tabpanel]{display:grid;grid-template-columns:minmax(0,1fr);gap:20px}
[role=tabpanel][hidden]{display:none}
.lead{font-size:1.1rem;color:var(--ink-2);max-width:64ch;margin-top:12px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:22px;box-shadow:var(--shadow);min-width:0}
.card>h2{margin-bottom:6px}
.note{color:var(--ink-2);font-size:.95rem;max-width:72ch}
.small{font-size:.875rem;color:var(--ink-3)}
.row{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.spread{justify-content:space-between}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;min-width:44px;padding:8px 16px;border-radius:12px;border:1px solid var(--line-2);background:var(--surface);color:var(--ink);cursor:pointer;text-decoration:none;line-height:1.2}
.btn:hover{background:var(--raised)}
.btn:active{transform:translateY(1px)}
.btn.primary{background:linear-gradient(var(--gold-hi),var(--gold));border-color:var(--gold-lip);color:#101A2B;box-shadow:0 3px 0 var(--gold-lip)}
.btn.primary:active{box-shadow:0 1px 0 var(--gold-lip);transform:translateY(2px)}
.btn.quiet{border-color:transparent;background:transparent;color:var(--ink-2)}
.btn.quiet:hover{background:var(--raised);color:var(--ink)}
.btn[disabled]{opacity:.5;cursor:default;transform:none}
.seg{display:inline-flex;flex-wrap:wrap;gap:4px;background:var(--raised);border:1px solid var(--line);border-radius:12px;padding:3px}
.seg button{min-height:44px;border:0;background:transparent;color:var(--ink-2);border-radius:9px;padding:6px 12px;cursor:pointer}
.seg button[aria-pressed=true],.seg button[aria-checked=true]{background:var(--surface);color:var(--ink);box-shadow:0 0 0 1px var(--line-2)}
.chip{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:6px 14px;border-radius:999px;border:1px solid var(--line-2);background:var(--surface);color:var(--ink);cursor:pointer}
.chip[aria-pressed=true]{background:var(--tab-on);color:var(--tab-on-ink);border-color:var(--tab-on)}
.chip .n{font-weight:600;opacity:.75;font-variant-numeric:tabular-nums}
.key{display:inline-block;width:18px;height:3px;border-radius:2px;vertical-align:middle;margin-right:8px}
.key.a{background:var(--a)}.key.b{background:var(--b)}

/* Score lab */
.ruler-box{margin-top:14px}
#strip{display:block;width:100%;height:86px;overflow:visible}
.ruler{position:relative;height:74px;border-radius:12px;background:linear-gradient(var(--gold-hi),var(--gold) 60%,#F2B000);box-shadow:inset 0 -4px 0 var(--gold-lip),inset 0 1px 0 #FFEBAD}
.ruler svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.ruler input{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;background:transparent;-webkit-appearance:none;appearance:none;cursor:ew-resize;touch-action:pan-y}
.ruler input:focus-visible{outline-offset:4px;border-radius:12px}
.ruler input::-webkit-slider-runnable-track{height:74px;background:transparent}
.ruler input::-moz-range-track{height:74px;background:transparent}
.ruler input::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:44px;height:74px;border:2px solid #101A2B;border-radius:10px;background:linear-gradient(#101A2B,#101A2B) center/2px 100% no-repeat,rgba(255,255,255,.34);box-shadow:0 2px 6px rgba(16,26,43,.35)}
.ruler input::-moz-range-thumb{width:40px;height:70px;border:2px solid #101A2B;border-radius:10px;background:linear-gradient(#101A2B,#101A2B) center/2px 100% no-repeat,rgba(255,255,255,.34);box-shadow:0 2px 6px rgba(16,26,43,.35)}
.readout{margin-top:14px}
.readout output{font-family:Bricolage,system-ui,sans-serif;font-weight:800;font-size:2rem;min-width:4.2ch;text-align:center;line-height:1}
.readout .btn{font-size:1.3rem;padding:0;width:44px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(250px,100%),1fr));gap:16px}
.tile h3{display:flex;align-items:center;font-family:Onest,system-ui,sans-serif;font-weight:600;font-size:1rem;letter-spacing:0;color:var(--ink-2)}
.tile .figure{font-size:clamp(2.6rem,2rem + 3vw,3.5rem);margin-top:8px}
.tile .unit{color:var(--ink-2);font-size:.95rem}
.tile dl{margin:14px 0 0;display:grid;gap:6px;border-top:1px solid var(--line);padding-top:12px}
.tile dl div{display:flex;justify-content:space-between;gap:12px}
.tile dt{color:var(--ink-2);font-size:.95rem;font-weight:600}
.tile dd{margin:0;font-family:Onest,system-ui,sans-serif;font-weight:600;font-variant-numeric:tabular-nums}
.chart{position:relative;margin-top:10px}
.chart svg{display:block;width:100%;touch-action:pan-y;cursor:crosshair}
.chart text{font:600 12px Onest,system-ui,sans-serif;fill:var(--ink-3);font-variant-numeric:tabular-nums}
.chart .mark{fill:var(--ink);paint-order:stroke;stroke:var(--surface);stroke-width:4px;stroke-linejoin:round}
.tip{position:absolute;top:0;left:0;pointer-events:none;background:var(--ink);color:var(--surface);border-radius:10px;padding:8px 10px;font-size:.875rem;line-height:1.35;white-space:nowrap;box-shadow:var(--shadow);z-index:2}
.tip b{font-family:Onest,system-ui,sans-serif;font-weight:600;font-variant-numeric:tabular-nums}
.tip[hidden]{display:none}
.legend{display:flex;flex-wrap:wrap;gap:6px 18px;color:var(--ink-2);font-size:.95rem}
.scroll{overflow:auto;max-height:420px;border:1px solid var(--line);border-radius:12px;margin-top:12px}
.scroll.all{max-height:none}
#strip text{font:600 12px Onest,system-ui,sans-serif;fill:var(--ink-2)}
table{border-collapse:collapse;width:100%;font-size:.95rem}
th,td{text-align:right;padding:9px 12px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums;white-space:nowrap}
th:first-child,td:first-child{text-align:left;white-space:normal}
thead th{position:sticky;top:0;background:var(--raised);color:var(--ink-2);font-size:.85rem;z-index:1}
tbody tr:last-child td{border-bottom:0}
tr.on td{background:var(--raised)}
.method{display:grid;gap:10px;padding-left:1.1em;margin:10px 0 0;max-width:78ch}
.method li{padding-left:4px}
code,.mono{font-family:ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;font-size:.9em}
code,.figure{overflow-wrap:anywhere}
.check{display:flex;gap:10px;align-items:flex-start;border-radius:12px;padding:12px 14px;background:var(--off-bg);color:var(--ink-2)}
.check[data-state=ok]{background:var(--ok-bg);color:var(--ok)}
.check[data-state=bad]{background:var(--bad-bg);color:var(--bad)}
.check .icon{font-family:Onest,system-ui,sans-serif;font-weight:600;flex:none}

/* Calculator */
.calc{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:start}
.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(215px,100%),1fr));gap:14px 18px}
.field{display:flex;flex-direction:column}
.field label{display:block;color:var(--ink);flex:1}
.field .help{display:block;color:var(--ink-3);font-size:.875rem;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;font-weight:400}
.field .in{display:flex;align-items:center;margin-top:6px;border:1px solid var(--line-2);border-radius:12px;background:var(--surface);overflow:hidden}
.field .in:focus-within{outline:3px solid var(--focus);outline-offset:2px}
.field input{flex:1;min-width:0;min-height:46px;border:0;background:transparent;padding:8px 12px;font-variant-numeric:tabular-nums;outline:0}
.field .unit{padding:0 12px;color:var(--ink-3);font-family:Onest,system-ui,sans-serif;font-weight:600;font-size:.9rem;white-space:nowrap}
.field .error{color:var(--bad);font-size:.875rem;min-height:1.2em}
.field[data-bad] .in{border-color:var(--bad)}
.result{overflow-x:auto}
.result .figure{font-size:clamp(2.6rem,2rem + 3vw,3.6rem);margin-top:6px}

.result .figure[data-sign=minus]{color:var(--bad)}
.ledger{width:100%;margin-top:14px}
.ledger td{white-space:normal;padding:9px 0}
.ledger td:last-child{padding-left:12px;white-space:nowrap;font-family:Onest,system-ui,sans-serif;font-weight:600}
.ledger tr.total td{border-top:2px solid var(--ink);border-bottom:0;font-family:Onest,system-ui,sans-serif;font-weight:600}
.ledger .sub{display:block;color:var(--ink-3);font-size:.85rem}
.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:12px;margin-top:16px}
.pair>div{background:var(--raised);border:1px solid var(--line);border-radius:12px;padding:12px 14px}
.pair .figure{font-size:1.6rem}

/* Review register */
.tools{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.search{flex:1 1 240px;min-height:46px;border:1px solid var(--line-2);border-radius:12px;background:var(--surface);padding:8px 14px;min-width:0}
select.pick{min-height:46px;border:1px solid var(--line-2);border-radius:12px;background:var(--surface);padding:8px 12px;max-width:100%}
.counts{display:flex;flex-wrap:wrap;gap:6px 16px;color:var(--ink-2);font-size:.95rem}
.counts b{font-family:Onest,system-ui,sans-serif;font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums}
.banner{border-radius:12px;padding:12px 14px;background:var(--off-bg);color:var(--ink);display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.banner[data-tone=bad]{background:var(--bad-bg)}
.banner[data-tone=ok]{background:var(--ok-bg)}
.banner[hidden]{display:none}
.diag-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));
gap:8px 20px;margin-top:10px}
.diag-sum div{font-size:.95rem;color:var(--ink-2)}
.diag-sum b{display:block;font-family:Onest,system-ui,sans-serif;font-weight:600;color:var(--ink)}
.split{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,4fr);gap:20px;align-items:start}
.listing{border:1px solid var(--line);border-radius:16px;background:var(--surface);box-shadow:var(--shadow);overflow:auto;max-height:calc(100vh - 24px)}
.list{list-style:none;margin:0;padding:0}
.list li{display:flex;align-items:stretch;border-bottom:1px solid var(--line)}
.list li:last-child{border-bottom:0}
.list li[aria-current=true]{background:var(--raised);box-shadow:inset 4px 0 0 var(--gold)}
.item{flex:1;min-width:0;display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 12px;align-items:baseline;text-align:left;border:0;background:transparent;padding:10px 6px 10px 16px;cursor:pointer;min-height:56px;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;font-weight:400}
.item:hover{background:var(--raised)}
.item .id{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ink-3);font-size:.9rem;grid-row:span 2;align-self:center}
.item .name{font-family:Onest,system-ui,sans-serif;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.item .sub{color:var(--ink-3);font-size:.875rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.status{align-self:center;margin:6px 10px 6px 4px;min-height:44px;max-width:44%;border-radius:999px;border:1px solid var(--line-2);background:var(--surface);padding:6px 10px;font-size:.9rem}
.status[data-status="Needs work"]{background:var(--bad-bg);color:var(--bad);border-color:transparent}
.status[data-status=Approved]{background:var(--ok-bg);color:var(--ok);border-color:transparent}
.status[data-status=Retired]{background:var(--off-bg);color:var(--off);border-color:transparent;text-decoration:line-through}
.empty{padding:28px 18px;color:var(--ink-2);text-align:center}
.more{padding:12px;text-align:center}
.editor{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;max-height:calc(100vh - 24px);overflow:auto}
.to-top{display:none;position:fixed;right:14px;bottom:14px;z-index:5;box-shadow:var(--shadow)}
.calc-bar{display:none}
.fold summary{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;cursor:pointer;list-style:none}
.fold summary::-webkit-details-marker{display:none}
.fold summary::after{content:'Show';font-size:.9rem;color:var(--ink-2);border:1px solid var(--line-2);border-radius:999px;padding:4px 12px}
.fold[open] summary::after{content:'Hide'}
.fold[open] summary{margin-bottom:4px}
.editor h2{overflow-wrap:anywhere}
.tag{display:inline-block;border-radius:6px;padding:1px 8px;font-size:.8rem;background:var(--off-bg);color:var(--ink-2);letter-spacing:.02em}
.meta{display:grid;gap:4px;color:var(--ink-2);font-size:.95rem;overflow-wrap:anywhere}
.code{background:var(--raised);border:1px solid var(--line);border-radius:10px;padding:10px 12px;overflow-wrap:anywhere;white-space:pre-wrap;font-size:.82rem;color:var(--ink-2)}
.preview{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.preview img{max-width:160px;max-height:160px;border-radius:12px;border:1px solid var(--line);background:repeating-conic-gradient(var(--raised) 0 25%,var(--surface) 0 50%) 0 0/16px 16px}
.preview audio{width:100%;max-width:340px}
.machine{border:1px dashed var(--line-2);border-radius:12px;padding:12px 14px;background:var(--raised)}
.machine h3{font-family:Onest,system-ui,sans-serif;font-weight:600;font-size:.85rem;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3)}
.machine ul{margin:8px 0 0;padding-left:1.1em;color:var(--ink-2);font-size:.92rem;overflow-wrap:anywhere}
.form{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}
.form .wide{grid-column:1/-1}
.form label{display:block;font-size:.9rem;color:var(--ink-2)}
.form input,.form textarea{display:block;width:100%;margin-top:4px;min-height:44px;border:1px solid var(--line-2);border-radius:10px;background:var(--surface);padding:8px 10px;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;font-weight:400}
.form textarea{min-height:76px;resize:vertical;line-height:1.4}
.states{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;border:0;padding:0;margin:0}
.states legend{padding:0;font-size:.9rem;color:var(--ink-2);font-family:Onest,system-ui,sans-serif;font-weight:600;margin-bottom:4px}
.states label{position:relative;display:flex;align-items:center;justify-content:center;gap:6px;min-height:46px;border:1px solid var(--line-2);border-radius:10px;padding:6px 8px;text-align:center;cursor:pointer;line-height:1.15;color:var(--ink);font-size:.92rem}
.states input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.states label:has(input:checked){border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink);background:var(--raised)}
.states label:has(input:focus-visible){outline:3px solid var(--focus);outline-offset:2px}
.states label[data-status="Needs work"]:has(input:checked){background:var(--bad-bg);color:var(--bad);border-color:var(--bad);box-shadow:inset 0 0 0 1px var(--bad)}
.states label[data-status=Approved]:has(input:checked){background:var(--ok-bg);color:var(--ok);border-color:var(--ok);box-shadow:inset 0 0 0 1px var(--ok)}
.back{display:none}
footer{color:var(--ink-3);font-size:.875rem;padding:0 0 40px}
footer p+p{margin-top:6px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

@media (max-width:920px){
 .calc,.split{grid-template-columns:minmax(0,1fr)}
 .editor{max-height:none;overflow:visible}
 .listing{max-height:none;overflow:hidden}
 .to-top:not([hidden]){display:inline-flex}
 .split.open .listing,.split.open+.to-top{display:none}
 .calc-bar{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:12px;position:sticky;top:8px;z-index:3;background:var(--surface);border:1px solid var(--line-2);border-radius:12px;padding:10px 14px;box-shadow:var(--shadow)}
 .calc-bar b{font-family:Bricolage,system-ui,sans-serif;font-weight:800;font-size:1.35rem;font-variant-numeric:tabular-nums}
 .split:not(.open) .editor{display:none}
 .back{display:inline-flex}
}
@media (max-width:560px){
 .wrap{padding:0 12px}
 main{padding:18px 0 40px}
 .card{padding:14px;border-radius:14px}
 .tabs{flex-basis:100%;max-width:none}
 .tabs button{padding:6px 4px;font-size:.92rem}
 th,td{padding:8px 8px}
 .hide-s{display:none}
 #objects{font-size:.875rem}
 #objects th,#objects td{padding:8px 6px}
 .form{grid-template-columns:minmax(0,1fr)}
 .states{grid-template-columns:1fr 1fr}
 .status{max-width:46%;font-size:.85rem;padding:6px 6px}
 .item{padding-left:10px;gap:2px 8px}
}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto!important}}
@media (forced-colors:active){.ruler{border:1px solid CanvasText}.key{forced-color-adjust:none}}
`

const BODY=String.raw`
<a class="skip" href="#main">Skip to the content</a>
<header class="top"><div class="wrap">
 <div class="brand"><span class="brand-name">Witlands</span><span class="brand-tag">Studio V2</span></div>
 <div class="tabs" role="tablist" aria-label="Studio V2 sections">
  <button type="button" role="tab" id="tab-lab" aria-controls="panel-lab" data-tab="lab">Score lab</button>
  <button type="button" role="tab" id="tab-calc" aria-controls="panel-calc" data-tab="calc">90-day calculator</button>
  <button type="button" role="tab" id="tab-register" aria-controls="panel-register" data-tab="register">Review register</button>
 </div>
</div></header>
<main id="main"><div class="wrap">

<section id="panel-lab" role="tabpanel" aria-labelledby="tab-lab">
 <div>
  <h1>One fixed spot on the ruler scores <span id="lab-headline"></span> out of 100</h1>
  <p class="lead">To Scale asks how big an object is. This lab plays 20,000 hard rounds with the game’s own scoring and a player who never looks at the object: they let go of the ruler at the same spot every time. On the game’s original ruler (A) that habit is close to a perfect answer. A research ruler (B) takes the shortcut away. B is a study only. Nothing in the game was changed.</p>
 </div>

 <div class="card">
  <h2 id="pos-title">Choose the spot</h2>
  <p class="note" id="strip-note"></p>
  <div class="ruler-box">
   <svg id="strip" role="img" aria-labelledby="strip-note"></svg>
   <div class="ruler"><svg id="ticks" aria-hidden="true"></svg>
    <input id="pos" type="range" min="0" max="100" step="1" aria-labelledby="pos-title"></div>
  </div>
  <div class="row readout">
   <button type="button" class="btn" id="pos-less" aria-label="One step smaller">−</button>
   <output id="pos-out" for="pos"></output>
   <button type="button" class="btn" id="pos-more" aria-label="One step larger">+</button>
   <button type="button" class="chip" id="pos-frozen" aria-pressed="false"></button>
   <button type="button" class="chip" id="pos-middle" aria-pressed="false">Middle of the ruler: 50%</button>
  </div>
 </div>

 <div class="row spread">
  <div class="seg" role="group" aria-label="Rounds shown">
   <button type="button" data-split="held" aria-pressed="true">Held-out rounds, seeds 10,001–20,000</button>
   <button type="button" data-split="train" aria-pressed="false">Training rounds, seeds 1–10,000</button>
  </div>
  <p class="small" id="split-note"></p>
 </div>

 <div class="tiles" aria-live="polite">
  <article class="card tile" id="tile-a">
   <h3><span class="key a"></span>A · the game’s original ruler</h3>
   <p class="figure" data-out="mean"></p><p class="unit">average score out of 100</p>
   <dl><div><dt>Rounds scoring 90 or more</dt><dd data-out="share90"></dd></div><div><dt>Rounds scoring exactly 100</dt><dd data-out="share100"></dd></div></dl>
  </article>
  <article class="card tile" id="tile-b">
   <h3><span class="key b"></span>B · research ruler, not in the game</h3>
   <p class="figure" data-out="mean"></p><p class="unit">average score out of 100</p>
   <dl><div><dt>Rounds scoring 90 or more</dt><dd data-out="share90"></dd></div><div><dt>Rounds scoring exactly 100</dt><dd data-out="share100"></dd></div></dl>
  </article>
 </div>

 <div class="card">
  <div class="row spread">
   <h2 id="chart-title"></h2>
   <div class="seg" role="group" aria-label="What the chart shows">
    <button type="button" data-measure="mean" aria-pressed="true">Average score</button>
    <button type="button" data-measure="share90" aria-pressed="false">Share at 90+</button>
    <button type="button" data-measure="share100" aria-pressed="false">Share at 100</button>
   </div>
  </div>
  <div class="legend" aria-hidden="true"><span><span class="key a"></span>A · original ruler</span><span><span class="key b"></span>B · research ruler</span></div>
  <div class="chart" id="chart"><svg id="plot" role="img" aria-labelledby="chart-title"></svg><div class="tip" id="tip" hidden></div></div>
  <p class="small">Move over the chart to read any spot. Click or drag to choose it.</p>
  <div class="row" style="margin-top:10px"><button type="button" class="btn" id="table-toggle" aria-expanded="false" aria-controls="sweep-table">Show these numbers as a table</button></div>
  <div class="scroll" id="sweep-table" hidden tabindex="0" role="region" aria-label="All 101 spots as a table"></div>
 </div>

 <div class="card">
  <h2>Why one spot works</h2>
  <p class="note" id="why"></p>
  <div class="scroll all" tabindex="0" role="region" aria-label="The 22 objects at the chosen spot"><table id="objects"></table></div>
 </div>

 <div class="card">
  <h2>How this was measured</h2>
  <ol class="method" id="method"></ol>
  <div class="check" id="recheck" role="status" style="margin-top:14px"><span class="icon" aria-hidden="true">…</span><span>Replaying the rounds in this browser.</span></div>
  <div class="row" style="margin-top:14px">
   <button type="button" class="btn primary" id="csv-rounds"></button>
   <button type="button" class="btn" id="csv-sweep">Download all 101 spots (CSV)</button>
  </div>
  <p class="small" id="csv-note" style="margin-top:8px"></p>
 </div>
</section>

<section id="panel-calc" role="tabpanel" aria-labelledby="tab-calc" hidden>
 <div>
  <h1>What 90 days leave over</h1>
  <p class="lead">Change any figure and the result follows. These are planning assumptions, not measurements. Nothing here comes from store or analytics data.</p>
 </div>
 <div class="calc">
  <div class="calc-bar" aria-hidden="true"><span class="label">Result after 90 days</span><b id="calc-bar-figure"></b></div>
  <form class="card" id="calc-form" novalidate>
   <div class="row spread"><h2>Assumptions</h2><button type="button" class="btn quiet" id="calc-reset">Back to the starting figures</button></div>
   <div class="fields" id="calc-fields" style="margin-top:10px"></div>
  </form>
  <div class="card result" aria-live="polite">
   <h2 id="calc-title">Result after 90 days</h2>
   <p class="figure" id="calc-result"></p>
   <p class="note" id="calc-verdict"></p>
   <div class="pair">
    <div><p class="label">Ceiling per player</p><p class="figure" id="calc-ceiling"></p><p class="small">The most a player may cost to bring in before the result turns negative.</p></div>
    <div><p class="label">Break-even paying share</p><p class="figure" id="calc-share"></p><p class="small">The share of paying players at which the result is exactly zero.</p></div>
   </div>
   <table class="ledger" id="calc-ledger" aria-labelledby="calc-title"></table>
  </div>
 </div>
</section>

<section id="panel-register" role="tabpanel" aria-labelledby="tab-register" hidden>
 <div>
  <h1>742 things to review</h1>
  <p class="lead" id="register-lead"></p>
 </div>
 <details class="card fold" id="diag" open>
  <summary><h2>Machine checks of today’s files</h2></summary>
  <p class="note" id="diag-note"></p>
  <div class="diag-sum" id="diag-sum"></div>
 </details>
 <div class="tools" id="tools">
  <div class="row" id="type-chips" role="group" aria-label="Filter by type"></div>
  <div class="row">
   <input class="search" id="search" type="search" placeholder="Filter by name, file, ID or owner" aria-label="Filter by name, file, ID or owner" autocomplete="off" spellcheck="false">
   <select class="pick" id="status-filter" aria-label="Filter by status"></select>
  </div>
  <div class="row spread">
   <p class="counts" id="counts" role="status"></p>
   <div class="row">
    <button type="button" class="btn primary" id="export">Export CSV</button>
    <button type="button" class="btn" id="reopen">Reopen a CSV…</button>
    <button type="button" class="btn quiet" id="clear">Clear all reviews</button>
    <input type="file" id="file" accept=".csv,text/csv,text/plain" hidden>
   </div>
  </div>
  <div class="banner" id="banner" role="alert" hidden></div>
 </div>
 <div class="split" id="split">
  <div class="listing"><ul class="list" id="list" aria-label="Review entries"></ul></div>
  <section class="card editor" id="editor" aria-label="Selected entry"></section>
 </div>
 <button type="button" class="btn to-top" id="to-filters" hidden>↑ Filters</button>
</section>

</div></main>
<footer><div class="wrap"><p>This page works offline. It loads nothing from the internet and sends nothing anywhere. What you type stays in this browser until you export it.</p><p id="built"></p></div></footer>
`

const exportless=source=>source.replace(/^export\s+(?=const\b|function\b|async\b|let\b|class\b)/gm,'')
export function buildPage({data,game,core,ui,fonts}){
 // A browser turns every line ending into a line feed before it hashes an inline
 // script, so the script is normalised the same way before its hash is taken.
 const script=('(()=>{"use strict";\n'+exportless(core)+'\nconst GAME='+game+'\n'+exportless(ui)+'\nstartStudio(JSON.parse(document.getElementById("studio-data").textContent),GAME)\n})()').replace(/\r\n?/g,'\n')
 if(script.includes('<!--')||script.includes(String.fromCharCode(0)))throw Error('The page script must not contain an HTML comment opener or a null character.')
 const json=JSON.stringify(data).replace(/</g,'\\u003c').replace(/\u2028|\u2029/g,ch=>'\\u'+ch.charCodeAt(0).toString(16))
 if(/<\/script/i.test(script))throw Error('The page script must not contain a closing script tag.')
 const face=(name,weight,bytes)=>'@font-face{font-family:'+name+';font-weight:'+weight+';font-display:block;src:url(data:font/ttf;base64,'+bytes.toString('base64')+') format("truetype")}'
 const style=face('Bricolage',800,fonts.Bricolage)+face('Onest',600,fonts.Onest)+CSS
 const hash='sha256-'+createHash('sha256').update(script).digest('base64')
 // Only this exact script may run, and nothing may be fetched or sent. Local
 // previews of the project's own art and sound are the single outside read.
 const policy="default-src 'none'; script-src '"+hash+"'; style-src 'unsafe-inline'; font-src data:; img-src 'self' data: file:; media-src 'self' file:; connect-src 'none'; form-action 'none'; base-uri 'none'"
 return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="'+policy+'">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<meta name="referrer" content="no-referrer">\n<title>Witlands Studio V2</title>\n<style>'+style+'</style></head>\n<body>'+BODY+'<script type="application/json" id="studio-data">'+json+'</script>\n<script>'+script+'</script>\n</body></html>\n'
}
