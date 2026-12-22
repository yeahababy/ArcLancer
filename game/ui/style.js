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
/* 탭 창 뒤에도 캠프 그림 (어둡게) */
.hb{background:linear-gradient(rgba(6,7,10,.8),rgba(6,7,10,.8)),#07080b url(assets/hub/camp_night.png) center/cover no-repeat}
/* 캠프 화면: 480×270 그림 1픽셀 = 내부 1px, 정수배 확대(fitCamp). 글꼴 = 갈무리(SIL OFL, assets/fonts/Galmuri-LICENSE.txt)
   색은 그림 팔레트에서: 슬레이트 판 + 횃불 주황 하나만 강조. 반투명 없음 */
@font-face{font-family:'HubPx11';src:url(assets/fonts/Galmuri11.woff2) format('woff2')}
@font-face{font-family:'HubPx11';font-weight:700;src:url(assets/fonts/Galmuri11-Bold.woff2) format('woff2')}
@font-face{font-family:'HubPx9';src:url(assets/fonts/Galmuri9.woff2) format('woff2')}
.hb.camp{background:#07080b;padding:0}
.hc-stage{--k-ink:#0b0d12;--k-panel:#141821;--k-hi:#1f2532;--k-frame:#4a5266;--k-lo:#262c3a;--k-text:#d8d0c0;--k-dim:#7d8594;--k-acc:#ffb050;--k-acc-lo:#8a4a1c;
  position:relative;width:480px;height:270px;flex:none;background:url(assets/hub/camp_night.png) 0 0/480px 270px no-repeat;image-rendering:pixelated;
  font-family:'HubPx11',monospace;font-size:12px;line-height:1;color:var(--k-text);-webkit-font-smoothing:none;user-select:none}
.hc-panel{position:absolute;background:var(--k-panel);box-shadow:inset 0 0 0 1px var(--k-frame),inset 0 0 0 2px var(--k-ink);
  clip-path:polygon(1px 0,calc(100% - 1px) 0,100% 1px,100% calc(100% - 1px),calc(100% - 1px) 100%,1px 100%,0 calc(100% - 1px),0 1px)}
.hc-menu{left:12px;top:12px;width:100px;padding:6px 0}
.hc-menu h1{margin:0 0 1px;padding:0 7px;font-size:12px;font-weight:700;color:var(--k-text)}
.hc-menu .sub{padding:0 7px 5px;font-family:'HubPx9';font-size:10px;color:var(--k-dim)}
.hc-menu hr{border:0;height:1px;margin:0 5px 3px;background:var(--k-lo)}
.hc-menu ul{list-style:none;margin:0;padding:0}
.hc-menu li{position:relative;height:15px;padding:2px 0 0 14px;box-sizing:border-box;cursor:pointer;white-space:nowrap}
.hc-menu li.on{color:var(--k-acc);background:var(--k-hi)}
.hc-menu li.on::before{content:'';position:absolute;left:6px;top:4px;width:3px;height:5px;background:var(--k-acc);clip-path:polygon(0 0,1px 0,3px 2px,3px 3px,1px 5px,0 5px);animation:hcnudge .8s steps(1) infinite}
.hc-menu li.press{transform:translateY(1px);color:var(--k-acc-lo)}
.hc-menu li.go{margin:4px 5px 0;padding-left:9px;height:16px;box-shadow:inset 0 0 0 1px var(--k-frame)}
.hc-menu li.go.on{box-shadow:inset 0 0 0 1px var(--k-acc)}
.hc-menu li.go.on::before{left:2px;top:5px}
@keyframes hcnudge{50%{transform:translateX(1px)}}
.hc-desc{left:12px;bottom:10px;width:236px;height:16px;padding:3px 7px 0;box-sizing:border-box;font-family:'HubPx9';font-size:10px;line-height:11px;white-space:nowrap;overflow:hidden}
.hc-desc b{color:var(--k-acc);font-weight:400}
.hc-keys{position:absolute;left:256px;bottom:13px;font-family:'HubPx9';font-size:10px;line-height:11px;color:var(--k-dim);white-space:nowrap}
.hc-keys kbd{font:inherit;color:var(--k-text);padding:0 2px;box-shadow:inset 0 0 0 1px var(--k-frame);background:var(--k-panel)}
.hc-status{right:12px;top:12px;height:16px;padding:3px 7px 0;box-sizing:border-box;font-family:'HubPx9';font-size:10px;line-height:11px;white-space:nowrap}
.hc-status span{color:var(--k-dim);margin-right:3px}.hc-status b{font-weight:400;margin-right:8px}.hc-status b:last-child{margin-right:0}
.hc-mark{position:absolute;width:7px;height:6px;transform:translate(-3px,-6px);animation:hcbob .9s steps(1) infinite;pointer-events:none}
.hc-mark i{position:absolute;inset:0;background:var(--k-ink);clip-path:polygon(0 0,100% 0,100% 2px,4px 6px,3px 6px,0 2px)}
.hc-mark i+i{inset:1px;background:var(--k-acc);clip-path:polygon(0 0,100% 0,100% 1px,3px 4px,2px 4px,0 1px)}
.hc-tag{position:absolute;transform:translate(-50%,-19px);padding:2px 3px 1px;font-family:'HubPx9';font-size:10px;color:var(--k-acc);background:var(--k-panel);box-shadow:inset 0 0 0 1px var(--k-acc-lo);white-space:nowrap;animation:hcbob .9s steps(1) infinite;pointer-events:none}
.hc-tag.right{transform:translate(-3px,-19px)}
@keyframes hcbob{50%{margin-top:-1px}}
@media (max-width:640px){.hb-box{padding:12px}.hb-top h2{font-size:26px}.parthud{width:150px;top:calc(70px + env(safe-area-inset-top,0px))}}
`;
export function injectStyle() {
  if (document.getElementById('hunt-css')) return;
  const s = document.createElement('style'); s.id = 'hunt-css'; s.textContent = CSS; document.head.appendChild(s);
}
