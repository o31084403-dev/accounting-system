/* محرك الرسوم البيانية النقي باستخدام SVG بدون مكتبات خارجية */
(function (global) {
    'use strict';

    const { escapeHtml, formatNumber } = global.AccountingApp.Utils;

    // رسم مخطط أعمدة مزدوج أو متعدد السلاسل
    function renderBarChart(container, { labels, series, height = 270 }) {
        if (!container) return;
        const width = 760;
        const padTop = 24;
        const padBottom = 42;
        const padLeft = 24;
        const padRight = 64;
        const plotW = width - padLeft - padRight;
        const plotH = height - padTop - padBottom;

        let maxVal = 0;
        for (const s of series) {
            for (const v of s.values) {
                const abs = Math.abs(Number(v) || 0);
                if (abs > maxVal) maxVal = abs;
            }
        }
        if (maxVal === 0) {
            container.innerHTML = `<div class="empty-state" style="padding:36px 12px"><p style="margin:0">لا توجد بيانات مالية مسجلة لعرض الرسم البياني بعد.</p></div>`;
            return;
        }
        maxVal = maxVal * 1.15;

        const gridSteps = 4;
        let gridSvg = '';
        for (let i = 0; i <= gridSteps; i++) {
            const ratio = i / gridSteps;
            const y = padTop + plotH - ratio * plotH;
            const val = maxVal * ratio;
            const labelVal = val >= 1000 ? `${formatNumber(val / 1000, 1)}k` : formatNumber(val, 0);
            gridSvg += `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="#243248" stroke-dasharray="4 4"/>`;
            gridSvg += `<text x="${width - padRight + 8}" y="${y + 4}" fill="#94a3b8" font-size="11" text-anchor="start" direction="ltr">${labelVal}</text>`;
        }

        const groupCount = Math.max(1, labels.length);
        const groupW = plotW / groupCount;
        const barCount = series.length;
        const barW = Math.min(26, Math.max(6, (groupW * 0.68) / barCount));
        const totalBarsW = barCount * barW + (barCount - 1) * 3;

        let barsSvg = '';
        let labelsSvg = '';

        for (let i = 0; i < labels.length; i++) {
            const groupCenterX = padLeft + i * groupW + groupW / 2;
            const startX = groupCenterX - totalBarsW / 2;

            series.forEach((s, si) => {
                const rawVal = Number(s.values[i]) || 0;
                const val = Math.max(0, rawVal);
                const h = (val / maxVal) * plotH;
                const x = startX + si * (barW + 3);
                const y = padTop + plotH - h;
                barsSvg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(h, 0).toFixed(1)}" rx="3" fill="${s.color}" opacity="0.92"><title>${escapeHtml(labels[i])} - ${escapeHtml(s.name)}: ${formatNumber(rawVal, 2)}</title></rect>`;
            });

            labelsSvg += `<text x="${groupCenterX.toFixed(1)}" y="${height - 14}" fill="#94a3b8" font-size="11" text-anchor="middle">${escapeHtml(labels[i])}</text>`;
        }

        const legendHtml = series
            .map((s) => `<span class="legend-item"><span class="legend-swatch" style="background:${s.color}"></span><span>${escapeHtml(s.name)}</span></span>`)
            .join('');

        container.innerHTML = `
            <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="رسم بياني بالأعمدة">
                ${gridSvg}
                ${barsSvg}
                <line x1="${padLeft}" y1="${padTop + plotH}" x2="${width - padRight}" y2="${padTop + plotH}" stroke="#334155"/>
                ${labelsSvg}
            </svg>
            <div class="chart-legend">${legendHtml}</div>
        `;
    }

    // رسم مخطط خطي للمقارنة أو صافي الربح
    function renderLineChart(container, { labels, series, height = 250 }) {
        if (!container) return;
        const width = 760;
        const padTop = 24;
        const padBottom = 40;
        const padLeft = 24;
        const padRight = 64;
        const plotW = width - padLeft - padRight;
        const plotH = height - padTop - padBottom;

        let minVal = 0;
        let maxVal = 0;
        let hasData = false;
        for (const s of series) {
            for (const v of s.values) {
                const n = Number(v) || 0;
                if (n !== 0) hasData = true;
                if (n < minVal) minVal = n;
                if (n > maxVal) maxVal = n;
            }
        }
        if (!hasData) {
            container.innerHTML = `<div class="empty-state" style="padding:36px 12px"><p style="margin:0">لا توجد بيانات مسجلة لعرض المنحنى الزمني بعد.</p></div>`;
            return;
        }
        const span = Math.max(1, maxVal - minVal);
        maxVal += span * 0.12;
        if (minVal < 0) minVal -= span * 0.12;
        const totalRange = Math.max(1, maxVal - minVal);

        const toY = (val) => padTop + plotH - ((val - minVal) / totalRange) * plotH;
        const toX = (i) => padLeft + (labels.length <= 1 ? plotW / 2 : (i / (labels.length - 1)) * plotW);

        let gridSvg = '';
        for (let i = 0; i <= 4; i++) {
            const val = minVal + (totalRange * i) / 4;
            const y = toY(val);
            const labelVal = Math.abs(val) >= 1000 ? `${formatNumber(val / 1000, 1)}k` : formatNumber(val, 0);
            gridSvg += `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="#243248" stroke-dasharray="4 4"/>`;
            gridSvg += `<text x="${width - padRight + 8}" y="${y + 4}" fill="#94a3b8" font-size="11" text-anchor="start" direction="ltr">${labelVal}</text>`;
        }

        // خط الصفر عند وجود خسائر سالبة
        if (minVal < 0 && maxVal > 0) {
            const zeroY = toY(0);
            gridSvg += `<line x1="${padLeft}" y1="${zeroY}" x2="${width - padRight}" y2="${zeroY}" stroke="#475569" stroke-width="1.5"/>`;
        }

        let linesSvg = '';
        for (const s of series) {
            const pts = s.values.map((v, i) => `${toX(i).toFixed(1)},${toY(Number(v) || 0).toFixed(1)}`).join(' ');
            linesSvg += `<polyline fill="none" stroke="${s.color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${pts}"/>`;
            s.values.forEach((v, i) => {
                const n = Number(v) || 0;
                linesSvg += `<circle cx="${toX(i).toFixed(1)}" cy="${toY(n).toFixed(1)}" r="3.8" fill="${s.color}" stroke="#0b1120" stroke-width="1.5"><title>${escapeHtml(labels[i])} - ${escapeHtml(s.name)}: ${formatNumber(n, 2)}</title></circle>`;
            });
        }

        const labelsSvg = labels
            .map((lbl, i) => `<text x="${toX(i).toFixed(1)}" y="${height - 14}" fill="#94a3b8" font-size="11" text-anchor="middle">${escapeHtml(lbl)}</text>`)
            .join('');

        const legendHtml = series
            .map((s) => `<span class="legend-item"><span class="legend-swatch" style="background:${s.color}"></span><span>${escapeHtml(s.name)}</span></span>`)
            .join('');

        container.innerHTML = `
            <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="رسم بياني خطي">
                ${gridSvg}
                ${linesSvg}
                ${labelsSvg}
            </svg>
            <div class="chart-legend">${legendHtml}</div>
        `;
    }

    // رسم مخطط دائري حلقي (Donut Chart) لتوزيع الأرصدة
    function renderDonutChart(container, items) {
        if (!container) return;
        const positive = items.filter((it) => (Number(it.value) || 0) > 0);
        const total = positive.reduce((s, it) => s + Number(it.value), 0);
        if (total <= 0) {
            container.innerHTML = `<div class="empty-state" style="padding:36px 12px"><p style="margin:0">لا توجد قيم موجبة لعرض التوزيع النسبي حالياً.</p></div>`;
            return;
        }

        const cx = 130;
        const cy = 115;
        const r = 74;
        const circumference = 2 * Math.PI * r;
        let offset = 0;

        const circles = positive.map((it) => {
            const val = Number(it.value);
            const frac = val / total;
            const dash = frac * circumference;
            const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${it.color}" stroke-width="26" stroke-dasharray="${dash.toFixed(2)} ${circumference.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${escapeHtml(it.label)}: ${formatNumber(val, 2)} (${formatNumber(frac * 100, 1)}%)</title></circle>`;
            offset += dash;
            return seg;
        }).join('');

        const legendHtml = positive.map((it) => {
            const pct = ((Number(it.value) / total) * 100).toFixed(1);
            return `<div class="flex items-center justify-between gap-2" style="padding:4px 0;border-bottom:1px dashed rgba(51,65,85,0.5)">
                <span class="legend-item"><span class="legend-swatch" style="background:${it.color}"></span><span>${escapeHtml(it.label)}</span></span>
                <span class="num small fw-semibold">${formatNumber(it.value, 2)} (${pct}%)</span>
            </div>`;
        }).join('');

        container.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:center;gap:16px;flex-wrap:wrap">
                <svg viewBox="0 0 260 230" style="width:220px;max-width:100%" role="img" aria-label="رسم دائري للتوزيع">
                    ${circles}
                    <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="#94a3b8" font-size="11">الإجمالي</text>
                    <text x="${cx}" y="${cy + 16}" text-anchor="middle" fill="#f8fafc" font-size="14" font-weight="700" direction="ltr">${formatNumber(total, 0)}</text>
                </svg>
                <div style="flex:1;min-width:180px">${legendHtml}</div>
            </div>
        `;
    }

    // تصدير دوال الرسوم البيانية
    global.AccountingApp.Charts = {
        renderBarChart,
        renderLineChart,
        renderDonutChart
    };
})(window);
