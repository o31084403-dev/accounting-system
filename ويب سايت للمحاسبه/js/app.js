/* نقطة الدخول الرئيسية للتطبيق: التوجيه بين الأقسام وتهيئة الواجهة والأحداث */
(function (global) {
    'use strict';

    const App = global.AccountingApp;
    const { Utils, Storage, Accounting, UI, Modules } = App;

    // تعريف جميع الصفحات والعناوين العربية المرتبطة بها
    const ROUTES = {
        dashboard: { title: 'لوحة التحكم الرئيسية', subtitle: 'ملخص الأداء المالي والإحصائيات الفورية', render: (c) => Modules.Dashboard.render(c) },
        invoices: { title: 'الفواتير المالية', subtitle: 'إصدار وإدارة فواتير البيع والشراء والمرتجعات', render: (c) => Modules.Invoices.render(c) },
        customers: { title: 'حسابات العملاء', subtitle: 'إدارة العملاء وتتبع الذمم المدينة وكشوف الحسابات', render: (c) => Modules.Customers.render(c) },
        suppliers: { title: 'حسابات الموردين', subtitle: 'إدارة الموردين وتتبع الالتزامات وكشوف الحسابات', render: (c) => Modules.Suppliers.render(c) },
        inventory: { title: 'إدارة المخزون', subtitle: 'المنتجات والتصنيفات والكميات وحركات الوارد والصادر', render: (c) => Modules.Inventory.render(c) },
        finance: { title: 'الخزينة والبنوك والسندات', subtitle: 'إدارة السيولة والسندات والتحويلات وحقوق الملكية', render: (c) => Modules.Finance.render(c) },
        assets: { title: 'الأصول الثابتة والإهلاك', subtitle: 'تسجيل الأصول واحتساب الإهلاك الدوري تلقائياً', render: (c) => Modules.Assets.render(c) },
        taxes: { title: 'إدارة الضرائب', subtitle: 'ضريبة القيمة المضافة والالتزامات والتقارير الضريبية', render: (c) => Modules.Taxes.render(c) },
        journal: { title: 'القيود اليومية', subtitle: 'دفتر اليومية العامة مع التحقق من التوازن المحاسبي', render: (c) => Modules.Journal.render(c) },
        accounts: { title: 'دليل الحسابات', subtitle: 'شجرة الحسابات القابلة للتعديل والأرصدة اللحظية', render: (c) => Modules.Accounts.render(c) },
        reports: { title: 'التقارير المحاسبية', subtitle: 'القوائم والتقارير المالية القابلة للطباعة والتصدير', render: (c) => Modules.Reports.render(c) },
        comparisons: { title: 'المقارنات المالية', subtitle: 'مقارنة الفترات الشهرية والسنوية وحساب نسب التغير', render: (c) => Modules.Comparisons.render(c) },
        settings: { title: 'الإعدادات العامة', subtitle: 'تخصيص بيانات المنشأة والعملة والضرائب والمخزون', render: (c) => Modules.Settings.render(c) },
        backup: { title: 'النسخ الاحتياطي والاستعادة', subtitle: 'تصدير واستيراد قاعدة البيانات بصيغة JSON', render: (c) => Modules.Backup.render(c) },
        activity: { title: 'سجل النشاط', subtitle: 'سجل كامل لجميع العمليات المنفذة داخل النظام', render: (c) => Modules.Activity.render(c) }
    };

    let currentRoute = 'dashboard';

    // التنقل إلى قسم معين وإعادة رسم الواجهة
    function navigate(route) {
        const target = ROUTES[route] ? route : 'dashboard';
        currentRoute = target;

        document.querySelectorAll('#sidebarNav .nav-item').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.route === target);
        });

        const titleEl = document.getElementById('pageTitle');
        const subtitleEl = document.getElementById('pageSubtitle');
        if (titleEl) titleEl.textContent = ROUTES[target].title;
        if (subtitleEl) subtitleEl.textContent = ROUTES[target].subtitle;

        const viewContainer = document.getElementById('viewContainer');
        if (viewContainer) {
            ROUTES[target].render(viewContainer);
        }

        // إغلاق القائمة الجانبية تلقائياً على الشاشات الصغيرة بعد الاختيار
        closeMobileSidebar();
        UI.refreshShellChrome();
    }

    // إغلاق القائمة الجانبية في الجوال
    function closeMobileSidebar() {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('sidebarOverlay');
        if (sidebar) sidebar.classList.remove('open');
        if (overlay) overlay.classList.remove('open');
    }

    // تعبئة أيقونات القائمة الجانبية
    function hydrateNavIcons() {
        document.querySelectorAll('.nav-icon[data-icon]').forEach((el) => {
            el.innerHTML = Utils.getIcon(el.dataset.icon);
        });
    }

    // معالجة إجراءات قائمة الإضافة السريعة
    function handleQuickAction(action) {
        const refreshCurrent = () => navigate(currentRoute);
        if (action === 'sales_invoice') Modules.Invoices.openInvoiceModal('sales', null, refreshCurrent);
        else if (action === 'purchase_invoice') Modules.Invoices.openInvoiceModal('purchase', null, refreshCurrent);
        else if (action === 'journal_entry') Modules.Journal.openJournalModal(null, refreshCurrent);
        else if (action === 'receipt_voucher') Modules.Finance.openVoucherModal('receipt', { onSaved: refreshCurrent });
        else if (action === 'payment_voucher') Modules.Finance.openVoucherModal('payment', { onSaved: refreshCurrent });
        else if (action === 'new_customer') Modules.Customers.openModal(null, refreshCurrent);
        else if (action === 'new_supplier') Modules.Suppliers.openModal(null, refreshCurrent);
        else if (action === 'new_product') Modules.Inventory.openProductModal(null, refreshCurrent);
    }

    // تهيئة التطبيق عند اكتمال تحميل الصفحة
    function initApp() {
        Storage.loadDatabase();
        Accounting.recomputeInventory();
        hydrateNavIcons();
        UI.initModalEvents();

        // عرض التاريخ اليومي في الشريط العلوي
        const dateEl = document.getElementById('topbarDate');
        if (dateEl) {
            dateEl.textContent = new Date().toLocaleDateString('ar-EG', {
                weekday: 'short', year: 'numeric', month: 'short', day: 'numeric'
            });
        }

        // ربط روابط القائمة الجانبية
        document.querySelectorAll('#sidebarNav .nav-item').forEach((btn) => {
            btn.addEventListener('click', () => navigate(btn.dataset.route));
        });

        // ربط زر فتح/إغلاق القائمة في الجوال
        const menuBtn = document.getElementById('menuToggleBtn');
        const closeBtn = document.getElementById('sidebarCloseBtn');
        const overlay = document.getElementById('sidebarOverlay');
        if (menuBtn) {
            menuBtn.addEventListener('click', () => {
                document.getElementById('sidebar').classList.add('open');
                overlay.classList.add('open');
            });
        }
        if (closeBtn) closeBtn.addEventListener('click', closeMobileSidebar);
        if (overlay) overlay.addEventListener('click', closeMobileSidebar);

        // ربط قائمة الإضافة السريعة
        const quickBtn = document.getElementById('quickAddBtn');
        const quickMenu = document.getElementById('quickAddMenu');
        if (quickBtn && quickMenu) {
            quickBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                quickMenu.classList.toggle('hidden');
            });
            quickMenu.querySelectorAll('[data-quick]').forEach((item) => {
                item.addEventListener('click', () => {
                    quickMenu.classList.add('hidden');
                    handleQuickAction(item.dataset.quick);
                });
            });
            document.addEventListener('click', () => quickMenu.classList.add('hidden'));
        }

        // تحميل لوحة التحكم الافتراضية
        navigate('dashboard');
    }

    // تصدير دالة التنقل وإطلاق التهيئة
    App.navigate = navigate;
    document.addEventListener('DOMContentLoaded', initApp);
})(window);
