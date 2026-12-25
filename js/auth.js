/* وحدة المصادقة وإدارة المستخدمين: تسجيل الدخول، الجلسات، كلمات المرور، الأدوار */
(function (global) {
    'use strict';

    global.AccountingApp = global.AccountingApp || {};

    // مفتاح تخزين حسابات المستخدمين منفصل عن قاعدة البيانات المالية
    const AUTH_KEY = 'smart_accounting_auth_v1';
    const SESSION_HOURS_SHORT = 12;      // جلسة بدون "تذكرني"
    const SESSION_DAYS_REMEMBER = 30;    // جلسة مع "تذكرني"

    const ROLES = {
        admin: { label: 'مدير النظام', description: 'صلاحية كاملة تشمل إدارة المستخدمين والنسخ الاحتياطي' },
        accountant: { label: 'محاسب', description: 'كل العمليات المحاسبية والمالية بدون إدارة المستخدمين أو استعادة البيانات' }
    };

    // توليد معرف فريد
    function uid(prefix) {
        return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    }

    // توليد ملح عشوائي لكلمة المرور
    function makeSalt() {
        const bytes = new Uint8Array(16);
        if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
            global.crypto.getRandomValues(bytes);
        } else {
            for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
        }
        return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }

    // تجزئة بديلة بسيطة تُستخدم فقط عند عدم توفر Web Crypto (مثلاً فتح الملف مباشرة)
    function fallbackHash(text) {
        let h1 = 0xdeadbeef;
        let h2 = 0x41c6ce57;
        for (let i = 0; i < text.length; i++) {
            const ch = text.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return 'fb$' + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
    }

    // حساب بصمة كلمة المرور (SHA-256 مع الملح) بشكل غير متزامن
    async function hashPassword(password, salt) {
        const input = `${salt}:${password}`;
        if (global.crypto && global.crypto.subtle && typeof global.TextEncoder === 'function') {
            try {
                const data = new TextEncoder().encode(input);
                const digest = await global.crypto.subtle.digest('SHA-256', data);
                const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
                return 'sha256$' + hex;
            } catch (err) {
                // تجاهل والانتقال للتجزئة البديلة
            }
        }
        return fallbackHash(input);
    }

    // حماية من هجمات المقارنة الزمنية عبر مقارنة ثابتة الزمن تقريبياً
    function safeEqual(a, b) {
        const sa = String(a || '');
        const sb = String(b || '');
        if (sa.length !== sb.length) return false;
        let diff = 0;
        for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
        return diff === 0;
    }

    // قراءة مخزن المصادقة الخام
    function readStore() {
        try {
            const raw = global.localStorage.getItem(AUTH_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.users)) return null;
            return parsed;
        } catch (err) {
            return null;
        }
    }

    // كتابة مخزن المصادقة
    function writeStore(store) {
        try {
            global.localStorage.setItem(AUTH_KEY, JSON.stringify(store));
            return true;
        } catch (err) {
            console.error('تعذر حفظ بيانات المستخدمين:', err);
            return false;
        }
    }

    // إنشاء حساب المدير الافتراضي عند أول تشغيل فقط
    async function createDefaultAdminIfNeeded() {
        const store = readStore();
        if (store && store.users.length > 0) return store;
        const salt = makeSalt();
        const passwordHash = await hashPassword('admin123', salt);
        const nextStore = {
            version: 1,
            users: [{
                id: uid('usr'),
                username: 'admin',
                name: 'مدير النظام',
                role: 'admin',
                active: true,
                salt,
                passwordHash,
                mustChangePassword: true,
                usesDefaultPassword: true,
                createdAt: new Date().toISOString(),
                lastLoginAt: null
            }],
            session: null
        };
        writeStore(nextStore);
        return nextStore;
    }

    // تهيئة واحدة مشتركة حتى لا يتكرر إنشاء الحساب عند تعدد الاستدعاءات
    let initPromise = null;
    function ensureDefaultAdmin() {
        if (!initPromise) {
            initPromise = createDefaultAdminIfNeeded().catch((err) => {
                initPromise = null;
                throw err;
            });
        }
        return initPromise;
    }

    // الحصول على المخزن مع ضمان تهيئته
    function getStore() {
        const store = readStore();
        if (store && store.users.length > 0) return store;
        return { version: 1, users: [], session: null };
    }

    // هل لا يزال حساب المدير الافتراضي بكلمة المرور الافتراضية (admin123)؟
    function isUsingDefaultPassword() {
        const admin = getStore().users.find((u) => u.username === 'admin' && u.usesDefaultPassword);
        return Boolean(admin);
    }

    // البحث عن مستخدم باسم المستخدم (بدون حساسية لحالة الأحرف)
    function findUserByUsername(username) {
        const target = String(username || '').trim().toLowerCase();
        return getStore().users.find((u) => String(u.username).toLowerCase() === target) || null;
    }

    // البحث عن مستخدم بالمعرف
    function findUserById(id) {
        return getStore().users.find((u) => u.id === id) || null;
    }

    // بيانات المستخدم الحالي من الجلسة (أو null)
    function currentUser() {
        const store = getStore();
        const session = store.session;
        if (!session || !session.userId) return null;
        if (!session.expiresAt || new Date(session.expiresAt).getTime() <= Date.now()) {
            store.session = null;
            writeStore(store);
            return null;
        }
        const user = store.users.find((u) => u.id === session.userId);
        if (!user || !user.active) {
            store.session = null;
            writeStore(store);
            return null;
        }
        return user;
    }

    // هل الجلسة صالحة؟
    function isAuthenticated() {
        return Boolean(currentUser());
    }

    // الحصول على المستخدم الحالي أو كائن فارغ
    function getCurrentUserSafe() {
        return currentUser() || { id: '', username: '', name: 'زائر', role: '', active: false };
    }

    // هل المستخدم الحالي يملك دور معين؟
    function hasRole(role) {
        const user = currentUser();
        return Boolean(user && user.role === role);
    }

    function isAdmin() {
        return hasRole('admin');
    }

    // تسجيل الدخول
    async function login(username, password, remember = false) {
        await ensureDefaultAdmin();
        const store = getStore();
        const user = findUserByUsername(username);

        if (!user) {
            return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
        }
        const candidate = await hashPassword(String(password || ''), user.salt);
        if (!safeEqual(candidate, user.passwordHash)) {
            return { ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
        }
        if (!user.active) {
            return { ok: false, error: 'هذا الحساب معطل حالياً. تواصل مع مدير النظام لتفعيله.' };
        }

        const now = new Date();
        user.lastLoginAt = now.toISOString();
        const ttlMs = remember ? SESSION_DAYS_REMEMBER * 24 * 60 * 60 * 1000 : SESSION_HOURS_SHORT * 60 * 60 * 1000;
        store.session = {
            userId: user.id,
            startedAt: now.toISOString(),
            expiresAt: new Date(now.getTime() + ttlMs).toISOString(),
            remember: Boolean(remember)
        };
        writeStore(store);
        return { ok: true, user };
    }

    // تسجيل الخروج
    function logout() {
        const store = getStore();
        store.session = null;
        writeStore(store);
    }

    // تصدير صفحة تسجيل الدخول إذا لم تكن هناك جلسة صالحة
    function requireAuth(loginPage = 'login.html') {
        if (currentUser()) return currentUser();
        try {
            global.location.replace(loginPage);
        } catch (err) {
            // تجاهل
        }
        return null;
    }

    // حماية نموذج: إعادة التوجيه للنظام إذا كانت الجلسة صالحة أصلاً
    function redirectIfAuthenticated(target = 'index.html') {
        if (currentUser()) {
            try {
                global.location.replace(target);
            } catch (err) {
                // تجاهل
            }
            return true;
        }
        return false;
    }

    // التحقق من صحة اسم المستخدم
    function validateUsername(username) {
        const value = String(username || '').trim();
        if (!/^[A-Za-z0-9_.-]{3,30}$/.test(value)) {
            return 'اسم المستخدم يجب أن يكون من 3 إلى 30 حرفاً إنجليزياً أو أرقاماً أو ( _ . - ) بدون مسافات.';
        }
        return null;
    }

    // التحقق من قوة كلمة المرور
    function validatePassword(password) {
        const value = String(password || '');
        if (value.length < 6) return 'كلمة المرور يجب ألا تقل عن 6 أحرف.';
        if (/^\s+$/.test(value)) return 'كلمة المرور لا يمكن أن تكون مسافات فقط.';
        return null;
    }

    // إضافة مستخدم جديد
    async function createUser({ username, name, role = 'accountant', password, active = true }) {
        await ensureDefaultAdmin();
        const store = getStore();
        const unameError = validateUsername(username);
        if (unameError) return { ok: false, error: unameError };
        if (!ROLES[role]) return { ok: false, error: 'الدور المحدد غير صالح.' };
        const pwError = validatePassword(password);
        if (pwError) return { ok: false, error: pwError };
        if (findUserByUsername(username)) return { ok: false, error: 'اسم المستخدم مستخدم بالفعل، اختر اسماً آخر.' };

        const salt = makeSalt();
        const user = {
            id: uid('usr'),
            username: String(username).trim(),
            name: String(name || username).trim(),
            role,
            active: Boolean(active),
            salt,
            passwordHash: await hashPassword(password, salt),
            mustChangePassword: false,
            createdAt: new Date().toISOString(),
            lastLoginAt: null
        };
        store.users.push(user);
        writeStore(store);
        return { ok: true, user };
    }

    // حساب عدد المديرين النشطين (لحماية آخر مدير من الحذف أو التعطيل)
    function countActiveAdmins(store, ignoreId = null) {
        return store.users.filter((u) => u.role === 'admin' && u.active && u.id !== ignoreId).length;
    }

    // تعديل بيانات مستخدم (الاسم / الدور / الحالة)
    function updateUser(id, patch = {}) {
        const store = getStore();
        const user = store.users.find((u) => u.id === id);
        if (!user) return { ok: false, error: 'المستخدم غير موجود.' };

        const nextRole = patch.role && ROLES[patch.role] ? patch.role : user.role;
        const nextActive = typeof patch.active === 'boolean' ? patch.active : user.active;

        // منع إزالة صلاحية أو تعطيل آخر مدير نشط
        if (user.role === 'admin' && user.active && (nextRole !== 'admin' || !nextActive)) {
            if (countActiveAdmins(store, user.id) === 0) {
                return { ok: false, error: 'لا يمكن إزالة صلاحية أو تعطيل آخر مدير نشط في النظام.' };
            }
        }

        if (patch.name !== undefined && String(patch.name).trim()) user.name = String(patch.name).trim();
        user.role = nextRole;
        user.active = nextActive;
        writeStore(store);
        return { ok: true, user };
    }

    // إعادة تعيين كلمة مرور مستخدم (بدون الحاجة لكلمته القديمة)
    async function resetPassword(id, newPassword) {
        const store = getStore();
        const user = store.users.find((u) => u.id === id);
        if (!user) return { ok: false, error: 'المستخدم غير موجود.' };
        const pwError = validatePassword(newPassword);
        if (pwError) return { ok: false, error: pwError };
        user.salt = makeSalt();
        user.passwordHash = await hashPassword(newPassword, user.salt);
        user.mustChangePassword = true;
        user.usesDefaultPassword = false;
        writeStore(store);
        return { ok: true };
    }

    // تغيير كلمة مرور المستخدم الحالي مع التحقق من الكلمة القديمة
    async function changePassword(currentPassword, newPassword) {
        const store = getStore();
        const current = currentUser();
        if (!current) return { ok: false, error: 'انتهت الجلسة، يرجى تسجيل الدخول مرة أخرى.' };
        const user = store.users.find((u) => u.id === current.id);
        if (!user) return { ok: false, error: 'المستخدم غير موجود.' };

        const candidate = await hashPassword(String(currentPassword || ''), user.salt);
        if (!safeEqual(candidate, user.passwordHash)) {
            return { ok: false, error: 'كلمة المرور الحالية غير صحيحة.' };
        }
        const pwError = validatePassword(newPassword);
        if (pwError) return { ok: false, error: pwError };
        if (String(currentPassword) === String(newPassword)) {
            return { ok: false, error: 'كلمة المرور الجديدة يجب أن تختلف عن الحالية.' };
        }

        user.salt = makeSalt();
        user.passwordHash = await hashPassword(newPassword, user.salt);
        user.mustChangePassword = false;
        user.usesDefaultPassword = false;
        writeStore(store);
        return { ok: true };
    }

    // حذف مستخدم
    function deleteUser(id) {
        const store = getStore();
        const user = store.users.find((u) => u.id === id);
        if (!user) return { ok: false, error: 'المستخدم غير موجود.' };
        const current = currentUser();
        if (current && current.id === id) {
            return { ok: false, error: 'لا يمكنك حذف حسابك الحالي وأنت مسجل الدخول به.' };
        }
        if (user.role === 'admin' && user.active && countActiveAdmins(store, user.id) === 0) {
            return { ok: false, error: 'لا يمكن حذف آخر مدير نشط في النظام.' };
        }
        store.users = store.users.filter((u) => u.id !== id);
        if (store.session && store.session.userId === id) store.session = null;
        writeStore(store);
        return { ok: true };
    }

    // قائمة المستخدمين للعرض (بدون حقول البصمة الحساسة)
    function listUsers() {
        return getStore().users.map((u) => ({
            id: u.id,
            username: u.username,
            name: u.name,
            role: u.role,
            roleLabel: (ROLES[u.role] && ROLES[u.role].label) || u.role,
            active: Boolean(u.active),
            mustChangePassword: Boolean(u.mustChangePassword),
            createdAt: u.createdAt,
            lastLoginAt: u.lastLoginAt
        }));
    }

    // تهيئة المخزن فوراً (بدون انتظار) لضمان وجود بنية صالحة
    ensureDefaultAdmin().catch(() => {});

    global.AccountingApp.Auth = {
        AUTH_KEY,
        ROLES,
        ensureDefaultAdmin,
        isUsingDefaultPassword,
        login,
        logout,
        currentUser,
        getCurrentUserSafe,
        isAuthenticated,
        isAdmin,
        hasRole,
        requireAuth,
        redirectIfAuthenticated,
        validateUsername,
        validatePassword,
        createUser,
        updateUser,
        resetPassword,
        changePassword,
        deleteUser,
        listUsers,
        findUserById,
        findUserByUsername
    };
})(window);
