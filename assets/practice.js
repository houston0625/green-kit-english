/* GreenKit English：練習頁（practice.html?u=單元&m=s 句型練習 / m=l 聽力練習）。
   每回從題庫隨機抽題（題庫可以設定每回幾題、能不能選「全部題目」）；填空和寫單字用鍵盤打字；答錯第一次給提示和課本／習作頁碼，第二次直接看答案。
   畫面：上方是 15 顆踏腳石的小路（角色一題走一步，答對種花）；每題由一位角色出題，題目是它的對話框；
   答對噴花瓣、花飛進右上角的花朵數；連續答對有全員歡呼；成績是一座花園。
   題庫寫「風格：插畫」的單元（Unit 7 以後）改用插畫版面：出題的是會動的魔法師（等作答時思考、答對施魔法、
   答錯翻魔法書、聽力戴耳機），開始和成績畫面用插畫，不出現皮克敏。
   大考（practice.html?exam=4-7）：把好幾個單元的題庫合在一起隨機出題；跟考試一樣每題只能答一次、沒有提示，
   最後算分數；考完可以把答錯的題目挑出來，用一般練習的方式（有提示）再練。 */
(() => {
  const { $, esc, shuffle, pick, sayEn, stopSay, ICON, pikImg, hop, CREW, PETAL, flowerSVG, sproutSVG, LISTEN } = GK;
  const P = new URLSearchParams(location.search);
  const U = GK.UNITS.includes(+P.get('u')) ? +P.get('u') : 1;
  const mode = P.get('m');
  const EXAM = (GK.EXAMS || []).find(e => e.id === P.get('exam')) || null;
  /* exam＝現在這一回是大考（每題一次機會、沒有提示）；redo＝大考後把錯的題目再練；lastStart＝「再來一次」要做的事 */
  let exam = false, redo = false, lastStart = null;
  const LISTEN_MODE = mode === 'l';
  /* themed＝插畫版面；words＝單字練習（m=v 選考法、m=dictation 英文聽寫、m=translate 看中文寫英文） */
  let themed = false, words = false, dictation = false, MODE_NAME = LISTEN_MODE ? '聽力練習' : '句型練習';
  const ART_FLOWERS = ['#8FB8FF', '#BFD6FF', '#FFFFFF', '#A8C4F2', '#D9C8FF', '#FFE6A3'];   /* 藍色花海的顏色 */
  const ANIM = n => `assets/anim/${n}`;
  /* 魔法師動畫：think 思考、listen 戴耳機、magic 施魔法、book 翻魔法書、levelup 升級、field 花海 */
  function mageHTML(state, cls = 'mage') {
    if (GK.reduceMotion) return `<img class="${cls}" src="${ANIM(state)}.jpg" alt="" data-state="${state}">`;
    return `<video class="${cls}" src="${ANIM(state)}.mp4" poster="${ANIM(state)}.jpg" data-state="${state}" muted autoplay loop playsinline webkit-playsinline disablepictureinpicture preload="auto"></video>`;
  }
  function playAll(root = document) { root.querySelectorAll('video').forEach(v => { v.muted = true; const p = v.play(); if (p) p.catch(() => {}); }); }
  function setMage(state) {
    const v = main.querySelector('.host .mage'); if (!v || v.dataset.state === state) return;
    v.dataset.state = state;
    if (v.tagName === 'IMG') { v.src = ANIM(state) + '.jpg'; return; }
    v.poster = ANIM(state) + '.jpg'; v.src = ANIM(state) + '.mp4'; playAll(v.parentNode);
  }
  /* 英文聽寫：單字練習選了英文聽寫，或大考裡抽到用聽寫考的單字 */
  const isDict = x => x.type === '寫單字' && (dictation || !!x.dict);
  const mageMini = () => '<img class="pik mage-mini" src="assets/anim/avatar-s.webp" alt="" draggable="false">';
  const HOSTS = CREW.filter(k => k !== 'red');   /* 紅色角色負責答錯時的提示 */
  let BADGE = ['#FFD43B', '#3F86E6', '#8A5CC9', '#F9A8CB'];   /* 選項 A～D 的顏色；插畫風格改成金、藏青、紫、天藍 */
  const main = $('#main');
  let unit = null, list = [], idx = 0, marks = [], streak = 0, hosts = [], walker = 'wing';
  /* marks[i]：花的顏色＝第一次就答對；'sprout'＝改過才答對；'miss'＝看了答案；沒有＝還沒做。分數從 marks 算，回去重做會更新 */
  const score = () => marks.filter(m => m && m !== 'sprout' && m !== 'miss').length;
  let it = null, tries = 0, finished = false, allMode = false;

  /* ---------- 頂列：聲音、花朵數、小路 ---------- */
  const sndBtn = $('#soundBtn');
  function renderSound() { sndBtn.innerHTML = (GK.soundOn ? ICON.spk : ICON.mute) + `<span>朗讀 ${GK.soundOn ? '開' : '關'}</span>`; sndBtn.setAttribute('aria-pressed', GK.soundOn); }
  sndBtn.onclick = () => { GK.setSound(!GK.soundOn); renderSound(); };
  renderSound();
  $('#homeBtn').innerHTML = ICON.home + '<span>回首頁</span>';
  $('#homeBtn').addEventListener('click', stopSay);
  const bloomEl = $('#bloom');
  function renderBloom(pop) {
    bloomEl.hidden = false;   /* 開始練習後才出現（開始畫面不顯示空的花朵數） */
    bloomEl.innerHTML = flowerSVG(themed ? '#8FB8FF' : '#F9B3CC') + `<b>${score()}</b>`;
    if (pop && !GK.reduceMotion) { bloomEl.classList.remove('pop'); void bloomEl.offsetWidth; bloomEl.classList.add('pop'); }
  }
  function renderTrail() {
    const n = list.length;
    $('#trail').hidden = !n;   /* 開始畫面還沒有題目，不留空白 */
    if (!n) { $('#trail').innerHTML = ''; return; }
    const pos = Math.min(idx, n - 1);
    /* 每一題是一個寫著題號的圓形按鈕，點了就跳到那一題；做過的題目上面長花或小芽。
       題目多、螢幕窄時，每個按鈕至少留 40px，小路可以左右滑 */
    const t = $('#trail');
    t.innerHTML = `<div class="trail-scroll"><div class="trail-inner" style="min-width:${n * 40}px"><div class="path"></div>${list.map((_, i) => {
      const m = marks[i];
      return `<button type="button" class="qdot ${i === idx ? 'cur' : ''} ${m ? 'done ' + (m === 'sprout' || m === 'miss' ? 'sp' : 'fl') : ''}" data-go="${i}" style="left:${(i + .5) / n * 100}%" aria-label="第 ${i + 1} 題">${i + 1}${m ? `<i class="mark">${m === 'sprout' || m === 'miss' ? sproutSVG() : flowerSVG(m)}</i>` : ''}</button>`;
    }).join('')}<span class="walker" style="left:${(pos + .5) / n * 100}%">${themed ? mageMini() : pikImg(walker)}</span></div></div>
      <span class="trail-text">${idx < n ? `第 ${idx + 1} / ${n} 題` : '完成！'}</span>`;
    const sc = t.querySelector('.trail-scroll'), cur = t.querySelector('.qdot.cur');
    if (cur && sc.scrollWidth > sc.clientWidth) sc.scrollLeft = cur.offsetLeft - sc.clientWidth / 2;
  }
  /* 點小路上的石頭：直接跳到那一題重新練 */
  $('#trail').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && list.length) goTo(+b.dataset.go); });
  function goTo(i) { idx = Math.max(0, Math.min(i, list.length)); show(); window.scrollTo({ top: 0, behavior: GK.reduceMotion ? 'auto' : 'smooth' }); }

  /* ---------- 開始 ---------- */
  const loading = EXAM
    ? Promise.all(EXAM.units.map(n => GK.loadUnit(n).then(d => [n, d]))).then(pairs => {
      /* 把每個單元的題目合成一個大題庫；每一組題目的名稱前面標上單元 */
      const sections = [];
      pairs.forEach(([n, d]) => d.sections.forEach(sec => {
        const ns = { ...sec, name: `Unit ${n}｜${sec.name}` };
        ns.items = sec.items.filter(i => !GK.isListen(i)).map(i => ({ ...i, sec: ns, unitNo: n }));
        if (ns.items.length) sections.push(ns);
      }));
      return { title: EXAM.title, scope: EXAM.scope, style: '插畫', art: GK.ART, cover: 'magic', perRound: EXAM.sizes[0], allowAll: false, sections };
    })
    : GK.loadUnit(U);
  loading.then(u => {
    unit = u;
    themed = u.style === '插畫';
    if (EXAM) { examStart(u); return; }
    words = themed && ['v', 'dictation', 'translate'].includes(mode);
    dictation = words && mode === 'dictation';
    if (words) MODE_NAME = dictation ? '英文聽寫' : mode === 'translate' ? '看中文寫英文' : '單字練習';
    if (themed) {
      document.body.classList.add('theme-art');
      BADGE = ['#C9A24B', '#2D4A86', '#7B6BB5', '#5E9BD8'];
      /* 單字練習只出「寫單字」；句型練習出其他題型（聽力題照樣只在聽力練習） */
      u.sections = u.sections.filter(s => s.items.some(i => GK.isListen(i) || (i.type === '寫單字') === words));
      u.sections.forEach(s => { s.items = s.items.filter(i => GK.isListen(i) || (i.type === '寫單字') === words); });
    }
    document.title = `Unit ${U} ${MODE_NAME}｜GreenKit English`;
    $('#unitName').textContent = u.title;
    $('#modeName').textContent = MODE_NAME;
    if (words && mode === 'v') {
      const nv = u.sections.reduce((s, x) => s + x.items.filter(i => !GK.isListen(i)).length, 0);
      main.innerHTML = `<section class="card start art-start">
        <div class="art-frame">${GK.artImg(u.art[1 % u.art.length])}</div>
        <div class="art-text"><p class="kicker">${esc(u.title)}</p><h1>單字練習</h1>
          <p class="sub">${esc(u.scope)}・單字 ${nv} 個。選一種考法：</p>
          <div class="pick"><a class="btn primary big" href="practice.html?u=${U}&m=dictation">${ICON.spk}英文聽寫<small>聽英文，拼出單字</small></a>
          <a class="btn sun big" href="practice.html?u=${U}&m=translate">${ICON.book}看中文寫英文<small>看中文，打出英文</small></a></div></div>
      </section>`;
      return;
    }
    const total = u.sections.reduce((s, x) => s + x.items.filter(i => GK.isListen(i) === LISTEN_MODE).length, 0);
    const per = Math.min(u.perRound, total), choose = u.allowAll && total > per;
    const reading = dictation || LISTEN_MODE || u.sections.some(x => x.items.some(i => i.type === '填空'));
    const info = `上面的題號可以點，隨時跳到任何一題；第一次就答對會${themed ? '開出一朵藍色的花' : '種出一朵花'}！<br>${esc(u.scope)}・題庫 ${total} 題。${reading ? `<br><b>${dictation ? '聽英文後拼出單字或片語。' : LISTEN_MODE ? '' : '課文填空會念句子給你聽。'}請把聲音打開，點角色可以再聽一次。</b>` : ''}`;
    const buttons = choose ? `<p class="pick-title">選一種練習方式：</p><div class="pick">
        <button class="btn primary big" id="goBtn">${ICON.next}隨機 ${per} 題<small>每次都不一樣</small></button>
        <button class="btn sun big" id="allBtn">${ICON.book}全部 ${total} 題<small>照課本順序</small></button></div>`
      : `<button class="btn primary big" id="goBtn">${ICON.next}出發！</button>`;
    main.innerHTML = themed ? `<section class="card start art-start">
        <div class="art-frame">${GK.artImg(u.art[(dictation ? 4 : words ? 1 : LISTEN_MODE ? 3 : 2) % u.art.length])}</div>
        <div class="art-text"><p class="kicker">${esc(u.title)}</p><h1>${MODE_NAME}</h1><p class="sub">${info}</p>${buttons}</div>
      </section>`
      : `<section class="card start">
      <div class="crew hopper big">${shuffle(CREW).map(k => pikImg(k)).join('')}</div>
      <p class="kicker">${esc(u.title)}</p>
      <h1>${MODE_NAME}</h1>
      <p class="sub">${info}</p>
      ${buttons}
    </section>`;
    /* 題目不多（不到一回的題數）時，照課本順序全部練 */
    const go = all => { if (reading) { if (!GK.soundOn) { GK.setSound(true); renderSound(); } GK.unlockSpeech(); } newRound(all || total <= per); };
    $('#goBtn').onclick = () => go(false);
    if (choose) $('#allBtn').onclick = () => go(true);
  }).catch(() => {
    main.innerHTML = `<section class="card start"><h1>題庫讀不到</h1><p class="sub">請用網址打開這個網站（不要直接點兩下 html 檔），或稍後再試一次。</p><a class="btn" href="index.html">${ICON.home}回首頁</a></section>`;
  });

  /* ---------- 大考 ---------- */
  /* 四種考法：綜合（三大題都考）、只考單字、只考課文聽寫填空、只考文法和閱讀 */
  const examCat = i => i.type === '寫單字' ? 0 : i.type === '填空' ? 1 : 2;
  const KINDS = [
    { k: 'all', name: '綜合', sub: '三大題都考', info: '會考三大題：<b>一、單字</b>（英文聽寫、看中文寫英文）　<b>二、課文聽寫填空</b>　<b>三、文法和閱讀</b>' },
    { k: 0, name: '單字', sub: '聽寫、看中文寫英文', info: '只考<b>單字</b>：一半是英文聽寫（聽英文拼出來），一半是看中文寫英文。' },
    { k: 1, name: '課文聽寫填空', sub: '聽句子，打出空格', info: '只考<b>課文聽寫填空</b>：念完整的課文句子，把空格的單字打出來。' },
    { k: 2, name: '文法和閱讀', sub: '選擇、排字卡、對或錯', info: '只考<b>文法和閱讀</b>：選擇題、挑正確的句子、排字卡、對或錯。' }
  ];
  const examPool = kind => unit.sections.flatMap(x => x.items).filter(i => kind === 'all' || examCat(i) === kind);
  function examStart(u) {
    document.body.classList.add('theme-art');
    BADGE = ['#C9A24B', '#2D4A86', '#7B6BB5', '#5E9BD8'];
    MODE_NAME = '大考';
    document.title = `${EXAM.title}｜GreenKit English`;
    $('#unitName').textContent = EXAM.scope;
    $('#modeName').textContent = EXAM.title;
    let kind = 'all';
    main.innerHTML = `<section class="card start art-start">
      <div class="art-frame">${GK.artImg('magic')}</div>
      <div class="art-text"><p class="kicker">${esc(EXAM.scope)}</p><h1>${esc(EXAM.title)}</h1>
        <p class="sub">從 ${EXAM.units.map(n => 'Unit ' + n).join('、')} 的題庫隨機出題，每次都不一樣。<br>
        <b>跟考試一樣：每題只能回答一次，答錯不會有提示。</b>全部寫完會算分數，還可以把錯的題目再練一次。<b>請把聲音打開。</b></p>
        <p class="pick-title">① 選要考什麼：</p>
        <div class="kinds" id="kinds">${KINDS.map(x => `<button class="kind" data-k="${x.k}" aria-pressed="${x.k === kind}"><b>${x.name}</b><small>${x.sub}・${examPool(x.k).length} 題</small></button>`).join('')}</div>
        <p class="kind-info" id="kindInfo"></p>
        <p class="pick-title">② 選題數，開始考試：</p>
        <div class="pick" id="sizes"></div></div>
    </section>`;
    /* 題數：題庫夠才有 40 題；不夠就改成「全部 N 題」 */
    function renderSizes() {
      const total = examPool(kind).length, info = KINDS.find(x => x.k === kind);
      const ns = [...new Set(EXAM.sizes.map(n => Math.min(n, total)))];
      $('#kindInfo').innerHTML = info.info;
      $('#sizes').innerHTML = ns.map((n, i) => `<button class="btn ${i ? 'sun' : 'primary'} big" data-n="${n}">${ICON.next}${n === total ? '全部 ' : ''}${n} 題<small>${i ? '大考' : '小考'}</small></button>`).join('');
    }
    renderSizes();
    $('#kinds').onclick = e => {
      const b = e.target.closest('[data-k]'); if (!b) return;
      kind = b.dataset.k === 'all' ? 'all' : +b.dataset.k;
      $('#kinds').querySelectorAll('.kind').forEach(x => x.setAttribute('aria-pressed', x === b));
      renderSizes();
    };
    $('#sizes').onclick = e => {
      const b = e.target.closest('[data-n]'); if (!b) return;
      if (!GK.soundOn) { GK.setSound(true); renderSound(); }
      GK.unlockSpeech(); startExam(+b.dataset.n, kind);
    };
  }
  /* 每個單元的「單字、課文聽寫、文法閱讀」各是一堆，輪流抽（只考一種時就只有那一種的堆），抽出來的題目照三大題、單元排好 */
  function startExam(n, kind = 'all') {
    exam = true; redo = false; lastStart = () => startExam(n, kind);
    const all = examPool(kind), pools = [];
    EXAM.units.forEach(u => [0, 1, 2].forEach(c => { const pl = shuffle(all.filter(i => i.unitNo === u && examCat(i) === c)); if (pl.length) pools.push(pl); }));
    const out = [];
    while (out.length < n && pools.some(pl => pl.length)) {
      for (const pl of shuffle(pools)) { if (out.length >= n) break; if (pl.length) out.push(pl.pop()); }
    }
    out.forEach(i => { i.dict = i.type === '寫單字' && Math.random() < .5; });   /* 單字一半聽寫、一半看中文 */
    $('#modeName').textContent = EXAM.title + (kind === 'all' ? '' : '｜' + KINDS.find(x => x.k === kind).name);
    begin(shuffle(out).sort((a, b) => examCat(a) - examCat(b) || a.unitNo - b.unitNo));
  }
  /* 大考後：把答錯的題目用一般練習的方式（有提示、可以改）再練 */
  function startRedo(items) {
    exam = false; redo = true; lastStart = () => startRedo(items);
    begin(items.slice());
  }

  function newRound(all = allMode) {
    allMode = all; exam = false; redo = false; lastStart = () => newRound(all);
    begin(all ? GK.drawAll(unit, LISTEN_MODE) : GK.draw(unit, LISTEN_MODE));
  }
  function begin(items) {
    list = items; idx = 0; marks = []; streak = 0;
    walker = pick(CREW);
    hosts = [];
    while (hosts.length < list.length) hosts.push(...shuffle(HOSTS));
    renderBloom();
    show();
  }

  /* ---------- 題目 ---------- */
  const fillBlank = (q, a) => q.replace('___', a);
  const fullSentence = item => item.type === '選擇' && item.q.includes('___') ? fillBlank(item.q, item.a) : item.type === '是非' ? item.q : answerText(item);
  /* Q: … A: … 分兩行；___ 變成空格 */
  function qHTML(q, ans) {
    const blank = ans != null ? `<span class="blank filled">${esc(ans)}</span>` : '<span class="blank">&nbsp;</span>';
    const one = s => esc(s).replace(/&lt;br&gt;/g, '<br>').replace('___', '\u0000').replace('\u0000', blank);   /* 題目裡的 <br> 是換行 */
    const parts = q.split(/\s+(?=A:\s)/);
    if (parts.length === 2 && /^Q:\s/.test(parts[0])) return `<span class="qa"><b>Q:</b> ${one(parts[0].slice(2).trim())}</span><span class="qa"><b>A:</b> ${one(parts[1].slice(2).trim())}</span>`;
    return one(q);
  }
  /* 填空：題目可以有說話的人（Dad: …）和最後的中文提示（…）；每個 ___ 是一個打字的空格 */
  const fillParts = q => { const m = q.match(/^([A-Z][A-Za-z]*):\s+(.*)$/); const body = m ? m[2] : q; const z = body.match(/^(.*?)\s*(（[^）]*）)\s*$/); return { who: m ? m[1] : '', text: z ? z[1] : body, zh: z ? z[2] : '' }; };
  const GAP = '<input class="gap" type="text" inputmode="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="空格">';
  function fillHTML(q, input) {
    const p = fillParts(q);
    return `${p.who ? `<span class="who">${esc(p.who)}</span>` : ''}${esc(p.text).split('___').join(input ? GAP : '<span class="blank">&nbsp;</span>')}${p.zh ? `<span class="zh-hint">${esc(p.zh)}</span>` : ''}`;
  }
  const fillFull = item => { const a = item.a.split(' / '); let k = 0; return fillParts(item.q).text.replace(/___/g, () => a[k++] || ''); };
  const answerText = item => item.type === '重組' ? item.a.split(' / ').join(' ') : item.type === '填空' ? fillFull(item) : item.a;
  const readText = item => isDict(item) ? item.a : item.type === '填空' ? fillFull(item) : item.q;   /* 要念出來的句子：填空念完整的課文句（不念說話的人和中文提示） */
  const typed = item => item.type === '填空' || item.type === '寫單字';
  const passageHTML = sec => sec.passage.filter(l => l.trim()).map(l => `<p>${esc(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</p>`).join('');
  const pagePill = (sec, self) => sec.page ? `<span class="page-pill">${ICON.book}${self ? '相關內容在' : '翻到'} ${esc(sec.page)}</span>` : '';
  /* 自編題：課本和習作上沒有這一題，是額外練習 */
  const SELF_TAG = '<span class="src-tag">自編練習</span>';
  const selfNote = item => item.self ? `<p class="self-note">${ICON.book}這題是額外練習，課本和習作上沒有這一題${item.sec.page ? `；用到的內容在 ${esc(item.sec.page)}` : ''}。</p>` : '';
  const hostEl = () => main.querySelector('.host .pik');
  /* 不能作答的題目文字：成績頁的清單、大考裡已經答過的題目 */
  const staticQ = x => GK.isListen(x) ? '聽到：' + esc(x.q) : isDict(x) ? '（英文聽寫）' : x.type === '重組' || x.type === '拼字' || x.type === '寫單字' ? esc(x.q || '') : x.type === '填空' ? fillHTML(x.q) : qHTML(x.q);
  /* 大考：答過的題目不能再改，只顯示對錯和正確答案 */
  function showDone() {
    const ok = marks[idx] !== 'miss';
    main.innerHTML = `<section class="scene-q" style="--hc:#C9A24B">
      <div class="host"><div class="mage-frame">${mageHTML(ok ? 'magic' : 'book')}</div></div>
      <div class="card q">
        <div class="qhead"><span class="tags"><span class="sec-tag">${esc(it.sec.name)}</span>${it.self ? SELF_TAG : ''}</span><span class="qnum">${idx + 1} / ${list.length}</span></div>
        <p class="prompt">這題已經作答了：<span class="why ${ok ? 'sprout' : 'miss'}">${ok ? '答對' : '答錯'}</span></p>
        <p class="sentence done-q">${staticQ(it)}</p>
        <p class="ra">正確答案：<b>${esc(answerText(it))}</b></p>
        ${ok ? '' : `<p class="done-hint">${ruleText()}</p>${pagePill(it.sec, it.self)}`}
        <div class="nav split"><button class="btn" id="prevBtn" ${idx ? '' : 'hidden'}>${ICON.prev}上一題</button><button class="btn big primary" id="nextBtn">${idx + 1 < list.length ? '下一題' : '看成績'}${ICON.next}</button></div>
      </div>
    </section>`;
    $('#nextBtn').onclick = () => goTo(idx + 1);
    $('#prevBtn').onclick = () => goTo(idx - 1);
    playAll(main);
  }

  function show() {
    stopSay();
    renderTrail();
    if (idx >= list.length) { result(); return; }
    it = list[idx]; tries = 0; finished = false;
    GK.cur = it;   /* 給自動測試用 */
    if (exam && marks[idx]) { showDone(); return; }
    const sec = it.sec, lis = GK.isListen(it), host = hosts[idx];
    /* 課文填空會念整句給孩子聽（和上課考聽寫一樣），孩子聽完把空格打出來 */
    const reads = isDict(it) || lis || it.type === '填空';
    let prompt = '', body = '';
    if (lis) {
      prompt = LISTEN[it.type];
      body = `<div class="listen"><button class="btn primary big" data-a="play">${ICON.spk}播放</button><button class="btn" data-a="slow">${ICON.turtle}慢慢念</button></div><p class="heard" hidden></p>`;
    } else if (it.type === '選擇') {
      prompt = it.q.includes('___') ? '選出正確的答案，填進空格' : '選出正確的答案';
      body = `<p class="sentence" id="sent">${qHTML(it.q)}</p>`;
    } else if (it.type === '挑正確') {
      prompt = '哪一句是對的？';
      body = it.q ? `<p class="zh">${esc(it.q)}</p>` : '';
    } else if (it.type === '重組') {
      prompt = '照順序點字卡，排出正確的句子';
      body = (it.q ? `<p class="zh">${esc(it.q)}</p>` : '') + '<div class="slots" id="slots"></div>';
    } else if (it.type === '拼字') {
      prompt = '照順序點字母，拼出英文';
      body = `<p class="zh big">${esc(it.q)} <button class="icon-btn" data-a="say" aria-label="聽發音">${ICON.spk}</button></p><div class="slots spell" id="slots"></div>`;
    } else if (it.type === '是非') {
      prompt = '這句話對不對？';
      body = `<p class="sentence">${esc(it.q)}</p>`;
    } else if (it.type === '填空') {
      prompt = '仔細聽，把聽到的字打進空格';
      body = `<div class="listen"><button class="btn primary big" data-a="play">${ICON.spk}播放</button><button class="btn" data-a="slow">${ICON.turtle}慢慢念</button></div><p class="sentence fill" id="fill">${fillHTML(it.q, true)}</p>`;
    } else if (it.type === '寫單字') {
      prompt = isDict(it) ? '聽英文，拼出單字或片語' : '打出課本上的英文';
      body = `${isDict(it) ? `<div class="listen"><button class="btn primary big" data-a="play">${ICON.spk}播放</button><button class="btn" data-a="slow">${ICON.turtle}慢慢念</button></div>` : `<p class="zh big">${esc(it.q)}</p>`}<p class="sentence fill" id="fill">${GAP.replace('class="gap"', 'class="gap wide"')}</p>`;
    }
    const passage = sec.passage.length ? `<details class="passage" open><summary>${ICON.book}看文章</summary><div class="ptext">${passageHTML(sec)}</div></details>` : '';
    main.innerHTML = `<section class="scene-q" style="--hc:${themed ? '#C9A24B' : GK.PETAL[host]}">
      <div class="host hopper ${reads ? 'speaker' : ''}" ${reads ? 'data-a="play" role="button" aria-label="再聽一次"' : ''}>
        ${themed ? `<div class="mage-frame">${mageHTML(reads ? 'listen' : 'think')}</div>` : pikImg(host, 'enter')}
        ${reads ? `<span class="host-hint">${ICON.spk}點我再聽</span>` : ''}
      </div>
      <div class="card q">
        <div class="qhead"><span class="tags"><span class="sec-tag">${esc(sec.name)}</span>${it.self ? SELF_TAG : ''}</span><span class="qnum">${idx + 1} / ${list.length}</span></div>
        ${selfNote(it)}
        ${passage}
        <p class="prompt">${esc(prompt)}</p>
        ${body}
        <div class="answers" id="answers"></div>
        <div class="feedback" id="fb" hidden></div>
        ${marks[idx] && !exam ? `<p class="redo-note">這題做過了（${marks[idx] === 'sprout' || marks[idx] === 'miss' ? '上次長了小芽' : '上次種了一朵花'}），再練一次吧！</p>` : ''}
        <div class="nav split"><button class="btn" id="prevBtn" ${idx ? '' : 'hidden'}>${ICON.prev}上一題</button><button class="btn big" id="nextBtn">${idx + 1 < list.length ? '下一題' : exam ? '交卷，看成績' : '看我的花園'}${ICON.next}</button></div>
      </div>
    </section>`;
    $('#nextBtn').onclick = () => goTo(idx + 1);
    $('#prevBtn').onclick = () => goTo(idx - 1);
    main.querySelector('.scene-q').addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'play') speak(readText(it));
      else if (a === 'slow') speak(readText(it), true);
      else if (a === 'say') speak(it.type === '拼字' ? it.a : b.dataset.t);
    });
    if (themed) playAll(main);
    if (it.type === '重組' || it.type === '拼字') tiles();
    else if (typed(it)) typing();
    else options();
    if (reads) {
      const question = it;
      setTimeout(() => { if (it === question && idx < list.length && !finished) speak(readText(question)); }, 650);
    }
  }
  /* 念的時候出題角色會一直跳 */
  function speak(t, slow) {
    const h = hostEl();
    const ok = sayEn(t, slow, () => h && h.classList.remove('talking'));
    if (ok) { if (h) h.classList.add('talking'); }
    else fb('red', GK.soundOn ? '這台裝置不能朗讀英文。' : '朗讀是關的，先按右上角「朗讀」打開。');
  }

  /* ---------- 選擇、挑正確、是非、聽力 ---------- */
  function options() {
    const box = $('#answers');
    const tf = it.type === '是非';
    const opts = tf ? ['對', '錯'] : shuffle([it.a, ...it.others]);
    box.className = 'answers' + (tf ? ' tf' : opts.some(o => o.length > 22) ? ' stack' : '');
    box.innerHTML = opts.map((o, i) => `<button class="opt" data-o="${esc(o)}" style="--bc:${tf ? (o === '對' ? '#2f9e44' : '#d6453a') : BADGE[i % 4]}">
      <span class="badge">${tf ? (o === '對' ? 'O' : 'X') : 'ABCD'[i]}</span><span class="otext">${esc(o)}</span></button>`).join('');
    box.onclick = e => {
      const b = e.target.closest('.opt'); if (!b || finished || b.disabled) return;
      if (b.dataset.o === it.a) { b.classList.add('right'); right(b); }
      else {
        b.classList.add('wrong'); b.disabled = true; shake(b); tries++;
        if (tries >= (exam || tf || opts.length <= 2 ? 1 : 2)) reveal(() => box.querySelector(`.opt[data-o="${CSS.escape(it.a)}"]`).classList.add('right'));
        else hint();
      }
    };
  }

  /* ---------- 重組、拼字：照順序點 ---------- */
  function tiles() {
    const spell = it.type === '拼字';
    const target = spell ? it.a.replace(/\s+/g, '').split('') : it.a.split(' / ');
    let pool = target.map((t, i) => ({ t, id: i }));
    if (spell) { const az = 'abcdefghijklmnopqrstuvwxyz'; for (let k = 0; k < 2; k++) pool.push({ t: pick(az), id: 100 + k }); }
    pool = shuffle(pool).map((p, i) => ({ ...p, c: BADGE[i % 4] }));
    let placed = [];
    const slots = $('#slots'), box = $('#answers');
    box.className = 'answers tiles' + (spell ? ' letters' : '');
    function draw(m) {
      if (spell) {
        let k = 0;
        slots.innerHTML = it.a.split(/\s+/).map(w => `<span class="word">${[...w].map(() => { const p = placed[k], mk = m ? m[k] : ''; const h = `<button class="slot ${p ? 'full' : ''} ${mk || ''}" data-k="${k}" ${p ? `style="--tc:${p.c}"` : ''}>${p ? esc(p.t) : ''}</button>`; k++; return h; }).join('')}</span>`).join('');
      } else {
        slots.innerHTML = placed.length ? placed.map((p, k) => `<button class="slot full ${m ? m[k] : ''}" data-k="${k}" style="--tc:${p.c || '#3f9cc8'}">${esc(p.t)}</button>`).join('') : '<span class="slot-hint">點下面的字卡，放到這裡</span>';
      }
      box.innerHTML = pool.map(p => `<button class="tile" data-id="${p.id}" style="--tc:${p.c}" ${placed.includes(p) ? 'disabled' : ''}>${esc(p.t)}</button>`).join('');
    }
    draw();
    box.onclick = e => {
      const b = e.target.closest('.tile'); if (!b || finished || b.disabled) return;
      const p = pool.find(x => x.id === +b.dataset.id); if (placed.includes(p)) return;
      placed.push(p); draw();
      if (placed.length === target.length) check();
    };
    slots.onclick = e => {
      const b = e.target.closest('.slot.full'); if (!b || finished) return;
      placed.splice(+b.dataset.k, 1); draw();
    };
    function check() {
      const ok = placed.map((p, k) => p.t.toLowerCase() === target[k].toLowerCase());
      if (ok.every(Boolean)) { draw(ok.map(() => 'right')); right(slots); return; }
      tries++;
      draw(ok.map(v => v ? 'right' : 'wrong')); shake(slots);
      if (exam || tries >= 2) {
        reveal(() => { placed = target.map((t, k) => ({ t, id: -1 - k, c: '#2f9e44' })); draw(target.map(() => 'right')); box.innerHTML = ''; });
        return;
      }
      hint();
      finished = true;   /* 等一下再讓孩子改 */
      setTimeout(() => { placed = placed.slice(0, ok.indexOf(false)); finished = false; draw(); }, 1100);
    }
  }

  /* ---------- 填空、寫單字：用鍵盤打字 ---------- */
  /* 孩子可能把句子後面的標點也打進去（else?、café!），或 iPad 加了看不見的空白：都拿掉再比對 */
  const norm = v => v.replace(/[\u200b-\u200d\ufeff]/g, '').trim().replace(/^[.,!?;:"“”]+|[.,!?;:"“”]+$/g, '').trim().replace(/\s+/g, ' ').replace(/[‘’`´]/g, "'");
  const plain = v => v.normalize('NFD').replace(/[̀-ͯ]/g, '');   /* café 寫成 cafe 也算對 */
  function typing() {
    const box = $('#answers'), wrap = $('#fill');
    const target = it.type === '填空' ? it.a.split(' / ') : [it.a];
    const inputs = [...wrap.querySelectorAll('input.gap')];
    box.className = 'answers typing';
    box.innerHTML = `<button class="btn primary big" id="checkBtn">對答案</button>`;
    inputs.forEach((inp, k) => {
      inp.addEventListener('input', () => inp.classList.remove('wrong'));
      inp.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;   /* 中文輸入法選字時的 Enter 不算 */
        e.preventDefault();
        const next = inputs.find((x, j) => j > k && !x.value.trim()) || inputs.find(x => !x.value.trim());
        if (next) next.focus(); else check();
      });
    });
    try { inputs[0].focus({ preventScroll: true }); } catch (e) {}
    $('#checkBtn').onclick = check;
    function lock() { inputs.forEach((inp, k) => { inp.value = target[k]; inp.readOnly = true; inp.classList.remove('wrong'); inp.classList.add('right'); }); box.innerHTML = ''; }
    function check() {
      if (finished) return;
      const empty = inputs.find(x => !x.value.trim());
      if (empty) { empty.focus(); fb('red', '<b>還有空格沒有寫喔！</b>'); return; }
      const vals = inputs.map(x => norm(x.value));
      const ok = vals.map((v, k) => v === target[k] || plain(v) === plain(target[k]));
      inputs.forEach((inp, k) => { inp.classList.toggle('right', ok[k]); inp.classList.toggle('wrong', !ok[k]); });
      if (ok.every(Boolean)) {
        const accent = vals.some((v, k) => v !== target[k]);
        lock(); right(wrap);
        if (accent) $('#fb').querySelector('.bubble b').insertAdjacentHTML('afterend', '<span>課本寫的是 café，e 上面有一撇喔！</span>');
        return;
      }
      tries++; shake(wrap);
      if (exam || tries >= 2) { reveal(lock); return; }
      const caseOnly = vals.some((v, k) => !ok[k] && plain(v).toLowerCase() === plain(target[k]).toLowerCase());
      hint(caseOnly ? '紅色的空格字母都對了，檢查一下大小寫。' : '紅色的空格再檢查一次拼字。');
      (inputs.find((x, k) => !ok[k]) || inputs[0]).focus();
    }
  }

  /* ---------- 特效 ---------- */
  function shake(el) { if (GK.reduceMotion) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  function center(el) { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
  /* 從答對的地方噴出花瓣 */
  function burst(el) {
    if (GK.reduceMotion) return;
    const [x, y] = center(el), cols = themed ? ART_FLOWERS : Object.values(PETAL);
    for (let i = 0; i < 16; i++) {
      const d = document.createElement('i'); d.className = 'petal';
      const a = Math.random() * Math.PI * 2, r = 70 + Math.random() * 90;
      d.style.cssText = `left:${x}px;top:${y}px;background:${pick(cols)};--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r - 40}px;--rot:${Math.random() * 540 - 270}deg`;
      document.body.appendChild(d); setTimeout(() => d.remove(), 950);
    }
  }
  /* 一朵花從答對的地方飛到右上角的花朵數 */
  function flyFlower(el, color) {
    if (GK.reduceMotion) { renderBloom(true); return; }
    const [x, y] = center(el), [tx, ty] = center(bloomEl);
    const f = document.createElement('div'); f.className = 'fly'; f.innerHTML = flowerSVG(color);
    f.style.cssText = `left:${x}px;top:${y}px`;
    document.body.appendChild(f);
    requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transform = `translate(${tx - x}px,${ty - y}px) scale(.55) rotate(360deg)`; f.style.opacity = '.9'; }));
    setTimeout(() => { f.remove(); renderBloom(true); }, 820);
  }
  /* 連續答對：全員出來歡呼 */
  function cheer(n) {
    const c = $('#cheer');
    c.innerHTML = `<div class="cheer-box">${themed ? `<div class="mage-frame cheer-mage">${mageHTML('levelup', 'mage')}</div>` : `<div class="crew">${shuffle(CREW).slice(0, 5).map(k => pikImg(k, 'jump')).join('')}</div>`}<b>連續答對 ${n} 題！</b></div>`;
    c.hidden = false;
    if (themed) playAll(c);
    clearTimeout(cheer.t); cheer.t = setTimeout(() => { c.hidden = true; }, 1700);
  }

  /* ---------- 回饋 ---------- */
  function fb(who, html) {
    const f = $('#fb'); f.hidden = false;
    f.className = 'feedback ' + (who === 'red' ? 'bad' : 'good');
    f.innerHTML = `<div class="hopper">${themed ? mageMini() : pikImg(who, 'enter')}</div><div class="bubble">${html}</div>`;
  }
  const ruleText = () => esc(it.hint || it.sec.hint);
  function afterAnswer() {
    finished = true;
    const s = fullSentence(it);
    if (it.type === '選擇' && it.q.includes('___')) $('#sent').innerHTML = qHTML(it.q, it.a);
    if (GK.isListen(it)) { const h = main.querySelector('.heard'); h.hidden = false; h.innerHTML = `剛剛念的是：<b>${esc(it.q)}</b>`; }
    if (!GK.isListen(it) && /[A-Za-z]/.test(s)) {
      $('#fb').querySelector('.bubble').insertAdjacentHTML('beforeend', `<button class="btn small" data-a="say" data-t="${esc(s)}">${ICON.spk}聽這句</button>`);
    }
    renderTrail();
    $('#nextBtn').classList.add('primary'); $('#nextBtn').focus({ preventScroll: true });
    $('#nextBtn').scrollIntoView({ block: 'nearest', behavior: GK.reduceMotion ? 'auto' : 'smooth' });
  }
  function right(el) {
    const h = hostEl(); if (h) { h.classList.remove('enter'); hop(h); }
    if (themed) setMage('magic');
    if (tries === 0) {
      streak++;
      const col = themed ? ART_FLOWERS[idx % ART_FLOWERS.length] : PETAL[hosts[idx]];
      marks[idx] = col;
      burst(el); flyFlower(el, col);
      fb(hosts[idx], `<b>${pick(themed ? ['答對了！', '太棒了！', '完全正確！', '魔法成功！', '開出一朵藍色的花！'] : ['答對了！', '太棒了！', '完全正確！', '好厲害！', '種出一朵花！'])}</b>`);
      if (streak >= 3 && (streak === 3 || streak % 5 === 0)) { const s = streak, at = idx; setTimeout(() => { if (idx === at && !main.querySelector('.result')) cheer(s); }, 500); }
    } else {
      streak = 0; marks[idx] = 'sprout';
      fb(hosts[idx], '<b>對了！改過來就學會了！</b><span>這次是改過才答對，長出一棵小芽。點上面的題號可以再練一次，第一次就答對會開花。</span>');
    }
    afterAnswer();
  }
  function hint(extra) {
    streak = 0;
    if (themed) setMage('book');   /* 翻魔法書＝提醒去翻課本 */
    fb('red', `<b>再想一想！</b>${extra ? `<span>${esc(extra)}</span>` : ''}<span>${ruleText()}</span>${pagePill(it.sec, it.self)}`);
  }
  function reveal(mark) {
    streak = 0; marks[idx] = 'miss'; mark();
    if (themed) setMage('book');
    fb('red', `<b>正確答案是：${esc(answerText(it))}</b><span>${ruleText()}</span>${pagePill(it.sec, it.self)}`);
    afterAnswer();
  }

  /* 插畫版面的成績頁：連到同單元的其他練習 */
  function otherLinks() {
    const L = [];
    if (words) L.push(dictation ? ['translate', '改練看中文寫英文'] : ['dictation', '改練英文聽寫'], ['s', '去句型練習']);
    else { L.push(['v', '去單字練習']); if (LISTEN_MODE) L.push(['s', '去句型練習']); }
    return L.map(([m, t]) => `<a class="btn" href="practice.html?u=${U}&m=${m}">${t}</a>`).join('');
  }

  /* ---------- 成績：我的花園 ---------- */
  function result() {
    clearTimeout(cheer.t); $("#cheer").hidden = true;
    const n = list.length, sc = score(), pct = sc / n;
    const review = list.map((x, i) => ({ x, i, m: marks[i] })).filter(r => r.m === 'sprout' || r.m === 'miss' || r.m === undefined);
    const stars = pct >= .9 ? 3 : pct >= .7 ? 2 : 1;
    const pts = Math.round(pct * 100);
    const msg = exam ? (sc === n ? '滿分！太厲害了，考試一定沒問題！' : pct >= .9 ? '很棒！把答錯的題目再看一次就更穩了！' : pct >= .7 ? '不錯！答錯的題目照頁碼翻課本，再考一次！' : '沒關係！先照下面的頁碼翻課本，把答錯的題目練熟，再考一次！') : themed ? (sc === n ? '全部第一次就答對，開滿了一整片藍色花海！' : pct >= .8 ? '花海好漂亮！把下面的題目再看一次，就能開滿花！' : pct >= .6 ? '不錯喔！翻翻課本，再練一次會開更多花！' : '小芽也會長大！照下面的頁碼翻課本看一看，再練一次！') : sc === n ? '全部第一次就答對，花園開滿了花！' : pct >= .8 ? '花園好漂亮！把下面的題目再看一次，就能開滿花！' : pct >= .6 ? '不錯喔！翻翻課本，再練一次會開更多花！' : '小芽也會長大！照下面的頁碼翻課本看一看，再練一次！';
    const pages = [...new Set(review.map(r => r.x.sec.page).filter(Boolean))];
    const why = m => m === 'sprout' ? '改過才答對' : m === 'miss' ? (exam ? '答錯' : '看了答案') : (exam ? '沒有寫' : '還沒做');
    const wrong = review.map(r => r.x);
    const other = LISTEN_MODE ? 's' : 'l';
    const count = l => unit.sections.reduce((s, x) => s + x.items.filter(i => GK.isListen(i) === l).length, 0);
    const total = count(LISTEN_MODE), hasOther = count(!LISTEN_MODE) > 0;
    main.innerHTML = `<section class="card result">
      <div class="garden">
        ${themed ? `<div class="field-frame">${mageHTML('field', 'field')}</div>` : `<div class="crew hopper">${shuffle(CREW).map(k => pikImg(k, 'jump')).join('')}</div>`}
        <div class="beds">${marks.map((m, i) => `<span class="bed" style="animation-delay:${i * 70}ms">${m === 'sprout' || m === 'miss' || !m ? sproutSVG() : flowerSVG(m)}</span>`).join('')}</div>
      </div>
      <p class="stars">${[0, 1, 2].map(i => `<i class="${i < stars ? 'on' : ''}">${ICON.star}</i>`).join('')}</p>
      <h1>${exam ? `${pts} 分（答對 ${sc} / ${n} 題）` : `${themed ? '開出' : '種出'} ${sc} 朵花（${sc} / ${n} 題第一次就答對）`}</h1>
      <p class="sub">${msg}</p>
      ${pages.length ? `<div class="go-pages"><b>回去翻一翻：</b>${pages.map(p => `<span class="page-pill">${ICON.book}${esc(p)}</span>`).join('')}</div>` : ''}
      ${review.length ? `<h2>${exam ? '答錯的題目' : '要再看一次的題目'}<small>${exam ? '（下面可以按「把錯的題目再練一次」）' : '（點「再練這題」直接回去練）'}</small></h2><ol class="review">${review.map(({ x, i, m }) => `<li value="${i + 1}"><span class="sec-tag">${esc(x.sec.name)}</span>${x.self ? SELF_TAG : ''}<span class="why ${m || 'none'}">${why(m)}</span>
        <p class="rq">${staticQ(x)}</p>
        <p class="ra">正確答案：<b>${esc(answerText(x))}</b></p>
        ${x.sec.page ? `<p class="rp">${ICON.book}${esc(x.sec.page)}</p>` : ''}${exam ? '' : `<button class="btn small" data-go="${i}">${ICON.again}再練這題</button>`}</li>`).join('')}</ol>` : ''}
      <div class="nav center">
        ${exam && wrong.length ? `<button class="btn sun big" id="redoBtn">${ICON.book}把錯的 ${wrong.length} 題再練一次</button>` : ''}
        <button class="btn primary big" id="againBtn">${ICON.again}${exam ? '再考一次（換新題目）' : redo ? '這些題目再練一次' : allMode ? '全部題目再練一次' : '再練一次（換新題目）'}</button>
        ${EXAM ? `<a class="btn${redo ? ' sun' : ''}" href="practice.html?exam=${EXAM.id}">${redo ? '回到大考' : '換一種考法'}</a>` : ''}
        ${!EXAM && unit.allowAll ? `<button class="btn sun" id="swapBtn">${allMode ? `改練隨機 ${Math.min(unit.perRound, total)} 題` : `改練全部 ${total} 題`}</button>` : ''}
        ${EXAM ? '' : themed ? otherLinks() : hasOther ? `<a class="btn" href="practice.html?u=${U}&m=${other}">${LISTEN_MODE ? '去句型練習' : '去聽力練習'}</a>` : ''}
        <a class="btn" href="index.html">${ICON.home}回首頁</a>
      </div>
    </section>`;
    if (themed) playAll(main);
    $('#againBtn').onclick = () => { lastStart(); window.scrollTo(0, 0); };
    if ($('#redoBtn')) $('#redoBtn').onclick = () => { startRedo(wrong); window.scrollTo(0, 0); };
    main.querySelector('.review')?.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) goTo(+b.dataset.go); });
    if ($('#swapBtn')) $('#swapBtn').onclick = () => { newRound(!allMode); window.scrollTo(0, 0); };
  }
})();
