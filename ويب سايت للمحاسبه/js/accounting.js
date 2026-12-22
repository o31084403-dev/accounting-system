/* المحرك المحاسبي المزدوج: مصدر الحقيقة الوحيد لجميع الأرصدة والتقارير */
(function (global) {
    'use strict';

    const { Utils, Storage } = global.AccountingApp;
    const { round2, generateId, isDateInRange } = Utils;

    // البحث عن حساب باستخدام المعرف
    function getAccountById(id) {
        return Storage.getDb().accounts.find((a) => a.id === id) || null;
    }

    // البحث عن حساب نظامي باستخدام المفتاح البرمجي الثابت
    function getAccountByKey(systemKey) {
        return Storage.getDb().accounts.find((a) => a.systemKey === systemKey) || null;
    }

    // الحصول على جميع الحسابات القابلة للترحيل (غير التجميعية)
    function getPostableAccounts(filterType = null) {
        const accounts = Storage.getDb().accounts.filter((a) => !a.isGroup);
        if (filterType) {
            return accounts.filter((a) => a.type === filterType);
        }
        return accounts.sort((a, b) => a.code.localeCompare(b.code));
    }

    // الحصول على حسابات النقدية والبنوك (الخزائن والبنوك)
    function getCashAndBankAccounts() {
        return Storage.getDb().accounts
            .filter((a) => !a.isGroup && (a.subtype === 'cash' || a.subtype === 'bank'))
            .sort((a, b) => a.code.localeCompare(b.code));
    }

    // التحقق من طبيعة الحساب (مدين أم دائن)
    function isDebitNormal(account) {
        if (!account) return true;
        const baseDebit = account.type === 'asset' || account.type === 'expense';
        return account.contra ? !baseDebit : baseDebit;
    }

    // حساب صافي حركة حساب معين وفق طبيعته المحاسبية
    function signedBalanceFromTotals(account, debitTotal, creditTotal) {
        if (isDebitNormal(account)) {
            return round2(debitTotal - creditTotal);
        }
        return round2(creditTotal - debitTotal);
    }

    // التحقق من صحة وتوازن قيد يومي
    function validateJournalLines(lines) {
        if (!Array.isArray(lines) || lines.length < 2) {
            return { valid: false, error: 'يجب أن يحتوي القيد اليومي على طرفين (سطرين) على الأقل.' };
        }
        const cleaned = [];
        let totalDebit = 0;
        let totalCredit = 0;
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const account = getAccountById(line.accountId);
            if (!account || account.isGroup) {
                return { valid: false, error: `السطر رقم ${i + 1}: يرجى اختيار حساب فرعي صالح للترحيل.` };
            }
            const debit = round2(Math.max(0, Number(line.debit) || 0));
            const credit = round2(Math.max(0, Number(line.credit) || 0));
            if (debit > 0 && credit > 0) {
                return { valid: false, error: `السطر رقم ${i + 1}: لا يمكن إدخال مبلغ في المدين والدائن معاً لنفس السطر.` };
            }
            if (debit === 0 && credit === 0) {
                continue;
            }
            totalDebit = round2(totalDebit + debit);
            totalCredit = round2(totalCredit + credit);
            cleaned.push({
                accountId: account.id,
                debit,
                credit,
                note: (line.note || '').trim(),
                partyType: line.partyType || null,
                partyId: line.partyId || null
            });
        }
        if (cleaned.length < 2) {
            return { valid: false, error: 'يجب أن يحتوي القيد على سطر مدين وسطر دائن بمبالغ أكبر من صفر.' };
        }
        if (totalDebit <= 0 || totalCredit <= 0) {
            return { valid: false, error: 'إجمالي القيد يجب أن يكون أكبر من صفر.' };
        }
        if (Math.abs(totalDebit - totalCredit) >= 0.005) {
            const diff = round2(Math.abs(totalDebit - totalCredit));
            return {
                valid: false,
                error: `القيد غير متوازن! إجمالي المدين (${totalDebit}) لا يساوي إجمالي الدائن (${totalCredit}). الفرق: ${diff}`
            };
        }
        return { valid: true, lines: cleaned, totalDebit, totalCredit };
    }

    // إنشاء قيد يومي جديد والتحقق من عدم التكرار للمصدر نفسه
    function createJournalEntry({ date, description, lines, sourceType = 'manual', sourceId = null, reference = '', skipSave = false, allowDuplicateSource = false }) {
        const validation = validateJournalLines(lines);
        if (!validation.valid) {
            return { ok: false, error: validation.error };
        }
        const db = Storage.getDb();
        if (sourceType !== 'manual' && sourceId && !allowDuplicateSource) {
            const exists = db.journalEntries.find((e) => e.sourceType === sourceType && e.sourceId === sourceId);
            if (exists) {
                return { ok: false, error: 'تم تسجيل قيد محاسبي لهذه العملية مسبقاً (منع التكرار).' };
            }
        }
        const entry = {
            id: generateId('je'),
            number: Storage.getNextNumber('journal', 'JE-'),
            date: date || Utils.getTodayIso(),
            description: (description || '').trim() || 'قيد يومي',
            reference: (reference || '').trim(),
            sourceType,
            sourceId,
            lines: validation.lines,
            totalDebit: validation.totalDebit,
            totalCredit: validation.totalCredit,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        db.journalEntries.push(entry);
        if (!skipSave) {
            Storage.saveDatabase();
        }
        return { ok: true, entry };
    }

    // تحديث قيد يومي قائم
    function updateJournalEntry(entryId, { date, description, lines, reference = '' }) {
        const db = Storage.getDb();
        const entry = db.journalEntries.find((e) => e.id === entryId);
        if (!entry) {
            return { ok: false, error: 'لم يتم العثور على القيد المطلوب.' };
        }
        const validation = validateJournalLines(lines);
        if (!validation.valid) {
            return { ok: false, error: validation.error };
        }
        entry.date = date || entry.date;
        entry.description = (description || '').trim() || entry.description;
        entry.reference = (reference || '').trim();
        entry.lines = validation.lines;
        entry.totalDebit = validation.totalDebit;
        entry.totalCredit = validation.totalCredit;
        entry.updatedAt = new Date().toISOString();
        Storage.logActivity('update', 'القيود اليومية', `تعديل القيد رقم ${entry.number}`);
        Storage.saveDatabase();
        return { ok: true, entry };
    }

    // حذف جميع القيود المرتبطة بمستند مصدري معين
    function removeJournalBySource(sourceType, sourceId) {
        const db = Storage.getDb();
        const before = db.journalEntries.length;
        db.journalEntries = db.journalEntries.filter((e) => !(e.sourceType === sourceType && e.sourceId === sourceId));
        return before - db.journalEntries.length;
    }

    // حذف قيد يومي يدوي فقط أو قيد محدد
    function deleteJournalEntry(entryId) {
        const db = Storage.getDb();
        const idx = db.journalEntries.findIndex((e) => e.id === entryId);
        if (idx === -1) return { ok: false, error: 'القيد غير موجود.' };
        const entry = db.journalEntries[idx];
        db.journalEntries.splice(idx, 1);
        Storage.logActivity('delete', 'القيود اليومية', `حذف القيد رقم ${entry.number}: ${entry.description}`);
        Storage.saveDatabase();
        return { ok: true };
    }

    // تجميع إجماليات المدين والدائن لكل حساب ضمن فترة زمنية
    function getAccountTotalsMap(fromDate = null, toDate = null) {
        const db = Storage.getDb();
        const totals = new Map();
        for (const entry of db.journalEntries) {
            if (!isDateInRange(entry.date, fromDate, toDate)) continue;
            for (const line of entry.lines) {
                const prev = totals.get(line.accountId) || { debit: 0, credit: 0 };
                prev.debit = round2(prev.debit + (Number(line.debit) || 0));
                prev.credit = round2(prev.credit + (Number(line.credit) || 0));
                totals.set(line.accountId, prev);
            }
        }
        return totals;
    }

    // الحصول على رصيد حساب واحد حتى تاريخ معين أو خلال فترة
    function getAccountBalance(accountId, fromDate = null, toDate = null) {
        const account = getAccountById(accountId);
        if (!account) return 0;
        const map = getAccountTotalsMap(fromDate, toDate);
        if (account.isGroup) {
            return round2(sumGroupBalance(account.id, map));
        }
        const t = map.get(accountId) || { debit: 0, credit: 0 };
        return signedBalanceFromTotals(account, t.debit, t.credit);
    }

    // جمع رصيد الحساب التجميعي من أبنائه
    function sumGroupBalance(groupId, totalsMap) {
        const db = Storage.getDb();
        const children = db.accounts.filter((a) => a.parentId === groupId);
        let sum = 0;
        for (const child of children) {
            if (child.isGroup) {
                sum += sumGroupBalance(child.id, totalsMap);
            } else {
                const t = totalsMap.get(child.id) || { debit: 0, credit: 0 };
                const val = signedBalanceFromTotals(child, t.debit, t.credit);
                // طرح الحسابات المقابلة مثل مجمع الإهلاك من إجمالي الأصول
                sum += child.contra ? -val : val;
            }
        }
        return round2(sum);
    }

    // حساب رصيد عميل من دفتر الأستاذ الفرعي للذمم المدينة
    function getCustomerBalance(customerId, toDate = null) {
        const ar = getAccountByKey('receivables');
        if (!ar) return 0;
        let debit = 0;
        let credit = 0;
        for (const entry of Storage.getDb().journalEntries) {
            if (toDate && entry.date > toDate) continue;
            for (const line of entry.lines) {
                if (line.accountId === ar.id && line.partyType === 'customer' && line.partyId === customerId) {
                    debit = round2(debit + (Number(line.debit) || 0));
                    credit = round2(credit + (Number(line.credit) || 0));
                }
            }
        }
        return round2(debit - credit);
    }

    // حساب رصيد مورد من دفتر الأستاذ الفرعي للذمم الدائنة
    function getSupplierBalance(supplierId, toDate = null) {
        const ap = getAccountByKey('payables');
        if (!ap) return 0;
        let debit = 0;
        let credit = 0;
        for (const entry of Storage.getDb().journalEntries) {
            if (toDate && entry.date > toDate) continue;
            for (const line of entry.lines) {
                if (line.accountId === ap.id && line.partyType === 'supplier' && line.partyId === supplierId) {
                    debit = round2(debit + (Number(line.debit) || 0));
                    credit = round2(credit + (Number(line.credit) || 0));
                }
            }
        }
        return round2(credit - debit);
    }

    // استخراج كشف حساب تفصيلي لعميل أو مورد
    function getPartyStatement(partyType, partyId, fromDate = null, toDate = null) {
        const controlKey = partyType === 'customer' ? 'receivables' : 'payables';
        const controlAcc = getAccountByKey(controlKey);
        if (!controlAcc) return { openingBalance: 0, rows: [], closingBalance: 0, totalDebit: 0, totalCredit: 0 };
        const entries = [...Storage.getDb().journalEntries].sort((a, b) => {
            if (a.date !== b.date) return a.date.localeCompare(b.date);
            return (a.createdAt || '').localeCompare(b.createdAt || '');
        });
        let openingBalance = 0;
        let running = 0;
        let totalDebit = 0;
        let totalCredit = 0;
        const rows = [];

        for (const entry of entries) {
            for (const line of entry.lines) {
                if (line.accountId !== controlAcc.id || line.partyType !== partyType || line.partyId !== partyId) continue;
                const d = round2(line.debit || 0);
                const c = round2(line.credit || 0);
                const delta = partyType === 'customer' ? round2(d - c) : round2(c - d);
                if (fromDate && entry.date < fromDate) {
                    openingBalance = round2(openingBalance + delta);
                    running = openingBalance;
                    continue;
                }
                if (toDate && entry.date > toDate) continue;
                running = round2(running + delta);
                totalDebit = round2(totalDebit + d);
                totalCredit = round2(totalCredit + c);
                rows.push({
                    date: entry.date,
                    number: entry.number,
                    reference: entry.reference || '',
                    sourceType: entry.sourceType,
                    description: line.note || entry.description,
                    debit: d,
                    credit: c,
                    balance: running
                });
            }
        }
        return { openingBalance, rows, closingBalance: running, totalDebit, totalCredit };
    }

    // استخراج دفتر الأستاذ العام لحساب محدد
    function getGeneralLedger(accountId, fromDate = null, toDate = null) {
        const account = getAccountById(accountId);
        if (!account) return { account: null, openingBalance: 0, rows: [], closingBalance: 0, totalDebit: 0, totalCredit: 0 };
        const entries = [...Storage.getDb().journalEntries].sort((a, b) => {
            if (a.date !== b.date) return a.date.localeCompare(b.date);
            return (a.createdAt || '').localeCompare(b.createdAt || '');
        });
        let openingBalance = 0;
        let running = 0;
        let totalDebit = 0;
        let totalCredit = 0;
        const rows = [];

        for (const entry of entries) {
            for (const line of entry.lines) {
                if (line.accountId !== accountId) continue;
                const d = round2(line.debit || 0);
                const c = round2(line.credit || 0);
                const delta = isDebitNormal(account) ? round2(d - c) : round2(c - d);
                if (fromDate && entry.date < fromDate) {
                    openingBalance = round2(openingBalance + delta);
                    running = openingBalance;
                    continue;
                }
                if (toDate && entry.date > toDate) continue;
                running = round2(running + delta);
                totalDebit = round2(totalDebit + d);
                totalCredit = round2(totalCredit + c);
                rows.push({
                    date: entry.date,
                    entryId: entry.id,
                    number: entry.number,
                    reference: entry.reference || '',
                    description: line.note ? `${entry.description} — ${line.note}` : entry.description,
                    debit: d,
                    credit: c,
                    balance: running
                });
            }
        }
        return { account, openingBalance, rows, closingBalance: running, totalDebit, totalCredit };
    }

    // استخراج ميزان المراجعة الكامل والتأكد من توازنه
    function getTrialBalance(fromDate = null, toDate = null) {
        const accounts = Storage.getDb().accounts.filter((a) => !a.isGroup).sort((a, b) => a.code.localeCompare(b.code));
        const map = getAccountTotalsMap(fromDate, toDate);
        const rows = [];
        let sumDebit = 0;
        let sumCredit = 0;
        let sumBalDebit = 0;
        let sumBalCredit = 0;

        for (const acc of accounts) {
            const t = map.get(acc.id) || { debit: 0, credit: 0 };
            if (t.debit === 0 && t.credit === 0) continue;
            const netDebit = round2(Math.max(0, t.debit - t.credit));
            const netCredit = round2(Math.max(0, t.credit - t.debit));
            sumDebit = round2(sumDebit + t.debit);
            sumCredit = round2(sumCredit + t.credit);
            sumBalDebit = round2(sumBalDebit + netDebit);
            sumBalCredit = round2(sumBalCredit + netCredit);
            rows.push({
                account: acc,
                debit: t.debit,
                credit: t.credit,
                balanceDebit: netDebit,
                balanceCredit: netCredit
            });
        }
        const isBalanced = Math.abs(sumDebit - sumCredit) < 0.01 && Math.abs(sumBalDebit - sumBalCredit) < 0.01;
        return { rows, sumDebit, sumCredit, sumBalDebit, sumBalCredit, isBalanced };
    }

    // استخراج قائمة الدخل والأرباح والخسائر لفترة زمنية
    function getIncomeStatement(fromDate = null, toDate = null) {
        const accounts = Storage.getDb().accounts.filter((a) => !a.isGroup).sort((a, b) => a.code.localeCompare(b.code));
        const map = getAccountTotalsMap(fromDate, toDate);

        const revenueItems = [];
        const expenseItems = [];
        let grossSales = 0;
        let salesContra = 0;
        let otherRevenue = 0;
        let cogs = 0;
        let operatingExpenses = 0;

        for (const acc of accounts) {
            const t = map.get(acc.id) || { debit: 0, credit: 0 };
            if (t.debit === 0 && t.credit === 0) continue;
            if (acc.type === 'revenue') {
                // حساب الإيراد الصافي (تُطرح الحسابات المقابلة مثل المردودات والخصومات)
                const amount = round2(t.credit - t.debit);
                revenueItems.push({ account: acc, amount });
                if (acc.systemKey === 'sales_revenue') {
                    grossSales = round2(grossSales + amount);
                } else if (acc.contra) {
                    salesContra = round2(salesContra - amount);
                } else {
                    otherRevenue = round2(otherRevenue + amount);
                }
            } else if (acc.type === 'expense') {
                const amount = round2(t.debit - t.credit);
                expenseItems.push({ account: acc, amount });
                if (acc.systemKey === 'cogs') {
                    cogs = round2(cogs + amount);
                } else {
                    operatingExpenses = round2(operatingExpenses + amount);
                }
            }
        }

        const netSales = round2(grossSales - salesContra);
        const totalRevenue = round2(netSales + otherRevenue);
        const grossProfit = round2(netSales - cogs);
        const totalExpenses = round2(cogs + operatingExpenses);
        const netProfit = round2(totalRevenue - totalExpenses);

        return {
            revenueItems,
            expenseItems,
            grossSales,
            salesContra,
            netSales,
            otherRevenue,
            totalRevenue,
            cogs,
            grossProfit,
            operatingExpenses,
            totalExpenses,
            netProfit
        };
    }

    // استخراج الميزانية العمومية حتى تاريخ معين
    function getBalanceSheet(asOfDate = null) {
        const accounts = Storage.getDb().accounts.filter((a) => !a.isGroup).sort((a, b) => a.code.localeCompare(b.code));
        const map = getAccountTotalsMap(null, asOfDate);

        const assets = [];
        const liabilities = [];
        const equity = [];
        let totalAssets = 0;
        let totalLiabilities = 0;
        let totalEquityBase = 0;

        for (const acc of accounts) {
            const t = map.get(acc.id) || { debit: 0, credit: 0 };
            if (t.debit === 0 && t.credit === 0) continue;
            if (acc.type === 'asset') {
                const val = round2(t.debit - t.credit);
                assets.push({ account: acc, amount: val });
                totalAssets = round2(totalAssets + val);
            } else if (acc.type === 'liability') {
                const val = round2(t.credit - t.debit);
                liabilities.push({ account: acc, amount: val });
                totalLiabilities = round2(totalLiabilities + val);
            } else if (acc.type === 'equity') {
                const val = round2(t.credit - t.debit);
                equity.push({ account: acc, amount: val });
                totalEquityBase = round2(totalEquityBase + val);
            }
        }

        const income = getIncomeStatement(null, asOfDate);
        const currentPeriodProfit = income.netProfit;
        const totalEquity = round2(totalEquityBase + currentPeriodProfit);
        const totalLiabilitiesAndEquity = round2(totalLiabilities + totalEquity);
        const isBalanced = Math.abs(totalAssets - totalLiabilitiesAndEquity) < 0.01;

        return {
            assets,
            liabilities,
            equity,
            currentPeriodProfit,
            totalAssets,
            totalLiabilities,
            totalEquityBase,
            totalEquity,
            totalLiabilitiesAndEquity,
            isBalanced
        };
    }

    // استخراج قائمة التدفقات النقدية (الطريقة المباشرة من حركة حسابات النقدية والبنوك)
    function getCashFlowStatement(fromDate = null, toDate = null) {
        const cashIds = new Set(getCashAndBankAccounts().map((a) => a.id));
        const entries = Storage.getDb().journalEntries;

        let openingCash = 0;
        let operatingIn = 0;
        let operatingOut = 0;
        let investingIn = 0;
        let investingOut = 0;
        let financingIn = 0;
        let financingOut = 0;
        const movements = [];

        for (const entry of entries) {
            let cashDelta = 0;
            for (const line of entry.lines) {
                if (cashIds.has(line.accountId)) {
                    cashDelta = round2(cashDelta + (Number(line.debit) || 0) - (Number(line.credit) || 0));
                }
            }
            if (Math.abs(cashDelta) < 0.005) continue;

            if (fromDate && entry.date < fromDate) {
                openingCash = round2(openingCash + cashDelta);
                continue;
            }
            if (toDate && entry.date > toDate) continue;

            // تصنيف النشاط بناءً على الحساب المقابل
            let category = 'operating';
            const otherLines = entry.lines.filter((l) => !cashIds.has(l.accountId));
            for (const ol of otherLines) {
                const acc = getAccountById(ol.accountId);
                if (!acc) continue;
                if (acc.subtype === 'fixed_asset' || acc.parentId === 'acc_1200') {
                    category = 'investing';
                    break;
                }
                if (acc.type === 'equity' || acc.systemKey === 'long_term_loans' || acc.parentId === 'acc_2200') {
                    category = 'financing';
                    break;
                }
            }

            if (category === 'investing') {
                if (cashDelta > 0) investingIn = round2(investingIn + cashDelta);
                else investingOut = round2(investingOut + Math.abs(cashDelta));
            } else if (category === 'financing') {
                if (cashDelta > 0) financingIn = round2(financingIn + cashDelta);
                else financingOut = round2(financingOut + Math.abs(cashDelta));
            } else {
                if (cashDelta > 0) operatingIn = round2(operatingIn + cashDelta);
                else operatingOut = round2(operatingOut + Math.abs(cashDelta));
            }

            movements.push({
                date: entry.date,
                number: entry.number,
                description: entry.description,
                category,
                amount: cashDelta
            });
        }

        const netOperating = round2(operatingIn - operatingOut);
        const netInvesting = round2(investingIn - investingOut);
        const netFinancing = round2(financingIn - financingOut);
        const netChange = round2(netOperating + netInvesting + netFinancing);
        const closingCash = round2(openingCash + netChange);

        return {
            openingCash,
            operatingIn,
            operatingOut,
            netOperating,
            investingIn,
            investingOut,
            netInvesting,
            financingIn,
            financingOut,
            netFinancing,
            netChange,
            closingCash,
            movements
        };
    }

    // إعادة احتساب أرصدة وتكلفة المخزون بمتوسط التكلفة المرجح زمنياً لمنع أي خطأ عند التعديل أو الحذف
    function recomputeInventory() {
        const db = Storage.getDb();
        const productsMap = new Map();
        for (const p of db.products) {
            p.quantity = round2(p.openingQty || 0);
            p.avgCost = round2(p.openingCost !== undefined ? p.openingCost : (p.purchasePrice || 0));
            productsMap.set(p.id, p);
        }

        const sortedMovements = [...db.stockMovements].sort((a, b) => {
            if (a.date !== b.date) return a.date.localeCompare(b.date);
            return (a.createdAt || '').localeCompare(b.createdAt || '');
        });

        for (const mv of sortedMovements) {
            const p = productsMap.get(mv.productId);
            if (!p || p.isService) continue;
            const qty = round2(Math.abs(mv.quantity || 0));
            const unitCost = round2(mv.unitCost || p.avgCost || p.purchasePrice || 0);

            if (mv.direction === 'in') {
                const oldQty = Math.max(0, p.quantity);
                const newTotalQty = round2(p.quantity + qty);
                if (oldQty + qty > 0 && mv.updateAvgCost !== false) {
                    p.avgCost = round2(((oldQty * p.avgCost) + (qty * unitCost)) / (oldQty + qty));
                }
                p.quantity = newTotalQty;
            } else {
                p.quantity = round2(p.quantity - qty);
            }
        }
    }

    // حساب إجمالي قيمة المخزون الحالي من الأصناف المخزنية
    function getInventoryTotalValue() {
        return round2(
            Storage.getDb().products
                .filter((p) => !p.isService)
                .reduce((sum, p) => sum + (Math.max(0, Number(p.quantity) || 0) * (Number(p.avgCost !== undefined ? p.avgCost : p.purchasePrice) || 0)), 0)
        );
    }

    // حساب عدد الأصناف المنخفضة أو النافدة من المخزون
    function getLowStockProducts() {
        const defaultMin = Number(Storage.getSettings().defaultLowStockThreshold) || 5;
        return Storage.getDb().products.filter((p) => {
            if (p.isService) return false;
            const threshold = p.minStock !== undefined && p.minStock !== '' ? Number(p.minStock) : defaultMin;
            return (Number(p.quantity) || 0) <= threshold;
        });
    }

    // حساب إجمالي أرصدة العملاء المستحقة
    function getTotalCustomerReceivables() {
        const ar = getAccountByKey('receivables');
        return ar ? getAccountBalance(ar.id) : 0;
    }

    // حساب إجمالي التزامات الموردين المستحقة
    function getTotalSupplierPayables() {
        const ap = getAccountByKey('payables');
        return ap ? getAccountBalance(ap.id) : 0;
    }

    // حساب إجمالي النقدية والبنوك
    function getTotalCashAndBank() {
        return round2(getCashAndBankAccounts().reduce((sum, acc) => sum + getAccountBalance(acc.id), 0));
    }

    // حساب إجماليات المبيعات والمشتريات من الفواتير غير الملغاة
    function getInvoiceTotals(fromDate = null, toDate = null) {
        let sales = 0;
        let salesReturns = 0;
        let purchases = 0;
        let purchaseReturns = 0;
        for (const inv of Storage.getDb().invoices) {
            if (inv.status === 'cancelled') continue;
            if (!isDateInRange(inv.date, fromDate, toDate)) continue;
            if (inv.type === 'sales') sales = round2(sales + inv.total);
            else if (inv.type === 'sales_return') salesReturns = round2(salesReturns + inv.total);
            else if (inv.type === 'purchase') purchases = round2(purchases + inv.total);
            else if (inv.type === 'purchase_return') purchaseReturns = round2(purchaseReturns + inv.total);
        }
        return {
            sales,
            salesReturns,
            netSales: round2(sales - salesReturns),
            purchases,
            purchaseReturns,
            netPurchases: round2(purchases - purchaseReturns)
        };
    }

    // حساب ملخص ضريبة القيمة المضافة
    function getTaxSummary(fromDate = null, toDate = null) {
        const vatOutAcc = getAccountByKey('vat_output');
        const vatInAcc = getAccountByKey('vat_input');
        const outputMap = getAccountTotalsMap(fromDate, toDate);
        const outT = vatOutAcc ? (outputMap.get(vatOutAcc.id) || { debit: 0, credit: 0 }) : { debit: 0, credit: 0 };
        const inT = vatInAcc ? (outputMap.get(vatInAcc.id) || { debit: 0, credit: 0 }) : { debit: 0, credit: 0 };

        // الضريبة المحصلة والمدفوعة من الفواتير ضمن الفترة
        let invoiceOutputVat = 0;
        let invoiceInputVat = 0;
        for (const inv of Storage.getDb().invoices) {
            if (inv.status === 'cancelled') continue;
            if (!isDateInRange(inv.date, fromDate, toDate)) continue;
            if (inv.type === 'sales') invoiceOutputVat = round2(invoiceOutputVat + inv.taxAmount);
            else if (inv.type === 'sales_return') invoiceOutputVat = round2(invoiceOutputVat - inv.taxAmount);
            else if (inv.type === 'purchase') invoiceInputVat = round2(invoiceInputVat + inv.taxAmount);
            else if (inv.type === 'purchase_return') invoiceInputVat = round2(invoiceInputVat - inv.taxAmount);
        }

        const totalPaidSettlements = round2(
            Storage.getDb().taxSettlements
                .filter((s) => isDateInRange(s.date, fromDate, toDate))
                .reduce((sum, s) => sum + (Number(s.netAmount) || 0), 0)
        );

        const currentOutputBalance = vatOutAcc ? round2(outT.credit - outT.debit) : 0;
        const currentInputBalance = vatInAcc ? round2(inT.debit - inT.credit) : 0;
        const netTaxLiability = round2(currentOutputBalance - currentInputBalance);

        return {
            invoiceOutputVat,
            invoiceInputVat,
            currentOutputBalance,
            currentInputBalance,
            totalPaidSettlements,
            netTaxLiability
        };
    }

    // إحصائيات لوحة التحكم الشاملة
    function getDashboardStats() {
        const income = getIncomeStatement();
        const invTotals = getInvoiceTotals();
        const trial = getTrialBalance();
        return {
            totalRevenue: income.totalRevenue,
            totalExpenses: income.totalExpenses,
            netProfit: income.netProfit,
            totalSales: invTotals.netSales,
            totalPurchases: invTotals.netPurchases,
            customerReceivables: getTotalCustomerReceivables(),
            supplierPayables: getTotalSupplierPayables(),
            cashAndBank: getTotalCashAndBank(),
            inventoryValue: getInventoryTotalValue(),
            lowStockCount: getLowStockProducts().length,
            isTrialBalanced: trial.isBalanced
        };
    }

    // بيانات المقارنة الشهرية لسنة محددة
    function getMonthlySeries(year) {
        const months = [];
        for (let m = 0; m < 12; m++) {
            const from = `${year}-${String(m + 1).padStart(2, '0')}-01`;
            const to = Utils.getMonthEndIso(year, m);
            const inc = getIncomeStatement(from, to);
            const inv = getInvoiceTotals(from, to);
            months.push({
                label: Utils.ARABIC_MONTHS[m],
                monthIndex: m,
                revenue: inc.totalRevenue,
                expenses: inc.totalExpenses,
                netProfit: inc.netProfit,
                sales: inv.netSales,
                purchases: inv.netPurchases
            });
        }
        return months;
    }

    // استخراج السنوات المتاحة في السجلات
    function getAvailableYears() {
        const years = new Set([new Date().getFullYear()]);
        const db = Storage.getDb();
        for (const e of db.journalEntries) {
            if (e.date) years.add(parseInt(e.date.slice(0, 4), 10));
        }
        for (const inv of db.invoices) {
            if (inv.date) years.add(parseInt(inv.date.slice(0, 4), 10));
        }
        return [...years].filter((y) => Number.isFinite(y)).sort((a, b) => b - a);
    }

    // حذف حركات المخزون المرتبطة بفاتورة أو مستند معين
    function removeStockMovementsBySource(sourceType, sourceId) {
        const db = Storage.getDb();
        db.stockMovements = db.stockMovements.filter((m) => !(m.sourceType === sourceType && m.sourceId === sourceId));
    }

    // تصدير وظائف المحرك المحاسبي
    global.AccountingApp.Accounting = {
        getAccountById,
        getAccountByKey,
        getPostableAccounts,
        getCashAndBankAccounts,
        isDebitNormal,
        validateJournalLines,
        createJournalEntry,
        updateJournalEntry,
        deleteJournalEntry,
        removeJournalBySource,
        getAccountTotalsMap,
        getAccountBalance,
        getCustomerBalance,
        getSupplierBalance,
        getPartyStatement,
        getGeneralLedger,
        getTrialBalance,
        getIncomeStatement,
        getBalanceSheet,
        getCashFlowStatement,
        recomputeInventory,
        removeStockMovementsBySource,
        getInventoryTotalValue,
        getLowStockProducts,
        getTotalCustomerReceivables,
        getTotalSupplierPayables,
        getTotalCashAndBank,
        getInvoiceTotals,
        getTaxSummary,
        getDashboardStats,
        getMonthlySeries,
        getAvailableYears
    };
})(window);
