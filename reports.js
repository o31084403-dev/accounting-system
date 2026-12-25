/* وحدة التقارير المحاسبية والمالية الشاملة */
(function (global) {
    'use strict';

    const { Utils, Storage, Accounting, UI } = global.AccountingApp;
    const { escapeHtml, formatMoney, formatNumber, getTodayIso, getIcon, round2 } = Utils;

    let activeReport = 'trial_balance';
    let selectedLedgerAccountId = '';
    let fromDate = '';
    let toDate = '';

    const REPORTS_LIST = [
        { id: 'general_ledger', label: 'دفتر الأستاذ العام' },
        { id: 'trial_balance', label: 'ميزان المراجعة' },
        { id: 'income_statement', label: 'قائمة الدخل' },
        { id: 'profit_loss', label: 'الأرباح والخسائر' },
        { id: 'balance_sheet', label: 'الميزانية العمومية' },
        { id: 'cash_flow', label: 'التدفقات النقدية' },
        { id: 'sales_purchases', label: 'المبيعات والمشتريات' },
        { id: 'parties', label: 'العملاء والموردون' },
        { id: 'inventory', label: 'تقرير المخزون' }
    ];

    // فتح دفتر الأستاذ مباشرة لحساب محدد من دليل الحسابات أو الخزينة
    function openLedgerForAccount(accountId) {
        activeReport = 'general_ledger';
        selectedLedgerAccountId = accountId;
        global.AccountingApp.navigate('reports');
    }

    // عرض صفحة التقارير المحاسبية
    function render(container) {
        const postable = Accounting.getPostableAccounts();
        if (!selectedLedgerAccountId && postable.length > 0) {
            selectedLedgerAccountId = (Accounting.getAccountByKey('cash') || postable[0]).id;
        }

        container.innerHTML = `
            <div class="tabs">
                ${REPORTS_LIST.map((r) => `<button type="button" class="tab-btn ${activeReport === r.id ? 'active' : ''}" data-rep="${r.id}">${r.label}</button>`).join('')}
            </div>

            <div class="card mb-3">
                <div class="card-body">
                    <div class="toolbar" style="margin-bottom:0">
                        <div class="toolbar-filters">
                            ${activeReport === 'general_ledger' ? `
                                <select id="repLedgerAcc" class="form-control" style="min-width:240px;width:auto">
                                    ${UI.buildAccountOptionsHtml(postable, selectedLedgerAccountId, '')}
                                </select>
                            ` : ''}
                            ${activeReport !== 'balance_sheet' && activeReport !== 'inventory' && activeReport !== 'parties' ? `
                                <label class="small text-muted">من:</label>
                                <input type="date" id="repFromDate" class="form-control" style="width:auto" value="${escapeHtml(fromDate)}">
                            ` : ''}
                            ${activeReport !== 'inventory' && activeReport !== 'parties' ? `
                                <label class="small text-muted">${activeReport === 'balance_sheet' ? 'كما في تاريخ:' : 'إلى:'}</label>
                                <input type="date" id="repToDate" class="form-control" style="width:auto" value="${escapeHtml(toDate)}">
                            ` : ''}
                            ${activeReport !== 'inventory' && activeReport !== 'parties' ? `
                                <button type="button" class="btn btn-secondary btn-sm" id="applyRepBtn">تحديث التقرير</button>
                                <button type="button" class="btn btn-ghost btn-sm" id="resetRepBtn">كامل الفترة</button>
                            ` : ''}
                        </div>
                        <div class="toolbar-actions">
                            <button type="button" class="btn btn-secondary btn-sm" id="exportRepCsvBtn">${getIcon('download')}<span>تصدير CSV</span></button>
                            <button type="button" class="btn btn-primary btn-sm" id="printRepBtn">${getIcon('print')}<span>طباعة التقرير</span></button>
                        </div>
                    </div>
                </div>
            </div>

            <div id="reportOutputWrap"></div>
        `;

        container.querySelectorAll('[data-rep]').forEach((b) => {
            b.addEventListener('click', () => { activeReport = b.dataset.rep; render(container); });
        });

        const ledSel = container.querySelector('#repLedgerAcc');
        if (ledSel) ledSel.addEventListener('change', (e) => { selectedLedgerAccountId = e.target.value; renderActiveReport(container); });
        const applyBtn = container.querySelector('#applyRepBtn');
        if (applyBtn) {
            applyBtn.addEventListener('click', () => {
                const f = container.querySelector('#repFromDate');
                const t = container.querySelector('#repToDate');
                fromDate = f ? f.value : '';
                toDate = t ? t.value : '';
                renderActiveReport(container);
            });
        }
        const resetBtn = container.querySelector('#resetRepBtn');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => { fromDate = ''; toDate = ''; render(container); });
        }

        renderActiveReport(container);
    }

    // توليد التقرير النشط حالياً
    function renderActiveReport(container) {
        const wrap = container.querySelector('#reportOutputWrap');
        const printBtn = container.querySelector('#printRepBtn');
        const csvBtn = container.querySelector('#exportRepCsvBtn');
        let printPayload = { title: 'تقرير مالي', bodyHtml: '' };
        let csvPayload = { filename: `report_${getTodayIso()}.csv`, headers: [], rows: [] };

        if (activeReport === 'general_ledger') {
            const gl = Accounting.getGeneralLedger(selectedLedgerAccountId, fromDate || null, toDate || null);
            const accLabel = gl.account ? `${gl.account.code} - ${gl.account.name}` : 'غير محدد';
            wrap.innerHTML = `
                <div class="card">
                    <div class="card-header"><div><div class="card-title">دفتر الأستاذ العام: ${escapeHtml(accLabel)}</div><div class="card-subtitle">الفترة: ${fromDate || 'البداية'} إلى ${toDate || 'حتى تاريخه'}</div></div></div>
                    <div class="card-body">
                        <div class="grid grid-3 mb-3">
                            <div class="totals-panel"><span class="small text-muted">الرصيد الافتتاحي</span><strong class="num">${formatMoney(gl.openingBalance)}</strong></div>
                            <div class="totals-panel"><span class="small text-muted">إجمالي المدين / الدائن</span><strong class="num small">${formatMoney(gl.totalDebit)} / ${formatMoney(gl.totalCredit)}</strong></div>
                            <div class="totals-panel"><span class="small text-muted">الرصيد الختامي</span><strong class="num text-primary-color">${formatMoney(gl.closingBalance)}</strong></div>
                        </div>
                        <div class="table-wrap">
                            <table class="data-table">
                                <thead><tr><th>التاريخ</th><th>رقم القيد</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead>
                                <tbody>
                                    <tr><td colspan="5"><strong>الرصيد الافتتاحي</strong></td><td class="num fw-bold">${formatMoney(gl.openingBalance)}</td></tr>
                                    ${gl.rows.length === 0 ? `<tr><td colspan="6" class="text-center text-muted" style="padding:20px">لا توجد حركات ضمن الفترة المحددة.</td></tr>` : gl.rows.map((r) => `
                                        <tr><td class="num">${escapeHtml(r.date)}</td><td class="num">${escapeHtml(r.number)}</td><td>${escapeHtml(r.description)}</td><td class="num">${r.debit > 0 ? formatMoney(r.debit) : '—'}</td><td class="num">${r.credit > 0 ? formatMoney(r.credit) : '—'}</td><td class="num fw-bold">${formatMoney(r.balance)}</td></tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `;
            printPayload = {
                title: 'دفتر الأستاذ العام', subtitle: accLabel, docDate: getTodayIso(),
                bodyHtml: `<table class="print-table"><thead><tr><th>التاريخ</th><th>رقم القيد</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody><tr><td colspan="5">الرصيد الافتتاحي</td><td class="num">${formatMoney(gl.openingBalance)}</td></tr>${gl.rows.map((r) => `<tr><td class="num">${r.date}</td><td class="num">${r.number}</td><td>${escapeHtml(r.description)}</td><td class="num">${formatMoney(r.debit)}</td><td class="num">${formatMoney(r.credit)}</td><td class="num">${formatMoney(r.balance)}</td></tr>`).join('')}</tbody></table>`
            };
            csvPayload = {
                filename: `general_ledger_${getTodayIso()}.csv`,
                headers: ['التاريخ', 'رقم القيد', 'البيان', 'مدين', 'دائن', 'الرصيد'],
                rows: gl.rows.map((r) => [r.date, r.number, r.description, r.debit, r.credit, r.balance])
            };
        } else if (activeReport === 'trial_balance') {
            const tb = Accounting.getTrialBalance(fromDate || null, toDate || null);
            wrap.innerHTML = `
                <div class="card">
                    <div class="card-header">
                        <div><div class="card-title">ميزان المراجعة</div><div class="card-subtitle">مراجعة توازن الأرصدة المدينة والدائنة لكافة الحسابات</div></div>
                        <span class="badge ${tb.isBalanced ? 'badge-green' : 'badge-red'}">${tb.isBalanced ? 'ميزان متوازن بالكامل ✓' : 'تنبيه: غير متوازن!'}</span>
                    </div>
                    <div class="card-body">
                        <div class="table-wrap">
                            <table class="data-table">
                                <thead><tr><th>الكود</th><th>الحساب</th><th>مجاميع مدين</th><th>مجاميع دائن</th><th>رصيد مدين</th><th>رصيد دائن</th></tr></thead>
                                <tbody>
                                    ${tb.rows.length === 0 ? `<tr><td colspan="6" class="text-center text-muted" style="padding:20px">لا توجد حركات محاسبية بعد.</td></tr>` : tb.rows.map((r) => `
                                        <tr><td class="num">${escapeHtml(r.account.code)}</td><td>${escapeHtml(r.account.name)}</td><td class="num">${formatMoney(r.debit)}</td><td class="num">${formatMoney(r.credit)}</td><td class="num">${r.balanceDebit > 0 ? formatMoney(r.balanceDebit) : '—'}</td><td class="num">${r.balanceCredit > 0 ? formatMoney(r.balanceCredit) : '—'}</td></tr>
                                    `).join('')}
                                </tbody>
                                <tfoot>
                                    <tr><td colspan="2">الإجمالي الكلي</td><td class="num">${formatMoney(tb.sumDebit)}</td><td class="num">${formatMoney(tb.sumCredit)}</td><td class="num">${formatMoney(tb.sumBalDebit)}</td><td class="num">${formatMoney(tb.sumBalCredit)}</td></tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>
                </div>
            `;
            printPayload = {
                title: 'ميزان المراجعة', docDate: getTodayIso(),
                bodyHtml: `<table class="print-table"><thead><tr><th>الكود</th><th>الحساب</th><th>مجاميع مدين</th><th>مجاميع دائن</th><th>رصيد مدين</th><th>رصيد دائن</th></tr></thead><tbody>${tb.rows.map((r) => `<tr><td class="num">${r.account.code}</td><td>${escapeHtml(r.account.name)}</td><td class="num">${formatMoney(r.debit)}</td><td class="num">${formatMoney(r.credit)}</td><td class="num">${formatMoney(r.balanceDebit)}</td><td class="num">${formatMoney(r.balanceCredit)}</td></tr>`).join('')}<tr><th colspan="2">الإجمالي</th><th class="num">${formatMoney(tb.sumDebit)}</th><th class="num">${formatMoney(tb.sumCredit)}</th><th class="num">${formatMoney(tb.sumBalDebit)}</th><th class="num">${formatMoney(tb.sumBalCredit)}</th></tr></tbody></table>`
            };
            csvPayload = {
                filename: `trial_balance_${getTodayIso()}.csv`,
                headers: ['الكود', 'الحساب', 'مجاميع مدين', 'مجاميع دائن', 'رصيد مدين', 'رصيد دائن'],
                rows: tb.rows.map((r) => [r.account.code, r.account.name, r.debit, r.credit, r.balanceDebit, r.balanceCredit])
            };
        } else if (activeReport === 'income_statement' || activeReport === 'profit_loss') {
            const inc = Accounting.getIncomeStatement(fromDate || null, toDate || null);
            const titleText = activeReport === 'income_statement' ? 'قائمة الدخل' : 'تقرير الأرباح والخسائر';
            const margin = inc.totalRevenue > 0 ? round2((inc.netProfit / inc.totalRevenue) * 100) : 0;
            wrap.innerHTML = `
                <div class="card">
                    <div class="card-header"><div><div class="card-title">${titleText}</div><div class="card-subtitle">الفترة: ${fromDate || 'من البداية'} إلى ${toDate || 'حتى تاريخه'} | هامش الربح: <span class="num">${margin}%</span></div></div></div>
                    <div class="card-body">
                        <div class="statement-section">
                            <div class="statement-section-title">أولاً: الإيرادات</div>
                            ${inc.revenueItems.length === 0 ? '<div class="statement-line text-muted">لا توجد إيرادات مسجلة في هذه الفترة.</div>' : inc.revenueItems.map((it) => `<div class="statement-line"><span>${escapeHtml(it.account.code)} - ${escapeHtml(it.account.name)}</span><strong class="num">${formatMoney(it.amount)}</strong></div>`).join('')}
                            <div class="statement-line"><span>صافي المبيعات</span><strong class="num">${formatMoney(inc.netSales)}</strong></div>
                            <div class="statement-line total"><span>إجمالي الإيرادات</span><strong class="num text-success">${formatMoney(inc.totalRevenue)}</strong></div>
                        </div>
                        <div class="statement-section">
                            <div class="statement-section-title">ثانياً: التكاليف والمصروفات</div>
                            ${inc.expenseItems.length === 0 ? '<div class="statement-line text-muted">لا توجد مصروفات مسجلة في هذه الفترة.</div>' : inc.expenseItems.map((it) => `<div class="statement-line"><span>${escapeHtml(it.account.code)} - ${escapeHtml(it.account.name)}</span><strong class="num">${formatMoney(it.amount)}</strong></div>`).join('')}
                            <div class="statement-line"><span>مجمل الربح (صافي المبيعات − تكلفة البضاعة المباعة)</span><strong class="num">${formatMoney(inc.grossProfit)}</strong></div>
                            <div class="statement-line total"><span>إجمالي المصروفات</span><strong class="num text-danger">${formatMoney(inc.totalExpenses)}</strong></div>
                        </div>
                        <div class="totals-panel">
                            <div class="totals-row grand"><span>${inc.netProfit >= 0 ? 'صافي الربح' : 'صافي الخسارة'}:</span><strong class="num ${inc.netProfit >= 0 ? 'text-success' : 'text-danger'}">${formatMoney(inc.netProfit)}</strong></div>
                        </div>
                    </div>
                </div>
            `;
            printPayload = {
                title: titleText, docDate: getTodayIso(),
                bodyHtml: `<table class="print-table"><thead><tr><th>البند</th><th>المبلغ</th></tr></thead><tbody><tr><th colspan="2">الإيرادات</th></tr>${inc.revenueItems.map((it) => `<tr><td>${escapeHtml(it.account.name)}</td><td class="num">${formatMoney(it.amount)}</td></tr>`).join('')}<tr><th>إجمالي الإيرادات</th><th class="num">${formatMoney(inc.totalRevenue)}</th></tr><tr><th colspan="2">المصروفات</th></tr>${inc.expenseItems.map((it) => `<tr><td>${escapeHtml(it.account.name)}</td><td class="num">${formatMoney(it.amount)}</td></tr>`).join('')}<tr><th>إجمالي المصروفات</th><th class="num">${formatMoney(inc.totalExpenses)}</th></tr><tr><th>${inc.netProfit >= 0 ? 'صافي الربح' : 'صافي الخسارة'}</th><th class="num">${formatMoney(inc.netProfit)}</th></tr></tbody></table>`
            };
            csvPayload = {
                filename: `${activeReport}_${getTodayIso()}.csv`,
                headers: ['التصنيف', 'الحساب', 'المبلغ'],
                rows: [...inc.revenueItems.map((i) => ['إيرادات', i.account.name, i.amount]), ...inc.expenseItems.map((i) => ['مصروفات', i.account.name, i.amount]), ['الصافي', 'صافي الربح/الخسارة', inc.netProfit]]
            };
        } else if (activeReport === 'balance_sheet') {
            const bs = Accounting.getBalanceSheet(toDate || null);
            wrap.innerHTML = `
                <div class="card">
                    <div class="card-header">
                        <div><div class="card-title">الميزانية العمومية (قائمة المركز المالي)</div><div class="card-subtitle">كما في تاريخ: ${toDate || getTodayIso()}</div></div>
                        <span class="badge ${bs.isBalanced ? 'badge-green' : 'badge-red'}">${bs.isBalanced ? 'المعادلة المحاسبية متوازنة ✓' : 'يوجد فرق في التوازن!'}</span>
                    </div>
                    <div class="card-body">
                        <div class="grid grid-2">
                            <div class="statement-section">
                                <div class="statement-section-title">الأصول</div>
                                ${bs.assets.length === 0 ? '<div class="statement-line text-muted">لا توجد أرصدة أصول.</div>' : bs.assets.map((it) => `<div class="statement-line"><span>${escapeHtml(it.account.code)} - ${escapeHtml(it.account.name)}</span><strong class="num">${formatMoney(it.amount)}</strong></div>`).join('')}
                                <div class="statement-line total"><span>إجمالي الأصول</span><strong class="num text-primary-color">${formatMoney(bs.totalAssets)}</strong></div>
                            </div>
                            <div>
                                <div class="statement-section">
                                    <div class="statement-section-title">الخصوم (الالتزامات)</div>
                                    ${bs.liabilities.length === 0 ? '<div class="statement-line text-muted">لا توجد التزامات مسجلة.</div>' : bs.liabilities.map((it) => `<div class="statement-line"><span>${escapeHtml(it.account.code)} - ${escapeHtml(it.account.name)}</span><strong class="num">${formatMoney(it.amount)}</strong></div>`).join('')}
                                    <div class="statement-line total"><span>إجمالي الخصوم</span><strong class="num text-warning">${formatMoney(bs.totalLiabilities)}</strong></div>
                                </div>
                                <div class="statement-section">
                                    <div class="statement-section-title">حقوق الملكية</div>
                                    ${bs.equity.map((it) => `<div class="statement-line"><span>${escapeHtml(it.account.code)} - ${escapeHtml(it.account.name)}</span><strong class="num">${formatMoney(it.amount)}</strong></div>`).join('')}
                                    <div class="statement-line"><span>صافي ربح / خسارة الفترة الحالية</span><strong class="num ${bs.currentPeriodProfit >= 0 ? 'text-success' : 'text-danger'}">${formatMoney(bs.currentPeriodProfit)}</strong></div>
                                    <div class="statement-line total"><span>إجمالي حقوق الملكية</span><strong class="num text-info">${formatMoney(bs.totalEquity)}</strong></div>
                                </div>
                                <div class="totals-panel"><div class="totals-row grand"><span>إجمالي الخصوم + حقوق الملكية:</span><strong class="num text-primary-color">${formatMoney(bs.totalLiabilitiesAndEquity)}</strong></div></div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            printPayload = {
                title: 'الميزانية العمومية', docDate: toDate || getTodayIso(),
                bodyHtml: `<table class="print-table"><thead><tr><th>البند</th><th>القيمة</th></tr></thead><tbody><tr><th colspan="2">الأصول</th></tr>${bs.assets.map((i) => `<tr><td>${escapeHtml(i.account.name)}</td><td class="num">${formatMoney(i.amount)}</td></tr>`).join('')}<tr><th>إجمالي الأصول</th><th class="num">${formatMoney(bs.totalAssets)}</th></tr><tr><th colspan="2">الخصوم وحقوق الملكية</th></tr>${bs.liabilities.map((i) => `<tr><td>${escapeHtml(i.account.name)}</td><td class="num">${formatMoney(i.amount)}</td></tr>`).join('')}${bs.equity.map((i) => `<tr><td>${escapeHtml(i.account.name)}</td><td class="num">${formatMoney(i.amount)}</td></tr>`).join('')}<tr><td>صافي ربح/خسارة الفترة</td><td class="num">${formatMoney(bs.currentPeriodProfit)}</td></tr><tr><th>إجمالي الخصوم وحقوق الملكية</th><th class="num">${formatMoney(bs.totalLiabilitiesAndEquity)}</th></tr></tbody></table>`
            };
            csvPayload = {
                filename: `balance_sheet_${getTodayIso()}.csv`,
                headers: ['القسم', 'الحساب', 'الرصيد'],
                rows: [...bs.assets.map((i) => ['أصول', i.account.name, i.amount]), ...bs.liabilities.map((i) => ['خصوم', i.account.name, i.amount]), ...bs.equity.map((i) => ['حقوق ملكية', i.account.name, i.amount]), ['حقوق ملكية', 'ربح/خسارة الفترة', bs.currentPeriodProfit]]
            };
        } else if (activeReport === 'cash_flow') {
            const cf = Accounting.getCashFlowStatement(fromDate || null, toDate || null);
            wrap.innerHTML = `
                <div class="card">
                    <div class="card-header"><div class="card-title">قائمة التدفقات النقدية</div></div>
                    <div class="card-body">
                        <div class="statement-line"><span>رصيد النقدية أول الفترة</span><strong class="num">${formatMoney(cf.openingCash)}</strong></div>
                        <div class="statement-section mt-2">
                            <div class="statement-section-title">التدفقات النقدية من الأنشطة التشغيلية</div>
                            <div class="statement-line"><span>المقبوضات التشغيلية</span><strong class="num text-success">${formatMoney(cf.operatingIn)}</strong></div>
                            <div class="statement-line"><span>المدفوعات التشغيلية</span><strong class="num text-danger">${formatMoney(cf.operatingOut)}</strong></div>
                            <div class="statement-line total"><span>صافي التدفقات التشغيلية</span><strong class="num">${formatMoney(cf.netOperating)}</strong></div>
                        </div>
                        <div class="statement-section">
                            <div class="statement-section-title">التدفقات النقدية من الأنشطة الاستثمارية</div>
                            <div class="statement-line"><span>متحصلات استثمارية</span><strong class="num text-success">${formatMoney(cf.investingIn)}</strong></div>
                            <div class="statement-line"><span>مدفوعات شراء أصول ثابتة</span><strong class="num text-danger">${formatMoney(cf.investingOut)}</strong></div>
                            <div class="statement-line total"><span>صافي التدفقات الاستثمارية</span><strong class="num">${formatMoney(cf.netInvesting)}</strong></div>
                        </div>
                        <div class="statement-section">
                            <div class="statement-section-title">التدفقات النقدية من الأنشطة التمويلية</div>
                            <div class="statement-line"><span>تمويل / إيداع رأس مال وقروض</span><strong class="num text-success">${formatMoney(cf.financingIn)}</strong></div>
                            <div class="statement-line"><span>سداد قروض / مسحوبات مالك</span><strong class="num text-danger">${formatMoney(cf.financingOut)}</strong></div>
                            <div class="statement-line total"><span>صافي التدفقات التمويلية</span><strong class="num">${formatMoney(cf.netFinancing)}</strong></div>
                        </div>
                        <div class="totals-panel">
                            <div class="totals-row"><span>صافي التغير في النقدية:</span><strong class="num">${formatMoney(cf.netChange)}</strong></div>
                            <div class="totals-row grand"><span>رصيد النقدية آخر الفترة:</span><strong class="num text-primary-color">${formatMoney(cf.closingCash)}</strong></div>
                        </div>
                    </div>
                </div>
            `;
            printPayload = {
                title: 'قائمة التدفقات النقدية', docDate: getTodayIso(),
                bodyHtml: `<table class="print-table"><thead><tr><th>البيان</th><th>المبلغ</th></tr></thead><tbody><tr><td>رصيد أول الفترة</td><td class="num">${formatMoney(cf.openingCash)}</td></tr><tr><td>صافي الأنشطة التشغيلية</td><td class="num">${formatMoney(cf.netOperating)}</td></tr><tr><td>صافي الأنشطة الاستثمارية</td><td class="num">${formatMoney(cf.netInvesting)}</td></tr><tr><td>صافي الأنشطة التمويلية</td><td class="num">${formatMoney(cf.netFinancing)}</td></tr><tr><th>صافي التغير</th><th class="num">${formatMoney(cf.netChange)}</th></tr><tr><th>رصيد النقدية آخر الفترة</th><th class="num">${formatMoney(cf.closingCash)}</th></tr></tbody></table>`
            };
            csvPayload = {
                filename: `cash_flow_${getTodayIso()}.csv`,
                headers: ['التاريخ', 'رقم القيد', 'الوصف', 'التصنيف', 'المبلغ'],
                rows: cf.movements.map((m) => [m.date, m.number, m.description, m.category, m.amount])
            };
        } else if (activeReport === 'sales_purchases') {
            const db = Storage.getDb();
            const totals = Accounting.getInvoiceTotals(fromDate || null, toDate || null);
            const filtered = db.invoices.filter((i) => i.status !== 'cancelled' && Utils.isDateInRange(i.date, fromDate || null, toDate || null));
            const labels = { sales: 'بيع', purchase: 'شراء', sales_return: 'مرتجع بيع', purchase_return: 'مرتجع شراء' };
            wrap.innerHTML = `
                <div class="grid grid-4 mb-3">
                    <div class="kpi-card accent-blue"><span class="kpi-label">إجمالي المبيعات</span><div class="kpi-value num">${formatMoney(totals.sales)}</div></div>
                    <div class="kpi-card accent-info"><span class="kpi-label">مرتجعات المبيعات</span><div class="kpi-value num">${formatMoney(totals.salesReturns)}</div></div>
                    <div class="kpi-card accent-amber"><span class="kpi-label">إجمالي المشتريات</span><div class="kpi-value num">${formatMoney(totals.purchases)}</div></div>
                    <div class="kpi-card accent-green"><span class="kpi-label">صافي المشتريات</span><div class="kpi-value num">${formatMoney(totals.netPurchases)}</div></div>
                </div>
                <div class="card"><div class="card-header"><div class="card-title">تفاصيل فواتير الفترة</div></div><div class="card-body"><div id="spRepTable"></div></div></div>
            `;
            UI.renderDataTable(wrap.querySelector('#spRepTable'), {
                rows: filtered, emptyTitle: 'لا توجد فواتير ضمن الفترة', emptyText: 'اختر فترة أخرى أو سجل فواتير جديدة.',
                columns: [
                    { label: 'الرقم', render: (r) => `<span class="num fw-bold">${escapeHtml(r.number)}</span>` },
                    { label: 'النوع', render: (r) => labels[r.type] || r.type },
                    { label: 'التاريخ', render: (r) => `<span class="num">${r.date}</span>` },
                    { label: 'الخصم', render: (r) => `<span class="num">${formatMoney(r.discountAmount)}</span>` },
                    { label: 'الضريبة', render: (r) => `<span class="num">${formatMoney(r.taxAmount)}</span>` },
                    { label: 'الإجمالي', render: (r) => `<span class="num fw-bold">${formatMoney(r.total)}</span>` }
                ]
            });
            printPayload = {
                title: 'تقرير المبيعات والمشتريات', docDate: getTodayIso(),
                bodyHtml: `<table class="print-table"><thead><tr><th>الرقم</th><th>النوع</th><th>التاريخ</th><th>الإجمالي</th></tr></thead><tbody>${filtered.map((r) => `<tr><td class="num">${r.number}</td><td>${labels[r.type]}</td><td class="num">${r.date}</td><td class="num">${formatMoney(r.total)}</td></tr>`).join('')}</tbody></table>`
            };
            csvPayload = {
                filename: `sales_purchases_${getTodayIso()}.csv`,
                headers: ['الرقم', 'النوع', 'التاريخ', 'الخصم', 'الضريبة', 'الإجمالي'],
                rows: filtered.map((r) => [r.number, labels[r.type], r.date, r.discountAmount, r.taxAmount, r.total])
            };
        } else if (activeReport === 'parties') {
            const db = Storage.getDb();
            const custRows = db.customers.map((c) => ({ ...c, bal: Accounting.getCustomerBalance(c.id) }));
            const suppRows = db.suppliers.map((s) => ({ ...s, bal: Accounting.getSupplierBalance(s.id) }));
            wrap.innerHTML = `
                <div class="grid grid-2">
                    <div class="card"><div class="card-header"><div class="card-title">أرصدة العملاء</div><strong class="num text-success">${formatMoney(Accounting.getTotalCustomerReceivables())}</strong></div><div class="card-body"><div id="repCustWrap"></div></div></div>
                    <div class="card"><div class="card-header"><div class="card-title">أرصدة الموردين</div><strong class="num text-danger">${formatMoney(Accounting.getTotalSupplierPayables())}</strong></div><div class="card-body"><div id="repSuppWrap"></div></div></div>
                </div>
            `;
            UI.renderDataTable(wrap.querySelector('#repCustWrap'), { rows: custRows, emptyTitle: 'لا يوجد عملاء', emptyText: '', columns: [{ label: 'العميل', render: (r) => escapeHtml(r.name) }, { label: 'الهاتف', render: (r) => escapeHtml(r.phone || '—') }, { label: 'الرصيد', render: (r) => `<span class="num fw-bold">${formatMoney(r.bal)}</span>` }] });
            UI.renderDataTable(wrap.querySelector('#repSuppWrap'), { rows: suppRows, emptyTitle: 'لا يوجد موردون', emptyText: '', columns: [{ label: 'المورد', render: (r) => escapeHtml(r.name) }, { label: 'الهاتف', render: (r) => escapeHtml(r.phone || '—') }, { label: 'الالتزام', render: (r) => `<span class="num fw-bold">${formatMoney(r.bal)}</span>` }] });
            printPayload = {
                title: 'تقرير أرصدة العملاء والموردين', docDate: getTodayIso(),
                bodyHtml: `<h3>العملاء</h3><table class="print-table"><thead><tr><th>العميل</th><th>الرصيد</th></tr></thead><tbody>${custRows.map((c) => `<tr><td>${escapeHtml(c.name)}</td><td class="num">${formatMoney(c.bal)}</td></tr>`).join('')}</tbody></table><h3>الموردون</h3><table class="print-table"><thead><tr><th>المورد</th><th>الالتزام</th></tr></thead><tbody>${suppRows.map((s) => `<tr><td>${escapeHtml(s.name)}</td><td class="num">${formatMoney(s.bal)}</td></tr>`).join('')}</tbody></table>`
            };
            csvPayload = {
                filename: `parties_report_${getTodayIso()}.csv`,
                headers: ['النوع', 'الاسم', 'الهاتف', 'الرصيد'],
                rows: [...custRows.map((c) => ['عميل', c.name, c.phone || '', c.bal]), ...suppRows.map((s) => ['مورد', s.name, s.phone || '', s.bal])]
            };
        } else if (activeReport === 'inventory') {
            Accounting.recomputeInventory();
            const db = Storage.getDb();
            const items = db.products.filter((p) => !p.isService).map((p) => ({
                ...p, cost: round2(p.avgCost !== undefined ? p.avgCost : p.purchasePrice),
                value: round2(Math.max(0, p.quantity) * round2(p.avgCost !== undefined ? p.avgCost : p.purchasePrice))
            }));
            const totalVal = Accounting.getInventoryTotalValue();
            wrap.innerHTML = `
                <div class="card">
                    <div class="card-header"><div class="card-title">تقرير جرد وتقييم المخزون</div><strong class="num text-primary-color">الإجمالي: ${formatMoney(totalVal)}</strong></div>
                    <div class="card-body"><div id="repInvWrap"></div></div>
                </div>
            `;
            UI.renderDataTable(wrap.querySelector('#repInvWrap'), {
                rows: items, emptyTitle: 'لا توجد أصناف مخزنية', emptyText: '',
                columns: [
                    { label: 'الكود', render: (r) => `<span class="num">${escapeHtml(r.sku || '—')}</span>` },
                    { label: 'الصنف', render: (r) => escapeHtml(r.name) },
                    { label: 'الكمية', render: (r) => `<span class="num fw-bold">${formatNumber(r.quantity, 2)}</span>` },
                    { label: 'متوسط التكلفة', render: (r) => `<span class="num">${formatMoney(r.cost)}</span>` },
                    { label: 'القيمة الإجمالية', render: (r) => `<span class="num fw-bold text-info">${formatMoney(r.value)}</span>` }
                ]
            });
            printPayload = {
                title: 'تقرير جرد وتقييم المخزون', docDate: getTodayIso(),
                bodyHtml: `<table class="print-table"><thead><tr><th>الصنف</th><th>الكمية</th><th>التكلفة</th><th>القيمة</th></tr></thead><tbody>${items.map((i) => `<tr><td>${escapeHtml(i.name)}</td><td class="num">${formatNumber(i.quantity, 2)}</td><td class="num">${formatMoney(i.cost)}</td><td class="num">${formatMoney(i.value)}</td></tr>`).join('')}<tr><th colspan="3">إجمالي قيمة المخزون</th><th class="num">${formatMoney(totalVal)}</th></tr></tbody></table>`
            };
            csvPayload = {
                filename: `inventory_report_${getTodayIso()}.csv`,
                headers: ['الكود', 'الصنف', 'الكمية', 'التكلفة', 'القيمة'],
                rows: items.map((i) => [i.sku || '', i.name, i.quantity, i.cost, i.value])
            };
        }

        printBtn.onclick = () => UI.printDocument(printPayload);
        csvBtn.onclick = () => {
            Utils.exportToCsv(csvPayload.filename, csvPayload.headers, csvPayload.rows);
            UI.showToast('تم تصدير التقرير بصيغة CSV.', 'success');
        };
    }

    global.AccountingApp.Modules = global.AccountingApp.Modules || {};
    global.AccountingApp.Modules.Reports = { render, openLedgerForAccount };
})(window);
