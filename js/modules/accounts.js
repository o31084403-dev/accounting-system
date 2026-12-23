/* وحدة دليل الحسابات الشجري القابل للتعديل */
(function (global) {
    'use strict';

    const { Utils, Storage, Accounting, UI } = global.AccountingApp;
    const { escapeHtml, formatMoney, generateId, getIcon } = Utils;

    const TYPE_LABELS = {
        asset: { label: 'أصول', badge: 'badge-blue' },
        liability: { label: 'خصوم (التزامات)', badge: 'badge-amber' },
        equity: { label: 'حقوق ملكية', badge: 'badge-info' },
        revenue: { label: 'إيرادات', badge: 'badge-green' },
        expense: { label: 'مصروفات', badge: 'badge-red' }
    };

    let typeFilter = '';
    let searchText = '';

    // ترتيب الحسابات بشكل شجري هرمي مع مستوى العمق
    function buildTreeRows(accounts) {
        const result = [];
        const byParent = new Map();
        for (const a of accounts) {
            const p = a.parentId || '__root__';
            if (!byParent.has(p)) byParent.set(p, []);
            byParent.get(p).push(a);
        }
        for (const list of byParent.values()) {
            list.sort((a, b) => a.code.localeCompare(b.code));
        }
        function walk(parentKey, level) {
            const children = byParent.get(parentKey) || [];
            for (const c of children) {
                result.push({ account: c, level });
                walk(c.id, level + 1);
            }
        }
        walk('__root__', 0);
        return result;
    }

    // عرض صفحة دليل الحسابات
    function render(container) {
        const db = Storage.getDb();

        container.innerHTML = `
            <div class="grid grid-kpi mb-3">
                ${Object.entries(TYPE_LABELS).map(([k, v]) => {
                    const root = db.accounts.find((a) => a.type === k && !a.parentId);
                    const bal = root ? Accounting.getAccountBalance(root.id) : 0;
                    const count = db.accounts.filter((a) => a.type === k && !a.isGroup).length;
                    const accent = k === 'asset' ? 'accent-blue' : k === 'liability' ? 'accent-amber' : k === 'equity' ? 'accent-info' : k === 'revenue' ? 'accent-green' : 'accent-red';
                    return `<div class="kpi-card ${accent}">
                        <div class="kpi-top"><span class="kpi-label">${v.label}</span><span class="kpi-icon">${getIcon('tree')}</span></div>
                        <div class="kpi-value num">${formatMoney(bal)}</div>
                        <div class="kpi-meta">${count} حساب فرعي</div>
                    </div>`;
                }).join('')}
            </div>

            <div class="card">
                <div class="card-header">
                    <div>
                        <div class="card-title">دليل الحسابات الشجري</div>
                        <div class="card-subtitle">إدارة الأصول والخصوم وحقوق الملكية والإيرادات والمصروفات مع الأرصدة اللحظية</div>
                    </div>
                    <button type="button" class="btn btn-primary btn-sm" id="addAccountBtn">${getIcon('plus')}<span>إضافة حساب جديد</span></button>
                </div>
                <div class="card-body">
                    <div class="toolbar">
                        <div class="toolbar-filters">
                            <div class="search-input-wrap">
                                ${getIcon('search')}
                                <input type="text" id="accSearchInput" class="form-control" placeholder="ابحث بالكود أو اسم الحساب..." value="${escapeHtml(searchText)}">
                            </div>
                            <select id="accTypeFilter" class="form-control" style="width:auto">
                                <option value="">كل التصنيفات</option>
                                ${Object.entries(TYPE_LABELS).map(([k, v]) => `<option value="${k}" ${typeFilter === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                            </select>
                        </div>
                    </div>
                    <div id="accountsTableWrap" class="table-wrap"></div>
                </div>
            </div>
        `;

        function draw() {
            const q = searchText.trim().toLowerCase();
            let tree = buildTreeRows(db.accounts);
            if (typeFilter) tree = tree.filter((item) => item.account.type === typeFilter);
            if (q) tree = tree.filter((item) => item.account.code.toLowerCase().includes(q) || item.account.name.toLowerCase().includes(q));

            const wrap = container.querySelector('#accountsTableWrap');
            wrap.innerHTML = `
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>كود واسم الحساب</th>
                            <th>التصنيف</th>
                            <th>النوع</th>
                            <th>الطبيعة</th>
                            <th>الرصيد الحالي</th>
                            <th>إجراءات</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${tree.map(({ account: a, level }) => {
                            const meta = TYPE_LABELS[a.type] || { label: a.type, badge: 'badge-slate' };
                            const bal = Accounting.getAccountBalance(a.id);
                            const nature = Accounting.isDebitNormal(a) ? 'مدين' : 'دائن';
                            const subLabel = a.subtype === 'cash' ? 'خزينة' : a.subtype === 'bank' ? 'بنك' : a.isGroup ? 'تجميعي' : 'فرعي';
                            return `<tr class="account-tree-row level-${Math.min(level, 3)}">
                                <td>
                                    <span class="num text-muted" style="margin-left:8px">${escapeHtml(a.code)}</span>
                                    <span>${escapeHtml(a.name)}</span>
                                    ${a.isSystem ? '<span class="badge badge-slate" style="margin-right:6px;font-size:10px">نظامي</span>' : ''}
                                    ${a.contra ? '<span class="badge badge-amber" style="margin-right:6px;font-size:10px">مقابل</span>' : ''}
                                </td>
                                <td><span class="badge ${meta.badge}">${meta.label}</span></td>
                                <td>${subLabel}</td>
                                <td>${nature}</td>
                                <td class="num fw-bold">${formatMoney(bal)}</td>
                                <td>
                                    <div class="row-actions">
                                        ${!a.isGroup ? `<button type="button" class="btn btn-secondary btn-xs" data-ledger="${a.id}">الأستاذ</button>` : ''}
                                        <button type="button" class="btn btn-ghost btn-xs" data-edit-acc="${a.id}">${getIcon('edit')}</button>
                                        ${!a.isSystem ? `<button type="button" class="btn btn-outline-danger btn-xs" data-del-acc="${a.id}">${getIcon('trash')}</button>` : ''}
                                    </div>
                                </td>
                            </tr>`;
                        }).join('')}
                    </tbody>
                </table>
            `;

            wrap.querySelectorAll('[data-ledger]').forEach((b) => {
                b.addEventListener('click', () => {
                    global.AccountingApp.Modules.Reports.openLedgerForAccount(b.dataset.ledger);
                });
            });
            wrap.querySelectorAll('[data-edit-acc]').forEach((b) => {
                b.addEventListener('click', () => openAccountModal(b.dataset.editAcc, null, () => render(container)));
            });
            wrap.querySelectorAll('[data-del-acc]').forEach((b) => {
                b.addEventListener('click', () => deleteAccount(b.dataset.delAcc, () => render(container)));
            });
        }

        draw();

        container.querySelector('#accSearchInput').addEventListener('input', (e) => { searchText = e.target.value; draw(); });
        container.querySelector('#accTypeFilter').addEventListener('change', (e) => { typeFilter = e.target.value; draw(); });
        container.querySelector('#addAccountBtn').addEventListener('click', () => openAccountModal(null, null, () => render(container)));
    }

    // نافذة إضافة أو تعديل حساب في الدليل
    function openAccountModal(accountId = null, preset = null, onSaved = null) {
        const db = Storage.getDb();
        const existing = accountId ? db.accounts.find((a) => a.id === accountId) : null;
        const groups = db.accounts.filter((a) => a.isGroup && (!existing || a.id !== existing.id)).sort((a, b) => a.code.localeCompare(b.code));
        const initType = existing ? existing.type : (preset && preset.type ? preset.type : 'asset');
        const initParent = existing ? existing.parentId : (preset && preset.parentId ? preset.parentId : 'acc_1100');
        const initSubtype = existing ? (existing.subtype || '') : (preset && preset.subtype ? preset.subtype : '');

        UI.openModal({
            title: existing ? `تعديل حساب: ${existing.name}` : 'إضافة حساب جديد لدليل الحسابات',
            bodyHtml: `
                <form id="accountForm" class="form-grid">
                    <div class="form-group">
                        <label class="form-label">كود الحساب<span class="req">*</span></label>
                        <input type="text" name="code" class="form-control num" required value="${escapeHtml(existing ? existing.code : '')}" placeholder="مثال: 1103">
                    </div>
                    <div class="form-group">
                        <label class="form-label">اسم الحساب<span class="req">*</span></label>
                        <input type="text" name="name" class="form-control" required value="${escapeHtml(existing ? existing.name : '')}" placeholder="مثال: بنك الراجحي">
                    </div>
                    <div class="form-group">
                        <label class="form-label">التصنيف الرئيسي<span class="req">*</span></label>
                        <select name="type" class="form-control" ${existing && existing.isSystem ? 'disabled' : ''}>
                            ${Object.entries(TYPE_LABELS).map(([k, v]) => `<option value="${k}" ${initType === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">الحساب الأب (المجموعة)</label>
                        <select name="parentId" class="form-control" ${existing && existing.isSystem && !existing.parentId ? 'disabled' : ''}>
                            <option value="">-- حساب رئيسي أعلى --</option>
                            ${groups.map((g) => `<option value="${g.id}" ${initParent === g.id ? 'selected' : ''}>${escapeHtml(g.code)} - ${escapeHtml(g.name)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">نوع فرعي خاص</label>
                        <select name="subtype" class="form-control" ${existing && existing.isSystem ? 'disabled' : ''}>
                            <option value="" ${initSubtype === '' ? 'selected' : ''}>حساب محاسبي عادي</option>
                            <option value="cash" ${initSubtype === 'cash' ? 'selected' : ''}>صندوق / خزينة نقدية</option>
                            <option value="bank" ${initSubtype === 'bank' ? 'selected' : ''}>حساب بنكي</option>
                            <option value="fixed_asset" ${initSubtype === 'fixed_asset' ? 'selected' : ''}>أصل ثابت</option>
                        </select>
                    </div>
                    <div class="form-group flex items-center" style="justify-content:center">
                        <label class="checkbox-row">
                            <input type="checkbox" name="isGroup" ${existing && existing.isGroup ? 'checked' : ''} ${existing && existing.isSystem ? 'disabled' : ''}>
                            <span>حساب تجميعي (رئيسي لا يرحّل إليه مباشرة)</span>
                        </label>
                    </div>
                    <div class="form-group span-2">
                        <label class="form-label">وصف الحساب</label>
                        <textarea name="description" class="form-control" rows="2">${escapeHtml(existing ? existing.description : '')}</textarea>
                    </div>
                </form>
            `,
            footerHtml: `
                <button type="button" class="btn btn-primary" id="saveAccountBtn">حفظ الحساب</button>
                <button type="button" class="btn btn-secondary" id="cancelAccountBtn">إلغاء</button>
            `,
            onOpen: (dialog) => {
                const typeSel = dialog.querySelector('[name="type"]');
                const parentSel = dialog.querySelector('[name="parentId"]');
                if (!existing && typeSel && parentSel) {
                    const defaultParents = {
                        asset: 'acc_1100',
                        liability: 'acc_2100',
                        equity: 'acc_3000',
                        revenue: 'acc_4000',
                        expense: 'acc_5000'
                    };
                    if (!preset || !preset.parentId) {
                        parentSel.value = defaultParents[typeSel.value] || '';
                    }
                    typeSel.addEventListener('change', () => {
                        const suggested = defaultParents[typeSel.value] || '';
                        if ([...parentSel.options].some((o) => o.value === suggested)) {
                            parentSel.value = suggested;
                        }
                    });
                }
                dialog.querySelector('#cancelAccountBtn').addEventListener('click', UI.closeModal);
                dialog.querySelector('#saveAccountBtn').addEventListener('click', () => {
                    const form = dialog.querySelector('#accountForm');
                    if (!form.reportValidity()) return;
                    const fd = new FormData(form);
                    const code = (fd.get('code') || '').trim();
                    const name = (fd.get('name') || '').trim();
                    const dup = db.accounts.find((a) => a.code === code && a.id !== accountId);
                    if (dup) return UI.showToast('كود الحساب مستخدم بالفعل، يرجى اختيار كود فريد.', 'warning');

                    if (existing) {
                        existing.code = code;
                        existing.name = name;
                        existing.description = (fd.get('description') || '').trim();
                        if (!existing.isSystem) {
                            existing.type = fd.get('type') || existing.type;
                            existing.parentId = fd.get('parentId') || null;
                            existing.subtype = fd.get('subtype') || null;
                            existing.isGroup = form.querySelector('[name="isGroup"]').checked;
                        }
                        Storage.logActivity('update', 'دليل الحسابات', `تعديل الحساب: ${code} - ${name}`);
                    } else {
                        db.accounts.push({
                            id: generateId('acc'),
                            code,
                            name,
                            type: fd.get('type') || initType,
                            parentId: fd.get('parentId') || null,
                            isGroup: form.querySelector('[name="isGroup"]').checked,
                            isSystem: false,
                            contra: false,
                            systemKey: null,
                            subtype: fd.get('subtype') || null,
                            description: (fd.get('description') || '').trim()
                        });
                        Storage.logActivity('add', 'دليل الحسابات', `إضافة حساب جديد: ${code} - ${name}`);
                    }
                    Storage.saveDatabase();
                    UI.refreshShellChrome();
                    UI.closeModal();
                    UI.showToast('تم حفظ الحساب بنجاح.', 'success');
                    if (typeof onSaved === 'function') onSaved();
                });
            }
        });
    }

    // حذف حساب غير نظامي بعد التأكد من عدم وجود قيود مرتبطة به
    function deleteAccount(accountId, onDeleted) {
        const db = Storage.getDb();
        const acc = db.accounts.find((a) => a.id === accountId);
        if (!acc || acc.isSystem) return;
        const hasChildren = db.accounts.some((a) => a.parentId === accountId);
        if (hasChildren) return UI.showToast('لا يمكن حذف حساب أب يحتوي على حسابات فرعية.', 'error');
        const used = db.journalEntries.some((je) => je.lines.some((l) => l.accountId === accountId));
        if (used) return UI.showToast('لا يمكن حذف حساب مسجل عليه قيود يومية.', 'error');

        UI.confirmDialog({
            title: 'حذف حساب',
            message: `هل تريد حذف الحساب "${acc.code} - ${acc.name}" من دليل الحسابات؟`,
            onConfirm: () => {
                db.accounts = db.accounts.filter((a) => a.id !== accountId);
                Storage.logActivity('delete', 'دليل الحسابات', `حذف الحساب: ${acc.code} - ${acc.name}`);
                Storage.saveDatabase();
                UI.showToast('تم حذف الحساب بنجاح.', 'success');
                if (typeof onDeleted === 'function') onDeleted();
            }
        });
    }

    global.AccountingApp.Modules = global.AccountingApp.Modules || {};
    global.AccountingApp.Modules.Accounts = { render, openAccountModal };
})(window);
