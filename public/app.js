const csrf = () =>
  document.querySelector('meta[name="csrf"]')?.content ||
  document.querySelector('[data-csrf]')?.dataset.csrf ||
  '';

async function api(path, { method = 'POST', body } = {}) {
  const response = await fetch(path, {
    method,
    headers: { 'content-type': 'application/json', 'x-csrf-token': csrf() },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok || (data && data.ok === false)) {
    throw new Error(data?.message || 'حصل خطأ. جرب تاني.');
  }
  return data;
}

const setStatus = (element, text, kind = 'muted') => {
  if (!element) return;
  element.textContent = text;
  element.className = `small ${kind === 'error' ? 'is-bad' : 'muted'}`;
};

function itemRow(prefix) {
  const row = document.createElement('div');
  row.className = 'item-row';
  const name = document.createElement('input');
  name.name = `${prefix}-name`;
  name.placeholder = 'اسم البند';
  name.maxLength = 60;
  const amount = document.createElement('input');
  amount.name = `${prefix}-amount`;
  amount.inputMode = 'decimal';
  amount.placeholder = 'المبلغ';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'icon-button remove-item';
  remove.setAttribute('aria-label', 'امسح البند');
  remove.textContent = '×';
  row.append(name, amount, remove);
  return row;
}

function wireItemLists(scope) {
  scope.querySelectorAll('[data-add]').forEach((button) => {
    button.addEventListener('click', () => {
      const list = scope.querySelector(`#${button.dataset.add}-list`);
      if (!list) return;
      const row = itemRow(button.dataset.add);
      list.append(row);
      row.querySelector('input').focus();
    });
  });
  scope.querySelectorAll('.items-list').forEach((list) => {
    list.addEventListener('click', (event) => {
      const button = event.target.closest('.remove-item');
      if (!button) return;
      const rows = list.querySelectorAll('.item-row');
      if (rows.length === 1) {
        rows[0].querySelectorAll('input').forEach((input) => { input.value = ''; });
        return;
      }
      button.closest('.item-row').remove();
    });
  });
}

const collectItems = (scope, prefix) => [...scope.querySelectorAll(`#${prefix}-list .item-row`)]
  .map((row) => ({
    name: row.querySelector(`[name="${prefix}-name"]`).value.trim(),
    amount: row.querySelector(`[name="${prefix}-amount"]`).value.trim(),
  }))
  .filter((item) => item.name || item.amount);

// لوحة المشاريع ------------------------------------------------------------

function setupDashboard() {
  const form = document.getElementById('project-form');
  if (!form) return;
  wireItemLists(form);
  const status = document.getElementById('form-status');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = {
      name: form.querySelector('[name="name"]').value.trim(),
      sector: form.querySelector('[name="sector"]').value.trim(),
      note: form.querySelector('[name="note"]').value.trim(),
      unitPrice: form.querySelector('[name="unitPrice"]').value.trim(),
      unitCost: form.querySelector('[name="unitCost"]').value.trim(),
      expectedUnits: form.querySelector('[name="expectedUnits"]').value.trim(),
      growth: form.querySelector('[name="growth"]').value.trim(),
      capex: collectItems(form, 'capex'),
      fixed: collectItems(form, 'fixed'),
    };
    setStatus(status, 'بنحسب…');
    try {
      const data = await api('/api/projects', { body: payload });
      window.location.assign(`/app/p/${data.project.id}`);
    } catch (error) {
      setStatus(status, error.message, 'error');
    }
  });
}

// صفحة المشروع ------------------------------------------------------------

function setupProjectPage() {
  const form = document.getElementById('costs-form');
  const status = document.getElementById('costs-status');
  if (form) {
    wireItemLists(form);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const payload = {
        capex: collectItems(form, 'capex'),
        fixed: collectItems(form, 'fixed'),
      };
      setStatus(status, 'بنحفظ…');
      try {
        await api(`/api/projects/${form.dataset.project}/costs`, { method: 'PUT', body: payload });
        window.location.reload();
      } catch (error) {
        setStatus(status, error.message, 'error');
      }
    });
  }

  const scenariosForm = document.getElementById('scenarios-form');
  const scenariosStatus = document.getElementById('scenarios-status');
  if (scenariosForm) {
    scenariosForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const projectId = scenariosForm.dataset.project;
      const rows = [...scenariosForm.querySelectorAll('[data-scenario-id]')];
      setStatus(scenariosStatus, 'بنحفظ…');
      try {
        for (const row of rows) {
          await api(`/api/projects/${projectId}/scenarios/${row.dataset.scenarioId}`, {
            method: 'PATCH',
            body: {
              name: row.querySelector('[name="name"]').value.trim(),
              unitsDelta: row.querySelector('[name="unitsDelta"]').value.trim(),
              priceDelta: row.querySelector('[name="priceDelta"]').value.trim(),
              costDelta: row.querySelector('[name="costDelta"]').value.trim(),
            },
          });
        }
        window.location.reload();
      } catch (error) {
        setStatus(scenariosStatus, error.message, 'error');
      }
    });
  }

  document.querySelectorAll('[data-delete-project]').forEach((button) => {
    button.addEventListener('click', async () => {
      if (!window.confirm('تمسح المشروع ونموذجه؟ ده مايترجعش.')) return;
      try {
        await api(`/api/projects/${button.dataset.deleteProject}`, { method: 'DELETE' });
        window.location.assign('/app');
      } catch (error) {
        window.alert(error.message);
      }
    });
  });

  document.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        const original = button.textContent;
        button.textContent = 'اتنسخ';
        setTimeout(() => { button.textContent = original; }, 1500);
      } catch {
        window.prompt('انسخ اللينك:', button.dataset.copy);
      }
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const page = document.body.dataset.page;
  if (page === 'dashboard') setupDashboard();
  if (page === 'project') setupProjectPage();
});
