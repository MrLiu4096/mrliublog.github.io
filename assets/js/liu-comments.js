(() => {
  const root=document.getElementById('comments')
  if(!root)return
  const $=s=>root.querySelector(s)
  const book=root.dataset.book==='yes', path=root.dataset.key
  const status=$('#talk-status'), form=$('form'), send=$('[type=submit]'), box=$('textarea'), cancel=$('#talk-cancel'), list=$('#talk-list')
  const api='https://comment.ljx1.com'
  const opt=$('#talk-opt'), mail=form.elements.mail
  let config, parent=0, busy=false, turnstileLoad, previous, ticket
  function el(tag,text,cls){
    const e=document.createElement(tag)
    if(text)e.textContent=text
    if(cls)e.className=cls
    return e
  }
  function btn(text,handler){
    const b=el('button',text);b.type='button';b.onclick=handler;return b
  }
  function say(text,error=false){
    status.textContent=text;status.toggleAttribute('data-error',error)
  }

  async function call(route,body){
    const r=await fetch(api+route,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000),
      ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
    const data=await r.json()
    if(!r.ok)throw new Error(data.error||'暂时不可用，请稍后重试。')
    return data
  }
  let lastAddress=''
  function syncReminder(){
    const address=mail.value.trim().toLowerCase()
    const available=config?.mailEnabled && mail.validity.valid &&
      /^[a-z0-9_+%~-]+(?:\.[a-z0-9_+%~-]+)*@(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(address)
    if(!available||address!==lastAddress)opt.checked=false
    opt.parentElement.hidden=!available
    lastAddress=address
  }
  mail.addEventListener('input',syncReminder)
  mail.addEventListener('change',syncReminder)
  window.addEventListener('pageshow',syncReminder)
  function reply(item){
    if(busy)return
    recipient=item?.nick||''
    parent=item?.id||0
    cancel.hidden=!parent
    cancel.textContent=parent?'回复 '+item.nick+'　× 取消回复':''
    send.textContent=parent?'发送回复':book?'发送留言':'发表评论'
    if(item){form.scrollIntoView({block:'center'});box.focus({preventScroll:true})}
  }
  cancel.onclick=()=>{reply(null);box.focus()}
  box.oninput=()=>{$('output').textContent=box.value.length+' / 2000'}
  const faces=$('#talk-faces')
  $('#talk-emoji').onclick=e=>{faces.hidden=!faces.hidden;e.currentTarget.setAttribute('aria-expanded',String(!faces.hidden))}
  for(const emoji of ['😊','😂','👏','👍','❤️','🎉','🤝','💡','📻','🛠️','☕','🚀']){
    faces.append(btn(emoji,()=>{if(box.value.length+emoji.length<=2000)box.setRangeText(emoji,box.selectionStart,box.selectionEnd,'end');box.oninput();box.focus()}))
  }
  // Markdown subset rendered as text nodes only. Never inject user HTML or remote images.
  function markdown(text){
    const p=el('p')
    for(const part of text.split(/(`{3}[\s\S]+?`{3}|`[^`\n]+`|\*\*[^*]+\*\*|\*[^*\n]+\*)/g)){
      if(part.startsWith('```')&&part.endsWith('```'))p.append(el('code',part.slice(3,-3)))
      else if(part.length>2&&part.startsWith('`')&&part.endsWith('`'))p.append(el('code',part.slice(1,-1)))
      else if(part.startsWith('**')&&part.endsWith('**')&&part.length>4)p.append(el('strong',part.slice(2,-2)))
      else if(part.startsWith('*')&&part.endsWith('*')&&part.length>2)p.append(el('em',part.slice(1,-1)))
      else p.append(part)
    }
    return p
  }
  function render(item){
    const article=el('article',null,'talk-entry'+(item.parent?' talk-child':''))
    article.id='reply-'+item.id
    const top=el('div',null,'talk-user')
    const user=el(item.link?'a':'strong',item.nick)
    if(item.link&&/^https?:\/\//i.test(item.link)){user.href=item.link;user.target='_blank';user.rel='ugc nofollow noopener noreferrer'}
    top.append(el('i',Array.from(item.nick)[0]),user)
    if(item.author)top.append(el('b','博主'))
    if(item.sticky)top.append(el('b','置顶'))
    if(item.to)top.append(el('span','回复 '+item.to))
    top.append(el('time',new Date(item.at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})))
    const actions=el('div',null,'talk-actions')
    actions.append(btn('回复',()=>reply(item)))
    article.append(top,markdown(item.message),actions)
    return article
  }
  async function configure(){
    try{
      config=await call('/config')
      syncReminder()
      send.disabled=!config.accepting||(config.turnstileRequired!==false&&!config.siteKey)
      if(send.disabled)say('暂时无法提交，仍可阅读已公开的内容。')
      else say('')
    }catch{
      say('暂时无法连接评论服务。 ',true)
      status.append(btn('重试',configure))
    }
  }
  let version=0
  async function load(page=1,focus=0){
    const current=++version
    if(page===1)list.replaceChildren(el('div','正在读取…','talk-empty'))
    const params=new URLSearchParams({path,page})
    if(focus)params.set('focus',focus)
    try{
      const data=await call('/comments?'+params)
      if(version!==current)return
      if(page===1)list.replaceChildren()
      $('#talk-count').textContent=String(data.count)
      for(const item of data.items)list.append(render(item),...item.children.map(render))
      if(focus){
        const target=document.getElementById('reply-'+focus)
        if(target)requestAnimationFrame(()=>target.scrollIntoView({block:'center'}))
        else list.append(el('div','这条回复已不可见。','talk-empty'))
        list.append(btn('查看全部',()=>{history.replaceState(null,'','#comments');load()}))
      }else if(!data.count){
        list.append(el('div',book?'还没有留言，来打个招呼吧。':'还没有评论，欢迎分享你的经验。','talk-empty talk-none'))
      }else if(page<data.totalPages){
        list.append(btn('加载更多',e=>{e.target.remove();load(page+1)}))
      }
    }catch{
      if(version!==current)return
      const error=el('div','暂时无法读取评论。 ','talk-empty')
      error.append(btn('重试',()=>{error.remove();load(page,focus)}))
      if(page===1)list.replaceChildren(error)
      else list.append(error)
    }
  }

  // Only the explicit submit action can load Turnstile.
  function loadCheck(){
    if(window.turnstile)return Promise.resolve()
    if(!turnstileLoad)turnstileLoad=new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      const fail=()=>{
        clearTimeout(timer);script.remove();turnstileLoad=null
        reject(new Error('无法加载验证，请检查网络后重试。'))
      }
      const timer=setTimeout(fail,15000)
      script.onload=()=>{clearTimeout(timer);resolve()}
      script.onerror=fail
      document.head.append(script)
    })
    return turnstileLoad
  }
  const surface=$('#talk-surface'),veil=$('#talk-veil'),progress=$('#talk-progress')
  const phase=$('#talk-phase'),abort=$('#talk-abort')
  const cancelled=Symbol('cancelled')
  let recipient='',posting=''
  function position(){
    const r=veil.getBoundingClientRect()
    const top=Math.max(r.top,64),bottom=Math.min(r.bottom,innerHeight)
    const half=progress.offsetHeight/2+8
    progress.style.top=Math.max(half,Math.min(r.height-half,(top+bottom)/2-r.top))+'px'
  }
  function show(state){
    veil.dataset.state=state
    phase.textContent=state==='check'?'请完成人机验证':posting+(state==='sent'?'已提交':'发送中')
    abort.hidden=state!=='check'
    position()
  }
  const observer=new ResizeObserver(()=>{if(!veil.hidden)position()})
  observer.observe(progress)
  function preview(data){
    const card=el('article',null,'talk-entry talk-pending')
    const top=el('div',null,'talk-user')
    top.append(el('strong',data.nick.trim()),el('b','待审核'),el('span','仅自己可见'))
    if(data.parent)top.append(el('span','回复 '+recipient))
    card.append(top,markdown(data.message.trim()))
    card.tabIndex=-1
    $('#talk-pending').prepend(card)
    return card
  }
  async function verify(){
    await loadCheck()
    const mount=$('#talk-verification')
    return new Promise((resolve,reject)=>{
      let widget,done=false
      const finish=value=>{
        if(done)return
        done=true
        clearTimeout(timer)
        abort.onclick=null
        if(value===cancelled)reject(cancelled)
        else if(value)resolve(value)
        else reject(new Error('验证未完成，请重新提交。'))
        if(widget!==undefined)window.turnstile.remove(widget)
      }
      const retry=()=>finish(null)
      const timer=setTimeout(retry,180000)
      abort.onclick=()=>finish(cancelled)
      try{
        widget=window.turnstile.render(mount,{
          sitekey:config.siteKey,action:'comment',size:mount.clientWidth<300?'compact':'flexible',
          appearance:'interaction-only',retry:'never',callback:finish,
          'before-interactive-callback':()=>{if(!done)show('check')},
          'after-interactive-callback':()=>{if(!done)show('sending')},
          'error-callback':()=>{retry();return true},'timeout-callback':retry,'expired-callback':retry
        })
      }catch{retry()}
    })
  }

  form.onsubmit=async e=>{
    e.preventDefault()
    if(send.disabled||busy||!config?.accepting)return
    syncReminder()
    const fields=Object.fromEntries(new FormData(form))
    if(!fields.nick.trim()||!fields.message.trim()){say('请填写昵称和正文。',true);return}
    if(/^mr\s*liu$/i.test(fields.nick.trim())){
      say('这是博主专用昵称，请更换昵称。',true)
      form.elements.nick.focus()
      return
    }
    const payload={...fields,path,parent:parent||null,optedIn:config.mailEnabled&&opt.checked}
    const snapshot=JSON.stringify(payload)
    if(previous!==snapshot){ticket=crypto.randomUUID().replaceAll('-','');previous=snapshot}
    let card
    busy=true
    posting=parent?'回复':book?'留言':'评论'
    say('')
    faces.hidden=true
    $('#talk-emoji').setAttribute('aria-expanded','false')
    surface.inert=true
    send.disabled=true
    veil.hidden=false
    window.addEventListener('scroll',position,{passive:true})
    window.addEventListener('resize',position)
    show('sending')
    try{
      const submission={...payload,ticket}
      // An older Worker omits this setting and still requires a token.
      if(config.turnstileRequired!==false){
        submission.challenge=await verify()
        show('sending')
      }
      const response=await call('/comments',submission)
      if(response.waiting!==true)throw new TypeError()
      previous=null
      show('sent')
      await new Promise(resolve=>setTimeout(resolve,550))
      card=preview(payload)
      box.value='';box.oninput()
      opt.checked=false
    }catch(err){
      if(err!==cancelled)say(err.name==='Error'?err.message:'还没收到提交结果，原文已保留。请稍后重试。',true)
    }finally{
      window.removeEventListener('scroll',position)
      window.removeEventListener('resize',position)
      veil.hidden=true
      $('#talk-verification').replaceChildren()
      surface.inert=false
      busy=false
      send.disabled=false
      if(card){
        reply(null)
        card.focus({preventScroll:true})
        card.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
      }else send.focus({preventScroll:true})
    }
  }

  function start(){
    configure()
    const focus=/^#reply-([1-9]\d{0,14})$/.exec(location.hash)
    load(1,focus?.[1])
  }
  if(book||location.hash==='#comments'||location.hash.startsWith('#reply-')||!window.IntersectionObserver)start()
  else{
    const watch=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){watch.disconnect();start()}
    },{rootMargin:'450px'})
    watch.observe(root)
  }
})()
