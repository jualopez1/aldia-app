/* =========================================================================
   CATÁLOGO PÚBLICO + CARRITO WHATSAPP + FLYER
   ========================================================================= */
let pubStore = { nombre_negocio: 'Catálogo', whatsapp: '', logo_url: '', slug: '' };
let pubProducts = [];
let cart = []; // [{ id, nombre, precio, stock, qty }]

async function initPublicCatalog(slug) {
  let loadedFromCloud = false;

  if (typeof sb !== 'undefined' && sb) {
    try {
      const { data: rows, error } = await sb
        .from('catalogo_publico')
        .select('*')
        .eq('slug', slug);

      if (!error && rows && rows.length > 0) {
        pubStore = {
          nombre_negocio: rows[0].nombre_negocio || 'Catálogo',
          whatsapp: rows[0].whatsapp || '',
          logo_url: rows[0].logo_url || '',
          slug
        };
        pubProducts = rows
          .filter((r) => r.producto_id && Number(r.stock) > 0)
          .map((r) => ({
            id: r.producto_id,
            nombre: r.nombre_producto || r.nombre,
            categoria: r.categoria || '',
            precio: Number(r.precio) || 0,
            stock: Number(r.stock) || 0,
            fotos: Array.isArray(r.fotos) ? r.fotos : []
          }));
        loadedFromCloud = true;
      }
    } catch (err) {
      console.warn('No se pudo cargar catalogo_publico desde Supabase:', err);
    }
  }

  // Respaldo local (ideal para vista previa del dueño en su propio navegador)
  if (!loadedFromCloud && typeof state !== 'undefined') {
    pubStore = {
      nombre_negocio: state.profile.nombre_negocio || 'Catálogo',
      whatsapp: state.profile.whatsapp || '',
      logo_url: state.profile.logo_url || '',
      slug: state.profile.slug || slug
    };
    pubProducts = (state.products || []).filter((p) => Number(p.stock) > 0);
  }

  document.title = `${pubStore.nombre_negocio} - Catálogo`;
  document.getElementById('pubName').textContent = pubStore.nombre_negocio;

  const logoEl = document.getElementById('pubLogo');
  if (pubStore.logo_url) {
    logoEl.innerHTML = `<img src="${pubStore.logo_url}" style="width:100%;height:100%;object-fit:cover;">`;
  } else {
    logoEl.textContent = (pubStore.nombre_negocio || 'C').charAt(0).toUpperCase();
  }

  const waHeader = document.getElementById('pubWaHeader');
  const waNum = cleanPhone(pubStore.whatsapp);
  waHeader.href = waNum ? `https://wa.me/${waNum}` : '#';
  waHeader.classList.toggle('hidden', !waNum);

  const cats = [...new Set(pubProducts.map((p) => p.categoria).filter(Boolean))].sort();
  const catSel = document.getElementById('pubCatFilter');
  catSel.innerHTML = `<option value="">Todas</option>` +
    cats.map((c) => `<option value="${c}">${c}</option>`).join('');
  catSel.classList.toggle('hidden', cats.length === 0);

  renderPublicCatalog();
  updateCartBar();
}

function renderPublicCatalog() {
  const q = (document.getElementById('pubSearch').value || '').toLowerCase().trim();
  const cat = document.getElementById('pubCatFilter').value;

  const list = pubProducts.filter((p) => {
    const matchQ = !q || p.nombre.toLowerCase().includes(q) || (p.categoria || '').toLowerCase().includes(q);
    const matchC = !cat || p.categoria === cat;
    return matchQ && matchC;
  });

  const grid = document.getElementById('pubGrid');
  if (!list.length) {
    grid.innerHTML = `<div class="card" style="grid-column:1/-1; text-align:center;">
      <p class="muted">No hay productos disponibles en este momento.</p>
    </div>`;
    return;
  }

  grid.innerHTML = list.map((p) => {
    const inCart = cart.find((c) => c.id === p.id);
    const hasPhotos = p.fotos && p.fotos.length > 0;
    const actionHtml = inCart
      ? `<div class="stepper mt-8">
           <button type="button" onclick="changeCartQty('${p.id}', -1)">−</button>
           <span>${inCart.qty}</span>
           <button type="button" onclick="changeCartQty('${p.id}', 1)">+</button>
         </div>`
      : `<button type="button" class="btn btn-primary btn-sm btn-block mt-8" onclick="addToCart('${p.id}')">+ Agregar</button>`;

    return `
      <div class="prod-card" style="cursor:default;">
        <div style="position:relative; cursor:pointer;" onclick="openProductGallery('${p.id}')">
          ${hasPhotos
            ? `<img class="prod-img" src="${p.fotos[0]}" alt="${p.nombre}">`
            : `<div class="prod-img">📦</div>`}
          ${hasPhotos && p.fotos.length > 1
            ? `<span class="badge badge-info" style="position:absolute; bottom:6px; right:6px;">📷 ${p.fotos.length}</span>`
            : ''}
        </div>
        <div class="prod-body">
          <div>
            <div class="prod-title">${p.nombre}</div>
            <div class="prod-price">${money(p.precio)}</div>
          </div>
          ${actionHtml}
        </div>
      </div>
    `;
  }).join('');
}

function openProductGallery(prodId) {
  const p = pubProducts.find((x) => x.id === prodId);
  if (!p) return;
  const photos = (p.fotos && p.fotos.length) ? p.fotos : [];
  const imgsHtml = photos.length
    ? photos.map((src) => `<img src="${src}" style="width:100%; border-radius:12px; margin-bottom:8px; object-fit:cover;">`).join('')
    : `<div class="prod-img" style="border-radius:12px; height:180px;">📦</div>`;

  openModal(p.nombre, `
    <div>${imgsHtml}</div>
    <div class="row-between mt-8">
      <span class="prod-price" style="font-size:1.25rem;">${money(p.precio)}</span>
      <span class="muted">Disponibles: ${p.stock}</span>
    </div>
    <button class="btn btn-primary btn-block mt-12" onclick="addToCart('${p.id}'); closeModal();">+ Agregar al carrito</button>
  `);
}

function addToCart(prodId) {
  const p = pubProducts.find((x) => x.id === prodId);
  if (!p) return;
  const existing = cart.find((c) => c.id === prodId);
  if (existing) {
    if (existing.qty < p.stock) existing.qty += 1;
    else alert(`Solo hay ${p.stock} unidades disponibles de ${p.nombre}.`);
  } else {
    cart.push({ id: p.id, nombre: p.nombre, precio: p.precio, stock: p.stock, qty: 1 });
  }
  renderPublicCatalog();
  updateCartBar();
}

function changeCartQty(prodId, delta) {
  const idx = cart.findIndex((c) => c.id === prodId);
  if (idx === -1) return;
  const item = cart[idx];
  const next = item.qty + delta;
  if (next <= 0) {
    cart.splice(idx, 1);
  } else if (next > item.stock) {
    alert(`Solo hay ${item.stock} unidades disponibles.`);
    return;
  } else {
    item.qty = next;
  }
  renderPublicCatalog();
  updateCartBar();
  if (!document.getElementById('modalBackdrop').classList.contains('hidden') && document.getElementById('cartItemsBox')) {
    renderCartModalBody();
  }
}

function removeFromCart(prodId) {
  cart = cart.filter((c) => c.id !== prodId);
  renderPublicCatalog();
  updateCartBar();
  if (cart.length === 0) closeModal();
  else renderCartModalBody();
}

function updateCartBar() {
  const bar = document.getElementById('cartBar');
  if (!bar) return;
  const count = cart.reduce((a, b) => a + b.qty, 0);
  const total = cart.reduce((a, b) => a + (b.precio * b.qty), 0);
  bar.classList.toggle('hidden', count === 0);
  document.getElementById('cartBarCount').textContent = `🛒 Ver mi pedido (${count})`;
  document.getElementById('cartBarTotal').textContent = money(total);
}

function openCartModal() {
  if (!cart.length) return;
  openModal('Tu pedido', `<div id="cartItemsBox"></div>`);
  renderCartModalBody();
}

function renderCartModalBody() {
  const box = document.getElementById('cartItemsBox');
  if (!box) return;
  const total = cart.reduce((a, b) => a + (b.precio * b.qty), 0);

  box.innerHTML = `
    <div>
      ${cart.map((item) => `
        <div class="list-item" style="flex-direction:column; align-items:stretch;">
          <div class="row-between">
            <strong>${item.nombre}</strong>
            <strong>${money(item.precio * item.qty)}</strong>
          </div>
          <div class="row-between mt-8">
            <div class="stepper" style="width:130px; height:36px;">
              <button type="button" onclick="changeCartQty('${item.id}', -1)">−</button>
              <span>${item.qty}</span>
              <button type="button" onclick="changeCartQty('${item.id}', 1)">+</button>
            </div>
            <button type="button" class="icon-btn" onclick="removeFromCart('${item.id}')">🗑️</button>
          </div>
        </div>
      `).join('')}
    </div>

    <div class="card mt-12" style="background:var(--surface-2);">
      <div class="row-between">
        <strong>TOTAL A PAGAR:</strong>
        <strong style="font-size:1.25rem; color:var(--primary);">${money(total)}</strong>
      </div>
    </div>

    <div class="mt-12">
      <label>Tu nombre (opcional)</label>
      <input id="cartClientName" placeholder="Ej. María Pérez" />
    </div>
    <div class="mt-8">
      <label>Dirección o nota (opcional)</label>
      <input id="cartClientNote" placeholder="Ej. Barrio Centro, pago contra entrega" />
    </div>

    <button type="button" class="btn btn-green btn-block mt-12" onclick="sendCartWhatsApp()">
      💬 Enviar pedido por WhatsApp
    </button>
  `;
}

function sendCartWhatsApp() {
  if (!cart.length) return;
  const waNum = cleanPhone(pubStore.whatsapp);
  const name = (document.getElementById('cartClientName')?.value || '').trim();
  const note = (document.getElementById('cartClientNote')?.value || '').trim();
  const total = cart.reduce((a, b) => a + (b.precio * b.qty), 0);

  const lines = [
    `Hola *${pubStore.nombre_negocio}*, quiero hacer este pedido:`,
    '',
    ...cart.map((c) => `• ${c.qty}x ${c.nombre} — ${money(c.precio * c.qty)}`),
    '',
    `*Total:* ${money(total)}`
  ];
  if (name) lines.push(`*Cliente:* ${name}`);
  if (note) lines.push(`*Nota:* ${note}`);

  const url = `https://wa.me/${waNum}?text=${encodeURIComponent(lines.join('\n'))}`;
  window.open(url, '_blank');
}

/* =========================================================================
   COMPARTIR CATÁLOGO Y GENERADOR DE FLYER (PARA EL DUEÑO)
   ========================================================================= */
function openCatalogShareModal() {
  const slug = state.profile.slug || slugify(state.profile.nombre_negocio);
  const url = `${window.location.origin}${window.location.pathname}?tienda=${slug}`;

  openModal('Mi Catálogo y Flyer', `
    <canvas id="flyerCanvas" width="720" height="1280"></canvas>

    <div class="mt-12">
      <label>Enlace limpio para tus clientes (con carrito)</label>
      <div class="row">
        <input id="pubLinkInput" value="${url}" readonly />
        <button type="button" class="btn btn-outline btn-sm" onclick="navigator.clipboard.writeText('${url}'); alert('Enlace copiado');">📋 Copiar</button>
      </div>
    </div>

    <div class="row mt-12">
      <a class="btn btn-outline" style="flex:1;" href="${url}" target="_blank">👁️ Ver como cliente</a>
      <button type="button" class="btn btn-outline" style="flex:1;" onclick="downloadFlyer()">🖼️ Descargar Flyer</button>
    </div>
    <button type="button" class="btn btn-green btn-block mt-8" onclick="shareFlyerWA('${url}')">
      📤 Compartir en WhatsApp
    </button>
  `);

  setTimeout(() => drawFlyerCanvas(), 50);
}

async function drawFlyerCanvas() {
  const canvas = document.getElementById('flyerCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = 720, H = 1280;

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0f766e');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText((state.profile.nombre_negocio || 'NUESTRO CATÁLOGO').toUpperCase(), W / 2, 130);
  ctx.fillStyle = '#99f6e4';
  ctx.font = '600 28px sans-serif';
  ctx.fillText('¡Mira nuestros productos disponibles hoy
