/* أدوات واجهة المستخدم المشتركة: النوافذ المنبثقة، التأكيدات، الإشعارات، الجداول، الطباعة */
(function (global) {
    'use strict';

    const { escapeHtml, getIcon, formatDateTime } = global.AccountingApp.Utils;

    // إظهار إشعار منبثق (Toast)
    function showToast(message, type = 'info', duration = 3800) {
        const container = document.getElementById('toastContainer');
        if (!container) return;
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(-16px)';
            toast.style.transition = 'all 0.2s ease';
            setTimeout(() => toast.remove(), 220);
        }, duration);
    }

    // حالة النافذة المنبثقة الحالية
    let modalCloseHandler = null;

    // فتح نافذة منبثقة احترافية
    function openModal({ title, bodyHtml, footerHtml = '', size = '', onOpen = null, onClose = null }) {
        const root = document.getElementById('modalRoot');
        const dialog = document.getElementById('modalDialog');
        const titleEl = document.getElementById('modalTitle');
        const bodyEl = document.getElementById('modalBody');
        const footerEl = document.getElementById('modalFooter');

        dialog.className = 'modal-dialog' + (size ? ` modal-${size}` : '');
        titleEl.textContent = title;
        bodyEl.innerHTML = bodyHtml;
        footerEl.innerHTML = footerHtml;
        footerEl.classList.toggle('hidden', !footerHtml);

        modalCloseHandler = onClose;
        root.classList.remove('hidden');
        root.setAttribute('aria-hidden', 'false');
        document.body.classList.add('modal-open');

        if (typeof onOpen === 'function') {
            onOpen(dialog);
        }
    }

    // إغلاق النافذة المنبثقة
    function closeModal() {
        const root = document.getElementById('modalRoot');
        root.classList.add('hidden');
        root.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('modal-open');
        if (typeof modalCloseHandler === 'function') {
            const fn = modalCloseHandler;
            modalCloseHandler = null;
            fn();
        }
    }

    // نافذة تأكيد قبل الحذف أو استبدال البيانات
    function confirmDialog({ title = 'تأكيد العملية', message, confirmText = 'تأكيد', cancelText = 'إلغاء', danger = true, onConfirm }) {
        openModal({
            title,
            size: 'sm',
            bodyHtml: `<div class="alert ${danger ? 'alert-danger' : 'alert-warning'}">${escapeHtml(message)}</div>`,
            footerHtml: `
                <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirmActionBtn">${escapeHtml(confirmText)}</button>
                <button type="button" class="btn btn-secondary" id="cancelActionBtn">${escapeHtml(cancelText)}</button>
            `,
            onOpen: (dialog) => {
                dialog.querySelector('#cancelActionBtn').addEventListener('click', closeModal);
                dialog.querySelector('#confirmActionBtn').addEventListener('click', () => {
                    closeModal();
                    if (typeof onConfirm === 'function') onConfirm();
                });
            }
        });
    }

    // بناء جدول بيانات قابل للفرز والبحث وترقيم الصفحات
    function renderDataTable(container, { columns, rows, emptyTitle = 'لا توجد بيانات مسجلة', emptyText = 'ابدأ بإضافة سجل جديد لعرضه هنا.', sortState = null, page = 1, pageSize = 15, onSort = null, onPageChange = null }) {
        if (!container) return;
        const totalRows = rows.length;
        if (totalRows === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    ${getIcon('box')}
                    <h3>${escapeHtml(emptyTitle)}</h3>
                    <p>${escapeHtml(emptyText)}</p>
                </div>
            `;
            return;
        }

        const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
        const safePage = Math.min(Math.max(1, page), totalPages);
        const start = (safePage - 1) * pageSize;
        const slice = rows.slice(start, start + pageSize);

        const headHtml = columns.map((col) => {
            if (!col.sortKey) {
                return `<th style="${col.width ? `width:${col.width};` : ''}">${escapeHtml(col.label)}</th>`;
            }
            const isActive = sortState && sortState.key === col.sortKey;
            const arrow = isActive ? (sortState.dir === 'asc' ? '▲' : '▼') : '⇅';
            return `<th class="sortable" data-sort-key="${escapeHtml(col.sortKey)}" style="${col.width ? `width:${col.width};` : ''}">${escapeHtml(col.label)}<span class="sort-ind ${isActive ? 'active' : ''}">${arrow}</span></th>`;
        }).join('');

        const bodyHtml = slice.map((row) => {
            const tds = columns.map((col) => {
                const content = typeof col.render === 'function' ? col.render(row) : escapeHtml(row[col.key] ?? '');
                return `<td class="${col.className || ''}">${content}</td>`;
            }).join('');
            return `<tr>${tds}</tr>`;
        }).join('');

        let paginationHtml = '';
        if (totalPages > 1) {
            paginationHtml = `
                <div class="pagination">
                    <span>عرض ${start + 1} إلى ${Math.min(start + pageSize, totalRows)} من أصل ${totalRows} سجل</span>
                    <div class="pagination-btns">
                        <button type="button" class="btn btn-ghost btn-xs" data-page="${safePage - 1}" ${safePage <= 1 ? 'disabled' : ''}>السابق</button>
                        <span class="small">صفحة ${safePage} من ${totalPages}</span>
                        <button type="button" class="btn btn-ghost btn-xs" data-page="${safePage + 1}" ${safePage >= totalPages ? 'disabled' : ''}>التالي</button>
                    </div>
                </div>
            `;
        }

        container.innerHTML = `
            <div class="table-wrap">
                <table class="data-table">
                    <thead><tr>${headHtml}</tr></thead>
                    <tbody>${bodyHtml}</tbody>
                </table>
            </div>
            ${paginationHtml}
        `;

        if (typeof onSort === 'function') {
            container.querySelectorAll('th.sortable').forEach((th) => {
                th.addEventListener('click', () => onSort(th.dataset.sortKey));
            });
        }
        if (typeof onPageChange === 'function') {
            container.querySelectorAll('[data-page]').forEach((btn) => {
                btn.addEventListener('click', () => onPageChange(Number(btn.dataset.page)));
            });
        }
    }

    // فرز مصفوفة سجلات حسب مفتاح واتجاه معين
    function sortRows(rows, sortState, valueGetterMap = {}) {
        if (!sortState || !sortState.key) return rows;
        const getter = valueGetterMap[sortState.key] || ((r) => r[sortState.key]);
        const dir = sortState.dir === 'asc' ? 1 : -1;
        return [...rows].sort((a, b) => {
            const va = getter(a);
            const vb = getter(b);
            if (typeof va === 'number' && typeof vb === 'number') {
                return (va - vb) * dir;
            }
            return String(va ?? '').localeCompare(String(vb ?? ''), 'ar') * dir;
        });
    }

    // طباعة مستند HTML نظيف عبر حاوية الطباعة المخصصة
    function printDocument({ title, subtitle = '', bodyHtml, docNumber = '', docDate = '' }) {
        const settings = global.AccountingApp.Storage.getSettings();
        const container = document.getElementById('printContainer');
        const logoHtml = settings.businessLogo
            ? `<img src="${escapeHtml(settings.businessLogo)}" alt="شعار المنشأة" class="print-logo">`
            : '';

        container.innerHTML = `
            <div class="print-header">
                <div class="print-brand">
                    ${logoHtml}
                    <div>
                        <div class="print-title">${escapeHtml(settings.businessName || 'المنشأة التجارية')}</div>
                        <div>${escapeHtml(settings.businessAddress || '')}</div>
                        <div>${settings.businessPhone ? `هاتف: ${escapeHtml(settings.businessPhone)}` : ''} ${settings.taxNumber ? `| الرقم الضريبي: ${escapeHtml(settings.taxNumber)}` : ''}</div>
                    </div>
                </div>
                <div class="print-doc-meta">
                    <div style="font-size:15px;font-weight:700;color:#111827">${escapeHtml(title)}</div>
                    ${subtitle ? `<div>${escapeHtml(subtitle)}</div>` : ''}
                    ${docNumber ? `<div>الرقم: <span class="num">${escapeHtml(docNumber)}</span></div>` : ''}
                    ${docDate ? `<div>التاريخ: <span class="num">${escapeHtml(docDate)}</span></div>` : ''}
                </div>
            </div>
            ${bodyHtml}
            <div class="print-footer">
                <span>${escapeHtml(settings.invoiceFooterNote || 'شكراً لتعاملكم معنا')}</span>
                <span>تاريخ الطباعة: ${formatDateTime(new Date().toISOString())}</span>
            </div>
        `;
        global.AccountingApp.Storage.logActivity('print', 'الطباعة', `طباعة مستند: ${title}${docNumber ? ` (${docNumber})` : ''}`);
        global.AccountingApp.Storage.saveDatabase();
        setTimeout(() => window.print(), 80);
    }

    // إنشاء خيارات select للحسابات القابلة للترحيل
    function buildAccountOptionsHtml(accounts, selectedId = '', placeholder = '-- اختر الحساب --') {
        const opts = placeholder ? [`<option value="">${escapeHtml(placeholder)}</option>`] : [];
        for (const acc of accounts) {
            const sel = acc.id === selectedId ? 'selected' : '';
            opts.push(`<option value="${escapeHtml(acc.id)}" ${sel}>${escapeHtml(acc.code)} - ${escapeHtml(acc.name)}</option>`);
        }
        return opts.join('');
    }

    // تحديث شارات الشريط الجانبي والعلوي (شعار، عملة، تنبيه المخزون، حالة التوازن)
    function refreshShellChrome() {
        const settings = global.AccountingApp.Storage.getSettings();
        const bizNameEl = document.getElementById('sidebarBusinessName');
        const bizTagEl = document.getElementById('sidebarBusinessTag');
        const logoBox = document.getElementById('brandLogoBox');
        const currEl = document.getElementById('sidebarCurrency');
        const lowBadge = document.getElementById('lowStockBadge');
        const balancePill = document.getElementById('balanceCheckPill');

        if (bizNameEl) bizNameEl.textContent = settings.businessName || 'المنظومة المحاسبية';
        if (bizTagEl) bizTagEl.textContent = settings.businessTag || 'نظام مالي متكامل';
        if (currEl) currEl.textContent = settings.currency || 'EGP';
        if (logoBox) {
            if (settings.businessLogo) {
                logoBox.innerHTML = `<img src="${escapeHtml(settings.businessLogo)}" alt="شعار المنشأة">`;
            } else {
                logoBox.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19h16M6 16v-5M10 16V8M14 16v-3M18 16V6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
            }
        }

        const lowCount = global.AccountingApp.Accounting.getLowStockProducts().length;
        if (lowBadge) {
            lowBadge.textContent = lowCount;
            lowBadge.classList.toggle('hidden', lowCount === 0);
        }

        // تحديث شريحة المستخدم الحالي أسفل القائمة الجانبية
        const auth = global.AccountingApp.Auth;
        if (auth) {
            const user = auth.currentUser();
            const nameEl = document.getElementById('userChipName');
            const roleEl = document.getElementById('userChipRole');
            const avatarEl = document.getElementById('userAvatar');
            if (user) {
                const roleInfo = auth.ROLES[user.role];
                const displayName = user.name || user.username;
                if (nameEl) nameEl.textContent = displayName;
                if (roleEl) roleEl.textContent = roleInfo ? roleInfo.label : user.role;
                if (avatarEl) avatarEl.textContent = (displayName.trim().charAt(0) || 'م').toUpperCase();
            } else {
                if (nameEl) nameEl.textContent = 'غير مسجل';
                if (roleEl) roleEl.textContent = '—';
                if (avatarEl) avatarEl.textContent = '؟';
            }
        }

        const trial = global.AccountingApp.Accounting.getTrialBalance();
        if (balancePill) {
            balancePill.className = `balance-pill ${trial.isBalanced ? 'ok' : 'err'}`;
            balancePill.innerHTML = `<span class="dot"></span><span>${trial.isBalanced ? 'ميزان متوازن' : 'خلل في التوازن'}</span>`;
        }
    }

    // ربط أحداث إغلاق النوافذ المنبثقة
    function initModalEvents() {
        const closeBtn = document.getElementById('modalCloseBtn');
        const backdrop = document.querySelector('#modalRoot .modal-backdrop');
        if (closeBtn) closeBtn.addEventListener('click', closeModal);
        if (backdrop) backdrop.addEventListener('click', closeModal);
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const root = document.getElementById('modalRoot');
                if (root && !root.classList.contains('hidden')) {
                    closeModal();
                }
            }
        });
    }

    // تصدير دوال الواجهة
    global.AccountingApp.UI = {
        showToast,
        openModal,
        closeModal,
        confirmDialog,
        renderDataTable,
        sortRows,
        printDocument,
        buildAccountOptionsHtml,
        refreshShellChrome,
        initModalEvents
    };
})(window);
