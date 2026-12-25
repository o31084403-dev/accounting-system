/* وحدة الفواتير المالية المتكاملة: بيع، شراء، مرتجع بيع، مرتجع شراء */
(function (global) {
    'use strict';

    const { Utils, Storage, Accounting, UI } = global.AccountingApp;
    const { escapeHtml, formatMoney, formatNumber, generateId, getTodayIso, getIcon, round2 } = Utils;

    const state = {
        typeFilter: '',
        paymentFilter: '',
        statusFilter: '',
        search: '',
        sort: { key: 'date', dir: 'desc' },
        page: 1
    };

    const TYPE_META = {
        sales: { label: 'فاتورة بيع', badge: 'badge-blue', partyType: 'customer', counterKey: 'salesInvoice', prefixKey: 'invoicePrefixSales', defaultPrefix: 'SAL-' },
        purchase: { label: 'فاتورة شراء', badge: 'badge-amber', partyType: 'supplier', counterKey: 'purchaseInvoice', prefixKey: 'invoicePrefixPurchase', defaultPrefix: 'PUR-' },
        sales_return: { label: 'مرتجع بيع', badge: 'badge-info', partyType: 'customer', counterKey: 'salesReturn', prefixKey: 'invoicePrefixSalesReturn', defaultPrefix: 'SRN-' },
        purchase_return: { label: 'مرتجع شراء', badge: 'badge-slate', partyType: 'supplier', counterKey: 'purchaseReturn', prefixKey: 'invoicePrefixPurchaseReturn', defaultPrefix: 'PRN-' }
    };

    // عرض صفحة الفواتير المالية
    function render(container) {
        const db = Storage.getDb();
        const totals = Accounting.getInvoiceTotals();

        container.innerHTML = `
            <div class="grid grid-4 mb-3">
                <div class="kpi-card accent-blue">
                    <div class="kpi-top"><span class="kpi-label">إجمالي المبيعات</span><span class="kpi-icon">${getIcon('trendUp')}</span></div>
                    <div class="kpi-value num">${formatMoney(totals.sales)}</div>
                    <div class="kpi-meta">مرتجعات: ${formatMoney(totals.salesReturns)}</div>
                </div>
                <div class="kpi-card accent-amber">
                    <div class="kpi-top"><span class="kpi-label">إجمالي المشتريات</span><span class="kpi-icon">${getIcon('truck')}</span></div>
                    <div class="kpi-value num">${formatMoney(totals.purchases)}</div>
                    <div class="kpi-meta">مرتجعات: ${formatMoney(totals.purchaseReturns)}</div>
                </div>
                <div class="kpi-card accent-green">
                    <div class="kpi-top"><span class="kpi-label">صافي المبيعات</span><span class="kpi-icon">${getIcon('invoice')}</span></div>
                    <div class="kpi-value num">${formatMoney(totals.netSales)}</div>
                    <div class="kpi-meta">بعد خصم المرتجعات</div>
                </div>
                <div class="kpi-card accent-info">
                    <div class="kpi-top"><span class="kpi-label">عدد الفواتير النشطة</span><span class="kpi-icon">${getIcon('book')}</span></div>
                    <div class="kpi-value num">${db.invoices.filter((i) => i.status !== 'cancelled').length}</div>
                    <div class="kpi-meta">ملغاة: ${db.invoices.filter((i) => i.status === 'cancelled').length}</div>
                </div>
            </div>

            <div class="card">
                <div class="card-header">
                    <div>
                        <div class="card-title">إدارة الفواتير المالية</div>
                        <div class="card-subtitle">فواتير البيع والشراء والمرتجعات النقدية والآجلة المترابطة مع المخزون والحسابات</div>
                    </div>
                    <div class="toolbar-actions">
                        <button type="button" class="btn btn-primary btn-sm" data-new-inv="sales">${getIcon('plus')}<span>فاتورة بيع</span></button>
                        <button type="button" class="btn btn-secondary btn-sm" data-new-inv="purchase">${getIcon('plus')}<span>فاتورة شراء</span></button>
                        <button type="button" class="btn btn-ghost btn-sm" data-new-inv="sales_return">مرتجع بيع</button>
                        <button type="button" class="btn btn-ghost btn-sm" data-new-inv="purchase_return">مرتجع شراء</button>
                    </div>
                </div>
                <div class="card-body">
                    <div class="toolbar">
                        <div class="toolbar-filters">
                            <div class="search-input-wrap">
                                ${getIcon('search')}
                                <input type="text" id="invSearchInput" class="form-control" placeholder="ابحث برقم الفاتورة أو الطرف..." value="${escapeHtml(state.search)}">
                            </div>
                            <select id="invTypeFilter" class="form-control" style="width:auto">
                                <option value="">كل الأنواع</option>
                                <option value="sales" ${state.typeFilter === 'sales' ? 'selected' : ''}>فواتير بيع</option>
                                <option value="purchase" ${state.typeFilter === 'purchase' ? 'selected' : ''}>فواتير شراء</option>
                                <option value="sales_return" ${state.typeFilter === 'sales_return' ? 'selected' : ''}>مرتجع بيع</option>
                                <option value="purchase_return" ${state.typeFilter === 'purchase_return' ? 'selected' : ''}>مرتجع شراء</option>
                            </select>
                            <select id="invPayFilter" class="form-control" style="width:auto">
                                <option value="">نقدي وآجل</option>
                                <option value="cash" ${state.paymentFilter === 'cash' ? 'selected' : ''}>نقدي</option>
                                <option value="credit" ${state.paymentFilter === 'credit' ? 'selected' : ''}>آجل</option>
                            </select>
                            <select id="invStatusFilter" class="form-control" style="width:auto">
                                <option value="">كل الحالات</option>
                                <option value="active" ${state.statusFilter === 'active' ? 'selected' : ''}>معتمدة</option>
                                <option value="cancelled" ${state.statusFilter === 'cancelled' ? 'selected' : ''}>ملغاة</option>
                            </select>
                        </div>
                        <button type="button" class="btn btn-secondary btn-sm" id="exportInvBtn">${getIcon('download')}<span>تصدير CSV</span></button>
                    </div>
                    <div id="invoicesTableWrap"></div>
                </div>
            </div>
        `;

        function getPartyName(inv) {
            if (!inv.partyId) return inv.partyType === 'customer' ? 'عميل نقدي' : 'مورد نقدي';
            const list = inv.partyType === 'customer' ? db.customers : db.suppliers;
            const p = list.find((x) => x.id === inv.partyId);
            return p ? p.name : '—';
        }

        function draw() {
            const q = state.search.trim().toLowerCase();
            let rows = db.invoices.map((inv) => ({ ...inv, partyName: getPartyName(inv) }));
            if (state.typeFilter) rows = rows.filter((r) => r.type === state.typeFilter);
            if (state.paymentFilter) rows = rows.filter((r) => r.paymentType === state.paymentFilter);
            if (state.statusFilter) rows = rows.filter((r) => r.status === state.statusFilter);
            if (q) {
                rows = rows.filter((r) =>
                    (r.number || '').toLowerCase().includes(q) ||
                    (r.partyName || '').toLowerCase().includes(q) ||
                    (r.notes || '').toLowerCase().includes(q)
                );
            }
            rows = UI.sortRows(rows, state.sort);

            UI.renderDataTable(container.querySelector('#invoicesTableWrap'), {
                rows,
                sortState: state.sort,
                page: state.page,
                emptyTitle: 'لا توجد فواتير مسجلة',
                emptyText: 'ابدأ بإنشاء فاتورة بيع أو شراء لتحديث الحسابات والمخزون تلقائياً.',
                columns: [
                    { label: 'رقم الفاتورة', sortKey: 'number', render: (r) => `<span class="num fw-bold">${escapeHtml(r.number)}</span>` },
                    { label: 'النوع', sortKey: 'type', render: (r) => `<span class="badge ${TYPE_META[r.type].badge}">${TYPE_META[r.type].label}</span>` },
                    { label: 'التاريخ', sortKey: 'date', render: (r) => `<span class="num">${escapeHtml(r.date)}</span>` },
                    { label: 'العميل / المورد', sortKey: 'partyName', render: (r) => escapeHtml(r.partyName) },
                    { label: 'الدفع', sortKey: 'paymentType', render: (r) => r.paymentType === 'cash' ? '<span class="badge badge-green">نقدي</span>' : '<span class="badge badge-amber">آجل</span>' },
                    { label: 'الإجمالي', sortKey: 'total', render: (r) => `<span class="num fw-bold">${formatMoney(r.total)}</span>` },
                    { label: 'المدفوع', render: (r) => `<span class="num text-success">${formatMoney(r.paidAmount)}</span>` },
                    { label: 'الحالة', render: (r) => r.status === 'cancelled' ? '<span class="badge badge-red">ملغاة</span>' : '<span class="badge badge-green">معتمدة</span>' },
                    {
                        label: 'إجراءات',
                        render: (r) => `
                            <div class="row-actions">
                                <button type="button" class="btn btn-ghost btn-xs" data-act="print" data-id="${r.id}" title="طباعة">${getIcon('print')}</button>
                                ${r.status !== 'cancelled' ? `<button type="button" class="btn btn-ghost btn-xs" data-act="edit" data-id="${r.id}" title="تعديل">${getIcon('edit')}</button>` : ''}
                                ${r.status !== 'cancelled' ? `<button type="button" class="btn btn-secondary btn-xs" data-act="cancel" data-id="${r.id}" title="إلغاء الفاتورة">إلغاء</button>` : ''}
                                <button type="button" class="btn btn-outline-danger btn-xs" data-act="delete" data-id="${r.id}" title="حذف">${getIcon('trash')}</button>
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
                    if (act === 'print') printInvoice(id);
                    else if (act === 'edit') {
                        const inv = db.invoices.find((i) => i.id === id);
                        if (inv) openInvoiceModal(inv.type, inv.id, () => render(container));
                    } else if (act === 'cancel') cancelInvoice(id, () => render(container));
                    else if (act === 'delete') deleteInvoice(id, () => render(container));
                });
            });
        }

        draw();

        container.querySelectorAll('[data-new-inv]').forEach((b) => {
            b.addEventListener('click', () => openInvoiceModal(b.dataset.newInv, null, () => render(container)));
        });
        container.querySelector('#invSearchInput').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; draw(); });
        container.querySelector('#invTypeFilter').addEventListener('change', (e) => { state.typeFilter = e.target.value; state.page = 1; draw(); });
        container.querySelector('#invPayFilter').addEventListener('change', (e) => { state.paymentFilter = e.target.value; state.page = 1; draw(); });
        container.querySelector('#invStatusFilter').addEventListener('change', (e) => { state.statusFilter = e.target.value; state.page = 1; draw(); });
        container.querySelector('#exportInvBtn').addEventListener('click', () => {
            const rows = db.invoices.map((inv) => [inv.number, TYPE_META[inv.type].label, inv.date, getPartyName(inv), inv.paymentType === 'cash' ? 'نقدي' : 'آجل', inv.subtotal, inv.discountAmount, inv.taxAmount, inv.total, inv.paidAmount, inv.status === 'cancelled' ? 'ملغاة' : 'معتمدة']);
            Utils.exportToCsv(`invoices_${getTodayIso()}.csv`, ['الرقم', 'النوع', 'التاريخ', 'الطرف', 'الدفع', 'قبل الخصم', 'الخصم', 'الضريبة', 'الإجمالي', 'المدفوع', 'الحالة'], rows);
            UI.showToast('تم تصدير الفواتير بصيغة CSV.', 'success');
        });
    }

    // بناء وتطبيق الأثر المحاسبي والمخزني لفاتورة
    function postInvoiceAccountingAndStock(inv) {
        const db = Storage.getDb();
        // إزالة الآثار السابقة لنفس الفاتورة قبل إعادة الترحيل
        Accounting.removeJournalBySource('invoice', inv.id);
        Accounting.removeStockMovementsBySource('invoice', inv.id);
        Accounting.recomputeInventory();

        const prodMap = new Map(db.products.map((p) => [p.id, p]));
        const isOutStock = inv.type === 'sales' || inv.type === 'purchase_return';

        // حساب تكلفة البضاعة المباعة/المرتجعة من متوسط التكلفة الحالي قبل ترحيل الحركة
        let totalCogs = 0;
        let stockNetPurchase = 0;
        let serviceNetPurchase = 0;

        for (const item of inv.items) {
            const p = prodMap.get(item.productId);
            const isService = p ? Boolean(p.isService) : Boolean(item.isService);
            const lineGross = round2(item.quantity * item.unitPrice);
            const ratio = inv.subtotal > 0 ? lineGross / inv.subtotal : 0;
            const lineNetAfterDiscount = round2(lineGross - inv.discountAmount * ratio);

            if (!isService && p) {
                const currentCost = round2(p.avgCost !== undefined ? p.avgCost : p.purchasePrice);
                if (inv.type === 'sales' || inv.type === 'sales_return') {
                    const unitCost = inv.type === 'sales' ? currentCost : round2(item.costAtSale || currentCost);
                    item.costAtSale = unitCost;
                    totalCogs = round2(totalCogs + item.quantity * unitCost);
                    db.stockMovements.push({
                        id: generateId('mv'),
                        productId: p.id,
                        direction: inv.type === 'sales' ? 'out' : 'in',
                        quantity: item.quantity,
                        unitCost,
                        updateAvgCost: false,
                        date: inv.date,
                        note: `${TYPE_META[inv.type].label} رقم ${inv.number}`,
                        sourceType: 'invoice',
                        sourceId: inv.id,
                        createdAt: new Date().toISOString()
                    });
                } else {
                    const unitPurchaseCost = item.quantity > 0 ? round2(lineNetAfterDiscount / item.quantity) : 0;
                    stockNetPurchase = round2(stockNetPurchase + lineNetAfterDiscount);
                    db.stockMovements.push({
                        id: generateId('mv'),
                        productId: p.id,
                        direction: inv.type === 'purchase' ? 'in' : 'out',
                        quantity: item.quantity,
                        unitCost: unitPurchaseCost,
                        updateAvgCost: inv.type === 'purchase',
                        date: inv.date,
                        note: `${TYPE_META[inv.type].label} رقم ${inv.number}`,
                        sourceType: 'invoice',
                        sourceId: inv.id,
                        createdAt: new Date().toISOString()
                    });
                }
            } else if (inv.type === 'purchase' || inv.type === 'purchase_return') {
                serviceNetPurchase = round2(serviceNetPurchase + lineNetAfterDiscount);
            }
        }

        // موازنة أي فرق تقريب بسيط في توزيع خصم المشتريات
        if (inv.type === 'purchase' || inv.type === 'purchase_return') {
            const targetNet = round2(inv.subtotal - inv.discountAmount);
            const diff = round2(targetNet - (stockNetPurchase + serviceNetPurchase));
            if (Math.abs(diff) > 0) {
                if (stockNetPurchase > 0) stockNetPurchase = round2(stockNetPurchase + diff);
                else serviceNetPurchase = round2(serviceNetPurchase + diff);
            }
        }

        // تجهيز الحسابات اللازمة للقيد المحاسبي المزدوج
        const payAccId = inv.paymentAccountId || (Accounting.getAccountByKey('cash') || {}).id;
        const arAcc = Accounting.getAccountByKey('receivables');
        const apAcc = Accounting.getAccountByKey('payables');
        const salesAcc = Accounting.getAccountByKey('sales_revenue');
        const salesRetAcc = Accounting.getAccountByKey('sales_returns');
        const salesDiscAcc = Accounting.getAccountByKey('sales_discount');
        const invAcc = Accounting.getAccountByKey('inventory');
        const cogsAcc = Accounting.getAccountByKey('cogs');
        const expAcc = Accounting.getAccountByKey('other_expense');
        const vatOutAcc = Accounting.getAccountByKey('vat_output');
        const vatInAcc = Accounting.getAccountByKey('vat_input');

        const lines = [];
        const netBeforeTax = round2(inv.subtotal - inv.discountAmount);
        const G = inv.total;
        const P = inv.paidAmount;
        const R = round2(G - P);

        if (inv.type === 'sales') {
            if (inv.paymentType === 'credit' && inv.partyId) {
                lines.push({ accountId: arAcc.id, debit: G, credit: 0, note: `فاتورة بيع ${inv.number}`, partyType: 'customer', partyId: inv.partyId });
                if (P > 0) {
                    lines.push({ accountId: payAccId, debit: P, credit: 0, note: `دفعة مقدمة فاتورة ${inv.number}` });
                    lines.push({ accountId: arAcc.id, debit: 0, credit: P, note: `تحصيل دفعة فاتورة ${inv.number}`, partyType: 'customer', partyId: inv.partyId });
                }
            } else {
                lines.push({ accountId: payAccId, debit: G, credit: 0, note: `فاتورة بيع نقدية ${inv.number}` });
            }
            if (inv.discountAmount > 0) {
                lines.push({ accountId: salesDiscAcc.id, debit: inv.discountAmount, credit: 0, note: `خصم فاتورة ${inv.number}` });
            }
            lines.push({ accountId: salesAcc.id, debit: 0, credit: inv.subtotal, note: `إيراد فاتورة ${inv.number}` });
            if (inv.taxAmount > 0) {
                lines.push({ accountId: vatOutAcc.id, debit: 0, credit: inv.taxAmount, note: `ضريبة فاتورة ${inv.number}` });
            }
            if (totalCogs > 0) {
                lines.push({ accountId: cogsAcc.id, debit: totalCogs, credit: 0, note: `تكلفة مبيعات فاتورة ${inv.number}` });
                lines.push({ accountId: invAcc.id, debit: 0, credit: totalCogs, note: `صرف مخزون فاتورة ${inv.number}` });
            }
        } else if (inv.type === 'sales_return') {
            lines.push({ accountId: salesRetAcc.id, debit: netBeforeTax, credit: 0, note: `مرتجع بيع ${inv.number}` });
            if (inv.taxAmount > 0) {
                lines.push({ accountId: vatOutAcc.id, debit: inv.taxAmount, credit: 0, note: `عكس ضريبة مرتجع ${inv.number}` });
            }
            if (P > 0) {
                lines.push({ accountId: payAccId, debit: 0, credit: P, note: `رد نقدي لمرتجع ${inv.number}` });
            }
            if (R > 0) {
                lines.push({ accountId: arAcc.id, debit: 0, credit: R, note: `تخفيض حساب عميل بمرتجع ${inv.number}`, partyType: 'customer', partyId: inv.partyId });
            }
            if (totalCogs > 0) {
                lines.push({ accountId: invAcc.id, debit: totalCogs, credit: 0, note: `إرجاع مخزون لمرتجع ${inv.number}` });
                lines.push({ accountId: cogsAcc.id, debit: 0, credit: totalCogs, note: `تخفيض تكلفة المبيعات ${inv.number}` });
            }
        } else if (inv.type === 'purchase') {
            if (stockNetPurchase > 0) {
                lines.push({ accountId: invAcc.id, debit: stockNetPurchase, credit: 0, note: `مشتريات مخزون ${inv.number}` });
            }
            if (serviceNetPurchase > 0) {
                lines.push({ accountId: expAcc.id, debit: serviceNetPurchase, credit: 0, note: `مشتريات خدمية ${inv.number}` });
            }
            if (inv.taxAmount > 0) {
                lines.push({ accountId: vatInAcc.id, debit: inv.taxAmount, credit: 0, note: `ضريبة مدخلات ${inv.number}` });
            }
            if (inv.paymentType === 'credit' && inv.partyId) {
                lines.push({ accountId: apAcc.id, debit: 0, credit: G, note: `فاتورة شراء ${inv.number}`, partyType: 'supplier', partyId: inv.partyId });
                if (P > 0) {
                    lines.push({ accountId: apAcc.id, debit: P, credit: 0, note: `دفعة مقدمة للمورد ${inv.number}`, partyType: 'supplier', partyId: inv.partyId });
                    lines.push({ accountId: payAccId, debit: 0, credit: P, note: `سداد دفعة فاتورة ${inv.number}` });
                }
            } else {
                lines.push({ accountId: payAccId, debit: 0, credit: G, note: `فاتورة شراء نقدية ${inv.number}` });
            }
        } else if (inv.type === 'purchase_return') {
            if (P > 0) {
                lines.push({ accountId: payAccId, debit: P, credit: 0, note: `استرداد نقدي لمرتجع شراء ${inv.number}` });
            }
            if (R > 0) {
                lines.push({ accountId: apAcc.id, debit: R, credit: 0, note: `تخفيض حساب مورد بمرتجع ${inv.number}`, partyType: 'supplier', partyId: inv.partyId });
            }
            if (stockNetPurchase > 0) {
                lines.push({ accountId: invAcc.id, debit: 0, credit: stockNetPurchase, note: `إرجاع بضاعة للمورد ${inv.number}` });
            }
            if (serviceNetPurchase > 0) {
                lines.push({ accountId: expAcc.id, debit: 0, credit: serviceNetPurchase, note: `عكس خدمة مرتجع شراء ${inv.number}` });
            }
            if (inv.taxAmount > 0) {
                lines.push({ accountId: vatInAcc.id, debit: 0, credit: inv.taxAmount, note: `عكس ضريبة مدخلات ${inv.number}` });
            }
        }

        const res = Accounting.createJournalEntry({
            date: inv.date,
            description: `${TYPE_META[inv.type].label} رقم ${inv.number}`,
            reference: inv.number,
            lines,
            sourceType: 'invoice',
            sourceId: inv.id,
            skipSave: true
        });
        if (!res.ok) {
            Accounting.removeStockMovementsBySource('invoice', inv.id);
            Accounting.recomputeInventory();
            return res;
        }
        Accounting.recomputeInventory();
        return { ok: true, isOutStock };
    }

    // نافذة إنشاء أو تعديل فاتورة
    function openInvoiceModal(invType = 'sales', invId = null, onSaved = null) {
        const db = Storage.getDb();
        const settings = Storage.getSettings();
        const meta = TYPE_META[invType] || TYPE_META.sales;
        const existing = invId ? db.invoices.find((i) => i.id === invId) : null;
        const partyList = meta.partyType === 'customer' ? db.customers : db.suppliers;
        const cashAccounts = Accounting.getCashAndBankAccounts();
        const activeTaxRates = db.taxRates.filter((t) => t.active);
        const defaultTaxRate = settings.taxEnabled ? Number(settings.defaultTaxRate || 0) : 0;
        const targetTaxRate = existing ? Number(existing.taxRate || 0) : defaultTaxRate;
        const hasTargetRate = targetTaxRate === 0 || activeTaxRates.some((t) => Number(t.rate) === targetTaxRate);

        let lineItems = existing
            ? existing.items.map((it) => ({ ...it }))
            : [{ productId: db.products[0] ? db.products[0].id : '', description: db.products[0] ? db.products[0].name : '', quantity: 1, unitPrice: db.products[0] ? (meta.partyType === 'customer' ? db.products[0].sellingPrice : db.products[0].purchasePrice) : 0 }];

        UI.openModal({
            title: existing ? `تعديل ${meta.label} (${existing.number})` : `إنشاء ${meta.label} جديدة`,
            size: 'xl',
            bodyHtml: `
                <form id="invoiceForm">
                    <div class="form-grid-3 mb-3">
                        <div class="form-group">
                            <label class="form-label">رقم الفاتورة</label>
                            <input type="text" class="form-control num" readonly value="${escapeHtml(existing ? existing.number : 'توليد تلقائي عند الحفظ')}">
                        </div>
                        <div class="form-group">
                            <label class="form-label">التاريخ<span class="req">*</span></label>
                            <input type="date" id="invDate" class="form-control" required value="${existing ? existing.date : getTodayIso()}">
                        </div>
                        <div class="form-group">
                            <label class="form-label">طريقة الدفع<span class="req">*</span></label>
                            <select id="invPaymentType" class="form-control">
                                <option value="cash" ${existing && existing.paymentType === 'cash' ? 'selected' : ''}>نقدي (مدفوع بالكامل)</option>
                                <option value="credit" ${existing && existing.paymentType === 'credit' ? 'selected' : ''}>آجل (على الحساب / جزئي)</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label class="form-label">${meta.partyType === 'customer' ? 'العميل' : 'المورد'}<span class="req" id="partyReqMark" style="display:none">*</span></label>
                            <select id="invPartyId" class="form-control">
                                <option value="">${meta.partyType === 'customer' ? '-- عميل نقدي عام --' : '-- مورد نقدي عام --'}</option>
                                ${partyList.map((p) => `<option value="${p.id}" ${existing && existing.partyId === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label class="form-label">حساب الدفع (الخزينة / البنك)</label>
                            <select id="invPayAccount" class="form-control">
                                ${UI.buildAccountOptionsHtml(cashAccounts, existing ? existing.paymentAccountId : (cashAccounts[0] ? cashAccounts[0].id : ''), '')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label class="form-label">الضريبة (VAT)</label>
                            <select id="invTaxRate" class="form-control">
                                <option value="0" ${targetTaxRate === 0 ? 'selected' : ''}>بدون ضريبة (0%)</option>
                                ${!hasTargetRate ? `<option value="${targetTaxRate}" selected>ضريبة مخصصة (${targetTaxRate}%)</option>` : ''}
                                ${activeTaxRates.map((t) => `<option value="${t.rate}" ${targetTaxRate === Number(t.rate) ? 'selected' : ''}>${escapeHtml(t.name)} (${t.rate}%)</option>`).join('')}
                            </select>
                        </div>
                    </div>

                    <div class="flex items-center justify-between mb-2">
                        <strong class="small">بنود الفاتورة</strong>
                        <button type="button" class="btn btn-secondary btn-xs" id="addInvLineBtn">${getIcon('plus')}<span>إضافة بند</span></button>
                    </div>
                    <div class="lines-table-wrap mb-3">
                        <table class="lines-table">
                            <thead>
                                <tr>
                                    <th style="width:36%">الصنف / الخدمة</th>
                                    <th style="width:20%">البيان</th>
                                    <th style="width:12%">الكمية</th>
                                    <th style="width:14%">السعر</th>
                                    <th style="width:13%">الإجمالي</th>
                                    <th style="width:5%"></th>
                                </tr>
                            </thead>
                            <tbody id="invLinesBody"></tbody>
                        </table>
                    </div>

                    <div class="grid grid-2">
                        <div class="form-grid">
                            <div class="form-group">
                                <label class="form-label">خصم الفاتورة (مبلغ)</label>
                                <input type="number" step="0.01" min="0" id="invDiscount" class="form-control" value="${existing ? existing.discountAmount : 0}">
                            </div>
                            <div class="form-group" id="invPaidWrap">
                                <label class="form-label">المبلغ المدفوع الآن</label>
                                <input type="number" step="0.01" min="0" id="invPaidAmount" class="form-control" value="${existing ? existing.paidAmount : 0}">
                            </div>
                            <div class="form-group span-2">
                                <label class="form-label">ملاحظات الفاتورة</label>
                                <textarea id="invNotes" class="form-control" rows="2">${escapeHtml(existing ? existing.notes : '')}</textarea>
                            </div>
                        </div>
                        <div class="totals-panel">
                            <div class="totals-row"><span>المجموع الفرعي:</span><strong id="invSubLbl" class="num">0.00</strong></div>
                            <div class="totals-row"><span>الخصم:</span><strong id="invDiscLbl" class="num text-warning">0.00</strong></div>
                            <div class="totals-row"><span>الضريبة المضافة:</span><strong id="invTaxLbl" class="num text-info">0.00</strong></div>
                            <div class="totals-row grand"><span>الإجمالي النهائي:</span><strong id="invTotalLbl" class="num text-primary-color">0.00</strong></div>
                            <div class="totals-row"><span>المتبقي على الحساب:</span><strong id="invRemLbl" class="num text-danger">0.00</strong></div>
                        </div>
                    </div>
                </form>
            `,
            footerHtml: `
                <button type="button" class="btn btn-primary" id="saveInvBtn">حفظ وترحيل الفاتورة</button>
                <button type="button" class="btn btn-secondary" id="cancelInvBtn">إلغاء</button>
            `,
            onOpen: (dialog) => {
                const linesBody = dialog.querySelector('#invLinesBody');
                const payTypeSel = dialog.querySelector('#invPaymentType');
                const partyReqMark = dialog.querySelector('#partyReqMark');
                const paidWrap = dialog.querySelector('#invPaidWrap');
                const paidInp = dialog.querySelector('#invPaidAmount');
                const discInp = dialog.querySelector('#invDiscount');
                const taxSel = dialog.querySelector('#invTaxRate');

                function calcTotals() {
                    let subtotal = 0;
                    for (const it of lineItems) {
                        subtotal = round2(subtotal + round2((Number(it.quantity) || 0) * (Number(it.unitPrice) || 0)));
                    }
                    const discount = round2(Math.min(subtotal, Math.max(0, Number(discInp.value) || 0)));
                    const net = round2(subtotal - discount);
                    const taxRate = Number(taxSel.value) || 0;
                    const taxAmount = round2((net * taxRate) / 100);
                    const total = round2(net + taxAmount);

                    if (payTypeSel.value === 'cash') {
                        paidInp.value = total;
                        paidWrap.classList.add('hidden');
                        partyReqMark.style.display = 'none';
                    } else {
                        paidWrap.classList.remove('hidden');
                        partyReqMark.style.display = 'inline';
                    }
                    const paid = round2(Math.min(total, Math.max(0, Number(paidInp.value) || 0)));
                    const remaining = round2(total - paid);

                    dialog.querySelector('#invSubLbl').textContent = formatMoney(subtotal);
                    dialog.querySelector('#invDiscLbl').textContent = formatMoney(discount);
                    dialog.querySelector('#invTaxLbl').textContent = formatMoney(taxAmount);
                    dialog.querySelector('#invTotalLbl').textContent = formatMoney(total);
                    dialog.querySelector('#invRemLbl').textContent = formatMoney(remaining);
                    return { subtotal, discount, taxRate, taxAmount, total, paid, remaining };
                }

                function renderLines() {
                    const prodOpts = (selId) => {
                        return `<option value="">-- بند يدوي / خدمة --</option>` + db.products.map((p) => {
                            const price = meta.partyType === 'customer' ? p.sellingPrice : p.purchasePrice;
                            const stockInfo = p.isService ? '(خدمة)' : `(متاح: ${formatNumber(p.quantity, 2)})`;
                            return `<option value="${p.id}" data-price="${price}" data-name="${escapeHtml(p.name)}" ${selId === p.id ? 'selected' : ''}>${escapeHtml(p.name)} ${stockInfo}</option>`;
                        }).join('');
                    };

                    linesBody.innerHTML = lineItems.map((it, idx) => `
                        <tr data-idx="${idx}">
                            <td><select class="form-control line-prod">${prodOpts(it.productId)}</select></td>
                            <td><input type="text" class="form-control line-desc" value="${escapeHtml(it.description || '')}" placeholder="وصف البند"></td>
                            <td><input type="number" step="0.01" min="0.01" class="form-control line-qty num" value="${it.quantity}"></td>
                            <td><input type="number" step="0.01" min="0" class="form-control line-price num" value="${it.unitPrice}"></td>
                            <td class="num fw-semibold line-sum">${formatMoney((Number(it.quantity) || 0) * (Number(it.unitPrice) || 0))}</td>
                            <td><button type="button" class="btn btn-outline-danger btn-xs line-del" ${lineItems.length <= 1 ? 'disabled' : ''}>×</button></td>
                        </tr>
                    `).join('');

                    linesBody.querySelectorAll('tr').forEach((tr) => {
                        const idx = Number(tr.dataset.idx);
                        tr.querySelector('.line-prod').addEventListener('change', (e) => {
                            const opt = e.target.selectedOptions[0];
                            lineItems[idx].productId = e.target.value;
                            if (opt && e.target.value) {
                                lineItems[idx].unitPrice = Number(opt.dataset.price) || 0;
                                lineItems[idx].description = opt.dataset.name || '';
                            }
                            renderLines();
                            calcTotals();
                        });
                        tr.querySelector('.line-desc').addEventListener('input', (e) => { lineItems[idx].description = e.target.value; });
                        tr.querySelector('.line-qty').addEventListener('input', (e) => {
                            lineItems[idx].quantity = Number(e.target.value) || 0;
                            tr.querySelector('.line-sum').textContent = formatMoney(lineItems[idx].quantity * lineItems[idx].unitPrice);
                            calcTotals();
                        });
                        tr.querySelector('.line-price').addEventListener('input', (e) => {
                            lineItems[idx].unitPrice = Number(e.target.value) || 0;
                            tr.querySelector('.line-sum').textContent = formatMoney(lineItems[idx].quantity * lineItems[idx].unitPrice);
                            calcTotals();
                        });
                        tr.querySelector('.line-del').addEventListener('click', () => {
                            if (lineItems.length <= 1) return;
                            lineItems.splice(idx, 1);
                            renderLines();
                            calcTotals();
                        });
                    });
                }

                renderLines();
                calcTotals();

                dialog.querySelector('#addInvLineBtn').addEventListener('click', () => {
                    lineItems.push({ productId: '', description: '', quantity: 1, unitPrice: 0 });
                    renderLines();
                    calcTotals();
                });
                payTypeSel.addEventListener('change', calcTotals);
                discInp.addEventListener('input', calcTotals);
                taxSel.addEventListener('change', calcTotals);
                paidInp.addEventListener('input', calcTotals);
                dialog.querySelector('#cancelInvBtn').addEventListener('click', UI.closeModal);

                dialog.querySelector('#saveInvBtn').addEventListener('click', (e) => {
                    Utils.lockSubmit(e.currentTarget, () => {
                        const date = dialog.querySelector('#invDate').value || getTodayIso();
                        const paymentType = payTypeSel.value;
                        const partyId = dialog.querySelector('#invPartyId').value || '';
                        const paymentAccountId = dialog.querySelector('#invPayAccount').value;
                        const notes = dialog.querySelector('#invNotes').value.trim();

                        if (paymentType === 'credit' && !partyId) {
                            return UI.showToast(`يجب اختيار ${meta.partyType === 'customer' ? 'عميل' : 'مورد'} عند إصدار فاتورة آجلة.`, 'error');
                        }
                        if (!paymentAccountId) {
                            return UI.showToast('يرجى اختيار حساب خزينة أو بنك.', 'error');
                        }
                        const validItems = lineItems.filter((it) => Number(it.quantity) > 0 && Number(it.unitPrice) >= 0 && (it.productId || (it.description || '').trim()));
                        if (validItems.length === 0) {
                            return UI.showToast('أضف بنداً واحداً صحيحاً على الأقل في الفاتورة.', 'error');
                        }

                        const totals = calcTotals();
                        if (totals.total <= 0) {
                            return UI.showToast('إجمالي الفاتورة يجب أن يكون أكبر من صفر.', 'error');
                        }

                        // التحقق من توفر الكمية في المخزون عند البيع أو مرتجع الشراء (قبل التعديل الفعلي)
                        if ((invType === 'sales' || invType === 'purchase_return') && !settings.allowNegativeStock) {
                            const backupMovements = existing ? db.stockMovements.filter((m) => m.sourceType === 'invoice' && m.sourceId === existing.id) : [];
                            if (existing) {
                                db.stockMovements = db.stockMovements.filter((m) => !(m.sourceType === 'invoice' && m.sourceId === existing.id));
                                Accounting.recomputeInventory();
                            }
                            const requestedByProd = new Map();
                            for (const it of validItems) {
                                if (!it.productId) continue;
                                requestedByProd.set(it.productId, round2((requestedByProd.get(it.productId) || 0) + Number(it.quantity)));
                            }
                            let stockErr = null;
                            for (const [pid, reqQty] of requestedByProd.entries()) {
                                const prod = db.products.find((p) => p.id === pid);
                                if (prod && !prod.isService && reqQty > prod.quantity) {
                                    stockErr = `الكمية المطلوبة للصنف "${prod.name}" (${reqQty}) تتجاوز المتاح بالمخزون (${prod.quantity}).`;
                                    break;
                                }
                            }
                            if (stockErr) {
                                if (existing) {
                                    db.stockMovements.push(...backupMovements);
                                    Accounting.recomputeInventory();
                                }
                                return UI.showToast(stockErr, 'error', 5000);
                            }
                        }

                        const prefix = settings[meta.prefixKey] || meta.defaultPrefix;
                        const invObj = existing || {
                            id: generateId('inv'),
                            number: Storage.getNextNumber(meta.counterKey, prefix),
                            type: invType,
                            partyType: meta.partyType,
                            status: 'active',
                            createdAt: new Date().toISOString()
                        };

                        Object.assign(invObj, {
                            date,
                            paymentType,
                            partyId,
                            paymentAccountId,
                            taxRate: totals.taxRate,
                            subtotal: totals.subtotal,
                            discountAmount: totals.discount,
                            taxAmount: totals.taxAmount,
                            total: totals.total,
                            paidAmount: totals.paid,
                            remainingAmount: totals.remaining,
                            notes,
                            items: validItems.map((it) => ({
                                productId: it.productId || '',
                                description: (it.description || '').trim(),
                                quantity: round2(it.quantity),
                                unitPrice: round2(it.unitPrice)
                            })),
                            updatedAt: new Date().toISOString()
                        });

                        if (!existing) {
                            db.invoices.push(invObj);
                        }

                        const postRes = postInvoiceAccountingAndStock(invObj);
                        if (!postRes.ok) {
                            if (!existing) db.invoices = db.invoices.filter((i) => i.id !== invObj.id);
                            return UI.showToast(postRes.error || 'تعذر ترحيل القيد المحاسبي للفاتورة.', 'error');
                        }

                        Storage.logActivity(existing ? 'update' : 'add', 'الفواتير المالية', `${existing ? 'تعديل' : 'إصدار'} ${meta.label} رقم ${invObj.number} بقيمة ${formatMoney(invObj.total)}`);
                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        UI.closeModal();
                        UI.showToast(`تم حفظ وترحيل ${meta.label} بنجاح.`, 'success');
                        if (typeof onSaved === 'function') onSaved(invObj);
                    });
                });
            }
        });
    }

    // إلغاء فاتورة وعكس جميع آثارها المحاسبية والمخزنية
    function cancelInvoice(invId, onDone) {
        const db = Storage.getDb();
        const inv = db.invoices.find((i) => i.id === invId);
        if (!inv) return;
        UI.confirmDialog({
            title: 'إلغاء فاتورة',
            message: `هل أنت متأكد من إلغاء ${TYPE_META[inv.type].label} رقم ${inv.number}؟ سيتم عكس القيد المحاسبي وحركات المخزون المرتبطة بها تلقائياً.`,
            confirmText: 'نعم، ألغِ الفاتورة',
            onConfirm: () => {
                inv.status = 'cancelled';
                inv.cancelledAt = new Date().toISOString();
                Accounting.removeJournalBySource('invoice', inv.id);
                Accounting.removeStockMovementsBySource('invoice', inv.id);
                Accounting.recomputeInventory();
                Storage.logActivity('update', 'الفواتير المالية', `إلغاء ${TYPE_META[inv.type].label} رقم ${inv.number}`);
                Storage.saveDatabase();
                UI.refreshShellChrome();
                UI.showToast('تم إلغاء الفاتورة وعكس آثارها بنجاح.', 'success');
                if (typeof onDone === 'function') onDone();
            }
        });
    }

    // حذف فاتورة نهائياً بعد التأكيد
    function deleteInvoice(invId, onDone) {
        const db = Storage.getDb();
        const inv = db.invoices.find((i) => i.id === invId);
        if (!inv) return;
        UI.confirmDialog({
            title: 'حذف فاتورة نهائياً',
            message: `هل أنت متأكد من حذف ${TYPE_META[inv.type].label} رقم ${inv.number}؟ سيتم حذف قيدها وحركات مخزونها وإعادة حساب جميع الأرصدة.`,
            confirmText: 'نعم، احذف نهائياً',
            onConfirm: () => {
                Accounting.removeJournalBySource('invoice', inv.id);
                Accounting.removeStockMovementsBySource('invoice', inv.id);
                db.invoices = db.invoices.filter((i) => i.id !== invId);
                Accounting.recomputeInventory();
                Storage.logActivity('delete', 'الفواتير المالية', `حذف ${TYPE_META[inv.type].label} رقم ${inv.number}`);
                Storage.saveDatabase();
                UI.refreshShellChrome();
                UI.showToast('تم حذف الفاتورة وتحديث الأرصدة والتقارير.', 'success');
                if (typeof onDone === 'function') onDone();
            }
        });
    }

    // طباعة الفاتورة بتصميم احترافي نظيف
    function printInvoice(invId) {
        const db = Storage.getDb();
        const inv = db.invoices.find((i) => i.id === invId);
        if (!inv) return;
        const meta = TYPE_META[inv.type];
        const partyList = inv.partyType === 'customer' ? db.customers : db.suppliers;
        const party = partyList.find((p) => p.id === inv.partyId);

        const bodyHtml = `
            <div class="print-info-grid">
                <div><strong>${inv.partyType === 'customer' ? 'العميل' : 'المورد'}:</strong> ${escapeHtml(party ? party.name : (inv.partyType === 'customer' ? 'عميل نقدي' : 'مورد نقدي'))}</div>
                <div><strong>طريقة الدفع:</strong> ${inv.paymentType === 'cash' ? 'نقدي' : 'آجل'}</div>
                ${party && party.phone ? `<div><strong>الهاتف:</strong> <span class="num">${escapeHtml(party.phone)}</span></div>` : '<div></div>'}
                <div><strong>الحالة:</strong> ${inv.status === 'cancelled' ? 'ملغاة' : 'معتمدة'}</div>
            </div>
            <table class="print-table">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>الوصف / الصنف</th>
                        <th>الكمية</th>
                        <th>سعر الوحدة</th>
                        <th>الإجمالي</th>
                    </tr>
                </thead>
                <tbody>
                    ${inv.items.map((it, i) => `
                        <tr>
                            <td class="num">${i + 1}</td>
                            <td>${escapeHtml(it.description || 'بند')}</td>
                            <td class="num">${formatNumber(it.quantity, 2)}</td>
                            <td class="num">${formatMoney(it.unitPrice)}</td>
                            <td class="num">${formatMoney(it.quantity * it.unitPrice)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
            <div class="print-totals">
                <div class="print-totals-row"><span>المجموع الفرعي:</span><span class="num">${formatMoney(inv.subtotal)}</span></div>
                ${inv.discountAmount > 0 ? `<div class="print-totals-row"><span>الخصم:</span><span class="num">${formatMoney(inv.discountAmount)}</span></div>` : ''}
                ${inv.taxAmount > 0 ? `<div class="print-totals-row"><span>الضريبة (${inv.taxRate}%):</span><span class="num">${formatMoney(inv.taxAmount)}</span></div>` : ''}
                <div class="print-totals-row grand"><span>الإجمالي النهائي:</span><span class="num">${formatMoney(inv.total)}</span></div>
                <div class="print-totals-row"><span>المدفوع:</span><span class="num">${formatMoney(inv.paidAmount)}</span></div>
                <div class="print-totals-row"><span>المتبقي:</span><span class="num">${formatMoney(inv.remainingAmount)}</span></div>
            </div>
            ${inv.notes ? `<div style="margin-top:12px"><strong>ملاحظات:</strong> ${escapeHtml(inv.notes)}</div>` : ''}
        `;
        UI.printDocument({ title: meta.label, docNumber: inv.number, docDate: inv.date, bodyHtml });
    }

    global.AccountingApp.Modules = global.AccountingApp.Modules || {};
    global.AccountingApp.Modules.Invoices = {
        render,
        openInvoiceModal,
        printInvoice
    };
})(window);
