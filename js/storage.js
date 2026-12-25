/* طبقة التخزين المحلي وإدارة البيانات والنسخ الاحتياطي */
(function (global) {
    'use strict';

    const { generateId, getTodayIso } = global.AccountingApp.Utils;

    // مفتاح التخزين الرئيسي في المتصفح
    const STORAGE_KEY = 'smart_accounting_system_v1';
    const SCHEMA_VERSION = 1;

    // دليل الحسابات القياسي الافتراضي بدون أي أرصدة وهمية
    function createDefaultAccounts() {
        return [
            // الأصول
            { id: 'acc_1000', code: '1000', name: 'الأصول', type: 'asset', parentId: null, isGroup: true, isSystem: true, contra: false, systemKey: 'root_assets', subtype: null, description: 'إجمالي أصول المنشأة' },
            { id: 'acc_1100', code: '1100', name: 'الأصول المتداولة', type: 'asset', parentId: 'acc_1000', isGroup: true, isSystem: true, contra: false, systemKey: 'current_assets', subtype: null, description: 'النقدية والذمم والمخزون' },
            { id: 'acc_1101', code: '1101', name: 'الصندوق الرئيسي (الخزينة)', type: 'asset', parentId: 'acc_1100', isGroup: false, isSystem: true, contra: false, systemKey: 'cash', subtype: 'cash', description: 'النقدية المتاحة في الصندوق' },
            { id: 'acc_1102', code: '1102', name: 'الحساب البنكي الرئيسي', type: 'asset', parentId: 'acc_1100', isGroup: false, isSystem: true, contra: false, systemKey: 'bank_main', subtype: 'bank', description: 'الرصيد النقدي في البنك' },
            { id: 'acc_1110', code: '1110', name: 'العملاء (الذمم المدينة)', type: 'asset', parentId: 'acc_1100', isGroup: false, isSystem: true, contra: false, systemKey: 'receivables', subtype: 'receivables', description: 'المبالغ المستحقة على العملاء' },
            { id: 'acc_1120', code: '1120', name: 'المخزون السلعي', type: 'asset', parentId: 'acc_1100', isGroup: false, isSystem: true, contra: false, systemKey: 'inventory', subtype: 'inventory', description: 'قيمة البضاعة المتاحة في المخزن' },
            { id: 'acc_1130', code: '1130', name: 'ضريبة القيمة المضافة - مدخلات', type: 'asset', parentId: 'acc_1100', isGroup: false, isSystem: true, contra: false, systemKey: 'vat_input', subtype: 'tax', description: 'الضريبة القابلة للخصم على المشتريات' },

            { id: 'acc_1200', code: '1200', name: 'الأصول الثابتة', type: 'asset', parentId: 'acc_1000', isGroup: true, isSystem: true, contra: false, systemKey: 'fixed_assets_group', subtype: null, description: 'الأصول طويلة الأجل' },
            { id: 'acc_1201', code: '1201', name: 'الأثاث والتجهيزات', type: 'asset', parentId: 'acc_1200', isGroup: false, isSystem: false, contra: false, systemKey: 'fixed_furniture', subtype: 'fixed_asset', description: 'الأثاث المكتبي وتجهيزات العمل' },
            { id: 'acc_1202', code: '1202', name: 'الأجهزة والمعدات', type: 'asset', parentId: 'acc_1200', isGroup: false, isSystem: false, contra: false, systemKey: 'fixed_equipment', subtype: 'fixed_asset', description: 'الحواسيب والآلات والمعدات' },
            { id: 'acc_1203', code: '1203', name: 'السيارات ووسائل النقل', type: 'asset', parentId: 'acc_1200', isGroup: false, isSystem: false, contra: false, systemKey: 'fixed_vehicles', subtype: 'fixed_asset', description: 'مركبات المنشأة' },
            { id: 'acc_1290', code: '1290', name: 'مجمع إهلاك الأصول الثابتة', type: 'asset', parentId: 'acc_1200', isGroup: false, isSystem: true, contra: true, systemKey: 'accumulated_depreciation', subtype: 'contra_asset', description: 'مجمع الإهلاك المتراكم للأصول الثابتة' },

            // الخصوم (الالتزامات)
            { id: 'acc_2000', code: '2000', name: 'الخصوم (الالتزامات)', type: 'liability', parentId: null, isGroup: true, isSystem: true, contra: false, systemKey: 'root_liabilities', subtype: null, description: 'إجمالي الالتزامات على المنشأة' },
            { id: 'acc_2100', code: '2100', name: 'الخصوم المتداولة', type: 'liability', parentId: 'acc_2000', isGroup: true, isSystem: true, contra: false, systemKey: 'current_liabilities', subtype: null, description: 'الالتزامات قصيرة الأجل' },
            { id: 'acc_2101', code: '2101', name: 'الموردون (الذمم الدائنة)', type: 'liability', parentId: 'acc_2100', isGroup: false, isSystem: true, contra: false, systemKey: 'payables', subtype: 'payables', description: 'المبالغ المستحقة للموردين' },
            { id: 'acc_2110', code: '2110', name: 'ضريبة القيمة المضافة - مخرجات', type: 'liability', parentId: 'acc_2100', isGroup: false, isSystem: true, contra: false, systemKey: 'vat_output', subtype: 'tax', description: 'الضريبة المحصلة على المبيعات' },
            { id: 'acc_2120', code: '2120', name: 'مصروفات مستحقة', type: 'liability', parentId: 'acc_2100', isGroup: false, isSystem: false, contra: false, systemKey: 'accrued_expenses', subtype: null, description: 'مصروفات مستحقة ولم تُدفع بعد' },
            { id: 'acc_2200', code: '2200', name: 'الخصوم طويلة الأجل', type: 'liability', parentId: 'acc_2000', isGroup: true, isSystem: true, contra: false, systemKey: 'long_liabilities', subtype: null, description: 'الالتزامات طويلة الأجل' },
            { id: 'acc_2201', code: '2201', name: 'قروض طويلة الأجل', type: 'liability', parentId: 'acc_2200', isGroup: false, isSystem: false, contra: false, systemKey: 'long_term_loans', subtype: null, description: 'التمويل والقروض طويلة الأجل' },

            // حقوق الملكية
            { id: 'acc_3000', code: '3000', name: 'حقوق الملكية', type: 'equity', parentId: null, isGroup: true, isSystem: true, contra: false, systemKey: 'root_equity', subtype: null, description: 'حقوق الملاك في المنشأة' },
            { id: 'acc_3101', code: '3101', name: 'رأس المال', type: 'equity', parentId: 'acc_3000', isGroup: false, isSystem: true, contra: false, systemKey: 'capital', subtype: 'capital', description: 'رأس المال المستثمر' },
            { id: 'acc_3102', code: '3102', name: 'الأرباح المحتجزة', type: 'equity', parentId: 'acc_3000', isGroup: false, isSystem: true, contra: false, systemKey: 'retained_earnings', subtype: null, description: 'الأرباح المرحلة من فترات سابقة' },
            { id: 'acc_3103', code: '3103', name: 'المسحوبات الشخصية', type: 'equity', parentId: 'acc_3000', isGroup: false, isSystem: true, contra: true, systemKey: 'drawings', subtype: 'drawings', description: 'مسحوبات المالك الشخصية' },

            // الإيرادات
            { id: 'acc_4000', code: '4000', name: 'الإيرادات', type: 'revenue', parentId: null, isGroup: true, isSystem: true, contra: false, systemKey: 'root_revenue', subtype: null, description: 'إجمالي الإيرادات التشغيلية وغير التشغيلية' },
            { id: 'acc_4101', code: '4101', name: 'إيرادات المبيعات', type: 'revenue', parentId: 'acc_4000', isGroup: false, isSystem: true, contra: false, systemKey: 'sales_revenue', subtype: null, description: 'إيرادات بيع السلع والخدمات' },
            { id: 'acc_4102', code: '4102', name: 'مردودات ومسموحات المبيعات', type: 'revenue', parentId: 'acc_4000', isGroup: false, isSystem: true, contra: true, systemKey: 'sales_returns', subtype: null, description: 'المرتجعات المخصومة من المبيعات' },
            { id: 'acc_4103', code: '4103', name: 'خصم مسموح به', type: 'revenue', parentId: 'acc_4000', isGroup: false, isSystem: true, contra: true, systemKey: 'sales_discount', subtype: null, description: 'الخصومات الممنوحة للعملاء' },
            { id: 'acc_4201', code: '4201', name: 'إيرادات أخرى', type: 'revenue', parentId: 'acc_4000', isGroup: false, isSystem: true, contra: false, systemKey: 'other_revenue', subtype: null, description: 'إيرادات غير رئيسية أو متنوعة' },

            // المصروفات
            { id: 'acc_5000', code: '5000', name: 'المصروفات', type: 'expense', parentId: null, isGroup: true, isSystem: true, contra: false, systemKey: 'root_expenses', subtype: null, description: 'إجمالي التكاليف والمصروفات' },
            { id: 'acc_5101', code: '5101', name: 'تكلفة البضاعة المباعة', type: 'expense', parentId: 'acc_5000', isGroup: false, isSystem: true, contra: false, systemKey: 'cogs', subtype: 'cogs', description: 'تكلفة المخزون المباع' },
            { id: 'acc_5201', code: '5201', name: 'الرواتب والأجور', type: 'expense', parentId: 'acc_5000', isGroup: false, isSystem: false, contra: false, systemKey: 'exp_salaries', subtype: null, description: 'رواتب ومزايا الموظفين' },
            { id: 'acc_5202', code: '5202', name: 'الإيجارات', type: 'expense', parentId: 'acc_5000', isGroup: false, isSystem: false, contra: false, systemKey: 'exp_rent', subtype: null, description: 'إيجار المقر والمستودعات' },
            { id: 'acc_5203', code: '5203', name: 'الكهرباء والمياه والمرافق', type: 'expense', parentId: 'acc_5000', isGroup: false, isSystem: false, contra: false, systemKey: 'exp_utilities', subtype: null, description: 'فواتير الخدمات والمرافق' },
            { id: 'acc_5204', code: '5204', name: 'التسويق والإعلان', type: 'expense', parentId: 'acc_5000', isGroup: false, isSystem: false, contra: false, systemKey: 'exp_marketing', subtype: null, description: 'مصروفات الدعاية والتسويق' },
            { id: 'acc_5205', code: '5205', name: 'الصيانة والتشغيل', type: 'expense', parentId: 'acc_5000', isGroup: false, isSystem: false, contra: false, systemKey: 'exp_maintenance', subtype: null, description: 'مصروفات الصيانة الدورية' },
            { id: 'acc_5206', code: '5206', name: 'مصروف إهلاك الأصول الثابتة', type: 'expense', parentId: 'acc_5000', isGroup: false, isSystem: true, contra: false, systemKey: 'depreciation_expense', subtype: null, description: 'إهلاك الأصول الثابتة للفترات' },
            { id: 'acc_5299', code: '5299', name: 'مصروفات إدارية وعمومية أخرى', type: 'expense', parentId: 'acc_5000', isGroup: false, isSystem: true, contra: false, systemKey: 'other_expense', subtype: null, description: 'مصروفات متنوعة' }
        ];
    }

    // الإعدادات الافتراضية للنظام
    function createDefaultSettings() {
        return {
            businessName: 'المنشأة التجارية',
            businessTag: 'نظام المحاسبة والإدارة المالية',
            businessLogo: '',
            businessPhone: '',
            businessEmail: '',
            businessAddress: '',
            commercialRegister: '',
            taxNumber: '',
            currency: 'EGP',
            currencySymbol: 'ج.م',
            taxEnabled: true,
            defaultTaxRate: 14,
            invoicePrefixSales: 'SAL-',
            invoicePrefixPurchase: 'PUR-',
            invoicePrefixSalesReturn: 'SRN-',
            invoicePrefixPurchaseReturn: 'PRN-',
            invoiceFooterNote: 'شكراً لتعاملكم معنا',
            allowNegativeStock: false,
            defaultLowStockThreshold: 5
        };
    }

    // إنشاء قاعدة بيانات فارغة ونظيفة تماماً بدون أي بيانات مالية وهمية
    function createInitialDatabase() {
        return {
            schemaVersion: SCHEMA_VERSION,
            settings: createDefaultSettings(),
            accounts: createDefaultAccounts(),
            customers: [],
            suppliers: [],
            categories: [],
            products: [],
            stockMovements: [],
            invoices: [],
            journalEntries: [],
            vouchers: [],
            transfers: [],
            fixedAssets: [],
            depreciations: [],
            taxRates: [
                { id: 'tax_vat_14', name: 'ضريبة القيمة المضافة القياسية', rate: 14, isDefault: true, active: true },
                { id: 'tax_vat_0', name: 'ضريبة صفرية / معفاة', rate: 0, isDefault: false, active: true }
            ],
            taxSettlements: [],
            activityLog: [],
            counters: {
                journal: 0,
                salesInvoice: 0,
                purchaseInvoice: 0,
                salesReturn: 0,
                purchaseReturn: 0,
                receiptVoucher: 0,
                paymentVoucher: 0,
                transfer: 0,
                taxSettlement: 0
            },
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
    }

    // الذاكرة المؤقتة داخل الجلسة لتسريع القراءة
    let db = null;

    // تحميل البيانات من LocalStorage مع الحفاظ على سلامة البنية
    function loadDatabase() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                db = createInitialDatabase();
                saveDatabase(false);
                return db;
            }
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') {
                throw new Error('بنية البيانات غير صالحة');
            }
            db = normalizeDatabase(parsed);
            return db;
        } catch (err) {
            console.error('خطأ في قراءة البيانات من التخزين المحلي:', err);
            db = createInitialDatabase();
            return db;
        }
    }

    // دمج الحقول المفقودة بأمان عند ترقية الإصدارات أو استعادة نسخة قديمة
    function normalizeDatabase(raw) {
        const base = createInitialDatabase();
        return {
            ...base,
            ...raw,
            schemaVersion: SCHEMA_VERSION,
            settings: { ...base.settings, ...(raw.settings || {}) },
            counters: { ...base.counters, ...(raw.counters || {}) },
            accounts: Array.isArray(raw.accounts) && raw.accounts.length ? raw.accounts : base.accounts,
            customers: Array.isArray(raw.customers) ? raw.customers : [],
            suppliers: Array.isArray(raw.suppliers) ? raw.suppliers : [],
            categories: Array.isArray(raw.categories) ? raw.categories : [],
            products: Array.isArray(raw.products) ? raw.products : [],
            stockMovements: Array.isArray(raw.stockMovements) ? raw.stockMovements : [],
            invoices: Array.isArray(raw.invoices) ? raw.invoices : [],
            journalEntries: Array.isArray(raw.journalEntries) ? raw.journalEntries : [],
            vouchers: Array.isArray(raw.vouchers) ? raw.vouchers : [],
            transfers: Array.isArray(raw.transfers) ? raw.transfers : [],
            fixedAssets: Array.isArray(raw.fixedAssets) ? raw.fixedAssets : [],
            depreciations: Array.isArray(raw.depreciations) ? raw.depreciations : [],
            taxRates: Array.isArray(raw.taxRates) && raw.taxRates.length ? raw.taxRates : base.taxRates,
            taxSettlements: Array.isArray(raw.taxSettlements) ? raw.taxSettlements : [],
            activityLog: Array.isArray(raw.activityLog) ? raw.activityLog : []
        };
    }

    // حفظ البيانات الحالية إلى LocalStorage
    function saveDatabase(updateTimestamp = true) {
        if (!db) db = createInitialDatabase();
        if (updateTimestamp) {
            db.updatedAt = new Date().toISOString();
        }
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
            return true;
        } catch (err) {
            console.error('تعذر حفظ البيانات في التخزين المحلي:', err);
            if (global.AccountingApp.UI) {
                global.AccountingApp.UI.showToast('تنبيه: فشل الحفظ في التخزين المحلي، ربما امتلأت مساحة المتصفح.', 'error');
            }
            return false;
        }
    }

    // الحصول على كائن قاعدة البيانات الحالي
    function getDb() {
        if (!db) loadDatabase();
        return db;
    }

    // الحصول على الإعدادات الحالية
    function getSettings() {
        return getDb().settings;
    }

    // تحديث الإعدادات العامة مع تسجيل العملية
    function updateSettings(partial) {
        const data = getDb();
        data.settings = { ...data.settings, ...partial };
        logActivity('update', 'الإعدادات', 'تحديث الإعدادات العامة للمنشأة');
        saveDatabase();
        return data.settings;
    }

    // توليد رقم تسلسلي تلقائي لكل نوع مستند
    function getNextNumber(counterKey, prefix = '') {
        const data = getDb();
        data.counters[counterKey] = (data.counters[counterKey] || 0) + 1;
        const seq = String(data.counters[counterKey]).padStart(5, '0');
        return `${prefix}${seq}`;
    }

    // تسجيل عملية في سجل النشاط الكامل
    function logActivity(actionType, moduleName, description, meta = null) {
        const data = getDb();
        const auth = global.AccountingApp.Auth;
        const user = auth && typeof auth.currentUser === 'function' ? auth.currentUser() : null;
        data.activityLog.unshift({
            id: generateId('log'),
            timestamp: new Date().toISOString(),
            actionType,
            moduleName,
            description,
            user: user ? (user.name || user.username) : null,
            meta
        });
        // الاحتفاظ بآخر 1000 عملية لضمان عدم تضخم التخزين المحلي
        if (data.activityLog.length > 1000) {
            data.activityLog = data.activityLog.slice(0, 1000);
        }
    }

    // تصدير نسخة احتياطية كاملة بصيغة JSON
    function exportBackupJson() {
        const data = getDb();
        const payload = {
            appIdentifier: 'SmartAccountingSystem',
            schemaVersion: SCHEMA_VERSION,
            exportedAt: new Date().toISOString(),
            data
        };
        return JSON.stringify(payload, null, 2);
    }

    // التحقق الصارم من صلاحية ملف النسخة الاحتياطية قبل الاستعادة
    function validateBackupPayload(rawText) {
        let parsed;
        try {
            parsed = JSON.parse(rawText);
        } catch (e) {
            return { valid: false, error: 'الملف المحدد ليس ملف JSON صالحاً.' };
        }
        if (!parsed || typeof parsed !== 'object') {
            return { valid: false, error: 'بنية ملف النسخة الاحتياطية غير صحيحة.' };
        }
        // دعم الصيغة المغلفة والصيغة المباشرة
        const candidate = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
        const requiredArrays = ['accounts', 'customers', 'suppliers', 'products', 'invoices', 'journalEntries'];
        for (const key of requiredArrays) {
            if (!Array.isArray(candidate[key])) {
                return { valid: false, error: `الملف يفتقد إلى القسم الأساسي المطلوب (${key}) أو أن تنسيقه غير صحيح.` };
            }
        }
        if (!candidate.settings || typeof candidate.settings !== 'object') {
            return { valid: false, error: 'الملف يفتقد إلى قسم إعدادات المنشأة.' };
        }
        // التحقق من وجود حقول أساسية في الحسابات
        const invalidAccount = candidate.accounts.find((a) => !a || !a.id || !a.code || !a.name || !a.type);
        if (invalidAccount) {
            return { valid: false, error: 'يحتوي ملف النسخة الاحتياطية على حسابات تالفة في دليل الحسابات.' };
        }
        // التحقق من توازن جميع القيود داخل النسخة الاحتياطية
        for (const entry of candidate.journalEntries) {
            if (!entry || !Array.isArray(entry.lines) || entry.lines.length < 2) {
                return { valid: false, error: `تم اكتشاف قيد يومي غير مكتمل (${entry && entry.number ? entry.number : 'مجهول'}).` };
            }
            const debit = entry.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
            const credit = entry.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
            if (Math.abs(debit - credit) > 0.01) {
                return { valid: false, error: `القيد (${entry.number || entry.id}) غير متوازن داخل ملف النسخة الاحتياطية.` };
            }
        }
        return {
            valid: true,
            exportedAt: parsed.exportedAt || null,
            summary: {
                accounts: candidate.accounts.length,
                customers: candidate.customers.length,
                suppliers: candidate.suppliers.length,
                products: candidate.products.length,
                invoices: candidate.invoices.length,
                journalEntries: candidate.journalEntries.length
            },
            data: candidate
        };
    }

    // استعادة النسخة الاحتياطية بعد التأكيد
    function restoreBackup(candidateData) {
        const normalized = normalizeDatabase(candidateData);
        db = normalized;
        logActivity('restore', 'النسخ الاحتياطي', `تمت استعادة نسخة احتياطية كاملة (${getTodayIso()})`);
        return saveDatabase();
    }

    // إعادة ضبط المصنع (حذف جميع البيانات مع الإبقاء على دليل الحسابات الافتراضي)
    function resetAllData() {
        db = createInitialDatabase();
        logActivity('delete', 'النظام', 'تمت إعادة ضبط النظام ومسح كافة السجلات');
        return saveDatabase();
    }

    // حساب الحجم المستخدم تقريباً في LocalStorage بالكيلوبايت
    function getStorageUsageKb() {
        const raw = localStorage.getItem(STORAGE_KEY) || '';
        return Math.round((raw.length * 2) / 1024);
    }

    // تهيئة قاعدة البيانات فوراً عند تحميل الملف
    loadDatabase();

    // تصدير واجهة طبقة التخزين
    global.AccountingApp.Storage = {
        STORAGE_KEY,
        loadDatabase,
        saveDatabase,
        getDb,
        getSettings,
        updateSettings,
        getNextNumber,
        logActivity,
        exportBackupJson,
        validateBackupPayload,
        restoreBackup,
        resetAllData,
        getStorageUsageKb,
        createDefaultAccounts
    };
})(window);
