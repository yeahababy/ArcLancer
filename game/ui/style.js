// 거점·사냥 화면의 스타일. 도트 레트로: 각진 2px 테두리, 그림자는 한 칸 어긋난 단색, 둥근 모서리 없음.
// 색은 index.html의 변수(--ember·--ink·--line…)를 그대로 쓴다.
const CSS = `
.hb{position:fixed;inset:0;z-index:30;display:grid;place-items:center;background:rgba(6,7,10,.86);padding:16px;font-family:var(--f-body);image-rendering:pixelated}
.hb-box{width:min(980px,100%);max-height:100%;display:grid;grid-template-rows:auto auto 1fr auto;gap:12px;background:#11141b;border:2px solid #3a3f4c;box-shadow:6px 6px 0 #000;padding:18px 20px;overflow:hidden}
.hb-top{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}
.hb-top h2{margin:0;font-family:var(--f-display);font-weight:800;font-size:34px;letter-spacing:.04em;color:var(--ink)}
.hb-top .money{margin-left:auto;display:flex;align-items:center;gap:6px;font-family:var(--f-mono);font-size:15px;color:#ffd27a}
.hb-tabs{display:flex;gap:4px;flex-wrap:wrap}
.hb-tabs button,.hb-btn{font-family:var(--f-display);font-weight:700;font-size:16px;letter-spacing:.04em;color:var(--ink);background:#1a1e27;border:2px solid #3a3f4c;padding:6px 14px;cursor:pointer;box-shadow:2px 2px 0 #000}
.hb-tabs button[aria-selected="true"]{border-color:var(--ember);color:#160b04;background:var(--ember)}
.hb-btn:hover:not(:disabled),.hb-tabs button:hover{border-color:var(--ember)}
.hb-btn:disabled{opacity:.4;cursor:not-allowed}
.hb-btn.go{background:var(--ember);border-color:var(--ember);color:#160b04}
.hb-btn.go:hover:not(:disabled){background:var(--ember-hot)}
.hb-tabs button:focus-visible,.hb-btn:focus-visible{outline:2px solid var(--cyan);outline-offset:2px}
.hb-body{overflow-y:auto;min-height:220px;padding-right:4px}
.hb-foot{display:flex;gap:8px;justify-content:flex-end;align-items:center;flex-wrap:wrap}
.hb-row>.hb-tag:first-child{min-width:44px;text-align:center}
.hb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px}
.hb-card{background:#161a22;border:2px solid #2c313c;padding:12px 14px;display:grid;gap:8px;align-content:start}
.hb-card.sel{border-color:var(--ember)}
.hb-card h3{margin:0;font-family:var(--f-display);font-size:20px;letter-spacing:.03em;color:var(--ink);display:flex;gap:8px;align-items:center}
.hb-card p{margin:0;color:#b9b3a8;font-size:13px;line-height:1.55}
.hb-tag{font-family:var(--f-mono);font-size:11px;color:var(--dim);border:1px solid #2c313c;padding:1px 6px}
.hb-tag.ok{color:#9fe08a;border-color:#3c5a34}.hb-tag.eq{color:#160b04;background:var(--ember);border-color:var(--ember)}
.hb-cost{display:grid;gap:3px}
.hb-cost div{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--ink)}
.hb-cost b{margin-left:auto;font-family:var(--f-mono);font-weight:600}
.hb-cost .lack b{color:#ff7a6a}.hb-cost .have b{color:#9fe08a}
.hb-why{font-size:12px;color:#ff9a8a}
.hb-stat{display:flex;gap:14px;flex-wrap:wrap;font-family:var(--f-mono);font-size:13px;color:#d8d2c6}
.hb-stat span b{color:#ffd27a;font-weight:600}
.hb-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.hb-inv{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}
.hb-inv>div{display:flex;gap:10px;align-items:center;background:#161a22;border:2px solid #2c313c;padding:8px 10px}
.hb-inv b{font-family:var(--f-mono);margin-left:auto;color:var(--ink)}
.hb-inv small{display:block;color:var(--dim);font-size:11px;line-height:1.4}
.hb-empty{color:var(--dim);font-size:14px;padding:20px 4px}
.px-ico{flex:none;image-rendering:pixelated}
.hb-sec{font-family:var(--f-display);font-size:15px;letter-spacing:.08em;color:var(--dim);margin:10px 0 6px;text-transform:uppercase}
.hb-res{display:grid;gap:12px}
.hb-res .big{font-family:var(--f-display);font-weight:800;font-size:44px;line-height:.9;color:var(--ember)}
.hb-res .big.fail{color:#ff6a5a}
.lockmark{position:fixed;left:0;top:0;z-index:8;pointer-events:none;width:0;height:0}
.lockmark i{position:absolute;left:-13px;top:-13px;width:26px;height:26px;border:2px solid #ffd27a;transform:rotate(45deg);box-shadow:0 0 0 2px rgba(0,0,0,.6);animation:lkp .9s steps(3) infinite}
.lockmark b{position:absolute;left:18px;top:-24px;white-space:nowrap;font-family:var(--f-display);font-size:14px;color:#ffd27a;text-shadow:1px 1px 0 #000}
.lockmark.edge i{border-color:#ff9a5a}
@keyframes lkp{50%{transform:rotate(45deg) scale(.82)}}
.parthud{position:fixed;right:max(14px,env(safe-area-inset-right,0px));top:calc(150px + env(safe-area-inset-top,0px));z-index:6;width:190px;background:rgba(10,12,16,.82);border:2px solid #2c313c;box-shadow:3px 3px 0 #000;padding:8px 10px;display:grid;gap:5px;pointer-events:none;font-family:var(--f-body)}
.ph-head{display:flex;align-items:baseline;gap:6px}.ph-head b{font-family:var(--f-display);font-size:16px;color:var(--ink)}
.ph-head span{margin-left:auto;font-size:11px;color:var(--dim)}.ph-head em{font-style:normal;color:#ff6a4a}
.ph-row{display:grid;grid-template-columns:52px 1fr 26px;gap:6px;align-items:center;font-size:12px;color:#d8d2c6}
.ph-row i{height:6px;background:#2a2e37;position:relative}.ph-row i::after{content:'';position:absolute;inset:0;width:var(--k);background:#c9d4e0}
.ph-row.on span{color:#ffd27a}.ph-row.on i::after{background:#ffd27a}
.ph-row.br span{color:#9fe08a}.ph-row small{font-size:10px;color:#9fe08a}
.ph-keys{font-size:10px;color:var(--dim)}.ph-keys kbd{font-family:var(--f-mono);border:1px solid #2c313c;padding:0 4px}
.hprompt{position:fixed;left:50%;bottom:calc(120px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:7;font-family:var(--f-display);font-size:18px;color:var(--ink);background:rgba(10,12,16,.85);border:2px solid #ffd27a;box-shadow:3px 3px 0 #000;padding:6px 14px;pointer-events:none}
.hprompt kbd{font-family:var(--f-mono);font-size:13px;border:1px solid #ffd27a;color:#ffd27a;padding:0 5px;margin-right:4px}
#touch .pad.hunt{border-color:#ffd27a}
@media (max-width:640px){.hb-box{padding:12px}.hb-top h2{font-size:26px}.parthud{width:150px;top:calc(70px + env(safe-area-inset-top,0px))}}
`;
export function injectStyle() {
  if (document.getElementById('hunt-css')) return;
  const s = document.createElement('style'); s.id = 'hunt-css'; s.textContent = CSS; document.head.appendChild(s);
}
