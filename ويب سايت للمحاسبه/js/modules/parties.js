/* وحدة إدارة حسابات العملاء والموردين وكشوف الحسابات التفصيلية */
(function (global) {
    'use strict';

    const { Utils, Storage, Accounting, UI } = global.AccountingApp;
    const { escapeHtml, formatMoney, generateId, getTodayIso, getIcon, round2 } = Utils;

    // حالة البحث والفرز لكل نوع
    const state = {
        customer: { search: '', sort: { key: 'name', dir: 'asc' }, page: 1 },
        supplier: { search: '', sort: { key: 'name', dir: 'asc' }, page: 1 }
    };

    // إعدادات النصوص حسب النوع
    function getPartyConfig(partyType) {
        if (partyType === 'customer') {
            return {
                listKey: 'customers',
                singular: 'عميل',
                plural: 'العملاء',
                balanceLabel: 'الرصيد المستحق علينا / لنا',
                positiveLabel: 'مدين (مطلوب منه)',
                moduleName: 'العملاء',
                voucherType: 'receipt',
                payBtnText: 'تسجيل دفعة قبض'
            };
        }
        return {
            listKey: 'suppliers',
            singular: 'مورد',
            plural: 'الموردون',
            balanceLabel: 'الالتزام المستحق للمورد',
            positiveLabel: 'دائن (مطلوب له)',
            moduleName: 'الموردون',
            voucherType: 'payment',
            payBtnText: 'تسجيل دفعة سداد'
        };
    }

    // حساب إجمالي تعاملات ومدفوعات الطرف من القيود والفواتير
    function computePartyStats(partyType, partyId) {
        const balance = partyType === 'customer'
            ? Accounting.getCustomerBalance(partyId)
            : Accounting.getSupplierBalance(partyId);
        const stmt = Accounting.getPartyStatement(partyType, partyId);
        const totalInvoiced = partyType === 'customer' ? stmt.totalDebit : stmt.totalCredit;
        const totalSettled = partyType === 'customer' ? stmt.totalCredit : stmt.totalDebit;
        return { balance, totalInvoiced, totalSettled };
    }

    // عرض قائمة العملاء أو الموردين
    function renderPartyView(container, partyType) {
        const cfg = getPartyConfig(partyType);
        const db = Storage.getDb();
        const st = state[partyType];
        const allItems = db[cfg.listKey];
        const totalBalance = round2(allItems.reduce((sum, p) => {
            const bal = partyType === 'customer' ? Accounting.getCustomerBalance(p.id) : Accounting.getSupplierBalance(p.id);
            return sum + bal;
        }, 0));
        const debtorsCount = allItems.filter((p) => {
            const bal = partyType === 'customer' ? Accounting.getCustomerBalance(p.id) : Accounting.getSupplierBalance(p.id);
            return bal > 0.005;
        }).length;

        container.innerHTML = `
            <div class="grid grid-3 mb-3">
                <div class="kpi-card accent-blue">
                    <div class="kpi-top"><span class="kpi-label">إجمالي عدد ${cfg.plural}</span><span class="kpi-icon">${getIcon(partyType === 'customer' ? 'users' : 'truck')}</span></div>
                    <div class="kpi-value num">${allItems.length}</div>
                </div>
                <div class="kpi-card accent-amber">
                    <div class="kpi-top"><span class="kpi-label">حسابات بأرصدة قائمة</span><span class="kpi-icon">${getIcon('alert')}</span></div>
                    <div class="kpi-value num">${debtorsCount}</div>
                </div>
                <div class="kpi-card ${partyType === 'customer' ? 'accent-green' : 'accent-red'}">
                    <div class="kpi-top"><span class="kpi-label">إجمالي الأرصدة القائمة</span><span class="kpi-icon">${getIcon('wallet')}</span></div>
                    <div class="kpi-value num">${formatMoney(totalBalance)}</div>
                </div>
            </div>

            <div class="card">
                <div class="card-header">
                    <div>
                        <div class="card-title">قائمة ${cfg.plural}</div>
                        <div class="card-subtitle">إدارة البيانات وتتبع الأرصدة وكشوف الحسابات التفصيلية</div>
                    </div>
                    <div class="toolbar-actions">
                        <button type="button" class="btn btn-secondary btn-sm" id="exportPartiesCsvBtn">${getIcon('download')}<span>تصدير CSV</span></button>
                        <button type="button" class="btn btn-primary btn-sm" id="addPartyBtn">${getIcon('plus')}<span>إضافة ${cfg.singular}</span></button>
                    </div>
                </div>
                <div class="card-body">
                    <div class="toolbar">
                        <div class="toolbar-filters">
                            <div class="search-input-wrap">
                                ${getIcon('search')}
                                <input type="text" id="partySearchInput" class="form-control" placeholder="ابحث بالاسم أو الهاتف أو البريد..." value="${escapeHtml(st.search)}">
                            </div>
                        </div>
                    </div>
                    <div id="partiesTableWrap"></div>
                </div>
            </div>
        `;

        function drawTable() {
            const q = st.search.trim().toLowerCase();
            let rows = db[cfg.listKey].map((p) => {
                const stats = computePartyStats(partyType, p.id);
                return { ...p, ...stats };
            });
            if (q) {
                rows = rows.filter((r) =>
                    (r.name || '').toLowerCase().includes(q) ||
                    (r.phone || '').toLowerCase().includes(q) ||
                    (r.email || '').toLowerCase().includes(q) ||
                    (r.taxNumber || '').toLowerCase().includes(q)
                );
            }
            rows = UI.sortRows(rows, st.sort);

            UI.renderDataTable(container.querySelector('#partiesTableWrap'), {
                rows,
                sortState: st.sort,
                page: st.page,
                emptyTitle: `لا يوجد ${cfg.plural} مسجلون بعد`,
                emptyText: `اضغط على زر "إضافة ${cfg.singular}" لبدء تسجيل الحسابات.`,
                columns: [
                    { label: 'الاسم', sortKey: 'name', render: (r) => `<div class="fw-semibold">${escapeHtml(r.name)}</div>${r.taxNumber ? `<div class="small text-muted num">ضريبي: ${escapeHtml(r.taxNumber)}</div>` : ''}` },
                    { label: 'الهاتف', sortKey: 'phone', render: (r) => `<span class="num">${escapeHtml(r.phone || '—')}</span>` },
                    { label: 'البريد الإلكتروني', render: (r) => escapeHtml(r.email || '—') },
                    { label: partyType === 'customer' ? 'إجمالي المبيعات/المدين' : 'إجمالي المشتريات/الدائن', sortKey: 'totalInvoiced', render: (r) => `<span class="num">${formatMoney(r.totalInvoiced)}</span>` },
                    { label: 'المدفوعات', sortKey: 'totalSettled', render: (r) => `<span class="num text-success">${formatMoney(r.totalSettled)}</span>` },
                    {
                        label: 'الرصيد الحالي',
                        sortKey: 'balance',
                        render: (r) => {
                            const cls = r.balance > 0.005 ? (partyType === 'customer' ? 'text-warning' : 'text-danger') : r.balance < -0.005 ? 'text-info' : 'text-success';
                            return `<span class="num fw-bold ${cls}">${formatMoney(r.balance)}</span>`;
                        }
                    },
                    {
                        label: 'إجراءات',
                        render: (r) => `
                            <div class="row-actions">
                                <button type="button" class="btn btn-secondary btn-xs" data-act="stmt" data-id="${r.id}" title="كشف حساب">كشف حساب</button>
                                <button type="button" class="btn btn-primary btn-xs" data-act="pay" data-id="${r.id}" title="${cfg.payBtnText}">${partyType === 'customer' ? 'قبض' : 'سداد'}</button>
                                <button type="button" class="btn btn-ghost btn-xs" data-act="edit" data-id="${r.id}" title="تعديل">${getIcon('edit')}</button>
                                <button type="button" class="btn btn-outline-danger btn-xs" data-act="delete" data-id="${r.id}" title="حذف">${getIcon('trash')}</button>
                            </div>
                        `
                    }
                ],
                onSort: (key) => {
                    st.sort = { key, dir: st.sort.key === key && st.sort.dir === 'asc' ? 'desc' : 'asc' };
                    drawTable();
                },
                onPageChange: (p) => {
                    st.page = p;
                    drawTable();
                }
            });

            container.querySelectorAll('[data-act]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const id = btn.dataset.id;
                    const act = btn.dataset.act;
                    if (act === 'stmt') openStatementModal(partyType, id);
                    else if (act === 'pay') {
                        global.AccountingApp.Modules.Finance.openVoucherModal(cfg.voucherType, {
                            presetPartyType: partyType,
                            presetPartyId: id,
                            onSaved: () => renderPartyView(container, partyType)
                        });
                    } else if (act === 'edit') openPartyModal(partyType, id, () => renderPartyView(container, partyType));
                    else if (act === 'delete') confirmDeleteParty(partyType, id, () => renderPartyView(container, partyType));
                });
            });
        }

        drawTable();

        container.querySelector('#partySearchInput').addEventListener('input', (e) => {
            st.search = e.target.value;
            st.page = 1;
            drawTable();
        });
        container.querySelector('#addPartyBtn').addEventListener('click', () => {
            openPartyModal(partyType, null, () => renderPartyView(container, partyType));
        });
        container.querySelector('#exportPartiesCsvBtn').addEventListener('click', () => {
            const rows = db[cfg.listKey].map((p) => {
                const s = computePartyStats(partyType, p.id);
                return [p.name, p.phone || '', p.email || '', p.address || '', p.taxNumber || '', s.totalInvoiced, s.totalSettled, s.balance];
            });
            Utils.exportToCsv(
                `${partyType}s_${getTodayIso()}.csv`,
                ['الاسم', 'الهاتف', 'البريد', 'العنوان', 'الرقم الضريبي', 'إجمالي الفواتير', 'المدفوعات', 'الرصيد الحالي'],
                rows
            );
            UI.showToast('تم تصدير البيانات بنجاح بصيغة CSV.', 'success');
        });
    }

    // نافذة إضافة أو تعديل عميل/مورد
    function openPartyModal(partyType, partyId = null, onSaved = null) {
        const cfg = getPartyConfig(partyType);
        const db = Storage.getDb();
        const existing = partyId ? db[cfg.listKey].find((p) => p.id === partyId) : null;
        const currentOpening = existing ? (existing.openingBalance || 0) : 0;

        UI.openModal({
            title: existing ? `تعديل بيانات ${cfg.singular}` : `إضافة ${cfg.singular} جديد`,
            bodyHtml: `
                <form id="partyForm" class="form-grid">
                    <div class="form-group span-2">
                        <label class="form-label">الاسم الكامل / اسم المنشأة<span class="req">*</span></label>
                        <input type="text" name="name" class="form-control" required value="${escapeHtml(existing ? existing.name : '')}" placeholder="أدخل اسم ال${cfg.singular}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">رقم الهاتف</label>
                        <input type="text" name="phone" class="form-control" value="${escapeHtml(existing ? existing.phone : '')}" placeholder="مثال: 05XXXXXXXX">
                    </div>
                    <div class="form-group">
                        <label class="form-label">البريد الإلكتروني</label>
                        <input type="email" name="email" class="form-control" value="${escapeHtml(existing ? existing.email : '')}" placeholder="example@domain.com">
                    </div>
                    <div class="form-group">
                        <label class="form-label">الرقم الضريبي</label>
                        <input type="text" name="taxNumber" class="form-control" value="${escapeHtml(existing ? existing.taxNumber : '')}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">الرصيد الافتتاحي (إن وجد)</label>
                        <input type="number" step="0.01" min="0" name="openingBalance" class="form-control" value="${currentOpening}">
                        <span class="form-hint">يُرحَّل تلقائياً بقيد متوازن مقابل رأس المال عند الحاجة.</span>
                    </div>
                    <div class="form-group span-2">
                        <label class="form-label">العنوان</label>
                        <input type="text" name="address" class="form-control" value="${escapeHtml(existing ? existing.address : '')}">
                    </div>
                    <div class="form-group span-2">
                        <label class="form-label">ملاحظات</label>
                        <textarea name="notes" class="form-control" rows="2">${escapeHtml(existing ? existing.notes : '')}</textarea>
                    </div>
                </form>
            `,
            footerHtml: `
                <button type="button" class="btn btn-primary" id="savePartyBtn">حفظ البيانات</button>
                <button type="button" class="btn btn-secondary" id="cancelPartyBtn">إلغاء</button>
            `,
            onOpen: (dialog) => {
                dialog.querySelector('#cancelPartyBtn').addEventListener('click', UI.closeModal);
                dialog.querySelector('#savePartyBtn').addEventListener('click', (e) => {
                    Utils.lockSubmit(e.currentTarget, () => {
                        const form = dialog.querySelector('#partyForm');
                        if (!form.reportValidity()) return;
                        const fd = new FormData(form);
                        const name = (fd.get('name') || '').trim();
                        if (!name) return UI.showToast('يرجى إدخال الاسم.', 'error');

                        // منع تكرار نفس الاسم
                        const dup = db[cfg.listKey].find((p) => p.name.toLowerCase() === name.toLowerCase() && p.id !== partyId);
                        if (dup) return UI.showToast(`يوجد ${cfg.singular} مسجل بنفس الاسم مسبقاً.`, 'warning');

                        const openingBalance = round2(Math.max(0, Number(fd.get('openingBalance')) || 0));
                        const payload = {
                            name,
                            phone: (fd.get('phone') || '').trim(),
                            email: (fd.get('email') || '').trim(),
                            taxNumber: (fd.get('taxNumber') || '').trim(),
                            address: (fd.get('address') || '').trim(),
                            notes: (fd.get('notes') || '').trim(),
                            openingBalance
                        };

                        let target;
                        if (existing) {
                            Object.assign(existing, payload, { updatedAt: new Date().toISOString() });
                            target = existing;
                            Storage.logActivity('update', cfg.moduleName, `تعديل بيانات ${cfg.singular}: ${name}`);
                        } else {
                            target = {
                                id: generateId(partyType === 'customer' ? 'cust' : 'supp'),
                                ...payload,
                                createdAt: new Date().toISOString(),
                                updatedAt: new Date().toISOString()
                            };
                            db[cfg.listKey].push(target);
                            Storage.logActivity('add', cfg.moduleName, `إضافة ${cfg.singular} جديد: ${name}`);
                        }

                        // مزامنة القيد الافتتاحي للرصيد عند وجوده
                        const srcType = `${partyType}_opening`;
                        Accounting.removeJournalBySource(srcType, target.id);
                        if (openingBalance > 0) {
                            const controlAcc = Accounting.getAccountByKey(partyType === 'customer' ? 'receivables' : 'payables');
                            const capitalAcc = Accounting.getAccountByKey('capital');
                            if (controlAcc && capitalAcc) {
                                const lines = partyType === 'customer'
                                    ? [
                                        { accountId: controlAcc.id, debit: openingBalance, credit: 0, note: `رصيد افتتاحي للعميل ${name}`, partyType: 'customer', partyId: target.id },
                                        { accountId: capitalAcc.id, debit: 0, credit: openingBalance, note: `رصيد افتتاحي للعميل ${name}` }
                                    ]
                                    : [
                                        { accountId: capitalAcc.id, debit: openingBalance, credit: 0, note: `رصيد افتتاحي للمورد ${name}` },
                                        { accountId: controlAcc.id, debit: 0, credit: openingBalance, note: `رصيد افتتاحي للمورد ${name}`, partyType: 'supplier', partyId: target.id }
                                    ];
                                Accounting.createJournalEntry({
                                    date: target.createdAt.slice(0, 10),
                                    description: `رصيد افتتاحي - ${cfg.singular}: ${name}`,
                                    lines,
                                    sourceType: srcType,
                                    sourceId: target.id,
                                    skipSave: true
                                });
                            }
                        }

                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        UI.closeModal();
                        UI.showToast(`تم حفظ بيانات ال${cfg.singular} بنجاح.`, 'success');
                        if (typeof onSaved === 'function') onSaved(target);
                    });
                });
            }
        });
    }

    // حذف عميل أو مورد بأمان بعد التحقق من عدم وجود حركات
    function confirmDeleteParty(partyType, partyId, onDeleted) {
        const cfg = getPartyConfig(partyType);
        const db = Storage.getDb();
        const item = db[cfg.listKey].find((p) => p.id === partyId);
        if (!item) return;

        const hasInvoices = db.invoices.some((inv) => inv.partyType === partyType && inv.partyId === partyId);
        const hasVouchers = db.vouchers.some((v) => v.partyType === partyType && v.partyId === partyId);
        if (hasInvoices || hasVouchers) {
            UI.showToast(`لا يمكن حذف ${cfg.singular} مرتبط بفواتير أو سندات قائمة لحماية سلامة السجلات المالية.`, 'error');
            return;
        }

        UI.confirmDialog({
            title: `حذف ${cfg.singular}`,
            message: `هل أنت متأكد من حذف ال${cfg.singular} "${item.name}" نهائياً؟`,
            confirmText: 'نعم، احذف',
            onConfirm: () => {
                Accounting.removeJournalBySource(`${partyType}_opening`, partyId);
                db[cfg.listKey] = db[cfg.listKey].filter((p) => p.id !== partyId);
                Storage.logActivity('delete', cfg.moduleName, `حذف ${cfg.singular}: ${item.name}`);
                Storage.saveDatabase();
                UI.refreshShellChrome();
                UI.showToast(`تم حذف ال${cfg.singular} بنجاح.`, 'success');
                if (typeof onDeleted === 'function') onDeleted();
            }
        });
    }

    // عرض كشف حساب تفصيلي قابل للطباعة والتصدير
    function openStatementModal(partyType, partyId) {
        const cfg = getPartyConfig(partyType);
        const party = Storage.getDb()[cfg.listKey].find((p) => p.id === partyId);
        if (!party) return;

        let fromDate = '';
        let toDate = '';

        function buildHtml() {
            const stmt = Accounting.getPartyStatement(partyType, partyId, fromDate || null, toDate || null);
            const tableRows = stmt.rows.length === 0
                ? `<tr><td colspan="6" class="text-center text-muted" style="padding:22px">لا توجد حركات مالية ضمن الفترة المحددة.</td></tr>`
                : stmt.rows.map((r) => `
                    <tr>
                        <td class="num">${escapeHtml(r.date)}</td>
                        <td class="num">${escapeHtml(r.number)}</td>
                        <td>${escapeHtml(r.description)}</td>
                        <td class="num">${r.debit > 0 ? formatMoney(r.debit) : '—'}</td>
                        <td class="num">${r.credit > 0 ? formatMoney(r.credit) : '—'}</td>
                        <td class="num fw-bold">${formatMoney(r.balance)}</td>
                    </tr>
                `).join('');

            return `
                <div class="grid grid-3 mb-3">
                    <div class="totals-panel"><span class="small text-muted">الرصيد الافتتاحي للفترة</span><strong class="num">${formatMoney(stmt.openingBalance)}</strong></div>
                    <div class="totals-panel"><span class="small text-muted">إجمالي المدين / الدائن</span><strong class="small num">${formatMoney(stmt.totalDebit)} / ${formatMoney(stmt.totalCredit)}</strong></div>
                    <div class="totals-panel"><span class="small text-muted">الرصيد الختامي</span><strong class="num text-primary-color">${formatMoney(stmt.closingBalance)}</strong></div>
                </div>
                <div class="table-wrap">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>التاريخ</th>
                                <th>رقم القيد</th>
                                <th>البيان</th>
                                <th>مدين</th>
                                <th>دائن</th>
                                <th>الرصيد</th>
                            </tr>
                        </thead>
                        <tbody>${tableRows}</tbody>
                    </table>
                </div>
            `;
        }

        UI.openModal({
            title: `كشف حساب ${cfg.singular}: ${party.name}`,
            size: 'xl',
            bodyHtml: `
                <div class="toolbar mb-2">
                    <div class="toolbar-filters">
                        <label class="small text-muted">من:</label>
                        <input type="date" id="stmtFromDate" class="form-control" style="width:auto">
                        <label class="small text-muted">إلى:</label>
                        <input type="date" id="stmtToDate" class="form-control" style="width:auto">
                        <button type="button" class="btn btn-secondary btn-sm" id="applyStmtFilterBtn">تطبيق</button>
                    </div>
                    <div class="toolbar-actions">
                        <button type="button" class="btn btn-primary btn-sm" id="printStmtBtn">${getIcon('print')}<span>طباعة الكشف</span></button>
                    </div>
                </div>
                <div id="stmtBodyWrap">${buildHtml()}</div>
            `,
            footerHtml: `<button type="button" class="btn btn-secondary" id="closeStmtBtn">إغلاق</button>`,
            onOpen: (dialog) => {
                dialog.querySelector('#closeStmtBtn').addEventListener('click', UI.closeModal);
                dialog.querySelector('#applyStmtFilterBtn').addEventListener('click', () => {
                    fromDate = dialog.querySelector('#stmtFromDate').value;
                    toDate = dialog.querySelector('#stmtToDate').value;
                    dialog.querySelector('#stmtBodyWrap').innerHTML = buildHtml();
                });
                dialog.querySelector('#printStmtBtn').addEventListener('click', () => {
                    const stmt = Accounting.getPartyStatement(partyType, partyId, fromDate || null, toDate || null);
                    UI.printDocument({
                        title: `كشف حساب ${cfg.singular}`,
                        subtitle: party.name,
                        docDate: getTodayIso(),
                        bodyHtml: `
                            <div class="print-info-grid">
                                <div><strong>الاسم:</strong> ${escapeHtml(party.name)}</div>
                                <div><strong>الهاتف:</strong> ${escapeHtml(party.phone || '—')}</div>
                                <div><strong>الفترة:</strong> ${fromDate || 'من البداية'} إلى ${toDate || 'حتى تاريخه'}</div>
                                <div><strong>الرصيد الختامي:</strong> <span class="num">${formatMoney(stmt.closingBalance)}</span></div>
                            </div>
                            <table class="print-table">
                                <thead>
                                    <tr><th>التاريخ</th><th>رقم القيد</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr>
                                </thead>
                                <tbody>
                                    <tr><td colspan="5"><strong>الرصيد الافتتاحي</strong></td><td class="num"><strong>${formatMoney(stmt.openingBalance)}</strong></td></tr>
                                    ${stmt.rows.map((r) => `
                                        <tr>
                                            <td class="num">${escapeHtml(r.date)}</td>
                                            <td class="num">${escapeHtml(r.number)}</td>
                                            <td>${escapeHtml(r.description)}</td>
                                            <td class="num">${r.debit > 0 ? formatMoney(r.debit) : '—'}</td>
                                            <td class="num">${r.credit > 0 ? formatMoney(r.credit) : '—'}</td>
                                            <td class="num">${formatMoney(r.balance)}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        `
                    });
                });
            }
        });
    }

    // تصدير وحدة العملاء والموردين
    global.AccountingApp.Modules = global.AccountingApp.Modules || {};
    global.AccountingApp.Modules.Customers = {
        render: (container) => renderPartyView(container, 'customer'),
        openModal: (id, onSaved) => openPartyModal('customer', id, onSaved),
        openStatementModal: (id) => openStatementModal('customer', id)
    };
    global.AccountingApp.Modules.Suppliers = {
        render: (container) => renderPartyView(container, 'supplier'),
        openModal: (id, onSaved) => openPartyModal('supplier', id, onSaved),
        openStatementModal: (id) => openStatementModal('supplier', id)
    };
})(window);
