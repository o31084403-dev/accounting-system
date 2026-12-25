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
        activity: { title: 'سجل النشاط', subtitle: 'سجل كامل لجميع العمليات المنفذة داخل النظام', render: (c) => Modules.Activity.render(c) },
        users: { title: 'المستخدمون والصلاحيات', subtitle: 'إدارة حسابات الدخول والأدوار وكلمات المرور', render: (c) => Modules.Users.render(c) }
    };

    // الصفحات المقصورة على دور معين (إدارة المستخدمين لمدير النظام فقط)
    const ROUTE_MIN_ROLE = { users: 'admin' };

    let currentRoute = 'dashboard';

    // التحقق من صلاحية المستخدم الحالي للوصول إلى صفحة معينة
    function canAccessRoute(route) {
        const required = ROUTE_MIN_ROLE[route];
        if (!required) return true;
        return Boolean(App.Auth && App.Auth.hasRole(required));
    }

    // التنقل إلى قسم معين وإعادة رسم الواجهة
    function navigate(route) {
        let target = ROUTES[route] ? route : 'dashboard';
        if (!canAccessRoute(target)) {
            UI.showToast('ليس لديك صلاحية للوصول إلى هذه الصفحة.', 'warning');
            target = 'dashboard';
        }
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

    // رسالة مختصرة لأي خطأ في نموذج داخل نافذة منبثقة
    function showFormError(errorBox, message) {
        if (!errorBox) return;
        if (!message) {
            errorBox.textContent = '';
            errorBox.classList.add('hidden');
            return;
        }
        errorBox.textContent = message;
        errorBox.classList.remove('hidden');
    }

    // نافذة إعدادات الحساب: تغيير كلمة المرور وتسجيل الخروج
    function openAccountModal() {
        const auth = App.Auth;
        const user = auth ? auth.currentUser() : null;
        if (!user) return;
        const { escapeHtml } = Utils;
        const displayName = user.name || user.username;
        const roleInfo = auth.ROLES[user.role];
        const roleLabel = roleInfo ? roleInfo.label : user.role;

        UI.openModal({
            title: 'إعدادات الحساب',
            size: 'sm',
            bodyHtml: `
                <div class="account-summary">
                    <span class="user-avatar">${escapeHtml((displayName.trim().charAt(0) || 'م').toUpperCase())}</span>
                    <div class="account-summary-meta">
                        <strong>${escapeHtml(displayName)}</strong>
                        <span class="small text-muted">@${escapeHtml(user.username)} — ${escapeHtml(roleLabel)}</span>
                    </div>
                </div>
                <form id="changePasswordForm" class="mt-3" autocomplete="off">
                    <div class="grid" style="gap:12px">
                        <div class="form-group">
                            <label class="form-label">كلمة المرور الحالية<span class="req">*</span></label>
                            <input type="password" name="currentPassword" class="form-control" required autocomplete="current-password">
                        </div>
                        <div class="form-group">
                            <label class="form-label">كلمة المرور الجديدة<span class="req">*</span></label>
                            <input type="password" name="newPassword" class="form-control" required minlength="6" autocomplete="new-password">
                            <span class="form-hint">6 أحرف على الأقل، ويفضل أن تكون خليطاً من الحروف والأرقام.</span>
                        </div>
                        <div class="form-group">
                            <label class="form-label">تأكيد كلمة المرور الجديدة<span class="req">*</span></label>
                            <input type="password" name="confirmPassword" class="form-control" required autocomplete="new-password">
                        </div>
                    </div>
                    <div id="changePasswordError" class="alert alert-danger mt-2 hidden"></div>
                    <div class="mt-3 flex justify-between items-center gap-2 flex-wrap">
                        <button type="button" class="btn btn-ghost btn-sm" id="modalLogoutBtn">${Utils.getIcon('logout')}<span>تسجيل الخروج</span></button>
                        <button type="submit" class="btn btn-primary" id="savePasswordBtn">${Utils.getIcon('lock')}<span>حفظ كلمة المرور</span></button>
                    </div>
                </form>
            `,
            onOpen: (dialog) => {
                const form = dialog.querySelector('#changePasswordForm');
                const errorBox = dialog.querySelector('#changePasswordError');
                const saveBtn = dialog.querySelector('#savePasswordBtn');
                const currentInput = form.querySelector('[name="currentPassword"]');
                if (currentInput) currentInput.focus();

                dialog.querySelector('#modalLogoutBtn').addEventListener('click', () => {
                    UI.closeModal();
                    handleLogout();
                });

                form.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    const fd = new FormData(form);
                    const currentPw = String(fd.get('currentPassword') || '');
                    const newPw = String(fd.get('newPassword') || '');
                    const confirmPw = String(fd.get('confirmPassword') || '');
                    showFormError(errorBox, '');

                    if (!currentPw) return showFormError(errorBox, 'يرجى إدخال كلمة المرور الحالية.');
                    if (newPw !== confirmPw) return showFormError(errorBox, 'كلمتا المرور الجديدتان غير متطابقتين.');

                    saveBtn.disabled = true;
                    try {
                        const result = await auth.changePassword(currentPw, newPw);
                        if (!result.ok) {
                            showFormError(errorBox, result.error);
                            return;
                        }
                        Storage.logActivity('update', 'المستخدمون', `تغيير كلمة المرور للحساب (${user.username})`);
                        Storage.saveDatabase();
                        UI.closeModal();
                        UI.showToast('تم تغيير كلمة المرور بنجاح.', 'success');
                    } finally {
                        saveBtn.disabled = false;
                    }
                });
            }
        });
    }

    // تسجيل الخروج من النظام بعد التأكيد
    function handleLogout() {
        const auth = App.Auth;
        if (!auth) return;
        const user = auth.currentUser();
        UI.confirmDialog({
            title: 'تسجيل الخروج',
            message: 'هل تريد تسجيل الخروج من النظام؟ ستحتاج لإدخال اسم المستخدم وكلمة المرور مرة أخرى للدخول.',
            confirmText: 'نعم، تسجيل الخروج',
            cancelText: 'إلغاء',
            danger: false,
            onConfirm: () => {
                if (user) {
                    Storage.logActivity('logout', 'المستخدمون', `تسجيل خروج المستخدم ${user.name || user.username} (${user.username})`);
                    Storage.saveDatabase();
                }
                auth.logout();
                try {
                    sessionStorage.setItem('smart_accounting_logout_flash', '1');
                } catch (err) { /* تجاهل */ }
                window.location.replace('login.html');
            }
        });
    }

    // تهيئة التطبيق عند اكتمال تحميل الصفحة
    function initApp() {
        const auth = App.Auth;
        if (!auth) return;

        // حماية الصفحة: لا يعمل النظام إلا بجلسة مستخدم صالحة
        const currentUser = auth.requireAuth('login.html');
        if (!currentUser) return;

        Storage.loadDatabase();

        // تسجيل عملية الدخول مرة واحدة بعد التحويل من صفحة تسجيل الدخول
        try {
            if (sessionStorage.getItem('smart_accounting_just_logged_in') === '1') {
                sessionStorage.removeItem('smart_accounting_just_logged_in');
                Storage.logActivity('login', 'المستخدمون', `تسجيل دخول المستخدم ${currentUser.name || currentUser.username} (${currentUser.username})`);
                Storage.saveDatabase();
            }
        } catch (err) { /* تجاهل */ }

        Accounting.recomputeInventory();
        hydrateNavIcons();
        UI.initModalEvents();

        // إخفاء الوظائف المقصورة على مدير النظام عن بقية الأدوار
        if (!auth.isAdmin()) {
            document.querySelectorAll('[data-admin-only="true"]').forEach((el) => el.classList.add('hidden'));
        }

        // تجهيز زر تسجيل الخروج وشريحة الحساب
        const logoutBtn = document.getElementById('logoutBtn');
        if (logoutBtn) {
            logoutBtn.innerHTML = Utils.getIcon('logout');
            logoutBtn.addEventListener('click', handleLogout);
        }
        const userChipBtn = document.getElementById('userChipBtn');
        if (userChipBtn) userChipBtn.addEventListener('click', openAccountModal);

        // تنبيه المستخدم إن كان لا يزال يستخدم كلمة المرور الافتراضية
        if (currentUser.username === 'admin' && currentUser.mustChangePassword) {
            setTimeout(() => {
                UI.showToast('تنبيه: ما زلت تستخدم كلمة المرور الافتراضية. اضغط على اسمك أسفل القائمة الجانبية لتغييرها.', 'warning', 7000);
            }, 900);
        }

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
