/* وحدة القيود اليومية: إنشاء، تعديل، حذف، بحث، تصفية، طباعة */
(function (global) {
    'use strict';

    const { Utils, Storage, Accounting, UI } = global.AccountingApp;
    const { escapeHtml, formatMoney, getTodayIso, getIcon, round2 } = Utils;

    const SOURCE_LABELS = {
        manual: { label: 'يدوي', badge: 'badge-blue' },
        invoice: { label: 'فاتورة', badge: 'badge-green' },
        voucher: { label: 'سند', badge: 'badge-info' },
        transfer: { label: 'تحويل', badge: 'badge-amber' },
        depreciation: { label: 'إهلاك', badge: 'badge-slate' },
        fixed_asset: { label: 'أصل ثابت', badge: 'badge-slate' },
        tax_settlement: { label: 'تسوية ضريبية', badge: 'badge-amber' },
        stock_movement: { label: 'تسوية مخزون', badge: 'badge-slate' },
        product_opening: { label: 'رصيد مخزون', badge: 'badge-slate' },
        customer_opening: { label: 'رصيد عميل', badge: 'badge-slate' },
        supplier_opening: { label: 'رصيد مورد', badge: 'badge-slate' },
        equity: { label: 'حقوق ملكية', badge: 'badge-info' }
    };

    const state = {
        search: '',
        sourceFilter: '',
        fromDate: '',
        toDate: '',
        sort: { key: 'date', dir: 'desc' },
        page: 1
    };

    // عرض سجل القيود اليومية
    function render(container) {
        const db = Storage.getDb();
        const trial = Accounting.getTrialBalance();

        container.innerHTML = `
            <div class="grid grid-3 mb-3">
                <div class="kpi-card accent-blue">
                    <div class="kpi-top"><span class="kpi-label">إجمالي القيود المسجلة</span><span class="kpi-icon">${getIcon('book')}</span></div>
                    <div class="kpi-value num">${db.journalEntries.length}</div>
                </div>
                <div class="kpi-card accent-green">
                    <div class="kpi-top"><span class="kpi-label">إجمالي المدين</span><span class="kpi-icon">${getIcon('trendUp')}</span></div>
                    <div class="kpi-value num">${formatMoney(trial.sumDebit)}</div>
                </div>
                <div class="kpi-card ${trial.isBalanced ? 'accent-info' : 'accent-red'}">
                    <div class="kpi-top"><span class="kpi-label">إجمالي الدائن / التوازن</span><span class="kpi-icon">${getIcon('chart')}</span></div>
                    <div class="kpi-value num">${formatMoney(trial.sumCredit)}</div>
                    <div class="kpi-meta">${trial.isBalanced ? 'جميع القيود متوازنة بالكامل' : 'تنبيه: يوجد فرق في التوازن!'}</div>
                </div>
            </div>

            <div class="card">
                <div class="card-header">
                    <div>
                        <div class="card-title">دفتر اليومية العامة</div>
                        <div class="card-subtitle">سجل كافة القيود اليدوية والآلية مع التحقق التلقائي من توازن المدين والدائن</div>
                    </div>
                    <div class="toolbar-actions">
                        <button type="button" class="btn btn-secondary btn-sm" id="exportJeCsvBtn">${getIcon('download')}<span>تصدير CSV</span></button>
                        <button type="button" class="btn btn-primary btn-sm" id="addJeBtn">${getIcon('plus')}<span>قيد يومي جديد</span></button>
                    </div>
                </div>
                <div class="card-body">
                    <div class="toolbar">
                        <div class="toolbar-filters">
                            <div class="search-input-wrap">
                                ${getIcon('search')}
                                <input type="text" id="jeSearchInput" class="form-control" placeholder="ابحث بالرقم أو البيان أو المرجع..." value="${escapeHtml(state.search)}">
                            </div>
                            <select id="jeSourceFilter" class="form-control" style="width:auto">
                                <option value="">كل المصادر</option>
                                ${Object.entries(SOURCE_LABELS).map(([k, v]) => `<option value="${k}" ${state.sourceFilter === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                            </select>
                            <input type="date" id="jeFromDate" class="form-control" style="width:auto" value="${escapeHtml(state.fromDate)}" title="من تاريخ">
                            <input type="date" id="jeToDate" class="form-control" style="width:auto" value="${escapeHtml(state.toDate)}" title="إلى تاريخ">
                        </div>
                    </div>
                    <div id="jeTableWrap"></div>
                </div>
            </div>
        `;

        function draw() {
            const q = state.search.trim().toLowerCase();
            let rows = [...db.journalEntries];
            if (state.sourceFilter) rows = rows.filter((e) => e.sourceType === state.sourceFilter);
            if (state.fromDate) rows = rows.filter((e) => e.date >= state.fromDate);
            if (state.toDate) rows = rows.filter((e) => e.date <= state.toDate);
            if (q) {
                rows = rows.filter((e) =>
                    (e.number || '').toLowerCase().includes(q) ||
                    (e.description || '').toLowerCase().includes(q) ||
                    (e.reference || '').toLowerCase().includes(q)
                );
            }
            rows = UI.sortRows(rows, state.sort);

            UI.renderDataTable(container.querySelector('#jeTableWrap'), {
                rows,
                sortState: state.sort,
                page: state.page,
                emptyTitle: 'لا توجد قيود يومية مسجلة',
                emptyText: 'ابدأ بإضافة قيد يومي يدوي أو إصدار فاتورة لإنشاء القيود تلقائياً.',
                columns: [
                    { label: 'رقم القيد', sortKey: 'number', render: (r) => `<span class="num fw-bold">${escapeHtml(r.number)}</span>` },
                    { label: 'التاريخ', sortKey: 'date', render: (r) => `<span class="num">${escapeHtml(r.date)}</span>` },
                    { label: 'المصدر', sortKey: 'sourceType', render: (r) => { const m = SOURCE_LABELS[r.sourceType] || { label: r.sourceType, badge: 'badge-slate' }; return `<span class="badge ${m.badge}">${m.label}</span>`; } },
                    { label: 'البيان', render: (r) => `<div>${escapeHtml(r.description)}</div>${r.reference ? `<div class="small text-muted num">مرجع: ${escapeHtml(r.reference)}</div>` : ''}` },
                    { label: 'إجمالي المدين', sortKey: 'totalDebit', render: (r) => `<span class="num fw-semibold">${formatMoney(r.totalDebit)}</span>` },
                    { label: 'إجمالي الدائن', sortKey: 'totalCredit', render: (r) => `<span class="num fw-semibold">${formatMoney(r.totalCredit)}</span>` },
                    {
                        label: 'إجراءات',
                        render: (r) => `
                            <div class="row-actions">
                                <button type="button" class="btn btn-secondary btn-xs" data-act="view" data-id="${r.id}">${getIcon('eye')}</button>
                                <button type="button" class="btn btn-ghost btn-xs" data-act="print" data-id="${r.id}">${getIcon('print')}</button>
                                ${r.sourceType === 'manual' ? `<button type="button" class="btn btn-ghost btn-xs" data-act="edit" data-id="${r.id}">${getIcon('edit')}</button>` : ''}
                                ${r.sourceType === 'manual' ? `<button type="button" class="btn btn-outline-danger btn-xs" data-act="delete" data-id="${r.id}">${getIcon('trash')}</button>` : ''}
                            </div>
                        `
                    }
                ],
                onSort: (key) => {
                    state.sort = { key, dir: state.sort.key === key && state.sort.dir === 'asc' ? 'desc' : 'asc' };
                    draw();
                },
                onPageChange: (p) => { state.page = p; draw(); }
            });

            container.querySelectorAll('[data-act]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const id = btn.dataset.id;
                    const act = btn.dataset.act;
                    if (act === 'view') openViewModal(id);
                    else if (act === 'print') printEntry(id);
                    else if (act === 'edit') openJournalModal(id, () => render(container));
                    else if (act === 'delete') deleteManualEntry(id, () => render(container));
                });
            });
        }

        draw();

        container.querySelector('#addJeBtn').addEventListener('click', () => openJournalModal(null, () => render(container)));
        container.querySelector('#jeSearchInput').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; draw(); });
        container.querySelector('#jeSourceFilter').addEventListener('change', (e) => { state.sourceFilter = e.target.value; state.page = 1; draw(); });
        container.querySelector('#jeFromDate').addEventListener('change', (e) => { state.fromDate = e.target.value; state.page = 1; draw(); });
        container.querySelector('#jeToDate').addEventListener('change', (e) => { state.toDate = e.target.value; state.page = 1; draw(); });
        container.querySelector('#exportJeCsvBtn').addEventListener('click', () => {
            const rows = [];
            for (const je of db.journalEntries) {
                for (const l of je.lines) {
                    const acc = Accounting.getAccountById(l.accountId);
                    rows.push([je.number, je.date, je.description, acc ? `${acc.code} - ${acc.name}` : '', l.debit, l.credit, l.note || '']);
                }
            }
            Utils.exportToCsv(`journal_${getTodayIso()}.csv`, ['رقم القيد', 'التاريخ', 'البيان', 'الحساب', 'مدين', 'دائن', 'ملاحظة السطر'], rows);
            UI.showToast('تم تصدير القيود اليومية.', 'success');
        });
    }

    // نافذة إضافة أو تعديل قيد يومي يدوي مع التحقق اللحظي من التوازن
    function openJournalModal(entryId = null, onSaved = null) {
        const db = Storage.getDb();
        const existing = entryId ? db.journalEntries.find((e) => e.id === entryId) : null;
        const postable = Accounting.getPostableAccounts();
        let lines = existing
            ? existing.lines.map((l) => ({ ...l }))
            : [
                { accountId: '', debit: 0, credit: 0, note: '' },
                { accountId: '', debit: 0, credit: 0, note: '' }
            ];

        UI.openModal({
            title: existing ? `تعديل القيد اليومي (${existing.number})` : 'إنشاء قيد يومي جديد',
            size: 'lg',
            bodyHtml: `
                <div class="form-grid-3 mb-3">
                    <div class="form-group">
                        <label class="form-label">رقم القيد</label>
                        <input type="text" class="form-control num" readonly value="${escapeHtml(existing ? existing.number : 'توليد تلقائي')}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">التاريخ<span class="req">*</span></label>
                        <input type="date" id="jeDate" class="form-control" required value="${existing ? existing.date : getTodayIso()}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">مرجع خارجي</label>
                        <input type="text" id="jeRef" class="form-control" value="${escapeHtml(existing ? existing.reference : '')}" placeholder="اختياري">
                    </div>
                    <div class="form-group span-3">
                        <label class="form-label">وصف / بيان القيد<span class="req">*</span></label>
                        <input type="text" id="jeDesc" class="form-control" required value="${escapeHtml(existing ? existing.description : '')}" placeholder="أدخل وصفاً واضحاً للعملية المحاسبية">
                    </div>
                </div>

                <div class="flex items-center justify-between mb-2">
                    <strong class="small">أطراف القيد المحاسبي (المدين والدائن)</strong>
                    <button type="button" class="btn btn-secondary btn-xs" id="addJeLineBtn">${getIcon('plus')}<span>إضافة سطر</span></button>
                </div>
                <div class="lines-table-wrap mb-3">
                    <table class="lines-table">
                        <thead>
                            <tr>
                                <th style="width:40%">الحساب</th>
                                <th style="width:17%">مدين</th>
                                <th style="width:17%">دائن</th>
                                <th style="width:21%">ملاحظة السطر</th>
                                <th style="width:5%"></th>
                            </tr>
                        </thead>
                        <tbody id="jeLinesBody"></tbody>
                    </table>
                </div>

                <div id="jeBalanceAlert" class="totals-panel">
                    <div class="totals-row"><span>إجمالي المدين:</span><strong id="jeTotDebit" class="num">0.00</strong></div>
                    <div class="totals-row"><span>إجمالي الدائن:</span><strong id="jeTotCredit" class="num">0.00</strong></div>
                    <div class="totals-row grand"><span>الفرق / حالة التوازن:</span><strong id="jeDiffStatus" class="num">0.00</strong></div>
                </div>
            `,
            footerHtml: `
                <button type="button" class="btn btn-primary" id="saveJeBtn">حفظ وترحيل القيد</button>
                <button type="button" class="btn btn-secondary" id="cancelJeBtn">إلغاء</button>
            `,
            onOpen: (dialog) => {
                const body = dialog.querySelector('#jeLinesBody');
                const saveBtn = dialog.querySelector('#saveJeBtn');

                function updateBalanceDisplay() {
                    const totD = round2(lines.reduce((s, l) => s + (Number(l.debit) || 0), 0));
                    const totC = round2(lines.reduce((s, l) => s + (Number(l.credit) || 0), 0));
                    const diff = round2(Math.abs(totD - totC));
                    dialog.querySelector('#jeTotDebit').textContent = formatMoney(totD);
                    dialog.querySelector('#jeTotCredit').textContent = formatMoney(totC);
                    const statusEl = dialog.querySelector('#jeDiffStatus');
                    const balanced = totD > 0 && diff < 0.005;
                    statusEl.textContent = balanced ? 'متوازن ✓' : `فرق: ${formatMoney(diff)}`;
                    statusEl.className = `num ${balanced ? 'text-success' : 'text-danger'}`;
                    saveBtn.disabled = !balanced;
                }

                function drawLines() {
                    body.innerHTML = lines.map((l, idx) => `
                        <tr data-idx="${idx}">
                            <td><select class="form-control je-acc">${UI.buildAccountOptionsHtml(postable, l.accountId)}</select></td>
                            <td><input type="number" step="0.01" min="0" class="form-control je-debit num" value="${l.debit || ''}" placeholder="0.00"></td>
                            <td><input type="number" step="0.01" min="0" class="form-control je-credit num" value="${l.credit || ''}" placeholder="0.00"></td>
                            <td><input type="text" class="form-control je-note" value="${escapeHtml(l.note || '')}" placeholder="بيان اختياري"></td>
                            <td><button type="button" class="btn btn-outline-danger btn-xs je-del" ${lines.length <= 2 ? 'disabled' : ''}>×</button></td>
                        </tr>
                    `).join('');

                    body.querySelectorAll('tr').forEach((tr) => {
                        const idx = Number(tr.dataset.idx);
                        tr.querySelector('.je-acc').addEventListener('change', (e) => { lines[idx].accountId = e.target.value; });
                        tr.querySelector('.je-debit').addEventListener('input', (e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            lines[idx].debit = val;
                            if (val > 0) {
                                lines[idx].credit = 0;
                                tr.querySelector('.je-credit').value = '';
                            }
                            updateBalanceDisplay();
                        });
                        tr.querySelector('.je-credit').addEventListener('input', (e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            lines[idx].credit = val;
                            if (val > 0) {
                                lines[idx].debit = 0;
                                tr.querySelector('.je-debit').value = '';
                            }
                            updateBalanceDisplay();
                        });
                        tr.querySelector('.je-note').addEventListener('input', (e) => { lines[idx].note = e.target.value; });
                        tr.querySelector('.je-del').addEventListener('click', () => {
                            if (lines.length <= 2) return;
                            lines.splice(idx, 1);
                            drawLines();
                            updateBalanceDisplay();
                        });
                    });
                }

                drawLines();
                updateBalanceDisplay();

                dialog.querySelector('#addJeLineBtn').addEventListener('click', () => {
                    lines.push({ accountId: '', debit: 0, credit: 0, note: '' });
                    drawLines();
                });
                dialog.querySelector('#cancelJeBtn').addEventListener('click', UI.closeModal);
                saveBtn.addEventListener('click', (e) => {
                    Utils.lockSubmit(e.currentTarget, () => {
                        const date = dialog.querySelector('#jeDate').value || getTodayIso();
                        const description = dialog.querySelector('#jeDesc').value.trim();
                        const reference = dialog.querySelector('#jeRef').value.trim();
                        if (!description) return UI.showToast('يرجى إدخال وصف القيد.', 'error');

                        const res = existing
                            ? Accounting.updateJournalEntry(existing.id, { date, description, reference, lines })
                            : Accounting.createJournalEntry({ date, description, reference, lines, sourceType: 'manual' });

                        if (!res.ok) return UI.showToast(res.error, 'error');
                        if (!existing) {
                            Storage.logActivity('add', 'القيود اليومية', `إضافة قيد يومي رقم ${res.entry.number}: ${description}`);
                            Storage.saveDatabase();
                        }
                        UI.refreshShellChrome();
                        UI.closeModal();
                        UI.showToast('تم حفظ وترحيل القيد المتوازن بنجاح.', 'success');
                        if (typeof onSaved === 'function') onSaved(res.entry);
                    });
                });
            }
        });
    }

    // عرض تفاصيل قيد يومي في نافذة منبثقة
    function openViewModal(entryId) {
        const je = Storage.getDb().journalEntries.find((e) => e.id === entryId);
        if (!je) return;
        const rowsHtml = je.lines.map((l) => {
            const acc = Accounting.getAccountById(l.accountId);
            return `<tr>
                <td><span class="num text-muted">${acc ? escapeHtml(acc.code) : ''}</span> ${acc ? escapeHtml(acc.name) : 'حساب محذوف'}</td>
                <td>${escapeHtml(l.note || '—')}</td>
                <td class="num">${l.debit > 0 ? formatMoney(l.debit) : '—'}</td>
                <td class="num">${l.credit > 0 ? formatMoney(l.credit) : '—'}</td>
            </tr>`;
        }).join('');

        UI.openModal({
            title: `تفاصيل القيد اليومي ${je.number}`,
            size: 'lg',
            bodyHtml: `
                <div class="grid grid-3 mb-3">
                    <div class="totals-panel"><span class="small text-muted">التاريخ</span><strong class="num">${escapeHtml(je.date)}</strong></div>
                    <div class="totals-panel"><span class="small text-muted">المصدر</span><strong>${(SOURCE_LABELS[je.sourceType] || {}).label || je.sourceType}</strong></div>
                    <div class="totals-panel"><span class="small text-muted">المرجع</span><strong class="num">${escapeHtml(je.reference || '—')}</strong></div>
                </div>
                <div class="mb-3"><strong>البيان:</strong> ${escapeHtml(je.description)}</div>
                <div class="table-wrap">
                    <table class="data-table">
                        <thead><tr><th>الحساب</th><th>ملاحظة</th><th>مدين</th><th>دائن</th></tr></thead>
                        <tbody>${rowsHtml}</tbody>
                        <tfoot>
                            <tr><td colspan="2">الإجمالي</td><td class="num">${formatMoney(je.totalDebit)}</td><td class="num">${formatMoney(je.totalCredit)}</td></tr>
                        </tfoot>
                    </table>
                </div>
            `,
            footerHtml: `
                <button type="button" class="btn btn-primary" id="printJeViewBtn">${getIcon('print')}<span>طباعة القيد</span></button>
                <button type="button" class="btn btn-secondary" id="closeJeViewBtn">إغلاق</button>
            `,
            onOpen: (dialog) => {
                dialog.querySelector('#closeJeViewBtn').addEventListener('click', UI.closeModal);
                dialog.querySelector('#printJeViewBtn').addEventListener('click', () => printEntry(entryId));
            }
        });
    }

    // طباعة القيد اليومي
    function printEntry(entryId) {
        const je = Storage.getDb().journalEntries.find((e) => e.id === entryId);
        if (!je) return;
        UI.printDocument({
            title: 'سند قيد يومي',
            docNumber: je.number,
            docDate: je.date,
            bodyHtml: `
                <div class="print-info-grid">
                    <div><strong>البيان:</strong> ${escapeHtml(je.description)}</div>
                    <div><strong>المرجع:</strong> ${escapeHtml(je.reference || '—')}</div>
                </div>
                <table class="print-table">
                    <thead><tr><th>رمز الحساب</th><th>اسم الحساب</th><th>ملاحظة</th><th>مدين</th><th>دائن</th></tr></thead>
                    <tbody>
                        ${je.lines.map((l) => {
                            const acc = Accounting.getAccountById(l.accountId);
                            return `<tr>
                                <td class="num">${acc ? escapeHtml(acc.code) : ''}</td>
                                <td>${acc ? escapeHtml(acc.name) : ''}</td>
                                <td>${escapeHtml(l.note || '—')}</td>
                                <td class="num">${l.debit > 0 ? formatMoney(l.debit) : '—'}</td>
                                <td class="num">${l.credit > 0 ? formatMoney(l.credit) : '—'}</td>
                            </tr>`;
                        }).join('')}
                        <tr><th colspan="3">الإجمالي</th><th class="num">${formatMoney(je.totalDebit)}</th><th class="num">${formatMoney(je.totalCredit)}</th></tr>
                    </tbody>
                </table>
            `
        });
    }

    // حذف قيد يدوي مع التأكيد
    function deleteManualEntry(entryId, onDeleted) {
        const je = Storage.getDb().journalEntries.find((e) => e.id === entryId);
        if (!je || je.sourceType !== 'manual') return;
        UI.confirmDialog({
            title: 'حذف قيد يومي',
            message: `هل أنت متأكد من حذف القيد رقم ${je.number}؟ سيؤثر ذلك مباشرة على الأرصدة والتقارير المالية.`,
            confirmText: 'نعم، احذف القيد',
            onConfirm: () => {
                Accounting.deleteJournalEntry(entryId);
                UI.refreshShellChrome();
                UI.showToast('تم حذف القيد اليومي بنجاح.', 'success');
                if (typeof onDeleted === 'function') onDeleted();
            }
        });
    }

    global.AccountingApp.Modules = global.AccountingApp.Modules || {};
    global.AccountingApp.Modules.Journal = { render, openJournalModal };
})(window);
