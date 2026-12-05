/* =========================================================================
   CONFIGURACIÓN SUPABASE Y ESTADO LOCAL (OFFLINE-FIRST)
   ========================================================================= */
const SUPABASE_URL = 'https://gkxqwxkpwadofppkkawz.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_AnLOBrZ5ZpfBQ9zqjIgVYw_wj6S9JPl';
const sb = (window.supabase && SUPABASE_URL && SUPABASE_ANON_KEY)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const STORE_KEY = 'aldia_state_v3';
let state = JSON.parse(localStorage.getItem(STORE_KEY) || 'null') || {
  profile: { nombre_negocio: '', whatsapp: '', logo_url: '', password: '', pin: '', slug: '' },
  categories: [],
  products: [],
  suppliers: [],
  clients: [],
  sales: [],
  loans: [],
  expenses: [],
  dark: false
};

let currentTab = 'vender';
let invSub = 'productos';
let cliSub = 'cartera';
let resPeriod = 'dia';
let resView = 'simple';
let tempPhotos = [];

// Estado temporal del modal de venta rápida
let saleDraft = { qty: 1, maxQty: 1, forma: 'contado', medio: 'efectivo' };

function saveState() {
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
  updateSyncBadge(navigator.onLine ? 'Guardado' : 'Modo offline (guardado local)');
}

function updateSyncBadge(text) {
  const el = document.getElementById('syncBadge');
  if (el) el.textContent = text;
}

/* =========================================================================
   UTILIDADES COMPARTIDAS (USADAS TAMBIÉN POR catalogo.js)
   ========================================================================= */
const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');
const todayISO = () => new Date().toISOString().slice(0, 10);
const currentMonthISO = () => new Date().toISOString().slice(0, 7);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id_' + Date.now() + '_' + Math.random().toString(36).slice(2));

function normalizeCategory(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatDateLong(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
}

function cleanPhone(p) {
  let digits = (p || '').replace(/\D/g, '');
  if (digits.length === 10) digits = '57' + digits;
  return digits;
}

function slugify(str) {
  return (str || 'tienda')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'tienda';
}

function getClientDebt(clientId) {
  if (!clientId) return 0;
  return state.sales
    .filter((s) => s.cliente_id === clientId && s.saldo_pendiente > 0)
    .reduce((a, b) => a + b.saldo_pendiente, 0);
}

/* =========================================================================
   ARRANQUE, TEMA, BLOQUEO POR PIN Y NAVEGACIÓN
   ========================================================================= */
window.addEventListener('DOMContentLoaded', () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  if (state.dark) document.body.classList.add('dark');

  const params = new URLSearchParams(window.location.search);
  if (params.has('tienda')) {
    document.getElementById('publicCatalogView').classList.remove('hidden');
    initPublicCatalog(params.get('tienda'));
    return;
  }

  if (state.profile.pin) {
    showAuthScreen();
  } else {
    openAppShell();
  }

  window.addEventListener('online', () => updateSyncBadge('En línea'));
  window.addEventListener('offline', () => updateSyncBadge('Modo offline'));
});

function showAuthScreen() {
  document.getElementById('appShell').classList.add('hidden');
  document.getElementById('authScreen').classList.remove('hidden');
  document.getElementById('authTitle').textContent = state.profile.nombre_negocio || 'AlDía';
  document.getElementById('authPinInput').value = '';
  document.getElementById('authError').classList.add('hidden');
  setTimeout(() => document.getElementById('authPinInput').focus(), 50);
}

function unlockWithPin() {
  const val = document.getElementById('authPinInput').value.trim();
  if (val === state.profile.pin) {
    document.getElementById('authScreen').classList.add('hidden');
    openAppShell();
  } else {
    const err = document.getElementById('authError');
    err.textContent = 'PIN incorrecto. Intenta de nuevo.';
    err.classList.remove('hidden');
    document.getElementById('authPinInput').value = '';
  }
}

function openAppShell() {
  document.getElementById('appShell').classList.remove('hidden');
  renderHeader();
  refreshCategorySelects();
  renderVender();
  updateSyncBadge(navigator.onLine ? 'En línea' : 'Modo offline');
}

function lockApp() {
  if (!state.profile.pin) {
    alert('Configura un PIN de 4 dígitos desde tu Perfil (👤) para bloquear la app.');
    return;
  }
  showAuthScreen();
}

function renderHeader() {
  const name = state.profile.nombre_negocio.trim() || 'Configura tu negocio';
  document.getElementById('hdrName').textContent = name;
  const logoEl = document.getElementById('hdrLogo');
  if (state.profile.logo_url) {
    logoEl.innerHTML = `<img src="${state.profile.logo_url}" style="width:100%;height:100%;object-fit:cover;">`;
  } else {
    logoEl.textContent = name.charAt(0).toUpperCase();
  }
}

function toggleTheme() {
  state.dark = !state.dark;
  document.body.classList.toggle('dark', state.dark);
  saveState();
}

function switchTab(tab) {
  currentTab = tab;
  ['vender', 'inventario', 'clientes', 'resumen'].forEach((t) => {
    document.getElementById('tab-' + t).classList.toggle('hidden', t !== tab);
    document.getElementById('nav-' + t).classList.toggle('active', t === tab);
  });
  if (tab === 'vender') renderVender();
  if (tab === 'inventario') { renderInventory(); renderSuppliers(); }
  if (tab === 'clientes') { renderCartera(); renderClients(); renderLoans(); }
  if (tab === 'resumen') renderResumen();
}

function setInvSub(sub) {
  invSub = sub;
  document.getElementById('sub-inv-productos').classList.toggle('active', sub === 'productos');
  document.getElementById('sub-inv-proveedores').classList.toggle('active', sub === 'proveedores');
  document.getElementById('inv-productos-pane').classList.toggle('hidden', sub !== 'productos');
  document.getElementById('inv-proveedores-pane').classList.toggle('hidden', sub !== 'proveedores');
}

function setCliSub(sub) {
  cliSub = sub;
  ['cartera', 'directorio', 'prestamos'].forEach((s) => {
    document.getElementById('sub-cli-' + s).classList.toggle('active', s === sub);
    document.getElementById('cli-' + s + '-pane').classList.toggle('hidden', s !== sub);
  });
}

/* =========================================================================
   CATEGORÍAS (SIN DUPLICADOS)
   ========================================================================= */
function refreshCategorySelects() {
  const hasCats = state.categories.length > 0;
  ['venderCatFilter', 'invCatFilter'].forEach((id) => {
    const sel = document.getElementById(id);
    const prev = sel.value;
    sel.classList.toggle('hidden', !hasCats);
    sel.innerHTML = `<option value="">Categoría: Todas</option>` +
      state.categories.map((c) => `<option value="${c.nombre}">${c.nombre}</option>`).join('');
    if (prev) sel.value = prev;
  });

  const pSel = document.getElementById('pCategoria');
  const pPrev = pSel.value;
  pSel.innerHTML = `<option value="">Sin categoría</option>` +
    state.categories.map((c) => `<option value="${c.nombre}">${c.nombre}</option>`).join('');
  if (pPrev) pSel.value = pPrev;
}

function toggleNewCatInput() {
  document.getElementById('newCatRow').classList.toggle('hidden');
  document.getElementById('newCatName').focus();
}

function addCategoryInline() {
  const raw = document.getElementById('newCatName').value.trim();
  if (!raw) return;
  const norm = normalizeCategory(raw);
  const existing = state.categories.find((c) => c.norm === norm);
  if (existing) {
    alert(`La categoría "${existing.nombre}" ya existe.`);
    document.getElementById('pCategoria').value = existing.nombre;
  } else {
    state.categories.push({ nombre: raw, norm });
    saveState();
    refreshCategorySelects();
    document.getElementById('pCategoria').value = raw;
  }
  document.getElementById('newCatName').value = '';
  document.getElementById('newCatRow').classList.add('hidden');
}

/* =========================================================================
   VENDER, COBRO RÁPIDO, VENTA LIBRE Y RECIBO DE CAJA
   ========================================================================= */
function filterAndSortProducts(query, cat, sort) {
  const q = (query || '').toLowerCase().trim();
  let list = state.products.filter((p) => {
    const matchQ = !q || p.nombre.toLowerCase().includes(q) || (p.categoria || '').toLowerCase().includes(q);
    const matchC = !cat || p.categoria === cat;
    return matchQ && matchC;
  });
  if (sort === 'asc') list.sort((a, b) => a.precio - b.precio);
  else if (sort === 'desc') list.sort((a, b) => b.precio - a.precio);
  else list.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
  return list;
}

function renderVender() {
  const list = filterAndSortProducts(
    document.getElementById('venderSearch').value,
    document.getElementById('venderCatFilter').value,
    document.getElementById('venderPriceSort').value
  );
  const grid = document.getElementById('venderGrid');
  if (!list.length) {
    grid.innerHTML = `<div class="card" style="grid-column:1/-1; text-align:center;">
      <p class="muted">No hay productos para mostrar.</p>
      <button class="btn btn-primary btn-sm" onclick="switchTab('inventario'); toggleProductForm();">+ Agregar primer producto</button>
    </div>`;
    return;
  }
  grid.innerHTML = list.map((p) => `
    <div class="prod-card" onclick="openSaleModal('${p.id}')">
      ${p.fotos && p.fotos[0]
        ? `<img class="prod-img" src="${p.fotos[0]}" alt="${p.nombre}">`
        : `<div class="prod-img">📦</div>`}
      <div class="prod-body">
        <div class="prod-title">${p.nombre}</div>
        <div class="row-between">
          <span class="prod-price">${money(p.precio)}</span>
          <span class="muted">Disp: ${p.stock}</span>
        </div>
      </div>
    </div>
  `).join('');
}

function openSaleModal(prodId) {
  const p = state.products.find((x) => x.id === prodId);
  if (!p) return;
  if (p.stock <= 0) { alert('Este producto no tiene stock disponible.'); return; }

  saleDraft = { qty: 1, maxQty: p.stock, forma: 'contado', medio: 'efectivo' };

  openModal(`Vender: ${p.nombre}`, `
    <div class="grid-2">
      <div>
        <label>Cantidad (máx. ${p.stock})</label>
        <div class="stepper">
          <button type="button" onclick="changeSaleQty(-1)">−</button>
          <span id="sQtyDisplay">1</span>
          <button type="button" onclick="changeSaleQty(1)">+</button>
        </div>
      </div>
      <div>
        <label>Precio esta venta (rebaja)</label>
        <input id="sPrice" type="number" min="0" value="${p.precio}" oninput="updateSaleTotal()" />
      </div>
    </div>
    <div class="muted mt-8">Precio normal: ${money(p.precio)} (no altera tu inventario)</div>

    ${renderPaymentFieldsHTML()}

    <div class="card mt-12" style="background:var(--surface-2); text-align:center;">
      <div class="muted">Total a cobrar</div>
      <div id="sTotalDisplay" style="font-size:1.5rem; font-weight:800; color:var(--primary);">${money(p.precio)}</div>
    </div>
    <button type="button" class="btn btn-primary btn-block mt-12" onclick="confirmProductSale('${p.id}')">✅ Confirmar venta y ver recibo</button>
  `);
}

function openFreeSaleModal() {
  saleDraft = { qty: 1, maxQty: 1, forma: 'contado', medio: 'efectivo' };

  openModal('Venta libre', `
    <div>
      <label>¿Qué vendiste o qué servicio hiciste? *</label>
      <input id="fsConcept" placeholder="Ej. Domicilio, arreglo, producto ocasional" />
    </div>
    <div class="grid-2 mt-8">
      <div>
        <label>Valor a cobrar ($) *</label>
        <input id="sPrice" type="number" min="0" placeholder="0" />
      </div>
      <div>
        <label>Costo (opcional $)</label>
        <input id="fsCost" type="number" min="0" value="0" />
      </div>
    </div>
    ${renderPaymentFieldsHTML()}
    <button type="button" class="btn btn-primary btn-block mt-12" onclick="confirmFreeSale()">✅ Registrar venta y ver recibo</button>
  `);
}

function renderPaymentFieldsHTML() {
  return `
    <div class="mt-12">
      <label>Forma de pago</label>
      <div class="toggle-group">
        <button type="button" id="btnFormaContado" class="toggle-btn active" onclick="setSaleForma('contado')">● Contado</button>
        <button type="button" id="btnFormaFiado" class="toggle-btn" onclick="setSaleForma('fiado')">○ Fiado</button>
      </div>
    </div>

    <div class="mt-8">
      <label>Medio de pago</label>
      <div class="toggle-group">
        <button type="button" id="btnMedioEfectivo" class="toggle-btn active" onclick="setSaleMedio('efectivo')">💵 Efectivo</button>
        <button type="button" id="btnMedioTrans" class="toggle-btn" onclick="setSaleMedio('transferencia')">📲 Transferencia</button>
      </div>
    </div>

    <div id="fiadoFields" class="grid-2 mt-8 hidden">
      <div>
        <label>Abono inicial ($)</label>
        <input id="sAbono" type="number" min="0" value="0" />
      </div>
      <div>
        <label>Fecha acordada de pago *</label>
        <input id="sFecha" type="date" value="${todayISO()}" />
      </div>
    </div>

    <div class="mt-8 ac-wrap">
      <label>Cliente (opcional contado / obligatorio fiado)</label>
      <input id="sCliente" placeholder="Buscar o escribir nombre..." oninput="showClientAC('sCliente','sWa','saleCliAC')" autocomplete="off" />
      <div id="saleCliAC" class="ac-list hidden"></div>
    </div>
    <div class="mt-8">
      <label>WhatsApp del cliente</label>
      <input id="sWa" placeholder="Ej. 310 123 4567" />
    </div>
  `;
}

function changeSaleQty(delta) {
  const next = saleDraft.qty + delta;
  if (next < 1 || next > saleDraft.maxQty) return;
  saleDraft.qty = next;
  const el = document.getElementById('sQtyDisplay');
  if (el) el.textContent = next;
  updateSaleTotal();
}

function setSaleForma(forma) {
  saleDraft.forma = forma;
  document.getElementById('btnFormaContado').classList.toggle('active', forma === 'contado');
  document.getElementById('btnFormaFiado').classList.toggle('active', forma === 'fiado');
  document.getElementById('btnFormaContado').textContent = forma === 'contado' ? '● Contado' : '○ Contado';
  document.getElementById('btnFormaFiado').textContent = forma === 'fiado' ? '● Fiado' : '○ Fiado';
  document.getElementById('fiadoFields').classList.toggle('hidden', forma !== 'fiado');
}

function setSaleMedio(medio) {
  saleDraft.medio = medio;
  document.getElementById('btnMedioEfectivo').classList.toggle('active', medio === 'efectivo');
  document.getElementById('btnMedioTrans').classList.toggle('active', medio === 'transferencia');
}

function updateSaleTotal() {
  const pr = Number(document.getElementById('sPrice')?.value) || 0;
  const el = document.getElementById('sTotalDisplay');
  if (el) el.textContent = money(saleDraft.qty * pr);
}

function showClientAC(inputId, waId, listId) {
  const val = document.getElementById(inputId).value.trim().toLowerCase();
  const box = document.getElementById(listId);
  if (!val) { box.classList.add('hidden'); return; }
  const matches = state.clients.filter((c) => c.nombre.toLowerCase().includes(val) || (c.whatsapp || '').includes(val));
  if (!matches.length) { box.classList.add('hidden'); return; }
  box.innerHTML = matches.map((c) => {
    const debt = getClientDebt(c.id);
    return `
      <div class="ac-item" onclick="pickClient('${c.id}','${inputId}','${waId}','${listId}')">
        <strong>👤 ${c.nombre}</strong>
        <span class="muted">${c.whatsapp ? ' • ' + c.whatsapp : ''}</span>
        ${debt > 0 ? `<span style="color:var(--amber); font-weight:700;"> (Debe ${money(debt)})</span>` : ''}
      </div>`;
  }).join('');
  box.classList.remove('hidden');
}

function pickClient(id, inputId, waId, listId) {
  const c = state.clients.find((x) => x.id === id);
  if (!c) return;
  document.getElementById(inputId).value = c.nombre;
  if (waId && document.getElementById(waId)) document.getElementById(waId).value = c.whatsapp || '';
  document.getElementById(listId).classList.add('hidden');
}

function ensureClient(nombre, whatsapp) {
  const cleanName = (nombre || '').trim();
  if (!cleanName) return null;
  let c = state.clients.find((x) => x.nombre.toLowerCase() === cleanName.toLowerCase());
  if (!c) {
    c = { id: uid(), nombre: cleanName, whatsapp: (whatsapp || '').trim(), notas: '' };
    state.clients.push(c);
  } else if (whatsapp && !c.whatsapp) {
    c.whatsapp = whatsapp.trim();
  }
  return c;
}

function confirmProductSale(prodId) {
  const p = state.products.find((x) => x.id === prodId);
  if (saleDraft.qty > p.stock) { alert('No hay suficiente stock.'); return; }
  const unitPrice = Number(document.getElementById('sPrice').value) || 0;
  finalizeSale({
    producto_id: p.id,
    concepto: p.nombre,
    categoria: p.categoria || '',
    es_venta_libre: false,
    cantidad: saleDraft.qty,
    costo_unitario: Number(p.costo) || 0,
    precio_unitario: unitPrice
  }, () => { p.stock -= saleDraft.qty; });
}

function confirmFreeSale() {
  const concepto = document.getElementById('fsConcept').value.trim();
  const unitPrice = Number(document.getElementById('sPrice').value) || 0;
  const cost = Number(document.getElementById('fsCost').value) || 0;
  if (!concepto || unitPrice <= 0) { alert('Ingresa el concepto y el valor a cobrar.'); return; }
  finalizeSale({
    producto_id: null,
    concepto,
    categoria: 'Venta libre',
    es_venta_libre: true,
    cantidad: 1,
    costo_unitario: cost,
    precio_unitario: unitPrice
  });
}

function finalizeSale(base, onDone) {
  const forma = saleDraft.forma;
  const medio = saleDraft.medio;
  const cliName = document.getElementById('sCliente').value.trim();
  const cliWa = document.getElementById('sWa').value.trim();

  if (forma === 'fiado' && !cliName) {
    alert('Para una venta fiada debes ingresar el nombre del cliente.');
    return;
  }

  const total = base.cantidad * base.precio_unitario;
  const abono = forma === 'fiado' ? Math.min(total, Number(document.getElementById('sAbono').value) || 0) : total;
  const saldo = Math.max(0, total - abono);
  const fechaAcordada = forma === 'fiado' ? document.getElementById('sFecha').value : null;

  const clientObj = ensureClient(cliName, cliWa);
  if (onDone) onDone();

  const sale = {
    id: uid(),
    ...base,
    total,
    abono_inicial: abono,
    saldo_pendiente: saldo,
    forma_pago: forma,
    medio_pago: medio,
    cliente_id: clientObj ? clientObj.id : null,
    cliente_nombre: clientObj ? clientObj.nombre : '',
    cliente_whatsapp: clientObj ? clientObj.whatsapp : cliWa,
    fecha_acordada: fechaAcordada,
    date: todayISO(),
    created_at: Date.now()
  };

  state.sales.unshift(sale);
  saveState();
  renderVender();
  openReceiptModal(sale);
}

function openReceiptModal(sale) {
  const bizName = state.profile.nombre_negocio.trim() || 'Recibo de Caja';
  const logoHtml = state.profile.logo_url
    ? `<img src="${state.profile.logo_url}" style="width:48px;height:48px;border-radius:10px;object-fit:cover;">`
    : '';

  const statusBlock = sale.saldo_pendiente > 0
    ? `<div class="receipt-pending">
         Saldo pendiente: ${money(sale.saldo_pendiente)}<br>
         ${sale.fecha_acordada ? `Pendiente para el día: ${formatDateLong(sale.fecha_acordada)}` : ''}
       </div>`
    : `<div class="receipt-paid">✅ PAGADO EN SU TOTALIDAD</div>`;

  openModal('Recibo de Caja', `
    <div id="receiptArea" class="receipt-box">
      <div class="row-between" style="border-bottom:1px dashed #cbd5e1; padding-bottom:10px;">
        <div class="row">
          ${logoHtml}
          <div>
            <div style="font-weight:800; font-size:1.05rem;">${bizName}</div>
            <div style="font-size:0.8rem; color:#64748b;">${state.profile.whatsapp || ''}</div>
          </div>
        </div>
        <div style="text-align:right; font-size:0.8rem; color:#64748b;">
          ${formatDateLong(sale.date)}<br>
          ${sale.medio_pago === 'efectivo' ? '💵 Efectivo' : '📲 Transferencia'}
        </div>
      </div>

      <div style="margin-top:10px; font-size:0.9rem;">
        ${sale.cliente_nombre ? `<div><strong>Cliente:</strong> ${sale.cliente_nombre}</div>` : ''}
        <div style="margin-top:8px; display:flex; justify-content:space-between;">
          <span>${sale.cantidad} x ${sale.concepto}</span>
          <strong>${money(sale.total)}</strong>
        </div>
        ${sale.forma_pago === 'fiado' ? `
          <div style="margin-top:4px; display:flex; justify-content:space-between; color:#475569;">
            <span>Abonado:</span><span>${money(sale.total - sale.saldo_pendiente)}</span>
          </div>` : ''}
      </div>
      ${statusBlock}
    </div>

    <div class="row mt-12">
      <button type="button" class="btn btn-outline" style="flex:1;" onclick="exportElementPNG('receiptArea','Recibo')">🖼️ PNG</button>
      <button type="button" class="btn btn-outline" style="flex:1;" onclick="exportElementPDF('receiptArea','Recibo')">📄 PDF</button>
      <button type="button" class="btn btn-green" style="flex:1;" onclick="shareReceiptWA('${sale.id}')">💬 WhatsApp</button>
    </div>
  `);
}

function shareReceiptWA(saleId) {
  const s = state.sales.find((x) => x.id === saleId);
  if (!s) return;
  const biz = state.profile.nombre_negocio.trim() || 'AlDía';
  const estado = s.saldo_pendiente > 0
    ? `Saldo pendiente: ${money(s.saldo_pendiente)}${s.fecha_acordada ? ` (Para el ${formatDateLong(s.fecha_acordada)})` : ''}`
    : `PAGADO EN SU TOTALIDAD`;
  const msg = encodeURIComponent(`*${biz}* - Recibo de Caja\nProducto: ${s.cantidad} x ${s.concepto}\nTotal: ${money(s.total)}\n${estado}`);
  window.open(`https://wa.me/${cleanPhone(s.cliente_whatsapp)}?text=${msg}`, '_blank');
}

/* =========================================================================
   INVENTARIO (PRODUCTOS + PROVEEDORES)
   ========================================================================= */
function toggleProductForm(editId = null) {
  const box = document.getElementById('productFormBox');
  if (!editId && !box.classList.contains('hidden')) { closeProductForm(); return; }
  box.classList.remove('hidden');
  tempPhotos = [];
  document.getElementById('pFotosPreview').innerHTML = '';

  if (editId) {
    const p = state.products.find((x) => x.id === editId);
    document.getElementById('prodFormTitle').textContent = 'Editar producto';
    document.getElementById('pId').value = p.id;
    document.getElementById('pNombre').value = p.nombre;
    document.getElementById('pCategoria').value = p.categoria || '';
    document.getElementById('pProveedor').value = p.proveedor_nombre || '';
    document.getElementById('pCosto').value = p.costo;
    document.getElementById('pPrecio').value = p.precio;
    document.getElementById('pStock').value = p.stock;
    tempPhotos = [...(p.fotos || [])];
    renderPhotoPreviews();
  } else {
    document.getElementById('prodFormTitle').textContent = 'Agregar producto';
    ['pId', 'pNombre', 'pProveedor', 'pCosto', 'pPrecio'].forEach((id) => document.getElementById(id).value = '');
    document.getElementById('pCategoria').value = '';
    document.getElementById('pStock').value = 1;
  }
  updateProfitHint();
}

function closeProductForm() {
  document.getElementById('productFormBox').classList.add('hidden');
}

function updateProfitHint() {
  const c = Number(document.getElementById('pCosto').value) || 0;
  const p = Number(document.getElementById('pPrecio').value) || 0;
  document.getElementById('profitHint').textContent = p > 0 ? `💡 Ganancia estimada por unidad: ${money(p - c)}` : '';
}

function handleProductPhotos(e) {
  const files = Array.from(e.target.files).slice(0, 7 - tempPhotos.length);
  files.forEach((file) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const max = 600;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        tempPhotos.push(canvas.toDataURL('image/jpeg', 0.72));
        renderPhotoPreviews();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
  e.target.value = '';
}

function renderPhotoPreviews() {
  document.getElementById('pFotosPreview').innerHTML = tempPhotos.map((src, i) => `
    <div style="position:relative;">
      <img src="${src}" class="thumb" />
      <button type="button" onclick="tempPhotos.splice(${i},1);renderPhotoPreviews();" style="position:absolute;top:-4px;right:-4px;border:none;background:#dc2626;color:#fff;border-radius:50%;width:20px;height:20px;font-size:11px;cursor:pointer;">✕</button>
    </div>
  `).join('');
}

function showSupplierAC() {
  const val = document.getElementById('pProveedor').value.trim().toLowerCase();
  const box = document.getElementById('supplierAC');
  if (!val) { box.classList.add('hidden'); return; }
  const matches = state.suppliers.filter((s) => s.nombre.toLowerCase().includes(val));
  if (!matches.length) { box.classList.add('hidden'); return; }
  box.innerHTML = matches.map((s) => `
    <div class="ac-item" onclick="document.getElementById('pProveedor').value='${s.nombre.replace(/'/g,"\\'")}'; document.getElementById('supplierAC').classList.add('hidden');">
      <strong>🚚 ${s.nombre}</strong> <span class="muted">${s.whatsapp || ''}</span>
    </div>
  `).join('');
  box.classList.remove('hidden');
}

function saveProduct() {
  const id = document.getElementById('pId').value;
  const nombre = document.getElementById('pNombre').value.trim();
  const precio = Number(document.getElementById('pPrecio').value) || 0;
  const costo = Number(document.getElementById('pCosto').value) || 0;
  const stock = Number(document.getElementById('pStock').value) || 0;
  const categoria = document.getElementById('pCategoria').value;
  const provName = document.getElementById('pProveedor').value.trim();

  if (!nombre || precio <= 0) { alert('Ingresa el nombre y el precio de venta.'); return; }

  let provObj = null;
  if (provName) {
    provObj = state.suppliers.find((s) => s.nombre.toLowerCase() === provName.toLowerCase());
    if (!provObj) {
      provObj = { id: uid(), nombre: provName, whatsapp: '', notas: '' };
      state.suppliers.push(provObj);
    }
  }

  const payload = {
    id: id || uid(),
    nombre, categoria, costo, precio, stock,
    proveedor_id: provObj ? provObj.id : null,
    proveedor_nombre: provObj ? provObj.nombre : '',
    fotos: [...tempPhotos],
    created_at: id ? (state.products.find((x) => x.id === id)?.created_at || Date.now()) : Date.now()
  };

  if (id) state.products[state.products.findIndex((x) => x.id === id)] = payload;
  else state.products.unshift(payload);

  saveState();
  closeProductForm();
  renderInventory();
  renderSuppliers();
}

function deleteProduct(id) {
  const p = state.products.find((x) => x.id === id);
  if (!p || !confirm(`¿Seguro que deseas borrar "${p.nombre}"?`)) return;
  state.products = state.products.filter((x) => x.id !== id);
  saveState();
  renderInventory();
}

function renderInventory() {
  document.getElementById('invCount').textContent = `Inventario (${state.products.length})`;
  const list = filterAndSortProducts(
    document.getElementById('invSearch').value,
    document.getElementById('invCatFilter').value,
    document.getElementById('invPriceSort').value
  );
  const el = document.getElementById('invList');
  if (!list.length) { el.innerHTML = `<p class="muted" style="text-align:center;">Sin productos registrados.</p>`; return; }

  el.innerHTML = list.map((p) => {
    const sup = state.suppliers.find((s) => s.id === p.proveedor_id);
    const lowBadge = p.stock <= 2
      ? `<span class="badge badge-warn">⚠️ Quedan ${p.stock}</span>` +
        (sup && sup.whatsapp ? ` <a class="badge badge-ok" target="_blank" href="https://wa.me/${cleanPhone(sup.whatsapp)}?text=${encodeURIComponent('Hola ' + sup.nombre + ', necesito surtir: ' + p.nombre)}">💬 Pedir</a>` : '')
      : `<span class="muted">Disp: ${p.stock}</span>`;

    return `
      <div class="list-item">
        ${p.fotos && p.fotos[0] ? `<img class="thumb" src="${p.fotos[0]}">` : `<div class="thumb">📦</div>`}
        <div style="flex:1; min-width:0;">
          <div style="font-weight:700;">${p.nombre}</div>
          <div class="muted">${p.categoria ? p.categoria + ' • ' : ''}Costo: ${money(p.costo)} • Venta: <strong>${money(p.precio)}</strong></div>
          <div class="mt-8">${lowBadge}</div>
        </div>
        <div class="row">
          <button type="button" class="icon-btn" onclick="toggleProductForm('${p.id}')">✏️</button>
          <button type="button" class="icon-btn" onclick="deleteProduct('${p.id}')">🗑️</button>
        </div>
      </div>`;
  }).join('');
}

function openSupplierModal(editId = null) {
  const s = editId ? state.suppliers.find((x) => x.id === editId) : null;
  openModal(s ? 'Editar proveedor' : 'Nuevo proveedor', `
    <div><label>Nombre *</label><input id="mSupName" value="${s ? s.nombre : ''}" /></div>
    <div class="mt-8"><label>WhatsApp</label><input id="mSupWa" value="${s ? s.whatsapp : ''}" /></div>
    <div class="mt-8"><label>Qué surte / Notas</label><input id="mSupNotes" value="${s ? s.notas : ''}" /></div>
    <button type="button" class="btn btn-primary btn-block mt-12" onclick="saveSupplier('${editId || ''}')">Guardar</button>
  `);
}

function saveSupplier(editId) {
  const nombre = document.getElementById('mSupName').value.trim();
  if (!nombre) return;
  const data = { id: editId || uid(), nombre, whatsapp: document.getElementById('mSupWa').value.trim(), notas: document.getElementById('mSupNotes').value.trim() };
  if (editId) state.suppliers[state.suppliers.findIndex((x) => x.id === editId)] = data;
  else state.suppliers.unshift(data);
  saveState(); closeModal(); renderSuppliers();
}

function deleteSupplier(id) {
  const s = state.suppliers.find((x) => x.id === id);
  if (!s || !confirm(`¿Seguro que deseas borrar al proveedor "${s.nombre}"?`)) return;
  state.suppliers = state.suppliers.filter((x) => x.id !== id);
  saveState(); renderSuppliers();
}

function renderSuppliers() {
  const q = (document.getElementById('supSearch').value || '').toLowerCase();
  const list = state.suppliers.filter((s) => !q || s.nombre.toLowerCase().includes(q) || (s.notas || '').toLowerCase().includes(q));
  document.getElementById('supCount').textContent = `Proveedores (${state.suppliers.length})`;
  document.getElementById('supList').innerHTML = list.length ? list.map((s) => `
    <div class="list-item">
      <div style="flex:1;">
        <strong>${s.nombre}</strong>
        <div class="muted">${s.whatsapp || 'Sin WhatsApp'}${s.notas ? ' • ' + s.notas : ''}</div>
      </div>
      <div class="row">
        ${s.whatsapp ? `<a class="icon-btn" target="_blank" href="https://wa.me/${cleanPhone(s.whatsapp)}">💬</a>` : ''}
        <button type="button" class="icon-btn" onclick="openSupplierModal('${s.id}')">✏️</button>
        <button type="button" class="icon-btn" onclick="deleteSupplier('${s.id}')">🗑️</button>
      </div>
    </div>
  `).join('') : `<p class="muted" style="text-align:center;">Sin proveedores registrados.</p>`;
}

/* =========================================================================
   CLIENTES (CARTERA + DIRECTORIO + PRÉSTAMOS)
   ========================================================================= */
function renderCartera() {
  const pending = state.sales.filter((s) => s.saldo_pendiente > 0);
  const total = pending.reduce((a, b) => a + b.saldo_pendiente, 0);
  document.getElementById('carteraTotal').textContent = money(total);

  const hoy = todayISO();
  const dueToday = pending.filter((s) => s.fecha_acordada && s.fecha_acordada <= hoy);
  const others = pending.filter((s) => !s.fecha_acordada || s.fecha_acordada > hoy);

  const renderCard = (s) => `
    <div class="list-item" style="flex-direction:column; align-items:stretch;">
      <div class="row-between">
        <div>
          <strong>${s.cliente_nombre || 'Cliente'}</strong>
          <div class="muted">${s.concepto} • ${s.fecha_acordada ? 'Para el ' + formatDateLong(s.fecha_acordada) : 'Sin fecha'}</div>
        </div>
        <strong style="color:var(--amber);">${money(s.saldo_pendiente)}</strong>
      </div>
      <div class="row mt-8">
        <button type="button" class="btn btn-primary btn-sm" style="flex:1;" onclick="openAbonoModal('${s.id}')">💵 Abonar</button>
        <button type="button" class="btn btn-green btn-sm" style="flex:1;" onclick="cobrarWA('${s.id}')">💬 Cobrar WhatsApp</button>
      </div>
    </div>`;

  document.getElementById('carteraHoyBox').classList.toggle('hidden', !dueToday.length);
  document.getElementById('carteraHoyList').innerHTML = dueToday.map(renderCard).join('');
  document.getElementById('carteraOtrosList').innerHTML = others.length
    ? others.map(renderCard).join('')
    : (!dueToday.length ? `<p class="muted" style="text-align:center;">¡No tienes saldos pendientes!</p>` : '');
}

function openAbonoModal(saleId) {
  const s = state.sales.find((x) => x.id === saleId);
  openModal(`Registrar abono - ${s.cliente_nombre}`, `
    <div class="muted">Saldo pendiente actual: <strong>${money(s.saldo_pendiente)}</strong></div>
    <div class="mt-8"><label>Monto del abono ($)</label><input id="abMonto" type="number" value="${s.saldo_pendiente}" max="${s.saldo_pendiente}" /></div>
    <div class="mt-8">
      <label>Medio de pago</label>
      <select id="abMedio"><option value="efectivo">💵 Efectivo</option><option value="transferencia">📲 Transferencia</option></select>
    </div>
    <button type="button" class="btn btn-primary btn-block mt-12" onclick="saveAbono('${s.id}')">Guardar abono y ver recibo</button>
  `);
}

function saveAbono(saleId) {
  const s = state.sales.find((x) => x.id === saleId);
  const m = Math.min(s.saldo_pendiente, Number(document.getElementById('abMonto').value) || 0);
  if (m <= 0) return;
  s.saldo_pendiente -= m;
  s.medio_pago = document.getElementById('abMedio').value;
  saveState();
  renderCartera();
  openReceiptModal(s);
}

function cobrarWA(saleId) {
  const s = state.sales.find((x) => x.id === saleId);
  const biz = state.profile.nombre_negocio.trim() || 'nosotros';
  const msg = encodeURIComponent(`Hola ${s.cliente_nombre}, un saludo cordial de parte de ${biz}. Te recuerdo amablemente el saldo pendiente de ${money(s.saldo_pendiente)} por ${s.concepto}. ¡Muchas gracias!`);
  window.open(`https://wa.me/${cleanPhone(s.cliente_whatsapp)}?text=${msg}`, '_blank');
}

function openClientModal(editId = null) {
  const c = editId ? state.clients.find((x) => x.id === editId) : null;
  openModal(c ? 'Editar cliente' : 'Nuevo cliente', `
    <div><label>Nombre *</label><input id="mCliName" value="${c ? c.nombre : ''}" /></div>
    <div class="mt-8"><label>WhatsApp</label><input id="mCliWa" value="${c ? c.whatsapp : ''}" /></div>
    <div class="mt-8"><label>Notas</label><input id="mCliNotes" value="${c ? c.notas : ''}" /></div>
    <button type="button" class="btn btn-primary btn-block mt-12" onclick="saveClient('${editId || ''}')">Guardar</button>
  `);
}

function saveClient(editId) {
  const nombre = document.getElementById('mCliName').value.trim();
  if (!nombre) return;
  const data = { id: editId || uid(), nombre, whatsapp: document.getElementById('mCliWa').value.trim(), notas: document.getElementById('mCliNotes').value.trim() };
  if (editId) state.clients[state.clients.findIndex((x) => x.id === editId)] = data;
  else state.clients.unshift(data);
  saveState(); closeModal(); renderClients();
}

function deleteClient(id) {
  const c = state.clients.find((x) => x.id === id);
  if (!c || !confirm(`¿Seguro que deseas borrar a "${c.nombre}"?`)) return;
  state.clients = state.clients.filter((x) => x.id !== id);
  saveState(); renderClients();
}

function renderClients() {
  const q = (document.getElementById('cliSearch').value || '').toLowerCase();
  const list = state.clients.filter((c) => !q || c.nombre.toLowerCase().includes(q) || (c.whatsapp || '').includes(q));
  document.getElementById('cliCount').textContent = `Mis Clientes (${state.clients.length})`;
  document.getElementById('cliList').innerHTML = list.length ? list.map((c) => {
    const debt = getClientDebt(c.id);
    return `
      <div class="list-item">
        <div style="flex:1;">
          <strong>${c.nombre}</strong>
          <div class="muted">${c.whatsapp || 'Sin WhatsApp'} • ${debt > 0 ? `<span style="color:var(--amber);font-weight:700;">Debe ${money(debt)}</span>` : 'Al día'}</div>
        </div>
        <div class="row">
          ${c.whatsapp ? `<a class="icon-btn" target="_blank" href="https://wa.me/${cleanPhone(c.whatsapp)}">💬</a>` : ''}
          <button type="button" class="icon-btn" onclick="openClientModal('${c.id}')">✏️</button>
          <button type="button" class="icon-btn" onclick="deleteClient('${c.id}')">🗑️</button>
        </div>
      </div>`;
  }).join('') : `<p class="muted" style="text-align:center;">Sin clientes registrados.</p>`;
}

function openLoanModal() {
  openModal('Nuevo préstamo', `
    <div class="ac-wrap">
      <label>Cliente *</label>
      <input id="lCli" placeholder="Buscar o escribir nombre..." oninput="showClientAC('lCli','lWa','loanCliAC')" autocomplete="off" />
      <div id="loanCliAC" class="ac-list hidden"></div>
    </div>
    <div class="mt-8"><label>WhatsApp</label><input id="lWa" /></div>
    <div class="mt-8"><label>¿Qué prestaste? *</label><input id="lDesc" placeholder="Ej. Tablón, dinero, herramienta" /></div>
    <div class="grid-2 mt-8">
      <div><label>Valor (si aplica $)</label><input id="lMonto" type="number" value="0" /></div>
      <div><label>Fecha devolución</label><input id="lFecha" type="date" /></div>
    </div>
    <button type="button" class="btn btn-primary btn-block mt-12" onclick="saveLoan()">Guardar préstamo</button>
  `);
}

function saveLoan() {
  const cli = document.getElementById('lCli').value.trim();
  const desc = document.getElementById('lDesc').value.trim();
  if (!cli || !desc) { alert('Completa el cliente y la descripción.'); return; }
  const cObj = ensureClient(cli, document.getElementById('lWa').value.trim());
  state.loans.unshift({
    id: uid(), cliente_id: cObj?.id, cliente_nombre: cli, cliente_whatsapp: cObj?.whatsapp || '',
    descripcion: desc, monto: Number(document.getElementById('lMonto').value) || 0,
    fecha_devolucion: document.getElementById('lFecha').value, devuelto: false
  });
  saveState(); closeModal(); renderLoans();
}

function toggleLoanDone(id) {
  const l = state.loans.find((x) => x.id === id);
  if (l) { l.devuelto = !l.devuelto; saveState(); renderLoans(); }
}

function deleteLoan(id) {
  if (!confirm('¿Borrar este préstamo?')) return;
  state.loans = state.loans.filter((x) => x.id !== id);
  saveState(); renderLoans();
}

function renderLoans() {
  document.getElementById('loansList').innerHTML = state.loans.length ? state.loans.map((l) => `
    <div class="list-item">
      <div style="flex:1;">
        <strong style="${l.devuelto ? 'text-decoration:line-through;opacity:0.6;' : ''}">${l.cliente_nombre} — ${l.descripcion}</strong>
        <div class="muted">${l.monto > 0 ? money(l.monto) + ' • ' : ''}${l.fecha_devolucion ? 'Devuelve: ' + formatDateLong(l.fecha_devolucion) : ''}</div>
      </div>
      <div class="row">
        <button type="button" class="btn btn-sm ${l.devuelto ? 'btn-outline' : 'btn-green'}" onclick="toggleLoanDone('${l.id}')">${l.devuelto ? 'Reabrir' : '✓ Devuelto'}</button>
        <button type="button" class="icon-btn" onclick="deleteLoan('${l.id}')">🗑️</button>
      </div>
    </div>
  `).join('') : `<p class="muted" style="text-align:center;">Sin préstamos registrados.</p>`;
}

/* =========================================================================
   RESUMEN (DIARIO/MENSUAL + SIMPLE/DETALLADO + GASTOS)
   ========================================================================= */
function setResPeriod(p) {
  resPeriod = p;
  document.getElementById('res-per-dia').classList.toggle('active', p === 'dia');
  document.getElementById('res-per-mes').classList.toggle('active', p === 'mes');
  renderResumen();
}

function setResView(v) {
  resView = v;
  document.getElementById('res-view-simple').classList.toggle('active', v === 'simple');
  document.getElementById('res-view-detallado').classList.toggle('active', v === 'detallado');
  document.getElementById('resSimplePane').classList.toggle('hidden', v !== 'simple');
  document.getElementById('resDetalladoPane').classList.toggle('hidden', v !== 'detallado');
  document.getElementById('resViewBadge').textContent = v === 'simple' ? 'Resumen' : 'Detallado';
  renderResumen();
}

function openExpenseModal() {
  openModal('Registrar gasto del día', `
    <div><label>Concepto *</label><input id="exConcept" placeholder="Ej. Bolsas, pasajes, domicilio" /></div>
    <div class="mt-8"><label>Valor ($) *</label><input id="exAmount" type="number" min="0" /></div>
    <button type="button" class="btn btn-primary btn-block mt-12" onclick="saveExpense()">Guardar gasto</button>
  `);
}

function saveExpense() {
  const concepto = document.getElementById('exConcept').value.trim();
  const monto = Number(document.getElementById('exAmount').value) || 0;
  if (!concepto || monto <= 0) return;
  state.expenses.unshift({ id: uid(), concepto, monto, date: todayISO() });
  saveState(); closeModal(); renderResumen();
}

function renderResumen() {
  const today = todayISO();
  const month = currentMonthISO();
  const inPeriod = (d) => (resPeriod === 'dia' ? d === today : (d || '').startsWith(month));

  const salesP = state.sales.filter((s) => inPeriod(s.date));
  const salesMonth = state.sales.filter((s) => (s.date || '').startsWith(month));
  const expensesP = state.expenses.filter((e) => inPeriod(e.date));

  const totalSold = salesP.reduce((a, b) => a + b.total, 0);
  const totalMonth = salesMonth.reduce((a, b) => a + b.total, 0);
  const totalCostProd = salesP.reduce((a, b) => a + (b.costo_unitario * b.cantidad), 0);
  const totalExp = expensesP.reduce((a, b) => a + b.monto, 0);
  const realProfit = totalSold - totalCostProd - totalExp;

  document.getElementById('resBizTitle').textContent = state.profile.nombre_negocio.trim() || 'Reporte de Negocio';
  document.getElementById('resPeriodLabel').textContent = resPeriod === 'dia' ? `Hoy: ${formatDateLong(today)}` : `Mes actual (${month})`;
  document.getElementById('kpiSoldLabel').textContent = resPeriod === 'dia' ? 'Total Vendido Hoy' : 'Total Vendido (Mes)';
  document.getElementById('kpiSold').textContent = money(totalSold);
  document.getElementById('kpiMonthSold').textContent = money(totalMonth);
  document.getElementById('kpiCosts').textContent = money(totalCostProd + totalExp);
  document.getElementById('kpiProfit').textContent = money(realProfit);

  const contadoEfec = salesP.filter((s) => s.forma_pago === 'contado' && s.medio_pago === 'efectivo').reduce((a, b) => a + b.total, 0);
  const contadoTrans = salesP.filter((s) => s.forma_pago === 'contado' && s.medio_pago === 'transferencia').reduce((a, b) => a + b.total, 0);
  const fiadoTotal = salesP.filter((s) => s.forma_pago === 'fiado').reduce((a, b) => a + b.total, 0);

  const prodCount = {};
  salesP.forEach((s) => { prodCount[s.concepto] = (prodCount[s.concepto] || 0) + s.cantidad; });
  const topProd = Object.entries(prodCount).sort((a, b) => b[1] - a[1])[0];

  document.getElementById('resMetricsBody').innerHTML = `
    • <strong>Ventas realizadas:</strong> ${salesP.length}<br>
    • <strong>Contado:</strong> ${money(contadoEfec + contadoTrans)} (💵 Efec: ${money(contadoEfec)} | 📲 Trans: ${money(contadoTrans)})<br>
    • <strong>Fiado:</strong> ${money(fiadoTotal)}<br>
    • <strong>Producto estrella:</strong> ${topProd ? `${topProd[0]} (${topProd[1]} und.)` : 'Sin ventas aún'}
  `;

  const byCat = {};
  salesP.forEach((s) => {
    const k = s.categoria || 'Sin categoría';
    if (!byCat[k]) byCat[k] = { costo: 0, venta: 0 };
    byCat[k].costo += s.costo_unitario * s.cantidad;
    byCat[k].venta += s.total;
  });
  const rows = Object.entries(byCat).map(([cat, v]) => `
    <tr>
      <td>${cat}</td>
      <td class="num">${money(v.costo)}</td>
      <td class="num">${money(v.venta)}</td>
      <td class="num"><strong>${money(v.venta - v.costo)}</strong></td>
    </tr>`).join('');

  document.getElementById('resCatTableBody').innerHTML = (rows || `<tr><td colspan="4" class="muted" style="text-align:center;">Sin movimientos</td></tr>`) + `
    <tr style="background:var(--surface-2); font-weight:800;">
      <td>TOTAL</td>
      <td class="num">${money(totalCostProd)}</td>
      <td class="num">${money(totalSold)}</td>
      <td class="num">${money(totalSold - totalCostProd)}</td>
    </tr>`;

  document.getElementById('resExpensesList').innerHTML = expensesP.length
    ? expensesP.map((e) => `<div class="row-between" style="padding:4px 0; border-bottom:1px solid var(--border);"><span>${e.concepto}</span><strong>-${money(e.monto)}</strong></div>`).join('')
    : `<span class="muted">Sin gastos registrados en este periodo.</span>`;
}

/* =========================================================================
   PERFIL Y SEGURIDAD
   ========================================================================= */
function openProfileModal() {
  openModal('Perfil y Seguridad', `
    <div><label>Nombre real de tu negocio *</label><input id="pfName" value="${state.profile.nombre_negocio}" placeholder="Ej. Variedades La Esperanza" /></div>
    <div class="mt-8"><label>WhatsApp de pedidos</label><input id="pfWa" value="${state.profile.whatsapp}" placeholder="Ej. 310 123 4567" /></div>
    <div class="mt-8"><label>Enlace personalizado (slug)</label><input id="pfSlug" value="${state.profile.slug}" placeholder="Ej. variedades-la-esperanza" /></div>
    <div class="mt-8"><label>Logo del negocio</label><input type="file" accept="image/*" onchange="handleLogoUpload(event)" /></div>
    <hr style="border:none;border-top:1px solid var(--border);margin:14px 0;">
    <div><label>Contraseña actual (obligatoria para cambiar PIN)</label><input id="pfPass" type="password" placeholder="${state.profile.password ? 'Ingresa tu contraseña actual' : 'Crea una contraseña nueva'}" /></div>
    <div class="mt-8"><label>PIN rápido (4 dígitos)</label><input id="pfPin" inputmode="numeric" maxlength="4" value="${state.profile.pin}" placeholder="Ej. 1234" /></div>
    <button type="button" class="btn btn-primary btn-block mt-12" onclick="saveProfile()">Guardar perfil</button>
  `);
}

function handleLogoUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  const r = new FileReader();
  r.onload = (ev) => { state.profile.logo_url = ev.target.result; };
  r.readAsDataURL(file);
}

function saveProfile() {
  const passInput = document.getElementById('pfPass').value;
  const newPin = document.getElementById('pfPin').value.trim();

  if (newPin !== state.profile.pin && state.profile.password && passInput !== state.profile.password) {
    alert('Debes ingresar tu contraseña actual para cambiar el PIN.');
    return;
  }
  if (!state.profile.password && passInput) state.profile.password = passInput;

  state.profile.nombre_negocio = document.getElementById('pfName').value.trim();
  state.profile.whatsapp = document.getElementById('pfWa').value.trim();
  const rawSlug = document.getElementById('pfSlug').value.trim();
  state.profile.slug = slugify(rawSlug || state.profile.nombre_negocio);
  state.profile.pin = newPin;

  saveState();
  renderHeader();
  closeModal();
}

/* =========================================================================
   EXPORTACIÓN PNG / PDF Y MODAL
   ========================================================================= */
async function exportElementPNG(id, filename) {
  const el = document.getElementById(id);
  const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff' });
  const a = document.createElement('a');
  a.download = `${filename}_${todayISO()}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
}

async function exportElementPDF(id, filename) {
  const el = document.getElementById(id);
  const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff' });
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF('p', 'mm', 'a4');
  const w = pdf.internal.pageSize.getWidth() - 20;
  const h = (canvas.height * w) / canvas.width;
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 10, 10, w, h);
  pdf.save(`${filename}_${todayISO()}.pdf`);
}

function openModal(title, html) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = html;
  document.getElementById('modalBackdrop').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modalBackdrop').classList.add('hidden');
}
