// Клієнтська частина адмін-модуля «Товари»
const $ = (s) => document.querySelector(s);
const form = $('#form');
let editingId = null;                    // ID товару, який редагуємо (null — режим додавання)
let sort = { field: null, dir: 'asc' };

async function api(method, url, body) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = res.status === 204 ? null : await res.json();
  return { ok: res.ok, status: res.status, data };
}

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => (t.hidden = true), 2500);
}

function showErrors(list) {
  $('#errors').innerHTML = list.map((e) => `<li>${e}</li>`).join('');
  const map = { ID: 'f-id', Name: 'f-name', Price: 'f-price', 'Date Added': 'f-date' };
  document.querySelectorAll('input').forEach((i) => i.classList.remove('invalid'));
  list.forEach((e) => Object.entries(map).forEach(([k, id]) => e.startsWith(k) && $('#' + id).classList.add('invalid')));
  if (list.some((e) => e.includes('ID вже існує'))) $('#f-id').classList.add('invalid');
}

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

async function loadList() {
  const q = sort.field ? `?sort=${sort.field}&dir=${sort.dir}` : '';
  const { data } = await api('GET', '/api/products' + q);
  $('#rows').innerHTML = data.map((p) => `
    <tr data-id="${esc(p.id)}">
      <td>${esc(p.id)}</td><td>${esc(p.name)}</td><td>${esc(p.description)}</td>
      <td class="num">${p.price.toFixed(2)}</td><td>${esc(p.dateAdded)}</td>
      <td><span class="badge ${p.sklad ? 'yes' : 'no'}">${p.sklad}</span></td>
      <td><button class="small secondary" data-edit="${esc(p.id)}">Редагувати</button>
          <button class="small danger" data-del="${esc(p.id)}">Видалити</button></td>
    </tr>`).join('');
  $('#count').textContent = `(${data.length})`;
  $('#empty').hidden = data.length > 0;
  document.querySelectorAll('.sort').forEach((b) => {
    const on = b.dataset.sort === sort.field;
    b.classList.toggle('active', on);
    b.querySelector('span').textContent = on ? (sort.dir === 'asc' ? '▲' : '▼') : '';
  });
  window.__products = data;
}

// BUG-2 fix: сьогоднішня дата за локальним часом користувача (toISOString() дає дату в UTC)
function todayLocal(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function resetForm() {
  form.reset(); editingId = null; showErrors([]);
  $('#f-date').value = todayLocal();
  $('#formTitle').textContent = 'Додати товар'; $('#btn-save').textContent = 'Додати'; $('#btn-cancel').hidden = true;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const p = Object.fromEntries(new FormData(form));
  // клієнтська перевірка обов'язкових полів
  const errs = [];
  if (!p.id.trim()) errs.push('ID є обов’язковим');
  if (!p.name.trim()) errs.push('Name є обов’язковим');
  if (!p.price.trim()) errs.push('Price є обов’язковим');
  if (!p.dateAdded) errs.push('Date Added є обов’язковим');
  if (errs.length) return showErrors(errs);
  const r = editingId === null
    ? await api('POST', '/api/products', p)
    : await api('PUT', '/api/products/' + encodeURIComponent(editingId), p);
  if (!r.ok) return showErrors(r.data.errors);
  toast(editingId === null ? 'Товар додано' : 'Зміни збережено');
  resetForm(); loadList();
});

$('#btn-cancel').addEventListener('click', resetForm);

$('#rows').addEventListener('click', async (e) => {
  const ed = e.target.dataset.edit, del = e.target.dataset.del;
  if (ed !== undefined) {
    const p = window.__products.find((x) => x.id === ed);
    editingId = p.id;
    $('#f-id').value = p.id; $('#f-name').value = p.name; $('#f-description').value = p.description;
    $('#f-price').value = p.price; $('#f-date').value = p.dateAdded; $('#f-sklad').value = String(p.sklad);
    $('#formTitle').textContent = `Редагувати товар ${p.id}`; $('#btn-save').textContent = 'Зберегти'; $('#btn-cancel').hidden = false;
    showErrors([]); window.scrollTo(0, 0);
  }
  if (del !== undefined && confirm(`Видалити товар ${del}?`)) {
    const r = await api('DELETE', '/api/products/' + encodeURIComponent(del));
    toast(r.ok ? 'Товар видалено' : 'Помилка видалення');
    if (editingId === del) resetForm();
    loadList();
  }
});

document.querySelectorAll('.sort').forEach((b) => b.addEventListener('click', () => {
  sort = { field: b.dataset.sort, dir: sort.field === b.dataset.sort && sort.dir === 'asc' ? 'desc' : 'asc' };
  loadList();
}));

api('GET', '/api/version').then((r) => ($('#version').textContent = 'v' + r.data.version));
resetForm();
loadList();
