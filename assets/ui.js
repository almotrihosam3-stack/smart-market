// SMART MARKET - ui.js: shared UI helpers
(function(){
window.UI = {
  esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); },
  fmt(n, withCur=true){
    const v = (Math.round((+n||0)*100)/100).toLocaleString('en-US',{maximumFractionDigits:2});
    return withCur ? v + ' ' + (window.APP_SETTINGS?.currency?.symbol || 'ر.ي') : v;
  },
  fmtDate(d){ if(!d) return '-'; const x=new Date(d); return x.toLocaleDateString('ar-EG-u-nu-latn',{year:'numeric',month:'2-digit',day:'2-digit'}); },
  fmtTime(d){ if(!d) return ''; const x=new Date(d); return x.toLocaleTimeString('ar-EG-u-nu-latn',{hour:'2-digit',minute:'2-digit'}); },
  fmtDT(d){ return this.fmtDate(d) + ' ' + this.fmtTime(d); },
  today(){ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); },

  toast(msg, type='ok'){
    let wrap = document.querySelector('.toast-wrap');
    if (!wrap){ wrap = document.createElement('div'); wrap.className='toast-wrap'; document.body.appendChild(wrap); }
    const t = document.createElement('div');
    t.className = 'toast' + (type==='err'?' err':type==='warn'?' warn':'');
    t.textContent = msg;
    wrap.appendChild(t);
    setTimeout(()=>{ t.style.opacity='0'; t.style.transition='opacity .3s'; setTimeout(()=>t.remove(), 320); }, 3400);
  },

  modal({ title, body, footer, wide=false, onClose }){
    const ov = document.createElement('div');
    ov.className = 'modal-overlay';
    ov.innerHTML = `<div class="modal${wide?' wide':''}">
      <div class="modal-head"><h3>${this.esc(title)}</h3>
        <button class="icon-btn" data-close>✕</button></div>
      <div class="modal-body"></div>
      ${footer!==null?'<div class="modal-foot"></div>':''}
    </div>`;
    const bodyEl = ov.querySelector('.modal-body');
    if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
    if (footer !== null){
      const f = ov.querySelector('.modal-foot');
      if (typeof footer === 'string') f.innerHTML = footer; else if (footer) f.appendChild(footer);
    }
    const close = ()=>{ ov.remove(); onClose && onClose(); };
    ov.addEventListener('click', e=>{ if (e.target===ov || e.target.closest('[data-close]')) close(); });
    document.body.appendChild(ov);
    return { overlay: ov, body: bodyEl, close };
  },

  confirm(msg, { danger=false, okText='تأكيد' } = {}){
    return new Promise(res=>{
      const m = this.modal({ title:'تأكيد', body:`<p style="font-size:14.5px">${this.esc(msg)}</p>`,
        footer:`<button class="btn ${danger?'btn-danger':'btn-primary'}" data-y>${okText}</button>
                <button class="btn btn-outline" data-n>إلغاء</button>`,
        onClose:()=>res(false) });
      m.overlay.querySelector('[data-y]').onclick = ()=>{ res(true); m.close(); };
      m.overlay.querySelector('[data-n]').onclick = ()=>{ res(false); m.close(); };
    });
  },

  promptField(title, label, { type='text', value='', required=true } = {}){
    return new Promise(res=>{
      const m = this.modal({ title, body:`
        <div class="field"><label>${this.esc(label)}</label>
        <input type="${type}" value="${this.esc(value)}" data-in></div>`,
        footer:`<button class="btn btn-primary" data-y>حفظ</button>
                <button class="btn btn-outline" data-n>إلغاء</button>`,
        onClose:()=>res(null) });
      const inp = m.body.querySelector('[data-in]'); inp.focus();
      m.overlay.querySelector('[data-y]').onclick = ()=>{
        const v = inp.value.trim();
        if (required && !v){ this.toast('الحقل مطلوب','warn'); return; }
        res(v); m.close();
      };
      m.overlay.querySelector('[data-n]').onclick = ()=>{ res(null); m.close(); };
    });
  },

  table(cols, rows, { empty='لا توجد بيانات' } = {}){
    if (!rows || !rows.length)
      return `<div class="card"><div class="empty-state"><div class="big">📭</div><div class="t">${empty}</div></div></div>`;
    return `<div class="table-wrap"><table class="tbl"><thead><tr>${
      cols.map(c=>`<th>${this.esc(c.label)}</th>`).join('')}</tr></thead><tbody>${
      rows.map(r=>`<tr>${cols.map(c=>`<td class="${c.num?'num':''}">${c.render? c.render(r): this.esc(r[c.key])}</td>`).join('')}</tr>`).join('')
    }</tbody></table></div>`;
  },

  badge(text, kind){ return `<span class="badge badge-${kind}">${this.esc(text)}</span>`; },

  statusBadge(s){
    const map = { completed:['مكتملة','ok'], cancelled:['ملغاة','danger'], draft:['مسودة','muted'],
      approved:['معتمدة','ok'], open:['مفتوحة','ok'], closed:['مغلقة','muted'] };
    const [t,k] = map[s] || [s,'muted'];
    return this.badge(t,k);
  },

  payBadge(m){
    const map = { cash:['نقداً','ok'], transfer:['تحويل','info'], partial:['جزئي','warn'], credit:['آجل','danger'] };
    const [t,k] = map[m] || [m,'muted'];
    return this.badge(t,k);
  },

  async exportXLSX(rows, filename, sheetName='Sheet1'){
    await SM_loadLib('xlsx');
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, filename);
  },

  printHTML(html){
    let area = document.getElementById('print-area');
    if (!area){ area = document.createElement('div'); area.id='print-area'; document.body.appendChild(area); }
    area.innerHTML = html;
    window.print();
  }
};
})();
