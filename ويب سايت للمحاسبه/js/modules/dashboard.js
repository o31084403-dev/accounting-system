/* وحدة لوحة التحكم الرئيسية والمؤشرات والرسوم البيانية اللحظية */
(function (global) {
    'use strict';

    const { Utils, Storage, Accounting, Charts } = global.AccountingApp;
    const { escapeHtml, formatMoney, getIcon } = Utils;

    let selectedYear = new Date().getFullYear();

    // عرض صفحة لوحة التحكم الرئيسية
    function render(container) {
        const stats = Accounting.getDashboardStats();
        const years = Accounting.getAvailableYears();
        if (!years.includes(selectedYear)) selectedYear = years[0];

        const monthlyData = Accounting.getMonthlySeries(selectedYear);
        const lowStock = Accounting.getLowStockProducts();
        const recentEntries = [...Storage.getDb().journalEntries]
            .sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')))
            .slice(0, 6);
        const recentInvoices = [...Storage.getDb().invoices]
            .sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')))
            .slice(0, 6);

        const profitPositive = stats.netProfit >= 0;

        container.innerHTML = `
            ${lowStock.length > 0 ? `
                <div class="alert alert-warning mb-3 flex items-center justify-between flex-wrap">
                    <div class="flex items-center gap-2">
                        ${getIcon('alert')}
                        <span>تنبيه المخزون: يوجد <strong>${lowStock.length}</strong> صنف بلغ الحد الأدنى أو نفد من المخزن.</span>
                    </div>
                    <button type="button" class="btn btn-secondary btn-xs" data-go="inventory">مراجعة المخزون</button>
                </div>
            ` : ''}

            <div class="grid grid-kpi mb-3">
                <div class="kpi-card accent-blue">
                    <div class="kpi-top">
                        <span class="kpi-label">إجمالي الإيرادات</span>
                        <span class="kpi-icon">${getIcon('trendUp')}</span>
                    </div>
                    <div class="kpi-value num">${formatMoney(stats.totalRevenue)}</div>
                    <div class="kpi-meta">صافي المبيعات والإيرادات الأخرى</div>
                </div>
                <div class="kpi-card accent-red">
                    <div class="kpi-top">
                        <span class="kpi-label">إجمالي المصروفات</span>
                        <span class="kpi-icon">${getIcon('trendDown')}</span>
                    </div>
                    <div class="kpi-value num">${formatMoney(stats.totalExpenses)}</div>
                    <div class="kpi-meta">التكلفة والمصروفات التشغيلية</div>
                </div>
                <div class="kpi-card ${profitPositive ? 'accent-green' : 'accent-red'}">
                    <div class="kpi-top">
                        <span class="kpi-label">${profitPositive ? 'صافي الربح' : 'صافي الخسارة'}</span>
                        <span class="kpi-icon">${getIcon('chart')}</span>
                    </div>
                    <div class="kpi-value num ${profitPositive ? 'text-success' : 'text-danger'}">${formatMoney(stats.netProfit)}</div>
                    <div class="kpi-meta">الإيرادات مطروحاً منها المصروفات</div>
                </div>
                <div class="kpi-card accent-info">
                    <div class="kpi-top">
                        <span class="kpi-label">أرصدة النقدية والبنوك</span>
                        <span class="kpi-icon">${getIcon('cash')}</span>
                    </div>
                    <div class="kpi-value num">${formatMoney(stats.cashAndBank)}</div>
                    <div class="kpi-meta">الخزائن والحسابات البنكية</div>
                </div>
                <div class="kpi-card accent-blue">
                    <div class="kpi-top">
                        <span class="kpi-label">إجمالي المبيعات</span>
                        <span class="kpi-icon">${getIcon('invoice')}</span>
                    </div>
                    <div class="kpi-value num">${formatMoney(stats.totalSales)}</div>
                    <div class="kpi-meta">بعد خصم مرتجعات المبيعات</div>
                </div>
                <div class="kpi-card accent-amber">
                    <div class="kpi-top">
                        <span class="kpi-label">إجمالي المشتريات</span>
                        <span class="kpi-icon">${getIcon('truck')}</span>
                    </div>
                    <div class="kpi-value num">${formatMoney(stats.totalPurchases)}</div>
                    <div class="kpi-meta">بعد خصم مرتجعات المشتريات</div>
                </div>
                <div class="kpi-card accent-green">
                    <div class="kpi-top">
                        <span class="kpi-label">أرصدة العملاء المستحقة</span>
                        <span class="kpi-icon">${getIcon('users')}</span>
                    </div>
                    <div class="kpi-value num">${formatMoney(stats.customerReceivables)}</div>
                    <div class="kpi-meta">الذمم المدينة القائمة</div>
                </div>
                <div class="kpi-card accent-red">
                    <div class="kpi-top">
                        <span class="kpi-label">التزامات الموردين</span>
                        <span class="kpi-icon">${getIcon('wallet')}</span>
                    </div>
                    <div class="kpi-value num">${formatMoney(stats.supplierPayables)}</div>
                    <div class="kpi-meta">الذمم الدائنة المستحقة</div>
                </div>
                <div class="kpi-card accent-info">
                    <div class="kpi-top">
                        <span class="kpi-label">إجمالي قيمة المخزون</span>
                        <span class="kpi-icon">${getIcon('box')}</span>
                    </div>
                    <div class="kpi-value num">${formatMoney(stats.inventoryValue)}</div>
                    <div class="kpi-meta">حسب متوسط التكلفة المرجح</div>
                </div>
            </div>

            <div class="grid grid-dashboard-charts mb-3">
                <div class="card">
                    <div class="card-header">
                        <div>
                            <div class="card-title">الإيرادات والمصروفات الشهرية</div>
                            <div class="card-subtitle">مقارنة الأداء المالي على مدار أشهر السنة</div>
                        </div>
                        <select id="dashboardYearSelect" class="form-control" style="width:auto;min-width:110px">
                            ${years.map((y) => `<option value="${y}" ${y === selectedYear ? 'selected' : ''}>سنة ${y}</option>`).join('')}
                        </select>
                    </div>
                    <div class="card-body">
                        <div id="dashMonthlyChart" class="chart-box"></div>
                    </div>
                </div>

                <div class="card">
                    <div class="card-header">
                        <div>
                            <div class="card-title">توزيع المركز المالي</div>
                            <div class="card-subtitle">مقارنة الأرصدة الأساسية الحالية</div>
                        </div>
                    </div>
                    <div class="card-body">
                        <div id="dashDonutChart" class="chart-box"></div>
                    </div>
                </div>
            </div>

            <div class="card mb-3">
                <div class="card-header">
                    <div>
                        <div class="card-title">منحنى صافي الربح الشهري (${selectedYear})</div>
                        <div class="card-subtitle">تتبع تطور الربحية والخسائر شهراً بشهر</div>
                    </div>
                </div>
                <div class="card-body">
                    <div id="dashProfitChart" class="chart-box"></div>
                </div>
            </div>

            <div class="grid grid-2">
                <div class="card">
                    <div class="card-header">
                        <div class="card-title">أحدث الفواتير المسجلة</div>
                        <button type="button" class="btn btn-ghost btn-xs" data-go="invoices">عرض الكل</button>
                    </div>
                    <div class="table-wrap">
                        ${recentInvoices.length === 0 ? `<div class="empty-state" style="padding:26px"><p style="margin:0">لا توجد فواتير مسجلة حتى الآن.</p></div>` : `
                            <table class="data-table">
                                <thead>
                                    <tr>
                                        <th>الرقم</th>
                                        <th>النوع</th>
                                        <th>التاريخ</th>
                                        <th>الإجمالي</th>
                                        <th>الحالة</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${recentInvoices.map((inv) => {
                                        const typeLabels = { sales: 'بيع', purchase: 'شراء', sales_return: 'مرتجع بيع', purchase_return: 'مرتجع شراء' };
                                        const typeBadge = inv.type === 'sales' ? 'badge-blue' : inv.type === 'purchase' ? 'badge-amber' : 'badge-slate';
                                        const statusBadge = inv.status === 'cancelled' ? '<span class="badge badge-red">ملغاة</span>' : '<span class="badge badge-green">معتمدة</span>';
                                        return `<tr>
                                            <td class="num fw-semibold">${escapeHtml(inv.number)}</td>
                                            <td><span class="badge ${typeBadge}">${typeLabels[inv.type] || inv.type}</span></td>
                                            <td class="num">${escapeHtml(inv.date)}</td>
                                            <td class="num fw-semibold">${formatMoney(inv.total)}</td>
                                            <td>${statusBadge}</td>
                                        </tr>`;
                                    }).join('')}
                                </tbody>
                            </table>
                        `}
                    </div>
                </div>

                <div class="card">
                    <div class="card-header">
                        <div class="card-title">أحدث القيود اليومية</div>
                        <button type="button" class="btn btn-ghost btn-xs" data-go="journal">عرض الكل</button>
                    </div>
                    <div class="table-wrap">
                        ${recentEntries.length === 0 ? `<div class="empty-state" style="padding:26px"><p style="margin:0">لا توجد قيود يومية مسجلة حتى الآن.</p></div>` : `
                            <table class="data-table">
                                <thead>
                                    <tr>
                                        <th>رقم القيد</th>
                                        <th>التاريخ</th>
                                        <th>البيان</th>
                                        <th>المبلغ</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${recentEntries.map((je) => `<tr>
                                        <td class="num fw-semibold">${escapeHtml(je.number)}</td>
                                        <td class="num">${escapeHtml(je.date)}</td>
                                        <td>${escapeHtml(je.description)}</td>
                                        <td class="num fw-semibold">${formatMoney(je.totalDebit)}</td>
                                    </tr>`).join('')}
                                </tbody>
                            </table>
                        `}
                    </div>
                </div>
            </div>
        `;

        // رسم المخطط الشهري للإيرادات والمصروفات
        Charts.renderBarChart(container.querySelector('#dashMonthlyChart'), {
            labels: monthlyData.map((m) => m.label),
            series: [
                { name: 'الإيرادات', color: '#3b82f6', values: monthlyData.map((m) => m.revenue) },
                { name: 'المصروفات', color: '#ef4444', values: monthlyData.map((m) => m.expenses) }
            ]
        });

        // رسم المخطط الدائري لتوزيع المركز المالي
        Charts.renderDonutChart(container.querySelector('#dashDonutChart'), [
            { label: 'النقدية والبنوك', value: Math.max(0, stats.cashAndBank), color: '#38bdf8' },
            { label: 'العملاء (المدينون)', value: Math.max(0, stats.customerReceivables), color: '#10b981' },
            { label: 'المخزون السلعي', value: Math.max(0, stats.inventoryValue), color: '#3b82f6' },
            { label: 'التزامات الموردين', value: Math.max(0, stats.supplierPayables), color: '#f59e0b' }
        ]);

        // رسم منحنى صافي الربح الشهري
        Charts.renderLineChart(container.querySelector('#dashProfitChart'), {
            labels: monthlyData.map((m) => m.label),
            series: [
                { name: 'صافي الربح / الخسارة', color: '#10b981', values: monthlyData.map((m) => m.netProfit) }
            ]
        });

        // تغيير سنة الرسوم البيانية
        const yearSel = container.querySelector('#dashboardYearSelect');
        if (yearSel) {
            yearSel.addEventListener('change', (e) => {
                selectedYear = Number(e.target.value);
                render(container);
            });
        }

        // روابط الانتقال السريع
        container.querySelectorAll('[data-go]').forEach((btn) => {
            btn.addEventListener('click', () => global.AccountingApp.navigate(btn.dataset.go));
        });
    }

    global.AccountingApp.Modules = global.AccountingApp.Modules || {};
    global.AccountingApp.Modules.Dashboard = { render };
})(window);
