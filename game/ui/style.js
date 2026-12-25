// 거점·사냥 화면의 스타일. 게임 타이틀·일시정지 메뉴와 같은 말투(12/23): 얇은 1px 선(--line), 반투명 어둠,
// 주황(--ember) 하나만 강조, 제목은 디스플레이 글꼴, 숫자·라벨은 모노. 색은 index.html의 변수를 그대로 쓴다.
const CSS = `
.hb{position:fixed;inset:0;z-index:30;display:grid;place-items:center;background:rgba(8,9,13,.72);padding:16px;font-family:var(--f-body)}
.hb-box{width:min(980px,100%);max-height:100%;display:grid;grid-template-rows:auto auto 1fr auto;gap:14px;background:rgba(11,13,18,.94);border:1px solid var(--line);border-left:2px solid var(--ember);padding:20px 22px;overflow:hidden}
.hb-top{display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap}
.hb-top h2{margin:2px 0 0;font-family:var(--f-display);font-weight:800;font-size:40px;line-height:.9;letter-spacing:.01em;color:var(--ink)}
.hb-top .money{margin-left:auto;display:flex;align-items:center;gap:6px;font-family:var(--f-display);font-weight:700;font-size:22px;color:var(--ink)}
.hb-tabs{display:flex;gap:6px;flex-wrap:wrap}
.hb-tabs button,.hb-btn{font-family:var(--f-display);font-weight:700;font-size:16px;letter-spacing:.04em;color:var(--ink);background:rgba(255,255,255,.04);border:1px solid var(--line);padding:7px 15px;cursor:pointer;transition:border-color .12s,background .12s}
.hb-tabs button[aria-selected="true"]{border-color:var(--ember);color:#160b04;background:var(--ember)}
.hb-btn:hover:not(:disabled),.hb-tabs button:hover{border-color:var(--ember)}
.hb-btn kbd{font-family:var(--f-mono);font-size:10px;font-weight:400;color:var(--dim);border:1px solid var(--line);padding:1px 5px;margin-left:6px}
.hb-btn:disabled{opacity:.4;cursor:not-allowed}
.hb-btn.go{background:var(--ember);border-color:var(--ember);color:#160b04}
.hb-btn.go:hover:not(:disabled){background:var(--ember-hot)}
.hb-tabs button:focus-visible,.hb-btn:focus-visible{outline:2px solid var(--cyan);outline-offset:2px}
.hb-body{overflow-y:auto;min-height:220px;padding-right:4px}
.hb-foot{display:flex;gap:8px;justify-content:flex-end;align-items:center;flex-wrap:wrap}
.hb-row>.hb-tag:first-child{min-width:44px;text-align:center}
.hb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px}
.hb-card{background:rgba(255,255,255,.025);border:1px solid var(--line);padding:13px 15px;display:grid;gap:8px;align-content:start}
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
.hb-inv>div{display:flex;gap:10px;align-items:center;background:rgba(255,255,255,.025);border:1px solid var(--line);padding:8px 10px}
.hb-inv b{font-family:var(--f-mono);margin-left:auto;color:var(--ink)}
.hb-inv small{display:block;color:var(--dim);font-size:11px;line-height:1.4}
.hb-empty{color:var(--dim);font-size:14px;padding:20px 4px}
.px-ico{flex:none;image-rendering:pixelated}
.hb-sec{font-family:var(--f-mono);font-size:11px;letter-spacing:.14em;color:var(--dim);margin:12px 0 8px;text-transform:uppercase}
.hb-res{display:grid;gap:12px}
.hb-res .big{font-family:var(--f-display);font-weight:800;font-size:44px;line-height:.9;color:var(--ember)}
.hb-res .big.fail{color:#ff6a5a}
.lockmark{position:fixed;left:0;top:0;z-index:8;pointer-events:none;width:0;height:0}
.lockmark i{position:absolute;left:-13px;top:-13px;width:26px;height:26px;border:2px solid #ffd27a;transform:rotate(45deg);box-shadow:0 0 0 2px rgba(0,0,0,.6);animation:lkp .9s steps(3) infinite}
.lockmark b{position:absolute;left:18px;top:-24px;white-space:nowrap;font-family:var(--f-display);font-size:14px;color:#ffd27a;text-shadow:1px 1px 0 #000}
.lockmark.edge i{border-color:#ff9a5a}
@keyframes lkp{50%{transform:rotate(45deg) scale(.82)}}
.parthud{position:fixed;right:max(14px,env(safe-area-inset-right,0px));top:calc(150px + env(safe-area-inset-top,0px));z-index:6;width:190px;background:rgba(11,13,18,.8);border:1px solid var(--line);padding:8px 10px;display:grid;gap:5px;pointer-events:none;font-family:var(--f-body)}
.ph-head{display:flex;align-items:baseline;gap:6px}.ph-head b{font-family:var(--f-display);font-size:16px;color:var(--ink)}
.ph-head span{margin-left:auto;font-size:11px;color:var(--dim)}.ph-head em{font-style:normal;color:#ff6a4a}
.ph-row{display:grid;grid-template-columns:52px 1fr 26px;gap:6px;align-items:center;font-size:12px;color:#d8d2c6}
.ph-row i{height:6px;background:#2a2e37;position:relative}.ph-row i::after{content:'';position:absolute;inset:0;width:var(--k);background:#c9d4e0}
.ph-row.on span{color:#ffd27a}.ph-row.on i::after{background:#ffd27a}
.ph-row.br span{color:#9fe08a}.ph-row small{font-size:10px;color:#9fe08a}
.ph-keys{font-size:10px;color:var(--dim)}.ph-keys kbd{font-family:var(--f-mono);border:1px solid #2c313c;padding:0 4px}
.hprompt{position:fixed;left:50%;bottom:calc(120px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:7;font-family:var(--f-display);font-size:18px;color:var(--ink);background:rgba(11,13,18,.85);border:1px solid var(--ember);padding:6px 14px;pointer-events:none}
.hprompt kbd{font-family:var(--f-mono);font-size:13px;border:1px solid #ffd27a;color:#ffd27a;padding:0 5px;margin-right:4px}
#touch .pad.hunt{border-color:#ffd27a}
/* 증강 카드 획득·구매 (손 닿는 카드가 있을 때만): 베기·투척·섬광 위 빈 자리 */
#touch .pad.act{width:62px;height:62px;right:80px;bottom:152px;border-color:#ffd27a;background:rgba(255,210,122,.18);color:#ffd27a;font-size:14px;animation:actIn .2s ease-out}
@keyframes actIn{from{transform:scale(.7);opacity:0}}
/* 가로 휴대폰: 지도 아래 자리는 좁아서 버튼 묶음 왼쪽 위 빈 곳(돌진·달리기 왼쪽, 아래 알림 위) */
@media (max-height:520px){#touch .pad.act{right:214px;bottom:120px}}
/* 캠프 화면 (12/23): 엔진이 그린 야영지(3D 아이소, index.html showCamp) 위에 왼쪽 메뉴.
   타이틀 화면과 같은 말투: 디스플레이 글꼴 제목, 모노 라벨, 얇은 1px 테두리, 주황 강조 하나, 왼쪽에서 걷히는 어둠 */
body.camping .hud,body.camping #pauseBtn,body.camping #banner{display:none}
.hb.camp{display:block;padding:0;background:linear-gradient(90deg,rgba(11,13,18,.94) 0,rgba(11,13,18,.8) 280px,rgba(11,13,18,0) 540px);pointer-events:none}
.hc-side{pointer-events:auto;position:absolute;left:max(32px,env(safe-area-inset-left,0px));top:0;bottom:0;width:300px;display:flex;flex-direction:column;justify-content:center;gap:14px}
.hc-side h1{margin:0;font-family:var(--f-display);font-weight:800;font-size:72px;line-height:.85;letter-spacing:-.01em;color:var(--ink)}
.hc-stat{display:flex;gap:28px}
.hc-stat div{display:grid;gap:3px;font-family:var(--f-mono);font-size:11px;letter-spacing:.12em;color:var(--dim)}
.hc-stat b{font-family:var(--f-display);font-weight:700;font-size:26px;line-height:1;color:var(--ink);letter-spacing:.02em;font-variant-numeric:tabular-nums}
.hc-menu{list-style:none;margin:4px 0 0;padding:0;display:grid;gap:6px}
.hc-menu li{position:relative;font-family:var(--f-body);font-size:15px;color:var(--ink);background:rgba(255,255,255,.03);border:1px solid var(--line);padding:11px 16px;cursor:pointer;transition:border-color .12s,background .12s;user-select:none}
.hc-menu li.on{border-color:var(--ember);background:rgba(255,122,42,.1)}
.hc-menu li.on::before{content:'';position:absolute;left:-1px;top:-1px;bottom:-1px;width:3px;background:var(--ember)}
.hc-menu li.go{margin-top:8px;justify-self:start;font-family:var(--f-display);font-weight:700;font-size:22px;letter-spacing:.08em;color:#160b04;background:var(--ember);border:0;padding:10px 44px 10px 26px;clip-path:polygon(0 0,100% 0,calc(100% - 16px) 100%,0 100%)}
.hc-menu li.go.on{background:var(--ember-hot)}.hc-menu li.go::before{display:none}
.hc-desc{margin:0;min-height:3em;font-size:14px;line-height:1.5;color:#b9b3a8}
.hc-keys{font-family:var(--f-mono);font-size:10px;letter-spacing:.06em;color:var(--dim)}
.hc-keys kbd{font-family:var(--f-mono);font-size:10px;color:var(--ink);border:1px solid var(--line);background:rgba(255,255,255,.04);padding:1px 5px;margin:0 3px 0 10px}
.hc-keys kbd:first-child{margin-left:0}
.hc-tag{position:fixed;left:0;top:0;width:0;height:0;pointer-events:none}
.hc-tag b{position:absolute;left:0;bottom:12px;transform:translateX(-50%);white-space:nowrap;font-family:var(--f-body);font-weight:600;font-size:14px;color:var(--ink);background:rgba(11,13,18,.88);border:1px solid var(--ember);padding:5px 12px;animation:hcbob 1.1s ease-in-out infinite alternate}
.hc-tag b::after{content:'';position:absolute;left:50%;top:100%;margin-left:-5px;border:5px solid transparent;border-top-color:var(--ember)}
@keyframes hcbob{to{bottom:17px}}
@media (max-width:760px){.hb.camp{background:linear-gradient(0deg,rgba(11,13,18,.96) 0,rgba(11,13,18,.86) 40%,rgba(11,13,18,0) 56%)}
  .hc-side{top:auto;left:16px;right:16px;bottom:calc(14px + env(safe-area-inset-bottom,0px));width:auto;gap:8px}.hc-side h1{font-size:38px}.hc-stat b{font-size:20px}
  .hc-menu{grid-template-columns:1fr 1fr}.hc-menu li{padding:8px 12px;font-size:14px}.hc-menu li.go{grid-column:1/-1;margin-top:4px;font-size:19px;padding:8px 40px 8px 22px}
  .hc-desc{min-height:0;font-size:13px}.hc-keys{display:none}}
/* 가로로 눕힌 휴대폰처럼 낮은 화면: 왼쪽 메뉴를 줄여 위아래가 잘리지 않게 */
@media (min-width:761px) and (max-height:560px){.hb.camp{background:linear-gradient(90deg,rgba(11,13,18,.94) 0,rgba(11,13,18,.8) 250px,rgba(11,13,18,0) 470px)}
  .hc-side{left:max(20px,env(safe-area-inset-left,0px));width:270px;gap:7px}.hc-side h1{font-size:38px}.hc-stat b{font-size:18px}
  .hc-menu{grid-template-columns:1fr 1fr;gap:5px}.hc-menu li{padding:6px 10px;font-size:13px}.hc-menu li.go{grid-column:1/-1;margin-top:3px;font-size:17px;padding:6px 36px 6px 20px}
  .hc-desc{min-height:0;font-size:12px}.hc-keys{display:none}}
@media (max-width:640px){.hb-box{padding:12px}.hb-top h2{font-size:26px}.parthud{width:150px;top:calc(70px + env(safe-area-inset-top,0px))}}
`;
export function injectStyle() {
  if (document.getElementById('hunt-css')) return;
  const s = document.createElement('style'); s.id = 'hunt-css'; s.textContent = CSS; document.head.appendChild(s);
}
