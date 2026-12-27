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

/** The route may have entered 400ms ago while the network/chunk was still
 * loading. Reveal real, committed content only at its replacement point.
 * No global subtree observer, polling, timers or transforms on page roots.
 * Never animate arbitrary scrolling or live ticker mutations. */
export function observeMotionContent(stage:HTMLElement, allowed:Allowed):()=>void{
  const active=new Map<HTMLElement,Animation>();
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
      if(element.matches('.home51reviews,.cnl19,.list68,.people68,.fg14,.records69,.artists69,.people69,.discovery69 .sr14') ||
         element.querySelector('.discovery69 .sr14 > :is(.ab23,.ac23,.dkc13),.group68'))continue;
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
  const sync=()=>{if(!allowed())clear();};
  const preference=new MutationObserver(sync);
  preference.observe(stage.ownerDocument.documentElement,{attributeFilter:['data-motion']});
  const media=stage.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)');
  media?.addEventListener('change',sync);
  observer.observe(stage,{childList:true,subtree:true});
  return()=>{observer.disconnect();preference.disconnect();media?.removeEventListener('change',sync);clear();};
}
