/* وحدات الإعدادات العامة والنسخ الاحتياطي والاستعادة وسجل النشاط */
(function (global) {
    'use strict';

    const { Utils, Storage, Accounting, UI } = global.AccountingApp;
    const { escapeHtml, formatDateTime, getTodayIso, getIcon } = Utils;

    const CURRENCIES = [
        { code: 'SAR', symbol: 'ر.س', name: 'ريال سعودي' },
        { code: 'EGP', symbol: 'ج.م', name: 'جنيه مصري' },
        { code: 'AED', symbol: 'د.إ', name: 'درهم إماراتي' },
        { code: 'KWD', symbol: 'د.ك', name: 'دينار كويتي' },
        { code: 'QAR', symbol: 'ر.ق', name: 'ريال قطري' },
        { code: 'JOD', symbol: 'د.أ', name: 'دينار أردني' },
        { code: 'USD', symbol: '$', name: 'دولار أمريكي' },
        { code: 'EUR', symbol: '€', name: 'يورو أوروبي' }
    ];

    // عرض صفحة الإعدادات العامة
    function renderSettings(container) {
        const s = Storage.getSettings();
        container.innerHTML = `
            <form id="settingsForm" class="grid grid-2">
                <div class="card">
                    <div class="card-header"><div class="card-title">بيانات المنشأة والهوية البصرية</div></div>
                    <div class="card-body">
                        <div class="flex items-center gap-3 mb-3">
                            <div id="logoPreviewBox" class="logo-preview">
                                ${s.businessLogo ? `<img src="${escapeHtml(s.businessLogo)}" alt="شعار">` : 'بدون شعار'}
                            </div>
                            <div class="flex flex-wrap gap-2">
                                <label class="btn btn-secondary btn-sm" style="cursor:pointer">
                                    ${getIcon('upload')}<span>رفع شعار المنشأة</span>
                                    <input type="file" id="logoFileInput" accept="image/*" class="hidden">
                                </label>
                                <button type="button" class="btn btn-outline-danger btn-sm" id="removeLogoBtn">إزالة الشعار</button>
                            </div>
                        </div>
                        <div class="form-grid">
                            <div class="form-group span-2">
                                <label class="form-label">اسم المنشأة / النشاط التجاري<span class="req">*</span></label>
                                <input type="text" name="businessName" class="form-control" required value="${escapeHtml(s.businessName)}">
                            </div>
                            <div class="form-group span-2">
                                <label class="form-label">الوصف الفرعي</label>
                                <input type="text" name="businessTag" class="form-control" value="${escapeHtml(s.businessTag)}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">رقم الهاتف</label>
                                <input type="text" name="businessPhone" class="form-control" value="${escapeHtml(s.businessPhone)}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">البريد الإلكتروني</label>
                                <input type="email" name="businessEmail" class="form-control" value="${escapeHtml(s.businessEmail)}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">السجل التجاري</label>
                                <input type="text" name="commercialRegister" class="form-control" value="${escapeHtml(s.commercialRegister)}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">الرقم الضريبي</label>
                                <input type="text" name="taxNumber" class="form-control" value="${escapeHtml(s.taxNumber)}">
                            </div>
                            <div class="form-group span-2">
                                <label class="form-label">العنوان</label>
                                <input type="text" name="businessAddress" class="form-control" value="${escapeHtml(s.businessAddress)}">
                            </div>
                        </div>
                    </div>
                </div>

                <div class="grid" style="align-content:start">
                    <div class="card">
                        <div class="card-header"><div class="card-title">إعدادات العملة والضرائب</div></div>
                        <div class="card-body form-grid">
                            <div class="form-group">
                                <label class="form-label">العملة الافتراضية</label>
                                <select name="currency" id="currencySelect" class="form-control">
                                    ${CURRENCIES.map((c) => `<option value="${c.code}" data-sym="${c.symbol}" ${s.currency === c.code ? 'selected' : ''}>${c.name} (${c.code})</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label class="form-label">رمز العملة المعروض</label>
                                <input type="text" name="currencySymbol" id="currencySymbolInput" class="form-control" value="${escapeHtml(s.currencySymbol)}">
                            </div>
                            <div class="form-group span-2">
                                <label class="checkbox-row">
                                    <input type="checkbox" name="taxEnabled" ${s.taxEnabled ? 'checked' : ''}>
                                    <span>تفعيل ضريبة القيمة المضافة افتراضياً على الفواتير</span>
                                </label>
                            </div>
                            <div class="form-group span-2">
                                <label class="form-label">نسبة الضريبة الافتراضية (%)</label>
                                <input type="number" step="0.01" min="0" max="100" name="defaultTaxRate" class="form-control num" value="${s.defaultTaxRate}">
                            </div>
                        </div>
                    </div>

                    <div class="card">
                        <div class="card-header"><div class="card-title">إعدادات الفواتير والمخزون</div></div>
                        <div class="card-body form-grid">
                            <div class="form-group">
                                <label class="form-label">بادئة فواتير البيع</label>
                                <input type="text" name="invoicePrefixSales" class="form-control num" value="${escapeHtml(s.invoicePrefixSales)}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">بادئة فواتير الشراء</label>
                                <input type="text" name="invoicePrefixPurchase" class="form-control num" value="${escapeHtml(s.invoicePrefixPurchase)}">
                            </div>
                            <div class="form-group span-2">
                                <label class="form-label">ملاحظة تذييل الفواتير المطبوعة</label>
                                <input type="text" name="invoiceFooterNote" class="form-control" value="${escapeHtml(s.invoiceFooterNote)}">
                            </div>
                            <div class="form-group">
                                <label class="form-label">حد تنبيه المخزون الافتراضي</label>
                                <input type="number" min="0" name="defaultLowStockThreshold" class="form-control num" value="${s.defaultLowStockThreshold}">
                            </div>
                            <div class="form-group flex items-center" style="justify-content:center">
                                <label class="checkbox-row">
                                    <input type="checkbox" name="allowNegativeStock" ${s.allowNegativeStock ? 'checked' : ''}>
                                    <span>السماح بالبيع بكمية أكبر من المتاح بالمخزون</span>
                                </label>
                            </div>
                        </div>
                    </div>

                    <div>
                        <button type="submit" class="btn btn-primary" style="width:100%">حفظ جميع الإعدادات</button>
                    </div>
                </div>
            </form>
        `;

        let logoData = s.businessLogo || '';
        const preview = container.querySelector('#logoPreviewBox');
        container.querySelector('#logoFileInput').addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            if (file.size > 600 * 1024) {
                return UI.showToast('يرجى اختيار صورة شعار أصغر من 600 كيلوبايت للحفاظ على سعة التخزين المحلي.', 'warning');
            }
            const reader = new FileReader();
            reader.onload = () => {
                logoData = reader.result;
                preview.innerHTML = `<img src="${escapeHtml(logoData)}" alt="شعار">`;
            };
            reader.readAsDataURL(file);
        });
        container.querySelector('#removeLogoBtn').addEventListener('click', () => {
            logoData = '';
            preview.innerHTML = 'بدون شعار';
        });
        container.querySelector('#currencySelect').addEventListener('change', (e) => {
            const opt = e.target.selectedOptions[0];
            if (opt) container.querySelector('#currencySymbolInput').value = opt.dataset.sym || opt.value;
        });
        container.querySelector('#settingsForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const fd = new FormData(form);
            const defaultTaxRate = Math.max(0, Math.min(100, Number(fd.get('defaultTaxRate')) || 0));
            const db = Storage.getDb();
            if (defaultTaxRate > 0 && !db.taxRates.some((t) => Number(t.rate) === defaultTaxRate && t.active)) {
                db.taxRates.push({
                    id: Utils.generateId('tax'),
                    name: `ضريبة القيمة المضافة ${defaultTaxRate}%`,
                    rate: defaultTaxRate,
                    isDefault: true,
                    active: true
                });
            }
            Storage.updateSettings({
                businessName: (fd.get('businessName') || '').trim(),
                businessTag: (fd.get('businessTag') || '').trim(),
                businessLogo: logoData,
                businessPhone: (fd.get('businessPhone') || '').trim(),
                businessEmail: (fd.get('businessEmail') || '').trim(),
                businessAddress: (fd.get('businessAddress') || '').trim(),
                commercialRegister: (fd.get('commercialRegister') || '').trim(),
                taxNumber: (fd.get('taxNumber') || '').trim(),
                currency: fd.get('currency'),
                currencySymbol: (fd.get('currencySymbol') || fd.get('currency')).trim(),
                taxEnabled: form.querySelector('[name="taxEnabled"]').checked,
                defaultTaxRate,
                invoicePrefixSales: (fd.get('invoicePrefixSales') || 'SAL-').trim(),
                invoicePrefixPurchase: (fd.get('invoicePrefixPurchase') || 'PUR-').trim(),
                invoiceFooterNote: (fd.get('invoiceFooterNote') || '').trim(),
                defaultLowStockThreshold: Math.max(0, parseInt(fd.get('defaultLowStockThreshold'), 10) || 0),
                allowNegativeStock: form.querySelector('[name="allowNegativeStock"]').checked
            });
            UI.refreshShellChrome();
            UI.showToast('تم حفظ الإعدادات العامة بنجاح.', 'success');
        });
    }

    // عرض صفحة النسخ الاحتياطي والاستعادة JSON
    function renderBackup(container) {
        const db = Storage.getDb();
        const usedKb = Storage.getStorageUsageKb();
        // استعادة النسخ وإعادة ضبط النظام متاحان لمدير النظام فقط
        const isAdmin = Boolean(global.AccountingApp.Auth && global.AccountingApp.Auth.isAdmin());

        container.innerHTML = `
            <div class="grid grid-kpi mb-3">
                <div class="kpi-card accent-blue"><span class="kpi-label">عدد الحسابات</span><div class="kpi-value num">${db.accounts.length}</div></div>
                <div class="kpi-card accent-green"><span class="kpi-label">الفواتير / القيود</span><div class="kpi-value num">${db.invoices.length} / ${db.journalEntries.length}</div></div>
                <div class="kpi-card accent-info"><span class="kpi-label">العملاء / الموردون</span><div class="kpi-value num">${db.customers.length} / ${db.suppliers.length}</div></div>
                <div class="kpi-card accent-amber"><span class="kpi-label">المساحة المستخدمة</span><div class="kpi-value num">${usedKb} KB</div><div class="kpi-meta">آخر تحديث: ${formatDateTime(db.updatedAt)}</div></div>
            </div>

            <div class="${isAdmin ? 'grid grid-2' : 'grid'}">
                <div class="card">
                    <div class="card-header"><div class="card-title">تصدير نسخة احتياطية كاملة (JSON)</div></div>
                    <div class="card-body">
                        <p class="text-secondary mb-3">قم بتنزيل نسخة كاملة من جميع بيانات النظام (الحسابات، القيود، الفواتير، العملاء، الموردين، المخزون، الإعدادات، وسجل النشاط) في ملف JSON آمن للاحتفاظ بها أو نقلها لجهاز آخر.</p>
                        <button type="button" class="btn btn-primary" id="exportBackupBtn">${getIcon('download')}<span>تنزيل النسخة الاحتياطية الآن</span></button>
                    </div>
                </div>

                ${isAdmin ? `
                <div class="card">
                    <div class="card-header"><div class="card-title">استعادة البيانات من ملف نسخة احتياطية</div></div>
                    <div class="card-body">
                        <p class="text-secondary mb-3">سيتم التحقق الصارم من سلامة الملف وتوازن جميع القيود المحاسبية داخله قبل استبدال البيانات الحالية.</p>
                        <label class="btn btn-secondary" style="cursor:pointer">
                            ${getIcon('upload')}<span>اختيار ملف JSON للاستعادة</span>
                            <input type="file" id="importBackupInput" accept=".json,application/json" class="hidden">
                        </label>
                        <div id="backupStatusBox" class="mt-3"></div>
                    </div>
                </div>` : `
                <div class="alert alert-info">
                    <span>تصدير النسخ الاحتياطية متاح لجميع المستخدمين. أما استعادة النسخ أو إعادة ضبط النظام فمتاحة لمدير النظام فقط.</span>
                </div>`}
            </div>

            ${isAdmin ? `
            <div class="card mt-3">
                <div class="card-header"><div class="card-title text-danger">منطقة الخطر — إعادة ضبط النظام</div></div>
                <div class="card-body flex items-center justify-between flex-wrap gap-2">
                    <p class="text-secondary small">مسح كافة السجلات والعمليات المالية والعودة لقاعدة بيانات نظيفة بدليل الحسابات الافتراضي. ننصح بأخذ نسخة احتياطية أولاً.</p>
                    <button type="button" class="btn btn-outline-danger btn-sm" id="resetSystemBtn">إعادة ضبط المصنع</button>
                </div>
            </div>` : ''}
        `;

        container.querySelector('#exportBackupBtn').addEventListener('click', () => {
            const json = Storage.exportBackupJson();
            Utils.downloadFile(json, `accounting_backup_${getTodayIso()}.json`, 'application/json;charset=utf-8');
            Storage.logActivity('export', 'النسخ الاحتياطي', 'تصدير نسخة احتياطية كاملة بصيغة JSON');
            Storage.saveDatabase();
            UI.showToast('تم تنزيل ملف النسخة الاحتياطية بنجاح.', 'success');
        });

        const importInput = container.querySelector('#importBackupInput');
        if (importInput) importInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            e.target.value = '';
            if (!file) return;
            const statusBox = container.querySelector('#backupStatusBox');
            const reader = new FileReader();
            reader.onload = () => {
                const check = Storage.validateBackupPayload(reader.result);
                if (!check.valid) {
                    statusBox.innerHTML = `<div class="alert alert-danger">${escapeHtml(check.error)}</div>`;
                    return;
                }
                const sum = check.summary;
                UI.confirmDialog({
                    title: 'تأكيد استعادة النسخة الاحتياطية',
                    message: `ملف النسخة الاحتياطية صالح ومتوازن (حسابات: ${sum.accounts}، عملاء: ${sum.customers}، موردون: ${sum.suppliers}، أصناف: ${sum.products}، فواتير: ${sum.invoices}، قيود: ${sum.journalEntries}). هل تريد استبدال جميع البيانات الحالية بهذه النسخة؟`,
                    confirmText: 'نعم، استبدل البيانات',
                    danger: true,
                    onConfirm: () => {
                        Storage.restoreBackup(check.data);
                        Accounting.recomputeInventory();
                        UI.refreshShellChrome();
                        UI.showToast('تمت استعادة البيانات من النسخة الاحتياطية بنجاح!', 'success');
                        renderBackup(container);
                    }
                });
            };
            reader.readAsText(file, 'utf-8');
        });

        const resetBtn = container.querySelector('#resetSystemBtn');
        if (resetBtn) resetBtn.addEventListener('click', () => {
            UI.confirmDialog({
                title: 'تحذير: إعادة ضبط النظام',
                message: 'سيتم حذف جميع الفواتير والقيود والعملاء والموردين والأصناف نهائياً ولا يمكن التراجع إلا عبر نسخة احتياطية. هل أنت متأكد تماماً؟',
                confirmText: 'نعم، امسح كافة البيانات',
                danger: true,
                onConfirm: () => {
                    Storage.resetAllData();
                    UI.refreshShellChrome();
                    UI.showToast('تمت إعادة ضبط النظام بنجاح.', 'success');
                    renderBackup(container);
                }
            });
        });
    }

    // عرض صفحة سجل النشاط الكامل
    function renderActivity(container) {
        const db = Storage.getDb();
        let search = '';
        let actionFilter = '';
        let page = 1;

        const actionLabels = {
            add: { label: 'إضافة', badge: 'badge-green' },
            update: { label: 'تعديل', badge: 'badge-blue' },
            delete: { label: 'حذف', badge: 'badge-red' },
            print: { label: 'طباعة', badge: 'badge-slate' },
            export: { label: 'تصدير', badge: 'badge-info' },
            restore: { label: 'استعادة', badge: 'badge-amber' },
            login: { label: 'دخول', badge: 'badge-green' },
            logout: { label: 'خروج', badge: 'badge-slate' }
        };

        container.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <div>
                        <div class="card-title">سجل النشاط والعمليات</div>
                        <div class="card-subtitle">توثيق زمني لجميع الإضافات والتعديلات والحذوفات داخل التطبيق</div>
                    </div>
                    <button type="button" class="btn btn-secondary btn-sm" id="exportLogCsv">${getIcon('download')}<span>تصدير CSV</span></button>
                </div>
                <div class="card-body">
                    <div class="toolbar">
                        <div class="toolbar-filters">
                            <div class="search-input-wrap">
                                ${getIcon('search')}
                                <input type="text" id="logSearch" class="form-control" placeholder="ابحث في سجل النشاط...">
                            </div>
                            <select id="logType" class="form-control" style="width:auto">
                                <option value="">كل العمليات</option>
                                ${Object.entries(actionLabels).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
                            </select>
                        </div>
                    </div>
                    <div id="activityTableWrap"></div>
                </div>
            </div>
        `;

        function draw() {
            const q = search.trim().toLowerCase();
            let rows = db.activityLog;
            if (actionFilter) rows = rows.filter((l) => l.actionType === actionFilter);
            if (q) rows = rows.filter((l) => (l.description || '').toLowerCase().includes(q) || (l.moduleName || '').toLowerCase().includes(q));
            UI.renderDataTable(container.querySelector('#activityTableWrap'), {
                rows, page, pageSize: 20,
                emptyTitle: 'سجل النشاط فارغ حالياً',
                emptyText: 'سيتم تسجيل جميع العمليات هنا تلقائياً عند استخدام النظام.',
                columns: [
                    { label: 'التاريخ والوقت', render: (r) => `<span class="num small">${formatDateTime(r.timestamp)}</span>` },
                    { label: 'العملية', render: (r) => { const m = actionLabels[r.actionType] || { label: r.actionType, badge: 'badge-slate' }; return `<span class="badge ${m.badge}">${m.label}</span>`; } },
                    { label: 'المستخدم', render: (r) => r.user ? escapeHtml(r.user) : '—' },
                    { label: 'القسم', render: (r) => escapeHtml(r.moduleName || '—') },
                    { label: 'الوصف التفصيلي', render: (r) => escapeHtml(r.description || '—') }
                ],
                onPageChange: (p) => { page = p; draw(); }
            });
        }

        draw();
        container.querySelector('#logSearch').addEventListener('input', (e) => { search = e.target.value; page = 1; draw(); });
        container.querySelector('#logType').addEventListener('change', (e) => { actionFilter = e.target.value; page = 1; draw(); });
        container.querySelector('#exportLogCsv').addEventListener('click', () => {
            Utils.exportToCsv(`activity_log_${getTodayIso()}.csv`, ['التاريخ والوقت', 'نوع العملية', 'المستخدم', 'القسم', 'الوصف'], db.activityLog.map((l) => [l.timestamp, l.actionType, l.user || '', l.moduleName, l.description]));
            UI.showToast('تم تصدير سجل النشاط.', 'success');
        });
    }

    global.AccountingApp.Modules = global.AccountingApp.Modules || {};
    global.AccountingApp.Modules.Settings = { render: renderSettings };
    global.AccountingApp.Modules.Backup = { render: renderBackup };
    global.AccountingApp.Modules.Activity = { render: renderActivity };
})(window);
