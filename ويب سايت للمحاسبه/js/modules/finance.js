/* وحدة الإدارة المالية: الخزينة والبنوك والسندات والتحويلات والأصول الثابتة والإهلاك وحقوق الملكية */
(function (global) {
    'use strict';

    const { Utils, Storage, Accounting, UI } = global.AccountingApp;
    const { escapeHtml, formatMoney, generateId, getTodayIso, getIcon, round2 } = Utils;

    let financeTab = 'accounts';

    // عرض صفحة الخزينة والبنوك والسندات وحقوق الملكية
    function renderFinance(container) {
        const cashAccounts = Accounting.getCashAndBankAccounts();
        const totalCash = round2(cashAccounts.filter((a) => a.subtype === 'cash').reduce((s, a) => s + Accounting.getAccountBalance(a.id), 0));
        const totalBank = round2(cashAccounts.filter((a) => a.subtype === 'bank').reduce((s, a) => s + Accounting.getAccountBalance(a.id), 0));
        const totalAll = round2(totalCash + totalBank);

        container.innerHTML = `
            <div class="grid grid-3 mb-3">
                <div class="kpi-card accent-green">
                    <div class="kpi-top"><span class="kpi-label">إجمالي النقدية بالخزائن</span><span class="kpi-icon">${getIcon('cash')}</span></div>
                    <div class="kpi-value num">${formatMoney(totalCash)}</div>
                </div>
                <div class="kpi-card accent-blue">
                    <div class="kpi-top"><span class="kpi-label">إجمالي الأرصدة البنكية</span><span class="kpi-icon">${getIcon('building')}</span></div>
                    <div class="kpi-value num">${formatMoney(totalBank)}</div>
                </div>
                <div class="kpi-card accent-info">
                    <div class="kpi-top"><span class="kpi-label">إجمالي السيولة المتاحة</span><span class="kpi-icon">${getIcon('wallet')}</span></div>
                    <div class="kpi-value num">${formatMoney(totalAll)}</div>
                </div>
            </div>

            <div class="tabs">
                <button type="button" class="tab-btn ${financeTab === 'accounts' ? 'active' : ''}" data-ftab="accounts">الخزينة والبنوك</button>
                <button type="button" class="tab-btn ${financeTab === 'vouchers' ? 'active' : ''}" data-ftab="vouchers">سندات القبض والصرف</button>
                <button type="button" class="tab-btn ${financeTab === 'transfers' ? 'active' : ''}" data-ftab="transfers">التحويلات المالية</button>
                <button type="button" class="tab-btn ${financeTab === 'rev_exp' ? 'active' : ''}" data-ftab="rev_exp">الإيرادات والمصروفات</button>
                <button type="button" class="tab-btn ${financeTab === 'equity' ? 'active' : ''}" data-ftab="equity">رأس المال وحقوق الملكية</button>
            </div>
            <div id="financeTabBody"></div>
        `;

        container.querySelectorAll('[data-ftab]').forEach((b) => {
            b.addEventListener('click', () => { financeTab = b.dataset.ftab; renderFinance(container); });
        });

        const body = container.querySelector('#financeTabBody');
        if (financeTab === 'accounts') renderCashBankTab(body, container);
        else if (financeTab === 'vouchers') renderVouchersTab(body, container);
        else if (financeTab === 'transfers') renderTransfersTab(body, container);
        else if (financeTab === 'rev_exp') renderRevExpTab(body, container);
        else renderEquityTab(body, container);
    }

    // تبويب الخزينة والبنوك
    function renderCashBankTab(body, root) {
        const cashAccounts = Accounting.getCashAndBankAccounts();
        body.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <div class="card-title">حسابات الخزينة والبنوك</div>
                    <div class="toolbar-actions">
                        <button type="button" class="btn btn-secondary btn-sm" id="addCashAccBtn">${getIcon('plus')}<span>إضافة خزينة</span></button>
                        <button type="button" class="btn btn-primary btn-sm" id="addBankAccBtn">${getIcon('plus')}<span>إضافة حساب بنكي</span></button>
                    </div>
                </div>
                <div class="card-body">
                    <div class="grid grid-3">
                        ${cashAccounts.map((acc) => {
                            const bal = Accounting.getAccountBalance(acc.id);
                            return `<div class="kpi-card ${acc.subtype === 'cash' ? 'accent-green' : 'accent-blue'}">
                                <div class="kpi-top">
                                    <span class="badge ${acc.subtype === 'cash' ? 'badge-green' : 'badge-blue'}">${acc.subtype === 'cash' ? 'خزينة نقدية' : 'حساب بنكي'}</span>
                                    <span class="num small text-muted">${escapeHtml(acc.code)}</span>
                                </div>
                                <div class="fw-bold">${escapeHtml(acc.name)}</div>
                                <div class="kpi-value num">${formatMoney(bal)}</div>
                                <div class="row-actions">
                                    <button type="button" class="btn btn-secondary btn-xs" data-led="${acc.id}">كشف الحركة</button>
                                </div>
                            </div>`;
                        }).join('')}
                    </div>
                </div>
            </div>
        `;
        body.querySelector('#addCashAccBtn').addEventListener('click', () => {
            global.AccountingApp.Modules.Accounts.openAccountModal(null, { type: 'asset', parentId: 'acc_1100', subtype: 'cash' }, () => renderFinance(root));
        });
        body.querySelector('#addBankAccBtn').addEventListener('click', () => {
            global.AccountingApp.Modules.Accounts.openAccountModal(null, { type: 'asset', parentId: 'acc_1100', subtype: 'bank' }, () => renderFinance(root));
        });
        body.querySelectorAll('[data-led]').forEach((b) => {
            b.addEventListener('click', () => global.AccountingApp.Modules.Reports.openLedgerForAccount(b.dataset.led));
        });
    }

    // تبويب سندات القبض والصرف
    function renderVouchersTab(body, root) {
        const db = Storage.getDb();
        const rows = [...db.vouchers].sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')));
        body.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <div class="card-title">سندات القبض والصرف</div>
                    <div class="toolbar-actions">
                        <button type="button" class="btn btn-success btn-sm" id="newReceiptBtn">${getIcon('plus')}<span>سند قبض</span></button>
                        <button type="button" class="btn btn-primary btn-sm" id="newPaymentBtn">${getIcon('plus')}<span>سند صرف</span></button>
                    </div>
                </div>
                <div class="card-body"><div id="vouchersTableWrap"></div></div>
            </div>
        `;
        UI.renderDataTable(body.querySelector('#vouchersTableWrap'), {
            rows,
            emptyTitle: 'لا توجد سندات مسجلة',
            emptyText: 'سجل سندات القبض لتحصيل الديون والإيرادات، وسندات الصرف للموردين والمصروفات.',
            columns: [
                { label: 'رقم السند', render: (r) => `<span class="num fw-bold">${escapeHtml(r.number)}</span>` },
                { label: 'النوع', render: (r) => r.type === 'receipt' ? '<span class="badge badge-green">سند قبض</span>' : '<span class="badge badge-red">سند صرف</span>' },
                { label: 'التاريخ', render: (r) => `<span class="num">${escapeHtml(r.date)}</span>` },
                { label: 'الحساب المقابل / الطرف', render: (r) => escapeHtml(r.counterpartyLabel || '—') },
                { label: 'البيان', render: (r) => escapeHtml(r.description || '—') },
                { label: 'المبلغ', render: (r) => `<span class="num fw-bold">${formatMoney(r.amount)}</span>` },
                {
                    label: 'إجراءات',
                    render: (r) => `
                        <div class="row-actions">
                            <button type="button" class="btn btn-ghost btn-xs" data-print-v="${r.id}">${getIcon('print')}</button>
                            <button type="button" class="btn btn-outline-danger btn-xs" data-del-v="${r.id}">${getIcon('trash')}</button>
                        </div>
                    `
                }
            ]
        });

        body.querySelector('#newReceiptBtn').addEventListener('click', () => openVoucherModal('receipt', { onSaved: () => renderFinance(root) }));
        body.querySelector('#newPaymentBtn').addEventListener('click', () => openVoucherModal('payment', { onSaved: () => renderFinance(root) }));
        body.querySelectorAll('[data-print-v]').forEach((b) => b.addEventListener('click', () => printVoucher(b.dataset.printV)));
        body.querySelectorAll('[data-del-v]').forEach((b) => {
            b.addEventListener('click', () => {
                const v = db.vouchers.find((x) => x.id === b.dataset.delV);
                if (!v) return;
                UI.confirmDialog({
                    title: 'حذف السند',
                    message: `هل تريد حذف السند رقم ${v.number} وعكس قيده المحاسبي تلقائياً؟`,
                    onConfirm: () => {
                        Accounting.removeJournalBySource('voucher', v.id);
                        db.vouchers = db.vouchers.filter((x) => x.id !== v.id);
                        Storage.logActivity('delete', 'السندات', `حذف السند رقم ${v.number}`);
                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        renderFinance(root);
                    }
                });
            });
        });
    }

    // نافذة إنشاء سند قبض أو صرف مرتبط بالقيد اليومي
    function openVoucherModal(type = 'receipt', options = {}) {
        const db = Storage.getDb();
        const isReceipt = type === 'receipt';
        const cashAccounts = Accounting.getCashAndBankAccounts();
        const otherAccounts = Accounting.getPostableAccounts().filter((a) => !['receivables', 'payables', 'cash', 'bank_main'].includes(a.systemKey) && a.subtype !== 'cash' && a.subtype !== 'bank');
        const presetPartyType = options.presetPartyType || '';
        const presetPartyId = options.presetPartyId || '';
        const initMode = options.presetMode || (presetPartyType ? 'party' : 'party');

        UI.openModal({
            title: isReceipt ? 'إصدار سند قبض جديد' : 'إصدار سند صرف جديد',
            bodyHtml: `
                <form id="voucherForm" class="form-grid">
                    <div class="form-group">
                        <label class="form-label">التاريخ<span class="req">*</span></label>
                        <input type="date" id="vDate" class="form-control" required value="${getTodayIso()}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">المبلغ<span class="req">*</span></label>
                        <input type="number" step="0.01" min="0.01" id="vAmount" class="form-control num" required placeholder="0.00">
                    </div>
                    <div class="form-group">
                        <label class="form-label">${isReceipt ? 'الخزينة / البنك المستلم' : 'الخزينة / البنك الدافع'}<span class="req">*</span></label>
                        <select id="vCashAcc" class="form-control" required>
                            ${UI.buildAccountOptionsHtml(cashAccounts, cashAccounts[0] ? cashAccounts[0].id : '', '')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">تصنيف الطرف المقابل<span class="req">*</span></label>
                        <select id="vMode" class="form-control">
                            <option value="party" ${initMode === 'party' ? 'selected' : ''}>${isReceipt ? 'تحصيل من عميل' : 'سداد لمورد'}</option>
                            <option value="account" ${initMode === 'account' ? 'selected' : ''}>${isReceipt ? 'إيراد آخر / حساب محاسبي' : 'مصروف / حساب محاسبي'}</option>
                        </select>
                    </div>
                    <div class="form-group span-2" id="vPartyWrap">
                        <label class="form-label">${isReceipt ? 'العميل' : 'المورد'}<span class="req">*</span></label>
                        <select id="vPartyId" class="form-control">
                            <option value="">-- اختر ${isReceipt ? 'العميل' : 'المورد'} --</option>
                            ${(isReceipt ? db.customers : db.suppliers).map((p) => {
                                const bal = isReceipt ? Accounting.getCustomerBalance(p.id) : Accounting.getSupplierBalance(p.id);
                                return `<option value="${p.id}" ${presetPartyId === p.id ? 'selected' : ''}>${escapeHtml(p.name)} (الرصيد: ${formatMoney(bal)})</option>`;
                            }).join('')}
                        </select>
                    </div>
                    <div class="form-group span-2 hidden" id="vAccountWrap">
                        <label class="form-label">الحساب المحاسبي<span class="req">*</span></label>
                        <select id="vTargetAcc" class="form-control">
                            ${UI.buildAccountOptionsHtml(otherAccounts, (Accounting.getAccountByKey(isReceipt ? 'other_revenue' : 'other_expense') || {}).id || '')}
                        </select>
                    </div>
                    <div class="form-group span-2">
                        <label class="form-label">البيان<span class="req">*</span></label>
                        <input type="text" id="vDesc" class="form-control" required placeholder="${isReceipt ? 'مثال: تحصيل دفعة من حساب العميل' : 'مثال: سداد فاتورة إيجار / دفعة مورد'}">
                    </div>
                </form>
            `,
            footerHtml: `
                <button type="button" class="btn btn-primary" id="saveVoucherBtn">حفظ وترحيل السند</button>
                <button type="button" class="btn btn-secondary" id="cancelVoucherBtn">إلغاء</button>
            `,
            onOpen: (dialog) => {
                const modeSel = dialog.querySelector('#vMode');
                const partyWrap = dialog.querySelector('#vPartyWrap');
                const accWrap = dialog.querySelector('#vAccountWrap');
                const toggle = () => {
                    const isParty = modeSel.value === 'party';
                    partyWrap.classList.toggle('hidden', !isParty);
                    accWrap.classList.toggle('hidden', isParty);
                };
                toggle();
                modeSel.addEventListener('change', toggle);
                dialog.querySelector('#cancelVoucherBtn').addEventListener('click', UI.closeModal);

                dialog.querySelector('#saveVoucherBtn').addEventListener('click', (e) => {
                    Utils.lockSubmit(e.currentTarget, () => {
                        const date = dialog.querySelector('#vDate').value || getTodayIso();
                        const amount = round2(Number(dialog.querySelector('#vAmount').value) || 0);
                        const cashAccountId = dialog.querySelector('#vCashAcc').value;
                        const description = dialog.querySelector('#vDesc').value.trim();
                        if (amount <= 0) return UI.showToast('يرجى إدخال مبلغ صحيح أكبر من صفر.', 'error');
                        if (!description) return UI.showToast('يرجى إدخال البيان.', 'error');

                        let partyType = null;
                        let partyId = null;
                        let targetAccountId = null;
                        let counterpartyLabel = '';

                        if (modeSel.value === 'party') {
                            partyType = isReceipt ? 'customer' : 'supplier';
                            partyId = dialog.querySelector('#vPartyId').value;
                            if (!partyId) return UI.showToast(`يرجى اختيار ${isReceipt ? 'العميل' : 'المورد'}.`, 'error');
                            const list = isReceipt ? db.customers : db.suppliers;
                            const party = list.find((p) => p.id === partyId);
                            counterpartyLabel = party ? party.name : '';
                            targetAccountId = (Accounting.getAccountByKey(isReceipt ? 'receivables' : 'payables') || {}).id;
                        } else {
                            targetAccountId = dialog.querySelector('#vTargetAcc').value;
                            if (!targetAccountId) return UI.showToast('يرجى اختيار الحساب المحاسبي المقابل.', 'error');
                            const acc = Accounting.getAccountById(targetAccountId);
                            counterpartyLabel = acc ? acc.name : '';
                        }

                        const voucher = {
                            id: generateId('vch'),
                            number: Storage.getNextNumber(isReceipt ? 'receiptVoucher' : 'paymentVoucher', isReceipt ? 'RCV-' : 'PAY-'),
                            type,
                            date,
                            amount,
                            cashAccountId,
                            targetAccountId,
                            partyType,
                            partyId,
                            counterpartyLabel,
                            description,
                            createdAt: new Date().toISOString()
                        };

                        const lines = isReceipt
                            ? [
                                { accountId: cashAccountId, debit: amount, credit: 0, note: description },
                                { accountId: targetAccountId, debit: 0, credit: amount, note: description, partyType, partyId }
                            ]
                            : [
                                { accountId: targetAccountId, debit: amount, credit: 0, note: description, partyType, partyId },
                                { accountId: cashAccountId, debit: 0, credit: amount, note: description }
                            ];

                        const res = Accounting.createJournalEntry({
                            date,
                            description: `${isReceipt ? 'سند قبض' : 'سند صرف'} ${voucher.number}: ${description}`,
                            reference: voucher.number,
                            lines,
                            sourceType: 'voucher',
                            sourceId: voucher.id,
                            skipSave: true
                        });
                        if (!res.ok) return UI.showToast(res.error, 'error');

                        db.vouchers.push(voucher);
                        Storage.logActivity('add', 'السندات', `إصدار ${isReceipt ? 'سند قبض' : 'سند صرف'} رقم ${voucher.number} بقيمة ${formatMoney(amount)}`);
                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        UI.closeModal();
                        UI.showToast('تم حفظ وترحيل السند بنجاح.', 'success');
                        if (typeof options.onSaved === 'function') options.onSaved(voucher);
                    });
                });
            }
        });
    }

    // طباعة سند قبض أو صرف
    function printVoucher(id) {
        const v = Storage.getDb().vouchers.find((x) => x.id === id);
        if (!v) return;
        const cashAcc = Accounting.getAccountById(v.cashAccountId);
        UI.printDocument({
            title: v.type === 'receipt' ? 'سند قبض مالي' : 'سند صرف مالي',
            docNumber: v.number,
            docDate: v.date,
            bodyHtml: `
                <div class="print-info-grid">
                    <div><strong>${v.type === 'receipt' ? 'استلمنا من' : 'دفعنا إلى'}:</strong> ${escapeHtml(v.counterpartyLabel || '—')}</div>
                    <div><strong>المبلغ:</strong> <span class="num" style="font-size:15px;font-weight:800">${formatMoney(v.amount)}</span></div>
                    <div><strong>الحساب النقدي / البنكي:</strong> ${cashAcc ? escapeHtml(cashAcc.name) : '—'}</div>
                    <div><strong>البيان:</strong> ${escapeHtml(v.description)}</div>
                </div>
                <div style="display:flex;justify-content:space-between;margin-top:42px;padding:0 24px">
                    <div>توقيع المستلم: __________________</div>
                    <div>توقيع المحاسب: __________________</div>
                </div>
            `
        });
    }

    // تبويب التحويلات المالية بين الخزينة والبنوك
    function renderTransfersTab(body, root) {
        const db = Storage.getDb();
        const cashAccounts = Accounting.getCashAndBankAccounts();
        body.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <div class="card-title">التحويلات المالية بين الحسابات</div>
                    <button type="button" class="btn btn-primary btn-sm" id="newTransferBtn">${getIcon('plus')}<span>تحويل مالي جديد</span></button>
                </div>
                <div class="card-body"><div id="transfersWrap"></div></div>
            </div>
        `;
        UI.renderDataTable(body.querySelector('#transfersWrap'), {
            rows: [...db.transfers].sort((a, b) => b.date.localeCompare(a.date)),
            emptyTitle: 'لا توجد تحويلات مسجلة',
            emptyText: 'انقل السيولة بأمان بين الخزينة والحسابات البنكية.',
            columns: [
                { label: 'الرقم', render: (r) => `<span class="num fw-bold">${escapeHtml(r.number)}</span>` },
                { label: 'التاريخ', render: (r) => `<span class="num">${escapeHtml(r.date)}</span>` },
                { label: 'من حساب', render: (r) => escapeHtml((Accounting.getAccountById(r.fromAccountId) || {}).name || '—') },
                { label: 'إلى حساب', render: (r) => escapeHtml((Accounting.getAccountById(r.toAccountId) || {}).name || '—') },
                { label: 'المبلغ', render: (r) => `<span class="num fw-bold text-info">${formatMoney(r.amount)}</span>` },
                { label: 'البيان', render: (r) => escapeHtml(r.description || '—') },
                { label: 'حذف', render: (r) => `<button type="button" class="btn btn-outline-danger btn-xs" data-del-tr="${r.id}">${getIcon('trash')}</button>` }
            ]
        });

        body.querySelector('#newTransferBtn').addEventListener('click', () => {
            if (cashAccounts.length < 2) return UI.showToast('يجب وجود حسابي خزينة/بنك على الأقل لإجراء تحويل.', 'warning');
            UI.openModal({
                title: 'تحويل مالي جديد',
                size: 'sm',
                bodyHtml: `
                    <form id="trForm" class="form-grid">
                        <div class="form-group span-2">
                            <label class="form-label">من حساب<span class="req">*</span></label>
                            <select id="trFrom" class="form-control">${UI.buildAccountOptionsHtml(cashAccounts, cashAccounts[0].id, '')}</select>
                        </div>
                        <div class="form-group span-2">
                            <label class="form-label">إلى حساب<span class="req">*</span></label>
                            <select id="trTo" class="form-control">${UI.buildAccountOptionsHtml(cashAccounts, cashAccounts[1].id, '')}</select>
                        </div>
                        <div class="form-group">
                            <label class="form-label">المبلغ<span class="req">*</span></label>
                            <input type="number" step="0.01" min="0.01" id="trAmount" class="form-control num" required>
                        </div>
                        <div class="form-group">
                            <label class="form-label">التاريخ<span class="req">*</span></label>
                            <input type="date" id="trDate" class="form-control" required value="${getTodayIso()}">
                        </div>
                        <div class="form-group span-2">
                            <label class="form-label">البيان</label>
                            <input type="text" id="trDesc" class="form-control" placeholder="مثال: إيداع نقدية بالبنك">
                        </div>
                    </form>
                `,
                footerHtml: `<button type="button" class="btn btn-primary" id="saveTrBtn">تنفيذ التحويل</button><button type="button" class="btn btn-secondary" id="cancelTrBtn">إلغاء</button>`,
                onOpen: (dialog) => {
                    dialog.querySelector('#cancelTrBtn').addEventListener('click', UI.closeModal);
                    dialog.querySelector('#saveTrBtn').addEventListener('click', (e) => {
                        Utils.lockSubmit(e.currentTarget, () => {
                            const fromAccountId = dialog.querySelector('#trFrom').value;
                            const toAccountId = dialog.querySelector('#trTo').value;
                            const amount = round2(Number(dialog.querySelector('#trAmount').value) || 0);
                            const date = dialog.querySelector('#trDate').value || getTodayIso();
                            const description = dialog.querySelector('#trDesc').value.trim() || 'تحويل مالي بين الحسابات';
                            if (fromAccountId === toAccountId) return UI.showToast('لا يمكن التحويل من الحساب إلى نفس الحساب.', 'error');
                            if (amount <= 0) return UI.showToast('أدخل مبلغاً أكبر من صفر.', 'error');

                            const tr = { id: generateId('tr'), number: Storage.getNextNumber('transfer', 'TRF-'), date, fromAccountId, toAccountId, amount, description, createdAt: new Date().toISOString() };
                            Accounting.createJournalEntry({
                                date, description: `تحويل مالي ${tr.number}: ${description}`, reference: tr.number,
                                lines: [
                                    { accountId: toAccountId, debit: amount, credit: 0, note: description },
                                    { accountId: fromAccountId, debit: 0, credit: amount, note: description }
                                ],
                                sourceType: 'transfer', sourceId: tr.id, skipSave: true
                            });
                            db.transfers.push(tr);
                            Storage.logActivity('add', 'التحويلات المالية', `تحويل رقم ${tr.number} بقيمة ${formatMoney(amount)}`);
                            Storage.saveDatabase();
                            UI.refreshShellChrome();
                            UI.closeModal();
                            UI.showToast('تم تنفيذ التحويل المالي بنجاح.', 'success');
                            renderFinance(root);
                        });
                    });
                }
            });
        });

        body.querySelectorAll('[data-del-tr]').forEach((b) => {
            b.addEventListener('click', () => {
                const tr = db.transfers.find((x) => x.id === b.dataset.delTr);
                if (!tr) return;
                UI.confirmDialog({
                    title: 'حذف تحويل مالي',
                    message: `هل تريد حذف التحويل رقم ${tr.number} وعكس أثره؟`,
                    onConfirm: () => {
                        Accounting.removeJournalBySource('transfer', tr.id);
                        db.transfers = db.transfers.filter((x) => x.id !== tr.id);
                        Storage.logActivity('delete', 'التحويلات المالية', `حذف التحويل رقم ${tr.number}`);
                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        renderFinance(root);
                    }
                });
            });
        });
    }

    // تبويب الإيرادات والمصروفات السريعة المرتبطة بدفتر الأستاذ العام
    function renderRevExpTab(body, root) {
        const db = Storage.getDb();
        const income = Accounting.getIncomeStatement();
        const directVouchers = db.vouchers.filter((v) => !v.partyId).slice().reverse();

        body.innerHTML = `
            <div class="grid grid-3 mb-3">
                <div class="kpi-card accent-green"><span class="kpi-label">إجمالي الإيرادات</span><div class="kpi-value num">${formatMoney(income.totalRevenue)}</div></div>
                <div class="kpi-card accent-red"><span class="kpi-label">إجمالي المصروفات</span><div class="kpi-value num">${formatMoney(income.totalExpenses)}</div></div>
                <div class="kpi-card ${income.netProfit >= 0 ? 'accent-blue' : 'accent-amber'}"><span class="kpi-label">صافي الربح / الخسارة</span><div class="kpi-value num">${formatMoney(income.netProfit)}</div></div>
            </div>
            <div class="card">
                <div class="card-header">
                    <div class="card-title">حركات الإيرادات والمصروفات المباشرة</div>
                    <div class="toolbar-actions">
                        <button type="button" class="btn btn-success btn-sm" id="quickRevBtn">${getIcon('plus')}<span>تسجيل إيراد</span></button>
                        <button type="button" class="btn btn-outline-danger btn-sm" id="quickExpBtn">${getIcon('plus')}<span>تسجيل مصروف</span></button>
                    </div>
                </div>
                <div class="card-body"><div id="revExpTableWrap"></div></div>
            </div>
        `;

        UI.renderDataTable(body.querySelector('#revExpTableWrap'), {
            rows: directVouchers,
            emptyTitle: 'لا توجد إيرادات أو مصروفات مباشرة',
            emptyText: 'استخدم أزرار التسجيل بالأعلى لإضافة إيراد أو مصروف مباشر مرتبط بدفتر الأستاذ العام.',
            columns: [
                { label: 'رقم السند', render: (r) => `<span class="num fw-bold">${escapeHtml(r.number)}</span>` },
                { label: 'التاريخ', render: (r) => `<span class="num">${escapeHtml(r.date)}</span>` },
                {
                    label: 'النوع',
                    render: (r) => r.type === 'receipt'
                        ? '<span class="badge badge-green">إيراد / قبض</span>'
                        : '<span class="badge badge-red">مصروف / صرف</span>'
                },
                { label: 'الحساب المقابل', render: (r) => escapeHtml(r.counterpartyLabel || '—') },
                { label: 'البيان', render: (r) => escapeHtml(r.description || '—') },
                { label: 'المبلغ', render: (r) => `<span class="num fw-bold">${formatMoney(r.amount)}</span>` }
            ]
        });

        body.querySelector('#quickRevBtn').addEventListener('click', () => {
            openVoucherModal('receipt', { presetMode: 'account', onSaved: () => renderFinance(root) });
        });
        body.querySelector('#quickExpBtn').addEventListener('click', () => {
            openVoucherModal('payment', { presetMode: 'account', onSaved: () => renderFinance(root) });
        });
    }

    // تبويب حقوق الملكية (رأس المال والمسحوبات)
    function renderEquityTab(body, root) {
        const capAcc = Accounting.getAccountByKey('capital');
        const drawAcc = Accounting.getAccountByKey('drawings');
        const retAcc = Accounting.getAccountByKey('retained_earnings');
        const income = Accounting.getIncomeStatement();
        const capBal = capAcc ? Accounting.getAccountBalance(capAcc.id) : 0;
        const drawBal = drawAcc ? Accounting.getAccountBalance(drawAcc.id) : 0;
        const retBal = retAcc ? Accounting.getAccountBalance(retAcc.id) : 0;
        const totalEquity = round2(capBal + retBal + income.netProfit - drawBal);

        body.innerHTML = `
            <div class="grid grid-4 mb-3">
                <div class="kpi-card accent-blue"><span class="kpi-label">رأس المال</span><div class="kpi-value num">${formatMoney(capBal)}</div></div>
                <div class="kpi-card accent-amber"><span class="kpi-label">المسحوبات الشخصية</span><div class="kpi-value num">${formatMoney(drawBal)}</div></div>
                <div class="kpi-card ${income.netProfit >= 0 ? 'accent-green' : 'accent-red'}"><span class="kpi-label">أرباح الفترة الحالية</span><div class="kpi-value num">${formatMoney(income.netProfit)}</div></div>
                <div class="kpi-card accent-info"><span class="kpi-label">صافي حقوق الملكية</span><div class="kpi-value num">${formatMoney(totalEquity)}</div></div>
            </div>
            <div class="card">
                <div class="card-header">
                    <div class="card-title">عمليات حقوق الملكية</div>
                    <div class="toolbar-actions">
                        <button type="button" class="btn btn-success btn-sm" id="addCapitalBtn">${getIcon('plus')}<span>إيداع رأس مال</span></button>
                        <button type="button" class="btn btn-secondary btn-sm" id="addDrawingBtn">${getIcon('plus')}<span>تسجيل مسحوبات</span></button>
                    </div>
                </div>
                <div class="card-body">
                    <p class="text-secondary small">تُرحّل جميع عمليات زيادة رأس المال والمسحوبات الشخصية تلقائياً كقيود يومية متوازنة في دفتر الأستاذ العام، وتنعكس فوراً على الميزانية العمومية.</p>
                </div>
            </div>
        `;

        const openEquityModal = (kind) => {
            const isCap = kind === 'capital';
            const cashAccounts = Accounting.getCashAndBankAccounts();
            UI.openModal({
                title: isCap ? 'إيداع / زيادة رأس المال' : 'تسجيل مسحوبات شخصية للمالك',
                size: 'sm',
                bodyHtml: `
                    <div class="form-grid">
                        <div class="form-group span-2">
                            <label class="form-label">الحساب النقدي / البنكي<span class="req">*</span></label>
                            <select id="eqCashAcc" class="form-control">${UI.buildAccountOptionsHtml(cashAccounts, cashAccounts[0] ? cashAccounts[0].id : '', '')}</select>
                        </div>
                        <div class="form-group">
                            <label class="form-label">المبلغ<span class="req">*</span></label>
                            <input type="number" step="0.01" min="0.01" id="eqAmount" class="form-control num">
                        </div>
                        <div class="form-group">
                            <label class="form-label">التاريخ<span class="req">*</span></label>
                            <input type="date" id="eqDate" class="form-control" value="${getTodayIso()}">
                        </div>
                        <div class="form-group span-2">
                            <label class="form-label">البيان</label>
                            <input type="text" id="eqDesc" class="form-control" placeholder="${isCap ? 'إيداع رأس مال تأسيسي / إضافي' : 'مسحوبات شخصية للمالك'}">
                        </div>
                    </div>
                `,
                footerHtml: `<button type="button" class="btn btn-primary" id="saveEqBtn">حفظ وترحيل</button><button type="button" class="btn btn-secondary" id="cancelEqBtn">إلغاء</button>`,
                onOpen: (dialog) => {
                    dialog.querySelector('#cancelEqBtn').addEventListener('click', UI.closeModal);
                    dialog.querySelector('#saveEqBtn').addEventListener('click', (e) => {
                        Utils.lockSubmit(e.currentTarget, () => {
                            const cashId = dialog.querySelector('#eqCashAcc').value;
                            const amount = round2(Number(dialog.querySelector('#eqAmount').value) || 0);
                            const date = dialog.querySelector('#eqDate').value || getTodayIso();
                            const desc = dialog.querySelector('#eqDesc').value.trim() || (isCap ? 'إيداع رأس مال' : 'مسحوبات شخصية');
                            if (amount <= 0) return UI.showToast('أدخل مبلغاً أكبر من صفر.', 'error');

                            const lines = isCap
                                ? [{ accountId: cashId, debit: amount, credit: 0, note: desc }, { accountId: capAcc.id, debit: 0, credit: amount, note: desc }]
                                : [{ accountId: drawAcc.id, debit: amount, credit: 0, note: desc }, { accountId: cashId, debit: 0, credit: amount, note: desc }];
                            Accounting.createJournalEntry({ date, description: desc, lines, sourceType: 'equity', sourceId: generateId('eq') });
                            Storage.logActivity('add', 'حقوق الملكية', `${desc}: ${formatMoney(amount)}`);
                            Storage.saveDatabase();
                            UI.refreshShellChrome();
                            UI.closeModal();
                            UI.showToast('تم ترحيل العملية بنجاح.', 'success');
                            renderFinance(root);
                        });
                    });
                }
            });
        };

        body.querySelector('#addCapitalBtn').addEventListener('click', () => openEquityModal('capital'));
        body.querySelector('#addDrawingBtn').addEventListener('click', () => openEquityModal('drawings'));
    }

    // عرض صفحة الأصول الثابتة وحسابات الإهلاك
    function renderAssets(container) {
        const db = Storage.getDb();
        const totalCost = round2(db.fixedAssets.reduce((s, a) => s + (Number(a.cost) || 0), 0));
        const totalDep = round2(db.depreciations.reduce((s, d) => s + (Number(d.amount) || 0), 0));
        const netBook = round2(totalCost - totalDep);

        container.innerHTML = `
            <div class="grid grid-3 mb-3">
                <div class="kpi-card accent-blue"><span class="kpi-label">إجمالي تكلفة الأصول الثابتة</span><div class="kpi-value num">${formatMoney(totalCost)}</div></div>
                <div class="kpi-card accent-amber"><span class="kpi-label">مجمع الإهلاك المتراكم</span><div class="kpi-value num">${formatMoney(totalDep)}</div></div>
                <div class="kpi-card accent-green"><span class="kpi-label">صافي القيمة الدفترية</span><div class="kpi-value num">${formatMoney(netBook)}</div></div>
            </div>

            <div class="card mb-3">
                <div class="card-header">
                    <div>
                        <div class="card-title">سجل الأصول الثابتة</div>
                        <div class="card-subtitle">إدارة الأصول واحتساب الإهلاك الشهري والسنوي بطريقة القسط الثابت</div>
                    </div>
                    <button type="button" class="btn btn-primary btn-sm" id="addAssetBtn">${getIcon('plus')}<span>إضافة أصل ثابت</span></button>
                </div>
                <div class="card-body"><div id="assetsTableWrap"></div></div>
            </div>

            <div class="card">
                <div class="card-header"><div class="card-title">سجل قيود الإهلاك المرحّلة</div></div>
                <div class="card-body"><div id="depTableWrap"></div></div>
            </div>
        `;

        UI.renderDataTable(container.querySelector('#assetsTableWrap'), {
            rows: db.fixedAssets.map((a) => {
                const depDone = round2(db.depreciations.filter((d) => d.assetId === a.id).reduce((s, d) => s + d.amount, 0));
                const annual = a.usefulLifeYears > 0 ? round2((a.cost - (a.salvageValue || 0)) / a.usefulLifeYears) : 0;
                return { ...a, depDone, annual, monthly: round2(annual / 12), bookValue: round2(a.cost - depDone) };
            }),
            emptyTitle: 'لا توجد أصول ثابتة مسجلة',
            emptyText: 'أضف أصول المنشأة لتتبع قيمتها الدفترية واحتساب إهلاكها تلقائياً.',
            columns: [
                { label: 'اسم الأصل', render: (r) => `<div class="fw-semibold">${escapeHtml(r.name)}</div><div class="small text-muted">${escapeHtml((Accounting.getAccountById(r.assetAccountId) || {}).name || '')}</div>` },
                { label: 'تاريخ الشراء', render: (r) => `<span class="num">${escapeHtml(r.purchaseDate)}</span>` },
                { label: 'التكلفة', render: (r) => `<span class="num">${formatMoney(r.cost)}</span>` },
                { label: 'القيمة التخريدية', render: (r) => `<span class="num">${formatMoney(r.salvageValue || 0)}</span>` },
                { label: 'العمر الإنتاجي', render: (r) => `${r.usefulLifeYears} سنوات` },
                { label: 'الإهلاك الشهري', render: (r) => `<span class="num text-warning">${formatMoney(r.monthly)}</span>` },
                { label: 'المجمع', render: (r) => `<span class="num">${formatMoney(r.depDone)}</span>` },
                { label: 'القيمة الدفترية', render: (r) => `<span class="num fw-bold text-success">${formatMoney(r.bookValue)}</span>` },
                {
                    label: 'إجراءات',
                    render: (r) => `
                        <div class="row-actions">
                            <button type="button" class="btn btn-secondary btn-xs" data-run-dep="${r.id}">ترحيل إهلاك</button>
                            <button type="button" class="btn btn-outline-danger btn-xs" data-del-asset="${r.id}">${getIcon('trash')}</button>
                        </div>
                    `
                }
            ]
        });

        UI.renderDataTable(container.querySelector('#depTableWrap'), {
            rows: [...db.depreciations].sort((a, b) => b.period.localeCompare(a.period)),
            emptyTitle: 'لا توجد قيود إهلاك مرحّلة بعد',
            emptyText: 'استخدم زر "ترحيل إهلاك" بجانب أي أصل لتوليد القيد المحاسبي.',
            columns: [
                { label: 'الأصل', render: (r) => escapeHtml((db.fixedAssets.find((a) => a.id === r.assetId) || {}).name || '—') },
                { label: 'الفترة', render: (r) => `<span class="num">${escapeHtml(r.period)}</span>` },
                { label: 'تاريخ القيد', render: (r) => `<span class="num">${escapeHtml(r.date)}</span>` },
                { label: 'قيمة الإهلاك', render: (r) => `<span class="num fw-bold text-warning">${formatMoney(r.amount)}</span>` },
                { label: 'حذف', render: (r) => `<button type="button" class="btn btn-outline-danger btn-xs" data-del-dep="${r.id}">${getIcon('trash')}</button>` }
            ]
        });

        container.querySelector('#addAssetBtn').addEventListener('click', () => openAssetModal(() => renderAssets(container)));
        container.querySelectorAll('[data-run-dep]').forEach((b) => b.addEventListener('click', () => openDepreciationModal(b.dataset.runDep, () => renderAssets(container))));
        container.querySelectorAll('[data-del-asset]').forEach((b) => {
            b.addEventListener('click', () => {
                const asset = db.fixedAssets.find((a) => a.id === b.dataset.delAsset);
                if (!asset) return;
                UI.confirmDialog({
                    title: 'حذف أصل ثابت',
                    message: `سيتم حذف الأصل "${asset.name}" وجميع قيود الاستحواذ والإهلاك المرتبطة به. هل تريد المتابعة؟`,
                    onConfirm: () => {
                        Accounting.removeJournalBySource('fixed_asset', asset.id);
                        db.depreciations.filter((d) => d.assetId === asset.id).forEach((d) => Accounting.removeJournalBySource('depreciation', `${asset.id}:${d.period}`));
                        db.depreciations = db.depreciations.filter((d) => d.assetId !== asset.id);
                        db.fixedAssets = db.fixedAssets.filter((a) => a.id !== asset.id);
                        Storage.logActivity('delete', 'الأصول الثابتة', `حذف الأصل الثابت: ${asset.name}`);
                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        renderAssets(container);
                    }
                });
            });
        });
        container.querySelectorAll('[data-del-dep]').forEach((b) => {
            b.addEventListener('click', () => {
                const dep = db.depreciations.find((d) => d.id === b.dataset.delDep);
                if (!dep) return;
                UI.confirmDialog({
                    title: 'حذف قيد إهلاك',
                    message: `هل تريد حذف قيد الإهلاك للفترة ${dep.period} وعكس أثره؟`,
                    onConfirm: () => {
                        Accounting.removeJournalBySource('depreciation', `${dep.assetId}:${dep.period}`);
                        db.depreciations = db.depreciations.filter((d) => d.id !== dep.id);
                        Storage.logActivity('delete', 'الأصول الثابتة', `حذف قيد إهلاك الفترة ${dep.period}`);
                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        renderAssets(container);
                    }
                });
            });
        });
    }

    // نافذة إضافة أصل ثابت
    function openAssetModal(onSaved) {
        const db = Storage.getDb();
        const assetAccounts = db.accounts.filter((a) => !a.isGroup && (a.subtype === 'fixed_asset' || a.parentId === 'acc_1200') && !a.contra);
        const sourceAccounts = [...Accounting.getCashAndBankAccounts(), ...db.accounts.filter((a) => a.systemKey === 'capital' || a.systemKey === 'long_term_loans')];

        UI.openModal({
            title: 'إضافة أصل ثابت جديد',
            bodyHtml: `
                <form id="assetForm" class="form-grid">
                    <div class="form-group span-2">
                        <label class="form-label">اسم الأصل<span class="req">*</span></label>
                        <input type="text" name="name" class="form-control" required placeholder="مثال: جهاز حاسوب محمول / سيارة توصيل">
                    </div>
                    <div class="form-group">
                        <label class="form-label">حساب الأصل<span class="req">*</span></label>
                        <select name="assetAccountId" class="form-control">${UI.buildAccountOptionsHtml(assetAccounts, assetAccounts[0] ? assetAccounts[0].id : '', '')}</select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">مصدر التمويل / الدفع</label>
                        <select name="sourceAccountId" class="form-control">${UI.buildAccountOptionsHtml(sourceAccounts, sourceAccounts[0] ? sourceAccounts[0].id : '', '')}</select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">تكلفة الشراء<span class="req">*</span></label>
                        <input type="number" step="0.01" min="0.01" name="cost" class="form-control num" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">القيمة التخريدية (الخردة)</label>
                        <input type="number" step="0.01" min="0" name="salvageValue" class="form-control num" value="0">
                    </div>
                    <div class="form-group">
                        <label class="form-label">العمر الإنتاجي (بالسنوات)<span class="req">*</span></label>
                        <input type="number" step="1" min="1" name="usefulLifeYears" class="form-control num" required value="5">
                    </div>
                    <div class="form-group">
                        <label class="form-label">تاريخ الشراء<span class="req">*</span></label>
                        <input type="date" name="purchaseDate" class="form-control" required value="${getTodayIso()}">
                    </div>
                </form>
            `,
            footerHtml: `<button type="button" class="btn btn-primary" id="saveAssetBtn">حفظ الأصل وترحيل القيد</button><button type="button" class="btn btn-secondary" id="cancelAssetBtn">إلغاء</button>`,
            onOpen: (dialog) => {
                dialog.querySelector('#cancelAssetBtn').addEventListener('click', UI.closeModal);
                dialog.querySelector('#saveAssetBtn').addEventListener('click', (e) => {
                    Utils.lockSubmit(e.currentTarget, () => {
                        const form = dialog.querySelector('#assetForm');
                        if (!form.reportValidity()) return;
                        const fd = new FormData(form);
                        const cost = round2(Number(fd.get('cost')) || 0);
                        const salvageValue = round2(Math.min(cost, Math.max(0, Number(fd.get('salvageValue')) || 0)));
                        const asset = {
                            id: generateId('ast'),
                            name: (fd.get('name') || '').trim(),
                            assetAccountId: fd.get('assetAccountId'),
                            sourceAccountId: fd.get('sourceAccountId'),
                            cost,
                            salvageValue,
                            usefulLifeYears: Math.max(1, parseInt(fd.get('usefulLifeYears'), 10) || 1),
                            purchaseDate: fd.get('purchaseDate') || getTodayIso(),
                            createdAt: new Date().toISOString()
                        };
                        Accounting.createJournalEntry({
                            date: asset.purchaseDate,
                            description: `شراء / إثبات أصل ثابت: ${asset.name}`,
                            lines: [
                                { accountId: asset.assetAccountId, debit: cost, credit: 0, note: asset.name },
                                { accountId: asset.sourceAccountId, debit: 0, credit: cost, note: asset.name }
                            ],
                            sourceType: 'fixed_asset', sourceId: asset.id, skipSave: true
                        });
                        db.fixedAssets.push(asset);
                        Storage.logActivity('add', 'الأصول الثابتة', `إضافة أصل ثابت: ${asset.name} بقيمة ${formatMoney(cost)}`);
                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        UI.closeModal();
                        UI.showToast('تم تسجيل الأصل الثابت والقيد المرتبط بنجاح.', 'success');
                        if (typeof onSaved === 'function') onSaved();
                    });
                });
            }
        });
    }

    // نافذة ترحيل إهلاك شهري أو سنوي مع منع التكرار لنفس الفترة
    function openDepreciationModal(assetId, onSaved) {
        const db = Storage.getDb();
        const asset = db.fixedAssets.find((a) => a.id === assetId);
        if (!asset) return;
        const already = round2(db.depreciations.filter((d) => d.assetId === assetId).reduce((s, d) => s + d.amount, 0));
        const maxDep = round2(Math.max(0, asset.cost - (asset.salvageValue || 0) - already));
        if (maxDep <= 0) return UI.showToast('تم إهلاك هذا الأصل بالكامل حتى قيمته التخريدية.', 'info');
        const monthly = round2((asset.cost - (asset.salvageValue || 0)) / (asset.usefulLifeYears * 12));
        const currentMonth = getTodayIso().slice(0, 7);

        UI.openModal({
            title: `ترحيل إهلاك للأصل: ${asset.name}`,
            size: 'sm',
            bodyHtml: `
                <div class="alert alert-info mb-3">القيمة المتبقية القابلة للإهلاك: <strong class="num">${formatMoney(maxDep)}</strong></div>
                <div class="form-grid">
                    <div class="form-group span-2">
                        <label class="form-label">الفترة (سنة-شهر أو سنة)<span class="req">*</span></label>
                        <input type="text" id="depPeriod" class="form-control num" value="${currentMonth}" placeholder="YYYY-MM">
                    </div>
                    <div class="form-group">
                        <label class="form-label">قيمة الإهلاك<span class="req">*</span></label>
                        <input type="number" step="0.01" min="0.01" max="${maxDep}" id="depAmount" class="form-control num" value="${Math.min(monthly, maxDep)}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">تاريخ القيد<span class="req">*</span></label>
                        <input type="date" id="depDate" class="form-control" value="${getTodayIso()}">
                    </div>
                </div>
            `,
            footerHtml: `<button type="button" class="btn btn-primary" id="saveDepBtn">ترحيل الإهلاك</button><button type="button" class="btn btn-secondary" id="cancelDepBtn">إلغاء</button>`,
            onOpen: (dialog) => {
                dialog.querySelector('#cancelDepBtn').addEventListener('click', UI.closeModal);
                dialog.querySelector('#saveDepBtn').addEventListener('click', (e) => {
                    Utils.lockSubmit(e.currentTarget, () => {
                        const period = dialog.querySelector('#depPeriod').value.trim();
                        const amount = round2(Number(dialog.querySelector('#depAmount').value) || 0);
                        const date = dialog.querySelector('#depDate').value || getTodayIso();
                        if (!period) return UI.showToast('يرجى تحديد الفترة.', 'error');
                        if (amount <= 0 || amount > maxDep) return UI.showToast('قيمة الإهلاك غير صالحة أو تتجاوز المتبقي.', 'error');

                        const dup = db.depreciations.find((d) => d.assetId === asset.id && d.period === period);
                        if (dup) return UI.showToast(`تم ترحيل إهلاك هذا الأصل للفترة (${period}) مسبقاً.`, 'warning');

                        const expAcc = Accounting.getAccountByKey('depreciation_expense');
                        const accDep = Accounting.getAccountByKey('accumulated_depreciation');
                        Accounting.createJournalEntry({
                            date,
                            description: `إهلاك الأصل الثابت ${asset.name} - فترة ${period}`,
                            lines: [
                                { accountId: expAcc.id, debit: amount, credit: 0, note: asset.name },
                                { accountId: accDep.id, debit: 0, credit: amount, note: asset.name }
                            ],
                            sourceType: 'depreciation', sourceId: `${asset.id}:${period}`, skipSave: true
                        });
                        db.depreciations.push({ id: generateId('dep'), assetId: asset.id, period, amount, date, createdAt: new Date().toISOString() });
                        Storage.logActivity('add', 'الأصول الثابتة', `ترحيل إهلاك الأصل ${asset.name} فترة ${period} بقيمة ${formatMoney(amount)}`);
                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        UI.closeModal();
                        UI.showToast('تم ترحيل قيد الإهلاك بنجاح.', 'success');
                        if (typeof onSaved === 'function') onSaved();
                    });
                });
            }
        });
    }

    global.AccountingApp.Modules = global.AccountingApp.Modules || {};
    global.AccountingApp.Modules.Finance = { render: renderFinance, openVoucherModal };
    global.AccountingApp.Modules.Assets = { render: renderAssets };
})(window);
