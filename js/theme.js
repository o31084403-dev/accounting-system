/* إدارة سمة الواجهة (فاتح: أبيض وأخضر افتراضياً / داكن) وحفظ اختيار المستخدم */
(function (global) {
    'use strict';

    const THEME_KEY = 'smart_accounting_theme';
    const DEFAULT_THEME = 'light';

    const SUN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
    const MOON_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

    function readStoredTheme() {
        try {
            const saved = global.localStorage.getItem(THEME_KEY);
            return saved === 'dark' || saved === 'light' ? saved : DEFAULT_THEME;
        } catch (e) {
            return DEFAULT_THEME;
        }
    }

    function applyTheme(theme) {
        const next = theme === 'dark' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', next);
        updateToggleButtons(next);
        return next;
    }

    function setTheme(theme) {
        const next = applyTheme(theme);
        try {
            global.localStorage.setItem(THEME_KEY, next);
        } catch (e) { /* تجاهل أخطاء التخزين */ }
        return next;
    }

    function toggleTheme() {
        const current = document.documentElement.getAttribute('data-theme') || DEFAULT_THEME;
        return setTheme(current === 'dark' ? 'light' : 'dark');
    }

    function updateToggleButtons(theme) {
        const isDark = theme === 'dark';
        const label = isDark ? 'التبديل إلى الوضع الفاتح (أبيض وأخضر)' : 'التبديل إلى الوضع الداكن';
        const shortText = isDark ? 'فاتح' : 'داكن';
        document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
            btn.setAttribute('aria-label', label);
            btn.setAttribute('title', label);
            btn.setAttribute('aria-pressed', String(isDark));
            const iconSlot = btn.querySelector('.theme-icon');
            const textSlot = btn.querySelector('.theme-label');
            if (iconSlot) iconSlot.innerHTML = isDark ? SUN_ICON : MOON_ICON;
            else btn.innerHTML = isDark ? SUN_ICON : MOON_ICON;
            if (textSlot) textSlot.textContent = shortText;
        });
    }

    function bindButtons() {
        document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
            if (btn.dataset.themeBound === '1') return;
            btn.dataset.themeBound = '1';
            btn.addEventListener('click', toggleTheme);
        });
        updateToggleButtons(document.documentElement.getAttribute('data-theme') || readStoredTheme());
    }

    // تطبيق السمة فوراً قبل رسم الصفحة لمنع الوميض
    applyTheme(readStoredTheme());

    document.addEventListener('DOMContentLoaded', bindButtons);

    // مزامنة السمة إذا تغيرت في تبويب آخر
    global.addEventListener('storage', (e) => {
        if (e.key === THEME_KEY && (e.newValue === 'light' || e.newValue === 'dark')) {
            applyTheme(e.newValue);
        }
    });

    global.AccountingTheme = {
        get: () => document.documentElement.getAttribute('data-theme') || readStoredTheme(),
        set: setTheme,
        toggle: toggleTheme,
        bind: bindButtons
    };
})(window);
