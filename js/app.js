const TYPE_ORDER = ['red','orange','yellow','green','blue','purple','pink','white'];
const TYPES = {
  red:{hex:'#ef4444'},orange:{hex:'#f97316'},yellow:{hex:'#eab308'},green:{hex:'#22c55e'},
  blue:{hex:'#3b82f6'},purple:{hex:'#8b5cf6'},pink:{hex:'#ec4899'},white:{hex:'#e5e7eb'}
};
const SPECTRUM_ROUNDS = [
  {key:'phase1.prompt1',colors:['#fb7185','#ef4444','#f97316','#f59e0b','#eab308','#fde047']},
  {key:'phase1.prompt2',colors:['#16a34a','#14b8a6','#06b6d4','#38bdf8','#3b82f6','#8b5cf6']},
  {key:'phase1.prompt3',colors:['#ec4899','#a855f7','#06b6d4','#22c55e','#eab308','#ef4444']}
];
const PALETTE_PAIRS = [
  {left:{key:'phase2.pair1.left',type:'blue',colors:['#1e293b','#475569','#94a3b8','#e2e8f0']},right:{key:'phase2.pair1.right',type:'orange',colors:['#ef4444','#f97316','#eab308','#ec4899']}},
  {left:{key:'phase2.pair2.left',type:'purple',colors:['#8b5cf6','#ec4899','#6366f1','#f97316']},right:{key:'phase2.pair2.right',type:'white',colors:['#e2e8f0','#f8fafc','#cbd5e1','#ffffff']}},
  {left:{key:'phase2.pair3.left',type:'red',colors:['#991b1b','#dc2626','#ef4444','#fb7185']},right:{key:'phase2.pair3.right',type:'green',colors:['#166534','#16a34a','#4ade80','#bbf7d0']}},
  {left:{key:'phase2.pair4.left',type:'yellow',colors:['#ca8a04','#eab308','#fde047','#fef9c3']},right:{key:'phase2.pair4.right',type:'pink',colors:['#9d174d','#db2777','#ec4899','#fbcfe8']}}
];
const EVENTS = ['color_personality_view','color_personality_start','color_personality_progress','color_personality_complete','color_personality_next_click','color_personality_share','color_personality_related_click','color_personality_image_save'];

class ColorChoiceMixer {
  constructor(){this.step=0;this.colors=[];this.paletteChoices=[];this.scores={};this.selectedHex='#f97316';this.thumb={x:.5,y:.5};this.reading=null;this.spectrumLocked=false;this.paletteLocked=false;this.tracked=new Set();TYPE_ORDER.forEach(k=>this.scores[k]=0);this.init()}
  t(k){return window.i18n?window.i18n.t(k):k}
  track(name){if(!EVENTS.includes(name)||this.tracked.has(name))return;this.tracked.add(name);if(typeof gtag==='function')gtag('event',name,{event_category:'color_personality'})}
  async init(){if(window.i18n)await window.i18n.init();this.bind();this.initTheme();this.updateDestinations();this.hideLoader();this.track('color_personality_view');if(new URLSearchParams(location.search).get('start')==='1')this.start()}
  hideLoader(){const el=document.getElementById('app-loader');if(!el)return;el.classList.add('hidden');setTimeout(()=>el.style.display='none',250)}
  bind(){
    document.getElementById('start-btn').addEventListener('click',()=>this.start());
    const confirm=document.getElementById('confirm-color-btn');confirm.addEventListener('click',()=>this.confirmColor());confirm.addEventListener('keydown',e=>{if(e.repeat)e.preventDefault()});
    document.getElementById('palette-left').addEventListener('click',()=>this.selectPalette('left'));
    document.getElementById('palette-right').addEventListener('click',()=>this.selectPalette('right'));
    document.getElementById('retry-btn').addEventListener('click',()=>this.reset());
    document.getElementById('spectrum-back').addEventListener('click',()=>this.back());
    document.getElementById('palette-back').addEventListener('click',()=>this.back());
    document.getElementById('next-action').addEventListener('click',()=>{
      this.track('color_personality_next_click');
      if(typeof gtag==='function'){
        gtag('event','content_cta_click',{
          cta_surface:'color_personality_guide',
          destination:document.getElementById('next-action').getAttribute('href'),
          source:'color_personality_result',
          lang:window.i18n?.getCurrentLanguage()||'ko'
        });
      }
    });
    document.querySelector('.related-grid').addEventListener('click',e=>{
      const card=e.target.closest('.related-card');
      if(card){
        this.track('color_personality_related_click');
        if(typeof gtag==='function'){
          gtag('event','content_cta_click',{
            cta_surface:'color_personality_related',
            destination:card.getAttribute('href'),
            source:'color_personality_result',
            lang:window.i18n?.getCurrentLanguage()||'ko'
          });
        }
      }
    });
    document.getElementById('share-page').addEventListener('click',()=>this.share());
    document.getElementById('save-image').addEventListener('click',()=>this.saveImage());
    document.getElementById('result-screen').addEventListener('click',e=>{const code=e.target.closest('[data-copy]');if(code)this.copyCode(code)});
    document.getElementById('theme-toggle').addEventListener('click',()=>this.toggleTheme());
    const menu=document.getElementById('lang-menu');document.getElementById('lang-toggle').addEventListener('click',e=>{e.stopPropagation();menu.classList.toggle('hidden')});
    menu.querySelectorAll('[data-lang]').forEach(btn=>btn.addEventListener('click',async()=>{await window.i18n.setLanguage(btn.dataset.lang);menu.classList.add('hidden');this.updateDestinations();this.refreshVisible()}));
    document.addEventListener('click',()=>menu.classList.add('hidden'));
    this.bindSpectrum();
  }
  bindSpectrum(){
    const box=document.getElementById('spectrum-container');
    const pick=e=>{const r=box.getBoundingClientRect();const x=Math.max(0,Math.min(r.width,e.clientX-r.left));const y=Math.max(0,Math.min(r.height,e.clientY-r.top));this.pickAt(x,y,r)};
    box.addEventListener('pointerdown',e=>{box.setPointerCapture(e.pointerId);pick(e)});
    box.addEventListener('pointermove',e=>{if(box.hasPointerCapture(e.pointerId))pick(e)});
    // Left and right change the hue, up and down make the color lighter or darker.
    box.addEventListener('keydown',e=>{const move={ArrowLeft:[-.05,0],ArrowRight:[.05,0],ArrowUp:[0,-.05],ArrowDown:[0,.05]}[e.key];if(!move)return;e.preventDefault();const r=box.getBoundingClientRect(),clamp=n=>Math.max(0,Math.min(1,n));this.pickAt(r.width*clamp(this.thumb.x+move[0]),r.height*clamp(this.thumb.y+move[1]),r)});
  }
  pickAt(x,y,r){
    const canvas=document.getElementById('spectrum-canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true}),d=devicePixelRatio||1;
    const px=ctx.getImageData(Math.min(canvas.width-1,Math.max(0,Math.floor(x*d))),Math.min(canvas.height-1,Math.max(0,Math.floor(y*d))),1,1).data;
    this.selectedHex=this.rgbHex(px[0],px[1],px[2]);this.thumb={x:x/r.width,y:y/r.height};
    const thumb=document.getElementById('spectrum-thumb');thumb.style.left=x+'px';thumb.style.top=y+'px';thumb.style.background=this.selectedHex;
    document.getElementById('selected-color-preview').style.background=this.selectedHex;
    document.getElementById('spectrum-container').setAttribute('aria-valuenow',String(Math.round(x/r.width*100)));
    this.labelPick();
  }
  labelPick(){const name=this.t(ColorReading.nameKey(this.selectedHex)),code=this.selectedHex.toUpperCase();document.getElementById('selected-color-name').textContent=name;document.getElementById('selected-color-hex').textContent=code;document.getElementById('spectrum-container').setAttribute('aria-valuetext',name+' '+code)}
  start(){this.clearAnswers();this.track('color_personality_start');this.show('spectrum-screen');this.renderSpectrum()}
  show(id){document.querySelectorAll('.screen').forEach(x=>x.classList.remove('active'));document.getElementById(id).classList.add('active');scrollTo(0,0)}
  renderSpectrum(){this.spectrumLocked=true;this.shownAt=performance.now();document.getElementById('spectrum-prompt').textContent=this.t(SPECTRUM_ROUNDS[this.step].key);this.updateProgress();requestAnimationFrame(()=>{this.drawSpectrum();this.spectrumLocked=false})}
  drawSpectrum(){const canvas=document.getElementById('spectrum-canvas'),box=document.getElementById('spectrum-container'),r=box.getBoundingClientRect(),d=devicePixelRatio||1;canvas.width=Math.max(1,Math.round(r.width*d));canvas.height=Math.max(1,Math.round(r.height*d));canvas.style.width=r.width+'px';canvas.style.height=r.height+'px';const ctx=canvas.getContext('2d');ctx.scale(d,d);const colors=SPECTRUM_ROUNDS[this.step].colors,g=ctx.createLinearGradient(0,0,r.width,0);colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));ctx.fillStyle=g;ctx.fillRect(0,0,r.width,r.height);const v=ctx.createLinearGradient(0,0,0,r.height);v.addColorStop(0,'rgba(255,255,255,.65)');v.addColorStop(.5,'rgba(255,255,255,0)');v.addColorStop(1,'rgba(0,0,0,.45)');ctx.fillStyle=v;ctx.fillRect(0,0,r.width,r.height);this.pickAt(r.width/2,r.height/2,r)}
  // The second press of a double click must not answer the question that has just appeared.
  tooSoon(){return performance.now()-this.shownAt<300}
  confirmColor(){if(this.spectrumLocked||this.step>2||this.tooSoon())return;this.spectrumLocked=true;this.colors.push(this.selectedHex);this.scores[this.classify(this.selectedHex)]++;this.step++;if(this.step<3)this.renderSpectrum();else{this.show('palette-screen');this.renderPalette()}}
  classify(hex){const rgb=this.hexRgb(hex),hsl=this.rgbHsl(rgb.r,rgb.g,rgb.b);if(hsl.s<15)return'white';const h=hsl.h;if(h<15||h>=345)return'red';if(h<45)return'orange';if(h<75)return'yellow';if(h<170)return'green';if(h<250)return'blue';if(h<310)return'purple';return'pink'}
  renderPalette(){this.paletteLocked=false;this.shownAt=performance.now();const pair=PALETTE_PAIRS[this.step-3];['left','right'].forEach(side=>{const data=pair[side],button=document.getElementById('palette-'+side);button.disabled=false;document.getElementById('palette-'+side+'-label').textContent=this.t(data.key);document.getElementById('palette-'+side+'-score').textContent=this.t('phase2.counts_toward').replace('{color}',this.t('colors.'+data.type));const swatches=document.getElementById('palette-'+side+'-colors');swatches.innerHTML='';data.colors.forEach(c=>{const span=document.createElement('i');span.style.background=c;swatches.appendChild(span)})});this.updateProgress()}
  selectPalette(side){if(this.paletteLocked||this.tooSoon())return;this.paletteLocked=true;document.querySelectorAll('.palette-card').forEach(x=>x.disabled=true);const data=PALETTE_PAIRS[this.step-3][side];this.paletteChoices.push(side);this.scores[data.type]++;this.step++;if(this.step===4)this.track('color_personality_progress');setTimeout(()=>{if(this.step<7)this.renderPalette();else this.summarize()},220)}
  summarize(){this.show('summary-screen');setTimeout(()=>this.complete(),350)}
  complete(){this.reading=ColorReading.build(this.colors,this.paletteChoices,this.scores);this.renderResult();this.show('result-screen');this.track('color_personality_complete')}
  clearAnswers(){this.step=0;this.colors=[];this.paletteChoices=[];this.reading=null;TYPE_ORDER.forEach(k=>this.scores[k]=0);document.querySelectorAll('[data-fill]').forEach(x=>x.replaceChildren());document.querySelectorAll('#result-screen details').forEach(x=>x.open=false)}
  el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
  fill(id,...nodes){document.getElementById(id).replaceChildren(...nodes)}
  swatch(hex){const s=this.el('span','swatch');s.style.background=hex;s.setAttribute('aria-hidden','true');return s}
  codeButton(hex){const b=this.el('button','code-btn',hex.toUpperCase());b.type='button';b.dataset.copy=hex;b.setAttribute('aria-label',this.t('reading.ui.copy')+' '+hex.toUpperCase());return b}
  // One color as swatch, words and code, so the color itself is never the only information.
  colorRow(hex,label,name,extra){const row=this.el('div','color-row'),words=this.el('span','color-words');if(label)words.append(this.el('small','',label));if(name)words.append(this.el('strong','',name));if(extra)words.append(this.el('small','',extra));row.append(this.swatch(hex),words,this.codeButton(hex));return row}
  nameOf(hex){return this.t(ColorReading.nameKey(hex))}
  roleOf(key){return this.t('reading.ui.'+{m:'morning',h:'haven',a:'ambition'}[key])}
  join(a,b){return a+(['zh','ja'].includes(window.i18n?.getCurrentLanguage())?'':' ')+b}
  headline(){return this.reading.count==='all'?this.t('reading.ui.all_different'):this.reading.leaders.map(k=>this.t('colors.'+k)).join(' + ')}
  ratioText(n){const v=Math.floor(n*10)/10;return new Intl.NumberFormat(window.i18n?.getCurrentLanguage()||'en',{minimumFractionDigits:1,maximumFractionDigits:1}).format(v)+':1'}
  renderResult(){
    const r=this.reading;if(!r)return;
    const text=(id,key)=>{document.getElementById(id).textContent=this.t(key)};
    document.getElementById('result-title').textContent=this.headline();
    text('result-tagline','reading.count.'+r.count);text('result-match','reading.match.'+r.match);
    this.fill('board-strip',...r.picks.map(p=>{const s=this.el('span');s.style.background=p.hex;return s}));
    this.fill('board-list',...r.picks.map(p=>this.colorRow(p.hex,this.roleOf(p.role),this.nameOf(p.hex),this.t('phase2.counts_toward').replace('{color}',this.t('colors.'+this.classify(p.hex))))));
    this.fill('why-list',...r.picks.map(p=>{const role={m:'morning',h:'haven',a:'ambition'}[p.role],box=this.el('div','why-item'),head=this.el('h3');head.append(this.swatch(p.hex),this.el('span','',this.roleOf(p.role)));box.append(head,this.el('p','',this.join(this.t('reading.'+role+'.'+p.group),this.t('reading.'+role+'_tone.'+p.tone))));return box}));
    this.fill('relation-body',...['light','vivid','position'].map(k=>this.el('p','',this.t('reading.'+k+'.'+r[k]))),...['brightness','vividness'].map(k=>this.meter(k)),this.temperatures(),this.el('p','fine',this.t('reading.ui.strip_note')));
    this.fill('palette-list',...this.paletteChoices.map((side,i)=>{const d=PALETTE_PAIRS[i][side],row=this.el('div','color-row'),mini=this.el('span','mini'),words=this.el('span','color-words');mini.setAttribute('aria-hidden','true');d.colors.forEach(c=>{const s=this.el('i');s.style.background=c;mini.append(s)});words.append(this.el('strong','',this.t(d.key)),this.el('small','',this.t('phase2.counts_toward').replace('{color}',this.t('colors.'+d.type))));row.append(mini,words);return row}));
    text('palette-text','reading.palette.'+r.palette);text('last-text','reading.last.'+r.last);
    text('outfit-text','reading.outfit.'+r.outfit.key);this.fill('outfit-colors',...r.outfit.colors.map(h=>this.colorRow(h,'',this.nameOf(h))));
    text('room-text','reading.room.'+r.room.key);this.fill('room-colors',...r.room.colors.map(h=>this.colorRow(h,'',this.nameOf(h))));
    const s=r.slides,sample=document.getElementById('slide-sample');text('slides-text','reading.slides.'+s.key);
    sample.style.background=s.background;sample.style.color=s.text;sample.textContent=this.t('reading.ui.sample');
    this.fill('slide-colors',this.colorRow(s.background,this.t('reading.ui.background'),this.nameOf(s.background)),this.colorRow(s.text,this.t('reading.ui.text'),s.key==='own'?this.nameOf(s.text):''));
    document.getElementById('slide-ratio').textContent=this.t('reading.ui.contrast')+' '+this.ratioText(s.ratio);
    text('companion-text','reading.companion.'+r.companion.key);this.fill('companion-color',this.colorRow(r.companion.hex,'',this.nameOf(r.companion.hex)));
    text('tip-text','reading.tip.'+r.position);
    this.fill('score-breakdown',...TYPE_ORDER.map(k=>{const row=this.el('div','score-row'),dot=this.el('span','dot');dot.style.background=TYPES[k].hex;row.append(dot,this.el('span','',this.t('colors.'+k)),this.el('strong','',this.scores[k]+' / 7'));return row}));
  }
  meter(key){const box=this.el('div','meter');box.append(this.el('h3','',this.t('reading.ui.'+key)));this.reading.picks.forEach(p=>{const row=this.el('div','meter-row'),bar=this.el('span','bar'),on=this.el('i');bar.setAttribute('aria-hidden','true');on.style.width=p[key]+'%';bar.append(on);row.append(this.el('span','',this.roleOf(p.role)),bar,this.el('strong','',String(p[key])));box.append(row)});return box}
  temperatures(){const box=this.el('div','meter');box.append(this.el('h3','',this.t('reading.ui.temperature')));this.reading.picks.forEach(p=>{const row=this.el('div','meter-row words');row.append(this.el('span','',this.roleOf(p.role)),this.el('strong','',this.t('reading.ui.'+p.temperature)));box.append(row)});return box}
  status(id,key){document.getElementById(id).textContent=this.t(key);if(id==='copy-status'){clearTimeout(this.toastTimer);this.toastTimer=setTimeout(()=>{document.getElementById(id).textContent=''},key.endsWith('fail')?6000:2000)}}
  async copyCode(button){try{if(!await SaveShare.copy(button.dataset.copy.toUpperCase()))return;this.status('copy-status','reading.ui.copied');button.classList.add('copied');setTimeout(()=>button.classList.remove('copied'),1200)}catch(e){this.status('copy-status','reading.ui.copy_fail')}}
  async saveImage(){
    if(!this.reading)return;
    try{
      if(document.fonts?.ready)await Promise.race([document.fonts.ready,new Promise(done=>setTimeout(done,1500))]); // a font server that never answers must not block saving
      const downloaded=SaveShare.download(SaveShare.png(this.drawCard()),'color-palette.png');
      if(downloaded)this.status('save-status','reading.ui.saved');this.track('color_personality_image_save');
    }catch(e){this.status('save-status','reading.ui.save_fail')}
  }
  wrap(ctx,text,width){
    const lang=window.i18n?.getCurrentLanguage()||'en';
    let parts=['zh','ja'].includes(lang)?(window.Intl?.Segmenter?Array.from(new Intl.Segmenter(lang,{granularity:'word'}).segment(text),x=>x.segment):Array.from(text)):text.split(/(?<= )/);
    // Closing marks stay with the word before them and opening marks with the word after them.
    parts=parts.reduce((o,p)=>{if(o.length&&(/^[、。，．！？：；」』”’）,.!?:;)]/.test(p)||/[「『“‘（(]$/.test(o[o.length-1])))o[o.length-1]+=p;else o.push(p);return o},[]);
    const lines=[];let line='';
    for(let p of parts){
      if(ctx.measureText((line+p).trimEnd()).width<=width){line+=p;continue}
      if(line.trim())lines.push(line.trimEnd());
      while(ctx.measureText(p.trimEnd()).width>width){let n=1;while(ctx.measureText(p.slice(0,n+1)).width<=width)n++;lines.push(p.slice(0,n));p=p.slice(n)}
      line=p;
    }
    if(line.trim())lines.push(line.trimEnd());return lines;
  }
  // Shrinks the type until the text fits its box, then draws it. Returns the y position under the last line.
  textBox(ctx,text,o){
    let size=o.size,lines;
    for(;;size-=2){ctx.font=(o.weight||400)+' '+size+'px '+o.font;lines=this.wrap(ctx,text,o.width);if(lines.length*size*1.42<=o.height||size<=18)break}
    ctx.fillStyle=o.color;ctx.textAlign=o.align||'left';ctx.textBaseline='top';const x=o.align==='center'?o.x+o.width/2:o.x;
    lines.forEach((l,i)=>ctx.fillText(l,x,o.y+i*size*1.42));return o.y+lines.length*size*1.42;
  }
  drawCard(){
    const r=this.reading,W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;const ctx=c.getContext('2d');
    const css=getComputedStyle(document.documentElement),v=(k,f)=>css.getPropertyValue(k).trim()||f;
    const bg=v('--t-bg','#8FD3FF'),surface=v('--t-surface','#FFFFFF'),ink=v('--t-ink','#111111'),body=v('--t-body','#2B2B2B'),font=getComputedStyle(document.body).fontFamily,head=v('--x-head',font);
    ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);ctx.fillStyle=ink;ctx.fillRect(72,72,960,1230);ctx.fillStyle=surface;ctx.fillRect(60,60,948,1218);ctx.strokeStyle=ink;ctx.lineWidth=6;ctx.strokeRect(60,60,948,1218);
    this.textBox(ctx,this.t('intro.title'),{x:108,y:102,width:852,height:50,size:32,weight:700,font,color:body});
    this.textBox(ctx,this.headline(),{x:108,y:162,width:852,height:116,size:78,font:head,color:ink});
    r.picks.forEach((p,i)=>{const x=108+i*284;ctx.fillStyle=p.hex;ctx.fillRect(x,290,284,330);ctx.strokeRect(x,290,284,330);
      const y=this.textBox(ctx,this.roleOf(p.role),{x:x+8,y:640,width:268,height:44,size:27,font,color:body,align:'center'});
      const y2=this.textBox(ctx,this.nameOf(p.hex),{x:x+8,y,width:268,height:98,size:34,weight:700,font,color:ink,align:'center'});
      this.textBox(ctx,p.hex.toUpperCase(),{x:x+8,y:y2,width:268,height:46,size:28,font,color:body,align:'center'})});
    const y=this.textBox(ctx,this.t('reading.match.'+r.match),{x:108,y:860,width:852,height:196,size:36,weight:700,font,color:ink});
    ctx.fillStyle=ink;ctx.fillRect(108,Math.max(y+14,1050),852,3);
    ctx.fillStyle=r.companion.hex;ctx.fillRect(108,1084,96,96);ctx.lineWidth=4;ctx.strokeRect(108,1084,96,96);
    const y3=this.textBox(ctx,this.t('reading.ui.companion'),{x:228,y:1084,width:732,height:42,size:27,font,color:body});
    this.textBox(ctx,this.nameOf(r.companion.hex)+' '+r.companion.hex.toUpperCase(),{x:228,y:y3+2,width:732,height:52,size:34,weight:700,font,color:ink});
    this.textBox(ctx,'dopabrain.com/color-personality',{x:108,y:1214,width:852,height:42,size:26,font,color:body});
    return c;
  }
  back(){if(this.step<=0){this.show('intro-screen');return}if(this.step<=3){this.step--;this.colors.pop();TYPE_ORDER.forEach(k=>this.scores[k]=0);this.colors.forEach(c=>this.scores[this.classify(c)]++);this.show('spectrum-screen');this.renderSpectrum();return}this.step--;const side=this.paletteChoices.pop(),pair=PALETTE_PAIRS[this.step-3];if(side&&pair)this.scores[pair[side].type]--;this.show('palette-screen');this.renderPalette()}
  reset(){this.clearAnswers();['share-status','save-status','copy-status'].forEach(id=>document.getElementById(id).textContent='');this.show('intro-screen')}
  updateProgress(){const pct=Math.min(100,(this.step+1)/7*100);document.querySelectorAll('.progress span').forEach(x=>x.style.width=pct+'%');document.getElementById('step-count').textContent=Math.min(7,this.step+1)+'/7';document.getElementById('step-count-2').textContent=Math.min(7,this.step+1)+'/7'}
  updateDestinations(){const lang=window.i18n?.getCurrentLanguage()||'ko';const guide=document.getElementById('next-action');guide.hidden=!['en','de','es','fr','ru','zh'].includes(lang);guide.href='/portal/blog/'+(guide.hidden?'en':lang)+'/what-your-favorite-color-says-about-you.html?source=color_personality_result';document.querySelectorAll('[data-related-slug]').forEach(a=>{const u=new URL(a.getAttribute('href'),location.origin);u.searchParams.set('lang',lang);u.searchParams.set('source','color_personality_result');a.href=u.pathname+u.search})}
  refreshVisible(){if(document.getElementById('spectrum-screen').classList.contains('active')){document.getElementById('spectrum-prompt').textContent=this.t(SPECTRUM_ROUNDS[this.step].key);this.labelPick()}if(document.getElementById('palette-screen').classList.contains('active'))this.renderPalette();if(document.getElementById('result-screen').classList.contains('active'))this.renderResult()}
  async share(){const data={title:this.t('meta.og_title'),text:this.t('share.text'),url:'https://dopabrain.com/color-personality/?lang='+(window.i18n?.getCurrentLanguage()||'ko')};try{if(navigator.share)await navigator.share(data);else if(!await SaveShare.copy(data.text+' '+data.url))return;this.track('color_personality_share');document.getElementById('share-status').textContent=this.t('share.success')}catch(e){if(e?.name!=='AbortError')document.getElementById('share-status').textContent=this.t('share.error')}}
  initTheme(){document.documentElement.dataset.theme=localStorage.getItem('color-choice-theme')==='dark'?'dark':'light'}
  toggleTheme(){const light=document.documentElement.dataset.theme!=='light';document.documentElement.dataset.theme=light?'light':'dark';localStorage.setItem('color-choice-theme',light?'light':'dark')}
  hexRgb(h){const n=parseInt(h.slice(1),16);return{r:n>>16,g:n>>8&255,b:n&255}}
  rgbHex(r,g,b){return'#'+[r,g,b].map(n=>Math.round(n).toString(16).padStart(2,'0')).join('')}
  rgbHsl(r,g,b){r/=255;g/=255;b/=255;const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2;let h=0;if(d){if(max===r)h=((g-b)/d)%6;else if(max===g)h=(b-r)/d+2;else h=(r-g)/d+4;h=(h*60+360)%360}return{h,s:d?d/(1-Math.abs(2*l-1))*100:0,l:l*100}}
}
document.addEventListener('DOMContentLoaded',()=>{window.colorChoiceMixer=new ColorChoiceMixer()});
