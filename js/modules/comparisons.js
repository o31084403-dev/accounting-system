/* وحدة المقارنات المالية الشهرية والسنوية وحساب الفروقات والنسب المئوية */
(function (global) {
    'use strict';

    const { Utils, Accounting, Charts } = global.AccountingApp;
    const { formatMoney, formatNumber, calcPercentChange, ARABIC_MONTHS, round2 } = Utils;

    let mode = 'monthly';
    const now = new Date();
    let p1Month = now.getMonth();
    let p1Year = now.getFullYear();
    let p2Month = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
    let p2Year = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();

    // عرض صفحة المقارنات المالية
    function render(container) {
        const years = Accounting.getAvailableYears();
        if (!years.includes(p1Year)) years.unshift(p1Year);
        if (!years.includes(p2Year)) years.push(p2Year);
        const uniqueYears = [...new Set(years)].sort((a, b) => b - a);

        const getPeriodRange = (y, m) => mode === 'monthly'
            ? { from: `${y}-${String(m + 1).padStart(2, '0')}-01`, to: Utils.getMonthEndIso(y, m), label: `${ARABIC_MONTHS[m]} ${y}` }
            : { from: `${y}-01-01`, to: `${y}-12-31`, label: `سنة ${y}` };

        const r1 = getPeriodRange(p1Year, p1Month);
        const r2 = getPeriodRange(p2Year, p2Month);
        const inc1 = Accounting.getIncomeStatement(r1.from, r1.to);
        const inc2 = Accounting.getIncomeStatement(r2.from, r2.to);
        const inv1 = Accounting.getInvoiceTotals(r1.from, r1.to);
        const inv2 = Accounting.getInvoiceTotals(r2.from, r2.to);

        const metrics = [
            { label: 'إجمالي الإيرادات', v1: inc1.totalRevenue, v2: inc2.totalRevenue, goodUp: true },
            { label: 'إجمالي المصروفات', v1: inc1.totalExpenses, v2: inc2.totalExpenses, goodUp: false },
            { label: 'صافي الربح / الخسارة', v1: inc1.netProfit, v2: inc2.netProfit, goodUp: true },
            { label: 'صافي المبيعات', v1: inv1.netSales, v2: inv2.netSales, goodUp: true },
            { label: 'صافي المشتريات', v1: inv1.netPurchases, v2: inv2.netPurchases, goodUp: false }
        ];

        container.innerHTML = `
            <div class="card mb-3">
                <div class="card-header">
                    <div>
                        <div class="card-title">إعدادات المقارنة المالية</div>
                        <div class="card-subtitle">قارن الإيرادات والمصروفات وصافي الربح بين أي فترتين شهريتين أو سنويتين</div>
                    </div>
                    <div class="toolbar-actions">
                        <button type="button" class="btn ${mode === 'monthly' ? 'btn-primary' : 'btn-secondary'} btn-sm" id="cmpModeMonthly">مقارنة شهرية</button>
                        <button type="button" class="btn ${mode === 'yearly' ? 'btn-primary' : 'btn-secondary'} btn-sm" id="cmpModeYearly">مقارنة سنوية</button>
                    </div>
                </div>
                <div class="card-body">
                    <div class="grid grid-2">
                        <div class="totals-panel">
                            <span class="small text-muted">الفترة الأولى (الحالية / المستهدفة)</span>
                            <div class="flex gap-2 mt-1">
                                ${mode === 'monthly' ? `<select id="cmpM1" class="form-control">${ARABIC_MONTHS.map((m, i) => `<option value="${i}" ${i === p1Month ? 'selected' : ''}>${m}</option>`).join('')}</select>` : ''}
                                <select id="cmpY1" class="form-control">${uniqueYears.map((y) => `<option value="${y}" ${y === p1Year ? 'selected' : ''}>${y}</option>`).join('')}</select>
                            </div>
                        </div>
                        <div class="totals-panel">
                            <span class="small text-muted">الفترة الثانية (المرجعية للمقارنة)</span>
                            <div class="flex gap-2 mt-1">
                                ${mode === 'monthly' ? `<select id="cmpM2" class="form-control">${ARABIC_MONTHS.map((m, i) => `<option value="${i}" ${i === p2Month ? 'selected' : ''}>${m}</option>`).join('')}</select>` : ''}
                                <select id="cmpY2" class="form-control">${uniqueYears.map((y) => `<option value="${y}" ${y === p2Year ? 'selected' : ''}>${y}</option>`).join('')}</select>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="card mb-3">
                <div class="card-header"><div class="card-title">جدول الفروقات الرقمية والنسب المئوية (${r1.label} مقابل ${r2.label})</div></div>
                <div class="table-wrap">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>البند المالي</th>
                                <th>${r1.label}</th>
                                <th>${r2.label}</th>
                                <th>الفرق الرقمي</th>
                                <th>نسبة التغير</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${metrics.map((m) => {
                                const diff = round2(m.v1 - m.v2);
                                const pct = calcPercentChange(m.v1, m.v2);
                                const isFlat = Math.abs(diff) < 0.005;
                                const isPositiveOutcome = m.goodUp ? diff > 0 : diff < 0;
                                const pillCls = isFlat ? 'flat' : isPositiveOutcome ? 'up' : 'down';
                                const pctText = pct === null ? 'جديد' : `${pct > 0 ? '+' : ''}${formatNumber(pct, 1)}%`;
                                return `<tr>
                                    <td class="fw-semibold">${m.label}</td>
                                    <td class="num fw-bold">${formatMoney(m.v1)}</td>
                                    <td class="num text-secondary">${formatMoney(m.v2)}</td>
                                    <td class="num fw-semibold ${isFlat ? '' : isPositiveOutcome ? 'text-success' : 'text-danger'}">${diff > 0 ? '+' : ''}${formatMoney(diff)}</td>
                                    <td><span class="delta-pill ${pillCls} num">${pctText}</span></td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>

            <div class="card">
                <div class="card-header"><div class="card-title">الرسم البياني للمقارنة بين الفترتين</div></div>
                <div class="card-body"><div id="cmpBarChart" class="chart-box"></div></div>
            </div>
        `;

        Charts.renderBarChart(container.querySelector('#cmpBarChart'), {
            labels: ['الإيرادات', 'المصروفات', 'صافي الربح', 'المبيعات', 'المشتريات'],
            series: [
                { name: r1.label, color: '#3b82f6', values: [inc1.totalRevenue, inc1.totalExpenses, inc1.netProfit, inv1.netSales, inv1.netPurchases] },
                { name: r2.label, color: '#38bdf8', values: [inc2.totalRevenue, inc2.totalExpenses, inc2.netProfit, inv2.netSales, inv2.netPurchases] }
            ]
        });

        container.querySelector('#cmpModeMonthly').addEventListener('click', () => { mode = 'monthly'; render(container); });
        container.querySelector('#cmpModeYearly').addEventListener('click', () => { mode = 'yearly'; render(container); });
        const m1 = container.querySelector('#cmpM1');
        const m2 = container.querySelector('#cmpM2');
        if (m1) m1.addEventListener('change', (e) => { p1Month = Number(e.target.value); render(container); });
        if (m2) m2.addEventListener('change', (e) => { p2Month = Number(e.target.value); render(container); });
        container.querySelector('#cmpY1').addEventListener('change', (e) => { p1Year = Number(e.target.value); render(container); });
        container.querySelector('#cmpY2').addEventListener('change', (e) => { p2Year = Number(e.target.value); render(container); });
    }

    global.AccountingApp.Modules = global.AccountingApp.Modules || {};
    global.AccountingApp.Modules.Comparisons = { render };
})(window);
