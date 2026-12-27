/** Interaction-only animation primitives. The screen observer is attached
 * only to the currently visible screen, never all mounted screens. All work
 * is bounded to actual input or committed loading/content changes. */
const ACTION='button,a[href],summary,[role=button],[role=tab],[role=menuitem],[role=link],[role=switch],input[type=button],input[type=submit],input[type=reset],input[type=checkbox],input[type=radio]';
const LOADING='.sk13,.sk27,.rq27teaser-wait,[data-motion-loading],.weekWait13';
type Allowed=()=>boolean;

function targetOf(target: EventTarget | null): HTMLElement | null {
  const element=target instanceof Element ? target : null;
  if(!element)return null;
  const action=element.closest<HTMLElement>(ACTION);
  const label=element.closest<HTMLLabelElement>('label');
  const input=action instanceof HTMLInputElement && /^(checkbox|radio)$/.test(action.type)
    ? action : !action && label?.control instanceof HTMLInputElement && /^(checkbox|radio)$/.test(label.control.type)
      ? label.control : null;
  if(input) {
    if(input.disabled)return null;
    return label??input.labels?.[0]??input;
  }
  if(!action||action.matches(':disabled,[aria-disabled=true]')||action.closest('[inert],[hidden],[data-motion-closing]'))return null;
  return action;
}

export function installPressFeedback(doc: Document, allowed: Allowed): ()=>void {
  const active=new Map<HTMLElement,Animation>();
  const pointers=new Map<number,HTMLElement>();
  const justReleased=new WeakMap<HTMLElement,number>();
  const animate=(element: HTMLElement, held: boolean) => {
    if(!allowed()||!element.animate||element.closest('[inert],[hidden],[data-motion-closing]'))return;
    const style=getComputedStyle(element);
    const inline=style.display==='inline';
    const current=inline ? Number.parseFloat(style.opacity)||1 : Number.parseFloat(style.scale)||1;
    // A 6% contraction is comfortable on a 44px icon, but moves a
    // desktop row by dozens of pixels. Bound each edge to roughly 3px.
    const squeeze=inline ? .74 : Math.max(.94, 1-6/Math.max(1,element.offsetWidth,element.offsetHeight));
    const frame=(value:number):Keyframe=>inline?{opacity:value}:{scale:String(value)};
    active.get(element)?.cancel();
    const animation=element.animate(held
      ? [frame(current),frame(squeeze)]
      : [frame(current),{...frame(Math.min(current,squeeze)),offset:.18},frame(1)],
      {duration:held?100:230,easing:held?'cubic-bezier(.22,.7,.25,1)':'cubic-bezier(.16,1,.28,1)',fill:held?'forwards':'none'});
    animation.id=held?'hmo25-press':'hmo24-activation';
    active.set(element,animation);
    const forget=()=>{if(active.get(element)===animation)active.delete(element);};
    animation.oncancel=forget;
    if(!held)animation.onfinish=forget;
  };
  const clear=()=>{for(const a of active.values())a.cancel();active.clear();pointers.clear();};
  const down=(event:PointerEvent)=>{
    if(!event.isTrusted||event.button!==0||!event.isPrimary||!allowed())return;
    const element=targetOf(event.target);if(!element)return;
    pointers.set(event.pointerId,element);
    animate(element,true);
  };
  const up=(event:PointerEvent)=>{
    const element=pointers.get(event.pointerId);if(!element)return;
    pointers.delete(event.pointerId);
    if(event.type==="pointercancel" || !element.isConnected || element.closest("[hidden],[inert]")){
      active.get(element)?.cancel();
      active.delete(element);
      return;
    }
    justReleased.set(element,performance.now());
    animate(element,false);
  };
  const click=(event:MouseEvent)=>{
    if(!event.isTrusted||!allowed())return;
    const element=targetOf(event.target);if(!element)return;
    if(event.detail!==0&&performance.now()-(justReleased.get(element)??-Infinity)<170)return;
    justReleased.set(element,performance.now());
    animate(element,false);
  };
  const media=doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)');
  const sync=()=>{if(!allowed())clear();};
  const observer=new MutationObserver(sync);
  observer.observe(doc.documentElement,{attributeFilter:['data-motion']});
  media?.addEventListener('change',sync);
  doc.addEventListener('pointerdown',down,{capture:true,passive:true});
  doc.addEventListener('pointerup',up,{capture:true,passive:true});
  doc.addEventListener('pointercancel',up,{capture:true,passive:true});
  doc.addEventListener('click',click,true);
  doc.defaultView?.addEventListener('blur',clear);
  return ()=>{
    doc.removeEventListener('pointerdown',down,true);
    doc.removeEventListener('pointerup',up,true);
    doc.removeEventListener('pointercancel',up,true);
    doc.removeEventListener('click',click,true);
    doc.defaultView?.removeEventListener('blur',clear);
    media?.removeEventListener('change',sync);observer.disconnect();clear();
  };
}

function isLoading(node:Node):boolean{
  return node instanceof Element&&(node.matches(LOADING)||!!node.querySelector(LOADING));
}

// Card motion begins when real content first intersects the viewport,
// including horizontal rows and sections prefetched below the fold.
// Keep the shell, player, fixed layers, inputs and live counters stationary.
const CONTENT35 = [
  '[data-motion-card]','.fm20 .bh15','.fmh20','.profile63empty','.recent25row',
  '.feed61card','.artists69 > button','.cnl19 > .cn','.act13c','.compare41','.trw19',
  '.profile63panels > .tile','.frequency101','.hh23','.friend25','.pick29','.matchalbum28',
  '.repeat35card','.cnc19','.ab23','.ac23','.dkc13','.group68','.people68 > button','.editorial33List > li',
  '.inbox54 .nfr','.ptl16 > .ptr16','.records69 > .record69','.people69 > .row',
  '.cgrid > .tile','.cw15 .it','.orp14 .g3 > button','.later-row','.diary36-album',
  '.stats52card:not(.stats52hero)','.rcp13 .sc > .ln','.moments101 > .tile',
  '.club51card','.club51summary','.awards68 > div > button','.leaderboard25',
  '.swap37-album','.swap37-history > .tile','.release72 > .tile',
  '.album15-friendlist .row','.profileSettings48 .sound48','.editLinks71 > button',
  '.concert53schedule .cnc19','.match68','.clubHint28',
].join(',');

function visibleContent(stage: HTMLElement, allowed: Allowed) {
  const waiting = new Set<HTMLElement>();
  const show = (el: HTMLElement, order: number) => {
    waiting.delete(el);
    observer?.unobserve(el);
    if (!stage.contains(el) || !allowed()) { delete el.dataset.entry35; return; }
    el.dataset.entry35 = String(Math.min(order, 3));
  };
  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    const next = new Map<Element,number>();
    for (const entry of entries) {
      const el = entry.target as HTMLElement;
      if (!entry.isIntersecting || !waiting.has(el) || !entry.intersectionRect.width || !entry.intersectionRect.height) continue;
      const parent = el.parentElement ?? stage;
      const index = next.get(parent) ?? 0;
      next.set(parent, index + 1);
      show(el, index);
    }
  }, {threshold:[0,0.01]});
  const watch = (el: HTMLElement) => {
    if (el.dataset.entry35 || el.closest('.sk13,.sk27,.sk27card,[data-motion-loading],.wait35,[role=dialog]') ||
        el.parentElement?.closest(CONTENT35)) return;
    if (!observer) { show(el,0); return; }
    if (el.contains(document.activeElement)) return;
    el.dataset.entry35 = 'pending';
    waiting.add(el);
    observer.observe(el);
  };
  const scan = (node: Node) => {
    if (!(node instanceof HTMLElement) || !allowed()) return;
    if (node.matches(CONTENT35)) watch(node);
    if (node.childElementCount) node.querySelectorAll<HTMLElement>(CONTENT35).forEach(watch);
  };
  const remove = (node: Node) => {
    if (!(node instanceof HTMLElement) || !waiting.size || stage.contains(node)) return;
    const forget = (el: HTMLElement) => {
      if (waiting.delete(el)) { observer?.unobserve(el); delete el.dataset.entry35; }
    };
    forget(node);
    if (node.childElementCount) node.querySelectorAll<HTMLElement>('[data-entry35=pending]').forEach(forget);
  };
  const clear = () => {
    observer?.disconnect();
    waiting.clear();
    stage.querySelectorAll<HTMLElement>('[data-entry35]').forEach(el => delete el.dataset.entry35);
  };
  // Keyboard navigation can focus a card before the observer delivers a frame.
  const focus = (event: FocusEvent) => {
    if (!(event.target instanceof Element)) return;
    const card = event.target.closest<HTMLElement>('[data-entry35]');
    if (card && event.target.matches(':focus-visible')) {
      for (const effect of card.getAnimations?.() ?? []) {
        if ('animationName' in effect && effect.animationName === 'hmo28-card') effect.finish();
      }
    }
    if (card && waiting.delete(card)) {
      observer?.unobserve(card);
      delete card.dataset.entry35;
    }
  };
  stage.addEventListener('focusin', focus);
  scan(stage);
  return {scan, remove, clear, dispose: () => {stage.removeEventListener('focusin',focus);clear();}};
}

/** The route may have entered 400ms ago while the network/chunk was still
 * loading. Reveal real, committed content only at its replacement point.
 * No global subtree observer, polling, timers or transforms on page roots.
 * Never animate arbitrary scrolling or live ticker mutations. */
export function observeMotionContent(stage:HTMLElement, allowed:Allowed):()=>void{
  const active=new Map<HTMLElement,Animation>();
  const cards=visibleContent(stage,allowed);
  const candidates=new Set<HTMLElement>();
  let frame=0;
  const clear=()=>{for(const a of active.values())a.cancel();active.clear();candidates.clear();if(frame)cancelAnimationFrame(frame);frame=0;};
  const queue=(element:HTMLElement)=>{
    if(candidates.size<6)candidates.add(element);
  };
  const flush=()=>{
    frame=0;
    if(!allowed()){candidates.clear();return;}
    const nodes=[...candidates];candidates.clear();
    let count=0;
    for(const element of nodes){
      if(count>=4)break;
      if(!element.isConnected||!stage.contains(element)||element.closest('[hidden],[inert]')||
         element.matches(LOADING+',script,style,.sr,svg')||!element.getClientRects().length||
         nodes.some(n=>n!==element&&n.contains(element)))continue;
      if(!element.animate)continue;
      // Do not dim the entire shelf a second time over its own card animation.
      if(element.hasAttribute('data-entry35') || element.querySelector('[data-entry35]'))continue;
      if(element.matches('.home51reviews,.cnl19,.list68,.people68,.fg14,.records69,.artists69,.people69,.sr14,.ptl16') ||
         element.querySelector('.sr14 > :is(.ab23,.ac23,.dkc13),.group68,.feed61card'))continue;
      active.get(element)?.cancel();
      // Explicit panel entrance effects already reveal this committed node.
      // Reading opacity during a concurrent CSS animation would sample a
      // transient value, leaving a visible jump to 1 after the WAAPI fade.
      const alreadyEntering=element.getAnimations().some(animation=>
        animation.playState!=='finished'&&animation.playState!=='idle'&&
        ('animationName' in animation||('transitionProperty' in animation&&animation.transitionProperty==='opacity')));
      if(alreadyEntering)continue;
      const opacity=Number.parseFloat(getComputedStyle(element).opacity);
      const end=Number.isFinite(opacity)?opacity:1;
      if(end<.1)continue;
      // Opacity only preserves fixed/sticky descendants, scroll anchors and
      // pointer hitboxes. Deliberate safe foreground transforms live in CSS.
      const animation=element.animate([{opacity:Math.min(.24,end)},{opacity:end}],
        {duration:350,easing:'cubic-bezier(.25,.55,.25,1)'});
      animation.id='hmo25-content-ready';active.set(element,animation);count++;
      animation.onfinish=animation.oncancel=()=>{if(active.get(element)===animation)active.delete(element);};
    }
  };
  const observer=new MutationObserver(records=>{
    if(!allowed())return;
    // React often removes a fallback and inserts its replacement in
    // separate mutations. Never replay siblings already visible to the user.
    const changed=new Set<Node>();
    for(const record of records){
      record.removedNodes.forEach(cards.remove);
      record.addedNodes.forEach(cards.scan);
      if(record.removedNodes.length && Array.from(record.removedNodes).some(isLoading))changed.add(record.target);
    }
    for(const record of records){
      if(!changed.has(record.target))continue;
      for(const node of record.addedNodes){
        if(node instanceof HTMLElement&&!node.matches(LOADING))queue(node);
      }
    }
    if(candidates.size&&!frame)frame=requestAnimationFrame(flush);
  });
  const sync=()=>{if(!allowed()){cards.clear();clear();}};
  const preference=new MutationObserver(sync);
  preference.observe(stage.ownerDocument.documentElement,{attributeFilter:['data-motion']});
  const media=stage.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)');
  media?.addEventListener('change',sync);
  observer.observe(stage,{childList:true,subtree:true});
  return()=>{observer.disconnect();cards.dispose();preference.disconnect();media?.removeEventListener('change',sync);clear();};
}
