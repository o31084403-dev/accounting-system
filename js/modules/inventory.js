/* وحدة إدارة المخزون والأصناف والتصنيفات وحركات الوارد والصادر */
(function (global) {
    'use strict';

    const { Utils, Storage, Accounting, UI } = global.AccountingApp;
    const { escapeHtml, formatMoney, formatNumber, generateId, getTodayIso, getIcon, round2 } = Utils;

    let activeTab = 'products';
    const state = {
        search: '',
        categoryFilter: '',
        stockFilter: '',
        sort: { key: 'name', dir: 'asc' },
        page: 1
    };

    // عرض واجهة إدارة المخزون
    function render(container) {
        Accounting.recomputeInventory();
        const db = Storage.getDb();
        const totalValue = Accounting.getInventoryTotalValue();
        const lowItems = Accounting.getLowStockProducts();
        const stockedCount = db.products.filter((p) => !p.isService).length;
        const serviceCount = db.products.filter((p) => p.isService).length;

        container.innerHTML = `
            <div class="grid grid-kpi mb-3">
                <div class="kpi-card accent-blue">
                    <div class="kpi-top"><span class="kpi-label">عدد الأصناف المخزنية</span><span class="kpi-icon">${getIcon('box')}</span></div>
                    <div class="kpi-value num">${stockedCount}</div>
                    <div class="kpi-meta">${serviceCount} خدمة غير مخزنية</div>
                </div>
                <div class="kpi-card accent-info">
                    <div class="kpi-top"><span class="kpi-label">إجمالي قيمة المخزون</span><span class="kpi-icon">${getIcon('wallet')}</span></div>
                    <div class="kpi-value num">${formatMoney(totalValue)}</div>
                    <div class="kpi-meta">وفق متوسط التكلفة المرجح</div>
                </div>
                <div class="kpi-card ${lowItems.length > 0 ? 'accent-red' : 'accent-green'}">
                    <div class="kpi-top"><span class="kpi-label">تنبيهات انخفاض المخزون</span><span class="kpi-icon">${getIcon('alert')}</span></div>
                    <div class="kpi-value num">${lowItems.length}</div>
                    <div class="kpi-meta">أصناف عند أو دون الحد الأدنى</div>
                </div>
                <div class="kpi-card accent-amber">
                    <div class="kpi-top"><span class="kpi-label">عدد التصنيفات</span><span class="kpi-icon">${getIcon('tree')}</span></div>
                    <div class="kpi-value num">${db.categories.length}</div>
                    <div class="kpi-meta">مجموعات تنظيم المنتجات</div>
                </div>
            </div>

            <div class="tabs">
                <button type="button" class="tab-btn ${activeTab === 'products' ? 'active' : ''}" data-tab="products">المنتجات والأصناف</button>
                <button type="button" class="tab-btn ${activeTab === 'categories' ? 'active' : ''}" data-tab="categories">التصنيفات</button>
                <button type="button" class="tab-btn ${activeTab === 'movements' ? 'active' : ''}" data-tab="movements">حركات المخزون</button>
            </div>

            <div id="inventoryTabContent"></div>
        `;

        container.querySelectorAll('[data-tab]').forEach((btn) => {
            btn.addEventListener('click', () => {
                activeTab = btn.dataset.tab;
                render(container);
            });
        });

        const tabWrap = container.querySelector('#inventoryTabContent');
        if (activeTab === 'products') renderProductsTab(tabWrap, container);
        else if (activeTab === 'categories') renderCategoriesTab(tabWrap, container);
        else renderMovementsTab(tabWrap, container);
    }

    // تبويب المنتجات والأصناف
    function renderProductsTab(tabWrap, rootContainer) {
        const db = Storage.getDb();
        const catMap = new Map(db.categories.map((c) => [c.id, c.name]));

        tabWrap.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <div>
                        <div class="card-title">دليل المنتجات والخدمات</div>
                        <div class="card-subtitle">تتبع الكميات المتوفرة وأسعار الشراء والبيع وتنبيهات النفاد</div>
                    </div>
                    <div class="toolbar-actions">
                        <button type="button" class="btn btn-secondary btn-sm" id="addMovementBtn">حركة مخزون يدوية</button>
                        <button type="button" class="btn btn-secondary btn-sm" id="exportInvCsvBtn">${getIcon('download')}<span>تصدير CSV</span></button>
                        <button type="button" class="btn btn-primary btn-sm" id="addProductBtn">${getIcon('plus')}<span>إضافة صنف</span></button>
                    </div>
                </div>
                <div class="card-body">
                    <div class="toolbar">
                        <div class="toolbar-filters">
                            <div class="search-input-wrap">
                                ${getIcon('search')}
                                <input type="text" id="prodSearchInput" class="form-control" placeholder="ابحث بالاسم أو الكود..." value="${escapeHtml(state.search)}">
                            </div>
                            <select id="prodCatFilter" class="form-control" style="width:auto;min-width:150px">
                                <option value="">كل التصنيفات</option>
                                ${db.categories.map((c) => `<option value="${c.id}" ${state.categoryFilter === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
                            </select>
                            <select id="prodStockFilter" class="form-control" style="width:auto;min-width:150px">
                                <option value="">كل الحالات</option>
                                <option value="low" ${state.stockFilter === 'low' ? 'selected' : ''}>مخزون منخفض / نافد</option>
                                <option value="service" ${state.stockFilter === 'service' ? 'selected' : ''}>خدمات فقط</option>
                            </select>
                        </div>
                    </div>
                    <div id="productsTableWrap"></div>
                </div>
            </div>
        `;

        function draw() {
            const q = state.search.trim().toLowerCase();
            const defaultMin = Number(Storage.getSettings().defaultLowStockThreshold) || 5;
            let rows = db.products.map((p) => ({
                ...p,
                categoryName: catMap.get(p.categoryId) || 'غير مصنف',
                effectiveCost: round2(p.avgCost !== undefined ? p.avgCost : p.purchasePrice),
                stockValue: p.isService ? 0 : round2(Math.max(0, p.quantity) * round2(p.avgCost !== undefined ? p.avgCost : p.purchasePrice)),
                threshold: p.minStock !== undefined && p.minStock !== '' ? Number(p.minStock) : defaultMin
            }));
            if (q) rows = rows.filter((r) => (r.name || '').toLowerCase().includes(q) || (r.sku || '').toLowerCase().includes(q));
            if (state.categoryFilter) rows = rows.filter((r) => r.categoryId === state.categoryFilter);
            if (state.stockFilter === 'low') rows = rows.filter((r) => !r.isService && r.quantity <= r.threshold);
            if (state.stockFilter === 'service') rows = rows.filter((r) => r.isService);
            rows = UI.sortRows(rows, state.sort);

            UI.renderDataTable(tabWrap.querySelector('#productsTableWrap'), {
                rows,
                sortState: state.sort,
                page: state.page,
                emptyTitle: 'لا توجد أصناف مسجلة',
                emptyText: 'أضف منتجاتك أو خدماتك لبدء استخدامها في الفواتير وتتبع المخزون.',
                columns: [
                    { label: 'الكود', sortKey: 'sku', render: (r) => `<span class="num text-muted">${escapeHtml(r.sku || '—')}</span>` },
                    { label: 'اسم الصنف', sortKey: 'name', render: (r) => `<div class="fw-semibold">${escapeHtml(r.name)}</div>${r.isService ? '<span class="badge badge-info">خدمة</span>' : ''}` },
                    { label: 'التصنيف', sortKey: 'categoryName', render: (r) => escapeHtml(r.categoryName) },
                    { label: 'سعر الشراء / التكلفة', sortKey: 'effectiveCost', render: (r) => `<span class="num">${formatMoney(r.effectiveCost)}</span>` },
                    { label: 'سعر البيع', sortKey: 'sellingPrice', render: (r) => `<span class="num text-success">${formatMoney(r.sellingPrice)}</span>` },
                    {
                        label: 'الكمية المتاحة',
                        sortKey: 'quantity',
                        render: (r) => {
                            if (r.isService) return '<span class="text-muted">—</span>';
                            const cls = r.quantity <= 0 ? 'badge-red' : r.quantity <= r.threshold ? 'badge-amber' : 'badge-green';
                            return `<span class="badge ${cls} num">${formatNumber(r.quantity, 2)} ${escapeHtml(r.unit || 'قطعة')}</span>`;
                        }
                    },
                    { label: 'قيمة المخزون', sortKey: 'stockValue', render: (r) => r.isService ? '—' : `<span class="num fw-semibold">${formatMoney(r.stockValue)}</span>` },
                    {
                        label: 'إجراءات',
                        render: (r) => `
                            <div class="row-actions">
                                <button type="button" class="btn btn-ghost btn-xs" data-act="edit" data-id="${r.id}">${getIcon('edit')}</button>
                                <button type="button" class="btn btn-outline-danger btn-xs" data-act="delete" data-id="${r.id}">${getIcon('trash')}</button>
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

            tabWrap.querySelectorAll('[data-act="edit"]').forEach((b) => {
                b.addEventListener('click', () => openProductModal(b.dataset.id, () => render(rootContainer)));
            });
            tabWrap.querySelectorAll('[data-act="delete"]').forEach((b) => {
                b.addEventListener('click', () => deleteProduct(b.dataset.id, () => render(rootContainer)));
            });
        }

        draw();

        tabWrap.querySelector('#prodSearchInput').addEventListener('input', (e) => { state.search = e.target.value; state.page = 1; draw(); });
        tabWrap.querySelector('#prodCatFilter').addEventListener('change', (e) => { state.categoryFilter = e.target.value; state.page = 1; draw(); });
        tabWrap.querySelector('#prodStockFilter').addEventListener('change', (e) => { state.stockFilter = e.target.value; state.page = 1; draw(); });
        tabWrap.querySelector('#addProductBtn').addEventListener('click', () => openProductModal(null, () => render(rootContainer)));
        tabWrap.querySelector('#addMovementBtn').addEventListener('click', () => openMovementModal(() => render(rootContainer)));
        tabWrap.querySelector('#exportInvCsvBtn').addEventListener('click', () => {
            const rows = db.products.map((p) => [
                p.sku || '', p.name, catMap.get(p.categoryId) || '', p.isService ? 'خدمة' : 'منتج',
                p.avgCost !== undefined ? p.avgCost : p.purchasePrice, p.sellingPrice, p.isService ? '' : p.quantity,
                p.isService ? 0 : round2(Math.max(0, p.quantity) * (p.avgCost !== undefined ? p.avgCost : p.purchasePrice))
            ]);
            Utils.exportToCsv(`inventory_${getTodayIso()}.csv`, ['الكود', 'الاسم', 'التصنيف', 'النوع', 'التكلفة', 'سعر البيع', 'الكمية', 'قيمة المخزون'], rows);
            UI.showToast('تم تصدير تقرير المخزون.', 'success');
        });
    }

    // تبويب التصنيفات
    function renderCategoriesTab(tabWrap, rootContainer) {
        const db = Storage.getDb();
        tabWrap.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <div class="card-title">تصنيفات المنتجات والخدمات</div>
                    <button type="button" class="btn btn-primary btn-sm" id="addCatBtn">${getIcon('plus')}<span>تصنيف جديد</span></button>
                </div>
                <div class="card-body">
                    <div id="catTableWrap"></div>
                </div>
            </div>
        `;
        UI.renderDataTable(tabWrap.querySelector('#catTableWrap'), {
            rows: db.categories.map((c) => ({ ...c, count: db.products.filter((p) => p.categoryId === c.id).length })),
            emptyTitle: 'لا توجد تصنيفات بعد',
            emptyText: 'أضف تصنيفات لتنظيم أصنافك وخدماتك.',
            columns: [
                { label: 'اسم التصنيف', render: (r) => `<span class="fw-semibold">${escapeHtml(r.name)}</span>` },
                { label: 'الوصف', render: (r) => escapeHtml(r.description || '—') },
                { label: 'عدد الأصناف', render: (r) => `<span class="badge badge-blue num">${r.count}</span>` },
                {
                    label: 'إجراءات',
                    render: (r) => `
                        <div class="row-actions">
                            <button type="button" class="btn btn-ghost btn-xs" data-edit-cat="${r.id}">${getIcon('edit')}</button>
                            <button type="button" class="btn btn-outline-danger btn-xs" data-del-cat="${r.id}">${getIcon('trash')}</button>
                        </div>
                    `
                }
            ]
        });

        tabWrap.querySelector('#addCatBtn').addEventListener('click', () => openCategoryModal(null, () => render(rootContainer)));
        tabWrap.querySelectorAll('[data-edit-cat]').forEach((b) => b.addEventListener('click', () => openCategoryModal(b.dataset.editCat, () => render(rootContainer))));
        tabWrap.querySelectorAll('[data-del-cat]').forEach((b) => {
            b.addEventListener('click', () => {
                const cat = db.categories.find((c) => c.id === b.dataset.delCat);
                if (!cat) return;
                if (db.products.some((p) => p.categoryId === cat.id)) {
                    return UI.showToast('لا يمكن حذف تصنيف مرتبط بمنتجات قائمة.', 'error');
                }
                UI.confirmDialog({
                    title: 'حذف تصنيف',
                    message: `هل تريد حذف التصنيف "${cat.name}"؟`,
                    onConfirm: () => {
                        db.categories = db.categories.filter((c) => c.id !== cat.id);
                        Storage.logActivity('delete', 'المخزون', `حذف التصنيف: ${cat.name}`);
                        Storage.saveDatabase();
                        render(rootContainer);
                    }
                });
            });
        });
    }

    // تبويب سجل حركات المخزون
    function renderMovementsTab(tabWrap, rootContainer) {
        const db = Storage.getDb();
        const prodMap = new Map(db.products.map((p) => [p.id, p]));
        const rows = [...db.stockMovements].sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')));

        tabWrap.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <div>
                        <div class="card-title">سجل حركات المخزون (الوارد والصادر)</div>
                        <div class="card-subtitle">جميع الحركات الناتجة عن الفواتير أو التسويات اليدوية</div>
                    </div>
                    <button type="button" class="btn btn-primary btn-sm" id="newMvBtn">${getIcon('plus')}<span>تسجيل حركة يدوية</span></button>
                </div>
                <div class="card-body">
                    <div id="mvTableWrap"></div>
                </div>
            </div>
        `;

        UI.renderDataTable(tabWrap.querySelector('#mvTableWrap'), {
            rows,
            emptyTitle: 'لا توجد حركات مخزنية بعد',
            emptyText: 'ستظهر هنا تلقائياً جميع حركات الفواتير والتسويات المخزنية.',
            columns: [
                { label: 'التاريخ', render: (r) => `<span class="num">${escapeHtml(r.date)}</span>` },
                { label: 'الصنف', render: (r) => escapeHtml((prodMap.get(r.productId) || {}).name || 'صنف محذوف') },
                { label: 'نوع الحركة', render: (r) => r.direction === 'in' ? '<span class="badge badge-green">وارد (+)</span>' : '<span class="badge badge-red">صادر (-)</span>' },
                { label: 'الكمية', render: (r) => `<span class="num fw-bold">${formatNumber(r.quantity, 2)}</span>` },
                { label: 'تكلفة الوحدة', render: (r) => `<span class="num">${formatMoney(r.unitCost)}</span>` },
                { label: 'المصدر / البيان', render: (r) => escapeHtml(r.note || r.sourceType || '—') },
                {
                    label: 'إجراء',
                    render: (r) => r.sourceType === 'manual'
                        ? `<button type="button" class="btn btn-outline-danger btn-xs" data-del-mv="${r.id}">${getIcon('trash')}</button>`
                        : '<span class="small text-muted">مرتبط بفاتورة</span>'
                }
            ]
        });

        tabWrap.querySelector('#newMvBtn').addEventListener('click', () => openMovementModal(() => render(rootContainer)));
        tabWrap.querySelectorAll('[data-del-mv]').forEach((b) => {
            b.addEventListener('click', () => {
                const mv = db.stockMovements.find((m) => m.id === b.dataset.delMv);
                if (!mv) return;
                UI.confirmDialog({
                    title: 'حذف حركة مخزنية',
                    message: 'سيتم حذف الحركة المخزنية والقيد المحاسبي المرتبط بها وإعادة احتساب الكميات. هل تريد المتابعة؟',
                    onConfirm: () => {
                        Accounting.removeJournalBySource('stock_movement', mv.id);
                        db.stockMovements = db.stockMovements.filter((m) => m.id !== mv.id);
                        Accounting.recomputeInventory();
                        Storage.logActivity('delete', 'المخزون', `حذف حركة مخزون يدوية: ${mv.note || ''}`);
                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        render(rootContainer);
                    }
                });
            });
        });
    }

    // نافذة إضافة/تعديل تصنيف
    function openCategoryModal(catId = null, onSaved = null) {
        const db = Storage.getDb();
        const existing = catId ? db.categories.find((c) => c.id === catId) : null;
        UI.openModal({
            title: existing ? 'تعديل تصنيف' : 'إضافة تصنيف جديد',
            size: 'sm',
            bodyHtml: `
                <form id="catForm" class="form-grid">
                    <div class="form-group span-2">
                        <label class="form-label">اسم التصنيف<span class="req">*</span></label>
                        <input type="text" name="name" class="form-control" required value="${escapeHtml(existing ? existing.name : '')}">
                    </div>
                    <div class="form-group span-2">
                        <label class="form-label">الوصف</label>
                        <textarea name="description" class="form-control" rows="2">${escapeHtml(existing ? existing.description : '')}</textarea>
                    </div>
                </form>
            `,
            footerHtml: `
                <button type="button" class="btn btn-primary" id="saveCatBtn">حفظ</button>
                <button type="button" class="btn btn-secondary" id="cancelCatBtn">إلغاء</button>
            `,
            onOpen: (dialog) => {
                dialog.querySelector('#cancelCatBtn').addEventListener('click', UI.closeModal);
                dialog.querySelector('#saveCatBtn').addEventListener('click', () => {
                    const form = dialog.querySelector('#catForm');
                    if (!form.reportValidity()) return;
                    const fd = new FormData(form);
                    const name = (fd.get('name') || '').trim();
                    if (existing) {
                        existing.name = name;
                        existing.description = (fd.get('description') || '').trim();
                        Storage.logActivity('update', 'المخزون', `تعديل التصنيف: ${name}`);
                    } else {
                        db.categories.push({ id: generateId('cat'), name, description: (fd.get('description') || '').trim() });
                        Storage.logActivity('add', 'المخزون', `إضافة تصنيف جديد: ${name}`);
                    }
                    Storage.saveDatabase();
                    UI.closeModal();
                    UI.showToast('تم حفظ التصنيف بنجاح.', 'success');
                    if (typeof onSaved === 'function') onSaved();
                });
            }
        });
    }

    // نافذة إضافة أو تعديل منتج/خدمة
    function openProductModal(prodId = null, onSaved = null) {
        const db = Storage.getDb();
        const existing = prodId ? db.products.find((p) => p.id === prodId) : null;
        const defaultMin = Storage.getSettings().defaultLowStockThreshold || 5;

        UI.openModal({
            title: existing ? 'تعديل صنف' : 'إضافة صنف / خدمة جديدة',
            bodyHtml: `
                <form id="productForm" class="form-grid">
                    <div class="form-group span-2">
                        <label class="checkbox-row">
                            <input type="checkbox" name="isService" id="prodIsService" ${existing && existing.isService ? 'checked' : ''}>
                            <span>هذا الصنف عبارة عن <strong>خدمة</strong> (لا يخضع لتتبع كمية المخزون)</span>
                        </label>
                    </div>
                    <div class="form-group">
                        <label class="form-label">اسم الصنف / الخدمة<span class="req">*</span></label>
                        <input type="text" name="name" class="form-control" required value="${escapeHtml(existing ? existing.name : '')}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">الرمز / الكود (SKU)</label>
                        <input type="text" name="sku" class="form-control" value="${escapeHtml(existing ? existing.sku : '')}" placeholder="مثال: PRD-001">
                    </div>
                    <div class="form-group">
                        <label class="form-label">التصنيف</label>
                        <select name="categoryId" class="form-control">
                            <option value="">-- بدون تصنيف --</option>
                            ${db.categories.map((c) => `<option value="${c.id}" ${existing && existing.categoryId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">وحدة القياس</label>
                        <input type="text" name="unit" class="form-control" value="${escapeHtml(existing ? existing.unit : 'قطعة')}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">سعر الشراء / التكلفة<span class="req">*</span></label>
                        <input type="number" step="0.01" min="0" name="purchasePrice" class="form-control" required value="${existing ? existing.purchasePrice : 0}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">سعر البيع<span class="req">*</span></label>
                        <input type="number" step="0.01" min="0" name="sellingPrice" class="form-control" required value="${existing ? existing.sellingPrice : 0}">
                    </div>
                    <div class="form-group stock-only">
                        <label class="form-label">الرصيد الافتتاحي (كمية)</label>
                        <input type="number" step="0.01" min="0" name="openingQty" class="form-control" value="${existing ? (existing.openingQty || 0) : 0}">
                        <span class="form-hint">يُنشئ قيداً افتتاحياً متوازناً (المخزون ← رأس المال).</span>
                    </div>
                    <div class="form-group stock-only">
                        <label class="form-label">حد التنبيه (المخزون الأدنى)</label>
                        <input type="number" step="1" min="0" name="minStock" class="form-control" value="${existing && existing.minStock !== undefined ? existing.minStock : defaultMin}">
                    </div>
                    <div class="form-group span-2">
                        <label class="form-label">وصف / ملاحظات</label>
                        <textarea name="description" class="form-control" rows="2">${escapeHtml(existing ? existing.description : '')}</textarea>
                    </div>
                </form>
            `,
            footerHtml: `
                <button type="button" class="btn btn-primary" id="saveProductBtn">حفظ الصنف</button>
                <button type="button" class="btn btn-secondary" id="cancelProductBtn">إلغاء</button>
            `,
            onOpen: (dialog) => {
                const isSrv = dialog.querySelector('#prodIsService');
                const toggleStockFields = () => {
                    dialog.querySelectorAll('.stock-only').forEach((el) => el.classList.toggle('hidden', isSrv.checked));
                };
                toggleStockFields();
                isSrv.addEventListener('change', toggleStockFields);
                dialog.querySelector('#cancelProductBtn').addEventListener('click', UI.closeModal);
                dialog.querySelector('#saveProductBtn').addEventListener('click', (e) => {
                    Utils.lockSubmit(e.currentTarget, () => {
                        const form = dialog.querySelector('#productForm');
                        if (!form.reportValidity()) return;
                        const fd = new FormData(form);
                        const name = (fd.get('name') || '').trim();
                        const sku = (fd.get('sku') || '').trim();
                        if (sku) {
                            const dupSku = db.products.find((p) => (p.sku || '').toLowerCase() === sku.toLowerCase() && p.id !== prodId);
                            if (dupSku) return UI.showToast('كود الصنف (SKU) مستخدم لصنف آخر بالفعل.', 'warning');
                        }
                        const isService = isSrv.checked;
                        const purchasePrice = round2(Math.max(0, Number(fd.get('purchasePrice')) || 0));
                        const sellingPrice = round2(Math.max(0, Number(fd.get('sellingPrice')) || 0));
                        const openingQty = isService ? 0 : round2(Math.max(0, Number(fd.get('openingQty')) || 0));
                        const openingCost = purchasePrice;
                        const minStock = Math.max(0, parseInt(fd.get('minStock'), 10) || 0);

                        const payload = {
                            name, sku, isService,
                            categoryId: fd.get('categoryId') || '',
                            unit: (fd.get('unit') || 'قطعة').trim(),
                            purchasePrice, sellingPrice,
                            openingQty, openingCost, minStock,
                            description: (fd.get('description') || '').trim()
                        };

                        let target;
                        if (existing) {
                            Object.assign(existing, payload, { updatedAt: new Date().toISOString() });
                            target = existing;
                            Storage.logActivity('update', 'المخزون', `تعديل الصنف: ${name}`);
                        } else {
                            target = {
                                id: generateId('prd'),
                                ...payload,
                                quantity: openingQty,
                                avgCost: openingCost,
                                createdAt: new Date().toISOString(),
                                updatedAt: new Date().toISOString()
                            };
                            db.products.push(target);
                            Storage.logActivity('add', 'المخزون', `إضافة صنف جديد: ${name}`);
                        }

                        // مزامنة القيد المحاسبي للرصيد الافتتاحي للمخزون
                        Accounting.removeJournalBySource('product_opening', target.id);
                        const openingValue = round2(openingQty * openingCost);
                        if (!isService && openingValue > 0) {
                            const invAcc = Accounting.getAccountByKey('inventory');
                            const capAcc = Accounting.getAccountByKey('capital');
                            if (invAcc && capAcc) {
                                Accounting.createJournalEntry({
                                    date: target.createdAt.slice(0, 10),
                                    description: `رصيد مخزون افتتاحي للصنف: ${name}`,
                                    lines: [
                                        { accountId: invAcc.id, debit: openingValue, credit: 0, note: `${openingQty} × ${openingCost}` },
                                        { accountId: capAcc.id, debit: 0, credit: openingValue, note: `رصيد افتتاحي للصنف ${name}` }
                                    ],
                                    sourceType: 'product_opening',
                                    sourceId: target.id,
                                    skipSave: true
                                });
                            }
                        }

                        Accounting.recomputeInventory();
                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        UI.closeModal();
                        UI.showToast('تم حفظ الصنف بنجاح.', 'success');
                        if (typeof onSaved === 'function') onSaved(target);
                    });
                });
            }
        });
    }

    // نافذة تسجيل حركة مخزون يدوية متصلة بالمحاسبة
    function openMovementModal(onSaved = null) {
        const db = Storage.getDb();
        const stockProducts = db.products.filter((p) => !p.isService);
        if (stockProducts.length === 0) {
            return UI.showToast('يرجى إضافة صنف مخزني واحد على الأقل أولاً.', 'warning');
        }
        const contraAccounts = Accounting.getPostableAccounts().filter((a) => ['equity', 'revenue', 'expense'].includes(a.type));

        UI.openModal({
            title: 'تسجيل حركة مخزون يدوية',
            bodyHtml: `
                <form id="mvForm" class="form-grid">
                    <div class="form-group">
                        <label class="form-label">الصنف<span class="req">*</span></label>
                        <select name="productId" id="mvProductSelect" class="form-control" required>
                            ${stockProducts.map((p) => `<option value="${p.id}" data-cost="${p.avgCost !== undefined ? p.avgCost : p.purchasePrice}">${escapeHtml(p.name)} (المتاح: ${formatNumber(p.quantity, 2)})</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">نوع الحركة<span class="req">*</span></label>
                        <select name="direction" class="form-control" required>
                            <option value="in">وارد إلى المخزون (إضافة / جرد زيادة)</option>
                            <option value="out">صادر من المخزون (تالف / عجز جرد)</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">الكمية<span class="req">*</span></label>
                        <input type="number" step="0.01" min="0.01" name="quantity" class="form-control" required value="1">
                    </div>
                    <div class="form-group">
                        <label class="form-label">تكلفة الوحدة<span class="req">*</span></label>
                        <input type="number" step="0.01" min="0" name="unitCost" id="mvUnitCost" class="form-control" required value="${stockProducts[0].avgCost !== undefined ? stockProducts[0].avgCost : stockProducts[0].purchasePrice}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">التاريخ<span class="req">*</span></label>
                        <input type="date" name="date" class="form-control" required value="${getTodayIso()}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">الحساب المقابل للتسوية<span class="req">*</span></label>
                        <select name="contraAccountId" class="form-control" required>
                            ${UI.buildAccountOptionsHtml(contraAccounts, (Accounting.getAccountByKey('other_expense') || {}).id || '', '')}
                        </select>
                    </div>
                    <div class="form-group span-2">
                        <label class="form-label">البيان / سبب الحركة<span class="req">*</span></label>
                        <input type="text" name="note" class="form-control" required placeholder="مثال: تسوية جردية / إتلاف بضاعة تالفة">
                    </div>
                </form>
            `,
            footerHtml: `
                <button type="button" class="btn btn-primary" id="saveMvBtn">تسجيل الحركة</button>
                <button type="button" class="btn btn-secondary" id="cancelMvBtn">إلغاء</button>
            `,
            onOpen: (dialog) => {
                const pSel = dialog.querySelector('#mvProductSelect');
                const cInp = dialog.querySelector('#mvUnitCost');
                pSel.addEventListener('change', () => {
                    const opt = pSel.selectedOptions[0];
                    if (opt) cInp.value = opt.dataset.cost || 0;
                });
                dialog.querySelector('#cancelMvBtn').addEventListener('click', UI.closeModal);
                dialog.querySelector('#saveMvBtn').addEventListener('click', (e) => {
                    Utils.lockSubmit(e.currentTarget, () => {
                        const form = dialog.querySelector('#mvForm');
                        if (!form.reportValidity()) return;
                        const fd = new FormData(form);
                        const product = db.products.find((p) => p.id === fd.get('productId'));
                        const direction = fd.get('direction');
                        const quantity = round2(Number(fd.get('quantity')) || 0);
                        const unitCost = round2(Number(fd.get('unitCost')) || 0);
                        const date = fd.get('date');
                        const note = (fd.get('note') || '').trim();
                        const contraAccountId = fd.get('contraAccountId');

                        if (direction === 'out' && !Storage.getSettings().allowNegativeStock && quantity > product.quantity) {
                            return UI.showToast(`الكمية المطلوبة (${quantity}) أكبر من المتاح بالمخزون (${product.quantity}).`, 'error');
                        }

                        const mv = {
                            id: generateId('mv'),
                            productId: product.id,
                            direction,
                            quantity,
                            unitCost,
                            date,
                            note,
                            sourceType: 'manual',
                            sourceId: null,
                            createdAt: new Date().toISOString()
                        };
                        db.stockMovements.push(mv);

                        const totalVal = round2(quantity * unitCost);
                        if (totalVal > 0) {
                            const invAcc = Accounting.getAccountByKey('inventory');
                            const lines = direction === 'in'
                                ? [
                                    { accountId: invAcc.id, debit: totalVal, credit: 0, note: `${product.name} - ${note}` },
                                    { accountId: contraAccountId, debit: 0, credit: totalVal, note: `${product.name} - ${note}` }
                                ]
                                : [
                                    { accountId: contraAccountId, debit: totalVal, credit: 0, note: `${product.name} - ${note}` },
                                    { accountId: invAcc.id, debit: 0, credit: totalVal, note: `${product.name} - ${note}` }
                                ];
                            Accounting.createJournalEntry({
                                date,
                                description: `تسوية مخزون (${direction === 'in' ? 'وارد' : 'صادر'}): ${product.name} - ${note}`,
                                lines,
                                sourceType: 'stock_movement',
                                sourceId: mv.id,
                                skipSave: true
                            });
                        }

                        Accounting.recomputeInventory();
                        Storage.logActivity('add', 'المخزون', `تسجيل حركة مخزون ${direction === 'in' ? 'وارد' : 'صادر'} للصنف ${product.name} بكمية ${quantity}`);
                        Storage.saveDatabase();
                        UI.refreshShellChrome();
                        UI.closeModal();
                        UI.showToast('تم تسجيل الحركة المخزنية والقيد المرتبط بنجاح.', 'success');
                        if (typeof onSaved === 'function') onSaved();
                    });
                });
            }
        });
    }

    // حذف صنف بعد التأكد من عدم ارتباطه بفواتير
    function deleteProduct(prodId, onDeleted) {
        const db = Storage.getDb();
        const product = db.products.find((p) => p.id === prodId);
        if (!product) return;
        const usedInInvoice = db.invoices.some((inv) => inv.items.some((it) => it.productId === prodId));
        if (usedInInvoice) {
            return UI.showToast('لا يمكن حذف صنف مستخدم في فواتير مسجلة مسبقاً.', 'error');
        }
        UI.confirmDialog({
            title: 'حذف صنف',
            message: `هل أنت متأكد من حذف الصنف "${product.name}"؟`,
            onConfirm: () => {
                Accounting.removeJournalBySource('product_opening', prodId);
                db.stockMovements = db.stockMovements.filter((m) => m.productId !== prodId);
                db.products = db.products.filter((p) => p.id !== prodId);
                Accounting.recomputeInventory();
                Storage.logActivity('delete', 'المخزون', `حذف الصنف: ${product.name}`);
                Storage.saveDatabase();
                UI.refreshShellChrome();
                UI.showToast('تم حذف الصنف بنجاح.', 'success');
                if (typeof onDeleted === 'function') onDeleted();
            }
        });
    }

    global.AccountingApp.Modules = global.AccountingApp.Modules || {};
    global.AccountingApp.Modules.Inventory = {
        render,
        openProductModal
    };
})(window);
