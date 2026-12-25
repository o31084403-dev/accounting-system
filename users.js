/* وحدة إدارة المستخدمين والصلاحيات (لمدير النظام فقط) */
(function (global) {
    'use strict';

    const { Utils, Storage, UI, Auth } = global.AccountingApp;
    const { escapeHtml, formatDateTime, getIcon } = Utils;

    // تسجيل العملية في سجل النشاط ثم إعادة الرسم
    function logUserAction(actionType, description) {
        Storage.logActivity(actionType, 'المستخدمون', description);
        Storage.saveDatabase();
    }

    // نافذة إضافة أو تعديل مستخدم
    function openUserModal(existing, onDone) {
        const isEdit = Boolean(existing);
        const me = Auth.currentUser();
        const isSelf = isEdit && me && me.id === existing.id;

        const bodyHtml = `
            <form id="userForm" autocomplete="off">
                <div class="grid" style="gap:12px">
                    <div class="form-group">
                        <label class="form-label">الاسم الكامل<span class="req">*</span></label>
                        <input type="text" name="name" class="form-control" required maxlength="60" value="${isEdit ? escapeHtml(existing.name || '') : ''}" placeholder="مثال: أحمد محمد">
                    </div>
                    <div class="form-group">
                        <label class="form-label">اسم المستخدم<span class="req">*</span></label>
                        <input type="text" name="username" class="form-control num" required maxlength="30" dir="ltr" style="text-align:right"
                            value="${isEdit ? escapeHtml(existing.username || '') : ''}" placeholder="ahmed.m" ${isEdit ? 'readonly' : ''}>
                        ${isEdit
                            ? '<span class="form-hint">اسم المستخدم غير قابل للتعديل بعد الإنشاء.</span>'
                            : '<span class="form-hint">من 3 إلى 30 حرفاً إنجليزياً أو أرقاماً أو ( _ . - ) بدون مسافات.</span>'}
                    </div>
                    <div class="form-group">
                        <label class="form-label">الدور والصلاحية<span class="req">*</span></label>
                        <select name="role" class="form-control" ${isSelf ? 'disabled' : ''}>
                            ${Object.entries(Auth.ROLES).map(([key, info]) => `<option value="${key}" ${isEdit && existing.role === key ? 'selected' : ''}>${escapeHtml(info.label)}</option>`).join('')}
                        </select>
                        <span class="form-hint" id="roleHint"></span>
                    </div>
                    ${isEdit ? `
                    <div class="form-group">
                        <label class="checkbox-row">
                            <input type="checkbox" name="active" ${existing.active ? 'checked' : ''} ${isSelf ? 'disabled' : ''}>
                            <span>الحساب نشط ويمكنه تسجيل الدخول</span>
                        </label>
                        ${isSelf ? '<span class="form-hint">لا يمكنك تغيير دورك أو تعطيل حسابك الحالي.</span>' : ''}
                    </div>` : `
                    <div class="grid" style="grid-template-columns:1fr 1fr;gap:12px">
                        <div class="form-group">
                            <label class="form-label">كلمة المرور<span class="req">*</span></label>
                            <input type="password" name="password" class="form-control" required minlength="6" autocomplete="new-password">
                        </div>
                        <div class="form-group">
                            <label class="form-label">تأكيد كلمة المرور<span class="req">*</span></label>
                            <input type="password" name="confirmPassword" class="form-control" required minlength="6" autocomplete="new-password">
                        </div>
                    </div>
                    <span class="form-hint">كلمة المرور 6 أحرف على الأقل. سيُطلب من المستخدم تغييرها لاحقاً إن رغبت عبر زر إعادة التعيين.</span>`}
                </div>
                <div id="userFormError" class="alert alert-danger mt-2 hidden"></div>
            </form>
        `;

        const footerHtml = `
            <button type="button" class="btn btn-secondary" id="userCancelBtn">إلغاء</button>
            <button type="submit" form="userForm" class="btn btn-primary" id="userSaveBtn">${getIcon(isEdit ? 'edit' : 'plus')}<span>${isEdit ? 'حفظ التعديلات' : 'إنشاء المستخدم'}</span></button>
        `;

        UI.openModal({
            title: isEdit ? 'تعديل بيانات المستخدم' : 'إضافة مستخدم جديد',
            size: 'sm',
            bodyHtml,
            footerHtml,
            onOpen: (dialog) => {
                const form = dialog.querySelector('#userForm');
                const errorBox = dialog.querySelector('#userFormError');
                const saveBtn = dialog.querySelector('#userSaveBtn');
                const roleSelect = form.querySelector('[name="role"]');
                const roleHint = form.querySelector('#roleHint');

                const updateRoleHint = () => {
                    if (roleHint && Auth.ROLES[roleSelect.value]) roleHint.textContent = Auth.ROLES[roleSelect.value].description;
                };
                updateRoleHint();
                roleSelect.addEventListener('change', updateRoleHint);

                dialog.querySelector('#userCancelBtn').addEventListener('click', UI.closeModal);
                const firstInput = form.querySelector('[name="name"]');
                if (firstInput) firstInput.focus();

                form.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    errorBox.classList.add('hidden');
                    const fd = new FormData(form);
                    const name = String(fd.get('name') || '').trim();
                    const role = isSelf ? existing.role : String(fd.get('role') || 'accountant');
                    const active = isSelf ? existing.active : Boolean(form.querySelector('[name="active"]') && form.querySelector('[name="active"]').checked);

                    if (!name) {
                        errorBox.textContent = 'يرجى إدخال الاسم الكامل.';
                        errorBox.classList.remove('hidden');
                        return;
                    }

                    saveBtn.disabled = true;
                    try {
                        if (isEdit) {
                            const result = Auth.updateUser(existing.id, { name, role, active });
                            if (!result.ok) {
                                errorBox.textContent = result.error;
                                errorBox.classList.remove('hidden');
                                return;
                            }
                            logUserAction('update', `تعديل بيانات المستخدم (${existing.username})`);
                            UI.closeModal();
                            UI.refreshShellChrome();
                            UI.showToast('تم حفظ تعديلات المستخدم بنجاح.', 'success');
                            if (onDone) onDone();
                        } else {
                            const username = String(fd.get('username') || '').trim();
                            const password = String(fd.get('password') || '');
                            const confirmPassword = String(fd.get('confirmPassword') || '');
                            if (password !== confirmPassword) {
                                errorBox.textContent = 'كلمتا المرور غير متطابقتين.';
                                errorBox.classList.remove('hidden');
                                return;
                            }
                            const result = await Auth.createUser({ name, username, role, password, active: true });
                            if (!result.ok) {
                                errorBox.textContent = result.error;
                                errorBox.classList.remove('hidden');
                                return;
                            }
                            logUserAction('add', `إضافة مستخدم جديد (${result.user.username}) بدور ${Auth.ROLES[role] ? Auth.ROLES[role].label : role}`);
                            UI.closeModal();
                            UI.showToast('تم إنشاء المستخدم بنجاح.', 'success');
                            if (onDone) onDone();
                        }
                    } finally {
                        saveBtn.disabled = false;
                    }
                });
            }
        });
    }

    // نافذة إعادة تعيين كلمة مرور مستخدم
    function openResetPasswordModal(user, onDone) {
        UI.openModal({
            title: 'إعادة تعيين كلمة المرور',
            size: 'sm',
            bodyHtml: `
                <div class="alert alert-warning mb-3">سيتم تعيين كلمة مرور جديدة للمستخدم <strong>${escapeHtml(user.name)}</strong> (<span class="num">@${escapeHtml(user.username)}</span>) وسيُطلب منه تغييرها لاحقاً.</div>
                <form id="resetPasswordForm" autocomplete="off">
                    <div class="grid" style="gap:12px">
                        <div class="form-group">
                            <label class="form-label">كلمة المرور الجديدة<span class="req">*</span></label>
                            <input type="password" name="newPassword" class="form-control" required minlength="6" autocomplete="new-password">
                            <span class="form-hint">6 أحرف على الأقل.</span>
                        </div>
                        <div class="form-group">
                            <label class="form-label">تأكيد كلمة المرور الجديدة<span class="req">*</span></label>
                            <input type="password" name="confirmPassword" class="form-control" required minlength="6" autocomplete="new-password">
                        </div>
                    </div>
                    <div id="resetPasswordError" class="alert alert-danger mt-2 hidden"></div>
                </form>
            `,
            footerHtml: `
                <button type="button" class="btn btn-secondary" id="resetCancelBtn">إلغاء</button>
                <button type="submit" form="resetPasswordForm" class="btn btn-primary" id="resetSaveBtn">${getIcon('key')}<span>تعيين كلمة المرور</span></button>
            `,
            onOpen: (dialog) => {
                const form = dialog.querySelector('#resetPasswordForm');
                const errorBox = dialog.querySelector('#resetPasswordError');
                const saveBtn = dialog.querySelector('#resetSaveBtn');
                dialog.querySelector('#resetCancelBtn').addEventListener('click', UI.closeModal);
                const firstInput = form.querySelector('[name="newPassword"]');
                if (firstInput) firstInput.focus();

                form.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    errorBox.classList.add('hidden');
                    const fd = new FormData(form);
                    const newPassword = String(fd.get('newPassword') || '');
                    const confirmPassword = String(fd.get('confirmPassword') || '');
                    if (newPassword !== confirmPassword) {
                        errorBox.textContent = 'كلمتا المرور غير متطابقتين.';
                        errorBox.classList.remove('hidden');
                        return;
                    }
                    saveBtn.disabled = true;
                    try {
                        const result = await Auth.resetPassword(user.id, newPassword);
                        if (!result.ok) {
                            errorBox.textContent = result.error;
                            errorBox.classList.remove('hidden');
                            return;
                        }
                        logUserAction('update', `إعادة تعيين كلمة مرور المستخدم (${user.username})`);
                        UI.closeModal();
                        UI.showToast('تم تعيين كلمة المرور الجديدة بنجاح.', 'success');
                        if (onDone) onDone();
                    } finally {
                        saveBtn.disabled = false;
                    }
                });
            }
        });
    }

    // عرض صفحة المستخدمين والصلاحيات
    function render(container) {
        if (!Auth.isAdmin()) {
            container.innerHTML = `<div class="alert alert-danger">ليس لديك صلاحية للوصول إلى إدارة المستخدمين.</div>`;
            return;
        }

        let page = 1;

        container.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <div>
                        <div class="card-title">حسابات المستخدمين</div>
                        <div class="card-subtitle">إضافة المستخدمين وتحديد الأدوار وإعادة تعيين كلمات المرور</div>
                    </div>
                    <button type="button" class="btn btn-primary btn-sm" id="addUserBtn">${getIcon('plus')}<span>مستخدم جديد</span></button>
                </div>
                <div class="card-body">
                    <div class="alert alert-info mb-3">
                        <strong>الأدوار:</strong>
                        <span>«مدير النظام» لديه صلاحية كاملة تشمل إدارة المستخدمين واستعادة النسخ الاحتياطي وإعادة ضبط النظام، أما «محاسب» فيستطيع تنفيذ كل العمليات المالية والاطلاع على كل الصفحات ما عدا إدارة المستخدمين.</span>
                    </div>
                    <div id="usersTableWrap"></div>
                </div>
            </div>
        `;

        const wrap = container.querySelector('#usersTableWrap');

        function draw() {
            const me = Auth.currentUser();
            const rows = Auth.listUsers();

            UI.renderDataTable(wrap, {
                rows,
                page,
                pageSize: 8,
                emptyTitle: 'لا يوجد مستخدمون',
                emptyText: 'أضف مستخدماً جديداً للبدء.',
                columns: [
                    {
                        label: 'المستخدم',
                        render: (u) => `
                            <div class="user-cell">
                                <span class="user-avatar sm">${escapeHtml(((u.name || u.username).trim().charAt(0) || 'م').toUpperCase())}</span>
                                <div>
                                    <strong>${escapeHtml(u.name || u.username)}</strong>
                                    ${me && u.id === me.id ? ' <span class="badge badge-info">أنت</span>' : ''}
                                    <div class="small text-muted num">@${escapeHtml(u.username)}</div>
                                </div>
                            </div>`
                    },
                    {
                        label: 'الدور',
                        render: (u) => `<span class="badge ${u.role === 'admin' ? 'badge-blue' : 'badge-slate'}">${escapeHtml(u.roleLabel)}</span>
                            ${u.mustChangePassword ? '<span class="badge badge-amber" title="لم يقم بتغيير كلمة المرور الافتراضية بعد">كلمة مرور افتراضية</span>' : ''}`
                    },
                    {
                        label: 'الحالة',
                        render: (u) => `<span class="badge ${u.active ? 'badge-green' : 'badge-red'}">${u.active ? 'نشط' : 'معطل'}</span>`
                    },
                    {
                        label: 'آخر دخول',
                        render: (u) => `<span class="num small">${u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'لم يسجل الدخول بعد'}</span>`
                    },
                    {
                        label: 'إجراءات',
                        render: (u) => {
                            const isSelf = me && u.id === me.id;
                            return `
                                <div class="flex items-center gap-1 flex-wrap">
                                    <button type="button" class="btn btn-ghost btn-xs" data-user-action="edit" data-id="${escapeHtml(u.id)}" title="تعديل">${getIcon('edit')}<span>تعديل</span></button>
                                    <button type="button" class="btn btn-ghost btn-xs" data-user-action="reset" data-id="${escapeHtml(u.id)}" title="إعادة تعيين كلمة المرور">${getIcon('key')}<span>كلمة المرور</span></button>
                                    ${isSelf ? '' : `<button type="button" class="btn btn-ghost btn-xs" data-user-action="toggle" data-id="${escapeHtml(u.id)}" title="${u.active ? 'تعطيل الحساب' : 'تفعيل الحساب'}">${u.active ? 'تعطيل' : 'تفعيل'}</button>
                                    <button type="button" class="btn btn-outline-danger btn-xs" data-user-action="delete" data-id="${escapeHtml(u.id)}" title="حذف">${getIcon('trash')}<span>حذف</span></button>`}
                                </div>`;
                        }
                    }
                ],
                onPageChange: (p) => { page = p; draw(); }
            });
        }

        // ربط أحداث الأزرار داخل الجدول
        wrap.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-user-action]');
            if (!btn) return;
            const id = btn.dataset.id;
            const action = btn.dataset.userAction;
            const user = Auth.findUserById(id);
            if (!user) {
                UI.showToast('المستخدم غير موجود، ربما تم حذفه.', 'warning');
                draw();
                return;
            }

            if (action === 'edit') {
                openUserModal({
                    id: user.id,
                    username: user.username,
                    name: user.name,
                    role: user.role,
                    active: Boolean(user.active)
                }, draw);
                return;
            }

            if (action === 'reset') {
                openResetPasswordModal({ id: user.id, username: user.username, name: user.name }, draw);
                return;
            }

            if (action === 'toggle') {
                const nextActive = !user.active;
                const result = Auth.updateUser(id, { active: nextActive });
                if (!result.ok) {
                    UI.showToast(result.error, 'warning');
                    return;
                }
                logUserAction('update', `${nextActive ? 'تفعيل' : 'تعطيل'} حساب المستخدم (${user.username})`);
                UI.showToast(nextActive ? 'تم تفعيل الحساب.' : 'تم تعطيل الحساب.', 'success');
                draw();
                return;
            }

            if (action === 'delete') {
                UI.confirmDialog({
                    title: 'حذف المستخدم',
                    message: `هل تريد حذف حساب المستخدم «${user.name || user.username}» (@${user.username}) نهائياً؟ لن يتمكن من تسجيل الدخول بعد ذلك.`,
                    confirmText: 'نعم، احذف المستخدم',
                    danger: true,
                    onConfirm: () => {
                        const result = Auth.deleteUser(id);
                        if (!result.ok) {
                            UI.showToast(result.error, 'warning');
                            return;
                        }
                        logUserAction('delete', `حذف المستخدم (${user.username})`);
                        UI.showToast('تم حذف المستخدم بنجاح.', 'success');
                        draw();
                    }
                });
            }
        });

        const addBtn = container.querySelector('#addUserBtn');
        if (addBtn) addBtn.addEventListener('click', () => openUserModal(null, () => { page = 1; draw(); }));

        draw();
    }

    global.AccountingApp.Modules = global.AccountingApp.Modules || {};
    global.AccountingApp.Modules.Users = { render };
})(window);
