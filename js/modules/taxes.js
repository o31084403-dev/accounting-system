/* وحدة إدارة الضرائب: معدلات ضريبة القيمة المضافة، الالتزامات، التسوية، التقارير الضريبية */
(function (global) {
    'use strict';

    const { Utils, Storage, Accounting, UI } = global.AccountingApp;
    const { escapeHtml, formatMoney, generateId, getTodayIso, getIcon, round2 } = Utils;

    let fromDate = '';
    let toDate = '';

    // عرض صفحة إدارة الضرائب
    function render(container) {
        const db = Storage.getDb();
        const settings = Storage.getSettings();
        const summary = Accounting.getTaxSummary(fromDate || null, toDate || null);

        container.innerHTML = `
            <div class="grid grid-4 mb-3">
                <div class="kpi-card accent-blue">
                    <div class="kpi-top"><span class="kpi-label">ضريبة المخرجات (المبيعات)</span><span class="kpi-icon">${getIcon('percent')}</span></div>
                    <div class="kpi-value num">${formatMoney(summary.currentOutputBalance)}</div>
                    <div class="kpi-meta">فواتير الفترة: ${formatMoney(summary.invoiceOutputVat)}</div>
                </div>
                <div class="kpi-card accent-green">
                    <div class="kpi-top"><span class="kpi-label">ضريبة المدخلات (المشتريات)</span><span class="kpi-icon">${getIcon('truck')}</span></div>
                    <div class="kpi-value num">${formatMoney(summary.currentInputBalance)}</div>
                    <div class="kpi-meta">قابلة للخصم: ${formatMoney(summary.invoiceInputVat)}</div>
                </div>
                <div class="kpi-card ${summary.netTaxLiability >= 0 ? 'accent-red' : 'accent-info'}">
                    <div class="kpi-top"><span class="kpi-label">${summary.netTaxLiability >= 0 ? 'صافي الالتزام الضريبي المستحق' : 'رصيد ضريبي دائن (مسترد)'}</span><span class="kpi-icon">${getIcon('wallet')}</span></div>
                    <div class="kpi-value num">${formatMoney(Math.abs(summary.netTaxLiability))}</div>
                </div>
                <div class="kpi-card accent-amber">
                    <div class="kpi-top"><span class="kpi-label">إجمالي الضرائب المسددة</span><span class="kpi-icon">${getIcon('cash')}</span></div>
                    <div class="kpi-value num">${formatMoney(summary.totalPaidSettlements)}</div>
                </div>
            </div>

            <div class="card mb-3">
                <div class="card-header">
                    <div>
                        <div class="card-title">التقرير الضريبي وتصفية الفترة</div>
                        <div class="card-subtitle">النظام الضريبي: ${settings.taxEnabled ? `مفعّل (النسبة الافتراضية ${settings.defaultTaxRate}%)` : 'معطّل حالياً'}</div>
                    </div>
                    <div class="toolbar-actions">
                        <input type="date" id="taxFrom" class="form-control" style="width:auto" value="${escapeHtml(fromDate)}">
                        <input type="date" id="taxTo" class="form-control" style="width:auto" value="${escapeHtml(toDate)}">
                        <button type="button" class="btn btn-secondary btn-sm" id="applyTaxFilter">تصفية</button>
                        <button type="button" class="btn btn-primary btn-sm" id="settleTaxBtn">تسجيل سداد / تسوية ضريبية</button>
                        <button type="button" class="btn btn-ghost btn-sm" id="printTaxBtn">${getIcon('print')}<span>طباعة التقرير</span></button>
                    </div>
                </div>
                <div class="card-body">
                    <div class="statement-line"><span>ضريبة القيمة المضافة المحصلة على المبيعات (صافي بعد المرتجعات)</span><strong class="num">${formatMoney(summary.invoiceOutputVat)}</strong></div>
                    <div class="statement-line"><span>ضريبة القيمة المضافة القابلة للخصم على المشتريات (صافي بعد المرتجعات)</span><strong class="num">${formatMoney(summary.invoiceInputVat)}</strong></div>
                    <div class="statement-line total"><span>صافي الضريبة المستحقة للفترة</span><strong class="num text-primary-color">${formatMoney(round2(summary.invoiceOutputVat - summary.invoiceInputVat))}</strong></div>
                </div>
            </div>

            <div class="grid grid-2">
                <div class="card">
                    <div class="card-header">
                        <div class="card-title">معدلات الضريبة المعرفة</div>
                        <button type="button" class="btn btn-primary btn-sm" id="addTaxRateBtn">${getIcon('plus')}<span>إضافة معدل</span></button>
                    </div>
                    <div class="card-body">
                        <div id="taxRatesWrap"></div>
                    </div>
                </div>

                <div class="card">
                    <div class="card-header"><div class="card-title">سجل تسويات وسداد الضرائب</div></div>
                    <div class="card-body"><div id="taxSettlementsWrap"></div></div>
                </div>
            </div>
        `;

        UI.renderDataTable(container.querySelector('#taxRatesWrap'), {
            rows: db.taxRates,
            emptyTitle: 'لا توجد معدلات ضريبية',
            emptyText: 'أضف معدل ضريبة لاستخدامه في الفواتير.',
            columns: [
                { label: 'اسم الضريبة', render: (r) => `<span class="fw-semibold">${escapeHtml(r.name)}</span>` },
                { label: 'النسبة', render: (r) => `<span class="badge badge-blue num">${r.rate}%</span>` },
                { label: 'الحالة', render: (r) => r.active ? '<span class="badge badge-green">نشط</span>' : '<span class="badge badge-slate">معطل</span>' },
                {
                    label: 'إجراء',
                    render: (r) => `<div class="row-actions">
                        <button type="button" class="btn btn-ghost btn-xs" data-edit-tax="${r.id}">${getIcon('edit')}</button>
                        ${db.taxRates.length > 1 ? `<button type="button" class="btn btn-outline-danger btn-xs" data-del-tax="${r.id}">${getIcon('trash')}</button>` : ''}
                    </div>`
                }
            ]
        });

        UI.renderDataTable(container.querySelector('#taxSettlementsWrap'), {
            rows: [...db.taxSettlements].sort((a, b) => b.date.localeCompare(a.date)),
            emptyTitle: 'لا توجد تسويات ضريبية مسجلة',
            emptyText: 'عند سداد الضريبة للهيئة الضريبية ستظهر هنا.',
            columns: [
                { label: 'الرقم', render: (r) => `<span class="num fw-bold">${escapeHtml(r.number)}</span>` },
                { label: 'التاريخ', render: (r) => `<span class="num">${escapeHtml(r.date)}</span>` },
                { label: 'الصافي المسدد', render: (r) => `<span class="num fw-bold text-success">${formatMoney(r.netAmount)}</span>` },
                { label: 'ملاحظات', render: (r) => escapeHtml(r.notes || '—') },
                { label: 'حذف', render: (r) => `<button type="button" class="btn btn-outline-danger btn-xs" data-del-settle="${r.id}">${getIcon('trash')}</button>` }
            ]
        });

        container.querySelector('#applyTaxFilter').addEventListener('click', () => {
            fromDate = container.querySelector('#taxFrom').value;
            toDate = container.querySelector('#taxTo').value;
            render(container);
        });
        container.querySelector('#addTaxRateBtn').addEventListener('click', () => openTaxRateModal(null, () => render(container)));
        container.querySelectorAll('[data-edit-tax]').forEach((b) => b.addEventListener('click', () => openTaxRateModal(b.dataset.editTax, () => render(container))));
        container.querySelectorAll('[data-del-tax]').forEach((b) => {
            b.addEventListener('click', () => {
                UI.confirmDialog({
                    title: 'حذف معدل ضريبي',
                    message: 'هل تريد حذف معدل الضريبة المحدد؟',
                    onConfirm: () => {
                        db.taxRates = db.taxRates.filter((t) => t.id !== b.dataset.delTax);
                        Storage.saveDatabase();
                        render(container);
                    }
                });
            });
        });

        container.querySelector('#settleTaxBtn').addEventListener('click', () => openSettlementModal(() => render(container)));
        container.querySelectorAll('[data-del-settle]').forEach((b) => {
            b.addEventListener('click', () => {
                const s = db.taxSettlements.find((x) => x.id === b.dataset.delSettle);
                if (!s) return;
                UI.confirmDialog({
                    title: 'حذف تسوية ضريبية',
                    message: `هل تريد حذف التسوية رقم ${s.number} وعكس قيدها المحاسبي؟`,
                    onConfirm: () => {
                        Accounting.removeJournalBySource('tax_settlement', s.id);
                        db.taxSettlements = db.taxSettlements.filter((x) => x.id !== s.id);
                        Storage.logActivity('delete', 'الضرائب', `حذف التسوية الضريبية رقم ${s.number}`);
                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        render(container);
                    }
                });
            });
        });

        container.querySelector('#printTaxBtn').addEventListener('click', () => {
            UI.printDocument({
                title: 'تقرير ضريبة القيمة المضافة',
                docDate: getTodayIso(),
                bodyHtml: `
                    <div class="print-info-grid">
                        <div><strong>الفترة:</strong> ${fromDate || 'من البداية'} إلى ${toDate || 'حتى تاريخه'}</div>
                        <div><strong>الرقم الضريبي للمنشأة:</strong> ${escapeHtml(settings.taxNumber || '—')}</div>
                    </div>
                    <table class="print-table">
                        <thead><tr><th>البند الضريبي</th><th>القيمة</th></tr></thead>
                        <tbody>
                            <tr><td>ضريبة المخرجات (المبيعات)</td><td class="num">${formatMoney(summary.invoiceOutputVat)}</td></tr>
                            <tr><td>ضريبة المدخلات (المشتريات)</td><td class="num">${formatMoney(summary.invoiceInputVat)}</td></tr>
                            <tr><td>الضرائب المسددة</td><td class="num">${formatMoney(summary.totalPaidSettlements)}</td></tr>
                            <tr><th>صافي الالتزام الضريبي القائم</th><th class="num">${formatMoney(summary.netTaxLiability)}</th></tr>
                        </tbody>
                    </table>
                `
            });
        });
    }

    // نافذة إضافة أو تعديل معدل ضريبة
    function openTaxRateModal(rateId, onSaved) {
        const db = Storage.getDb();
        const existing = rateId ? db.taxRates.find((t) => t.id === rateId) : null;
        UI.openModal({
            title: existing ? 'تعديل معدل ضريبة' : 'إضافة معدل ضريبة جديد',
            size: 'sm',
            bodyHtml: `
                <form id="taxRateForm" class="form-grid">
                    <div class="form-group span-2">
                        <label class="form-label">الاسم<span class="req">*</span></label>
                        <input type="text" name="name" class="form-control" required value="${escapeHtml(existing ? existing.name : '')}" placeholder="مثال: ضريبة القيمة المضافة 15%">
                    </div>
                    <div class="form-group">
                        <label class="form-label">النسبة (%)<span class="req">*</span></label>
                        <input type="number" step="0.01" min="0" max="100" name="rate" class="form-control num" required value="${existing ? existing.rate : 15}">
                    </div>
                    <div class="form-group flex items-center" style="justify-content:center">
                        <label class="checkbox-row">
                            <input type="checkbox" name="active" ${!existing || existing.active ? 'checked' : ''}>
                            <span>معدل نشط</span>
                        </label>
                    </div>
                </form>
            `,
            footerHtml: `<button type="button" class="btn btn-primary" id="saveTaxRateBtn">حفظ</button><button type="button" class="btn btn-secondary" id="cancelTaxRateBtn">إلغاء</button>`,
            onOpen: (dialog) => {
                dialog.querySelector('#cancelTaxRateBtn').addEventListener('click', UI.closeModal);
                dialog.querySelector('#saveTaxRateBtn').addEventListener('click', () => {
                    const form = dialog.querySelector('#taxRateForm');
                    if (!form.reportValidity()) return;
                    const fd = new FormData(form);
                    const name = (fd.get('name') || '').trim();
                    const rate = round2(Math.min(100, Math.max(0, Number(fd.get('rate')) || 0)));
                    const active = form.querySelector('[name="active"]').checked;
                    if (existing) {
                        Object.assign(existing, { name, rate, active });
                        Storage.logActivity('update', 'الضرائب', `تعديل معدل الضريبة: ${name} (${rate}%)`);
                    } else {
                        db.taxRates.push({ id: generateId('tax'), name, rate, active, isDefault: false });
                        Storage.logActivity('add', 'الضرائب', `إضافة معدل ضريبي جديد: ${name} (${rate}%)`);
                    }
                    Storage.saveDatabase();
                    UI.closeModal();
                    if (typeof onSaved === 'function') onSaved();
                });
            }
        });
    }

    // نافذة تسجيل تسوية وسداد ضريبة القيمة المضافة
    function openSettlementModal(onSaved) {
        const db = Storage.getDb();
        const summary = Accounting.getTaxSummary();
        const outBal = round2(Math.max(0, summary.currentOutputBalance));
        const inBal = round2(Math.max(0, summary.currentInputBalance));
        const net = round2(outBal - inBal);
        if (outBal === 0 && inBal === 0) {
            return UI.showToast('لا توجد أرصدة ضريبية قائمة للتسوية حالياً.', 'info');
        }
        const cashAccounts = Accounting.getCashAndBankAccounts();

        UI.openModal({
            title: 'تسوية وسداد ضريبة القيمة المضافة',
            size: 'sm',
            bodyHtml: `
                <div class="totals-panel mb-3">
                    <div class="totals-row"><span>إقفال ضريبة المخرجات:</span><strong class="num">${formatMoney(outBal)}</strong></div>
                    <div class="totals-row"><span>إقفال ضريبة المدخلات:</span><strong class="num">${formatMoney(inBal)}</strong></div>
                    <div class="totals-row grand"><span>${net >= 0 ? 'الصافي المطلوب سداده:' : 'الصافي المسترد:'}</span><strong class="num text-primary-color">${formatMoney(Math.abs(net))}</strong></div>
                </div>
                <div class="form-grid">
                    <div class="form-group span-2">
                        <label class="form-label">الحساب البنكي / الخزينة<span class="req">*</span></label>
                        <select id="settleCashAcc" class="form-control">${UI.buildAccountOptionsHtml(cashAccounts, cashAccounts[0] ? cashAccounts[0].id : '', '')}</select>
                    </div>
                    <div class="form-group span-2">
                        <label class="form-label">تاريخ التسوية<span class="req">*</span></label>
                        <input type="date" id="settleDate" class="form-control" value="${getTodayIso()}">
                    </div>
                    <div class="form-group span-2">
                        <label class="form-label">ملاحظات</label>
                        <input type="text" id="settleNotes" class="form-control" placeholder="مثال: إقرار ضريبي الربع الأول">
                    </div>
                </div>
            `,
            footerHtml: `<button type="button" class="btn btn-primary" id="saveSettleBtn">اعتماد التسوية وترحيل القيد</button><button type="button" class="btn btn-secondary" id="cancelSettleBtn">إلغاء</button>`,
            onOpen: (dialog) => {
                dialog.querySelector('#cancelSettleBtn').addEventListener('click', UI.closeModal);
                dialog.querySelector('#saveSettleBtn').addEventListener('click', (e) => {
                    Utils.lockSubmit(e.currentTarget, () => {
                        const cashId = dialog.querySelector('#settleCashAcc').value;
                        const date = dialog.querySelector('#settleDate').value || getTodayIso();
                        const notes = dialog.querySelector('#settleNotes').value.trim() || 'تسوية ضريبة القيمة المضافة';

                        const vatOut = Accounting.getAccountByKey('vat_output');
                        const vatIn = Accounting.getAccountByKey('vat_input');
                        const lines = [];
                        if (outBal > 0) lines.push({ accountId: vatOut.id, debit: outBal, credit: 0, note: notes });
                        if (inBal > 0) lines.push({ accountId: vatIn.id, debit: 0, credit: inBal, note: notes });
                        if (net > 0) lines.push({ accountId: cashId, debit: 0, credit: net, note: notes });
                        else if (net < 0) lines.push({ accountId: cashId, debit: Math.abs(net), credit: 0, note: notes });

                        const settlement = {
                            id: generateId('txs'),
                            number: Storage.getNextNumber('taxSettlement', 'TAX-'),
                            date,
                            outputClosed: outBal,
                            inputClosed: inBal,
                            netAmount: net,
                            cashAccountId: cashId,
                            notes,
                            createdAt: new Date().toISOString()
                        };
                        const res = Accounting.createJournalEntry({
                            date, description: `تسوية ضريبية ${settlement.number}: ${notes}`, reference: settlement.number,
                            lines, sourceType: 'tax_settlement', sourceId: settlement.id, skipSave: true
                        });
                        if (!res.ok) return UI.showToast(res.error, 'error');
                        db.taxSettlements.push(settlement);
                        Storage.logActivity('add', 'الضرائب', `تسجيل تسوية ضريبية رقم ${settlement.number}`);
                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        UI.closeModal();
                        UI.showToast('تم ترحيل التسوية الضريبية بنجاح.', 'success');
                        if (typeof onSaved === 'function') onSaved();
                    });
                });
            }
        });
    }

    global.AccountingApp.Modules = global.AccountingApp.Modules || {};
    global.AccountingApp.Modules.Taxes = { render };
})(window);
