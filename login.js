/* منطق صفحة تسجيل الدخول */
(function (global) {
    'use strict';

    const App = global.AccountingApp || {};
    const Auth = App.Auth;
    const DB_KEY = 'smart_accounting_system_v1';

    const MAX_ATTEMPTS = 5;
    const LOCK_SECONDS = 30;

    let failedAttempts = 0;
    let lockTimer = null;

    function $(id) {
        return document.getElementById(id);
    }

    // قراءة بيانات المنشأة من قاعدة البيانات المحلية لعرض الهوية البصرية
    function readBranding() {
        try {
            const raw = global.localStorage.getItem(DB_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            return parsed && parsed.settings ? parsed.settings : null;
        } catch (err) {
            return null;
        }
    }

    // تعبئة اسم المنشأة والشعار
    function hydrateBranding() {
        const s = readBranding() || {};
        const name = (s.businessName || '').trim() || 'المنظومة المحاسبية';
        const tag = (s.businessTag || '').trim() || 'نظام مالي متكامل';

        const heroName = $('heroBusinessName');
        const heroTag = $('heroBusinessTag');
        if (heroName) heroName.textContent = name;
        if (heroTag) heroTag.textContent = tag;

        const defaultLogoSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19h16M6 16v-5M10 16V8M14 16v-3M18 16V6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        const logoHtml = s.businessLogo ? `<img src="${s.businessLogo}" alt="شعار المنشأة">` : defaultLogoSvg;
        const heroLogo = $('heroLogoBox');
        const mobileLogo = $('mobileLogoBox');
        if (heroLogo) heroLogo.innerHTML = logoHtml;
        if (mobileLogo) mobileLogo.innerHTML = logoHtml;

        const copyName = $('copyName');
        if (copyName) copyName.textContent = name;
        const year = $('copyYear');
        if (year) year.textContent = String(new Date().getFullYear());
        document.title = `تسجيل الدخول | ${name}`;
    }

    // إظهار رسالة خطأ أو نجاح أعلى النموذج
    function showAlert(message, type = 'error') {
        const box = $('loginAlert');
        if (!box) return;
        if (!message) {
            box.className = 'login-alert hidden';
            box.textContent = '';
            return;
        }
        box.className = 'login-alert' + (type === 'success' ? ' success' : '');
        box.textContent = message;
    }

    // تعطيل زر الدخول مع مؤشر تحميل
    function setBusy(busy) {
        const btn = $('loginSubmitBtn');
        const label = btn ? btn.querySelector('.submit-label') : null;
        const spinner = btn ? btn.querySelector('.submit-spinner') : null;
        if (!btn) return;
        btn.disabled = Boolean(busy);
        if (label) label.textContent = busy ? 'جارٍ التحقق...' : 'دخول إلى النظام';
        if (spinner) spinner.classList.toggle('hidden', !busy);
    }

    // تفعيل قفل مؤقت بعد عدة محاولات فاشلة
    function startLockout() {
        const btn = $('loginSubmitBtn');
        const label = btn ? btn.querySelector('.submit-label') : null;
        let remaining = LOCK_SECONDS;
        if (!btn || !label) return;
        btn.disabled = true;
        label.textContent = `محاولات كثيرة — انتظر ${remaining} ثانية`;
        lockTimer = global.setInterval(() => {
            remaining -= 1;
            if (remaining <= 0) {
                global.clearInterval(lockTimer);
                lockTimer = null;
                failedAttempts = 0;
                btn.disabled = false;
                label.textContent = 'دخول إلى النظام';
                showAlert('');
                return;
            }
            label.textContent = `محاولات كثيرة — انتظر ${remaining} ثانية`;
        }, 1000);
    }

    // معالجة إرسال نموذج الدخول
    async function handleSubmit(event) {
        event.preventDefault();
        if (lockTimer) return;

        const usernameInput = $('loginUsername');
        const passwordInput = $('loginPassword');
        const username = (usernameInput.value || '').trim();
        const password = passwordInput.value || '';

        if (!username) {
            showAlert('يرجى إدخال اسم المستخدم.');
            usernameInput.focus();
            return;
        }
        if (!password) {
            showAlert('يرجى إدخال كلمة المرور.');
            passwordInput.focus();
            return;
        }

        showAlert('');
        setBusy(true);

        try {
            // تأخير بسيط لتفادي هجمات التخمين السريع وتحسين الإحساس بالاستجابة
            const [result] = await Promise.all([
                Auth.login(username, password, Boolean($('rememberMe').checked)),
                new Promise((resolve) => global.setTimeout(resolve, 260))
            ]);

            if (!result.ok) {
                failedAttempts += 1;
                setBusy(false);
                showAlert(result.error || 'تعذر تسجيل الدخول.');
                passwordInput.value = '';
                passwordInput.focus();
                if (failedAttempts >= MAX_ATTEMPTS) startLockout();
                return;
            }

            // تعيين علامة لسجل النشاط داخل التطبيق
            try {
                global.sessionStorage.setItem('smart_accounting_just_logged_in', '1');
                global.sessionStorage.removeItem('smart_accounting_logout_flash');
            } catch (err) { /* تجاهل */ }

            const label = $('loginSubmitBtn').querySelector('.submit-label');
            if (label) label.textContent = 'تم الدخول بنجاح، جارٍ التحويل...';
            global.setTimeout(() => global.location.replace('index.html'), 220);
        } catch (err) {
            console.error('خطأ غير متوقع أثناء تسجيل الدخول:', err);
            setBusy(false);
            showAlert('حدث خطأ غير متوقع، حاول مرة أخرى.');
        }
    }

    // ربط أحداث الصفحة
    function bindEvents() {
        const form = $('loginForm');
        if (form) form.addEventListener('submit', handleSubmit);

        const toggleBtn = $('togglePasswordBtn');
        const passwordInput = $('loginPassword');
        if (toggleBtn && passwordInput) {
            toggleBtn.addEventListener('click', () => {
                const show = passwordInput.type === 'password';
                passwordInput.type = show ? 'text' : 'password';
                toggleBtn.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
                toggleBtn.setAttribute('title', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
                toggleBtn.querySelector('.eye-open').classList.toggle('hidden', show);
                toggleBtn.querySelector('.eye-off').classList.toggle('hidden', !show);
                passwordInput.focus();
            });
        }

        const forgotBtn = $('forgotPasswordBtn');
        const forgotBox = $('forgotBox');
        if (forgotBtn && forgotBox) {
            forgotBtn.addEventListener('click', () => {
                const isOpen = !forgotBox.classList.contains('hidden');
                if (isOpen) {
                    forgotBox.classList.add('hidden');
                    return;
                }
                const hint = Auth.isUsingDefaultPassword()
                    ? 'لا تزال كلمة المرور الافتراضية فعالة: اسم المستخدم <strong class="num">admin</strong> وكلمة المرور <strong class="num">admin123</strong>. سجّل الدخول ثم غيّرها من قائمة الحساب أسفل القائمة الجانبية.'
                    : 'لأسباب أمنية لا يمكن إرسال كلمة المرور تلقائياً. اطلب من مدير النظام إعادة تعيين كلمة المرور لك من صفحة «المستخدمون».';
                forgotBox.innerHTML = hint;
                forgotBox.classList.remove('hidden');
            });
        }

        // مسح الخطأ عند بدء الكتابة
        ['loginUsername', 'loginPassword'].forEach((id) => {
            const el = $(id);
            if (el) el.addEventListener('input', () => {
                const box = $('loginAlert');
                if (box && !box.classList.contains('hidden')) showAlert('');
            });
        });
    }

    function init() {
        if (!Auth) return;

        // إذا كانت الجلسة صالحة أصلاً انتقل مباشرة للنظام
        if (Auth.redirectIfAuthenticated('index.html')) return;

        hydrateBranding();
        bindEvents();

        // عرض تلميح أول استخدام فقط عند بقاء كلمة المرور الافتراضية
        const hint = $('defaultHint');
        const refreshHint = () => {
            if (hint) hint.classList.toggle('hidden', !Auth.isUsingDefaultPassword());
        };
        refreshHint();
        // انتظار جهوزية حساب المدير الافتراضي (يُنشأ بشكل غير متزامن عند أول تشغيل)
        Promise.resolve(Auth.ensureDefaultAdmin()).then(refreshHint).catch(() => {});

        // عرض رسالة نجاح تسجيل الخروج إن وجدت
        try {
            if (global.sessionStorage.getItem('smart_accounting_logout_flash') === '1') {
                global.sessionStorage.removeItem('smart_accounting_logout_flash');
                showAlert('تم تسجيل الخروج بنجاح. نراك قريباً!', 'success');
            }
        } catch (err) { /* تجاهل */ }

        const usernameInput = $('loginUsername');
        if (usernameInput) usernameInput.focus();
    }

    document.addEventListener('DOMContentLoaded', init);
})(window);
