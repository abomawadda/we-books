/**
 * ============================================================================
 * منظومة مبادرة الكتب الخارجية المدرسية بالتخفيض والتقسيط — منطق العمل (الإصدار 2.3.0)
 * يعمل على Supabase: يحمّله ويشغّله engine.js فوق Postgres (schema books).
 * كان أصله Google Apps Script؛ أُزيلت كل الأجزاء الخاصة بجوجل وبقي المنطق كما هو.
 * ============================================================================
 */

const SYSTEM_CONFIG = {
  APP_TITLE: "منظومة إدارة مبادرة الكتب المدرسية بالتخفيض والتقسيط",
  VERSION: "2.3.0",
  LOCK_TIMEOUT_MS: 25000,
  SESSION_TTL_SEC: 21600, // 6 ساعات
  LOGIN_MAX_FAILS: 5,
  LOGIN_LOCK_SEC: 900,    // 15 دقيقة
  SHEETS: {
    SETTINGS: "01_Settings",
    USERS: "02_Users_Roles",
    EMPLOYEES: "03_Employees",
    SUPPLIERS: "04_Suppliers",
    BOOKS: "05_Books_Catalog",
    PHASES: "06_Phases",
    RES_HEADER: "07_Reservations_Header",
    RES_ITEMS: "08_Reservations_Items",
    RES_AUDIT: "09_Reservation_Audit_Log",
    PO_SNAPSHOT: "10_Purchase_Orders_Snapshot",
    SUP_INV_HEADER: "11_Supplier_Invoices_Header",
    SUP_INV_ITEMS: "12_Supplier_Invoices_Items",
    INVENTORY: "13_Inventory_Ledger",
    DELIVERY_RETURNS: "14_Delivery_And_Returns",
    EMP_INVOICES: "15_Employee_Invoices",
    INSTALLMENTS: "16_Installment_Schedules",
    EMP_PAYMENTS: "17_Employee_Payments",
    SUP_LEDGER: "18_Supplier_Ledger_Payments",
    EXPENSES: "19_Initiative_Expenses",
    AUDIT_TRAIL: "20_System_Audit_Trail",
    COUNTERS: "21_Doc_Counters",
    CASH_CLOSINGS: "22_Cash_Closings",
    PRICE_LISTS: "23_Price_Lists",
    PRICE_ITEMS: "24_Book_Prices",
    TRACK_CURRICULUM: "25_Track_Curriculum",
    EMP_CHANGE_REQUESTS: "26_Emp_Change_Requests"
  },
  ROLES: ["Admin", "Coordinator", "Finance", "Warehouse"],
  PHASE_STATUSES: ["Draft", "Open", "Closed", "Ordered", "Receiving", "Delivering", "Completed"],
  BOOKABLE_BOOK_STATUSES: ["Available", "Not_Yet_Printed"],
  // كتالوج الكتب: الصفوف بأكوادها (المرحلة تُشتق من الصف)، وأنواع المدارس. الناشرون والمواد وأجزاء الكتاب
  // قوائم قابلة للتعديل من الإعدادات (BOOK_PUBLISHERS / BOOK_SUBJECTS / BOOK_PARTS) مفصولة بفاصلة.
  CATALOG: {
    GRADES: [
      { code: "TAS", label: "تأسيس", stage: "رياض الأطفال" },
      { code: "KG1", label: "كي جي 1", stage: "رياض الأطفال" },
      { code: "KG2", label: "كي جي 2", stage: "رياض الأطفال" },
      { code: "P1", label: "1 ابتدائي", stage: "المرحلة الابتدائية" },
      { code: "P2", label: "2 ابتدائي", stage: "المرحلة الابتدائية" },
      { code: "P3", label: "3 ابتدائي", stage: "المرحلة الابتدائية" },
      { code: "P4", label: "4 ابتدائي", stage: "المرحلة الابتدائية" },
      { code: "P5", label: "5 ابتدائي", stage: "المرحلة الابتدائية" },
      { code: "P6", label: "6 ابتدائي", stage: "المرحلة الابتدائية" },
      { code: "M1", label: "1 إعدادي", stage: "المرحلة الإعدادية" },
      { code: "M2", label: "2 إعدادي", stage: "المرحلة الإعدادية" },
      { code: "M3", label: "3 إعدادي", stage: "المرحلة الإعدادية" },
      { code: "S1", label: "1 ثانوي", stage: "المرحلة الثانوية" },
      { code: "S2", label: "2 ثانوي", stage: "المرحلة الثانوية" },
      { code: "S3", label: "3 ثانوي", stage: "المرحلة الثانوية" }
    ],
    SCHOOL_TYPES: ["حكومي", "لغات", "أزهر"]
  },
  EXPENSE_CATEGORIES: ["مصاريف شحن ونقل", "مصاريف تحميل وتنزيل ومشال", "مصاريف تعبئة وتغليف", "أجور عمال ومكافآت تنظيم", "أخرى"]
};

// قوائم دور النشر والمواد حسب الشهرة (المعاصر، الأضواء، سلاح التلميذ... / عربي، إنجليزي، رياضيات...)
const POPULAR_PUBLISHERS = [
  "المعاصر", "الأضواء", "سلاح التلميذ", "الامتحان", "بوني", "سندباد",
  "الشاطر", "الباهر", "قطر الندى", "بيت باي بيت", "ستيب أهيد", "جيم",
  "برافو", "التفوق", "الوافي", "نيوتن", "مندليف", "المرشد", "الإبداع",
  "كيان", "الفايز", "الموسوعة", "النفيس", "الوسام", "نور البيان",
  "التأسيس السليم", "الأستاذ", "المعلم", "البيان", "الأبرار", "الميسر",
  "ترافيللر", "جينيال", "ستار", "لافي أليكس", "لو اكسلانس", "ماي دريم", "ميرسي"
];

const POPULAR_SUBJECTS = [
  "عربي", "نحو", "نحو وصرف", "بلاغة", "إنجليزي", "رياضيات", "ماث",
  "رياضيات بحتة", "رياضيات تطبيقية", "رياضيات أدبي", "إحصاء",
  "علوم", "ساينس", "علوم متكاملة", "فيزياء", "كيمياء", "أحياء",
  "دراسات", "تاريخ", "جغرافيا", "فلسفة ومنطق", "علم نفس",
  "دين", "فقه شافعي", "تفسير", "حديث", "توحيد", "أصول دين",
  "حاسب آلي", "تكنولوجيا", "أي سي تي", "ديسكفري", "مهارات", "مهارات مهنية",
  "فرنساوي", "ألماني"
];

function normArText(s) {
  return String(s || "").trim().replace(/[إأآا]/g, "ا").replace(/ة/g, "ه").replace(/\s+/g, " ").toLowerCase();
}
const PUB_POP_MAP = {};
POPULAR_PUBLISHERS.forEach((p, i) => { PUB_POP_MAP[normArText(p)] = i; });
const SUB_POP_MAP = {};
POPULAR_SUBJECTS.forEach((s, i) => { SUB_POP_MAP[normArText(s)] = i; });

function publisherPopularityRank(name) {
  const norm = normArText(name);
  return PUB_POP_MAP[norm] !== undefined ? PUB_POP_MAP[norm] : 9999;
}
function subjectPopularityRank(name) {
  const norm = normArText(name);
  return SUB_POP_MAP[norm] !== undefined ? SUB_POP_MAP[norm] : 9999;
}

// أعمدة تُخزَّن كنص حتى لا تضيع الأصفار اليسرى (أكواد، موبايل، رقم قومي)
const TEXT_COLUMNS = ["Emp_ID", "National_ID_Last4", "Mobile", "Phone", "Book_ID", "Supplier_ID",
  "Phase_ID", "Res_ID", "Res_Item_ID", "Transaction_Ref", "Receipt_No", "Supplier_Invoice_No",
  "Document_Ref", "Reference_ID", "Reference_Doc_ID", "Printed_Receipt_No", "Party_ID", "Username",
  // التواريخ تُخزَّن كنص ثابت الصيغة حتى لا يحوّلها الشيت ويضيع جزء الملّي ثانية في ختم وقت الحجز
  "Priority_Timestamp", "Priority_Timestamp_Applied", "Action_Timestamp", "Created_At", "Last_Modified_At",
  "Trans_Timestamp", "Trans_Date", "Payment_Date", "Frozen_At", "Issue_Date", "Due_Date", "Invoice_Date",
  "Start_DateTime", "End_DateTime", "Expense_Date", "Timestamp", "Closing_Date", "Approved_At", "Updated_At",
  "Last_Login", "Plan_Base_Date", "Order_Send_Date", "Expected_Supply_Date", "Delivery_Start_Date", "Closed_At"];

// ============================================================================
// القسم 1: أدوات عامة
// ============================================================================

const Util = {
  tz: function() { return Session.getScriptTimeZone() || "Africa/Cairo"; },
  now: function(fmt) { return Utilities.formatDate(new Date(), this.tz(), fmt || "yyyy-MM-dd HH:mm:ss"); },
  today: function() { return this.now("yyyy-MM-dd"); },
  nowPrecise: function() { return this.now("yyyy-MM-dd HH:mm:ss.SSS"); },
  /** تحويل أي قيمة تاريخ (نص أو Date من الشيت) إلى نص yyyy-MM-dd HH:mm:ss */
  dateStr: function(v, fmt) {
    if (v === "" || v === null || v === undefined) return "";
    if (Object.prototype.toString.call(v) === "[object Date]") {
      return Utilities.formatDate(v, this.tz(), fmt || "yyyy-MM-dd HH:mm:ss");
    }
    return String(v);
  },
  /** تحويل نص تاريخ إلى Date (يقبل yyyy-MM-dd و yyyy-MM-dd HH:mm[:ss]) */
  parseDate: function(v) {
    if (!v) return null;
    if (Object.prototype.toString.call(v) === "[object Date]") return v;
    const m = String(v).trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  },
  bool: function(v) { return v === true || String(v).toUpperCase() === "TRUE"; },
  num: function(v) { const n = Number(v); return isNaN(n) ? 0 : n; },
  str: function(v) { return String(v === undefined || v === null ? "" : v).trim(); },
  actor: function(session) { return session ? (session.fullName || session.username || session.empId || "SYSTEM") : "SYSTEM"; },
  require: function(cond, msg) { if (!cond) throw new Error(msg); }
};

// ============================================================================
// القسم 2: مخطط الجداول (22 جدولاً) والتأسيس والترحيل
// ============================================================================

function getDatabaseSchemaDefinition_() {
  const S = SYSTEM_CONFIG.SHEETS;
  return [
    { name: S.SETTINGS, color: "#1e293b", headers: ["Setting_Key", "Setting_Value", "Data_Type", "Description", "Updated_At", "Updated_By"] },
    { name: S.USERS, color: "#334155", headers: ["User_ID", "Emp_ID", "Username", "Password_Hash", "Full_Name", "Role", "Is_Active", "Last_Login", "Password_Salt", "Must_Change_Password"] },
    { name: S.EMPLOYEES, color: "#0f766e", headers: ["Emp_ID", "Full_Name", "National_ID", "National_ID_Last4", "Mobile", "Mobile2", "Email", "Address", "Department", "Job_Title", "Grade_Title", "Union_Org", "Member_State", "Hire_Date", "Retirement_Date", "Insurance_No", "Qualification", "Specialization", "Marital_Status", "Gender", "Birth_Date", "Monthly_Dues", "Employment_Status", "Installment_Allowed", "Edit_Permitted", "Max_Credit_Limit", "Notes", "Updated_At", "Kids_JSON", "Cart_Draft"] },
    { name: S.SUPPLIERS, color: "#0369a1", headers: ["Supplier_ID", "Supplier_Name", "Contact_Person", "Phone", "Volume_Discount_Pct", "Return_Policy_Days", "Payment_Terms", "Contract_Notes", "Is_Active"] },
    { name: S.BOOKS, color: "#1d4ed8", headers: ["Book_ID", "Book_Name", "Stage", "Grade", "Subject", "Publisher", "Supplier_ID", "Cover_Price", "Supplier_Discount_Pct", "Initial_Purchase_Price", "Volume_Discount_Share_Pct", "Standard_Net_Cost", "Emp_Discount_Pct", "Emp_Selling_Price", "Book_Status", "School_Types", "Book_Part", "Cover_URL", "Tracks"] },
    { name: S.PHASES, color: "#4338ca", headers: ["Phase_ID", "Phase_Name", "Start_DateTime", "End_DateTime", "Order_Send_Date", "Expected_Supply_Date", "Delivery_Start_Date", "Allowed_Grades", "Phase_Status", "Manual_Override", "Academic_Year", "Term", "Carry_Opened"] },
    { name: S.RES_HEADER, color: "#6d28d9", headers: ["Res_ID", "Phase_ID", "Emp_ID", "Created_At", "Last_Modified_At", "Payment_Method_Selected", "Down_Payment_Type", "Down_Payment_Input", "Calculated_Down_Payment", "Installment_Count", "Installment_Value", "Total_Cover_Value", "Total_Emp_Value", "Res_Status", "Invoice_Adjustment", "Adjustment_Reason", "Created_By", "Cancel_Request", "Feedback", "Payment_Channel", "Last_Op_ID"] },
    { name: S.RES_ITEMS, color: "#7e22ce", headers: ["Res_Item_ID", "Res_ID", "Phase_ID", "Emp_ID", "Book_ID", "Priority_Timestamp", "Requested_Qty", "Allocated_Qty", "Delivered_Qty", "Returned_Qty", "Net_Billable_Qty", "Unit_Cover_Price", "Unit_Emp_Price", "Total_Emp_Line_Amount", "Allocation_Status", "Unallocated_Reason", "Is_Manual_Exception", "Exception_By", "Exception_Reason", "Tranche_No", "Carried_From_Item_ID", "Beneficiary", "Waitlist_Choice", "Return_Request", "Delivered_At", "Academic_Year", "Term", "Track", "Price_ID"] },
    { name: S.RES_AUDIT, color: "#9333ea", headers: ["Log_ID", "Res_ID", "Emp_ID", "Book_ID", "Action_Type", "Old_Qty", "New_Qty", "Priority_Timestamp_Applied", "Action_Timestamp", "Rule_Applied"] },
    { name: S.PO_SNAPSHOT, color: "#b45309", headers: ["PO_ID", "Phase_ID", "Supplier_ID", "Book_ID", "Total_Requested_Qty", "Carryover_Stock_Qty", "Net_Order_To_Supplier_Qty", "Frozen_At", "Frozen_By", "Pending_From_Previous_Qty", "Received_Qty_To_Date", "Outstanding_Qty", "Line_Status"] },
    { name: S.SUP_INV_HEADER, color: "#c2410c", headers: ["Sup_Inv_ID", "Internal_Ref_No", "Supplier_Invoice_No", "Supplier_ID", "Phase_ID", "Invoice_Date", "Gross_Total_Cover", "Total_After_Item_Discount", "Volume_Discount_Pct", "Volume_Discount_Amount", "Net_Payable_Amount", "Status", "Approved_By", "Approved_At", "Supplier_Stated_Net", "Variance_Amount", "Damaged_Claim_Amount"] },
    { name: S.SUP_INV_ITEMS, color: "#ea580c", headers: ["Sup_Inv_Item_ID", "Sup_Inv_ID", "Book_ID", "Ordered_Qty", "Received_Qty", "Variance_Qty", "Cover_Price_Invoiced", "Item_Discount_Pct_Invoiced", "Unit_Price_After_First_Disc", "Allocated_Volume_Disc_Per_Unit", "Actual_Unit_Net_Cost", "Total_Line_Net_Cost", "Matching_Flag", "Admin_Decision_Notes", "Damaged_Qty", "Price_Mismatch"] },
    { name: S.INVENTORY, color: "#15803d", headers: ["Trans_ID", "Trans_Timestamp", "Phase_ID", "Book_ID", "Batch_Ref_ID", "Movement_Type", "Qty_Change", "Unit_Actual_Cost", "Reference_Doc_ID", "Recorded_By", "Notes"] },
    { name: S.DELIVERY_RETURNS, color: "#16a34a", headers: ["Doc_ID", "Doc_Type", "Phase_ID", "Party_ID", "Trans_Date", "Book_ID", "Qty", "Unit_Price_Applied", "Total_Amount_Impact", "Return_Reason", "Handled_By", "Printed_Receipt_No", "Received_By", "Res_Item_ID"] },
    { name: S.EMP_INVOICES, color: "#0f766e", headers: ["Emp_Inv_ID", "Phase_ID", "Emp_ID", "Res_ID", "Issue_Date", "Total_Allocated_Amount", "Total_Delivered_Amount", "Total_Returns_Credit", "Net_Final_Invoice_Amount", "Down_Payment_Required", "Installments_Count", "Total_Paid_Amount", "Remaining_Balance", "Payment_Plan_Type", "Invoice_Status", "Total_Cover_Amount", "Total_Savings", "Plan_Base_Date", "Credit_Balance", "Plan_Due_Dates", "Plan_Merged_With", "Plan_Schedule", "Plan_Exception", "Plan_Anchor"] },
    { name: S.INSTALLMENTS, color: "#0d9488", headers: ["Inst_ID", "Emp_Inv_ID", "Emp_ID", "Installment_No", "Due_Date", "Scheduled_Amount", "Paid_Amount", "Remaining_Inst_Amount", "Status", "Admin_Custom_Notes", "Due_Label"] },
    { name: S.EMP_PAYMENTS, color: "#059669", headers: ["Payment_ID", "Receipt_No", "Emp_ID", "Emp_Inv_ID", "Payment_Date", "Amount", "Payment_Method", "Transaction_Ref", "Collected_By", "Is_Voided", "Void_Reason", "Voided_By", "Payment_Type", "Idem_Key", "Group_No"] },
    { name: S.SUP_LEDGER, color: "#be123c", headers: ["Sup_Trans_ID", "Supplier_ID", "Phase_ID", "Trans_Date", "Trans_Type", "Reference_ID", "Debit_Amount", "Credit_Amount", "Payment_Channel", "Document_Ref", "Recorded_By", "Notes"] },
    { name: S.EXPENSES, color: "#9f1239", headers: ["Expense_ID", "Expense_Date", "Phase_ID", "Expense_Category", "Amount", "Beneficiary_Name", "Allocation_Method", "Receipt_Doc_No", "Recorded_By", "Notes"] },
    { name: S.AUDIT_TRAIL, color: "#475569", headers: ["Audit_ID", "Timestamp", "User_ID", "User_Role", "Module_Name", "Action_Performed", "Record_Primary_Key", "Before_State_JSON", "After_State_JSON"] },
    { name: S.COUNTERS, color: "#64748b", headers: ["Counter_Key", "Prefix", "Last_Value", "Updated_At"] },
    { name: S.CASH_CLOSINGS, color: "#0e7490", headers: ["Closing_ID", "Closing_Date", "Payment_Method", "System_Amount", "Counted_Amount", "Difference", "Receipts_Count", "Closed_By", "Closed_At", "Notes"] },
    { name: S.PRICE_LISTS, color: "#1d4ed8", headers: ["Price_List_ID", "Academic_Year", "Term", "Title", "Status", "Notes", "Copied_From_ID", "Created_At", "Created_By", "Approved_At", "Approved_By", "Archived_At", "Archived_By", "Version"] },
    { name: S.PRICE_ITEMS, color: "#2563eb", headers: ["Price_ID", "Price_List_ID", "Book_ID", "Academic_Year", "Term", "Stage", "Grade", "Track", "Cover_Price", "Supplier_Discount_Pct", "Standard_Net_Cost", "Emp_Discount_Pct", "Emp_Selling_Price", "Status", "Version", "Previous_Price_ID", "Change_Reason", "Created_At", "Created_By", "Approved_At", "Approved_By"] },
    { name: S.TRACK_CURRICULUM, color: "#0284c7", headers: ["Curr_ID", "Academic_Year", "Term", "Stage", "Grade", "Track_ID", "Track_Name", "Book_ID", "Is_Shared", "Is_Active", "Notes", "Updated_At", "Updated_By"] },
    { name: S.EMP_CHANGE_REQUESTS, color: "#7c3aed", headers: ["Req_ID", "Emp_ID", "Emp_Name", "Changes_JSON", "Reason", "Status", "Created_At", "Reviewed_At", "Reviewed_By", "Review_Note"] }
  ];
}

/** الجداول في Postgres (schema books) — لا يوجد تأسيس هنا */
function ensureDatabaseInitialized_() {}

// ============================================================================
// القسم 3: المحرك المالي
// ============================================================================

const FinancialEngine = {
  /** سعر الموظف: جبر لأعلى رقم صحيح (110.15 → 111 | 110.00 → 110) */
  roundUpEmployeePrice: function(rawPrice) {
    const num = Number(rawPrice);
    if (isNaN(num) || num <= 0) return 0;
    return Math.ceil(Math.round(num * 10000) / 10000);
  },

  /** تقريب محاسبي لأقرب قرش */
  roundCurrency: function(val) {
    const num = Number(val);
    if (isNaN(num)) return 0;
    return Math.round((num + (num >= 0 ? Number.EPSILON : -Number.EPSILON)) * 100) / 100;
  },

  /**
   * هيكل تكلفة وسعر الكتاب الفردي:
   * تكلفة الكتاب الفردي = الغلاف × (1 − خصم الصنف) فقط (بدون خصم كمية على الكتاب الفردي)
   * خصم الكمية (3% افتراضياً وقابل للتعديل) يُحتسب على إجمالي فاتورة التوريد ككل وليس على كل كتاب بمفرده
   * سعر الموظف = ⌈ الغلاف × (1 − خصم الموظف) ⌉
   */
  calculateBookPricing: function(coverPrice, supplierDiscPct, _volumeDiscPct, empDiscPct) {
    const cover = Util.num(coverPrice);
    const supDisc = Util.num(supplierDiscPct) / 100;
    const empDisc = Util.num(empDiscPct) / 100;
    const initialPurchasePrice = this.roundCurrency(cover * (1 - supDisc));
    const standardNetCost = initialPurchasePrice;
    const empSellingPrice = this.roundUpEmployeePrice(cover * (1 - empDisc));
    return {
      coverPrice: this.roundCurrency(cover),
      supplierDiscountPct: Util.num(supplierDiscPct),
      initialPurchasePrice: initialPurchasePrice,
      volumeDiscountSharePct: 0,
      volumeDiscountPerUnit: 0,
      standardNetCost: standardNetCost,
      empDiscountPct: Util.num(empDiscPct),
      empSellingPrice: empSellingPrice,
      unitSurplusMargin: this.roundCurrency(empSellingPrice - standardNetCost)
    };
  },

  /** التقسيط دفعتان بلا مقدم؛ الزيادة عن ذلك استثناء من مدير المنظومة فقط */
  PLAN_PARTS: 2,
  PLAN_MAX_MONTHS: 12,
  /** نوع خطة التقسيط: EQUAL أقساط متساوية · FIRST_FIXED قسط أول بمبلغ محدد والباقي بعده. القيم القديمة (مقدم نسبة/مبلغ) تُعامل كأقساط متساوية */
  planType: function(type) { return type === "FIRST_FIXED" ? "FIRST_FIXED" : "EQUAL"; },

  /** مواعيد بالشهر (بلا يوم محدد): العضو يدفع في أي يوم من الشهر، فالاستحقاق يُحفظ آخر يوم فيه — بدءاً من الشهر التالي لـ baseDate (from = 0: من شهر baseDate نفسه) */
  monthlyDates: function(baseDate, count, from) {
    const first = from === undefined ? 1 : from;
    const base = Util.parseDate(baseDate) || new Date(), out = [];
    for (let i = first; i < first + count; i++) out.push(Utilities.formatDate(new Date(base.getFullYear(), base.getMonth() + i + 1, 0), Util.tz(), "yyyy-MM-dd"));
    return out;
  },

  /** الدفع مرة واحدة: كامل القيمة عند الاستلام */
  cashPlan: function(totalAmount, baseDate) {
    const total = this.roundCurrency(Math.max(0, Util.num(totalAmount)));
    return {
      totalInvoiceAmount: total, planType: "CASH", downPaymentAmount: total, remainingToInstall: 0, installmentCount: 0, averageInstallmentValue: 0,
      schedule: total > 0 ? [{ installmentNo: 0, label: "السداد الكامل (عند الاستلام)", dueDate: Utilities.formatDate(Util.parseDate(baseDate) || new Date(), Util.tz(), "yyyy-MM-dd"), amount: total }] : []
    };
  },

  /**
   * خطة التقسيط بلا مقدم على مواعيد محددة (dates).
   * FIRST_FIXED: القسط الأول = المبلغ المحدد (بحد أقصى الإجمالي) والباقي على ما بعده. القسط الأخير يحمل فرق التقريب.
   */
  installmentPlan: function(totalAmount, planType, firstAmount, dates) {
    const total = this.roundCurrency(Math.max(0, Util.num(totalAmount))), type = this.planType(planType), k = Math.max(1, dates.length);
    const amounts = [];
    let left = total;
    if (type === "FIRST_FIXED" && k > 1) { const f = this.roundCurrency(Math.min(total, Math.max(0, Util.num(firstAmount)))); amounts.push(f); left = this.roundCurrency(total - f); }
    const n = k - amounts.length, each = Math.floor(left / n);
    for (let i = 1; i <= n; i++) { const a = i === n ? left : each; amounts.push(a); left = this.roundCurrency(left - a); }
    return {
      totalInvoiceAmount: total, planType: type, downPaymentAmount: 0, remainingToInstall: total, installmentCount: k,
      averageInstallmentValue: Math.ceil(total / k),
      schedule: dates.map((d, i) => ({ installmentNo: i + 1, label: "القسط رقم (" + (i + 1) + ")", dueDate: d, amount: amounts[i] })).filter(x => x.amount > 0)
    };
  },

  /** جدول استثنائي محفوظ [{d,a,p}] يُضبط على صافي الفاتورة الحالي: الزيادة على آخر قسط، والنقص يُخصم من الآخر */
  fitSchedule: function(rows, totalAmount) {
    const total = this.roundCurrency(Math.max(0, Util.num(totalAmount)));
    const list = rows.map(r => ({ d: Util.str(r.d), a: this.roundCurrency(r.a), p: r.p ? 1 : 0 }));
    let diff = this.roundCurrency(total - list.reduce((s, r) => s + r.a, 0));
    if (diff > 0 && list.length) list[list.length - 1].a = this.roundCurrency(list[list.length - 1].a + diff);
    for (let i = list.length - 1; diff < 0 && i >= 0; i--) { const cut = Math.min(list[i].a, -diff); list[i].a = this.roundCurrency(list[i].a - cut); diff = this.roundCurrency(diff + cut); }
    let no = 0;
    const schedule = list.map(r => { if (!r.p) no++; return { installmentNo: r.p ? 0 : no, label: r.p ? "المسدد قبل إعادة الجدولة" : "القسط رقم (" + no + ")", dueDate: r.d, amount: r.a }; }).filter(r => r.amount > 0);
    return { totalInvoiceAmount: total, planType: "CUSTOM", downPaymentAmount: 0, remainingToInstall: total, installmentCount: no, averageInstallmentValue: no ? Math.ceil(total / no) : 0, schedule: schedule };
  }
};

// ============================================================================
// القسم 4: طبقة الوصول للبيانات مع ذاكرة مؤقتة لكل تنفيذ
// ============================================================================

// طبقة البيانات: تُستبدل دوالها كلها في engine.js بطبقة Postgres (books.records) داخل transaction
const DB_Engine = {
  clearCache: function() {},
  getAllRecords: function(sheetName) { throw new Error("DB_Engine غير مهيأ"); },
  insertRecordsBatch: function(sheetName, objectsArray) { throw new Error("DB_Engine غير مهيأ"); },
  updateRecordByPK: function(sheetName, pkField, pkValue, updatedFieldsObj) { throw new Error("DB_Engine غير مهيأ"); },
  overwriteTableData: function(sheetName, objectsArray) { throw new Error("DB_Engine غير مهيأ"); },
  executeWithLock: function(callbackFn) { return callbackFn(); },

  logAudit: function(userId, userRole, moduleName, action, recordPK, beforeObj, afterObj) {
    try {
      const strip = o => { if (!o) return ""; const c = Object.assign({}, o); delete c._rowIndex; delete c.Password_Hash; delete c.Password_Salt; return JSON.stringify(c).slice(0, 45000); };
      this.insertRecordsBatch(SYSTEM_CONFIG.SHEETS.AUDIT_TRAIL, [{
        Audit_ID: "AUD-" + new Date().getTime() + "-" + Math.floor(Math.random() * 1000),
        Timestamp: Util.now(),
        User_ID: String(userId || "SYSTEM"),
        User_Role: String(userRole || "SYSTEM"),
        Module_Name: moduleName,
        Action_Performed: action,
        Record_Primary_Key: String(recordPK),
        Before_State_JSON: strip(beforeObj),
        After_State_JSON: strip(afterObj)
      }]);
    } catch (err) {
      console.error("Audit Logging Failed:", err);
    }
  }
};

/** إعدادات المنظومة كقاموس مع تحويل الأنواع */
function getSettings_() {
  const out = {};
  DB_Engine.getAllRecords(SYSTEM_CONFIG.SHEETS.SETTINGS).forEach(r => {
    const t = String(r.Data_Type).toUpperCase();
    let v = r.Setting_Value;
    if (t === "NUMBER") v = Util.num(v);
    else if (t === "BOOLEAN") v = Util.bool(v);
    else v = String(v);
    out[r.Setting_Key] = v;
  });
  return out;
}

/**
 * ترقيم تسلسلي بلا فجوات لكل نوع مستند (إيصال، إذن تسليم، مرتجع...).
 * يُستدعى داخل القفل فقط.
 */
const Counter = {
  next: function(key, prefix) {
    const S = SYSTEM_CONFIG.SHEETS;
    const rows = DB_Engine.getAllRecords(S.COUNTERS);
    const row = rows.find(r => r.Counter_Key === key);
    const yr = Util.now("yyyy");
    let n;
    if (row) {
      n = Util.num(row.Last_Value) + 1;
      DB_Engine.updateRecordByPK(S.COUNTERS, "Counter_Key", key, { Last_Value: n, Updated_At: Util.now() });
    } else {
      n = 1;
      DB_Engine.insertRecordsBatch(S.COUNTERS, [{ Counter_Key: key, Prefix: prefix, Last_Value: n, Updated_At: Util.now() }]);
    }
    return prefix + "-" + yr + "-" + ("00000" + n).slice(-5);
  }
};

// ============================================================================
// القسم 5: المصادقة والصلاحيات
// ============================================================================

const AuthEngine = {
  sha256Hex_: function(str) {
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(str), Utilities.Charset.UTF_8);
    return bytes.map(b => ("0" + ((b + 256) % 256).toString(16)).slice(-2)).join("");
  },
  hashPassword: function(password, salt, rounds) {
    const r = rounds || 2000;
    let h = this.sha256Hex_(String(salt) + ":" + String(password));
    for (let i = 1; i < r; i++) h = this.sha256Hex_(h + ":" + String(salt));
    return "v2$" + r + "$" + h;
  },
  verifyPassword_: function(password, salt, stored) {
    const st = Util.str(stored);
    if (!salt) return st === String(password);
    if (st.indexOf("v2$") === 0) {
      const m = st.match(/^v2\$(\d+)\$/);
      return this.hashPassword(password, salt, m ? parseInt(m[1], 10) : 2000) === st;
    }
    return this.sha256Hex_(String(salt) + String(password)) === st;
  },

  newSalt: function() { return Utilities.getUuid().replace(/-/g, "").slice(0, 16); },

  normalizeMobile: function(mobileStr) {
    const arabic = "٠١٢٣٤٥٦٧٨٩";
    let s = String(mobileStr || "").replace(/[٠-٩]/g, d => String(arabic.indexOf(d)));
    let digits = s.replace(/\D/g, "");
    if (digits.startsWith("0020")) digits = digits.substring(2);
    if (digits.startsWith("20") && digits.length === 12) digits = "0" + digits.substring(2);
    else if (digits.length === 10 && digits.startsWith("1")) digits = "0" + digits;
    return digits;
  },

  throttleKey_: function(kind, id) { return "LOGINFAIL_" + kind + "_" + String(id).toLowerCase(); },

  checkThrottle_: function(kind, id) {
    const c = CacheService.getScriptCache().get(this.throttleKey_(kind, id));
    if (c && Number(c) >= SYSTEM_CONFIG.LOGIN_MAX_FAILS) {
      throw new Error("تم إيقاف الدخول مؤقتاً بسبب تكرار المحاولات الخاطئة. حاول بعد 15 دقيقة.");
    }
  },

  registerFail_: function(kind, id) {
    const cache = CacheService.getScriptCache();
    const k = this.throttleKey_(kind, id);
    const c = Number(cache.get(k) || 0) + 1;
    cache.put(k, String(c), SYSTEM_CONFIG.LOGIN_LOCK_SEC);
  },

  clearFails_: function(kind, id) { CacheService.getScriptCache().remove(this.throttleKey_(kind, id)); },

  /** دخول الموظف: الرقم الوظيفي + آخر 4 أرقام من الرقم القومي + الموبايل */
  /** تصنيف العضو تلقائياً حسب بيانات MyNekaba أو رقم العضوية: emp | retiree | outsource | guest | deceased */
  employeeCategory_: function(emp) {
    const id = Util.str(emp && emp.Emp_ID);
    const jt = normArText(emp && emp.Job_Title);
    const ms = normArText(emp && emp.Member_State);
    const es = normArText(emp && emp.Employment_Status);
    if (ms === "وفاه" || ms.indexOf("وفا") !== -1 || es === "وفاه" || es.indexOf("وفا") !== -1) return "deceased";
    if (/^6\d{6}$/.test(id) || jt === normArText("شركات التعهيد")) return "outsource";
    if (/^7\d{6}$/.test(id) || jt === normArText("زائر")) return "guest";
    if (/^8\d{6}$/.test(id)
      || jt === "معاش" || jt.indexOf("معاش") !== -1
      || ms === "معاش" || ms.indexOf("معاش") !== -1
      || ms === "استقاله" || ms.indexOf("استقال") !== -1 || ms.indexOf("مستقيل") !== -1
      || es === "معاش" || es.indexOf("معاش") !== -1
      || es === "استقاله" || es.indexOf("استقال") !== -1 || es.indexOf("مستقيل") !== -1) return "retiree";
    return "emp";
  },

  /** هل الحساب موقوف إدارياً؟ يسمح بـ (ساري / نشط / معاش / استقالة / فارغ) ويمنع (موقوف / محظور / ملغي / مغلق / مفصول) */
  isEmployeeBlocked_: function(emp) {
    const es = normArText(emp && emp.Employment_Status);
    const ms = normArText(emp && emp.Member_State);
    if (ms.indexOf("موقوف") !== -1 || ms.indexOf("محظور") !== -1) return true;
    if (!es || es === "ساري" || es === "سارى" || es === "نشط" || es.indexOf("معاش") !== -1 || es.indexOf("استقال") !== -1 || es.indexOf("مستقيل") !== -1) return false;
    return true;
  },

  authenticateEmployee: function(empIdInput, natIdLast4Input, mobileInput, categoryInput) {
    const toEn = s => Util.str(s).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
    const empId = toEn(empIdInput);
    const nat4 = toEn(natIdLast4Input).replace(/\D/g, "");
    const mobile = this.normalizeMobile(mobileInput);
    if (!empId || nat4.length !== 4 || !mobile) {
      return { success: false, field: !empId ? "empId" : nat4.length !== 4 ? "nat4" : "mobile", message: "أدخل الرقم الوظيفي، وآخر 4 أرقام من الرقم القومي، ورقم الموبايل بشكل صحيح." };
    }
    this.checkThrottle_("EMP", empId);
    const emp = DB_Engine.getAllRecords(SYSTEM_CONFIG.SHEETS.EMPLOYEES).find(e => toEn(e.Emp_ID) === empId);
    const empNat4 = toEn(Util.str(emp && emp.National_ID_Last4) || Util.str(emp && emp.National_ID).slice(-4)).replace(/\D/g, "");
    const mobMatch = emp && (this.normalizeMobile(emp.Mobile) === mobile || (Util.str(emp.Mobile2) && this.normalizeMobile(emp.Mobile2) === mobile));
    const natMatch = empNat4.length > 0 && empNat4.padStart(4, "0") === nat4.padStart(4, "0");
    if (!emp || !natMatch || !mobMatch) {
      this.registerFail_("EMP", empId);
      // تحديد الخانة الغلط بالضبط (المحاولات محدودة بالقفل المؤقت فلا يُستغل للتخمين)
      const fields = !emp ? ["empId"] : !empNat4.length ? ["record"] : [].concat(natMatch ? [] : ["nat4"], mobMatch ? [] : ["mobile"]);
      const M = {
        empId: "الرقم المكتوب غير مسجّل في المنظومة — البيانات غير مطابقة للسجلات.",
        record: "بيانات حسابك عند النقابة غير مكتملة (الرقم القومي غير مسجّل) — البيانات غير مطابقة للسجلات.",
        nat4: "آخر 4 أرقام من الرقم القومي غير مطابقة للمسجّل على هذا الحساب.",
        mobile: "رقم الموبايل غير مسجّل على هذا الحساب — البيانات غير مطابقة للسجلات.",
        both: "آخر 4 أرقام من الرقم القومي ورقم الموبايل غير مطابقة للمسجّل على هذا الحساب."
      };
      return { success: false, badCreds: true, field: fields[0], fields: fields, message: M[fields.length > 1 ? "both" : fields[0]] };
    }
    if (this.isEmployeeBlocked_(emp)) {
      return { success: false, field: "blocked", message: "هذا الحساب موقوف. يرجى مراجعة إدارة المبادرة." };
    }
    const actualCat = this.employeeCategory_(emp);
    if (actualCat === "deceased") {
      return { success: false, field: "blocked", message: "هذا الحساب غير متاح للدخول." };
    }
    const reqCat = Util.str(categoryInput);
    if (reqCat && reqCat !== actualCat) {
      const CAT_LABEL = { emp: "المصرية للاتصالات", retiree: "معاش / استقالة", outsource: "شركات التعهيد", guest: "زائر" };
      return {
        success: false,
        wrongCategory: actualCat,
        message: "هذا الحساب تابع لفئة «" + (CAT_LABEL[actualCat] || actualCat) + "» وليس «" + (CAT_LABEL[reqCat] || reqCat) + "». يرجى الدخول من البوابة الصحيحة."
      };
    }
    this.clearFails_("EMP", empId);
    const nat4s = Util.str(emp.National_ID_Last4).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).padStart(4, "0");
    const gDigit = /^\d{4}$/.test(nat4s) ? parseInt(nat4s.charAt(2), 10) : NaN;
    const gender = isNaN(gDigit) ? "" : (gDigit % 2 === 0 ? "F" : "M");
    const user = {
      userType: "EMPLOYEE", empId: empId, fullName: emp.Full_Name, department: emp.Department,
      jobTitle: emp.Job_Title, mobile: this.normalizeMobile(emp.Mobile),
      category: actualCat, memberState: Util.str(emp.Member_State), gender: gender,
      installmentAllowed: emp.Installment_Allowed === "" ? true : Util.bool(emp.Installment_Allowed),
      maxCreditLimit: Util.num(emp.Max_Credit_Limit), role: "Employee"
    };
    return { success: true, sessionToken: this.createSessionToken_(user), user: user };
  },

  /** دخول المسؤولين بكلمة مرور مشفرة (SHA-256 + Salt) */
  authenticateAdmin: function(usernameInput, passwordInput) {
    const uname = Util.str(usernameInput).toLowerCase();
    const pass = String(passwordInput || "");
    if (!uname || !pass) return { success: false, message: "أدخل اسم المستخدم وكلمة المرور." };
    this.checkThrottle_("ADM", uname);
    const S = SYSTEM_CONFIG.SHEETS;
    const u = DB_Engine.getAllRecords(S.USERS).find(x => Util.str(x.Username).toLowerCase() === uname);
    let ok = false;
    if (u && Util.bool(u.Is_Active)) {
      ok = this.verifyPassword_(pass, u.Password_Salt, u.Password_Hash);
    }
    if (!ok) {
      this.registerFail_("ADM", uname);
      return { success: false, message: "اسم المستخدم أو كلمة المرور غير صحيحة، أو الحساب غير نشط." };
    }
    this.clearFails_("ADM", uname);
    const upd = { Last_Login: Util.now() };
    if (!u.Password_Salt || Util.str(u.Password_Hash).indexOf("v2$") !== 0) { // ترقية تلقائية للتشفير الأقوى
      const salt = u.Password_Salt || this.newSalt();
      upd.Password_Salt = salt;
      upd.Password_Hash = this.hashPassword(pass, salt);
      if (!u.Password_Salt) upd.Must_Change_Password = true;
    }
    DB_Engine.updateRecordByPK(S.USERS, "User_ID", u.User_ID, upd);
    const payload = {
      userType: "ADMIN", userId: u.User_ID, empId: Util.str(u.Emp_ID), username: u.Username,
      fullName: u.Full_Name, role: u.Role,
      mustChangePassword: Util.bool(upd.Must_Change_Password !== undefined ? upd.Must_Change_Password : u.Must_Change_Password)
    };
    return { success: true, sessionToken: this.createSessionToken_(payload), user: payload };
  },

  changePassword: function(session, oldPass, newPass) {
    Util.require(session.userType === "ADMIN", "تغيير كلمة المرور متاح لحسابات الإدارة فقط.");
    Util.require(String(newPass || "").length >= 8, "كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف.");
    const S = SYSTEM_CONFIG.SHEETS;
    const u = DB_Engine.getAllRecords(S.USERS).find(x => x.User_ID === session.userId);
    Util.require(u, "المستخدم غير موجود.");
    const okOld = this.verifyPassword_(String(oldPass || ""), u.Password_Salt, u.Password_Hash);
    Util.require(okOld, "كلمة المرور الحالية غير صحيحة.");
    const salt = this.newSalt();
    DB_Engine.updateRecordByPK(S.USERS, "User_ID", u.User_ID, { Password_Salt: salt, Password_Hash: this.hashPassword(newPass, salt), Must_Change_Password: false });
    DB_Engine.logAudit(session.userId, session.role, "Auth", "CHANGE_PASSWORD", u.User_ID, null, null);
    return { success: true, message: "تم تغيير كلمة المرور بنجاح." };
  },

  createSessionToken_: function(payload) {
    const token = "TKN_" + Utilities.getUuid().replace(/-/g, "");
    CacheService.getScriptCache().put(token, JSON.stringify(payload), SYSTEM_CONFIG.SESSION_TTL_SEC);
    return token;
  },

  destroySession: function(token) { if (token) CacheService.getScriptCache().remove(token); },

  verifySession: function(token, allowedRoles) {
    if (!token) throw new Error("جلسة العمل منتهية، يرجى إعادة تسجيل الدخول.");
    const raw = CacheService.getScriptCache().get(token);
    if (!raw) throw new Error("انتهت صلاحية الجلسة، يرجى تسجيل الدخول مرة أخرى.");
    const session = JSON.parse(raw);
    if (allowedRoles && allowedRoles.length && session.role !== "Admin" && allowedRoles.indexOf(session.role) === -1) {
      throw new Error("ليس لديك صلاحية لهذه العملية. الدور المطلوب: " + allowedRoles.join(" أو "));
    }
    return session;
  }
};

// ============================================================================
// القسم 6: البيانات الأولية (تُزرع مرة واحدة إذا كانت الجداول فارغة)
// ============================================================================

function seedInitialData_() {
  const S = SYSTEM_CONFIG.SHEETS;
  const nowStr = Util.now();

  if (DB_Engine.getAllRecords(S.SETTINGS).length === 0) {
    const st = (k, v, t, d) => ({ Setting_Key: k, Setting_Value: v, Data_Type: t, Description: d, Updated_At: nowStr, Updated_By: "SYSTEM" });
    DB_Engine.insertRecordsBatch(S.SETTINGS, [
      st("INITIATIVE_TITLE", "مبادرة الكتب الخارجية المدرسية للعاملين", "STRING", "اسم المبادرة في الفواتير والتقارير"),
      st("UNIFIED_EMP_DISCOUNT_PCT", 16, "NUMBER", "نسبة الخصم الموحدة للموظف على جميع الكتب (%)"),
      st("DEFAULT_INSTALLMENT_COUNT", 2, "NUMBER", "عدد أقساط التقسيط (دفعتان بلا مقدم)"),
      st("MAX_INSTALLMENT_COUNT", 2, "NUMBER", "عدد دفعات التقسيط للموظف (الزيادة استثناء من المدير)"),
      st("MIN_DOWN_PAYMENT_PCT", 0, "NUMBER", "غير مستخدم — التقسيط بلا مقدم"),
      st("MAX_QTY_PER_BOOK", 3, "NUMBER", "أقصى عدد نسخ من الكتاب الواحد للموظف في المرحلة"),
      st("ORG_NAME", "النقابة العامة بالدقهلية", "STRING", "اسم الجهة في الشاشات والمستندات"),
      st("PLATFORM_NAME", "منصة حجز الكتب المخفضة", "STRING", "اسم المنصة"),
      st("CREDIT_LINE", "إعداد وتنفيذ الأستاذ محمود العراقي", "STRING", "سطر الإعداد والتنفيذ"),
      st("CONTACT_PHONE", "01550100025", "STRING", "هاتف التواصل مع المسؤول (اتصال)"),
      st("CONTACT_WHATSAPP", "01550100025", "STRING", "رقم واتساب المسؤول"),
      st("CONTACT_EMAIL", "", "STRING", "البريد الإلكتروني للمسؤول"),
      st("ALLOW_RELATIVE_BOOKING", true, "BOOLEAN", "السماح للعضو بالحجز لأقاربه (تُحسب على العضو نفسه)"),
      st("MAX_RELATIVES", 5, "NUMBER", "أقصى عدد أقارب يحجز لهم العضو في المرحلة"),
      st("DEFAULT_CREDIT_LIMIT", 15000, "NUMBER", "الحد الائتماني الافتراضي للموظف (ج.م) إذا لم يُحدَّد له حد"),
      st("REQUIRE_DOWN_PAYMENT_BEFORE_DELIVERY", true, "BOOLEAN", "منع التسليم قبل سداد كامل القيمة لمن اختار الكاش (التقسيط بلا مقدم)"),
      st("BLOCK_DELIVERY_IF_OVERDUE", true, "BOOLEAN", "منع التسليم لمن عليه أقساط متأخرة من مراحل سابقة"),
      st("EMP_RETURN_WINDOW_DAYS", 7, "NUMBER", "مدة قبول مرتجع الموظف بعد الاستلام (يوم)"),
      st("PICKUP_SCHEDULE", "", "STRING", "مواعيد الاستلام (JSON: المكان والأيام وجهات العمل لكل موعد)"),
      st("CASH_ACCOUNT_HOLDER", "محمود العراقي", "STRING", "اسم صاحب المحفظة وحساب إنستاباي"),
      st("PAY_INSTAPAY", "", "STRING", "عنوان/رقم إنستاباي لتحويل الأقساط (يظهر للموظف في «ادفع الآن»)"),
      st("PAY_WALLET", "", "STRING", "رقم المحفظة الإلكترونية لتحويل الأقساط"),
      st("GRADE_TRACKS", "{\"2 ثانوي\":[\"علمي\",\"أدبي\",\"بكالوريا - طب وعلوم الحياة\",\"بكالوريا - هندسة وعلوم الحاسب\",\"بكالوريا - أعمال\",\"بكالوريا - آداب وفنون\"],\"3 ثانوي\":[\"علمي علوم\",\"علمي رياضة\",\"أدبي\",\"بكالوريا - طب وعلوم الحياة\",\"بكالوريا - هندسة وعلوم الحاسب\",\"بكالوريا - أعمال\",\"بكالوريا - آداب وفنون\"]}", "JSON", "شُعب كل صف (علمي/أدبي/بكالوريا…) — قابلة للتعديل"),
      st("PAY_INSTAPAY_LINK", "", "STRING", "رابط الدفع من تطبيق إنستاباي (ipn.eg) يفتح التطبيق مباشرة"),
      st("DEFICIT_BEARER", "أمين الصندوق", "STRING", "الجهة التي تتحمل العجز ويؤول إليها الفائض"),
      st("ROUNDING_POLICY", "CEIL_INTEGER", "STRING", "جبر سعر الموظف لأقرب رقم صحيح أعلى"),
      st("BOOK_PUBLISHERS", POPULAR_PUBLISHERS.join("،"), "STRING", "قائمة الناشرين في نموذج الكتاب (مفصولة بفاصلة)"),
      st("BOOK_SUBJECTS", POPULAR_SUBJECTS.join("،"), "STRING", "قائمة المواد في نموذج الكتاب (مفصولة بفاصلة)"),
      st("BOOK_PARTS", "شرح،أسئلة،تدريبات،بلاس،جرامر،مستوى رفيع،أوليف", "STRING", "أجزاء الكتاب: شرح، أسئلة، تدريبات... (مفصولة بفاصلة)")
    ]);
  }

  if (DB_Engine.getAllRecords(S.USERS).length === 0) {
    const mk = (id, empId, uname, pass, name, role) => {
      const salt = AuthEngine.newSalt();
      return { User_ID: id, Emp_ID: empId, Username: uname, Password_Hash: AuthEngine.hashPassword(pass, salt), Password_Salt: salt, Full_Name: name, Role: role, Is_Active: true, Last_Login: "", Must_Change_Password: true };
    };
    DB_Engine.insertRecordsBatch(S.USERS, [
      mk("USR-01", "", "admin", "Admin@2026", "مدير المنظومة", "Admin"),
      mk("USR-02", "", "coord", "Coord@2026", "مسؤول المبادرة والحجوزات", "Coordinator"),
      mk("USR-03", "", "finance", "Finance@2026", "أمين الصندوق", "Finance"),
      mk("USR-04", "", "store", "Store@2026", "أمين المخزن والتسليم", "Warehouse")
    ]);
  }

  if (DB_Engine.getAllRecords(S.EMPLOYEES).length === 0) {
    const e = (id, n, nat, mob, dep, job, lim) => ({ Emp_ID: id, Full_Name: n, National_ID_Last4: nat, Mobile: mob, Department: dep, Job_Title: job, Employment_Status: "ساري", Installment_Allowed: true, Max_Credit_Limit: lim, Notes: "بيانات تجريبية", Updated_At: nowStr });
    DB_Engine.insertRecordsBatch(S.EMPLOYEES, [
      e("1001", "أحمد محمد عبد الرحمن", "4512", "01012345678", "تكنولوجيا المعلومات", "مهندس نظم", 10000),
      e("1002", "سارة محمود إبراهيم", "8834", "01122334455", "الموارد البشرية", "أخصائي أول", 10000),
      e("1003", "خالد حسن الشافعي", "0921", "01233445566", "الإدارة المالية", "محاسب", 12000)
    ]);
  }

  if (DB_Engine.getAllRecords(S.SUPPLIERS).length === 0) {
    DB_Engine.insertRecordsBatch(S.SUPPLIERS, [
      { Supplier_ID: "SUP-01", Supplier_Name: "مكتبة النور (تجريبي)", Contact_Person: "أ. محمود فوزي", Phone: "01099887766", Volume_Discount_Pct: 3, Return_Policy_Days: 30, Payment_Terms: "دفعات تحت الحساب والتصفية نهاية الموسم", Contract_Notes: "خصم كمية 3% على إجمالي الفاتورة بعد خصم الأصناف", Is_Active: true }
    ]);
  }

  if (DB_Engine.getAllRecords(S.BOOKS).length === 0) {
    const sample = [
      ["BK-101", "سلاح التلميذ - اللغة العربية", "المرحلة الابتدائية", "الصف الرابع الابتدائي", "اللغة العربية", "سلاح التلميذ", 135, 20],
      ["BK-102", "المعاصر - الرياضيات", "المرحلة الابتدائية", "الصف الرابع الابتدائي", "الرياضيات", "المعاصر", 165, 21],
      ["BK-201", "الامتحان - العلوم", "المرحلة الإعدادية", "الصف الثالث الإعدادي", "العلوم", "الامتحان", 150, 20],
      ["BK-202", "Bit by Bit - اللغة الإنجليزية", "المرحلة الإعدادية", "الصف الثالث الإعدادي", "اللغة الإنجليزية", "نيو جينيريشن", 140, 15],
      ["BK-301", "المعاصر - اللغة الإنجليزية", "المرحلة الثانوية", "الصف الثالث الثانوي", "اللغة الإنجليزية", "المعاصر", 250, 20],
      ["BK-302", "الامتحان - الفيزياء", "المرحلة الثانوية", "الصف الثالث الثانوي", "الفيزياء", "الامتحان", 280, 21]
    ];
    DB_Engine.insertRecordsBatch(S.BOOKS, sample.map(b => {
      const p = FinancialEngine.calculateBookPricing(b[6], b[7], 0, 18);
      return { Book_ID: b[0], Book_Name: b[1], Stage: b[2], Grade: b[3], Subject: b[4], Publisher: b[5], Supplier_ID: "SUP-01",
        Cover_Price: p.coverPrice, Supplier_Discount_Pct: p.supplierDiscountPct, Initial_Purchase_Price: p.initialPurchasePrice,
        Volume_Discount_Share_Pct: p.volumeDiscountSharePct, Standard_Net_Cost: p.standardNetCost, Emp_Discount_Pct: p.empDiscountPct,
        Emp_Selling_Price: p.empSellingPrice, Book_Status: "Available" };
    }));
  }

  if (DB_Engine.getAllRecords(S.PHASES).length === 0) {
    DB_Engine.insertRecordsBatch(S.PHASES, [{
      Phase_ID: "PH-01", Phase_Name: "المرحلة الأولى", Start_DateTime: "2026-11-01 08:00:00", End_DateTime: "2026-12-31 23:59:59",
      Order_Send_Date: "", Expected_Supply_Date: "", Delivery_Start_Date: "", Allowed_Grades: "ALL", Phase_Status: "Open", Manual_Override: false
    }]);
  }
}

/**
 * ============================================================================
 * منظومة إدارة مبادرة الكتب الخارجية المدرسية بالتخفيض والتقسيط
 * الملف 2 من 3: محركات العمليات — الحجز بشرائح وقت الحجز، الحصر وطلب التوريد،
 * فواتير المكتبة والجرد، التوزيع، التسليم والمرتجعات، التحصيل والأقساط،
 * حسابات المكتبة والمصروفات، الإقفال اليومي، والتصفية النهائية.
 * الإصدار 2.0
 * ============================================================================
 */

// ============================================================================
// القسم 1: نقطة الاتصال الموحدة مع الواجهة
// ============================================================================

const ADMIN_ROLES = ["Admin", "Coordinator", "Finance", "Warehouse"];

// الصلاحيات لكل عملية. "EMPLOYEE" = بوابة الموظف فقط.
const ACTION_ACL = {
  GET_EMPLOYEE_PORTAL_DATA: ["EMPLOYEE"],
  SAVE_MY_KIDS: ["EMPLOYEE", "Coordinator"],
  ADMIN_EMP_PORTAL: ["Coordinator"],
  WAITLIST_DECISION: ["EMPLOYEE", "Coordinator"],
  EMP_CANCEL_REQUEST: ["EMPLOYEE"],
  EMP_RETURN_REQUEST: ["EMPLOYEE"],
  EMP_FEEDBACK: ["EMPLOYEE"],
  SAVE_CART_DRAFT: ["EMPLOYEE"],
  SAVE_WISHLIST: ["EMPLOYEE"],
  BOOK_PICKUP_SLOT: ["EMPLOYEE"],
  TOGGLE_PARCEL_PACKED: ["Coordinator", "Warehouse"],
  SUBMIT_PAYMENT_CLAIM: ["EMPLOYEE"],
  REVIEW_PAYMENT_CLAIM: ["Finance"],
  ARCHIVE_PHASE: [],
  EXPORT_FULL_BACKUP: [],
  CREATE_SUPPLIER_LINK: ["Coordinator"],
  RESOLVE_RETURN_REQUEST: ["Coordinator", "Warehouse"],
  RESOLVE_CANCEL_REQUEST: ["Coordinator"],
  SUBMIT_OR_UPDATE_RESERVATION: ["EMPLOYEE", "Coordinator"],
  CHANGE_PASSWORD: ADMIN_ROLES,
  GET_ADMIN_DASHBOARD_DATA: ADMIN_ROLES,
  GET_SETTLEMENT_REPORT: ADMIN_ROLES,
  SAVE_SETTING: ["Admin"],
  SAVE_PO_TRACKING: ["Coordinator", "Warehouse", "Finance"],
  SAVE_SUPPLIER: ["Coordinator"],
  DELETE_SUPPLIER: ["Coordinator"],
  RESET_OPERATIONAL_DATA: ["Admin"],
  SAVE_BOOK: ["Coordinator"],
  DELETE_BOOK: ["Coordinator"],
  BULK_IMPORT_BOOKS: ["Coordinator"],
  BULK_PRICE_BOOKS: ["Coordinator"],
  RESET_TERM_PRICES: ["Coordinator", "Finance"],
  SET_PHASE_PRICE_VISIBILITY: ["Coordinator"],
  REVEAL_PHASE_PRICES: ["Coordinator", "Finance"],
  SET_BOOK_COVER: ["Coordinator"],
  SET_BOOK_TRACKS: ["Coordinator"],
  SET_PUBLISHER_LOGO: ["Coordinator"],
  GET_PRICING_DATA: ADMIN_ROLES,
  SAVE_PRICE_LIST: ["Coordinator", "Finance"],
  SAVE_PRICE_ITEMS: ["Coordinator", "Finance"],
  TRANSITION_PRICE_LIST: ["Coordinator", "Finance"],
  REVISE_APPROVED_PRICE: ["Coordinator", "Finance"],
  COMPARE_PRICE_LISTS: ADMIN_ROLES,
  SAVE_TRACKS_REGISTRY: ["Coordinator"],
  SAVE_TRACK_CURRICULUM: ["Coordinator"],
  SAVE_STAGES_LIST: ["Coordinator"],
  BULK_IMPORT_EMPLOYEES: ["Coordinator"],
  SAVE_EMPLOYEE: ["Coordinator"],
  DELETE_EMPLOYEE: ["Coordinator"],
  TOGGLE_EMP_EDIT_PERMIT: ["Coordinator"],
  REVIEW_EMP_CHANGE_REQUEST: ["Coordinator"],
  SAVE_EMPLOYEE_FAMILY: ["Coordinator"],
  SUBMIT_EMP_CHANGE_REQUEST: ["EMPLOYEE"],
  SAVE_PHASE: ["Coordinator"],
  DELETE_PHASE: ["Coordinator"],
  SET_PHASE_STATUS: ["Coordinator"],
  GENERATE_PO_SNAPSHOT: ["Coordinator"],
  CANCEL_PO_BACKORDER: ["Coordinator"],
  SUBMIT_SUPPLIER_INVOICE: ["Coordinator", "Warehouse"],
  VOID_SUPPLIER_INVOICE: ["Finance"],
  RUN_ALLOCATION_ENGINE: ["Coordinator", "Warehouse"],
  MANUAL_ALLOCATION_OVERRIDE: ["Coordinator"],
  CARRY_WAITLIST_TO_PHASE: ["Coordinator"],
  EXECUTE_BOOK_DELIVERY: ["Warehouse", "Coordinator"],
  CANCEL_UNDELIVERED_QTY: ["Warehouse", "Coordinator"],
  RECORD_BOOK_RETURN: ["Warehouse", "Coordinator"],
  RECORD_STOCK_ADJUSTMENT: ["Warehouse"],
  RECORD_EMPLOYEE_PAYMENT: ["Finance"],
  VOID_EMPLOYEE_PAYMENT: [],          // المدير فقط
  REFUND_EMPLOYEE_CREDIT: ["Finance"],
  TRANSFER_EMPLOYEE_CREDIT: ["Finance"],
  CUSTOMIZE_EMP_INSTALLMENTS: ["Finance"],
  EXTEND_EMP_PLAN: [],                // المدير فقط: زيادة مدة السداد
  ADJUST_EMP_INVOICE: ["Finance"],
  DELETE_EMP_INVOICE: [],             // المدير فقط
  RECORD_SUPPLIER_PAYMENT: ["Finance"],
  RECORD_INITIATIVE_EXPENSE: ["Finance"],
  CLOSE_CASH_DAY: ["Finance"],
  SAVE_ROLE_PERMISSIONS: [],          // المدير فقط
  GET_AUDIT_LOG: ["Coordinator"],
  POST_ANNOUNCEMENT: ["Coordinator"]
};

// صلاحيات قابلة للتخصيص من المدير (إعداد ROLE_PERMISSIONS = JSON {action: [roles]})
// هذه العمليات ثابتة لا تُخصَّص: القراءة، كلمة المرور، الإعدادات، الصلاحيات نفسها.
const FIXED_ACL = ["GET_EMPLOYEE_PORTAL_DATA", "CHANGE_PASSWORD", "GET_ADMIN_DASHBOARD_DATA", "GET_SETTLEMENT_REPORT", "SAVE_SETTING", "SAVE_ROLE_PERMISSIONS", "RESET_OPERATIONAL_DATA"];
const CUSTOM_ROLES = ["Coordinator", "Finance", "Warehouse"];
function effectiveAcl_() {
  let ov = {};
  try { const row = DB_Engine.getAllRecords(SYSTEM_CONFIG.SHEETS.SETTINGS).find(r => r.Setting_Key === "ROLE_PERMISSIONS"); if (row && row.Setting_Value) ov = JSON.parse(String(row.Setting_Value)); } catch (e) { ov = {}; }
  const out = {};
  Object.keys(ACTION_ACL).forEach(a => {
    let roles = ACTION_ACL[a].slice();
    if (FIXED_ACL.indexOf(a) === -1 && Array.isArray(ov[a])) roles = roles.filter(r => r === "EMPLOYEE").concat(ov[a].filter(r => CUSTOM_ROLES.indexOf(r) !== -1));
    out[a] = roles;
  });
  return out;
}

/** نقطة تنفيذ العمليات: تستدعيها books-api لكل طلب {action, payload, token} */
function callServerApi(action, payload, sessionToken) {
  payload = payload || {};
  try {
    ensureDatabaseInitialized_();
    DB_Engine.clearCache();
    if (action === "LOGIN_EMPLOYEE") return AuthEngine.authenticateEmployee(payload.empId, payload.natIdLast4, payload.mobile, payload.category);
    if (action === "LOGIN_ADMIN") return AuthEngine.authenticateAdmin(payload.username, payload.password);
    if (action === "LOGOUT") { AuthEngine.destroySession(sessionToken); return { success: true }; }
    if (action === "GET_PUBLIC_INIT_DATA") return OperationsEngine.getPublicInitData();
    if (action === "REGISTER_MEMBER") return OperationsEngine.registerMember(payload);
    if (action === "GET_SUPPLIER_PORTAL") return OperationsEngine.getSupplierPortal(payload);
    if (action === "SUPPLIER_UPDATE_PO_ITEM") return OperationsEngine.supplierUpdatePoItem(payload);

    const acl = ACTION_ACL[action] && effectiveAcl_()[action];
    if (!acl) throw new Error("العملية المطلوبة غير معروفة: " + action);
    const session = AuthEngine.verifySession(sessionToken);
    const isEmp = session.userType === "EMPLOYEE";
    if (isEmp && acl.indexOf("EMPLOYEE") === -1) throw new Error("هذه العملية غير متاحة من بوابة الموظف.");
    if (!isEmp && session.role !== "Admin" && acl.indexOf(session.role) === -1) {
      throw new Error("ليس لديك صلاحية لهذه العملية.");
    }

    const E = OperationsEngine;
    switch (action) {
      case "GET_EMPLOYEE_PORTAL_DATA": return E.getEmployeePortalData(session.empId, payload.phaseId);
      case "SAVE_MY_KIDS": { const kEmp = session.userType === "EMPLOYEE" ? session.empId : Util.str(payload.empId); Util.require(kEmp, "حدد الموظف."); return E.saveMyKids(kEmp, payload.kids); }
      case "ADMIN_EMP_PORTAL": { Util.require(Util.str(payload.empId), "حدد الموظف."); return E.getEmployeePortalData(Util.str(payload.empId), payload.phaseId, { admin: true }); }
      case "WAITLIST_DECISION": return E.waitlistDecision(session, payload);
      case "EMP_CANCEL_REQUEST": return E.empCancelRequest(session, payload);
      case "EMP_RETURN_REQUEST": return E.empReturnRequest(session, payload);
      case "EMP_FEEDBACK": return E.empFeedback(session, payload);
      case "SAVE_CART_DRAFT": return E.saveCartDraft(session, payload);
      case "SAVE_WISHLIST": return E.saveWishlist(session, payload);
      case "BOOK_PICKUP_SLOT": return E.bookPickupSlot(session, payload);
      case "TOGGLE_PARCEL_PACKED": return E.toggleParcelPacked(session, payload);
      case "SUBMIT_PAYMENT_CLAIM": return E.submitPaymentClaim(session, payload);
      case "REVIEW_PAYMENT_CLAIM": return E.reviewPaymentClaim(session, payload);
      case "ARCHIVE_PHASE": return E.archivePhase(session, payload);
      case "EXPORT_FULL_BACKUP": return E.exportFullBackup(session);
      case "CREATE_SUPPLIER_LINK": return E.createSupplierLink(session, payload);
      case "RESOLVE_RETURN_REQUEST": return E.resolveReturnRequest(session, payload);
      case "RESOLVE_CANCEL_REQUEST": return E.resolveCancelRequest(session, payload);
      case "SUBMIT_OR_UPDATE_RESERVATION": return E.saveEmployeeReservation(session, payload);
      case "CHANGE_PASSWORD": return AuthEngine.changePassword(session, payload.oldPassword, payload.newPassword);
      case "GET_ADMIN_DASHBOARD_DATA": return E.getAdminDashboardFullData();
      case "GET_SETTLEMENT_REPORT": return E.getSettlementReport();
      case "SAVE_SETTING": return E.saveSetting(session, payload);
      case "SAVE_PO_TRACKING": return E.savePoTracking(session, payload);
      case "SAVE_ROLE_PERMISSIONS": return E.saveRolePermissions(session, payload);
      case "GET_AUDIT_LOG": return E.getAuditLog(payload);
      case "POST_ANNOUNCEMENT": return E.postAnnouncement(session, payload);
      case "SAVE_SUPPLIER": return E.saveSupplier(session, payload);
      case "SAVE_BOOK": return E.withReprice_(session, () => E.saveBook(session, payload));
      case "DELETE_BOOK": return E.deleteBook(session, payload);
      case "RESET_TERM_PRICES": return E.resetTermPrices(session, payload);
      case "SET_PHASE_PRICE_VISIBILITY": return E.setPhasePriceVisibility(session, payload);
      case "REVEAL_PHASE_PRICES": return E.revealPhasePrices(session, payload);
      case "BULK_PRICE_BOOKS": return E.withReprice_(session, () => E.bulkPriceBooks(session, payload));
      case "SET_BOOK_TRACKS": return E.setBookTracks(session, payload);
      case "SET_BOOK_COVER": return E.setBookCover(session, payload.bookId, payload.url);
      case "SET_PUBLISHER_LOGO": return E.setPublisherLogo(session, payload.publisher, payload.url);
      case "GET_PRICING_DATA": return E.getPricingData(payload);
      case "SAVE_PRICE_LIST": return E.savePriceList(session, payload);
      case "SAVE_PRICE_ITEMS": return E.savePriceItems(session, payload);
      case "TRANSITION_PRICE_LIST": return E.withReprice_(session, () => E.transitionPriceList(session, payload));
      case "REVISE_APPROVED_PRICE": return E.withReprice_(session, () => E.reviseApprovedPrice(session, payload));
      case "COMPARE_PRICE_LISTS": return E.comparePriceLists(payload);
      case "SAVE_TRACKS_REGISTRY": return E.saveTracksRegistry(session, payload);
      case "SAVE_TRACK_CURRICULUM": return E.saveTrackCurriculum(session, payload);
      case "SAVE_STAGES_LIST": return E.saveStagesList(session, payload);
      case "ADJUST_EMP_INVOICE": return E.adjustEmployeeInvoice(session, payload);
      case "DELETE_EMP_INVOICE": return E.deleteEmployeeInvoice(session, payload);
      case "BULK_IMPORT_BOOKS": return E.withReprice_(session, () => E.bulkImportBooks(session, payload.booksArray || []));
      case "BULK_IMPORT_EMPLOYEES": return E.bulkImportEmployees(session, payload.employeesArray || []);
      case "SAVE_EMPLOYEE": return E.saveEmployee(session, payload);
      case "DELETE_EMPLOYEE": return E.deleteEmployee(session, payload.empId);
      case "TOGGLE_EMP_EDIT_PERMIT": return E.toggleEmpEditPermit(session, payload);
      case "SUBMIT_EMP_CHANGE_REQUEST": return E.submitEmpChangeRequest(session, payload);
      case "REVIEW_EMP_CHANGE_REQUEST": return E.reviewEmpChangeRequest(session, payload);
      case "SAVE_EMPLOYEE_FAMILY": return E.saveEmployeeFamily(session, payload);
      case "SAVE_PHASE": return E.savePhase(session, payload);
      case "DELETE_PHASE": return E.deletePhase(session, payload);
      case "DELETE_SUPPLIER": return E.deleteSupplier(session, payload);
      case "RESET_OPERATIONAL_DATA": return E.resetOperationalData(session, payload);
      case "SET_PHASE_STATUS": return E.setPhaseStatus(session, payload);
      case "GENERATE_PO_SNAPSHOT": return E.generatePurchaseOrderSnapshot(session, payload.phaseId);
      case "CANCEL_PO_BACKORDER": return E.cancelPoBackorder(session, payload);
      case "SUBMIT_SUPPLIER_INVOICE": return E.withReprice_(session, () => E.recordSupplierInvoiceAndStock(session, payload));
      case "VOID_SUPPLIER_INVOICE": return E.voidSupplierInvoice(session, payload);
      case "RUN_ALLOCATION_ENGINE": return E.runAutoAllocationEngine(session, payload.phaseId);
      case "MANUAL_ALLOCATION_OVERRIDE": return E.manualAllocationOverride(session, payload);
      case "CARRY_WAITLIST_TO_PHASE": return E.carryWaitlistToPhase(session, payload);
      case "EXECUTE_BOOK_DELIVERY": return E.executeEmployeeDelivery(session, payload);
      case "CANCEL_UNDELIVERED_QTY": return E.cancelUndeliveredQty(session, payload);
      case "RECORD_BOOK_RETURN": return E.recordBookReturn(session, payload);
      case "RECORD_STOCK_ADJUSTMENT": return E.recordStockAdjustment(session, payload);
      case "RECORD_EMPLOYEE_PAYMENT": return E.recordEmployeePayment(session, payload);
      case "VOID_EMPLOYEE_PAYMENT": return E.voidEmployeePayment(session, payload);
      case "REFUND_EMPLOYEE_CREDIT": return E.refundEmployeeCredit(session, payload);
      case "TRANSFER_EMPLOYEE_CREDIT": return E.transferEmployeeCredit(session, payload);
      case "CUSTOMIZE_EMP_INSTALLMENTS": return E.customizeEmployeeInstallments(session, payload);
      case "EXTEND_EMP_PLAN": return E.extendEmployeePlan(session, payload);
      case "RECORD_SUPPLIER_PAYMENT": return E.recordSupplierPayment(session, payload);
      case "RECORD_INITIATIVE_EXPENSE": return E.recordInitiativeExpense(session, payload);
      case "CLOSE_CASH_DAY": return E.closeCashDay(session, payload);
    }
    throw new Error("العملية غير مدعومة: " + action);
  } catch (err) {
    return { success: false, message: err.message || String(err) };
  }
}

// ============================================================================
// القسم 2: محرك العمليات
// ============================================================================

const OperationsEngine = {

  // --------------------------------------------------------------------------
  // أدوات مساعدة مشتركة
  // --------------------------------------------------------------------------

  S: function() { return SYSTEM_CONFIG.SHEETS; },

  getPhase_: function(phaseId) {
    const p = DB_Engine.getAllRecords(this.S().PHASES).find(x => Util.str(x.Phase_ID) === Util.str(phaseId));
    Util.require(p, "المرحلة غير موجودة: " + phaseId);
    return p;
  },

  /** المكتبة الرئيسية = أول مكتبة مسجلة؛ كل الكتب تتبعها */
  mainSupplier_: function() {
    return DB_Engine.getAllRecords(this.S().SUPPLIERS)[0] || null;
  },

  /** ربط كل كتب الكتالوج بالمكتبة الرئيسية وإلغاء أي خصم كمية فردي من أسعار الكتب (يكتب ما يختلف فقط) */
  assignBooksToMainSupplier_: function() {
    const S = this.S(), main = this.mainSupplier_();
    if (!main) return 0;
    const id = Util.str(main.Supplier_ID);
    let n = 0;
    DB_Engine.getAllRecords(S.BOOKS).forEach(b => {
      const upd = {};
      if (Util.str(b.Supplier_ID) !== id) { upd.Supplier_ID = id; n++; }
      if (Util.num(b.Cover_Price) > 0) {
        const first = FinancialEngine.roundCurrency(Util.num(b.Cover_Price) * (1 - Util.num(b.Supplier_Discount_Pct) / 100));
        if (Util.num(b.Volume_Discount_Share_Pct) !== 0) upd.Volume_Discount_Share_Pct = 0;
        if (Math.abs(Util.num(b.Initial_Purchase_Price) - first) > 0.001) upd.Initial_Purchase_Price = first;
        if (Math.abs(Util.num(b.Standard_Net_Cost) - first) > 0.001) upd.Standard_Net_Cost = first;
      } else if (b.Volume_Discount_Share_Pct !== "" && b.Volume_Discount_Share_Pct !== 0 && b.Volume_Discount_Share_Pct !== undefined) {
        upd.Volume_Discount_Share_Pct = "";
      }
      if (Object.keys(upd).length) DB_Engine.updateRecordByPK(S.BOOKS, "Book_ID", b.Book_ID, upd);
    });
    return n;
  },

  /** ترتيب عرض الكتب حسب الشهرة: الناشر (المعاصر، الأضواء...) ثم المادة (عربي، إنجليزي...) ثم الصف الدراسي ثم الكود */
  sortBooks_: function(booksList) {
    if (!Array.isArray(booksList)) return [];
    const grades = (this.catalogLists_ && this.catalogLists_().grades) || [];
    const gOrder = {}; grades.forEach((g, i) => { gOrder[g.label] = i; });
    return booksList.slice().sort((a, b) => {
      const pA = Util.str(a.Publisher), pB = Util.str(b.Publisher);
      const rPA = publisherPopularityRank(pA), rPB = publisherPopularityRank(pB);
      if (rPA !== rPB) return rPA - rPB;
      const pubCmp = pA.localeCompare(pB, "ar");
      if (pubCmp !== 0) return pubCmp;

      const sA = Util.str(a.Subject), sB = Util.str(b.Subject);
      const rSA = subjectPopularityRank(sA), rSB = subjectPopularityRank(sB);
      if (rSA !== rSB) return rSA - rSB;
      const subCmp = sA.localeCompare(sB, "ar");
      if (subCmp !== 0) return subCmp;

      const rA = gOrder[a.Grade] !== undefined ? gOrder[a.Grade] : 999;
      const rB = gOrder[b.Grade] !== undefined ? gOrder[b.Grade] : 999;
      if (rA !== rB) return rA - rB;
      const gCmp = Util.str(a.Grade).localeCompare(Util.str(b.Grade), "ar");
      if (gCmp !== 0) return gCmp;

      return Util.str(a.Book_ID).localeCompare(Util.str(b.Book_ID), undefined, { numeric: true });
    });
  },

  /** هل الحجز مفتوح الآن؟ (الحالة Open وداخل نافذة التاريخ، أو تجاوز يدوي) */
  isBookingOpen_: function(phase) {
    if (["Archived","Completed"].includes(phase.Phase_Status)) return false;
    if (Util.bool(phase.Manual_Override)) return true;
    if (phase.Phase_Status !== "Open") return false;
    const now = new Date();
    const st = Util.parseDate(phase.Start_DateTime), en = Util.parseDate(phase.End_DateTime);
    if (st && now < st) return false;
    if (en && now > en) return false;
    return true;
  },

  /** حالة المرحلة كما تُعرض: المرحلة المفتوحة التي انتهى موعدها تُعرض مغلقة */
  effectiveStatus_: function(phase) {
    if (phase.Phase_Status === "Open" && !this.isBookingOpen_(phase)) {
      const st = Util.parseDate(phase.Start_DateTime);
      return (st && new Date() < st) ? "Scheduled" : "Closed";
    }
    return phase.Phase_Status;
  },

  isCancelledItem_: function(i) { return String(i.Allocation_Status).indexOf("Cancelled") === 0 || String(i.Allocation_Status) === "Carried_Forward"; },

  /**
   * لقطة المخزون لكل كتاب:
   * onHand = مجموع حركات الدفتر · reserved = مخصص لم يُسلَّم بعد (كل المراحل) · free = onHand − reserved
   * avgCost = متوسط مرجح لتكلفة الوارد (توريد + رصيد افتتاحي)
   */
  getStockSnapshot_: function(resItems) {
    const ledger = DB_Engine.getAllRecords(this.S().INVENTORY);
    const items = resItems || DB_Engine.getAllRecords(this.S().RES_ITEMS);
    const m = {};
    const get = b => (m[b] = m[b] || { onHand: 0, reserved: 0, free: 0, inQty: 0, inCost: 0, avgCost: 0 });
    ledger.forEach(r => {
      const x = get(Util.str(r.Book_ID));
      const q = Util.num(r.Qty_Change);
      x.onHand += q;
      if (["IN_SUPPLY", "OPENING_CARRYOVER"].indexOf(String(r.Movement_Type)) !== -1 && q > 0) {
        x.inQty += q; x.inCost += q * Util.num(r.Unit_Actual_Cost);
      } else if (String(r.Movement_Type) === "SUPPLIER_VOID" && q < 0) {
        x.inQty = Math.max(0, x.inQty + q); x.inCost = Math.max(0, x.inCost + q * Util.num(r.Unit_Actual_Cost));
      }
    });
    items.forEach(i => {
      if (this.isCancelledItem_(i)) return;
      get(Util.str(i.Book_ID)).reserved += Math.max(0, Util.num(i.Allocated_Qty) - Util.num(i.Delivered_Qty));
    });
    Object.keys(m).forEach(b => {
      const x = m[b];
      x.avgCost = x.inQty > 0 ? FinancialEngine.roundCurrency(x.inCost / x.inQty) : 0;
      x.free = x.onHand - x.reserved;
      x.totalQty = x.onHand;      // توافق مع الواجهة القديمة
      x.unitCost = x.avgCost;
    });
    return m;
  },

  bookCost_: function(snap, bookId) {
    if (snap[bookId] && snap[bookId].avgCost) return snap[bookId].avgCost;
    const b = DB_Engine.getAllRecords(this.S().BOOKS).find(x => Util.str(x.Book_ID) === bookId);
    return b ? Util.num(b.Standard_Net_Cost) : 0;
  },

  /** الأقساط المتأخرة على موظف (كل المراحل) */
  overdueForEmployee_: function(empId, exceptInvId) {
    const today = Util.today();
    return DB_Engine.getAllRecords(this.S().INSTALLMENTS)
      .filter(i => Util.str(i.Emp_ID) === empId && Util.str(i.Emp_Inv_ID) !== Util.str(exceptInvId) && Util.num(i.Remaining_Inst_Amount) > 0 && Util.str(i.Due_Date) < today)
      .reduce((s, i) => s + Util.num(i.Remaining_Inst_Amount), 0);
  },

  /**
   * مخزون المرتجعات: لكل كتاب له رصيد حر بالمخزن
   * free = بالمخزن − مخصص لم يُسلَّم · demand = حجوزات لم تُخصَّص بعد في مراحل غير مكتملة (هتتغطى من المخزن ويتخصم من طلبية المكتبة)
   * returnable = free − demand (ده بس اللي ينفع يترجع للمكتبة مرتجع نهائي)
   */
  returnPool_: function(resItems) {
    const S = this.S(), items = resItems || DB_Engine.getAllRecords(S.RES_ITEMS), snap = this.getStockSnapshot_(items);
    const phases = {}; DB_Engine.getAllRecords(S.PHASES).forEach(p => phases[Util.str(p.Phase_ID)] = p);
    const empRet = {}, supRet = {};
    DB_Engine.getAllRecords(S.INVENTORY).forEach(r => { const b = Util.str(r.Book_ID), q = Util.num(r.Qty_Change);
      if (r.Movement_Type === "IN_EMP_RETURN") empRet[b] = (empRet[b] || 0) + q;
      if (r.Movement_Type === "OUT_SUPPLIER_RETURN") supRet[b] = (supRet[b] || 0) - q; });
    const demand = {};
    items.forEach(i => {
      if (this.isCancelledItem_(i)) return;
      const ph = phases[Util.str(i.Phase_ID)]; if (!ph || ph.Phase_Status === "Completed") return;
      const unmet = Math.max(0, Util.num(i.Requested_Qty) - Math.max(Util.num(i.Allocated_Qty), Util.num(i.Delivered_Qty)));
      if (!unmet) return;
      const b = Util.str(i.Book_ID), d = demand[b] = demand[b] || { total: 0, byPhase: {} };
      d.total += unmet; d.byPhase[Util.str(i.Phase_ID)] = (d.byPhase[Util.str(i.Phase_ID)] || 0) + unmet;
    });
    const out = {};
    Object.keys(snap).forEach(b => {
      const x = snap[b], free = Math.max(0, x.free); if (free <= 0 && !empRet[b]) return;
      const d = demand[b] || { total: 0, byPhase: {} }, merge = Math.min(free, d.total);
      out[b] = { free: free, onHand: x.onHand, reserved: x.reserved, empReturned: empRet[b] || 0, supplierReturned: supRet[b] || 0,
        demand: d.total, mergeQty: merge, byPhase: d.byPhase, returnable: Math.max(0, free - d.total) };
    });
    return out;
  },

  /** تسعير المرتجع النهائي: لكل صنف آخر سعر غلاف ونسبة خصم مفوترين من المكتبة (وإلا الكتالوج)، وخصم الكمية من آخر فاتورة معتمدة للمكتبة */
  supplierReturnTerms_: function(supplierId) {
    const S = this.S();
    const heads = DB_Engine.getAllRecords(S.SUP_INV_HEADER).filter(h => h.Status !== "Voided" && (!supplierId || Util.str(h.Supplier_ID) === supplierId))
      .sort((a, b) => String(a.Invoice_Date).localeCompare(String(b.Invoice_Date)) || String(a.Sup_Inv_ID).localeCompare(String(b.Sup_Inv_ID)));
    const order = {}; heads.forEach((h, k) => order[Util.str(h.Sup_Inv_ID)] = k);
    const line = {};
    DB_Engine.getAllRecords(S.SUP_INV_ITEMS).forEach(l => { const k = order[Util.str(l.Sup_Inv_ID)]; if (k === undefined) return;
      const b = Util.str(l.Book_ID); if (!line[b] || line[b].k <= k) line[b] = { k: k, cover: Util.num(l.Cover_Price_Invoiced), disc: Util.num(l.Item_Discount_Pct_Invoiced), inv: Util.str(heads[k].Supplier_Invoice_No), vol: Util.num(heads[k].Volume_Discount_Pct) }; });
    const last = heads[heads.length - 1];
    return { line: line, volPct: last ? Util.num(last.Volume_Discount_Pct) : 0, volFrom: last ? Util.str(last.Supplier_Invoice_No) : "" };
  },

  /** مرتجع نهائي للمكتبة بإذن واحد لعدة كتب. preview=true يحسب بدون تسجيل. يُستدعى داخل القفل. */
  supplierFinalReturn_: function(session, payload) {
    const S = this.S(), R = v => FinancialEngine.roundCurrency(v);
    const raw = Array.isArray(payload.lines) ? payload.lines : [{ bookId: payload.bookId, qty: payload.qty }];
    const qty = {}; raw.forEach(l => { const b = Util.str(l.bookId), q = parseInt(l.qty, 10) || 0; if (b && q > 0) qty[b] = (qty[b] || 0) + q; });
    const ids = Object.keys(qty); Util.require(ids.length, "اختار كتاب واحد على الأقل بكمية أكبر من صفر.");
    const books = {}; DB_Engine.getAllRecords(S.BOOKS).forEach(b => books[Util.str(b.Book_ID)] = b);
    const main = this.mainSupplier_(), supplierId = Util.str(payload.supplierId) || (main ? Util.str(main.Supplier_ID) : "");
    Util.require(supplierId, "حدد المكتبة.");
    const pool = this.returnPool_(), terms = this.supplierReturnTerms_(supplierId);
    let volPct = terms.volPct;
    if (payload.volumePct !== undefined && payload.volumePct !== "" && Util.num(payload.volumePct) !== terms.volPct) {
      Util.require(session.role === "Admin" || session.role === "Finance", "تعديل خصم الكمية للمرتجع للمدير أو المالية فقط.");
      Util.require(Util.str(payload.volumeReason), "اكتب سبب تعديل خصم الكمية.");
      volPct = Util.num(payload.volumePct);
    }
    Util.require(volPct >= 0 && volPct < 100, "نسبة خصم الكمية غير صحيحة.");
    const overridden = volPct !== terms.volPct;
    const lines = ids.map(b => {
      const bk = books[b]; Util.require(bk, "الكتاب " + b + " غير موجود.");
      const pl = pool[b] || { returnable: 0, free: 0, demand: 0 };
      Util.require(qty[b] <= pl.returnable, "«" + bk.Book_Name + "»: المتاح للمرتجع النهائي " + pl.returnable + " نسخة فقط" + (pl.demand ? " (" + Math.min(pl.free, pl.demand) + " محجوزة لموظفين وهتتدمج في المرحلة الجاية)" : "") + ".");
      const t = terms.line[b], cover = t ? t.cover : Util.num(bk.Cover_Price), disc = t ? t.disc : Util.num(bk.Supplier_Discount_Pct);
      Util.require(cover > 0, "«" + bk.Book_Name + "» ملوش سعر غلاف — سعّره الأول.");
      const unit = R(cover * (1 - disc / 100));
      return { bookId: b, name: bk.Book_Name, qty: qty[b], cover: cover, disc: disc, unit: unit, gross: R(cover * qty[b]), afterItem: R(unit * qty[b]), src: t ? "فاتورة " + t.inv : "الكتالوج", vol: overridden ? volPct : (t ? t.vol : terms.volPct) };
    });
    const grossCover = R(lines.reduce((s, l) => s + l.gross, 0));
    const afterItem = R(lines.reduce((s, l) => s + l.afterItem, 0));
    // خصم الكمية بنسبة فاتورة الطلبية اللي ورد فيها الكتاب، على إجمالي كتب كل نسبة (مش لكل صنف)
    const groups = {}; lines.forEach(l => (groups[l.vol] = groups[l.vol] || []).push(l));
    let volAmt = 0;
    Object.keys(groups).forEach(v => { const g = groups[v], pct = Util.num(v), tot = R(g.reduce((s, l) => s + l.afterItem, 0)), amt = R(tot * pct / 100), gNet = R(tot - amt);
      volAmt = R(volAmt + amt);
      let acc = 0; g.forEach((l, k) => { l.net = k === g.length - 1 ? R(gNet - acc) : R(l.afterItem * (1 - pct / 100)); acc = R(acc + l.net); l.netUnit = R(l.net / l.qty); }); });
    const net = R(afterItem - volAmt), vols = Object.keys(groups).map(Util.num);
    volPct = vols.length === 1 ? vols[0] : volPct;
    const res = { success: true, preview: true, lines: lines, grossCover: grossCover, afterItem: afterItem, volPct: volPct, volMixed: vols.length > 1 ? vols : null, volFrom: terms.volFrom, volAmt: volAmt, net: net, qty: lines.reduce((s, l) => s + l.qty, 0) };
    if (payload.preview) return res;

    const docNo = Counter.next("SUP_RETURN", "SRT"), phaseId = Util.str(payload.phaseId), now = Util.now(), stamp = new Date().getTime();
    const reason = Util.str(payload.reason) || "مرتجع نهائي — تصفية الحساب مع المكتبة";
    const snapC = this.getStockSnapshot_();
    DB_Engine.insertRecordsBatch(S.INVENTORY, lines.map((l, k) => Object.assign(this.inventoryRow_(session, phaseId, l.bookId, "OUT_SUPPLIER_RETURN", -l.qty, this.bookCost_(snapC, l.bookId), docNo, "مرتجع نهائي للمكتبة — قيمته للمكتبة " + l.net), { Trans_ID: "TRN-" + stamp + "-SRT" + k })));
    DB_Engine.insertRecordsBatch(S.SUP_LEDGER, [{
      Sup_Trans_ID: "SLED-" + docNo, Supplier_ID: supplierId, Phase_ID: phaseId, Trans_Date: Util.today(), Trans_Type: "RETURN_DEBIT_NOTE",
      Reference_ID: docNo, Debit_Amount: net, Credit_Amount: 0, Payment_Channel: "مرتجع نهائي", Document_Ref: docNo, Recorded_By: Util.actor(session),
      Notes: "مرتجع نهائي " + res.qty + " نسخة (" + lines.length + " صنف): غلاف " + grossCover + " − خصم الأصناف = " + afterItem + " − خصم كمية " + (vols.length > 1 ? vols.join("/") : volPct) + "% (" + volAmt + ")" + (overridden ? " [معدّل: " + Util.str(payload.volumeReason) + "]" : "")
    }]);
    DB_Engine.insertRecordsBatch(S.DELIVERY_RETURNS, lines.map((l, k) => ({
      Doc_ID: "DOC-" + docNo + "-" + (k + 1), Doc_Type: "SUPPLIER_RETURN", Phase_ID: phaseId, Party_ID: supplierId, Trans_Date: now, Book_ID: l.bookId,
      Qty: l.qty, Unit_Price_Applied: l.netUnit, Total_Amount_Impact: -l.net, Return_Reason: reason + " · غلاف " + l.cover + " خصم " + l.disc + "% + كمية " + l.vol + "%",
      Handled_By: Util.actor(session), Printed_Receipt_No: docNo, Received_By: "", Res_Item_ID: ""
    })));
    DB_Engine.logAudit(session.userId, session.role, "Returns", "SUPPLIER_FINAL_RETURN", docNo, null, { lines: lines.map(l => [l.bookId, l.qty, l.net]), afterItem: afterItem, volPct: volPct, net: net });
    return Object.assign(res, { preview: false, docNo: docNo, message: "تم تسجيل مرتجع نهائي " + docNo + ": " + res.qty + " نسخة بصافي " + net + " ج.م اتخصم من حساب المكتبة." });
  },

  /**
   * تصحيح الأسعار تلقائياً: أي تغيير في سعر الغلاف/سعر الموظف لكتاب يُطبَّق على كل بنود الحجز القائمة له
   * (كل المراحل غير المكتملة، حتى المُسلَّمة)، ثم تُعاد الفواتير والأقساط؛ الزيادة المدفوعة تصبح رصيداً مستحق الرد.
   */
  withReprice_: function(session, fn) {
    const S = this.S(), price = {};
    DB_Engine.getAllRecords(S.BOOKS).forEach(b => price[Util.str(b.Book_ID)] = [Util.num(b.Emp_Selling_Price), Util.num(b.Cover_Price)]);
    const res = fn();
    if (!res || res.success === false) return res;
    const changed = {};
    DB_Engine.getAllRecords(S.BOOKS).forEach(b => { const id = Util.str(b.Book_ID), o = price[id], ep = Util.num(b.Emp_Selling_Price), cp = Util.num(b.Cover_Price);
      if (o && ep > 0 && (o[0] !== ep || o[1] !== cp)) changed[id] = [ep, cp]; });
    if (!Object.keys(changed).length) return res;
    const r = this.repriceItems_(session, changed);
    if (r.items) res.message = (res.message || "") + " · اتطبّق السعر الجديد على " + r.items + " بند في " + r.res + " حجز" + (r.invoices ? " وأُعيد حساب " + r.invoices + " فاتورة" : "") + "." + (r.delivered.length ? " ⚠️ منها " + r.delivered.length + " بند اتسلّم بالفعل — راجع قائمة المتأثرين." : "");
    res.repriced = r;
    return res;
  },
  repriceItems_: function(session, changed) {
    const S = this.S(), R = FinancialEngine.roundCurrency;
    const done = {}; DB_Engine.getAllRecords(S.PHASES).forEach(p => { if (p.Phase_Status === "Completed") done[Util.str(p.Phase_ID)] = 1; });
    const all = DB_Engine.getAllRecords(S.RES_ITEMS), resIds = {}, phases = {}, log = [], delivered = [];
    const emps = {}; DB_Engine.getAllRecords(S.EMPLOYEES).forEach(e => emps[Util.str(e.Emp_ID)] = e);
    const bks = {}; DB_Engine.getAllRecords(S.BOOKS).forEach(b => bks[Util.str(b.Book_ID)] = b);
    let n = 0;
    all.forEach(i => {
      const c = changed[Util.str(i.Book_ID)];
      if (!c || this.isCancelledItem_(i) || done[Util.str(i.Phase_ID)] || Util.str(i.Price_ID)) return;
      if (Util.num(i.Unit_Emp_Price) === c[0] && Util.num(i.Unit_Cover_Price) === c[1]) return;
      log.push([i.Res_Item_ID, Util.num(i.Unit_Emp_Price), c[0]]);
      const dq = Util.num(i.Delivered_Qty) - Util.num(i.Returned_Qty);
      if (dq > 0) { const e = emps[Util.str(i.Emp_ID)] || {}, b = bks[Util.str(i.Book_ID)] || {};
        delivered.push({ empId: Util.str(i.Emp_ID), name: Util.str(e.Full_Name), mobile: Util.str(e.Mobile), phaseId: Util.str(i.Phase_ID), bookId: Util.str(i.Book_ID),
          book: [b.Publisher, b.Subject, b.Grade].filter(Boolean).join(" — ") || Util.str(b.Book_Name), ben: Util.str(i.Beneficiary), qty: dq,
          oldPrice: Util.num(i.Unit_Emp_Price), newPrice: c[0], diff: R(dq * (c[0] - Util.num(i.Unit_Emp_Price))), invId: "EINV-" + Util.str(i.Phase_ID) + "-" + Util.str(i.Emp_ID) }); }
      i.Unit_Emp_Price = c[0]; i.Unit_Cover_Price = c[1];
      const billable = Math.max(Util.num(i.Allocated_Qty), Util.num(i.Delivered_Qty)) - Util.num(i.Returned_Qty);
      i.Total_Emp_Line_Amount = R((Util.num(i.Allocated_Qty) || Util.num(i.Delivered_Qty) ? billable : Util.num(i.Requested_Qty)) * c[0]);
      resIds[Util.str(i.Res_ID)] = 1; phases[Util.str(i.Phase_ID)] = 1; n++;
    });
    if (!n) return { items: 0 };
    DB_Engine.overwriteTableData(S.RES_ITEMS, all);
    const hdrs = {}; DB_Engine.getAllRecords(S.RES_HEADER).forEach(h => hdrs[Util.str(h.Res_ID)] = h);
    Object.keys(resIds).forEach(rid => {
      const mine = all.filter(i => Util.str(i.Res_ID) === rid && !this.isCancelledItem_(i));
      DB_Engine.updateRecordByPK(S.RES_HEADER, "Res_ID", rid, {
        ...this.planTotals_(hdrs[rid], mine.reduce((a, i) => a + Util.num(i.Requested_Qty) * Util.num(i.Unit_Emp_Price), 0)),
        Total_Cover_Value: R(mine.reduce((a, i) => a + Util.num(i.Requested_Qty) * Util.num(i.Unit_Cover_Price), 0)) });
    });
    const before = DB_Engine.getAllRecords(S.EMP_INVOICES).filter(v => phases[Util.str(v.Phase_ID)]).length;
    Object.keys(phases).forEach(ph => this.syncEmployeeInvoicesForPhase_(ph));
    DB_Engine.logAudit(session.userId, session.role, "Catalog", "REPRICE_RESERVATIONS", Object.keys(changed).join(","), null, { items: n, delivered: delivered.length, sample: log.slice(0, 50) });
    // أرصدة الفواتير بعد إعادة الحساب لكل من اتسلّم كتاب اتغير سعره
    const invNow = {}; DB_Engine.getAllRecords(S.EMP_INVOICES).forEach(v => invNow[v.Emp_Inv_ID] = v);
    delivered.forEach(d => { const v = invNow[d.invId] || {}; d.remaining = Util.num(v.Remaining_Balance); d.credit = Util.num(v.Credit_Balance); });
    return { items: n, res: Object.keys(resIds).length, invoices: before, phases: Object.keys(phases), delivered: delivered };
  },

  /** مراجعة ليلية: سعر اتحدّث من خارج شاشات الإدارة ⇒ يُطبَّق على بنود الحجز، ويُضبط الإجمالي وقيمة القسط في رأس الحجز */
  healPrices_: function() {
    const S = this.S(), cur = {}, done = {}, tot = {};
    DB_Engine.getAllRecords(S.BOOKS).forEach(b => { if (Util.num(b.Emp_Selling_Price) > 0) cur[Util.str(b.Book_ID)] = [Util.num(b.Emp_Selling_Price), Util.num(b.Cover_Price)]; });
    this.repriceItems_({ userId: "SYSTEM", role: "System" }, cur);
    DB_Engine.getAllRecords(S.PHASES).forEach(p => { if (p.Phase_Status === "Completed") done[Util.str(p.Phase_ID)] = 1; });
    DB_Engine.getAllRecords(S.RES_ITEMS).forEach(i => { if (!this.isCancelledItem_(i)) tot[Util.str(i.Res_ID)] = (tot[Util.str(i.Res_ID)] || 0) + Util.num(i.Requested_Qty) * Util.num(i.Unit_Emp_Price); });
    DB_Engine.getAllRecords(S.RES_HEADER).forEach(h => {
      const id = Util.str(h.Res_ID); if (done[Util.str(h.Phase_ID)] || h.Res_Status === "Cancelled" || tot[id] === undefined) return;
      const t = this.planTotals_(h, tot[id]);
      if (Object.keys(t).some(k => Util.num(h[k]) !== t[k])) DB_Engine.updateRecordByPK(S.RES_HEADER, "Res_ID", h.Res_ID, t);
    });
  },

  inventoryRow_: function(session, phaseId, bookId, type, qty, cost, ref, notes) {
    return {
      Trans_ID: "TRN-" + new Date().getTime() + "-" + Math.floor(Math.random() * 10000),
      Trans_Timestamp: Util.now(), Phase_ID: phaseId, Book_ID: bookId, Batch_Ref_ID: phaseId,
      Movement_Type: type, Qty_Change: qty, Unit_Actual_Cost: cost, Reference_Doc_ID: ref,
      Recorded_By: Util.actor(session), Notes: notes || ""
    };
  },

  // --------------------------------------------------------------------------
  // بيانات الشاشات
  // --------------------------------------------------------------------------

  getPublicInitData: function() {
    const st = getSettings_();
    // مواعيد الحملة العامة (بلا أي بيانات شخصية) لعداد شاشة الافتتاح
    let phase = null;
    try {
      const now = Util.now(), ps = DB_Engine.getAllRecords(this.S().PHASES).filter(p => p.Phase_Status !== "Draft");
      const open = ps.find(p => this.isBookingOpen_(p)), next = ps.filter(p => String(p.Start_DateTime) > now).sort((a, b) => String(a.Start_DateTime).localeCompare(String(b.Start_DateTime)))[0];
      const ph = open || next || ps.filter(p => p.Delivery_Start_Date && String(p.Delivery_Start_Date) >= now.slice(0, 10)).pop();
      if (ph) phase = { name: ph.Phase_Name, start: ph.Start_DateTime, end: ph.End_DateTime, delivery: ph.Delivery_Start_Date, open: !!open && ph === open };
    } catch (e) { phase = null; }
    return { success: true, settings: { INITIATIVE_TITLE: st.INITIATIVE_TITLE, UNIFIED_EMP_DISCOUNT_PCT: st.UNIFIED_EMP_DISCOUNT_PCT }, brand: this.brand_(st), phase: phase, version: SYSTEM_CONFIG.VERSION };
  },
  /** هوية المنصة وبيانات التواصل (تُعدَّل من الإعدادات) */
  brand_: function(st) {
    st = st || getSettings_();
    return { org: st.ORG_NAME || "النقابة العامة بالدقهلية", platform: st.PLATFORM_NAME || st.INITIATIVE_TITLE || "منصة حجز الكتب المخفضة",
      credit: st.CREDIT_LINE || "", phone: st.CONTACT_PHONE || "", whatsapp: st.CONTACT_WHATSAPP || st.CONTACT_PHONE || "", email: st.CONTACT_EMAIL || "" };
  },
  /** الإعلانات السارية (من إعداد ANNOUNCEMENTS بصيغة JSON) */
  announcements_: function() {
    const row = DB_Engine.getAllRecords(this.S().SETTINGS).find(r => r.Setting_Key === "ANNOUNCEMENTS");
    try { return row && row.Setting_Value ? JSON.parse(String(row.Setting_Value)) : []; } catch (e) { return []; }
  },
  /** إضافة أو حذف إعلان للموظفين: {op:"add", title, body, tone, until} أو {op:"delete", id} */
  postAnnouncement: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(); let list = this.announcements_();
      if (payload.op === "delete") list = list.filter(a => a.id !== Util.str(payload.id));
      else {
        const title = Util.str(payload.title); Util.require(title, "اكتب عنوان الإعلان.");
        list.unshift({ id: "ANN-" + new Date().getTime(), title: title.slice(0, 120), body: Util.str(payload.body).slice(0, 600), tone: ["info", "success", "warning"].indexOf(payload.tone) !== -1 ? payload.tone : "info",
          until: Util.str(payload.until), phaseId: Util.str(payload.phaseId), at: Util.now(), by: Util.actor(session) });
        list = list.slice(0, 20);
      }
      const val = JSON.stringify(list), row = DB_Engine.getAllRecords(S.SETTINGS).find(r => r.Setting_Key === "ANNOUNCEMENTS");
      const rec = { Setting_Key: "ANNOUNCEMENTS", Setting_Value: val, Data_Type: "JSON", Description: "إعلانات للموظفين (تُدار من لوحة القيادة)", Updated_At: Util.now(), Updated_By: Util.actor(session) };
      if (row) DB_Engine.updateRecordByPK(S.SETTINGS, "Setting_Key", "ANNOUNCEMENTS", rec); else DB_Engine.insertRecordsBatch(S.SETTINGS, [rec]);
      DB_Engine.logAudit(session.userId, session.role, "Settings", payload.op === "delete" ? "DELETE_ANNOUNCEMENT" : "POST_ANNOUNCEMENT", payload.id || "-", null, payload);
      return { success: true, message: payload.op === "delete" ? "تم حذف الإعلان." : "تم نشر الإعلان للموظفين." };
    });
  },

  /** السنة الدراسية الحالية (تبدأ في يوليو) */
  schoolYear_: function() { const d = new Date(); return d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1; },
  /** أبناء الموظف المحفوظون، مع ترقية الصف تلقائياً إذا بدأت سنة دراسية جديدة (promoted = عدد السنوات) */
  kidsOf_: function(emp) {
    let o = null; try { o = JSON.parse(emp.Kids_JSON || "null"); } catch (e) { o = null; }
    if (!o || !Array.isArray(o.kids)) return [];
    const nonBook = ["جامعي", "خريج", "لم يلتحق"];
    const labels = this.gradesList_().map(g => g.label), yrs = Math.max(0, this.schoolYear_() - Util.num(o.y || this.schoolYear_()));
    return o.kids.map(k => {
      const st = Util.str(k.stage);
      if (nonBook.indexOf(st) !== -1) return Object.assign({}, k, { grade: "", promoted: 0 });
      const i = labels.indexOf(k.grade); if (!yrs || i < 0) return Object.assign({}, k, { promoted: 0 });
      const j = i + yrs, ng = j < labels.length ? labels[j] : "", tr = this.gradeTracks_()[ng] || [];
      return Object.assign({}, k, { grade: ng, track: tr.indexOf(k.track) !== -1 ? k.track : "", graduated: j >= labels.length, promoted: yrs }); });
  },
  saveMyKids: function(empId, kids) {
    const S = this.S(), lists = SYSTEM_CONFIG.CATALOG, grades = this.gradesList_();
    const nonBook = ["جامعي", "خريج", "لم يلتحق"];
    Util.require(Array.isArray(kids) && kids.length <= 15, "الحد الأقصى 15 (أبناء وأقارب).");
    // rel = صلة القرابة لقريب (كتبه تُسجَّل باسمه كمستفيد)، وفارغة لأبناء الموظف
    const clean = kids.map(k => {
      const stage = Util.str(k.stage).slice(0, 30);
      const isNonBook = nonBook.indexOf(stage) !== -1;
      const o = {
        name: Util.str(k.name).replace(/[|<>—]/g, " ").slice(0, 30),
        gender: k.gender === "g" ? "g" : "b",
        grade: isNonBook ? "" : Util.str(k.grade),
        type: isNonBook ? "" : Util.str(k.type),
        track: isNonBook ? "" : Util.str(k.track).slice(0, 40),
        rel: Util.str(k.rel).replace(/[|<>—]/g, " ").slice(0, 20)
      };
      if (stage) o.stage = stage;
      if (k.uni) o.uni = Util.str(k.uni).slice(0, 80);
      if (k.birthDate) o.birthDate = Util.str(k.birthDate).slice(0, 16);
      if (k.graduated && !o.grade) o.graduated = true;
      if (k.coreId && !o.rel) o.coreId = Util.str(k.coreId).slice(0, 40);
      return o;
    });
    clean.forEach((k, i) => Util.require(!k.rel || k.name, "اكتب اسم القريب رقم " + (i + 1) + "."));
    clean.forEach((k, i) => {
      const allowEmptyGrade = k.graduated || nonBook.indexOf(k.stage || "") !== -1 || (!!k.coreId && !k.rel);
      Util.require(allowEmptyGrade || grades.some(g => g.label === k.grade), "اختر صف الابن رقم " + (i + 1) + ".");
      Util.require(!k.type || lists.SCHOOL_TYPES.indexOf(k.type) !== -1, "نوع مدرسة غير صحيح.");
    });
    const emp = DB_Engine.getAllRecords(S.EMPLOYEES).find(e => Util.str(e.Emp_ID) === Util.str(empId));
    Util.require(emp, "الحساب غير موجود.");
    DB_Engine.updateRecordByPK(S.EMPLOYEES, "Emp_ID", empId, { Kids_JSON: JSON.stringify({ y: this.schoolYear_(), kids: clean }) });
    return { success: true, message: "تم حفظ بيانات أبنائك 🎉", kids: clean };
  },
  getEmployeePortalData: function(empId, phaseId, opts) {
    const S = this.S();
    const frozenPh = {}; DB_Engine.getAllRecords(S.PO_SNAPSHOT).forEach(x => { frozenPh[Util.str(x.Phase_ID)] = true; });
    const phases = DB_Engine.getAllRecords(S.PHASES).filter(p => p.Phase_Status !== "Draft" && p.Phase_Status !== "Archived")
      .map(p => Object.assign(p, { Effective_Status: this.effectiveStatus_(p), Booking_Open: this.isBookingOpen_(p), Po_Frozen: !!frozenPh[Util.str(p.Phase_ID)] }));
    const active = (phaseId && phases.find(p => Util.str(p.Phase_ID) === Util.str(phaseId)))
      || phases.find(p => p.Booking_Open) || phases.find(p => p.Effective_Status === "Scheduled") || phases[phases.length - 1] || null;
    const resItems = DB_Engine.getAllRecords(S.RES_ITEMS);
    const snap = this.getStockSnapshot_(resItems);
    // «الأكثر حجزاً»: عدد الموظفين الذين حجزوا كل كتاب (إحصاء مجمّع بلا أي بيانات شخصية)
    const pop = {}; resItems.forEach(i => { if (String(i.Allocation_Status || "").indexOf("Cancelled") === 0) return; (pop[i.Book_ID] = pop[i.Book_ID] || new Set()).add(Util.str(i.Emp_ID)); });
    const books = DB_Engine.getAllRecords(S.BOOKS)
      .filter(b => SYSTEM_CONFIG.BOOKABLE_BOOK_STATUSES.indexOf(b.Book_Status) !== -1 || b.Book_Status === "Pricing")
      .map(b => Object.assign(b, { In_Stock_From_Previous: snap[b.Book_ID] ? Math.max(0, snap[b.Book_ID].free) : 0, Pop: pop[b.Book_ID] ? pop[b.Book_ID].size : 0 }));
    const settings = getSettings_();
    const mine = r => Util.str(r.Emp_ID) === Util.str(empId);
    const emp = DB_Engine.getAllRecords(S.EMPLOYEES).find(mine) || {};
    const out = {
      success: true,
      activePhase: active, phases: phases,
      catalog: { grades: this.gradesList_(), schoolTypes: SYSTEM_CONFIG.CATALOG.SCHOOL_TYPES },
      settings: {
        UNIFIED_EMP_DISCOUNT_PCT: settings.UNIFIED_EMP_DISCOUNT_PCT, MAX_INSTALLMENT_COUNT: FinancialEngine.PLAN_PARTS,
        MIN_DOWN_PAYMENT_PCT: 0, DEFAULT_INSTALLMENT_COUNT: FinancialEngine.PLAN_PARTS,
        MAX_QTY_PER_BOOK: settings.MAX_QTY_PER_BOOK, CASH_ACCOUNT_HOLDER: settings.CASH_ACCOUNT_HOLDER,
        ALLOW_RELATIVE_BOOKING: settings.ALLOW_RELATIVE_BOOKING !== false && String(settings.ALLOW_RELATIVE_BOOKING) !== "false", MAX_RELATIVES: settings.MAX_RELATIVES || 5,
        PICKUP_SCHEDULE: this.myPickup_(active,empId,resItems), GRADE_TRACKS: this.gradeTracks_(),
        EMP_RETURN_WINDOW_DAYS: settings.EMP_RETURN_WINDOW_DAYS || 7, PAY_INSTAPAY: settings.PAY_INSTAPAY || "", PAY_WALLET: settings.PAY_WALLET || "", PAY_INSTAPAY_LINK: settings.PAY_INSTAPAY_LINK || ""
      },
      pubLogos: this.publisherLogos_(), brand: this.brand_(settings), announcements: this.announcements_().filter(a => (!a.until || a.until >= Util.today()) && (!a.phaseId || (active && Util.str(active.Phase_ID) === a.phaseId))),
      employee: {
        installmentAllowed: emp.Installment_Allowed === "" ? true : Util.bool(emp.Installment_Allowed),
        creditLimit: Util.num(emp.Max_Credit_Limit) || settings.DEFAULT_CREDIT_LIMIT,
        kids: this.kidsOf_(emp),
        dept: Util.str(emp.Department),
        editPermitted: Util.bool(emp.Edit_Permitted),
        profile: {
          empId: Util.str(emp.Emp_ID), fullName: Util.str(emp.Full_Name),
          nationalIdLast4: Util.str(emp.National_ID_Last4),
          mobile: Util.str(emp.Mobile), mobile2: Util.str(emp.Mobile2),
          email: Util.str(emp.Email), address: Util.str(emp.Address),
          department: Util.str(emp.Department), jobTitle: Util.str(emp.Job_Title),
          gradeTitle: Util.str(emp.Grade_Title), unionOrg: Util.str(emp.Union_Org),
          memberState: Util.str(emp.Member_State), hireDate: Util.str(emp.Hire_Date),
          retirementDate: Util.str(emp.Retirement_Date), insuranceNo: Util.str(emp.Insurance_No),
          qualification: Util.str(emp.Qualification), specialization: Util.str(emp.Specialization),
          maritalStatus: Util.str(emp.Marital_Status), gender: Util.str(emp.Gender),
          birthDate: Util.str(emp.Birth_Date), monthlyDues: Util.num(emp.Monthly_Dues),
          employmentStatus: Util.str(emp.Employment_Status || "ساري"),
          updatedAt: Util.str(emp.Updated_At)
        },
        gender: (() => { const s = Util.str(emp.National_ID_Last4).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).padStart(4, "0"); const d = /^\d{4}$/.test(s) ? parseInt(s.charAt(2), 10) : NaN; return isNaN(d) ? "" : (d % 2 === 0 ? "F" : "M"); })(),
        budget: (() => { try { return JSON.parse(emp.Cart_Draft || "{}").budget || null; } catch (_) { return null; } })(),
        cartDraft: (() => { try { return JSON.parse(emp.Cart_Draft || "null"); } catch (e) { return null; } })(),
        wishlist: (() => { try { const o = JSON.parse(emp.Cart_Draft || "null"); return (o && o.wishlist && typeof o.wishlist === "object") ? o.wishlist : {}; } catch (e) { return {}; } })()
      },
      myChangeRequests: DB_Engine.getAllRecords(S.EMP_CHANGE_REQUESTS).filter(mine),
      myPaymentClaims: this.paymentClaimsRead_().filter(c => Util.str(c.empId) === Util.str(empId)),
      books: this.sortBooks_(books),
      myReservations: DB_Engine.getAllRecords(S.RES_HEADER).filter(mine),
      myReservationItems: resItems.filter(mine),
      myInvoices: DB_Engine.getAllRecords(S.EMP_INVOICES).filter(mine).map(v => { if (!v.Plan_Exception) return v; let x = {}; try { x = JSON.parse(v.Plan_Exception); } catch (e) {} return Object.assign({}, v, { Plan_Exception: JSON.stringify({ at: x.at || "", months: x.months || 0 }) }); }), // سبب الاستثناء للإدارة فقط
      myInstallments: DB_Engine.getAllRecords(S.INSTALLMENTS).filter(mine),
      myPayments: DB_Engine.getAllRecords(S.EMP_PAYMENTS).filter(p => mine(p) && !Util.bool(p.Is_Voided))
    };
    return this.maskPortalPrices_(out, active, opts);
  },

  // ---------------------------------------------------------------- إخفاء الأسعار عن العضو حتى الفاتورة النهائية
  /** خريطة المراحل المخفية أسعارها: { phaseId: { hidden: true, revealedAt: "", by: "" } } */
  hiddenPricePhases_: function() {
    try { const o = JSON.parse(String(getSettings_().HIDE_PRICES_PHASES || "{}")); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; }
  },
  isPriceHidden_: function(phaseId) { const h = this.hiddenPricePhases_()[Util.str(phaseId)]; return !!(h && h.hidden && !h.revealedAt); },
  /** يحذف الأسعار من بيانات بوابة العضو للمراحل المخفية (من الخادم نفسه — لا تصل للمتصفح أصلاً) */
  maskPortalPrices_: function(out, active, opts) {
    if (opts && opts.admin) { out.pricesHidden = false; return out; }
    const map = this.hiddenPricePhases_(), hid = {}, rev = {};
    Object.keys(map).forEach(k => { if (map[k] && map[k].hidden && !map[k].revealedAt) hid[k] = 1; else if (map[k] && map[k].revealedAt) rev[k] = map[k].revealedAt; });
    out.hiddenPricePhases = Object.keys(hid);
    out.revealedPhases = rev;
    out.pricesHidden = !!(active && hid[Util.str(active.Phase_ID)]);
    if (!out.hiddenPricePhases.length) return out;
    const isHid = r => !!hid[Util.str(r.Phase_ID)];
    if (out.pricesHidden) out.books = (out.books || []).map(b => Object.assign({}, b, { Cover_Price: 0, Emp_Selling_Price: 0, Supplier_Discount_Pct: "", Initial_Purchase_Price: "", Standard_Net_Cost: "", Emp_Discount_Pct: "", Volume_Discount_Share_Pct: "", Price_Hidden: true }));
    out.myReservations = (out.myReservations || []).map(h => isHid(h) ? Object.assign({}, h, { Total_Cover_Value: 0, Total_Emp_Value: 0, Calculated_Down_Payment: 0, Installment_Value: 0, Invoice_Adjustment: 0, Price_Hidden: true }) : h);
    out.myReservationItems = (out.myReservationItems || []).map(i => isHid(i) ? Object.assign({}, i, { Unit_Cover_Price: 0, Unit_Emp_Price: 0, Total_Emp_Line_Amount: 0, Price_Hidden: true }) : i);
    // الفاتورة والأقساط والمدفوعات لا تظهر إلا بعد الإصدار النهائي
    out.myInvoices = (out.myInvoices || []).filter(v => !isHid(v));
    const invOk = {}; out.myInvoices.forEach(v => invOk[Util.str(v.Emp_Inv_ID)] = 1);
    const invHid = id => { const s = Util.str(id); return !invOk[s] && /^EINV-/.test(s) && !!hid[s.replace(/^EINV-/, "").split("-").slice(0, -1).join("-")]; };
    out.myInstallments = (out.myInstallments || []).filter(i => !invHid(i.Emp_Inv_ID));
    out.myPayments = (out.myPayments || []).filter(p => !invHid(p.Emp_Inv_ID));
    return out;
  },
  /** تشغيل/إيقاف إخفاء الأسعار لمرحلة */
  setPhasePriceVisibility: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const ph = this.getPhase_(Util.str(payload.phaseId)), pid = Util.str(ph.Phase_ID);
      const map = this.hiddenPricePhases_(), hide = Util.bool(payload.hide);
      if (hide) map[pid] = { hidden: true, revealedAt: "", by: Util.actor(session), at: Util.now() }; else delete map[pid];
      this.upsertSettingRow_(session, "HIDE_PRICES_PHASES", JSON.stringify(map), "JSON", "مراحل أسعارها مخفية عن العضو حتى إصدار الفاتورة النهائية");
      DB_Engine.logAudit(session.userId, session.role, "Pricing", hide ? "HIDE_PHASE_PRICES" : "SHOW_PHASE_PRICES", pid, null, map[pid] || null);
      return { success: true, message: hide ? "الأسعار مخفية عن الأعضاء في «" + ph.Phase_Name + "» — يمكنك إظهارها في أي وقت، وستظهر تلقائياً عند إصدار الفواتير." : "الأسعار ظاهرة للأعضاء الآن في «" + ph.Phase_Name + "» — يمكنك إخفاؤها مجدداً في أي وقت." };
    });
  },
  /** إصدار الفاتورة النهائية: بعد التوزيع فقط — يعيد حساب الفواتير بالأسعار الحالية ثم يُظهر الأسعار للعضو */
  revealPhasePrices: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), ph = this.getPhase_(Util.str(payload.phaseId)), pid = Util.str(ph.Phase_ID);
      Util.require(!this.isBookingOpen_(ph), "أغلق الحجز وشغّل التوزيع أولاً.");
      const items = DB_Engine.getAllRecords(S.RES_ITEMS).filter(i => Util.str(i.Phase_ID) === pid && !this.isCancelledItem_(i));
      Util.require(items.some(i => Util.num(i.Allocated_Qty) > 0 || Util.num(i.Delivered_Qty) > 0 || Util.str(i.Allocation_Status) !== "Pending"), "لم يتم التوزيع في هذه المرحلة بعد — شغّل التوزيع أولاً.");
      const noPrice = items.filter(i => !(Util.num(i.Unit_Emp_Price) > 0));
      Util.require(!noPrice.length || Util.bool(payload.force), "فيه " + noPrice.length + " بند بدون سعر (كتب لسه «جاري التسعير») — سعّرها الأول أو أكّد الإصدار رغم ذلك.");
      this.syncEmployeeInvoicesForPhase_(pid);
      const map = this.hiddenPricePhases_();
      const nowRev = Util.now();
      map[pid] = Object.assign({ hidden: true }, map[pid] || {}, { revealedAt: nowRev, revealedBy: Util.actor(session) });
      this.upsertSettingRow_(session, "HIDE_PRICES_PHASES", JSON.stringify(map), "JSON", "مراحل أسعارها مخفية عن العضو حتى إصدار الفاتورة النهائية");
      // إعلان تلقائي للأعضاء في المرحلة بأن الفاتورة النهائية صدرت
      try {
        const list = this.announcements_().filter(a => a.id !== "REV-" + pid);
        const d14 = new Date(Date.now() + 14 * 86400000);
        const until = d14.getFullYear() + "-" + String(d14.getMonth() + 1).padStart(2, "0") + "-" + String(d14.getDate()).padStart(2, "0");
        list.unshift({ id: "REV-" + pid, title: "🧾 صدرت الفاتورة النهائية لمرحلة «" + ph.Phase_Name + "»", body: "انتهى التوزيع وأصبحت أسعار كتبك وتفاصيل فاتورتك النهائية ظاهرة الآن في «حجوزاتي» و«مدفوعاتي».", tone: "green", phaseId: pid, until: until, pinned: true, at: nowRev, by: Util.actor(session) });
        this.upsertSettingRow_(session, "ANNOUNCEMENTS", JSON.stringify(list.slice(0, 30)), "JSON", "إعلانات المنظومة للموظفين");
      } catch (e) {}
      // فحص تحذيري لمن تجاوز الحد الائتماني في التقسيط بعد ظهور الأسعار
      const st = getSettings_(), emps = {}, otherRem = {}, hdrs = {};
      DB_Engine.getAllRecords(S.EMPLOYEES).forEach(e => emps[Util.str(e.Emp_ID)] = e);
      DB_Engine.getAllRecords(S.RES_HEADER).filter(h => Util.str(h.Phase_ID) === pid).forEach(h => hdrs[Util.str(h.Emp_ID)] = h);
      DB_Engine.getAllRecords(S.EMP_INVOICES).forEach(v => { if (Util.str(v.Phase_ID) !== pid) otherRem[Util.str(v.Emp_ID)] = (otherRem[Util.str(v.Emp_ID)] || 0) + Math.max(0, Util.num(v.Remaining_Balance)); });
      const overLimit = [];
      DB_Engine.getAllRecords(S.EMP_INVOICES).filter(v => Util.str(v.Phase_ID) === pid).forEach(v => {
        const eid = Util.str(v.Emp_ID), e = emps[eid] || {}, h = hdrs[eid] || {};
        if (Util.str(h.Payment_Method_Selected) !== "INSTALLMENT") return;
        const lim = Util.num(e.Max_Credit_Limit) || Util.num(st.DEFAULT_CREDIT_LIMIT) || 0;
        const tot = Math.max(0, Util.num(v.Remaining_Balance)) + (otherRem[eid] || 0);
        if (lim > 0 && tot > lim + 0.01) overLimit.push({ empId: eid, name: Util.str(e.Full_Name), total: FinancialEngine.roundCurrency(tot), limit: lim });
      });
      const warns = overLimit.length ? ["⚠️ تنبيه للمالية: " + overLimit.length + " عضو تجاوزوا الحد الائتماني في التقسيط بعد الإصدار (منهم: " + overLimit.slice(0, 3).map(x => x.name + " " + x.total + "/" + x.limit).join("، ") + ")."] : [];
      DB_Engine.logAudit(session.userId, session.role, "Pricing", "REVEAL_PHASE_PRICES", pid, null, { items: items.length, unpriced: noPrice.length, overLimit: overLimit.length });
      return { success: true, warnings: warns, overLimit: overLimit, message: "تم إصدار الفواتير النهائية لـ «" + ph.Phase_Name + "» وإرسال إشعار للأعضاء." };
    });
  },

  // ---------------------------------------------------------------- تصفير أسعار تيرم
  /** يصفّر أسعار تيرم (سنة دراسية + تيرم): نسخة احتياطية ← أرشفة قوائم أسعار التيرم ← الكتالوج «جاري التسعير» ← بنود الحجز غير المُسلَّمة في مراحل التيرم بسعر صفر */
  resetTermPrices: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), yr = Util.str(payload.academicYear), tm = Util.str(payload.term);
      Util.require(yr && tm, "حدد السنة الدراسية والتيرم.");
      Util.require(Util.str(payload.confirm) === "تصفير", "اكتب كلمة «تصفير» للتأكيد.");
      const now = Util.now(), actor = Util.actor(session), R = FinancialEngine.roundCurrency;
      const phases = DB_Engine.getAllRecords(S.PHASES).filter(p => Util.str(p.Academic_Year) === yr && Util.str(p.Term) === tm && p.Phase_Status !== "Completed");
      const phIds = {}; phases.forEach(p => phIds[Util.str(p.Phase_ID)] = 1);
      const lists = DB_Engine.getAllRecords(S.PRICE_LISTS).filter(l => Util.str(l.Academic_Year) === yr && Util.str(l.Term) === tm && Util.str(l.Status) !== "Archived");
      const lIds = {}; lists.forEach(l => lIds[Util.str(l.Price_List_ID)] = 1);
      const pItems = DB_Engine.getAllRecords(S.PRICE_ITEMS).filter(i => lIds[Util.str(i.Price_List_ID)]);
      const books = DB_Engine.getAllRecords(S.BOOKS);
      const resetCatalog = payload.resetCatalog !== false;
      // 1) نسخة احتياطية كاملة لما سيتغيّر
      const backup = { at: now, by: actor, academicYear: yr, term: tm,
        books: resetCatalog ? books.map(b => ({ Book_ID: b.Book_ID, Cover_Price: b.Cover_Price, Supplier_Discount_Pct: b.Supplier_Discount_Pct, Initial_Purchase_Price: b.Initial_Purchase_Price, Volume_Discount_Share_Pct: b.Volume_Discount_Share_Pct, Standard_Net_Cost: b.Standard_Net_Cost, Emp_Discount_Pct: b.Emp_Discount_Pct, Emp_Selling_Price: b.Emp_Selling_Price, Book_Status: b.Book_Status })) : [],
        priceLists: lists.map(l => ({ Price_List_ID: l.Price_List_ID, Status: l.Status })), priceItems: pItems.map(i => ({ Price_ID: i.Price_ID, Status: i.Status })) };
      const bkKey = "PRICE_BACKUP_" + yr.replace(/\W+/g, "") + "_" + tm.replace(/\s+/g, "") + "_" + now.replace(/\D/g, "").slice(0, 14);
      this.upsertSettingRow_(session, bkKey, JSON.stringify(backup), "JSON", "نسخة احتياطية قبل تصفير أسعار " + yr + " / " + tm);
      // 2) أرشفة قوائم أسعار التيرم (تبقى للمراجعة)
      pItems.forEach(i => { if (Util.str(i.Status) !== "Superseded") DB_Engine.updateRecordByPK(S.PRICE_ITEMS, "Price_ID", i.Price_ID, { Status: "Archived" }); });
      lists.forEach(l => DB_Engine.updateRecordByPK(S.PRICE_LISTS, "Price_List_ID", l.Price_List_ID, { Status: "Archived", Archived_At: now, Archived_By: actor, Notes: (Util.str(l.Notes) ? l.Notes + " · " : "") + "أُرشفت بتصفير أسعار التيرم" }));
      // 3) الكتالوج: كل كتاب غير ملغى ← «جاري التسعير» بلا سعر
      let nBooks = 0;
      if (resetCatalog) books.forEach(b => {
        if (!Util.str(b.Book_ID) || Util.str(b.Book_Status) === "Discontinued") return;
        if (Util.str(b.Book_Status) === "Pricing" && !Util.num(b.Cover_Price) && !Util.num(b.Emp_Selling_Price)) return;
        DB_Engine.updateRecordByPK(S.BOOKS, "Book_ID", b.Book_ID, { Cover_Price: "", Supplier_Discount_Pct: "", Initial_Purchase_Price: "", Volume_Discount_Share_Pct: "", Standard_Net_Cost: "", Emp_Discount_Pct: "", Emp_Selling_Price: "", Book_Status: "Pricing" });
        nBooks++;
      });
      // 4) بنود الحجز في مراحل التيرم (غير المُسلَّمة) بسعر صفر لحين التسعير الجديد — المُسلَّم لا يُمس
      let nItems = 0; const resIds = {};
      const all = DB_Engine.getAllRecords(S.RES_ITEMS);
      all.forEach(i => {
        if (!phIds[Util.str(i.Phase_ID)] || this.isCancelledItem_(i) || Util.num(i.Delivered_Qty) > 0) return;
        if (!Util.num(i.Unit_Emp_Price) && !Util.num(i.Unit_Cover_Price) && !Util.str(i.Price_ID)) return;
        i.Unit_Emp_Price = 0; i.Unit_Cover_Price = 0; i.Total_Emp_Line_Amount = 0; i.Price_ID = "";
        resIds[Util.str(i.Res_ID)] = 1; nItems++;
      });
      if (nItems) {
        DB_Engine.overwriteTableData(S.RES_ITEMS, all);
        const hdrs = {}; DB_Engine.getAllRecords(S.RES_HEADER).forEach(h => hdrs[Util.str(h.Res_ID)] = h);
        Object.keys(resIds).forEach(rid => {
          const mineI = all.filter(i => Util.str(i.Res_ID) === rid && !this.isCancelledItem_(i));
          DB_Engine.updateRecordByPK(S.RES_HEADER, "Res_ID", rid, {
            ...this.planTotals_(hdrs[rid], mineI.reduce((a, i) => a + Util.num(i.Requested_Qty) * Util.num(i.Unit_Emp_Price), 0)),
            Total_Cover_Value: R(mineI.reduce((a, i) => a + Util.num(i.Requested_Qty) * Util.num(i.Unit_Cover_Price), 0)) });
        });
        Object.keys(phIds).forEach(pid => this.syncEmployeeInvoicesForPhase_(pid));
      }
      DB_Engine.logAudit(session.userId, session.role, "Pricing", "RESET_TERM_PRICES", yr + "/" + tm, null, { backup: bkKey, lists: lists.length, priceItems: pItems.length, books: nBooks, resItems: nItems, phases: Object.keys(phIds) });
      return { success: true, backupKey: bkKey, lists: lists.length, books: nBooks, resItems: nItems,
        message: "تم تصفير أسعار " + yr + " / " + tm + ": أرشفة " + lists.length + " قائمة أسعار، " + nBooks + " كتاب بقى «جاري التسعير»، و" + nItems + " بند حجز بسعر صفر لحين التسعير الجديد. النسخة الاحتياطية: " + bkKey + ". أول ما تسعّر الكتب من جديد الأسعار هتتطبق تلقائياً على الحجوزات." };
    });
  },

  getAdminDashboardFullData: function() {
    const S = this.S();
    const resItems = DB_Engine.getAllRecords(S.RES_ITEMS);
    const phases = DB_Engine.getAllRecords(S.PHASES).map(p => Object.assign(p, { Effective_Status: this.effectiveStatus_(p), Booking_Open: this.isBookingOpen_(p) }));
    return {
      catalog: this.catalogLists_(),
      acl: effectiveAcl_(),
      brand: this.brand_(), announcements: this.announcements_(),
      success: true,
      settings: DB_Engine.getAllRecords(S.SETTINGS),
      pickupSchedules: this.schedules_(), settingsMap: getSettings_(), pubLogos: this.publisherLogos_(),
      employees: DB_Engine.getAllRecords(S.EMPLOYEES),
      empChangeRequests: DB_Engine.getAllRecords(S.EMP_CHANGE_REQUESTS),
      paymentClaims: this.paymentClaimsRead_(),
      users: DB_Engine.getAllRecords(S.USERS).map(u => ({ User_ID: u.User_ID, Username: u.Username, Role: u.Role, Is_Active: u.Is_Active, Must_Change_Password: u.Must_Change_Password, Last_Login: u.Last_Login })),
      suppliers: DB_Engine.getAllRecords(S.SUPPLIERS),
      books: (() => {
        const main = this.mainSupplier_(), mid = main ? Util.str(main.Supplier_ID) : "";
        const all = DB_Engine.getAllRecords(S.BOOKS).map(b => mid && Util.str(b.Supplier_ID) !== mid ? Object.assign({}, b, { Supplier_ID: mid }) : b);
        return this.sortBooks_(all);
      })(),
      phases: phases,
      resHeaders: DB_Engine.getAllRecords(S.RES_HEADER),
      resItems: resItems,
      poSnapshots: DB_Engine.getAllRecords(S.PO_SNAPSHOT),
      supInvHeaders: DB_Engine.getAllRecords(S.SUP_INV_HEADER),
      supInvItems: DB_Engine.getAllRecords(S.SUP_INV_ITEMS),
      inventoryLedger: DB_Engine.getAllRecords(S.INVENTORY),
      deliveryReturns: DB_Engine.getAllRecords(S.DELIVERY_RETURNS),
      empInvoices: DB_Engine.getAllRecords(S.EMP_INVOICES),
      installments: DB_Engine.getAllRecords(S.INSTALLMENTS),
      empPayments: DB_Engine.getAllRecords(S.EMP_PAYMENTS),
      supLedger: DB_Engine.getAllRecords(S.SUP_LEDGER),
      expenses: DB_Engine.getAllRecords(S.EXPENSES),
      cashClosings: DB_Engine.getAllRecords(S.CASH_CLOSINGS),
      priceLists: DB_Engine.getAllRecords(S.PRICE_LISTS),
      priceItems: DB_Engine.getAllRecords(S.PRICE_ITEMS),
      trackCurriculum: DB_Engine.getAllRecords(S.TRACK_CURRICULUM),
      stockMap: this.getStockSnapshot_(resItems),
      returnPool: this.returnPool_(resItems), returnTerms: this.supplierReturnTerms_("")
    };
  },

  // --------------------------------------------------------------------------
  // الحجز بشرائح وقت الحجز
  // --------------------------------------------------------------------------

  /**
   * حفظ استمارة الحجز. كل زيادة في كمية كتاب تُضاف كشريحة جديدة بختم وقت جديد،
   * وتحتفظ النسخ الأقدم بوقت حجزها. التخفيض يُلغي من أحدث شريحة أولاً.
   */
  saveEmployeeReservation: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const settings = getSettings_();
      const isEmpPortal = session.userType === "EMPLOYEE";
      const empId = Util.str(isEmpPortal ? session.empId : payload.empId);
      Util.require(empId, "حدد الموظف.");
      const emp = DB_Engine.getAllRecords(S.EMPLOYEES).find(e => Util.str(e.Emp_ID) === empId);
      Util.require(emp, "الموظف غير مسجل.");
      Util.require(!AuthEngine.isEmployeeBlocked_(emp) && AuthEngine.employeeCategory_(emp) !== "deceased", "حساب الموظف موقوف.");

      const phaseId = Util.str(payload.phaseId);
      const phase = this.getPhase_(phaseId);
      // الموظف يحجز أثناء فترة الحجز فقط؛ الإدارة تعدّل في أي وقت قبل إغلاق المرحلة نهائياً
      if (isEmpPortal && !this.isBookingOpen_(phase)) throw new Error("فترة الحجز لهذه المرحلة مغلقة.");
      if (!isEmpPortal) Util.require(!["Completed","Archived"].includes(phase.Phase_Status), "المرحلة مغلقة نهائياً ولا تقبل تعديل الحجوزات.");

      // تجميع الطلب لكل كتاب
      // المفتاح = الكتاب + المستفيد ("" = العضو وأبناؤه، أو اسم القريب وصلته)
      const SEP = "\u0001", keyOf = (b, ben) => b + SEP + ben, bookOf = k => k.split(SEP)[0], benOf = k => k.split(SEP)[1] || "";
      const allowRel = settings.ALLOW_RELATIVE_BOOKING !== false && String(settings.ALLOW_RELATIVE_BOOKING) !== "false";
      const wanted = {}, trackOfKey = {};
      (payload.items || []).forEach(r => {
        const b = Util.str(r.bookId), q = parseInt(r.qty, 10) || 0;
        const ben = Util.str(r.beneficiary).replace(/\s+/g, " ").slice(0, 80);
        const trk = Util.str(r.track).slice(0, 60);
        if (b && q > 0) {
          const k = keyOf(b, ben);
          wanted[k] = (wanted[k] || 0) + q;
          if (trk) trackOfKey[k] = trk;
        }
      });
      // أبناء الموظف («… — ابن/ابنة») ليسوا أقارب: لا يحتاجون إذن حجز الأقارب ولا يُحسبون في حده
      const ownKid = b => /\s—\s(ابن|ابنة)$/.test(b);
      const bens = {}; Object.keys(wanted).forEach(k => { if (benOf(k) && !ownKid(benOf(k))) bens[benOf(k)] = 1; });
      if (Object.keys(bens).length) {
        Util.require(allowRel || !isEmpPortal, "الحجز للأقارب غير متاح حالياً.");
        Util.require(Object.keys(bens).length <= (settings.MAX_RELATIVES || 5), "الحد الأقصى للأقارب " + (settings.MAX_RELATIVES || 5) + ".");
      }

      const booksMap = {};
      DB_Engine.getAllRecords(S.BOOKS).forEach(b => booksMap[Util.str(b.Book_ID)] = b);
      const allowedGrades = Util.str(phase.Allowed_Grades);
      const gradeList = (allowedGrades && allowedGrades !== "ALL") ? allowedGrades.split(/[,،]/).map(s => s.trim()) : null;
      const maxPerBook = settings.MAX_QTY_PER_BOOK || 3;

      Object.keys(wanted).forEach(key => {
        const bId = bookOf(key);
        const book = booksMap[bId];
        Util.require(book, "الكتاب كود " + bId + " غير موجود.");
        // «جاري التسعير» قابل للحجز: يُثبَّت سعره في البند عند التوزيع (بعد وصول فاتورة المكتبة)
        Util.require(book.Book_Status === "Pricing" || SYSTEM_CONFIG.BOOKABLE_BOOK_STATUSES.indexOf(book.Book_Status) !== -1, "الكتاب (" + book.Book_Name + ") غير متاح للحجز حالياً.");
        if (gradeList) Util.require(gradeList.indexOf(Util.str(book.Grade)) !== -1, "الكتاب (" + book.Book_Name + ") ليس ضمن صفوف هذه المرحلة.");
        Util.require(wanted[key] <= maxPerBook, "أقصى عدد من نفس الكتاب " + maxPerBook + " (" + book.Book_Name + ")" + (benOf(key) ? " لـ " + benOf(key) : "") + ".");
      });

      const nowStr = Util.nowPrecise();
      const allHeaders = DB_Engine.getAllRecords(S.RES_HEADER);
      const allItems = DB_Engine.getAllRecords(S.RES_ITEMS);
      const existingHeader = allHeaders.find(h => Util.str(h.Emp_ID) === empId && Util.str(h.Phase_ID) === phaseId);
      const resId = existingHeader ? existingHeader.Res_ID : ("RES-" + phaseId + "-" + empId);
      // R02: منع الكتابة فوق نسخة أحدث. baseRev = Last_Modified_At الذي بنى عليه الجهاز سلته، opId = معرّف ثابت لمحاولة الحفظ.
      // (العملاء القدامى والإدارة لا يرسلون baseRev فيُطبَّق السلوك السابق)
      const opId = Util.str(payload.opId).slice(0, 80);
      if (opId && existingHeader && Util.str(existingHeader.Last_Op_ID) === opId) {
        return { success: true, duplicate: true, resId: resId, warnings: [], message: "حجزك محفوظ بالفعل (نفس العملية وصلت مرتين ولم تُسجَّل مرة ثانية)." };
      }
      if (payload.baseRev !== undefined && payload.baseRev !== null) {
        const curRev = existingHeader ? Util.str(existingHeader.Last_Modified_At) : "";
        if (Util.str(payload.baseRev) !== curRev) {
          const e = new Error("حجزك اتعدّل من جهاز تاني أو من الإدارة بعد ما فتحت الصفحة — حدّث الصفحة وراجع سلتك قبل الحفظ، علشان ما يضيعش أي تعديل.");
          e.conflict = true; throw e;
        }
      }
      const mine = allItems.filter(i => Util.str(i.Res_ID) === resId);
      const others = allItems.filter(i => Util.str(i.Res_ID) !== resId);

      const byBook = {};
      mine.forEach(i => { const k = keyOf(Util.str(i.Book_ID), Util.str(i.Beneficiary)); (byBook[k] = byBook[k] || []).push(i); });
      const maxTr = {}; mine.forEach(i => { const b = Util.str(i.Book_ID); maxTr[b] = Math.max(maxTr[b] || 0, Util.num(i.Tranche_No)); });
      const audit = [];
      const logA = (bId, type, oldQ, newQ, ts, rule, ben) => audit.push({
        Log_ID: "RLOG-" + new Date().getTime() + "-" + audit.length, Res_ID: resId, Emp_ID: empId, Book_ID: bId,
        Action_Type: type, Old_Qty: oldQ, New_Qty: newQ, Priority_Timestamp_Applied: ts, Action_Timestamp: nowStr, Rule_Applied: rule + (ben ? " — لـ " + ben : "") + (isEmpPortal ? "" : " — بواسطة الإدارة (" + Util.actor(session) + ")")
      });

      const result = [];
      const allBooks = Object.keys(Object.assign({}, byBook, wanted));
      allBooks.forEach(key => {
        const bId = bookOf(key), ben = benOf(key);
        const tranches = (byBook[key] || []).slice().sort((a, b) => String(a.Priority_Timestamp).localeCompare(String(b.Priority_Timestamp)) || Util.num(a.Tranche_No) - Util.num(b.Tranche_No));
        const oldTotal = tranches.reduce((s, t) => s + Util.num(t.Requested_Qty), 0);
        const newTotal = wanted[key] || 0;
        const book = booksMap[bId];
        const trk = trackOfKey[key] || "";
        const resolved = this.resolveBookPrice_(bId, book, Util.str(phase.Academic_Year), Util.str(phase.Term), trk);
        const unitEmp = resolved.empPrice;

        if (newTotal > oldTotal) {
          const nextNo = (maxTr[bId] = (maxTr[bId] || 0) + 1);
          tranches.push({
            Res_Item_ID: resId + "-" + bId + "-T" + nextNo, Res_ID: resId, Phase_ID: phaseId, Emp_ID: empId, Book_ID: bId,
            Priority_Timestamp: nowStr, Requested_Qty: newTotal - oldTotal, Allocated_Qty: 0, Delivered_Qty: 0, Returned_Qty: 0,
            Net_Billable_Qty: 0, Unit_Cover_Price: resolved.coverPrice, Unit_Emp_Price: unitEmp, Total_Emp_Line_Amount: 0,
            Allocation_Status: "Pending", Unallocated_Reason: "", Is_Manual_Exception: false, Exception_By: "", Exception_Reason: "",
            Tranche_No: nextNo, Carried_From_Item_ID: "", Beneficiary: ben,
            Academic_Year: resolved.academicYear, Term: resolved.term, Track: resolved.track, Price_ID: resolved.priceId
          });
          logA(bId, oldTotal === 0 ? "ADD_NEW" : "INCREASE_QTY", oldTotal, newTotal, nowStr,
            oldTotal === 0 ? "حجز جديد بختم وقت أولي" : "زيادة: النسخ الإضافية بختم وقت جديد، والنسخ السابقة تحتفظ بوقت حجزها", ben);
        } else if (newTotal < oldTotal) {
          let toRemove = oldTotal - newTotal;
          for (let k = tranches.length - 1; k >= 0 && toRemove > 0; k--) {
            const t = tranches[k];
            const floor = Util.num(t.Delivered_Qty);
            const canCut = Math.max(0, Util.num(t.Requested_Qty) - floor);
            const cut = Math.min(canCut, toRemove);
            t.Requested_Qty = Util.num(t.Requested_Qty) - cut;
            t.Allocated_Qty = Math.min(Util.num(t.Allocated_Qty), t.Requested_Qty);
            toRemove -= cut;
          }
          Util.require(toRemove === 0, "لا يمكن تخفيض كمية كتاب سبق تسليمه.");
          logA(bId, newTotal === 0 ? "REMOVE_ITEM" : "DECREASE_QTY", oldTotal, newTotal, "",
            "تخفيض من أحدث شريحة أولاً، والشرائح الأقدم تحتفظ بوقت حجزها", ben);
        }
        tranches.forEach(t => {
          if (Util.num(t.Requested_Qty) > 0) {
            t.Unit_Emp_Price = Util.num(t.Unit_Emp_Price) || unitEmp;
            t.Total_Emp_Line_Amount = Util.num(t.Requested_Qty) * Util.num(t.Unit_Emp_Price);
            result.push(t);
          }
        });
      });

      // القيم والسداد
      let totalCover = 0, totalEmp = 0;
      result.forEach(t => { totalCover += Util.num(t.Requested_Qty) * Util.num(t.Unit_Cover_Price); totalEmp += Util.num(t.Requested_Qty) * Util.num(t.Unit_Emp_Price); });

      const method = Util.str(payload.paymentMethod) || "INSTALLMENT";
      Util.require(["INSTALLMENT", "CASH", "WALLET", "INSTAPAY", "PAYROLL"].indexOf(method) !== -1, "طريقة سداد غير معروفة.");
      // التقسيط: دفعتان بلا مقدم — متساويتان أو الأولى بمبلغ محدد. استثناء المدير (أكثر من شهرين) يبقى كما هو عند تعديل الحجز
      let planType = FinancialEngine.planType(payload.downPaymentType);
      let firstAmount = planType === "FIRST_FIXED" ? FinancialEngine.roundCurrency(payload.downPaymentInput) : 0;
      const prevCount = existingHeader && existingHeader.Payment_Method_Selected === "INSTALLMENT" ? Util.num(existingHeader.Installment_Count) : 0;
      let instCount = Math.max(FinancialEngine.PLAN_PARTS, prevCount);
      const warnings = [];

      let plan;
      // الأسعار مخفية عن العضو في هذه المرحلة: لا تُفحص المبالغ (تُراجَع عند إصدار الفاتورة النهائية)
      const hidePx = isEmpPortal && this.isPriceHidden_(phaseId);
      if (method === "INSTALLMENT" && result.length > 0) {
        Util.require(emp.Installment_Allowed === "" ? true : Util.bool(emp.Installment_Allowed), "التقسيط غير متاح لهذا الموظف. اختر الدفع الكامل.");
        const allPriced = !result.some(x => !Util.num(x.Unit_Emp_Price));
        if (planType === "FIRST_FIXED" && (hidePx || !totalEmp)) { planType = "EQUAL"; firstAmount = 0; } // لا مبلغ يُحدَّد قبل ظهور السعر
        if (planType === "FIRST_FIXED") {
          Util.require(firstAmount > 0, "اكتب قيمة القسط الأول.");
          Util.require(!allPriced || firstAmount < totalEmp, "القسط الأول (" + firstAmount + " ج.م) لازم يكون أقل من إجمالي الحجز (" + totalEmp + " ج.م) — أو اختر الدفع كاش.");
        }
        plan = FinancialEngine.installmentPlan(totalEmp, planType, firstAmount, FinancialEngine.monthlyDates(phase.Delivery_Start_Date, instCount, 0));
        // الحد الائتماني: المؤجل في هذا الحجز + المتبقي على الموظف من مراحل أخرى
        const limit = Util.num(emp.Max_Credit_Limit) || settings.DEFAULT_CREDIT_LIMIT || 0;
        const otherOpen = DB_Engine.getAllRecords(S.EMP_INVOICES)
          .filter(i => Util.str(i.Emp_ID) === empId && Util.str(i.Phase_ID) !== phaseId)
          .reduce((s, i) => s + Math.max(0, Util.num(i.Remaining_Balance)), 0);
        if (limit > 0 && !hidePx) {
          Util.require(plan.remainingToInstall + otherOpen <= limit,
            "تجاوز الحد الائتماني (" + limit + " ج.م). المؤجل الحالي " + plan.remainingToInstall + " والمتبقي عليك من مراحل سابقة " + otherOpen + ".");
        }
      } else {
        instCount = method === "INSTALLMENT" ? instCount : 0;
        plan = FinancialEngine.cashPlan(totalEmp, phase.Delivery_Start_Date);
      }
      const overdue = this.overdueForEmployee_(empId, null);
      if (overdue > 0) warnings.push("عليك أقساط متأخرة بقيمة " + overdue + " ج.م من مراحل سابقة، وقد يُمنع التسليم حتى سدادها.");

      const headerObj = {
        Res_ID: resId, Phase_ID: phaseId, Emp_ID: empId,
        Created_At: existingHeader ? existingHeader.Created_At : nowStr, Last_Modified_At: nowStr,
        Payment_Method_Selected: method, Down_Payment_Type: method === "INSTALLMENT" ? planType : "PERCENTAGE",
        // طريقة الدفع الفعلية (نقداً/إنستاباي/محفظة) — في التقسيط هي طريقة دفع الأقساط
        Payment_Channel: ["CASH", "INSTAPAY", "WALLET"].indexOf(Util.str(payload.paymentChannel)) !== -1 ? Util.str(payload.paymentChannel) : (method !== "INSTALLMENT" ? method : Util.str(existingHeader && existingHeader.Payment_Channel)),
        Down_Payment_Input: method === "INSTALLMENT" ? firstAmount : 100, Calculated_Down_Payment: plan.downPaymentAmount,
        Installment_Count: instCount, Installment_Value: method === "INSTALLMENT" ? plan.averageInstallmentValue : 0,
        Total_Cover_Value: FinancialEngine.roundCurrency(totalCover), Total_Emp_Value: totalEmp,
        Res_Status: result.length > 0 ? "Active" : "Cancelled",
        Last_Op_ID: opId || "",
        Created_By: existingHeader ? (existingHeader.Created_By || "") : (isEmpPortal ? "" : Util.actor(session))
      };

      if (existingHeader) DB_Engine.updateRecordByPK(S.RES_HEADER, "Res_ID", resId, headerObj);
      else if (result.length > 0) DB_Engine.insertRecordsBatch(S.RES_HEADER, [headerObj]);
      else throw new Error("لم تقم باختيار أي كتاب.");

      DB_Engine.overwriteTableData(S.RES_ITEMS, others.concat(result));
      if (audit.length) DB_Engine.insertRecordsBatch(S.RES_AUDIT, audit);
      // إن صدرت فاتورة لهذا الموظف في المرحلة تُحدَّث فوراً بعد تعديل الحجز
      if (DB_Engine.getAllRecords(S.EMP_INVOICES).some(i => Util.str(i.Emp_ID) === empId && Util.str(i.Phase_ID) === phaseId)) this.syncEmployeeInvoicesForPhase_(phaseId);
      DB_Engine.logAudit(session.userId || empId, session.role, "Reservations", isEmpPortal ? "SAVE_RESERVATION" : "SAVE_RESERVATION_ON_BEHALF", resId, existingHeader, headerObj);

      return {
        success: true, resId: resId,
        message: result.length ? (isEmpPortal ? "تم حفظ حجزك بنجاح وتوثيق وقت حجز كل كتاب." : "تم حفظ حجز الموظف (" + emp.Full_Name + ") وتوثيق وقت حجز كل كتاب.") : (isEmpPortal ? "تم إلغاء حجزك بالكامل." : "تم إلغاء حجز الموظف بالكامل."),
        warnings: warnings,
        reservationHeader: hidePx ? Object.assign({}, headerObj, { Total_Cover_Value: 0, Total_Emp_Value: 0, Calculated_Down_Payment: 0, Installment_Value: 0, Price_Hidden: true }) : headerObj,
        reservationItems: hidePx ? result.map(t => Object.assign({}, t, { Unit_Cover_Price: 0, Unit_Emp_Price: 0, Total_Emp_Line_Amount: 0, Price_Hidden: true })) : result,
        installmentPlan: hidePx ? { hidden: true } : plan, pricesHidden: hidePx
      };
    });
  },

  // --------------------------------------------------------------------------
  // المراحل والإعدادات والكتالوج
  // --------------------------------------------------------------------------

  savePhase: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const phases = DB_Engine.getAllRecords(S.PHASES);
      const pId = Util.str(payload.phaseId) || ("PH-" + ("0" + (phases.reduce((m, p) => Math.max(m, parseInt(String(p.Phase_ID).replace(/\D/g, ""), 10) || 0), 0) + 1)).slice(-2));
      const existing = phases.find(p => Util.str(p.Phase_ID) === pId);
      Util.require(Util.str(payload.phaseName), "أدخل اسم المرحلة.");
      const st = Util.str(payload.startDate), en = Util.str(payload.endDate);
      if (st && en) Util.require(st <= en, "تاريخ نهاية الحجز يجب أن يكون بعد البداية.");
      const d10 = v => Util.str(v).slice(0, 10), today = Util.today(), dlv = d10(payload.deliveryStartDate || (existing ? existing.Delivery_Start_Date : ""));
      if (!existing && en) Util.require(d10(en) >= today, "نهاية الحجز لازم تكون النهارده أو بعد كده — مينفعش مرحلة جديدة تبدأ مقفولة.");
      if (dlv && en) Util.require(dlv >= d10(en), "بداية التسليم لازم تكون بعد قفل الحجز (" + d10(en) + ") — الكتب بتتوزع بعد ما الحجز يقفل.");
      if (st && en) { const clash = phases.find(p => Util.str(p.Phase_ID) !== pId && p.Start_DateTime && p.End_DateTime && d10(st) <= d10(p.End_DateTime) && d10(en) >= d10(p.Start_DateTime) && ["Open", "Scheduled", "Draft", ""].indexOf(Util.str(p.Phase_Status)) !== -1); // التداخل يُمنع بين مرحلتين حجزهما مفتوح بس
        Util.require(!clash, "فترة الحجز متداخلة مع «" + (clash && clash.Phase_Name) + "» (" + (clash && d10(clash.Start_DateTime)) + " ← " + (clash && d10(clash.End_DateTime)) + ") — خلي كل مرحلة في فترة لوحدها."); }
      const obj = {
        Phase_ID: pId, Phase_Name: payload.phaseName,
        Start_DateTime: st.length === 10 ? st + " 00:00:00" : st,
        End_DateTime: en.length === 10 ? en + " 23:59:59" : en,
        Order_Send_Date: payload.orderSendDate || (existing ? existing.Order_Send_Date : ""),
        Expected_Supply_Date: payload.expectedSupplyDate || (existing ? existing.Expected_Supply_Date : ""),
        Delivery_Start_Date: payload.deliveryStartDate || (existing ? existing.Delivery_Start_Date : ""),
        Allowed_Grades: payload.allowedGrades || "ALL",
        Phase_Status: payload.phaseStatus || (existing ? existing.Phase_Status : "Open"),
        Manual_Override: Util.bool(payload.manualOverride),
        Academic_Year: Util.str(payload.academicYear) || (existing ? Util.str(existing.Academic_Year) : ""),
        Term: Util.str(payload.term) || (existing ? Util.str(existing.Term) : "")
      };
      if (obj.Phase_Status !== "Open") obj.Manual_Override = false;
      if (existing && obj.Phase_Status !== "Open" && obj.Phase_Status !== "Draft") this.guardCarry_(obj);
      if (existing) DB_Engine.updateRecordByPK(S.PHASES, "Phase_ID", pId, obj);
      else DB_Engine.insertRecordsBatch(S.PHASES, [obj]);
      DB_Engine.logAudit(session.userId, session.role, "Phases", "SAVE_PHASE", pId, existing, obj);
      return { success: true, message: "تم حفظ المرحلة (" + pId + ")." + this.processCarry_(session,obj) };
    });
  },

  /** حذف مرحلة: مسموح فقط إن لم يرتبط بها أي سجل (حجوزات، فواتير، توريد، مخزن، تسليم، مصروفات…) */
  deletePhase: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const phase = this.getPhase_(payload.phaseId);
      const pId = Util.str(phase.Phase_ID);
      const used = [];
      getDatabaseSchemaDefinition_().forEach(t => {
        if (t.name === S.PHASES || t.headers.indexOf("Phase_ID") === -1) return;
        const c = DB_Engine.getAllRecords(t.name).filter(r => Util.str(r.Phase_ID) === pId).length;
        if (c) used.push(t.name.replace(/^\d+_/, "") + " (" + c + ")");
      });
      Util.require(!used.length, "لا يمكن حذف المرحلة " + pId + " لارتباطها بسجلات: " + used.join("، ") + ". يمكنك إغلاقها بدلاً من الحذف.");
      DB_Engine.overwriteTableData(S.PHASES, DB_Engine.getAllRecords(S.PHASES).filter(p => Util.str(p.Phase_ID) !== pId));
      DB_Engine.logAudit(session.userId, session.role, "Phases", "DELETE_PHASE", pId, phase, null);
      return { success: true, message: "تم حذف المرحلة (" + (phase.Phase_Name || pId) + ")." };
    });
  },

  setPhaseStatus: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const phase = this.getPhase_(payload.phaseId);
      const st = Util.str(payload.status);
      Util.require(SYSTEM_CONFIG.PHASE_STATUSES.indexOf(st) !== -1, "حالة غير معروفة.");
      if (st !== "Open" && st !== "Draft") this.guardCarry_(phase);
      if (st === "Completed") {
        const items = DB_Engine.getAllRecords(S.RES_ITEMS).filter(i => Util.str(i.Phase_ID) === Util.str(phase.Phase_ID) && !this.isCancelledItem_(i));
        const pendingDelivery = items.reduce((s, i) => s + Math.max(0, Util.num(i.Allocated_Qty) - Util.num(i.Delivered_Qty)), 0);
        Util.require(pendingDelivery === 0, "لا يمكن إغلاق المرحلة: يوجد " + pendingDelivery + " نسخة مخصصة لم تُسلَّم بعد.");
      }
      const upd = { Phase_Status: st };
      if (payload.deliveryStartDate) upd.Delivery_Start_Date = payload.deliveryStartDate;
      if (st !== "Open") upd.Manual_Override = false;
      DB_Engine.updateRecordByPK(S.PHASES, "Phase_ID", phase.Phase_ID, upd);
      DB_Engine.logAudit(session.userId, session.role, "Phases", "SET_STATUS", phase.Phase_ID, { Phase_Status: phase.Phase_Status }, upd);
      return { success: true, message: "تم تغيير حالة المرحلة إلى " + st + "." + this.processCarry_(session,this.getPhase_(phase.Phase_ID)) };
    });
  },

  /**
   * سجل التعديلات: آخر الحركات من سجل النظام وسجل بنود الحجز معاً.
   * payload: { module, q, days, empId, limit } — الأحدث أولاً.
   */
  getAuditLog: function(payload) {
    const S = this.S(), p = payload || {};
    const limit = Math.min(1000, Math.max(20, parseInt(p.limit, 10) || 300));
    const since = p.days ? Util.dateStr(new Date(new Date().getTime() - Util.num(p.days) * 86400000)) : "";
    const users = {}; DB_Engine.getAllRecords(S.USERS).forEach(u => { users[Util.str(u.User_ID)] = u.Full_Name; });
    const emps = {}; DB_Engine.getAllRecords(S.EMPLOYEES).forEach(e => { emps[Util.str(e.Emp_ID)] = e.Full_Name; });
    const nameOf = id => users[id] || emps[id] || id;
    const q = Util.str(p.q).toLowerCase(), mod = Util.str(p.module), emp = Util.str(p.empId);
    let out = DB_Engine.getAllRecords(S.AUDIT_TRAIL).map(a => ({ t: Util.str(a.Timestamp), user: nameOf(Util.str(a.User_ID)), uid: Util.str(a.User_ID), role: a.User_Role, module: a.Module_Name, action: a.Action_Performed, key: Util.str(a.Record_Primary_Key), before: a.Before_State_JSON, after: a.After_State_JSON }));
    DB_Engine.getAllRecords(S.RES_AUDIT).forEach(r => out.push({ t: Util.str(r.Action_Timestamp).slice(0, 19), user: nameOf(Util.str(r.Emp_ID)), uid: Util.str(r.Emp_ID), role: "", module: "ReservationItems", action: r.Action_Type, key: Util.str(r.Res_ID), book: r.Book_ID, oldQty: r.Old_Qty, newQty: r.New_Qty, rule: r.Rule_Applied, emp: Util.str(r.Emp_ID) }));
    out = out.filter(a => (!since || a.t >= since) && (!mod || a.module === mod)
      && (!emp || a.uid === emp || a.emp === emp || a.key.indexOf("-" + emp) !== -1)
      && (!q || (a.user + " " + a.action + " " + a.key + " " + (a.book || "") + " " + (a.rule || "")).toLowerCase().indexOf(q) !== -1));
    out.sort((x, y) => y.t < x.t ? -1 : y.t > x.t ? 1 : 0);
    return { success: true, total: out.length, entries: out.slice(0, limit) };
  },

  /** حفظ مصفوفة الصلاحيات: payload.acl = {action: [roles]} */
  saveRolePermissions: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), src = payload.acl || {}, clean = {};
      Object.keys(src).forEach(a => {
        if (!ACTION_ACL[a] || FIXED_ACL.indexOf(a) !== -1) return;
        clean[a] = (Array.isArray(src[a]) ? src[a] : []).filter((r, i, arr) => CUSTOM_ROLES.indexOf(r) !== -1 && arr.indexOf(r) === i);
      });
      const val = JSON.stringify(clean);
      const row = DB_Engine.getAllRecords(S.SETTINGS).find(r => r.Setting_Key === "ROLE_PERMISSIONS");
      const rec = { Setting_Key: "ROLE_PERMISSIONS", Setting_Value: val, Data_Type: "JSON", Description: "صلاحيات الأدوار (تُعدَّل من صفحة الإعدادات ← الصلاحيات)", Updated_At: Util.now(), Updated_By: Util.actor(session) };
      if (row) DB_Engine.updateRecordByPK(S.SETTINGS, "Setting_Key", "ROLE_PERMISSIONS", rec); else DB_Engine.insertRecordsBatch(S.SETTINGS, [rec]);
      DB_Engine.logAudit(session.userId, session.role, "Settings", "SAVE_ROLE_PERMISSIONS", "ROLE_PERMISSIONS", row ? { v: row.Setting_Value } : null, { v: val });
      return { success: true, message: "تم حفظ الصلاحيات، وتسري فوراً على كل المستخدمين." };
    });
  },

/** متابعة طلب التوريد لكل مرحلة ومكتبة: الإرسال، الحالة، الاستلام وطريقته — يُحفظ في إعداد PO_TRACKING مع سجل لكل تغيير */
  savePoTracking: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), phaseId = Util.str(payload.phaseId), supId = Util.str(payload.supplierId), key = phaseId + "|" + supId;
      Util.require(phaseId && supId, "حدد المرحلة والمكتبة.");
      const STATUSES = ["draft", "sent", "confirmed", "preparing", "shipped", "partial", "received"];
      const status = Util.str(payload.status);
      Util.require(STATUSES.indexOf(status) !== -1, "حالة غير معروفة.");
      let row = DB_Engine.getAllRecords(S.SETTINGS).find(r => r.Setting_Key === "PO_TRACKING");
      if (!row) { row = { Setting_Key: "PO_TRACKING", Setting_Value: "{}", Data_Type: "JSON", Description: "متابعة طلبات التوريد (الإرسال/الحالة/الاستلام)" }; DB_Engine.insertRecordsBatch(S.SETTINGS, [row]); }
      let all = {}; try { all = JSON.parse(row.Setting_Value || "{}") || {}; } catch (e) { all = {}; }
      const cur = all[key] || { log: [] }, clip = (v, n) => Util.str(v).slice(0, n), td = Util.today();
      const sa = clip(payload.sentAt, 10) || cur.sentAt || "", ea = clip(payload.expectedAt, 10), ra = clip(payload.receivedAt, 10);
      if (sa) Util.require(sa <= td, "تاريخ الإرسال مينفعش يكون في المستقبل.");
      if (sa && ea) Util.require(ea >= sa, "الموعد المتوقع لازم يكون بعد تاريخ الإرسال.");
      if (ra) { Util.require(ra <= td, "تاريخ الاستلام مينفعش يكون في المستقبل."); if (sa) Util.require(ra >= sa, "تاريخ الاستلام لازم يكون بعد تاريخ الإرسال."); }
      if (["partial", "received"].indexOf(status) !== -1) Util.require(sa, "سجّل تاريخ الإرسال الأول.");
      const next = Object.assign({}, cur, {
        status: status, sentAt: clip(payload.sentAt, 10) || cur.sentAt || "", sentVia: clip(payload.sentVia, 40) || cur.sentVia || "",
        expectedAt: clip(payload.expectedAt, 10), receivedAt: clip(payload.receivedAt, 10), method: clip(payload.method, 40), carrier: clip(payload.carrier, 80),
        cost: Util.num(payload.cost) || 0, receivedBy: clip(payload.receivedBy, 60), notes: clip(payload.notes, 300), updatedAt: Util.now(), updatedBy: Util.actor(session)
      });
      next.log = [{ at: Util.now(), by: Util.actor(session), status: status, note: clip(payload.note || payload.notes, 200) }].concat(cur.log || []).slice(0, 30);
      all[key] = next;
      DB_Engine.updateRecordByPK(S.SETTINGS, "Setting_Key", "PO_TRACKING", { Setting_Value: JSON.stringify(all) });
      DB_Engine.logAudit(session.userId, session.role, "PO", "PO_TRACKING", key, { status: cur.status }, { status: status });
      return { success: true, message: "اتحدّثت متابعة طلب التوريد." };
    });
  },
  saveSetting: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const key = Util.str(payload.key);
      if (key === "PICKUP_SCHEDULE") return this.publishPickup_(session,payload);
      if (key === "RESET_LOCKED") Util.require(Util.bool(payload.value), "القفل يُفتح مرة واحدة من شاشة التصفير فقط.");
      let row = DB_Engine.getAllRecords(S.SETTINGS).find(r => r.Setting_Key === key);
      // إعدادات أُضيفت بعد التشغيل: تُنشأ عند أول حفظ
      const LATE = { GRADE_TRACKS: ["JSON", "شُعب كل صف (علمي/أدبي/بكالوريا…) — قابلة للتعديل"], RESET_LOCKED: ["BOOLEAN", "قفل زر تصفير البيانات بعد الإطلاق"], PAY_INSTAPAY_LINK: ["STRING", "رابط الدفع من تطبيق إنستاباي (ipn.eg) يفتح التطبيق مباشرة"], PAY_INSTAPAY: ["STRING", "عنوان/رقم إنستاباي لتحويل الأقساط"], PAY_WALLET: ["STRING", "رقم المحفظة الإلكترونية لتحويل الأقساط"], PICKUP_SCHEDULE: ["STRING", "مواعيد الاستلام (JSON)"], BOOK_GRADES: ["JSON", "صفوف دراسية إضافية"] };
      if (!row && LATE[key]) { row = { Setting_Key: key, Setting_Value: "", Data_Type: LATE[key][0], Description: LATE[key][1] }; DB_Engine.insertRecordsBatch(S.SETTINGS, [row]); }
      Util.require(row, "إعداد غير معروف: " + key);
      if (key === "BOOK_GRADES" && Util.str(payload.value)) { try { JSON.parse(payload.value); } catch (e) { Util.require(false, "صيغة البيانات غير صحيحة."); } }
      DB_Engine.updateRecordByPK(S.SETTINGS, "Setting_Key", key, { Setting_Value: payload.value, Updated_At: Util.now(), Updated_By: Util.actor(session) });
      DB_Engine.logAudit(session.userId, session.role, "Settings", "SAVE_SETTING", key, { v: row.Setting_Value }, { v: payload.value });
      return { success: true, message: "تم حفظ الإعداد." };
    });
  },

  /**
   * تسجيل ذاتي لمن ليس في MyNekaba: زائر / معاش / شركات التعهيد ← يصبح عضواً في المبادرة فوراً.
   * رقم عضوية من 7 أرقام (6xxxxxx تعهيد، 7xxxxxx زائر، 8xxxxxx معاش) لا يتصادم مع أرقام النقابة (5–6 أرقام).
   * يُحفظ آخر 4 أرقام من القومي فقط. التقسيط مفتوح للمعاش ومغلق للتعهيد والزائر (تفتحه الإدارة من ملف العضو).
   * يُمنع فتح حساب ثانٍ لنفس الشخص بموبايل آخر (القومي كاملاً، أو آخر 4 + الاسمان الأول والثاني).
   */
  registerMember: function(p) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), CAT = { outsource: ["6", "شركات التعهيد"], guest: ["7", "زائر"], retiree: ["8", "معاش"] };
      const cat = CAT[Util.str(p.category)];
      Util.require(cat, "اختر نوع التسجيل.");
      const digits = v => Util.str(v).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
      const name = Util.str(p.name).replace(/\s+/g, " ");
      Util.require(name.split(" ").length >= 3 && name.length <= 80, "اكتب الاسم ثلاثياً على الأقل.");
      const nid = digits(p.nationalId);
      Util.require(nid.length === 14 && /^[23]/.test(nid), "الرقم القومي لازم يكون 14 رقم صحيح.");
      const mobile = AuthEngine.normalizeMobile(p.mobile);
      Util.require(/^01[0125]\d{8}$/.test(mobile), "رقم الموبايل غير صحيح.");
      const org = Util.str(p.org).slice(0, 80);
      Util.require(p.category === "guest" || org.length >= 2, p.category === "outsource" ? "اختر الشركة." : "اكتب آخر جهة عمل.");
      if (p.category === "outsource") Util.require(["Tedata", "IBS", "Proserve", "عقود يومية"].indexOf(org) !== -1, "اختر الشركة من القائمة.");
      const emps = DB_Engine.getAllRecords(S.EMPLOYEES);
      const dup = emps.find(e => AuthEngine.normalizeMobile(e.Mobile) === mobile || (Util.str(e.Mobile2) && AuthEngine.normalizeMobile(e.Mobile2) === mobile));
      if (dup) {
        const dupCat = AuthEngine.employeeCategory_(dup);
        if (dupCat === "deceased") return { success: false, exists: true, message: "هذا الحساب غير متاح للدخول." };
        const CAT_LABEL = { emp: "المصرية للاتصالات", retiree: "معاش / استقالة", outsource: "شركات التعهيد", guest: "زائر" };
        const lbl = CAT_LABEL[dupCat] || dupCat;
        const natOk = Util.str(dup.National_ID_Last4) && nid.slice(-4) === Util.str(dup.National_ID_Last4);
        if (!natOk) return { success: false, exists: true, message: "رقم الموبايل ده مسجّل بالفعل — ادخل من تبويب «دخول» أو تواصل مع الإدارة." };
        const sameCat = dupCat === Util.str(p.category);
        return {
          success: false, exists: true, portalCategory: dupCat, empId: Util.str(dup.Emp_ID),
          message: sameCat
            ? "أنت مسجّل بالفعل في فئة «" + lbl + "» — ادخل من تبويب «دخول» برقمك " + dup.Emp_ID + "."
            : "الموبايل ده مسجّل بالفعل في فئة «" + lbl + "» — ادخل من بوابة «" + lbl + "» برقمك " + dup.Emp_ID + "."
        };
      }
      // منع الحساب المكرر بموبايل آخر: نفس الرقم القومي كاملاً، أو نفس آخر 4 أرقام مع نفس الاسمين الأول والثاني
      const nm2 = v => normArText(v).split(" ").filter(Boolean).slice(0, 2).join(" ");
      const same = emps.find(e => {
        const full = digits(e.National_ID), l4 = digits(e.National_ID_Last4) || full.slice(-4);
        if (full.length === 14 && full === nid) return true;
        return l4 && l4.padStart(4, "0") === nid.slice(-4) && nm2(e.Full_Name) && nm2(e.Full_Name) === nm2(name);
      });
      if (same) {
        const sc = AuthEngine.employeeCategory_(same);
        if (sc === "deceased") return { success: false, exists: true, message: "هذا الحساب غير متاح للدخول." };
        const CAT_LABEL2 = { emp: "المصرية للاتصالات", retiree: "معاش / استقالة", outsource: "شركات التعهيد", guest: "زائر" };
        DB_Engine.logAudit(Util.str(same.Emp_ID), "Self", "Employees", "REGISTER_DUPLICATE_BLOCKED", Util.str(same.Emp_ID), null, { cat: p.category, mobile: mobile });
        return { success: false, exists: true, message: "أنت مسجّل بالفعل في فئة «" + (CAT_LABEL2[sc] || sc) + "» برقم " + same.Emp_ID +
          " — ادخل من تبويبها بالموبايل المسجّل عندنا. لو غيّرت رقم الموبايل تواصل مع الإدارة لتحديثه بدل فتح حساب جديد." };
      }
      const max = emps.map(e => Util.str(e.Emp_ID)).filter(id => id.length === 7 && id[0] === cat[0]).reduce((m, id) => Math.max(m, parseInt(id, 10)), parseInt(cat[0] + "000000", 10));
      const id = String(max + 1);
      DB_Engine.insertRecordsBatch(S.EMPLOYEES, [{ Emp_ID: id, Full_Name: name, National_ID_Last4: nid.slice(-4), Mobile: mobile,
        Department: p.category === "guest" ? (org || "زائر") : org, Job_Title: cat[1], Employment_Status: "ساري", Installment_Allowed: p.category === "retiree", Max_Credit_Limit: 0,
        Notes: "تسجيل ذاتي — " + cat[1], Updated_At: Util.now() }]);
      DB_Engine.logAudit(id, "Self", "Employees", "REGISTER_MEMBER", id, null, { cat: cat[1], name: name });
      const r = AuthEngine.authenticateEmployee(id, nid.slice(-4), mobile);
      if (r.success) { r.newMemberId = id; r.message = "أهلاً بيك! رقم عضويتك " + id + " — احفظه عشان تدخل بيه بعد كده."; }
      return r;
    });
  },

  /** الصفوف الدراسية (الأصلية + أي صفوف إضافية مسجلة في الإعداد BOOK_GRADES) */
  gradesList_: function() {
    const base = SYSTEM_CONFIG.CATALOG.GRADES.slice();
    const seenL = {}, seenC = {};
    base.forEach(g => { seenL[g.label] = 1; seenC[g.code.toUpperCase()] = 1; });
    try {
      const row = DB_Engine.getAllRecords(this.S().SETTINGS).find(r => r.Setting_Key === "BOOK_GRADES");
      const arr = row && row.Setting_Value ? JSON.parse(String(row.Setting_Value)) : [];
      if (Array.isArray(arr)) arr.forEach(g => {
        const label = Util.str(g && g.label), code = Util.str(g && g.code).toUpperCase(), stage = Util.str(g && g.stage) || "مرحلة أخرى";
        if (label && code && !seenL[label] && !seenC[code]) { seenL[label] = 1; seenC[code] = 1; base.push({ code: code, label: label, stage: stage }); }
      });
    } catch (e) { /* */ }
    return base;
  },

  upsertSettingRow_: function(session, key, val, type, desc) {
    const S = this.S(), row = DB_Engine.getAllRecords(S.SETTINGS).find(r => r.Setting_Key === key);
    const rec = { Setting_Key: key, Setting_Value: val, Data_Type: type || "STRING", Description: desc || (row ? row.Description : key), Updated_At: Util.now(), Updated_By: Util.actor(session) };
    if (row) DB_Engine.updateRecordByPK(S.SETTINGS, "Setting_Key", key, rec); else DB_Engine.insertRecordsBatch(S.SETTINGS, [rec]);
  },

  /** قائمة المراحل الدراسية المرنة (من الإعداد BOOK_STAGES + أي مرحلة موجودة في الصفوف) */
  stagesList_: function() {
    const def = ["رياض الأطفال", "المرحلة الابتدائية", "المرحلة الإعدادية", "المرحلة الثانوية"];
    const st = getSettings_();
    let list = [];
    const raw = Util.str(st.BOOK_STAGES);
    if (raw) {
      try { const p = JSON.parse(raw); if (Array.isArray(p)) list = p.map(x => Util.str(x)).filter(Boolean); }
      catch (e) { list = raw.split(/[,،]/).map(x => x.trim()).filter(Boolean); }
    }
    if (!list.length) list = def.slice();
    const seen = {}; list.forEach(s => seen[s] = 1);
    this.gradesList_().forEach(g => { if (g.stage && !seen[g.stage]) { seen[g.stage] = 1; list.push(g.stage); } });
    return list;
  },

  /** سجل الشعب المرن (TRACKS_REGISTRY) مع دمج تلقائي لأي شعب مسجلة سابقاً في GRADE_TRACKS */
  tracksRegistry_: function() {
    const st = getSettings_(), grades = this.gradesList_(), gStage = {};
    grades.forEach(g => { gStage[g.label] = g.stage; });
    let reg = [];
    try {
      const raw = st.TRACKS_REGISTRY;
      const p = typeof raw === "string" ? JSON.parse(raw || "[]") : raw;
      if (Array.isArray(p)) reg = p.filter(x => x && Util.str(x.name) && Util.str(x.grade));
    } catch (e) { reg = []; }
    const seen = {};
    reg = reg.map((t, idx) => {
      const g = Util.str(t.grade), nm = Util.str(t.name);
      const id = Util.str(t.id) || ("TRK-" + (idx + 1));
      seen[g + "|" + nm] = 1;
      return { id: id, name: nm, grade: g, stage: Util.str(t.stage) || gStage[g] || "المرحلة الثانوية", isActive: t.isActive !== false, notes: Util.str(t.notes), updatedAt: Util.str(t.updatedAt) };
    });
    const legacy = this.gradeTracks_();
    let seq = reg.length + 1;
    Object.keys(legacy).forEach(g => {
      (legacy[g] || []).forEach(nm => {
        if (!seen[g + "|" + nm]) {
          seen[g + "|" + nm] = 1;
          reg.push({ id: "TRK-" + (seq++), name: nm, grade: g, stage: gStage[g] || "المرحلة الثانوية", isActive: true, notes: "", updatedAt: "" });
        }
      });
    });
    return reg;
  },

  /** قوائم الكتالوج (الثابتة + القابلة للتعديل من الإعدادات) */
  catalogLists_: function() {
    const st = getSettings_();
    const list = k => Util.str(st[k]).split(/[,،]/).map(x => x.trim()).filter(Boolean);
    return { grades: this.gradesList_(), stages: this.stagesList_(), schoolTypes: SYSTEM_CONFIG.CATALOG.SCHOOL_TYPES,
      publishers: list("BOOK_PUBLISHERS"), subjects: list("BOOK_SUBJECTS"), parts: list("BOOK_PARTS"),
      tracks: this.gradeTracks_(), tracksRegistry: this.tracksRegistry_() };
  },
  /** شُعب كل صف من الإعداد GRADE_TRACKS (JSON: {"2 ثانوي": ["علمي","أدبي",...]}) — فارغ = الصف بلا شعب */
  gradeTracks_: function() {
    const v = getSettings_().GRADE_TRACKS; let o = v;
    if (typeof v === "string") { try { o = JSON.parse(v || "{}"); } catch (e) { o = {}; } }
    const out = {}; Object.keys(o || {}).forEach(g => { const l = (Array.isArray(o[g]) ? o[g] : []).map(x => Util.str(x)).filter(Boolean); if (l.length) out[g] = l; });
    return out;
  },
  /** تحديد شُعب الكتب جماعياً: rows = [{bookId, tracks: ["علمي",...]}] — قائمة فارغة = مشترك لكل الشعب */
  setBookTracks: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), rows = Array.isArray(payload.rows) ? payload.rows : [];
      Util.require(rows.length && rows.length <= 1000, "لا توجد تعديلات.");
      const books = DB_Engine.getAllRecords(S.BOOKS), ids = {}; books.forEach(b => { ids[Util.str(b.Book_ID)] = b; });
      let n = 0;
      rows.forEach(r => { const b = ids[Util.str(r.bookId)]; if (!b) return;
        const t = (Array.isArray(r.tracks) ? r.tracks : []).map(x => Util.str(x).replace(/[،,]/g, " ").slice(0, 40)).filter(Boolean).join("،");
        if (Util.str(b.Tracks) === t) return; DB_Engine.updateRecordByPK(S.BOOKS, "Book_ID", b.Book_ID, { Tracks: t }); n++; });
      DB_Engine.logAudit(session.userId, session.role, "Catalog", "SET_BOOK_TRACKS", "BOOKS", null, { changed: n });
      return { success: true, message: n ? "تم تحديث شُعب " + n + " كتاب" : "لا تغيير", changed: n };
    });
  },

  /** حفظ قائمة المراحل الدراسية المرنة (دون تعديل الكود) */
  saveStagesList: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const raw = Array.isArray(payload.stages) ? payload.stages : [];
      const clean = []; const seen = {};
      raw.forEach(s => { const v = Util.str(s).replace(/[,،|]/g, " ").slice(0, 60); if (v.length >= 2 && !seen[v]) { seen[v] = 1; clean.push(v); } });
      Util.require(clean.length > 0, "يجب وجود مرحلة دراسية واحدة على الأقل.");
      this.upsertSettingRow_(session, "BOOK_STAGES", JSON.stringify(clean), "JSON", "قائمة المراحل الدراسية (قابلة للتوسع من الإدارة)");
      DB_Engine.logAudit(session.userId, session.role, "Catalog", "SAVE_STAGES_LIST", "BOOK_STAGES", null, { stages: clean });
      return { success: true, message: "تم حفظ قائمة المراحل الدراسية (" + clean.length + " مراحل).", stages: clean };
    });
  },

  /** إدارة سجل الشعب المرن (إضافة / تعديل / تفعيل / إيقاف / حذف) مع مزامنة GRADE_TRACKS للواجهة */
  saveTracksRegistry: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const reg = this.tracksRegistry_().slice();
      const grades = this.gradesList_(), gStage = {}; grades.forEach(g => { gStage[g.label] = g.stage; });
      const op = Util.str(payload.op || "upsert");
      if (op === "replace" && Array.isArray(payload.tracks)) {
        const next = []; const seen = {};
        payload.tracks.forEach((t, i) => {
          const nm = Util.str(t.name).replace(/[،,]/g, " ").slice(0, 50), g = Util.str(t.grade);
          if (!nm || !g || seen[g + "|" + nm]) return;
          seen[g + "|" + nm] = 1;
          next.push({ id: Util.str(t.id) || ("TRK-" + Date.now() + "-" + i), name: nm, grade: g, stage: Util.str(t.stage) || gStage[g] || "المرحلة الثانوية", isActive: t.isActive !== false, notes: Util.str(t.notes).slice(0, 200), updatedAt: Util.now() });
        });
        this.upsertSettingRow_(session, "TRACKS_REGISTRY", JSON.stringify(next), "JSON", "سجل الشعب والتخصصات الدراسية");
        const legacy = {}; next.filter(x => x.isActive).forEach(x => { (legacy[x.grade] = legacy[x.grade] || []).push(x.name); });
        this.upsertSettingRow_(session, "GRADE_TRACKS", JSON.stringify(legacy), "JSON", "شعب الصفوف النشطة");
        DB_Engine.logAudit(session.userId, session.role, "Catalog", "SAVE_TRACKS_REGISTRY", "TRACKS_REGISTRY", null, { count: next.length });
        return { success: true, message: "تم حفظ سجل الشعب (" + next.length + " شعبة).", tracksRegistry: next, tracks: legacy };
      }
      if (op === "delete") {
        const id = Util.str(payload.id);
        const idx = reg.findIndex(x => x.id === id);
        Util.require(idx >= 0, "الشعبة غير موجودة.");
        const removed = reg.splice(idx, 1)[0];
        this.upsertSettingRow_(session, "TRACKS_REGISTRY", JSON.stringify(reg), "JSON", "سجل الشعب والتخصصات الدراسية");
        const legacy = {}; reg.filter(x => x.isActive).forEach(x => { (legacy[x.grade] = legacy[x.grade] || []).push(x.name); });
        this.upsertSettingRow_(session, "GRADE_TRACKS", JSON.stringify(legacy), "JSON", "شعب الصفوف النشطة");
        DB_Engine.logAudit(session.userId, session.role, "Catalog", "DELETE_TRACK", id, removed, null);
        return { success: true, message: "تم حذف الشعبة «" + removed.name + "».", tracksRegistry: reg, tracks: legacy };
      }
      const nm = Util.str(payload.name).replace(/[،,]/g, " ").slice(0, 50);
      const g = Util.str(payload.grade);
      Util.require(nm.length >= 2, "أدخل اسم الشعبة (حرفين على الأقل).");
      Util.require(g, "اختر الصف الدراسي المرتبط بالشعبة.");
      const id = Util.str(payload.id);
      const existing = id ? reg.find(x => x.id === id) : null;
      const dup = reg.find(x => x.grade === g && normArText(x.name) === normArText(nm) && (!existing || x.id !== existing.id));
      Util.require(!dup, "الشعبة «" + nm + "» مسجلة بالفعل لنفس الصف.");
      const rec = {
        id: existing ? existing.id : ("TRK-" + Date.now() + "-" + (reg.length + 1)),
        name: nm, grade: g, stage: Util.str(payload.stage) || gStage[g] || "المرحلة الثانوية",
        isActive: payload.isActive === undefined ? (existing ? existing.isActive : true) : Util.bool(payload.isActive),
        notes: Util.str(payload.notes !== undefined ? payload.notes : (existing ? existing.notes : "")).slice(0, 200),
        updatedAt: Util.now()
      };
      if (existing) Object.assign(existing, rec); else reg.push(rec);
      this.upsertSettingRow_(session, "TRACKS_REGISTRY", JSON.stringify(reg), "JSON", "سجل الشعب والتخصصات الدراسية");
      const legacy = {}; reg.filter(x => x.isActive).forEach(x => { (legacy[x.grade] = legacy[x.grade] || []).push(x.name); });
      this.upsertSettingRow_(session, "GRADE_TRACKS", JSON.stringify(legacy), "JSON", "شعب الصفوف النشطة");
      DB_Engine.logAudit(session.userId, session.role, "Catalog", existing ? "UPDATE_TRACK" : "ADD_TRACK", rec.id, existing || null, rec);
      return { success: true, message: (existing ? "تم تحديث الشعبة «" : "تمت إضافة الشعبة «") + nm + "» للصف " + g + ".", track: rec, tracksRegistry: reg, tracks: legacy };
    });
  },

  /** ربط الكتب المقررة بالشعب لفترة دراسية محددة (عام دراسي + ترم) دون تكرار الكتاب الأساسي أو المساس بالأعوام السابقة */
  saveTrackCurriculum: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const year = Util.str(payload.academicYear), term = Util.str(payload.term);
      Util.require(year && term, "حدد العام الدراسي والترم أولاً.");
      const rows = Array.isArray(payload.rows) ? payload.rows : [];
      Util.require(rows.length > 0 && rows.length <= 2000, "لا توجد مقررات للحفظ.");
      const books = {}; DB_Engine.getAllRecords(S.BOOKS).forEach(b => { books[Util.str(b.Book_ID)] = b; });
      const reg = this.tracksRegistry_(), trkByName = {};
      reg.forEach(t => { trkByName[t.grade + "|" + t.name] = t; });
      const existing = DB_Engine.getAllRecords(S.TRACK_CURRICULUM);
      const bookIdsTouched = {};
      rows.forEach(r => { if (books[Util.str(r.bookId)]) bookIdsTouched[Util.str(r.bookId)] = 1; });
      // الاحتفاظ بباقي الأعوام والترمات والكتب غير المعدّلة تماماً دون مساس
      const kept = existing.filter(c => !(Util.str(c.Academic_Year) === year && Util.str(c.Term) === term && bookIdsTouched[Util.str(c.Book_ID)]));
      const added = [];
      const now = Util.now(), actor = Util.actor(session);
      rows.forEach(r => {
        const bid = Util.str(r.bookId), bk = books[bid];
        if (!bk) return;
        const tList = (Array.isArray(r.tracks) ? r.tracks : []).map(x => Util.str(x)).filter(Boolean);
        const isShared = r.isShared !== undefined ? Util.bool(r.isShared) : (tList.length === 0 || tList.length > 1);
        if (!tList.length) {
          added.push({
            Curr_ID: "CUR-" + year.replace(/\D/g, "") + "-" + term + "-" + bid + "-ALL",
            Academic_Year: year, Term: term, Stage: Util.str(bk.Stage), Grade: Util.str(bk.Grade),
            Track_ID: "", Track_Name: "", Book_ID: bid, Is_Shared: true, Is_Active: true,
            Notes: Util.str(r.notes).slice(0, 150), Updated_At: now, Updated_By: actor
          });
        } else {
          tList.forEach((tn, idx) => {
            const tm = trkByName[Util.str(bk.Grade) + "|" + tn];
            added.push({
              Curr_ID: "CUR-" + year.replace(/\D/g, "") + "-" + term + "-" + bid + "-" + (tm ? tm.id : ("T" + idx)),
              Academic_Year: year, Term: term, Stage: Util.str(bk.Stage), Grade: Util.str(bk.Grade),
              Track_ID: tm ? tm.id : "", Track_Name: tn, Book_ID: bid, Is_Shared: isShared, Is_Active: true,
              Notes: Util.str(r.notes).slice(0, 150), Updated_At: now, Updated_By: actor
            });
          });
        }
        if (payload.syncToCatalog !== false) {
          const joined = tList.join("،");
          if (Util.str(bk.Tracks) !== joined) DB_Engine.updateRecordByPK(S.BOOKS, "Book_ID", bid, { Tracks: joined });
        }
      });
      DB_Engine.overwriteTableData(S.TRACK_CURRICULUM, kept.concat(added));
      DB_Engine.logAudit(session.userId, session.role, "Catalog", "SAVE_TRACK_CURRICULUM", year + "|" + term, null, { books: Object.keys(bookIdsTouched).length, entries: added.length });
      return { success: true, message: "تم حفظ مقررات الشعب لفترة " + year + " (" + term + ") لعدد " + Object.keys(bookIdsTouched).length + " كتاب.", entries: added.length };
    });
  },

  /** حسم السعر الفعلي لكتاب حسب الفترة الدراسية والشعبة (مع fallback تلقائي لكتالوج الكتب لعدم كسر أي عملية قديمة) */
  resolveBookPrice_: function(bookId, book, academicYear, term, track) {
    const bid = Util.str(bookId), yr = Util.str(academicYear), tm = Util.str(term), trk = Util.str(track);
    if (yr && tm) {
      const S = this.S();
      const lists = DB_Engine.getAllRecords(S.PRICE_LISTS);
      const pl = lists.find(l => Util.str(l.Academic_Year) === yr && Util.str(l.Term) === tm && Util.str(l.Status) === "Approved");
      if (pl) {
        const items = DB_Engine.getAllRecords(S.PRICE_ITEMS).filter(p => Util.str(p.Price_List_ID) === Util.str(pl.Price_List_ID) && Util.str(p.Book_ID) === bid && Util.str(p.Status) === "Approved");
        const exact = trk ? items.find(p => Util.str(p.Track) === trk) : null;
        const base = items.find(p => !Util.str(p.Track));
        const pick = exact || base;
        if (pick) {
          return {
            coverPrice: Util.num(pick.Cover_Price),
            empPrice: FinancialEngine.roundUpEmployeePrice(pick.Emp_Selling_Price),
            priceId: Util.str(pick.Price_ID),
            academicYear: yr, term: tm, track: trk || Util.str(pick.Track)
          };
        }
      }
    }
    return {
      coverPrice: book ? Util.num(book.Cover_Price) : 0,
      empPrice: book ? FinancialEngine.roundUpEmployeePrice(book.Emp_Selling_Price) : 0,
      priceId: "", academicYear: yr, term: tm, track: trk
    };
  },

  /** جلب بيانات التسعير التاريخي والمقررات والمراحل */
  getPricingData: function(payload) {
    const S = this.S(), p = payload || {};
    let lists = DB_Engine.getAllRecords(S.PRICE_LISTS);
    let items = DB_Engine.getAllRecords(S.PRICE_ITEMS);
    let curr = DB_Engine.getAllRecords(S.TRACK_CURRICULUM);
    if (p.priceListId) items = items.filter(i => Util.str(i.Price_List_ID) === Util.str(p.priceListId));
    if (p.academicYear) {
      lists = lists.filter(l => Util.str(l.Academic_Year) === Util.str(p.academicYear));
      items = items.filter(i => Util.str(i.Academic_Year) === Util.str(p.academicYear));
      curr = curr.filter(c => Util.str(c.Academic_Year) === Util.str(p.academicYear));
    }
    if (p.term) {
      lists = lists.filter(l => Util.str(l.Term) === Util.str(p.term));
      items = items.filter(i => Util.str(i.Term) === Util.str(p.term));
      curr = curr.filter(c => Util.str(c.Term) === Util.str(p.term));
    }
    return { success: true, priceLists: lists, priceItems: items, trackCurriculum: curr, tracksRegistry: this.tracksRegistry_(), stages: this.stagesList_() };
  },

  /** إنشاء أو تعديل قائمة أسعار مسودة لفترة (عام دراسي + ترم) مع دعم النسخ من فترة سابقة أو من الكتالوج */
  savePriceList: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const year = Util.str(payload.academicYear), term = Util.str(payload.term);
      Util.require(year, "حدد العام الدراسي (مثلاً: 2026/2027).");
      Util.require(term, "حدد الترم الدراسي (الأول أو الثاني).");
      const lists = DB_Engine.getAllRecords(S.PRICE_LISTS);
      const id = Util.str(payload.priceListId);
      const existing = id ? lists.find(l => Util.str(l.Price_List_ID) === id) : null;
      if (existing) {
        Util.require(Util.str(existing.Status) === "Draft", "لا يمكن تعديل قائمة أسعار معتمدة أو مؤرشفة.");
        const clash = lists.find(l => Util.str(l.Price_List_ID) !== id && Util.str(l.Academic_Year) === year && Util.str(l.Term) === term && Util.str(l.Status) !== "Archived");
        Util.require(!clash, "توجد بالفعل قائمة أسعار نشطة لنفس العام الدراسي والترم.");
        const upd = { Academic_Year: year, Term: term, Title: Util.str(payload.title) || ("أسعار " + year + " — " + term), Notes: Util.str(payload.notes).slice(0, 300) };
        DB_Engine.updateRecordByPK(S.PRICE_LISTS, "Price_List_ID", id, upd);
        DB_Engine.logAudit(session.userId, session.role, "Pricing", "UPDATE_PRICE_LIST", id, existing, upd);
        return { success: true, message: "تم تحديث مسودة قائمة الأسعار.", priceList: Object.assign({}, existing, upd) };
      }
      const clash = lists.find(l => Util.str(l.Academic_Year) === year && Util.str(l.Term) === term && Util.str(l.Status) !== "Archived");
      Util.require(!clash, "توجد بالفعل قائمة أسعار نشطة للفترة " + year + " (" + term + ") بكود " + (clash && clash.Price_List_ID) + ". أرشفها أولاً أو عدّلها.");
      const newId = "PL-" + year.replace(/[^0-9]/g, "").slice(0, 8) + "-" + (lists.length + 1) + "-" + String(Date.now()).slice(-4);
      const now = Util.now(), actor = Util.actor(session);
      const copyFromId = Util.str(payload.copyFromListId);
      const blankPrices = !!payload.blankPrices;
      const pl = {
        Price_List_ID: newId, Academic_Year: year, Term: term,
        Title: Util.str(payload.title) || ("قائمة أسعار " + year + " — " + term),
        Status: "Draft", Notes: Util.str(payload.notes).slice(0, 300),
        Copied_From_ID: copyFromId, Created_At: now, Created_By: actor,
        Approved_At: "", Approved_By: "", Archived_At: "", Archived_By: "", Version: 1
      };
      DB_Engine.insertRecordsBatch(S.PRICE_LISTS, [pl]);

      // نسخ الأسعار من قائمة سابقة أو من الكتالوج الحالي (أو بدء تيرم جديد بالكتالوج الثابت بلا أسعار عند blankPrices)
      const pctAdj = Util.num(payload.pctAdjust);
      const mult = pctAdj ? (1 + pctAdj / 100) : 1;
      const st = getSettings_(), copied = [];
      const booksMap = {}; DB_Engine.getAllRecords(S.BOOKS).forEach(b => { booksMap[Util.str(b.Book_ID)] = b; });
      if (!blankPrices && copyFromId) {
        const srcItems = DB_Engine.getAllRecords(S.PRICE_ITEMS).filter(i => Util.str(i.Price_List_ID) === copyFromId && Util.str(i.Status) !== "Superseded");
        srcItems.forEach((si, idx) => {
          const bk = booksMap[Util.str(si.Book_ID)] || {};
          const newCover = Math.max(0, FinancialEngine.roundCurrency(Util.num(si.Cover_Price) * mult));
          const pr = FinancialEngine.calculateBookPricing(newCover, Util.num(si.Supplier_Discount_Pct), 0, si.Emp_Discount_Pct !== "" ? si.Emp_Discount_Pct : st.UNIFIED_EMP_DISCOUNT_PCT);
          copied.push({
            Price_ID: "PRC-" + newId + "-" + (idx + 1), Price_List_ID: newId, Book_ID: Util.str(si.Book_ID),
            Academic_Year: year, Term: term, Stage: Util.str(bk.Stage || si.Stage), Grade: Util.str(bk.Grade || si.Grade), Track: Util.str(si.Track),
            Cover_Price: pr.coverPrice, Supplier_Discount_Pct: pr.supplierDiscountPct, Standard_Net_Cost: pr.standardNetCost,
            Emp_Discount_Pct: pr.empDiscountPct, Emp_Selling_Price: pr.empSellingPrice,
            Status: "Draft", Version: 1, Previous_Price_ID: "", Change_Reason: "نسخ من " + copyFromId + (pctAdj ? " بتعديل " + pctAdj + "%" : ""),
            Created_At: now, Created_By: actor, Approved_At: "", Approved_By: ""
          });
        });
      } else if (!blankPrices && payload.copyFromCatalog) {
        Object.keys(booksMap).forEach((bid, idx) => {
          const bk = booksMap[bid];
          if (Util.str(bk.Book_Status) === "Discontinued" || !(Util.num(bk.Cover_Price) > 0)) return;
          const newCover = Math.max(0, FinancialEngine.roundCurrency(Util.num(bk.Cover_Price) * mult));
          const pr = FinancialEngine.calculateBookPricing(newCover, Util.num(bk.Supplier_Discount_Pct), 0, bk.Emp_Discount_Pct !== "" && bk.Emp_Discount_Pct !== undefined ? bk.Emp_Discount_Pct : st.UNIFIED_EMP_DISCOUNT_PCT);
          copied.push({
            Price_ID: "PRC-" + newId + "-" + (idx + 1), Price_List_ID: newId, Book_ID: bid,
            Academic_Year: year, Term: term, Stage: Util.str(bk.Stage), Grade: Util.str(bk.Grade), Track: "",
            Cover_Price: pr.coverPrice, Supplier_Discount_Pct: pr.supplierDiscountPct, Standard_Net_Cost: pr.standardNetCost,
            Emp_Discount_Pct: pr.empDiscountPct, Emp_Selling_Price: pr.empSellingPrice,
            Status: "Draft", Version: 1, Previous_Price_ID: "", Change_Reason: "نسخ من الكتالوج الحالي" + (pctAdj ? " بتعديل " + pctAdj + "%" : ""),
            Created_At: now, Created_By: actor, Approved_At: "", Approved_By: ""
          });
        });
      }
      if (copied.length) DB_Engine.insertRecordsBatch(S.PRICE_ITEMS, copied);
      DB_Engine.logAudit(session.userId, session.role, "Pricing", "CREATE_PRICE_LIST", newId, null, { year: year, term: term, copiedCount: copied.length, copyFromId: copyFromId, blankPrices: blankPrices });
      const msg = blankPrices
        ? "تم إنشاء مسودة التيرم الجديد (" + pl.Title + ") بقائمة الكتب الثابتة بانتظار إدخال الأسعار الجديدة."
        : "تم إنشاء مسودة قائمة الأسعار (" + pl.Title + ")" + (copied.length ? " مع نسخ " + copied.length + " سعر." : ".");
      return { success: true, message: msg, priceList: pl, copiedCount: copied.length, blankPrices: blankPrices };
    });
  },

  /** حفظ أو تعديل أسعار كتب داخل قائمة مسودة (منع التعديل العشوائي على القائمة المعتمدة أو المؤرشفة) */
  savePriceItems: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const plId = Util.str(payload.priceListId);
      const pl = DB_Engine.getAllRecords(S.PRICE_LISTS).find(l => Util.str(l.Price_List_ID) === plId);
      Util.require(pl, "قائمة الأسعار غير موجودة.");
      Util.require(Util.str(pl.Status) === "Draft", "لا يمكن التعديل المباشر على قائمة معتمدة أو مؤرشفة — استخدم «تعديل سعر موثّق» للحفاظ على النسخة السابقة.");
      const rows = Array.isArray(payload.items) ? payload.items : [];
      Util.require(rows.length > 0 && rows.length <= 2000, "لا توجد أسعار للحفظ.");
      const st = getSettings_();
      const books = {}; DB_Engine.getAllRecords(S.BOOKS).forEach(b => { books[Util.str(b.Book_ID)] = b; });
      const allPrices = DB_Engine.getAllRecords(S.PRICE_ITEMS);
      const byScope = {}, refPrices = {};
      const refListId = Util.str(pl.Copied_From_ID);
      allPrices.forEach(p => {
        if (Util.str(p.Status) === "Superseded") return;
        const sk = Util.str(p.Book_ID) + "|" + Util.str(p.Track);
        if (Util.str(p.Price_List_ID) === plId) byScope[sk] = p;
        else if (refListId && Util.str(p.Price_List_ID) === refListId) refPrices[sk] = Util.num(p.Cover_Price);
      });
      const now = Util.now(), actor = Util.actor(session);
      const toInsert = [], warnings = [];
      let updated = 0, added = 0;
      const seenBatch = {};
      rows.forEach((r, idx) => {
        const bid = Util.str(r.bookId), bk = books[bid];
        Util.require(bk, "الكتاب غير موجود: " + bid);
        const trk = Util.str(r.track).slice(0, 60);
        const scopeKey = bid + "|" + trk;
        Util.require(!seenBatch[scopeKey], "تكرار لنفس الكتاب والشعبة في نفس الطلب: " + bid + (trk ? " (" + trk + ")" : ""));
        seenBatch[scopeKey] = 1;
        const cover = Util.num(r.coverPrice);
        Util.require(cover > 0, "السعر قبل الخصم للكتاب " + bid + " يجب أن يكون أكبر من صفر.");
        const disc = r.supplierDiscountPct !== undefined && r.supplierDiscountPct !== "" ? Util.num(r.supplierDiscountPct) : Util.num(bk.Supplier_Discount_Pct);
        Util.require(disc >= 0 && disc < 100, "نسبة خصم المكتبة غير صحيحة للكتاب " + bid);
        const empDisc = r.empDiscountPct !== undefined && r.empDiscountPct !== "" ? Util.num(r.empDiscountPct) : (bk.Emp_Discount_Pct !== "" && bk.Emp_Discount_Pct !== undefined ? Util.num(bk.Emp_Discount_Pct) : Util.num(st.UNIFIED_EMP_DISCOUNT_PCT));
        const pr = FinancialEngine.calculateBookPricing(cover, disc, 0, empDisc);
        // تنبيه وقائي عند انحراف السعر الجديد عن السعر المرجعي السابق بأكثر من +40% أو أقل من -20%
        const refCover = refPrices[scopeKey] || refPrices[bid + "|"] || Util.num(bk.Cover_Price);
        if (refCover > 0) {
          const pctDiff = Math.round(((cover - refCover) / refCover) * 100);
          if (pctDiff > 40 || pctDiff < -20) {
            warnings.push({ bookId: bid, bookName: Util.str(bk.Book_Name), refCover: refCover, newCover: cover, pctDiff: pctDiff });
          }
        }
        const ex = byScope[scopeKey];
        if (ex) {
          DB_Engine.updateRecordByPK(S.PRICE_ITEMS, "Price_ID", ex.Price_ID, {
            Stage: Util.str(bk.Stage), Grade: Util.str(bk.Grade),
            Cover_Price: pr.coverPrice, Supplier_Discount_Pct: pr.supplierDiscountPct,
            Standard_Net_Cost: pr.standardNetCost, Emp_Discount_Pct: pr.empDiscountPct, Emp_Selling_Price: pr.empSellingPrice,
            Change_Reason: Util.str(r.reason || ex.Change_Reason).slice(0, 200)
          });
          updated++;
        } else {
          toInsert.push({
            Price_ID: "PRC-" + plId + "-" + Date.now() + "-" + idx, Price_List_ID: plId, Book_ID: bid,
            Academic_Year: Util.str(pl.Academic_Year), Term: Util.str(pl.Term),
            Stage: Util.str(bk.Stage), Grade: Util.str(bk.Grade), Track: trk,
            Cover_Price: pr.coverPrice, Supplier_Discount_Pct: pr.supplierDiscountPct,
            Standard_Net_Cost: pr.standardNetCost, Emp_Discount_Pct: pr.empDiscountPct, Emp_Selling_Price: pr.empSellingPrice,
            Status: "Draft", Version: 1, Previous_Price_ID: "", Change_Reason: Util.str(r.reason).slice(0, 200),
            Created_At: now, Created_By: actor, Approved_At: "", Approved_By: ""
          });
          added++;
        }
      });
      if (toInsert.length) DB_Engine.insertRecordsBatch(S.PRICE_ITEMS, toInsert);
      DB_Engine.logAudit(session.userId, session.role, "Pricing", "SAVE_PRICE_ITEMS", plId, null, { added: added, updated: updated, warnings: warnings.length });
      const warnTxt = warnings.length ? " — تنبيه: " + warnings.length + " كتاب بانحراف سعر كبير عن السابق (راجعها قبل الاعتماد)." : "";
      return { success: true, message: "تم حفظ " + (added + updated) + " سعر في المسودة (جديد: " + added + "، محدّث: " + updated + ")." + warnTxt, added: added, updated: updated, warnings: warnings };
    });
  },

  /** اعتماد أو أرشفة قائمة أسعار (الاعتماد لا يعدّل أي فاتورة أو حجز سابق نهائياً) */
  transitionPriceList: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const plId = Util.str(payload.priceListId), toStatus = Util.str(payload.toStatus);
      Util.require(["Approved", "Archived"].indexOf(toStatus) !== -1, "حالة غير صالحة للقائمة.");
      const pl = DB_Engine.getAllRecords(S.PRICE_LISTS).find(l => Util.str(l.Price_List_ID) === plId);
      Util.require(pl, "قائمة الأسعار غير موجودة.");
      const cur = Util.str(pl.Status);
      const now = Util.now(), actor = Util.actor(session);
      const allItems = DB_Engine.getAllRecords(S.PRICE_ITEMS);
      const myItems = allItems.filter(i => Util.str(i.Price_List_ID) === plId && Util.str(i.Status) !== "Superseded");
      if (toStatus === "Approved") {
        Util.require(cur === "Draft", "يمكن اعتماد القوائم التي في حالة «مسودة» فقط.");
        Util.require(myItems.length > 0, "لا يمكن اعتماد قائمة أسعار فارغة — أضف أسعار الكتب أولاً.");
        myItems.forEach(i => {
          Util.require(Util.num(i.Cover_Price) > 0, "الكتاب " + i.Book_ID + " بلا سعر صالح.");
          DB_Engine.updateRecordByPK(S.PRICE_ITEMS, "Price_ID", i.Price_ID, { Status: "Approved", Approved_At: now, Approved_By: actor });
        });
        DB_Engine.updateRecordByPK(S.PRICE_LISTS, "Price_List_ID", plId, { Status: "Approved", Approved_At: now, Approved_By: actor });
        // مزامنة اختيارية لأسعار العرض بالكتالوج للفترة النشطة — بدون لمس أي حجز أو فاتورة سابقة!
        let synced = 0, resetCount = 0;
        if (payload.syncToCatalog) {
          this.upsertSettingRow_(session, "ACTIVE_PERIOD", JSON.stringify({ academicYear: pl.Academic_Year, term: pl.Term, priceListId: plId }), "JSON", "الفترة الدراسية النشطة للأسعار");
          const pricedIds = {};
          myItems.filter(i => !Util.str(i.Track)).forEach(i => {
            pricedIds[Util.str(i.Book_ID)] = 1;
            DB_Engine.updateRecordByPK(S.BOOKS, "Book_ID", i.Book_ID, {
              Cover_Price: i.Cover_Price, Supplier_Discount_Pct: i.Supplier_Discount_Pct,
              Standard_Net_Cost: i.Standard_Net_Cost, Emp_Discount_Pct: i.Emp_Discount_Pct,
              Emp_Selling_Price: i.Emp_Selling_Price, Book_Status: "Available"
            });
            synced++;
          });
          // تحويل الكتب غير المسعّرة في قائمة التيرم الجديد إلى «جاري التسعير» لمنع حجزها بأسعار التيرم السابق
          if (payload.resetUnpricedToPricing) {
            DB_Engine.getAllRecords(S.BOOKS).forEach(bk => {
              const bid = Util.str(bk.Book_ID);
              if (!bid || Util.str(bk.Book_Status) === "Discontinued" || pricedIds[bid]) return;
              if (Util.str(bk.Book_Status) !== "Pricing" || Util.num(bk.Cover_Price) > 0) {
                DB_Engine.updateRecordByPK(S.BOOKS, "Book_ID", bid, {
                  Cover_Price: "", Supplier_Discount_Pct: "", Initial_Purchase_Price: "",
                  Volume_Discount_Share_Pct: "", Standard_Net_Cost: "", Emp_Discount_Pct: "",
                  Emp_Selling_Price: "", Book_Status: "Pricing"
                });
                resetCount++;
              }
            });
          }
        }
        DB_Engine.logAudit(session.userId, session.role, "Pricing", "APPROVE_PRICE_LIST", plId, { Status: cur }, { Status: "Approved", items: myItems.length, syncedToCatalog: synced, resetUnpriced: resetCount });
        const resetTxt = resetCount ? " وتعليق " + resetCount + " كتاب غير مسعّر بحالة «جاري التسعير» لمنع حجزه بسعر قديم" : "";
        return { success: true, message: "تم اعتماد قائمة الأسعار (" + pl.Title + ") لعدد " + myItems.length + " سعر" + (synced ? " وتحديث أسعار العرض لـ " + synced + " كتاب" + resetTxt + " دون المساس بأي فاتورة سابقة." : " دون المساس بأي فاتورة سابقة."), approvedCount: myItems.length, synced: synced, resetCount: resetCount };
      }
      Util.require(cur !== "Archived", "القائمة مؤرشفة بالفعل.");
      myItems.forEach(i => DB_Engine.updateRecordByPK(S.PRICE_ITEMS, "Price_ID", i.Price_ID, { Status: "Archived" }));
      DB_Engine.updateRecordByPK(S.PRICE_LISTS, "Price_List_ID", plId, { Status: "Archived", Archived_At: now, Archived_By: actor });
      DB_Engine.logAudit(session.userId, session.role, "Pricing", "ARCHIVE_PRICE_LIST", plId, { Status: cur }, { Status: "Archived" });
      return { success: true, message: "تمت أرشفة قائمة الأسعار (" + pl.Title + ") بنجاح — ستبقى متاحة للمراجعة دائماً." };
    });
  },

  /** تعديل موثّق لسعر داخل قائمة معتمدة: يحفظ النسخة القديمة بحالة Superseded وينشئ نسخة جديدة برقم إصدار أعلى وسبب إلزامي */
  reviseApprovedPrice: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const plId = Util.str(payload.priceListId), bid = Util.str(payload.bookId), trk = Util.str(payload.track).slice(0, 60);
      const reason = Util.str(payload.reason).slice(0, 250);
      Util.require(reason.length >= 3, "اكتب سبب التعديل الموثّق (3 أحرف على الأقل) لحفظه في سجل التدقيق.");
      const pl = DB_Engine.getAllRecords(S.PRICE_LISTS).find(l => Util.str(l.Price_List_ID) === plId);
      Util.require(pl && Util.str(pl.Status) === "Approved", "التعديل الموثّق متاح فقط لقوائم الأسعار المعتمدة.");
      const bk = DB_Engine.getAllRecords(S.BOOKS).find(b => Util.str(b.Book_ID) === bid);
      Util.require(bk, "الكتاب غير موجود: " + bid);
      const cover = Util.num(payload.coverPrice);
      Util.require(cover > 0, "السعر الجديد يجب أن يكون أكبر من صفر.");
      const st = getSettings_();
      const allItems = DB_Engine.getAllRecords(S.PRICE_ITEMS);
      const old = allItems.find(i => Util.str(i.Price_List_ID) === plId && Util.str(i.Book_ID) === bid && Util.str(i.Track) === trk && Util.str(i.Status) === "Approved");
      const disc = payload.supplierDiscountPct !== undefined && payload.supplierDiscountPct !== "" ? Util.num(payload.supplierDiscountPct) : (old ? Util.num(old.Supplier_Discount_Pct) : Util.num(bk.Supplier_Discount_Pct));
      const empDisc = payload.empDiscountPct !== undefined && payload.empDiscountPct !== "" ? Util.num(payload.empDiscountPct) : (old && old.Emp_Discount_Pct !== "" ? Util.num(old.Emp_Discount_Pct) : Util.num(st.UNIFIED_EMP_DISCOUNT_PCT));
      const pr = FinancialEngine.calculateBookPricing(cover, disc, 0, empDisc);
      const now = Util.now(), actor = Util.actor(session);
      const nextVer = old ? (Util.num(old.Version) + 1) : 1;
      if (old) DB_Engine.updateRecordByPK(S.PRICE_ITEMS, "Price_ID", old.Price_ID, { Status: "Superseded" });
      const newRec = {
        Price_ID: "PRC-" + plId + "-V" + nextVer + "-" + Date.now(), Price_List_ID: plId, Book_ID: bid,
        Academic_Year: Util.str(pl.Academic_Year), Term: Util.str(pl.Term),
        Stage: Util.str(bk.Stage), Grade: Util.str(bk.Grade), Track: trk,
        Cover_Price: pr.coverPrice, Supplier_Discount_Pct: pr.supplierDiscountPct,
        Standard_Net_Cost: pr.standardNetCost, Emp_Discount_Pct: pr.empDiscountPct, Emp_Selling_Price: pr.empSellingPrice,
        Status: "Approved", Version: nextVer, Previous_Price_ID: old ? old.Price_ID : "", Change_Reason: reason,
        Created_At: now, Created_By: actor, Approved_At: now, Approved_By: actor
      };
      DB_Engine.insertRecordsBatch(S.PRICE_ITEMS, [newRec]);
      DB_Engine.updateRecordByPK(S.PRICE_LISTS, "Price_List_ID", plId, { Version: Util.num(pl.Version) + 1 });
      DB_Engine.logAudit(session.userId, session.role, "Pricing", "REVISE_APPROVED_PRICE", newRec.Price_ID, old || null, newRec);
      return { success: true, message: "تم توثيق تعديل السعر للكتاب " + bid + " (الإصدار " + nextVer + ") مع الاحتفاظ بالنسخة السابقة دون تعديل أي فاتورة صادرة.", price: newRec, previousPriceId: old ? old.Price_ID : "" };
    });
  },

  /** مقارنة قوائم الأسعار بين فترتين دراسيتين (الزيادة، النقص، الثبات، الفرق، ونسبة التغير %) */
  comparePriceLists: function(payload) {
    const S = this.S(), R = FinancialEngine.roundCurrency;
    const idA = Util.str(payload.listAId), idB = Util.str(payload.listBId);
    Util.require(idA && idB && idA !== idB, "اختر قائمتي أسعار مختلفتين للمقارنة.");
    const lists = DB_Engine.getAllRecords(S.PRICE_LISTS);
    const listA = lists.find(l => Util.str(l.Price_List_ID) === idA);
    const listB = lists.find(l => Util.str(l.Price_List_ID) === idB);
    Util.require(listA && listB, "إحدى قوائم الأسعار غير موجودة.");
    const books = {}; DB_Engine.getAllRecords(S.BOOKS).forEach(b => { books[Util.str(b.Book_ID)] = b; });
    const allItems = DB_Engine.getAllRecords(S.PRICE_ITEMS).filter(i => Util.str(i.Status) !== "Superseded");
    const mapA = {}, mapB = {}, keys = {};
    allItems.forEach(i => {
      const k = Util.str(i.Book_ID) + "|" + Util.str(i.Track);
      if (Util.str(i.Price_List_ID) === idA) { mapA[k] = i; keys[k] = 1; }
      if (Util.str(i.Price_List_ID) === idB) { mapB[k] = i; keys[k] = 1; }
    });
    const rows = [];
    let increased = 0, decreased = 0, unchanged = 0, added = 0, removed = 0, pctSum = 0, pctCnt = 0;
    Object.keys(keys).forEach(k => {
      const a = mapA[k], b = mapB[k], ref = b || a;
      const bk = books[Util.str(ref.Book_ID)] || {};
      const pA = a ? Util.num(a.Cover_Price) : null, pB = b ? Util.num(b.Cover_Price) : null;
      const eA = a ? Util.num(a.Emp_Selling_Price) : null, eB = b ? Util.num(b.Emp_Selling_Price) : null;
      let diff = 0, pct = 0, dir = "unchanged";
      if (pA === null && pB !== null) { dir = "added"; added++; diff = pB; }
      else if (pA !== null && pB === null) { dir = "removed"; removed++; diff = -pA; }
      else {
        diff = R(pB - pA);
        pct = pA > 0 ? R((diff / pA) * 100) : 0;
        pctSum += pct; pctCnt++;
        if (diff > 0.004) { dir = "increased"; increased++; }
        else if (diff < -0.004) { dir = "decreased"; decreased++; }
        else { dir = "unchanged"; unchanged++; }
      }
      rows.push({
        bookId: Util.str(ref.Book_ID), bookName: Util.str(bk.Book_Name || ref.Book_ID),
        stage: Util.str(bk.Stage || ref.Stage), grade: Util.str(bk.Grade || ref.Grade),
        track: Util.str(ref.Track), coverA: pA, coverB: pB, empA: eA, empB: eB,
        diff: diff, pctChange: pct, direction: dir
      });
    });
    rows.sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff) || x.bookId.localeCompare(y.bookId));
    return {
      success: true, listA: listA, listB: listB, rows: rows,
      summary: { total: rows.length, increased: increased, decreased: decreased, unchanged: unchanged, added: added, removed: removed, avgPctChange: pctCnt ? R(pctSum / pctCnt) : 0 }
    };
  },

  /** كود جديد للكتاب: كود الصف + رقم تسلسلي فريد داخل الصف (P4-007) دون تكرار أي كود موجود */
  nextBookCode_: function(gradeCode, books) {
    const pre = gradeCode + "-";
    const taken = {};
    let max = 0;
    books.forEach(b => {
      const id = Util.str(b.Book_ID).toUpperCase();
      taken[id] = 1;
      if (id.indexOf(pre.toUpperCase()) === 0) max = Math.max(max, parseInt(id.slice(pre.length), 10) || 0);
    });
    let n = max + 1, code;
    do { code = pre + String(n++).padStart(3, "0"); } while (taken[code.toUpperCase()]);
    return code;
  },

  /** فحص تكرار الكتاب داخل نفس الصف بتطبيع عربي موحّد (الهمزات، التاء المربوطة، التشكيل، المسافات) */
  findDuplicateBook_: function(books, cand, ignoreId) {
    const ig = Util.str(ignoreId).toUpperCase();
    const g = normArText(cand.Grade), nm = normArText(cand.Book_Name);
    const pub = normArText(cand.Publisher), sub = normArText(cand.Subject), part = normArText(cand.Book_Part);
    const cTypes = String(cand.School_Types || "").split(/[,،+]/).map(x => normArText(x)).filter(Boolean);
    return books.find(b => {
      const bid = Util.str(b.Book_ID).toUpperCase();
      if (!bid || bid === ig || Util.str(b.Book_Status) === "Discontinued") return false;
      if (normArText(b.Grade) !== g) return false;
      if (nm && normArText(b.Book_Name) === nm) return true;
      if (pub && sub && normArText(b.Publisher) === pub && normArText(b.Subject) === sub && normArText(b.Book_Part) === part) {
        const bTypes = String(b.School_Types || "").split(/[,،+]/).map(x => normArText(x)).filter(Boolean);
        if (!cTypes.length || !bTypes.length || cTypes.some(t => bTypes.indexOf(t) !== -1)) return true;
      }
      return false;
    }) || null;
  },

  /** اسم العرض: الناشر — المادة (الجزء)، مع «لغات» لطبعة مدارس اللغات من مادة لها طبعة عربية */
  bookDisplayName_: function(publisher, subject, part, types) {
    const englishNamed = ["إنجليزي", "فرنساوي", "ألماني", "ماث", "ساينس", "أي سي تي", "ديسكفري"];
    const langOnly = types && types.length === 1 && types[0] === "لغات" && englishNamed.indexOf(subject) === -1;
    return publisher + " — " + subject + (langOnly ? " لغات" : "") + (part ? " (" + part + ")" : "");
  },

  /** ربط صورة غلاف بالكتاب (الصورة نفسها تُرفع عبر الخادم إلى مخزن الصور العام book-covers) */
  setBookCover: function(session, bookId, url) {
    const S = this.S(), id = Util.str(bookId), u = Util.str(url);
    Util.require(!u || /^https:\/\/[a-z0-9.-]+\/storage\/v1\/object\/public\/book-covers\/[A-Za-z0-9_-]+\.(webp|jpg|png)(\?v=\d+)?$/.test(u), "رابط صورة غير مسموح.");
    const b = DB_Engine.getAllRecords(S.BOOKS).find(x => Util.str(x.Book_ID) === id);
    Util.require(b, "الكتاب غير موجود.");
    DB_Engine.updateRecordByPK(S.BOOKS, "Book_ID", id, { Cover_URL: u });
    DB_Engine.logAudit(session.userId, session.role, "Catalog", u ? "SET_COVER" : "REMOVE_COVER", id, { Cover_URL: b.Cover_URL || "" }, { Cover_URL: u });
    return { success: true, message: u ? "تم حفظ صورة الغلاف." : "تم حذف صورة الغلاف.", url: u };
  },
  /** شعارات الناشرين {اسم الناشر: رابط} — تظهر على كل كتب الناشر التي ليس لها غلاف خاص */
  publisherLogos_: function() {
    const row = DB_Engine.getAllRecords(this.S().SETTINGS).find(r => r.Setting_Key === "PUBLISHER_LOGOS");
    try { return row && row.Setting_Value ? JSON.parse(String(row.Setting_Value)) : {}; } catch (e) { return {}; }
  },
  setPublisherLogo: function(session, publisher, url) {
    const S = this.S(), pub = Util.str(publisher), u = Util.str(url);
    // «الناشر|lang» = شعار مختلف لكتب اللغات (إنجليزي، ماث، ساينس…) لنفس الناشر
    const pubName = pub.replace(/\|lang$/, "");
    Util.require(pubName && DB_Engine.getAllRecords(S.BOOKS).some(b => Util.str(b.Publisher) === pubName), "الناشر غير موجود في الكتالوج.");
    Util.require(!u || /^https:\/\/[a-z0-9.-]+\/storage\/v1\/object\/public\/book-covers\/pub-[a-f0-9]+\.(webp|jpg)(\?v=\d+)?$/.test(u), "رابط صورة غير مسموح.");
    const map = this.publisherLogos_(); if (u) map[pub] = u; else delete map[pub];
    const row = DB_Engine.getAllRecords(S.SETTINGS).find(r => r.Setting_Key === "PUBLISHER_LOGOS");
    const rec = { Setting_Key: "PUBLISHER_LOGOS", Setting_Value: JSON.stringify(map), Data_Type: "JSON", Description: "شعارات الناشرين (تُدار من صفحة الكتب)", Updated_At: Util.now(), Updated_By: Util.actor(session) };
    if (row) DB_Engine.updateRecordByPK(S.SETTINGS, "Setting_Key", "PUBLISHER_LOGOS", rec); else DB_Engine.insertRecordsBatch(S.SETTINGS, [rec]);
    DB_Engine.logAudit(session.userId, session.role, "Catalog", u ? "SET_PUB_LOGO" : "REMOVE_PUB_LOGO", pub, null, { url: u });
    return { success: true, message: (u ? "تم حفظ شعار " : "تم حذف شعار ") + pubName + (pubName !== pub ? " (كتب اللغات)" : "") + ".", url: u };
  },
  saveBook: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const lists = this.catalogLists_();
      const books = DB_Engine.getAllRecords(S.BOOKS);
      const cleanName = v => Util.str(v).replace(/[,،|]/g, " ").replace(/\s+/g, " ").trim();

      // تحديث قوائم الكتالوج مباشرة (دار نشر / مادة / جزء / صف دراسي) دون الحاجة لتسجيل كتاب في نفس اللحظة
      if (payload.catalogUpdate) {
        if (payload.renamePublisher && payload.renamePublisher.oldName && payload.renamePublisher.newName) {
          const oldN = cleanName(payload.renamePublisher.oldName);
          const newN = cleanName(payload.renamePublisher.newName);
          Util.require(newN.length >= 2, "اسم دار النشر الجديد يجب أن يكون حرفين على الأقل.");
          let pubs = lists.publishers.slice();
          const idx = pubs.indexOf(oldN);
          if (idx !== -1) pubs[idx] = newN;
          else if (!pubs.includes(newN)) pubs.push(newN);
          pubs = pubs.filter((x, i, a) => a.indexOf(x) === i);
          this.upsertSettingRow_(session, "BOOK_PUBLISHERS", pubs.join("،"), "STRING", "قائمة دور النشر في الكتالوج");
          let bCount = 0;
          books.forEach(b => {
            if (Util.str(b.Publisher) === oldN) {
              const upd = { Publisher: newN };
              if (b.Book_Name && b.Book_Name.includes(oldN)) upd.Book_Name = b.Book_Name.replace(oldN, newN);
              DB_Engine.updateRecordByPK(S.BOOKS, "Book_ID", b.Book_ID, upd);
              bCount++;
            }
          });
          const cat = this.catalogLists_();
          return { success: true, message: `تم تعديل دار النشر من «${oldN}» إلى «${newN}» وتحديث ${bCount} كتاب مرتبط بها.`, catalog: cat, bookLists: cat };
        }

        if (payload.renameSubject && payload.renameSubject.oldName && payload.renameSubject.newName) {
          const oldN = cleanName(payload.renameSubject.oldName);
          const newN = cleanName(payload.renameSubject.newName);
          Util.require(newN.length >= 2, "اسم المادة الجديد يجب أن يكون حرفين على الأقل.");
          let subs = lists.subjects.slice();
          const idx = subs.indexOf(oldN);
          if (idx !== -1) subs[idx] = newN;
          else if (!subs.includes(newN)) subs.push(newN);
          subs = subs.filter((x, i, a) => a.indexOf(x) === i);
          this.upsertSettingRow_(session, "BOOK_SUBJECTS", subs.join("،"), "STRING", "قائمة المواد الدراسية في الكتالوج");
          let bCount = 0;
          books.forEach(b => {
            if (Util.str(b.Subject) === oldN) {
              const upd = { Subject: newN };
              if (b.Book_Name && b.Book_Name.includes(oldN)) upd.Book_Name = b.Book_Name.replace(oldN, newN);
              DB_Engine.updateRecordByPK(S.BOOKS, "Book_ID", b.Book_ID, upd);
              bCount++;
            }
          });
          const cat = this.catalogLists_();
          return { success: true, message: `تم تعديل المادة من «${oldN}» إلى «${newN}» وتحديث ${bCount} كتاب مرتبط بها.`, catalog: cat, bookLists: cat };
        }

        if (payload.deletePublisher && payload.deletePublisher.name) {
          const target = cleanName(payload.deletePublisher.name);
          const pubs = lists.publishers.filter(p => p !== target);
          Util.require(pubs.length > 0, "لا يمكن تفريغ قائمة دور النشر بالكامل.");
          this.upsertSettingRow_(session, "BOOK_PUBLISHERS", pubs.join("،"), "STRING", "قائمة دور النشر في الكتالوج");
          const cat = this.catalogLists_();
          return { success: true, message: `تم حذف دار النشر «${target}» من الكتالوج بنجاح.`, catalog: cat, bookLists: cat };
        }

        if (payload.deleteSubject && payload.deleteSubject.name) {
          const target = cleanName(payload.deleteSubject.name);
          const subs = lists.subjects.filter(s => s !== target);
          Util.require(subs.length > 0, "لا يمكن تفريغ قائمة المواد الدراسية بالكامل.");
          this.upsertSettingRow_(session, "BOOK_SUBJECTS", subs.join("،"), "STRING", "قائمة المواد الدراسية في الكتالوج");
          const cat = this.catalogLists_();
          return { success: true, message: `تم حذف المادة «${target}» من الكتالوج بنجاح.`, catalog: cat, bookLists: cat };
        }

        if (Array.isArray(payload.publishers)) {
          const pubs = payload.publishers.map(cleanName).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i);
          Util.require(pubs.length > 0, "لا يمكن تفريغ قائمة دور النشر بالكامل.");
          this.upsertSettingRow_(session, "BOOK_PUBLISHERS", pubs.join("،"), "STRING", "قائمة دور النشر في الكتالوج");
        }
        if (Array.isArray(payload.subjects)) {
          const subs = payload.subjects.map(cleanName).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i);
          Util.require(subs.length > 0, "لا يمكن تفريغ قائمة المواد الدراسية بالكامل.");
          this.upsertSettingRow_(session, "BOOK_SUBJECTS", subs.join("،"), "STRING", "قائمة المواد الدراسية في الكتالوج");
        }
        if (Array.isArray(payload.parts)) {
          const pts = payload.parts.map(cleanName).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i);
          this.upsertSettingRow_(session, "BOOK_PARTS", pts.join("،"), "STRING", "قائمة أجزاء الكتاب في الكتالوج");
        }
        if (Array.isArray(payload.customGrades)) {
          this.upsertSettingRow_(session, "BOOK_GRADES", JSON.stringify(payload.customGrades), "JSON", "صفوف دراسية إضافية [{code,label,stage}]");
        }
        const cat = this.catalogLists_();
        return { success: true, message: "تم تحديث قوائم الكتالوج بنجاح.", catalog: cat, bookLists: cat };
      }

      const reqId = Util.str(payload.bookId);
      const existing = reqId ? books.find(b => Util.str(b.Book_ID).toUpperCase() === reqId.toUpperCase()) : null;
      if (reqId) Util.require(existing, "الكتاب المطلوب تعديله غير موجود (" + reqId + ").");

      // إضافة دار نشر أو مادة أو جزء أو صف دراسي جديد مباشرة أثناء تسجيل الكتاب
      const newPub = cleanName(payload.newPublisher);
      if (newPub || payload.publisher === "__NEW__") {
        Util.require(newPub.length >= 2, "أدخل اسم دار النشر الجديدة (حرفان على الأقل).");
        if (lists.publishers.indexOf(newPub) === -1) {
          lists.publishers.push(newPub);
          this.upsertSettingRow_(session, "BOOK_PUBLISHERS", lists.publishers.join("،"), "STRING", "قائمة دور النشر في الكتالوج");
        }
      }
      const newSub = cleanName(payload.newSubject);
      if (newSub || payload.subject === "__NEW__") {
        Util.require(newSub.length >= 2, "أدخل اسم المادة الجديدة (حرفان على الأقل).");
        if (lists.subjects.indexOf(newSub) === -1) {
          lists.subjects.push(newSub);
          this.upsertSettingRow_(session, "BOOK_SUBJECTS", lists.subjects.join("،"), "STRING", "قائمة المواد الدراسية في الكتالوج");
        }
      }
      const newPart = cleanName(payload.newBookPart);
      if (newPart || payload.bookPart === "__NEW__") {
        Util.require(newPart.length >= 1, "أدخل اسم جزء الكتاب الجديد.");
        if (lists.parts.indexOf(newPart) === -1) {
          lists.parts.push(newPart);
          this.upsertSettingRow_(session, "BOOK_PARTS", lists.parts.join("،"), "STRING", "قائمة أجزاء الكتاب في الكتالوج");
        }
      }
      let addedGrade = null;
      const newGradeLabel = cleanName(payload.newGradeLabel);
      if (newGradeLabel || payload.grade === "__NEW__") {
        Util.require(newGradeLabel.length >= 2, "أدخل اسم الصف الدراسي الجديد.");
        const gStage = cleanName(payload.newGradeStage) || "المرحلة الابتدائية";
        addedGrade = lists.grades.find(g => g.label === newGradeLabel);
        if (!addedGrade) {
          let gCode = Util.str(payload.newGradeCode).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
          const usedCodes = {}; lists.grades.forEach(g => { usedCodes[g.code.toUpperCase()] = 1; });
          if (gCode) Util.require(!usedCodes[gCode], "بادئة الكود (" + gCode + ") مستخدمة لصف آخر.");
          if (!gCode) {
            const stPre = /أطفال|تمهيد|تأسيس|كي جي/i.test(gStage + " " + newGradeLabel) ? "KG" : /ابتدائ/i.test(gStage + " " + newGradeLabel) ? "P" : /إعداد/i.test(gStage + " " + newGradeLabel) ? "M" : /ثانو/i.test(gStage + " " + newGradeLabel) ? "S" : "G";
            let gn = 1;
            while (usedCodes[stPre + gn]) gn++;
            gCode = stPre + gn;
          }
          addedGrade = { code: gCode, label: newGradeLabel, stage: gStage };
          lists.grades.push(addedGrade);
          const customGrades = lists.grades.filter(g => !SYSTEM_CONFIG.CATALOG.GRADES.some(bg => bg.label === g.label));
          this.upsertSettingRow_(session, "BOOK_GRADES", JSON.stringify(customGrades), "JSON", "صفوف دراسية إضافية [{code,label,stage}]");
        }
      }

      const types = String(payload.schoolTypes || "").split(/[,،+]/).map(x => x.trim()).filter(Boolean);
      Util.require(types.length && types.every(t => lists.schoolTypes.indexOf(t) !== -1), "اختر نوع المدرسة من القائمة.");
      const publisher = newPub || Util.str(payload.publisher);
      const subject = newSub || Util.str(payload.subject);
      const part = newPart || (payload.bookPart === "__NEW__" ? "" : Util.str(payload.bookPart));
      Util.require(lists.publishers.indexOf(publisher) !== -1, "اختر الناشر من القائمة (أو أضف دار نشر جديدة).");
      Util.require(lists.subjects.indexOf(subject) !== -1, "اختر المادة من القائمة (أو أضف مادة جديدة).");
      Util.require(!part || lists.parts.indexOf(part) !== -1, "اختر جزء الكتاب من القائمة.");

      // تحديد الصف أو سلسلة الصفوف المستهدفة
      let rawGrades = [];
      if (existing) {
        rawGrades = [addedGrade ? addedGrade.label : Util.str(payload.grade)];
      } else {
        if (Array.isArray(payload.grades) && payload.grades.length) rawGrades = payload.grades.map(Util.str).filter(Boolean);
        else if (Util.str(payload.grades)) rawGrades = String(payload.grades).split(/[,،|]/).map(x => x.trim()).filter(Boolean);
        else if (addedGrade) rawGrades = [addedGrade.label];
        else if (Util.str(payload.grade) && payload.grade !== "__NEW__") rawGrades = [Util.str(payload.grade)];
        if (addedGrade && rawGrades.indexOf(addedGrade.label) === -1) rawGrades.push(addedGrade.label);
      }
      const seenG = {};
      const targetGrades = [];
      rawGrades.forEach(gl => {
        if (!gl || gl === "__NEW__" || seenG[gl]) return;
        seenG[gl] = 1;
        const gObj = lists.grades.find(g => g.label === gl);
        Util.require(gObj, "الصف الدراسي غير معروف: " + gl);
        targetGrades.push(gObj);
      });
      Util.require(targetGrades.length > 0, "اختر الصف الدراسي (أو صفوف السلسلة) من القائمة.");

      const priced = Util.num(payload.coverPrice) > 0;
      const sup = this.mainSupplier_(); // كل الكتب تتبع المكتبة الرئيسية المسجلة
      if (priced) Util.require(sup, "سجّل المكتبة الرئيسية أولاً من صفحة المكتبات.");
      const empPct = payload.empDiscountPct !== undefined && payload.empDiscountPct !== "" ? payload.empDiscountPct : getSettings_().UNIFIED_EMP_DISCOUNT_PCT;
      const pricing = priced ? FinancialEngine.calculateBookPricing(payload.coverPrice, payload.supplierDiscountPct, 0, empPct) : null;
      const dispName = this.bookDisplayName_(publisher, subject, part, types);
      const buildBookObj = (id, gObj, prevStatus) => {
        const base = {
          Book_ID: id, Book_Name: dispName, Stage: gObj.stage, Grade: gObj.label,
          Subject: subject, Publisher: publisher, School_Types: types.join("،"), Book_Part: part
        };
        if (priced) {
          let status = payload.bookStatus || prevStatus || "Available";
          if (status === "Pricing") status = "Available";
          return Object.assign(base, {
            Supplier_ID: sup.Supplier_ID, Cover_Price: pricing.coverPrice,
            Supplier_Discount_Pct: pricing.supplierDiscountPct, Initial_Purchase_Price: pricing.initialPurchasePrice,
            Volume_Discount_Share_Pct: 0, Standard_Net_Cost: pricing.standardNetCost,
            Emp_Discount_Pct: pricing.empDiscountPct, Emp_Selling_Price: pricing.empSellingPrice, Book_Status: status
          });
        }
        return Object.assign(base, {
          Supplier_ID: (sup || {}).Supplier_ID || "", Cover_Price: "", Supplier_Discount_Pct: "",
          Initial_Purchase_Price: "", Volume_Discount_Share_Pct: "", Standard_Net_Cost: "", Emp_Discount_Pct: "", Emp_Selling_Price: "",
          Book_Status: "Pricing"
        });
      };

      if (existing) {
        const gObj = targetGrades[0];
        const obj = buildBookObj(existing.Book_ID, gObj, existing.Book_Status);
        const dup = this.findDuplicateBook_(books, obj, existing.Book_ID);
        Util.require(!dup, "هذا الكتاب مسجّل بالفعل في (" + gObj.label + ") بكود " + (dup ? dup.Book_ID + " — " + dup.Book_Name : "") + ". عدّل الكتاب الموجود بدلاً من تكراره.");
        DB_Engine.updateRecordByPK(S.BOOKS, "Book_ID", existing.Book_ID, obj);
        this.assignBooksToMainSupplier_();
        DB_Engine.logAudit(session.userId, session.role, "Catalog", "SAVE_BOOK", existing.Book_ID, existing, obj);
        const warn = pricing && pricing.unitSurplusMargin < 0 ? " تنبيه: هذا الكتاب يُباع بخسارة " + Math.abs(pricing.unitSurplusMargin) + " ج.م للنسخة." : "";
        const msg = priced
          ? "تم حفظ الكتاب " + existing.Book_ID + " بسعر موظف " + pricing.empSellingPrice + " ج.م." + warn
          : "تم حفظ الكتاب " + existing.Book_ID + " بحالة «جاري التسعير» — لن يُتاح للحجز حتى يُدخل سعره.";
        return { success: true, message: msg, book: obj, books: [obj] };
      }

      // إضافة كتاب جديد أو سلسلة متكاملة لعدة صفوف دفعة واحدة
      const toInsert = [], skipped = [];
      targetGrades.forEach(gObj => {
        const probe = { Grade: gObj.label, Book_Name: dispName, Publisher: publisher, Subject: subject, Book_Part: part, School_Types: types.join("،") };
        const dup = this.findDuplicateBook_(books, probe, "");
        if (dup) {
          if (targetGrades.length === 1) {
            Util.require(false, "هذا الكتاب مسجّل بالفعل في (" + gObj.label + ") بكود " + dup.Book_ID + " — " + dup.Book_Name + ". عدّل الكتاب الموجود بدلاً من تكراره.");
          }
          skipped.push(gObj.label + " (" + dup.Book_ID + ")");
          return;
        }
        const id = this.nextBookCode_(gObj.code, books);
        const obj = buildBookObj(id, gObj, null);
        books.push(obj);
        toInsert.push(obj);
      });
      Util.require(toInsert.length > 0, "جميع صفوف السلسلة المختارة مسجّل بها هذا الكتاب بالفعل: " + skipped.join("، ") + ".");
      DB_Engine.insertRecordsBatch(S.BOOKS, toInsert);
      this.assignBooksToMainSupplier_();
      toInsert.forEach(b => DB_Engine.logAudit(session.userId, session.role, "Catalog", "SAVE_BOOK", b.Book_ID, null, b));
      const warn = pricing && pricing.unitSurplusMargin < 0 ? " تنبيه: يُباع بخسارة " + Math.abs(pricing.unitSurplusMargin) + " ج.م للنسخة." : "";
      let msg;
      if (toInsert.length === 1) {
        msg = priced
          ? "تم حفظ الكتاب " + toInsert[0].Book_ID + " بسعر موظف " + pricing.empSellingPrice + " ج.م." + warn
          : "تم حفظ الكتاب " + toInsert[0].Book_ID + " بحالة «جاري التسعير» — لن يُتاح للحجز حتى يُدخل سعره.";
      } else {
        msg = "تم تسجيل سلسلة (" + dispName + ") لعدد " + toInsert.length + " صفوف بأكواد: " + toInsert.map(b => b.Grade + " (" + b.Book_ID + ")").join("، ") + "." + warn;
      }
      if (skipped.length) msg += " (تخطي المسجّل مسبقاً: " + skipped.join("، ") + ")";
      return { success: true, message: msg, book: toInsert[0], books: toInsert, skipped: skipped };
    });
  },

  /** حذف كتاب مسجل: مسموح فقط إن لم يرتبط بحجوزات قائمة أو طلبات توريد أو فواتير مكتبة أو مخزن أو تسليم */
  deleteBook: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), id = Util.str(payload.bookId);
      const books = DB_Engine.getAllRecords(S.BOOKS);
      const book = books.find(b => Util.str(b.Book_ID).toUpperCase() === id.toUpperCase());
      Util.require(book, "الكتاب غير موجود: " + id);
      const bid = Util.str(book.Book_ID);
      const used = [];
      const activeRes = DB_Engine.getAllRecords(S.RES_ITEMS).filter(i => Util.str(i.Book_ID) === bid && !this.isCancelledItem_(i)).length;
      if (activeRes) used.push("حجوزات قائمة (" + activeRes + ")");
      const po = DB_Engine.getAllRecords(S.PO_SNAPSHOT).filter(r => Util.str(r.Book_ID) === bid).length;
      if (po) used.push("طلبات توريد (" + po + ")");
      const sinv = DB_Engine.getAllRecords(S.SUP_INV_ITEMS).filter(r => Util.str(r.Book_ID) === bid).length;
      if (sinv) used.push("فواتير مكتبة (" + sinv + ")");
      const inv = DB_Engine.getAllRecords(S.INVENTORY).filter(r => Util.str(r.Book_ID) === bid).length;
      if (inv) used.push("حركات مخزن (" + inv + ")");
      const del = DB_Engine.getAllRecords(S.DELIVERY_RETURNS).filter(r => Util.str(r.Book_ID) === bid).length;
      if (del) used.push("تسليم/مرتجعات (" + del + ")");
      Util.require(!used.length, "لا يمكن حذف الكتاب (" + bid + " — " + book.Book_Name + ") لارتباطه بـ: " + used.join("، ") + ". يمكنك تغيير حالته إلى «ملغى» أو «موقوف مؤقتاً».");
      const allItems = DB_Engine.getAllRecords(S.RES_ITEMS);
      if (allItems.some(i => Util.str(i.Book_ID) === bid)) {
        DB_Engine.overwriteTableData(S.RES_ITEMS, allItems.filter(i => Util.str(i.Book_ID) !== bid));
      }
      DB_Engine.overwriteTableData(S.BOOKS, books.filter(b => Util.str(b.Book_ID) !== bid));
      DB_Engine.logAudit(session.userId, session.role, "Catalog", "DELETE_BOOK", bid, book, null);
      return { success: true, message: "تم حذف الكتاب (" + bid + " — " + book.Book_Name + ")." };
    });
  },

  /**
   * تسعير جماعي لكتب موجودة: rows = [{bookId, coverPrice, supplierDiscountPct?, supplierId?}]
   * defaults = {supplierDiscountPct, supplierId}. يحدّث حقول السعر فقط ويُتيح الكتاب للحجز.
   * dryRun: يحسب النتيجة بلا حفظ (للمعاينة).
   */
  bulkPriceBooks: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), st = getSettings_(), def = payload.defaults || {};
      // قواعد خصم المكتبة حسب الناشر: {publisher: pct}، وdefaults.supplierDiscountPct لباقي الكتب
      const pubRule = {}; Object.keys(def.publisherDiscounts || {}).forEach(k => { const v = def.publisherDiscounts[k]; if (v !== "" && v !== null && v !== undefined) pubRule[Util.str(k)] = Util.num(v); });
      const sups = {}; DB_Engine.getAllRecords(S.SUPPLIERS).forEach(x => { sups[Util.str(x.Supplier_ID)] = x; });
      const firstSup = Object.keys(sups)[0];
      const books = {}; DB_Engine.getAllRecords(S.BOOKS).forEach(b => { books[Util.str(b.Book_ID)] = b; });
      const results = [], seen = {};
      let ok = 0;
      (payload.rows || []).forEach((r, i) => {
        const id = Util.str(r.bookId).toUpperCase(), line = i + 1, b = books[id];
        const res = { line: line, bookId: id, ok: false };
        results.push(res);
        if (!b) { res.error = "كود غير موجود"; return; }
        if (seen[id]) { res.error = "مكرر في القائمة"; return; }
        seen[id] = 1; res.name = b.Book_Name;
        const cover = Util.num(r.coverPrice);
        if (!(cover > 0)) { res.error = "السعر قبل الخصم غير صحيح"; return; }
        const supId = firstSup; // كل الكتب تتبع المكتبة الرئيسية المسجلة
        const sup = sups[supId];
        if (!sup) { res.error = "سجّل المكتبة الرئيسية أولاً"; return; }
        const pub = Util.str(b.Publisher);
        const discRaw = r.supplierDiscountPct !== undefined && r.supplierDiscountPct !== "" ? r.supplierDiscountPct
          : pubRule[pub] !== undefined ? pubRule[pub]
          : (def.supplierDiscountPct !== undefined && def.supplierDiscountPct !== "" ? def.supplierDiscountPct : b.Supplier_Discount_Pct);
        res.rule = r.supplierDiscountPct !== undefined && r.supplierDiscountPct !== "" ? "السطر" : pubRule[pub] !== undefined ? pub : (def.supplierDiscountPct !== undefined && def.supplierDiscountPct !== "" ? "باقي الكتب" : "السابق");
        const disc = Util.num(discRaw);
        if (disc < 0 || disc >= 100) { res.error = "خصم المكتبة غير صحيح"; return; }
        const pr = FinancialEngine.calculateBookPricing(cover, disc, 0, b.Emp_Discount_Pct !== "" && b.Emp_Discount_Pct !== undefined ? b.Emp_Discount_Pct : st.UNIFIED_EMP_DISCOUNT_PCT);
        Object.assign(res, { ok: true, oldCover: b.Cover_Price, cover: pr.coverPrice, disc: pr.supplierDiscountPct, cost: pr.standardNetCost, emp: pr.empSellingPrice, margin: pr.unitSurplusMargin, supplierId: supId, wasPricing: b.Book_Status === "Pricing" });
        if (pr.unitSurplusMargin < 0) res.warning = "يُباع بأقل من التكلفة";
        ok++;
        if (!payload.dryRun) DB_Engine.updateRecordByPK(S.BOOKS, "Book_ID", id, {
          Supplier_ID: supId, Cover_Price: pr.coverPrice, Supplier_Discount_Pct: pr.supplierDiscountPct, Initial_Purchase_Price: pr.initialPurchasePrice,
          Volume_Discount_Share_Pct: 0, Standard_Net_Cost: pr.standardNetCost, Emp_Discount_Pct: pr.empDiscountPct, Emp_Selling_Price: pr.empSellingPrice,
          Book_Status: b.Book_Status === "Pricing" ? "Available" : b.Book_Status });
      });
      const bad = results.filter(x => !x.ok).length;
      if (!payload.dryRun && ok) DB_Engine.logAudit(session.userId, session.role, "Catalog", "BULK_PRICE_BOOKS", "-", null, { priced: ok, rejected: bad, rules: pubRule, rest: def.supplierDiscountPct });
      // حفظ القواعد لتظهر في المرة القادمة
      if (!payload.dryRun && (Object.keys(pubRule).length || (def.supplierDiscountPct !== undefined && def.supplierDiscountPct !== ""))) {
        const val = JSON.stringify({ publishers: pubRule, rest: def.supplierDiscountPct === undefined ? "" : def.supplierDiscountPct, supplierId: Util.str(def.supplierId) });
        const row = DB_Engine.getAllRecords(S.SETTINGS).find(x => x.Setting_Key === "SUPPLIER_DISCOUNT_RULES");
        const rec = { Setting_Key: "SUPPLIER_DISCOUNT_RULES", Setting_Value: val, Data_Type: "JSON", Description: "قواعد خصم المكتبة حسب الناشر (تُعدَّل من التسعير الجماعي)", Updated_At: Util.now(), Updated_By: Util.actor(session) };
        if (row) DB_Engine.updateRecordByPK(S.SETTINGS, "Setting_Key", "SUPPLIER_DISCOUNT_RULES", rec); else DB_Engine.insertRecordsBatch(S.SETTINGS, [rec]);
      }
      return { success: true, dryRun: !!payload.dryRun, results: results, priced: ok, rejected: bad,
        message: payload.dryRun ? "معاينة: " + ok + " صالح و" + bad + " مرفوض." : "تم تسعير " + ok + " كتاباً وإتاحتها للحجز" + (bad ? "، ورُفض " + bad + " سطراً (راجع الأخطاء)." : ".") };
    });
  },

  bulkImportBooks: function(session, booksArray) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const st = getSettings_();
      const sups = {};
      DB_Engine.getAllRecords(S.SUPPLIERS).forEach(s => sups[Util.str(s.Supplier_ID)] = s);
      const map = {};
      const byUpper = {};
      DB_Engine.getAllRecords(S.BOOKS).forEach(b => { const k = Util.str(b.Book_ID); map[k] = b; byUpper[k.toUpperCase()] = k; });
      let added = 0, updated = 0;
      const errors = [];
      booksArray.forEach((inp, idx) => {
        const rawId = Util.str(inp.Book_ID);
        if (!rawId) return;
        const id = byUpper[rawId.toUpperCase()] || rawId;
        // حماية من لصق أعمدة بترتيب خاطئ (مثل وضع السعر مكان اسم الكتاب)
        if (/^[\d.,\s%]+$/.test(Util.str(inp.Book_Name)) || /^[\d.,\s%]+$/.test(Util.str(inp.Stage))) { errors.push("سطر " + (idx + 1) + " (" + id + "): الاسم أو المرحلة رقم — راجع ترتيب الأعمدة"); return; }
        const old = map[id] || {};
        const cand = {
          Grade: inp.Grade || old.Grade || "", Book_Name: Util.str(inp.Book_Name) || old.Book_Name || "",
          Publisher: inp.Publisher || old.Publisher || "", Subject: inp.Subject || old.Subject || "",
          Book_Part: inp.Book_Part || old.Book_Part || "", School_Types: inp.School_Types || old.School_Types || ""
        };
        const dup = this.findDuplicateBook_(Object.keys(map).map(k => map[k]), cand, id);
        if (dup) { errors.push("سطر " + (idx + 1) + " (" + id + "): كتاب مكرر في نفس الصف مع (" + dup.Book_ID + " — " + dup.Book_Name + ")"); return; }
        const sup = sups[Object.keys(sups)[0]]; // كل الكتب تتبع المكتبة الرئيسية المسجلة
        if (!(Util.num(inp.Cover_Price) > 0)) { // بلا سعر: يُضاف بحالة «جاري التسعير»
          if (!map[id]) { added++; byUpper[id.toUpperCase()] = id; } else updated++;
          map[id] = Object.assign({}, old, {
            Book_ID: id, Book_Name: cand.Book_Name, Stage: inp.Stage || old.Stage || "", Grade: cand.Grade,
            Subject: cand.Subject, Publisher: cand.Publisher || "-", Supplier_ID: sup ? sup.Supplier_ID : (old.Supplier_ID || ""),
            School_Types: cand.School_Types, Book_Part: cand.Book_Part,
            Cover_Price: "", Supplier_Discount_Pct: "", Initial_Purchase_Price: "", Volume_Discount_Share_Pct: "", Standard_Net_Cost: "",
            Emp_Discount_Pct: "", Emp_Selling_Price: "", Book_Status: "Pricing" });
          return;
        }
        if (!sup) { errors.push("سطر " + (idx + 1) + ": مكتبة غير صحيحة"); return; }
        const p = FinancialEngine.calculateBookPricing(inp.Cover_Price, inp.Supplier_Discount_Pct, 0,
          inp.Emp_Discount_Pct !== undefined && inp.Emp_Discount_Pct !== "" ? inp.Emp_Discount_Pct : st.UNIFIED_EMP_DISCOUNT_PCT);
        if (map[id]) updated++; else { added++; byUpper[id.toUpperCase()] = id; }
        map[id] = Object.assign({}, old, {
          Book_ID: id, Book_Name: cand.Book_Name, Stage: inp.Stage || old.Stage || "", Grade: cand.Grade, Subject: cand.Subject,
          Publisher: cand.Publisher || "-", Supplier_ID: sup.Supplier_ID, Cover_Price: p.coverPrice,
          Supplier_Discount_Pct: p.supplierDiscountPct, Initial_Purchase_Price: p.initialPurchasePrice,
          Volume_Discount_Share_Pct: 0, Standard_Net_Cost: p.standardNetCost,
          Emp_Discount_Pct: p.empDiscountPct, Emp_Selling_Price: p.empSellingPrice,
          School_Types: cand.School_Types, Book_Part: cand.Book_Part, Cover_URL: old.Cover_URL || "",
          Tracks: inp.Tracks !== undefined ? inp.Tracks : (old.Tracks || ""),
          Book_Status: inp.Book_Status || (old.Book_Status && old.Book_Status !== "Pricing" ? old.Book_Status : "Available")
        });
      });
      DB_Engine.overwriteTableData(S.BOOKS, Object.keys(map).map(k => map[k]));
      DB_Engine.logAudit(session.userId, session.role, "Catalog", "BULK_IMPORT_BOOKS", "-", null, { added: added, updated: updated });
      return { success: true, message: "تم استيراد الكتب (إضافة " + added + " | تحديث " + updated + ")" + (errors.length ? " — أخطاء: " + errors.join("؛ ") : "") };
    });
  },

  /** إضافة أو تعديل ملف موظف (موارد بشرية) مع التحقق من عدم التكرار وتسجيل التدقيق */
  saveEmployee: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), p = payload || {};
      const origId = Util.str(p.origEmpId);
      const id = Util.str(p.empId || origId).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
      const name = Util.str(p.fullName).slice(0, 120);
      Util.require(id, "أدخل الكود الوظيفي / رقم العضوية.");
      Util.require(name.length >= 3, "أدخل اسم الموظف بشكل صحيح.");
      const all = DB_Engine.getAllRecords(S.EMPLOYEES);
      const existing = origId ? all.find(e => Util.str(e.Emp_ID) === origId) : all.find(e => Util.str(e.Emp_ID) === id);
      if (!origId && existing && !p.allowUpdate) {
        Util.require(false, "الكود الوظيفي «" + id + "» مسجّل بالفعل باسم (" + existing.Full_Name + "). عدّل ملفه بدلاً من تكراره.");
      }
      const fullNidRaw = Util.str(p.nationalId).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
      if (fullNidRaw) {
        Util.require(/^[23][0-9]{13}$/.test(fullNidRaw), "الرقم القومي الكامل يجب أن يكون 14 رقماً صحيحاً يبدأ بـ 2 أو 3.");
        const nidDup = all.find(e => Util.str(e.Emp_ID) !== (existing ? Util.str(existing.Emp_ID) : id) && Util.str(e.National_ID) === fullNidRaw);
        Util.require(!nidDup, "الرقم القومي مسجّل بالفعل للموظف (" + (nidDup ? nidDup.Emp_ID + " — " + nidDup.Full_Name : "") + ").");
      }
      const fullNid = fullNidRaw || (existing ? Util.str(existing.National_ID) : "");
      const natRaw = Util.str(p.natIdLast4).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
      const nat4 = fullNidRaw ? fullNidRaw.slice(-4) : (natRaw ? natRaw.slice(-4).padStart(4, "0") : (existing ? Util.str(existing.National_ID_Last4) : ""));
      if (!fullNidRaw && natRaw) Util.require(natRaw.length >= 4, "آخر 4 أرقام من الرقم القومي يجب أن تكون 4 أرقام صحيحة.");
      const mobIn = Util.str(p.mobile);
      const mob = mobIn ? AuthEngine.normalizeMobile(mobIn) : (existing ? Util.str(existing.Mobile) : "");
      if (mobIn) {
        Util.require(/^01[0-9]{9}$/.test(mob), "رقم الموبايل غير صحيح (11 رقماً يبدأ بـ 01).");
        const mobDup = all.find(e => Util.str(e.Emp_ID) !== (existing ? Util.str(existing.Emp_ID) : id) && AuthEngine.normalizeMobile(e.Mobile) === mob);
        Util.require(!mobDup, "رقم الموبايل مسجّل بالفعل للموظف (" + (mobDup ? mobDup.Emp_ID + " — " + mobDup.Full_Name : "") + ").");
      }
      const mob2In = Util.str(p.mobile2);
      const mob2 = mob2In ? AuthEngine.normalizeMobile(mob2In) : "";
      if (mob2In) Util.require(/^01[0-9]{9}$/.test(mob2), "رقم الموبايل الإضافي غير صحيح.");

      const empStatus = Util.str(p.employmentStatus) === "موقوف" ? "موقوف" : "ساري";
      const instAllowed = p.installmentAllowed === false || String(p.installmentAllowed) === "false" ? false : true;
      const editPerm = p.editPermitted !== undefined ? (p.editPermitted === true || String(p.editPermitted) === "true") : (existing ? Util.bool(existing.Edit_Permitted) : false);
      const maxLim = Math.max(0, Util.num(p.maxCreditLimit));
      const now = Util.now();
      const rec = Object.assign({}, existing || {}, {
        Emp_ID: existing ? Util.str(existing.Emp_ID) : id,
        Full_Name: name,
        National_ID: fullNid,
        National_ID_Last4: nat4,
        Mobile: mob,
        Mobile2: mob2,
        Email: Util.str(p.email).slice(0, 120),
        Address: Util.str(p.address).slice(0, 220),
        Department: Util.str(p.department).slice(0, 120),
        Job_Title: Util.str(p.jobTitle).slice(0, 120),
        Grade_Title: Util.str(p.gradeTitle).slice(0, 80),
        Union_Org: Util.str(p.unionOrg).slice(0, 60),
        Member_State: Util.str(p.memberState).slice(0, 40),
        Hire_Date: Util.str(p.hireDate).slice(0, 20),
        Retirement_Date: Util.str(p.retirementDate).slice(0, 20),
        Insurance_No: Util.str(p.insuranceNo).slice(0, 40),
        Qualification: Util.str(p.qualification).slice(0, 80),
        Specialization: Util.str(p.specialization).slice(0, 100),
        Marital_Status: Util.str(p.maritalStatus).slice(0, 30),
        Employment_Status: empStatus,
        Installment_Allowed: instAllowed,
        Edit_Permitted: editPerm,
        Max_Credit_Limit: maxLim,
        Notes: Util.str(p.notes).slice(0, 300),
        Updated_At: now
      });
      if (existing) {
        DB_Engine.updateRecordByPK(S.EMPLOYEES, "Emp_ID", existing.Emp_ID, rec);
        DB_Engine.logAudit(session.userId, session.role, "Employees", "SAVE_EMPLOYEE", existing.Emp_ID, existing, rec);
        return { success: true, message: "تم تحديث ملف الموظف (" + rec.Full_Name + ") بنجاح.", employee: rec };
      }
      DB_Engine.insertRecordsBatch(S.EMPLOYEES, [rec]);
      DB_Engine.logAudit(session.userId, session.role, "Employees", "SAVE_EMPLOYEE", rec.Emp_ID, null, rec);
      return { success: true, message: "تمت إضافة الموظف (" + rec.Full_Name + " — " + rec.Emp_ID + ") بنجاح.", employee: rec };
    });
  },

  /** حذف موظف بأمان: يُمنع الحذف إذا كان له حجوزات أو فواتير أو مدفوعات سابقة */
  deleteEmployee: function(session, empId) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), id = Util.str(empId);
      Util.require(id, "حدد الكود الوظيفي للموظف.");
      const all = DB_Engine.getAllRecords(S.EMPLOYEES);
      const emp = all.find(e => Util.str(e.Emp_ID) === id);
      Util.require(emp, "الموظف غير موجود: " + id);
      const hasRes = DB_Engine.getAllRecords(S.RES_HEADER).some(r => Util.str(r.Emp_ID) === id) || DB_Engine.getAllRecords(S.RES_ITEMS).some(r => Util.str(r.Emp_ID) === id);
      const hasInv = DB_Engine.getAllRecords(S.EMP_INVOICES).some(v => Util.str(v.Emp_ID) === id) || DB_Engine.getAllRecords(S.INSTALLMENTS).some(v => Util.str(v.Emp_ID) === id);
      const hasPay = DB_Engine.getAllRecords(S.EMP_PAYMENTS).some(p => Util.str(p.Emp_ID) === id) || DB_Engine.getAllRecords(S.DELIVERY_RETURNS).some(p => Util.str(p.Party_ID) === id);
      Util.require(!hasRes && !hasInv && !hasPay, "لا يمكن حذف موظف له حجوزات أو فواتير أو إيصالات سابقة — يمكنك إيقاف حسابه (موقوف) للحفاظ على السجل المالي.");
      DB_Engine.overwriteTableData(S.EMPLOYEES, all.filter(e => Util.str(e.Emp_ID) !== id));
      DB_Engine.logAudit(session.userId, session.role, "Employees", "DELETE_EMPLOYEE", id, emp, null);
      return { success: true, message: "تم حذف الموظف (" + emp.Full_Name + " — " + id + ") بنجاح." };
    });
  },

  /** منح أو سحب تصريح تعديل البيانات للموظف (تخضع تعديلاته لموافقة الإدارة قبل التطبيق) */
  toggleEmpEditPermit: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), id = Util.str(payload && payload.empId);
      const allowed = payload && (payload.allowed === true || String(payload.allowed) === "true");
      const emp = DB_Engine.getAllRecords(S.EMPLOYEES).find(e => Util.str(e.Emp_ID) === id);
      Util.require(emp, "الموظف غير موجود.");
      DB_Engine.updateRecordByPK(S.EMPLOYEES, "Emp_ID", id, { Edit_Permitted: allowed, Updated_At: Util.now() });
      DB_Engine.logAudit(session.userId, session.role, "Employees", "TOGGLE_EMP_EDIT_PERMIT", id, { Edit_Permitted: Util.bool(emp.Edit_Permitted) }, { Edit_Permitted: allowed });
      return { success: true, message: allowed ? "تم تفعيل تصريح تعديل البيانات للموظف (" + emp.Full_Name + "). أي تعديل يرسله سيخضع لموافقة الإدارة." : "تم إغلاق تصريح تعديل البيانات للموظف (" + emp.Full_Name + ")." };
    });
  },

  /** إرسال طلب تعديل بيانات من الموظف (بعد منحه التصريح) ← يُحفظ بحالة Pending بانتظار موافقة الإدارة */
  submitEmpChangeRequest: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), id = Util.str(session.empId);
      const emp = DB_Engine.getAllRecords(S.EMPLOYEES).find(e => Util.str(e.Emp_ID) === id);
      Util.require(emp, "ملف الموظف غير موجود.");
      Util.require(Util.bool(emp.Edit_Permitted), "غير مصرح بتعديل البيانات حالياً — اطلب من مسؤول المبادرة تفعيل تصريح التعديل لك.");
      const ALLOWED = {
        Mobile: "الموبايل الأساسي", Mobile2: "موبايل إضافي", Email: "البريد الإلكتروني",
        Address: "العنوان", Qualification: "المؤهل الدراسي", Specialization: "التخصص",
        Marital_Status: "الحالة الاجتماعية", Department: "جهة العمل / الإدارة", Job_Title: "الوظيفة"
      };
      const raw = (payload && payload.changes) || {};
      const changes = {};
      Object.keys(ALLOWED).forEach(k => {
        if (raw[k] === undefined) return;
        let v = Util.str(raw[k]).slice(0, 200);
        if (k === "Mobile" || k === "Mobile2") {
          if (v) { v = AuthEngine.normalizeMobile(v); Util.require(/^01[0-9]{9}$/.test(v), "رقم " + ALLOWED[k] + " غير صحيح (11 رقماً يبدأ بـ 01)."); }
        }
        if (v !== Util.str(emp[k])) changes[k] = { from: Util.str(emp[k]), to: v };
      });
      Util.require(Object.keys(changes).length > 0, "لم تُجرِ أي تعديل جديد على بياناتك.");
      const reqId = "ECR-" + id + "-" + String(Date.now()).slice(-6);
      const rec = {
        Req_ID: reqId, Emp_ID: id, Emp_Name: Util.str(emp.Full_Name),
        Changes_JSON: JSON.stringify(changes), Reason: Util.str(payload && payload.reason).slice(0, 250),
        Status: "Pending", Created_At: Util.now(), Reviewed_At: "", Reviewed_By: "", Review_Note: ""
      };
      DB_Engine.insertRecordsBatch(S.EMP_CHANGE_REQUESTS, [rec]);
      DB_Engine.logAudit(id, "EMPLOYEE", "Employees", "SUBMIT_EMP_CHANGE_REQUEST", reqId, null, changes);
      return { success: true, message: "تم إرسال طلب تعديل بياناتك للإدارة للمراجعة والاعتماد.", request: rec };
    });
  },

  /** مراجعة طلب تعديل بيانات موظف (اعتماد وتطبيق فوري على 03_Employees أو رفض مع سبب) */
  reviewEmpChangeRequest: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), reqId = Util.str(payload && payload.reqId), decision = Util.str(payload && payload.decision);
      Util.require(decision === "Approved" || decision === "Rejected", "قرار غير صالح.");
      const req = DB_Engine.getAllRecords(S.EMP_CHANGE_REQUESTS).find(r => Util.str(r.Req_ID) === reqId);
      Util.require(req, "طلب التعديل غير موجود.");
      Util.require(Util.str(req.Status) === "Pending", "تمت مراجعة هذا الطلب مسبقاً.");
      const now = Util.now(), actor = Util.actor(session), note = Util.str(payload && payload.note).slice(0, 250);
      if (decision === "Approved") {
        const emp = DB_Engine.getAllRecords(S.EMPLOYEES).find(e => Util.str(e.Emp_ID) === Util.str(req.Emp_ID));
        Util.require(emp, "ملف الموظف غير موجود.");
        let ch = {}; try { ch = JSON.parse(req.Changes_JSON || "{}"); } catch (_) {}
        const patch = { Updated_At: now };
        Object.keys(ch).forEach(k => { patch[k] = ch[k] && ch[k].to !== undefined ? ch[k].to : ch[k]; });
        if (patch.Mobile) {
          const all = DB_Engine.getAllRecords(S.EMPLOYEES);
          const dup = all.find(e => Util.str(e.Emp_ID) !== Util.str(emp.Emp_ID) && AuthEngine.normalizeMobile(e.Mobile) === AuthEngine.normalizeMobile(patch.Mobile));
          Util.require(!dup, "لا يمكن الاعتماد: الموبايل الجديد مسجّل لموظف آخر (" + (dup ? dup.Full_Name : "") + ").");
        }
        DB_Engine.updateRecordByPK(S.EMPLOYEES, "Emp_ID", emp.Emp_ID, patch);
        DB_Engine.logAudit(session.userId, session.role, "Employees", "APPROVE_EMP_CHANGE_REQUEST", reqId, emp, patch);
      } else {
        DB_Engine.logAudit(session.userId, session.role, "Employees", "REJECT_EMP_CHANGE_REQUEST", reqId, null, { note: note });
      }
      DB_Engine.updateRecordByPK(S.EMP_CHANGE_REQUESTS, "Req_ID", reqId, { Status: decision, Reviewed_At: now, Reviewed_By: actor, Review_Note: note });
      return { success: true, message: decision === "Approved" ? "تم اعتماد وتطبيق تعديلات الموظف (" + req.Emp_Name + ") بنجاح." : "تم رفض طلب تعديل الموظف (" + req.Emp_Name + ")." };
    });
  },

  /** حفظ/تحديث قائمة أسرة الموظف من ملف الموارد البشرية (تتزامن تلقائياً مع «أبنائي / أسرتي» لدى الموظف) */
  saveEmployeeFamily: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), id = Util.str(payload && payload.empId);
      const emp = DB_Engine.getAllRecords(S.EMPLOYEES).find(e => Util.str(e.Emp_ID) === id);
      Util.require(emp, "الموظف غير موجود.");
      const arr = Array.isArray(payload && payload.kids) ? payload.kids : [];
      Util.require(arr.length <= 15, "الحد الأقصى 15 فرداً في الأسرة.");
      const clean = arr.map(k => {
        const o = {
          name: Util.str(k && k.name).replace(/[|<>—]/g, " ").slice(0, 40),
          gender: k && k.gender === "g" ? "g" : "b",
          grade: Util.str(k && k.grade).slice(0, 40),
          type: Util.str((k && (k.type || k.schoolType)) || "").slice(0, 30),
          track: Util.str(k && k.track).slice(0, 40),
          rel: Util.str(k && k.rel).replace(/[|<>—]/g, " ").slice(0, 30),
          coreId: (k && k.coreId && !Util.str(k.rel)) ? Util.str(k.coreId).slice(0, 40) : ""
        };
        if (k && k.stage) o.stage = Util.str(k.stage).slice(0, 30);
        if (k && k.uni) o.uni = Util.str(k.uni).slice(0, 80);
        if (k && k.birthDate) o.birthDate = Util.str(k.birthDate).slice(0, 16);
        return o;
      }).filter(k => k.name || k.grade);
      DB_Engine.updateRecordByPK(S.EMPLOYEES, "Emp_ID", id, { Kids_JSON: JSON.stringify({ y: this.schoolYear_(), kids: clean }), Updated_At: Util.now() });
      DB_Engine.logAudit(session.userId, session.role, "Employees", "SAVE_EMPLOYEE_FAMILY", id, { count: this.kidsOf_(emp).length }, { count: clean.length });
      return { success: true, message: "تم تحديث بيانات الأسرة (" + clean.length + " فرد) ومزامنتها تلقائياً مع حساب الموظف.", kids: clean };
    });
  },

  bulkImportEmployees: function(session, employeesArray) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const map = {};
      DB_Engine.getAllRecords(S.EMPLOYEES).forEach(e => map[Util.str(e.Emp_ID)] = e);
      let added = 0, updated = 0;
      const errors = [];
      employeesArray.forEach((inp, idx) => {
        const id = Util.str(inp.Emp_ID);
        if (!id) return;
        const nat = Util.str(inp.National_ID_Last4).padStart(4, "0");
        const mob = AuthEngine.normalizeMobile(inp.Mobile);
        if (!/^\d{4}$/.test(nat) || !/^01\d{9}$/.test(mob)) { errors.push("سطر " + (idx + 1) + " (" + id + "): رقم قومي أو موبايل غير صحيح"); return; }
        const old = map[id];
        if (old) updated++; else added++;
        map[id] = Object.assign({}, old || {}, {
          Emp_ID: id, Full_Name: Util.str(inp.Full_Name) || (old ? old.Full_Name : ""), National_ID_Last4: nat, Mobile: mob,
          Department: inp.Department || (old ? old.Department : ""), Job_Title: inp.Job_Title || (old ? old.Job_Title : ""),
          Member_State: inp.Member_State || (old ? old.Member_State : ""),
          Employment_Status: inp.Employment_Status || (old ? old.Employment_Status : "ساري"),
          Installment_Allowed: inp.Installment_Allowed !== undefined ? inp.Installment_Allowed !== false : (old ? old.Installment_Allowed : true),
          Max_Credit_Limit: Util.num(inp.Max_Credit_Limit) || (old ? old.Max_Credit_Limit : ""),
          Notes: inp.Notes || (old ? old.Notes : ""), Updated_At: Util.now(), Kids_JSON: old ? old.Kids_JSON || "" : ""
        });
      });
      DB_Engine.overwriteTableData(S.EMPLOYEES, Object.keys(map).map(k => map[k]));
      DB_Engine.logAudit(session.userId, session.role, "Employees", "BULK_IMPORT", "-", null, { added: added, updated: updated });
      return { success: true, message: "تم الاستيراد (إضافة " + added + " | تحديث " + updated + ")" + (errors.length ? " — مرفوض: " + errors.join("؛ ") : "") };
    });
  },

  saveSupplier: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const list = DB_Engine.getAllRecords(S.SUPPLIERS);
      Util.require(Util.str(payload.supplierName), "أدخل اسم المكتبة.");
      const supId = Util.str(payload.supplierId) || ("SUP-" + ("0" + (list.reduce((m, s) => Math.max(m, parseInt(String(s.Supplier_ID).replace(/\D/g, ""), 10) || 0), 0) + 1)).slice(-2));
      const existing = list.find(s => Util.str(s.Supplier_ID) === supId);
      const volPct = payload.volumeDiscountPct !== undefined && payload.volumeDiscountPct !== ""
        ? Util.num(payload.volumeDiscountPct)
        : (existing && existing.Volume_Discount_Pct !== undefined && existing.Volume_Discount_Pct !== "" ? Util.num(existing.Volume_Discount_Pct) : 3);
      const obj = {
        Supplier_ID: supId, Supplier_Name: payload.supplierName, Contact_Person: payload.contactPerson || (existing ? existing.Contact_Person : "-"),
        Phone: payload.phone || (existing ? existing.Phone : ""), Volume_Discount_Pct: volPct,
        Return_Policy_Days: Util.num(payload.returnPolicyDays) || (existing ? existing.Return_Policy_Days : 30),
        Payment_Terms: payload.paymentTerms || (existing ? existing.Payment_Terms : "-"),
        Contract_Notes: payload.contractNotes || (existing ? existing.Contract_Notes : ""), Is_Active: true
      };
      if (existing) DB_Engine.updateRecordByPK(S.SUPPLIERS, "Supplier_ID", supId, obj);
      else DB_Engine.insertRecordsBatch(S.SUPPLIERS, [obj]);
      const moved = this.assignBooksToMainSupplier_(); // أول مكتبة تُسجَّل تصبح الرئيسية وتُربط بها كل الكتب
      DB_Engine.logAudit(session.userId, session.role, "Suppliers", "SAVE_SUPPLIER", supId, existing, obj);
      return { success: true, message: "تم حفظ بيانات المكتبة (" + supId + ")." + (moved ? " رُبط " + moved + " كتاباً بالمكتبة الرئيسية." : "") };
    });
  },

  /**
   * تصفير بيانات التشغيل (للمدير فقط وبكلمة تأكيد): يحذف المراحل والحجوزات والتوريدات والفواتير والأقساط والمدفوعات
   * والمخزون والمصروفات وإغلاقات الخزينة ويصفّر الترقيم. يحتفظ بسجل التدقيق وبيانات الأعضاء والحسابات والكتالوج وأسعاره.
   * ينشئ خادم الكتب نسخة مقفلة داخل نفس معاملة التصفير.
   */
  resetOperationalData: function(session, payload) {
    Util.require(session && session.role === "Admin" && Util.str(session.userId) === "USR-01", "هذه العملية لمدير المنظومة فقط.");
    const locked = Util.bool(getSettings_().RESET_LOCKED);
    Util.require(!locked || (payload && payload.unlockOnce === "تصفير بيانات التشغيل"), "التصفير مقفول. أكّد فتح القفل لهذه العملية فقط.");
    Util.require(Util.str(payload && payload.confirm) === "تصفير", "اكتب كلمة «تصفير» للتأكيد.");
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const current = [S.PHASES,S.RES_HEADER,S.RES_ITEMS,S.EMP_PAYMENTS].map(t => DB_Engine.getAllRecords(t).length).join("/");
      Util.require(payload.review === current, "تغيّرت بيانات التشغيل أو لم تُراجع بعد. حدّث اللوحة وراجع الأعداد قبل التصفير.");
      const tables = [S.PHASES, S.RES_HEADER, S.RES_ITEMS, S.RES_AUDIT, S.PO_SNAPSHOT, S.SUP_INV_HEADER, S.SUP_INV_ITEMS, S.INVENTORY,
        S.DELIVERY_RETURNS, S.EMP_INVOICES, S.INSTALLMENTS, S.EMP_PAYMENTS, S.SUP_LEDGER, S.EXPENSES, S.COUNTERS, S.CASH_CLOSINGS,
        S.PRICE_LISTS, S.PRICE_ITEMS];
      const counts = {};
      tables.forEach(n => { counts[n] = DB_Engine.getAllRecords(n).length; DB_Engine.overwriteTableData(n, []); });
      // تصفير الإعدادات التشغيلية المؤقتة (طابور التحويلات، مواعيد الاستلام، روابط المكتبات، تتبع التوريد)
      const clearKeys = { HIDE_PRICES_PHASES: "{}", ANNOUNCEMENTS: JSON.stringify(this.announcements_().filter(x=>!x.phaseId)), PICKUP_SCHEDULE: "", PAYMENT_CLAIMS_QUEUE: "[]", SUPPLIER_PORTAL_TOKENS: "{}", PO_TRACKING: "{}" };
      const stRows = DB_Engine.getAllRecords(S.SETTINGS);
      Object.keys(clearKeys).forEach(k => {
        if (stRows.some(r => r.Setting_Key === k)) DB_Engine.updateRecordByPK(S.SETTINGS, "Setting_Key", k, { Setting_Value: clearKeys[k], Updated_At: Util.now() });
      });
      // مسح مسودات السلة القديمة من سجلات الموظفين مع الإبقاء الكامل على بيانات الموظفين وأبنائهم
      const emps = DB_Engine.getAllRecords(S.EMPLOYEES);
      if (emps.some(e => Util.str(e.Cart_Draft))) {
        emps.forEach(e => { e.Cart_Draft = ""; });
        DB_Engine.overwriteTableData(S.EMPLOYEES, emps);
      }
      this.upsertSettingRow_(session,"RESET_LOCKED",true,"BOOLEAN","قفل تصفير بيانات التشغيل");
      DB_Engine.logAudit(session.userId, session.role, "System", "RESET_OPERATIONAL_DATA", "ALL", counts, null);
      return { success: true, message: "تم تصفير كافة البيانات التجريبية والمراحل وقوائم الأسعار القديمة، وبقيت بيانات الموظفين والكتب وأسعارها الحالية كأساس للموسم الجديد.", counts: counts };
    });
  },

  /**
   * حذف مكتبة: مسموح فقط إن لم يرتبط بها طلب توريد أو فاتورة أو حركة حساب أو مرتجع.
   * المكتبة الرئيسية (أول مكتبة) تتبعها كل الكتب: عند حذفها تصبح التالية رئيسية وتنتقل إليها الكتب،
   * ولا تُحذف إن كانت الوحيدة وفي الكتالوج كتب.
   */
  deleteSupplier: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const list = DB_Engine.getAllRecords(S.SUPPLIERS);
      const supId = Util.str(payload.supplierId);
      const sup = list.find(s => Util.str(s.Supplier_ID) === supId);
      Util.require(sup, "المكتبة غير موجودة: " + supId);
      const used = [];
      getDatabaseSchemaDefinition_().forEach(t => {
        if (t.name === S.SUPPLIERS || t.name === S.BOOKS || t.headers.indexOf("Supplier_ID") === -1) return;
        const c = DB_Engine.getAllRecords(t.name).filter(r => Util.str(r.Supplier_ID) === supId).length;
        if (c) used.push(t.name.replace(/^\d+_/, "") + " (" + c + ")");
      });
      const rets = DB_Engine.getAllRecords(S.DELIVERY_RETURNS).filter(r => r.Doc_Type === "SUPPLIER_RETURN" && Util.str(r.Party_ID) === supId).length;
      if (rets) used.push("Supplier_Returns (" + rets + ")");
      Util.require(!used.length, "لا يمكن حذف المكتبة " + (sup.Supplier_Name || supId) + " لارتباطها بسجلات: " + used.join("، ") + ".");
      const isMain = Util.str(list[0].Supplier_ID) === supId;
      const bookCount = DB_Engine.getAllRecords(S.BOOKS).length;
      Util.require(!(isMain && list.length === 1 && bookCount), "لا يمكن حذف المكتبة الرئيسية الوحيدة — كل كتب الكتالوج (" + bookCount + ") تابعة لها. سجّل مكتبة أخرى أولاً.");
      DB_Engine.overwriteTableData(S.SUPPLIERS, list.filter(s => Util.str(s.Supplier_ID) !== supId));
      const moved = isMain ? this.assignBooksToMainSupplier_() : 0;
      DB_Engine.logAudit(session.userId, session.role, "Suppliers", "DELETE_SUPPLIER", supId, sup, null);
      const main = this.mainSupplier_();
      return { success: true, message: "تم حذف المكتبة (" + (sup.Supplier_Name || supId) + ")." + (isMain && main ? " المكتبة الرئيسية الآن: " + main.Supplier_Name + (moved ? " ونُقل إليها " + moved + " كتاباً." : ".") : "") };
    });
  },

  // --------------------------------------------------------------------------
  // الحصر التجميعي وطلب التوريد
  // --------------------------------------------------------------------------

  /**
   * المطلوب من المكتبة لكل كتاب = احتياج المرحلة − (الرصيد الحر + نواقص مستحقة على المكتبة)
   * بعد أن يأخذ المنتظرون من المراحل السابقة نصيبهم أولاً.
   */
  generatePurchaseOrderSnapshot: function(session, phaseId) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const phase = this.getPhase_(phaseId);
      this.guardCarry_(phase);
      Util.require(!this.isBookingOpen_(phase), "أغلق الحجز لهذه المرحلة أولاً قبل تجميد الحصر.");
      const invs = DB_Engine.getAllRecords(S.SUP_INV_HEADER).filter(h => Util.str(h.Phase_ID) === Util.str(phaseId) && h.Status !== "Voided");
      Util.require(invs.length === 0, "تم استلام فواتير على هذه المرحلة، ولا يمكن إعادة تجميد الحصر.");
      this.assignBooksToMainSupplier_();

      const books = DB_Engine.getAllRecords(S.BOOKS);
      const items = DB_Engine.getAllRecords(S.RES_ITEMS).filter(i => !this.isCancelledItem_(i));
      const snap = this.getStockSnapshot_(items);
      const allPO = DB_Engine.getAllRecords(S.PO_SNAPSHOT);
      const otherPO = allPO.filter(p => Util.str(p.Phase_ID) !== Util.str(phaseId));

      const need = {}, waitingPrev = {}, owedPrev = {};
      items.forEach(i => {
        const b = Util.str(i.Book_ID);
        const unmet = Math.max(0, Util.num(i.Requested_Qty) - Util.num(i.Allocated_Qty));
        if (Util.str(i.Phase_ID) === Util.str(phaseId)) need[b] = (need[b] || 0) + unmet;
        else waitingPrev[b] = (waitingPrev[b] || 0) + unmet;
      });
      otherPO.filter(p => p.Line_Status === "Open").forEach(p => {
        owedPrev[Util.str(p.Book_ID)] = (owedPrev[Util.str(p.Book_ID)] || 0) + Util.num(p.Outstanding_Qty);
      });

      const nowStr = Util.now();
      const rows = [];
      books.forEach(book => {
        const b = Util.str(book.Book_ID);
        const n = need[b] || 0;
        if (n <= 0) return;
        const free = Math.max(0, snap[b] ? snap[b].free : 0);
        const wPrev = waitingPrev[b] || 0;
        const owed = owedPrev[b] || 0;
        const freeAfterPrev = Math.max(0, free - wPrev);
        const owedAfterPrev = Math.max(0, owed - Math.max(0, wPrev - free));
        const carry = Math.min(n, freeAfterPrev);
        const pendingUse = Math.min(n - carry, owedAfterPrev);
        const net = n - carry - pendingUse;
        rows.push({
          PO_ID: "PO-" + phaseId + "-" + b, Phase_ID: phaseId, Supplier_ID: book.Supplier_ID, Book_ID: b,
          Total_Requested_Qty: n, Carryover_Stock_Qty: carry, Net_Order_To_Supplier_Qty: net,
          Frozen_At: nowStr, Frozen_By: Util.actor(session), Pending_From_Previous_Qty: pendingUse,
          Received_Qty_To_Date: 0, Outstanding_Qty: net, Line_Status: net > 0 ? "Open" : "Covered_From_Stock"
        });
      });
      DB_Engine.overwriteTableData(S.PO_SNAPSHOT, otherPO.concat(rows));
      if (["Open", "Closed", "Draft"].indexOf(phase.Phase_Status) !== -1) {
        DB_Engine.updateRecordByPK(S.PHASES, "Phase_ID", phase.Phase_ID, { Phase_Status: "Ordered", Order_Send_Date: Util.today(), Manual_Override: false });
      }
      DB_Engine.logAudit(session.userId, session.role, "PO_Snapshot", "FREEZE_PO", phaseId, null, { lines: rows.length });
      const totalNet = rows.reduce((s, r) => s + r.Net_Order_To_Supplier_Qty, 0);
      const totalCarry = rows.reduce((s, r) => s + r.Carryover_Stock_Qty, 0);
      return { success: true, message: "تم تجميد الحصر: " + rows.length + " كتاب، مطلوب من المكتبة " + totalNet + " نسخة، ومغطى من المخزون " + totalCarry + " نسخة.", snapshot: rows };
    });
  },

  /** إلغاء النواقص المستحقة على المكتبة (كتاب لن يُطبع أو لن يُورَّد) */
  cancelPoBackorder: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const po = DB_Engine.getAllRecords(S.PO_SNAPSHOT).find(p => p.PO_ID === Util.str(payload.poId));
      Util.require(po, "سطر طلب التوريد غير موجود.");
      Util.require(Util.str(payload.reason), "اكتب سبب الإلغاء.");
      DB_Engine.updateRecordByPK(S.PO_SNAPSHOT, "PO_ID", po.PO_ID, { Line_Status: "Cancelled", Outstanding_Qty: 0 });
      DB_Engine.logAudit(session.userId, session.role, "PO_Snapshot", "CANCEL_BACKORDER", po.PO_ID, po, { reason: payload.reason });
      return { success: true, message: "تم إلغاء الكمية المستحقة على المكتبة. شغّل التوزيع ليتحول المنتظرون إلى (لم يُورَّد)." };
    });
  },

  // --------------------------------------------------------------------------
  // فاتورة المكتبة والجرد
  // --------------------------------------------------------------------------

  /**
   * الفاتورة تُثبَّت بالكمية المفوترة (سليم + تالف)، ويدخل المخزن السليم فقط،
   * ويُسجَّل التالف مطالبة على المكتبة تلقائياً.
   * خصم الكمية (افتراضياً 3% وقابل للتعديل مع كل فاتورة) يُحتسب على إجمالي الفاتورة بعد خصم الأصناف وليس على كل كتاب بمفرده.
   */
  recordSupplierInvoiceAndStock: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const supplierId = Util.str(payload.supplierId);
      const phaseId = Util.str(payload.phaseId);
      const supInvNo = Util.str(payload.supplierInvoiceNo);
      Util.require(supInvNo, "أدخل رقم فاتورة المكتبة.");
      const phase = this.getPhase_(phaseId);
      const supplier = DB_Engine.getAllRecords(S.SUPPLIERS).find(s => Util.str(s.Supplier_ID) === supplierId);
      Util.require(supplier, "المكتبة غير موجودة.");
      const dup = DB_Engine.getAllRecords(S.SUP_INV_HEADER).find(h => Util.str(h.Supplier_ID) === supplierId && Util.str(h.Supplier_Invoice_No) === supInvNo && h.Status !== "Voided");
      Util.require(!dup, "فاتورة المكتبة رقم " + supInvNo + " مسجلة من قبل.");

      const st = getSettings_();
      const books = {};
      DB_Engine.getAllRecords(S.BOOKS).forEach(b => books[Util.str(b.Book_ID)] = b);
      const volPct = payload.volumeDiscountPct !== undefined && payload.volumeDiscountPct !== ""
        ? Util.num(payload.volumeDiscountPct)
        : (supplier.Volume_Discount_Pct !== undefined && supplier.Volume_Discount_Pct !== "" ? Util.num(supplier.Volume_Discount_Pct) : 3);
      const supInvId = "SINV-" + phaseId + "-" + new Date().getTime();
      const invDate = Util.str(payload.invoiceDate) || Util.today();
      Util.require(invDate.slice(0, 10) <= Util.today(), "تاريخ فاتورة المكتبة مينفعش يكون في المستقبل.");

      let gross = 0, afterFirst = 0, damagedAfterFirst = 0, invoicedUnits = 0;
      const lines = [], stockIn = [];
      (payload.items || []).forEach((ln, idx) => {
        const bId = Util.str(ln.bookId);
        const rec = Math.max(0, parseInt(ln.receivedQty, 10) || 0);
        const dmg = Math.max(0, parseInt(ln.damagedQty, 10) || 0);
        const ord = Math.max(0, parseInt(ln.orderedQty, 10) || 0);
        if (rec + dmg === 0 && ord === 0) return;
        Util.require(books[bId], "كتاب غير موجود بالكتالوج: " + bId);
        const cover = Util.num(ln.coverPrice) || Util.num(books[bId].Cover_Price);
        const disc = ln.itemDiscPct !== undefined && ln.itemDiscPct !== "" ? Util.num(ln.itemDiscPct) : Util.num(books[bId].Supplier_Discount_Pct);
        const unitFirst = FinancialEngine.roundCurrency(cover * (1 - disc / 100));
        const invoiced = rec + dmg;
        gross += cover * invoiced;
        afterFirst += unitFirst * invoiced;
        damagedAfterFirst += unitFirst * dmg;
        invoicedUnits += invoiced;
        let flag = "EXACT";
        if (invoiced === 0 && ord > 0) flag = ln.notPrinted ? "NOT_PRINTED" : "NOT_RECEIVED";
        else if (ord === 0 && invoiced > 0) flag = "UNORDERED_ITEM";
        else if (invoiced < ord) flag = "SHORTAGE";
        else if (invoiced > ord) flag = "SURPLUS";
        const priceMismatch = (Math.abs(cover - Util.num(books[bId].Cover_Price)) > 0.001 || Math.abs(disc - Util.num(books[bId].Supplier_Discount_Pct)) > 0.001);
        lines.push({
          Sup_Inv_Item_ID: supInvId + "-L" + (idx + 1), Sup_Inv_ID: supInvId, Book_ID: bId, Ordered_Qty: ord, Received_Qty: rec,
          Variance_Qty: invoiced - ord, Cover_Price_Invoiced: cover, Item_Discount_Pct_Invoiced: disc,
          Unit_Price_After_First_Disc: unitFirst, Allocated_Volume_Disc_Per_Unit: 0, Actual_Unit_Net_Cost: unitFirst,
          Total_Line_Net_Cost: FinancialEngine.roundCurrency(unitFirst * invoiced), Matching_Flag: flag,
          Admin_Decision_Notes: Util.str(ln.notes), Damaged_Qty: dmg, Price_Mismatch: priceMismatch ? "مختلف عن الكتالوج" : ""
        });
        if (rec > 0) stockIn.push(this.inventoryRow_(session, phaseId, bId, "IN_SUPPLY", rec, unitFirst, supInvId, "توريد فاتورة " + supInvNo));
        if (ln.notPrinted && books[bId].Book_Status === "Available") {
          DB_Engine.updateRecordByPK(S.BOOKS, "Book_ID", bId, { Book_Status: "Not_Yet_Printed" });
        }
        if (ln.updateCatalogPrice && priceMismatch && cover > 0) {
          const empPct = books[bId].Emp_Discount_Pct !== "" && books[bId].Emp_Discount_Pct !== undefined ? books[bId].Emp_Discount_Pct : st.UNIFIED_EMP_DISCOUNT_PCT;
          const pr = FinancialEngine.calculateBookPricing(cover, disc, 0, empPct);
          DB_Engine.updateRecordByPK(S.BOOKS, "Book_ID", bId, {
            Cover_Price: cover, Supplier_Discount_Pct: disc, Standard_Net_Cost: pr.standardNetCost, Emp_Selling_Price: pr.empSellingPrice
          });
        }
      });
      Util.require(invoicedUnits > 0, "لا توجد كميات مفوترة في الفاتورة.");

      afterFirst = FinancialEngine.roundCurrency(afterFirst);
      const volAmt = FinancialEngine.roundCurrency(afterFirst * volPct / 100);
      const net = FinancialEngine.roundCurrency(afterFirst - volAmt);
      const damagedClaim = FinancialEngine.roundCurrency(damagedAfterFirst * (1 - volPct / 100));
      const stated = payload.supplierStatedNet !== undefined && payload.supplierStatedNet !== "" ? Util.num(payload.supplierStatedNet) : "";
      const variance = stated === "" ? 0 : FinancialEngine.roundCurrency(stated - net);
      const header = {
        Sup_Inv_ID: supInvId, Internal_Ref_No: Counter.next("SUP_INV", "SIN"), Supplier_Invoice_No: supInvNo, Supplier_ID: supplierId,
        Phase_ID: phaseId, Invoice_Date: invDate, Gross_Total_Cover: FinancialEngine.roundCurrency(gross),
        Total_After_Item_Discount: afterFirst, Volume_Discount_Pct: volPct, Volume_Discount_Amount: volAmt,
        Net_Payable_Amount: net, Status: Math.abs(variance) > 1 ? "Approved_With_Variance" : "Approved",
        Approved_By: Util.actor(session), Approved_At: Util.now(), Supplier_Stated_Net: stated,
        Variance_Amount: variance, Damaged_Claim_Amount: damagedClaim
      };

      const ledger = [{
        Sup_Trans_ID: "SLED-" + supInvId, Supplier_ID: supplierId, Phase_ID: phaseId, Trans_Date: invDate, Trans_Type: "INVOICE_CREDIT",
        Reference_ID: supInvId, Debit_Amount: 0, Credit_Amount: net, Payment_Channel: "-", Document_Ref: supInvNo,
        Recorded_By: Util.actor(session), Notes: "صافي فاتورة توريد بعد خصم الكمية " + volPct + "%"
      }];
      if (damagedClaim > 0) ledger.push({
        Sup_Trans_ID: "SCLM-" + supInvId, Supplier_ID: supplierId, Phase_ID: phaseId, Trans_Date: invDate, Trans_Type: "DAMAGE_CLAIM",
        Reference_ID: supInvId, Debit_Amount: damagedClaim, Credit_Amount: 0, Payment_Channel: "مطالبة تالف", Document_Ref: supInvNo,
        Recorded_By: Util.actor(session), Notes: "مطالبة المكتبة بقيمة نسخ تالفة/معيبة وردت بالفاتورة"
      });

      DB_Engine.insertRecordsBatch(S.SUP_INV_HEADER, [header]);
      DB_Engine.insertRecordsBatch(S.SUP_INV_ITEMS, lines);
      if (stockIn.length) DB_Engine.insertRecordsBatch(S.INVENTORY, stockIn);
      DB_Engine.insertRecordsBatch(S.SUP_LEDGER, ledger);

      // تحديث المستحق على المكتبة في طلب التوريد: هذه المرحلة أولاً ثم الأقدم
      const po = DB_Engine.getAllRecords(S.PO_SNAPSHOT);
      const phaseOrder = DB_Engine.getAllRecords(S.PHASES).map(p => Util.str(p.Phase_ID));
      lines.forEach(l => {
        let qty = l.Received_Qty;
        const candidates = po.filter(p => Util.str(p.Book_ID) === l.Book_ID && p.Line_Status === "Open")
          .sort((a, b) => (Util.str(a.Phase_ID) === phaseId ? -1 : 0) - (Util.str(b.Phase_ID) === phaseId ? -1 : 0) || phaseOrder.indexOf(Util.str(a.Phase_ID)) - phaseOrder.indexOf(Util.str(b.Phase_ID)));
        candidates.forEach(p => {
          if (qty <= 0) return;
          const take = Math.min(qty, Util.num(p.Outstanding_Qty));
          qty -= take;
          const out = Util.num(p.Outstanding_Qty) - take;
          DB_Engine.updateRecordByPK(S.PO_SNAPSHOT, "PO_ID", p.PO_ID, {
            Received_Qty_To_Date: Util.num(p.Received_Qty_To_Date) + take, Outstanding_Qty: out, Line_Status: out === 0 ? "Fulfilled" : "Open"
          });
          p.Outstanding_Qty = out;
          if (out === 0) p.Line_Status = "Fulfilled";
        });
      });
      if (["Ordered", "Closed"].indexOf(phase.Phase_Status) !== -1) {
        DB_Engine.updateRecordByPK(S.PHASES, "Phase_ID", phase.Phase_ID, { Phase_Status: "Receiving", Manual_Override: false });
      }

      DB_Engine.logAudit(session.userId, session.role, "Supplier_Invoices", "APPROVE_INVOICE", supInvId, null, header);
      const flags = lines.filter(l => l.Matching_Flag !== "EXACT").length;
      let msg = "تم اعتماد الفاتورة " + supInvNo + " بصافي " + net + " ج.م وإضافة السليم للمخزن.";
      if (flags) msg += " يوجد " + flags + " سطر به فروق (نقص/زيادة/لم يُطبع).";
      if (damagedClaim > 0) msg += " مطالبة تالف: " + damagedClaim + " ج.م.";
      if (header.Status === "Approved_With_Variance") msg += " تنبيه: صافي المكتبة يختلف عن حساب المنظومة بـ " + variance + " ج.م.";
      return { success: true, message: msg, invoiceHeader: header, invoiceItems: lines };
    });
  },

  /** عكس/إلغاء فاتورة توريد قبل توزيع مخزونها */
  voidSupplierInvoice: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const supInvId = Util.str(payload.supInvId);
      const reason = Util.str(payload.reason);
      Util.require(supInvId, "حدد الفاتورة المطلوب عكسها.");
      Util.require(reason, "أدخل سبب إلغاء/عكس الفاتورة.");
      const header = DB_Engine.getAllRecords(S.SUP_INV_HEADER).find(h => Util.str(h.Sup_Inv_ID) === supInvId);
      Util.require(header, "فاتورة المكتبة غير موجودة.");
      Util.require(header.Status !== "Voided", "هذه الفاتورة ملغاة بالفعل.");

      const items = DB_Engine.getAllRecords(S.SUP_INV_ITEMS).filter(i => Util.str(i.Sup_Inv_ID) === supInvId);
      const resItems = DB_Engine.getAllRecords(S.RES_ITEMS).filter(i => !this.isCancelledItem_(i));
      const snap = this.getStockSnapshot_(resItems);
      const stockOut = [];
      items.forEach(l => {
        const rec = Util.num(l.Received_Qty);
        if (rec <= 0) return;
        const free = snap[Util.str(l.Book_ID)] ? snap[Util.str(l.Book_ID)].free : 0;
        Util.require(free >= rec, "لا يمكن عكس الفاتورة: تم تخصيص أو تسليم جزء من الكمية الواردة للكتاب " + l.Book_ID + " (الحر بالمخزن " + free + " والمطلوب عكسه " + rec + ").");
        stockOut.push(this.inventoryRow_(session, header.Phase_ID, l.Book_ID, "SUPPLIER_VOID", -rec, Util.num(l.Unit_Price_After_First_Disc), supInvId, "عكس فاتورة توريد " + header.Supplier_Invoice_No + ": " + reason));
      });

      const voidStamp = new Date().getTime();
      const ledger = [{
        Sup_Trans_ID: "SVOID-" + supInvId + "-" + voidStamp, Supplier_ID: header.Supplier_ID, Phase_ID: header.Phase_ID,
        Trans_Date: Util.today(), Trans_Type: "INVOICE_VOID", Reference_ID: supInvId,
        Debit_Amount: Util.num(header.Net_Payable_Amount), Credit_Amount: 0, Payment_Channel: "-",
        Document_Ref: header.Supplier_Invoice_No, Recorded_By: Util.actor(session),
        Notes: "عكس فاتورة توريد ملغاة (" + header.Internal_Ref_No + "): " + reason
      }];
      if (Util.num(header.Damaged_Claim_Amount) > 0) {
        ledger.push({
          Sup_Trans_ID: "SCVOID-" + supInvId + "-" + voidStamp, Supplier_ID: header.Supplier_ID, Phase_ID: header.Phase_ID,
          Trans_Date: Util.today(), Trans_Type: "DAMAGE_CLAIM_VOID", Reference_ID: supInvId,
          Debit_Amount: 0, Credit_Amount: Util.num(header.Damaged_Claim_Amount), Payment_Channel: "عكس مطالبة تالف",
          Document_Ref: header.Supplier_Invoice_No, Recorded_By: Util.actor(session),
          Notes: "عكس مطالبة تالف لفاتورة ملغاة: " + reason
        });
      }

      DB_Engine.updateRecordByPK(S.SUP_INV_HEADER, "Sup_Inv_ID", supInvId, { Status: "Voided" });
      if (stockOut.length) DB_Engine.insertRecordsBatch(S.INVENTORY, stockOut);
      DB_Engine.insertRecordsBatch(S.SUP_LEDGER, ledger);

      // إعادة الكمية المستلمة إلى المستحق في أمر التوريد
      const po = DB_Engine.getAllRecords(S.PO_SNAPSHOT);
      const phaseOrder = DB_Engine.getAllRecords(S.PHASES).map(p => Util.str(p.Phase_ID));
      items.forEach(l => {
        let qty = Util.num(l.Received_Qty);
        if (qty <= 0) return;
        const candidates = po.filter(p => Util.str(p.Book_ID) === Util.str(l.Book_ID) && Util.num(p.Received_Qty_To_Date) > 0)
          .sort((a, b) => (Util.str(a.Phase_ID) === Util.str(header.Phase_ID) ? -1 : 0) - (Util.str(b.Phase_ID) === Util.str(header.Phase_ID) ? -1 : 0) || phaseOrder.indexOf(Util.str(b.Phase_ID)) - phaseOrder.indexOf(Util.str(a.Phase_ID)));
        candidates.forEach(p => {
          if (qty <= 0) return;
          const giveBack = Math.min(qty, Util.num(p.Received_Qty_To_Date));
          qty -= giveBack;
          const recNew = Util.num(p.Received_Qty_To_Date) - giveBack;
          const outNew = Util.num(p.Outstanding_Qty) + giveBack;
          DB_Engine.updateRecordByPK(S.PO_SNAPSHOT, "PO_ID", p.PO_ID, {
            Received_Qty_To_Date: recNew, Outstanding_Qty: outNew, Line_Status: outNew > 0 ? "Open" : p.Line_Status
          });
          p.Received_Qty_To_Date = recNew;
          p.Outstanding_Qty = outNew;
        });
      });

      DB_Engine.logAudit(session.userId, session.role, "Supplier_Invoices", "VOID_INVOICE", supInvId, header, { Status: "Voided", reason: reason });
      return { success: true, message: "تم عكس الفاتورة " + header.Supplier_Invoice_No + " وإخراج كميتها من المخزن وإعادتها للمستحق بأمر التوريد." };
    });
  },

  recordStockAdjustment: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const bId = Util.str(payload.bookId);
      const qty = parseInt(payload.qty, 10) || 0;
      Util.require(qty !== 0, "أدخل كمية التسوية (موجبة للزيادة وسالبة للعجز).");
      Util.require(Util.str(payload.reason), "اكتب سبب التسوية (محضر جرد).");
      const snap = this.getStockSnapshot_();
      if (qty < 0) Util.require((snap[bId] ? snap[bId].free : 0) + qty >= 0, "التسوية تتجاوز المخزون الحر غير المخصَّص.");
      const cost = this.bookCost_(snap, bId);
      DB_Engine.insertRecordsBatch(S.INVENTORY, [this.inventoryRow_(session, Util.str(payload.phaseId), bId, qty > 0 ? "ADJUST_GAIN" : "ADJUST_LOSS", qty, cost, Counter.next("ADJ", "ADJ"), payload.reason)]);
      DB_Engine.logAudit(session.userId, session.role, "Inventory", "ADJUST", bId, null, { qty: qty, reason: payload.reason });
      return { success: true, message: "تم تسجيل تسوية الجرد." };
    });
  },

  // --------------------------------------------------------------------------
  // محرك التوزيع حسب وقت الحجز
  // --------------------------------------------------------------------------

  /**
   * المتاح للمرحلة = الرصيد الفعلي − المخصص غير المسلَّم للمراحل الأخرى.
   * يُحجز أولاً ما سُلِّم أو خُصص يدوياً، ثم توزَّع البقية على الشرائح بالأقدم.
   * التشغيل المتكرر يعطي النتيجة نفسها.
   */
  runAutoAllocationEngine: function(session, phaseId) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const phase = this.getPhase_(phaseId);
      Util.require(!this.isBookingOpen_(phase), "لا يمكن التوزيع والحجز مفتوح. أغلق الحجز أولاً.");
      const all = DB_Engine.getAllRecords(S.RES_ITEMS);
      const ledger = DB_Engine.getAllRecords(S.INVENTORY);
      const books = {};
      DB_Engine.getAllRecords(S.BOOKS).forEach(b => books[Util.str(b.Book_ID)] = b);
      const owed = {};
      DB_Engine.getAllRecords(S.PO_SNAPSHOT).filter(p => p.Line_Status === "Open").forEach(p => owed[Util.str(p.Book_ID)] = (owed[Util.str(p.Book_ID)] || 0) + Util.num(p.Outstanding_Qty));

      const onHand = {};
      ledger.forEach(r => onHand[Util.str(r.Book_ID)] = (onHand[Util.str(r.Book_ID)] || 0) + Util.num(r.Qty_Change));
      const reservedOther = {};
      all.forEach(i => {
        if (Util.str(i.Phase_ID) === Util.str(phaseId) || this.isCancelledItem_(i)) return;
        reservedOther[Util.str(i.Book_ID)] = (reservedOther[Util.str(i.Book_ID)] || 0) + Math.max(0, Util.num(i.Allocated_Qty) - Util.num(i.Delivered_Qty));
      });

      const phaseItems = all.filter(i => Util.str(i.Phase_ID) === Util.str(phaseId) && !this.isCancelledItem_(i));
      const byBook = {};
      phaseItems.forEach(i => (byBook[Util.str(i.Book_ID)] = byBook[Util.str(i.Book_ID)] || []).push(i));
      const stats = { full: 0, partial: 0, waiting: 0 };

      Object.keys(byBook).forEach(bId => {
        let pool = Math.max(0, (onHand[bId] || 0) - (reservedOther[bId] || 0));
        const reqs = byBook[bId];
        const locked = r => Util.num(r.Delivered_Qty) > 0 || Util.bool(r.Is_Manual_Exception);
        reqs.filter(locked).forEach(r => {
          r.Allocated_Qty = Math.max(Util.num(r.Allocated_Qty), Util.num(r.Delivered_Qty));
          pool = Math.max(0, pool - (r.Allocated_Qty - Util.num(r.Delivered_Qty)));
          r.Allocation_Status = r.Allocated_Qty >= Util.num(r.Requested_Qty) ? "Fully_Allocated" : (r.Allocated_Qty > 0 ? "Partially_Allocated" : "Waitlisted");
        });
        // الأولوية لأعضاء النقابة (موظفين ومعاش مسجّلين في MyNekaba) ثم المسجّلين ذاتياً (تعهيد/زائر/معاش جديد)، وداخل كل فئة بوقت الحجز
        const tier = r => /^[678]\d{6}$/.test(Util.str(r.Emp_ID)) ? 1 : 0;
        reqs.filter(r => !locked(r))
          .sort((a, b) => tier(a) - tier(b) || String(a.Priority_Timestamp).localeCompare(String(b.Priority_Timestamp)) || String(a.Res_Item_ID).localeCompare(String(b.Res_Item_ID)))
          .forEach(r => {
            const want = Util.num(r.Requested_Qty);
            // كتاب بلا سعر حتى الآن: لا يُخصَّص ولا يدخل الفاتورة، ويُعرض على الموظف ترحيله أو إلغاؤه
            const unpriced = !Util.num(r.Unit_Emp_Price) && !Util.num((books[bId] || {}).Emp_Selling_Price);
            const give = unpriced ? 0 : Math.min(want, pool);
            pool -= give;
            r.Allocated_Qty = give;
            if (give === want) { r.Allocation_Status = "Fully_Allocated"; r.Unallocated_Reason = ""; stats.full++; }
            else {
              r.Allocation_Status = give > 0 ? "Partially_Allocated" : "Waitlisted";
              if (give > 0) stats.partial++; else stats.waiting++;
              const bk = books[bId] || {};
              r.Unallocated_Reason = unpriced ? "لم يصل بعد — يُضاف للمرحلة التالية" : bk.Book_Status === "Not_Yet_Printed" ? "الكتاب لم يُطبع بعد"
                : (owed[bId] > 0 ? "بانتظار استكمال المكتبة للنواقص (حسب وقت الحجز)" : "نفدت الكمية الواردة (حسب وقت الحجز)");
            }
          });
        reqs.forEach(r => {
          // بند حُجز والكتاب بلا سعر: يأخذ سعر الكتاب الحالي قبل الفوترة
          if (!Util.num(r.Unit_Emp_Price)) { const bk = books[bId] || {}; r.Unit_Emp_Price = Util.num(bk.Emp_Selling_Price); r.Unit_Cover_Price = Util.num(bk.Cover_Price); }
          r.Net_Billable_Qty = Math.max(Util.num(r.Allocated_Qty), Util.num(r.Delivered_Qty)) - Util.num(r.Returned_Qty);
          r.Total_Emp_Line_Amount = r.Net_Billable_Qty * Util.num(r.Unit_Emp_Price);
        });
      });

      DB_Engine.overwriteTableData(S.RES_ITEMS, all);
      this.syncEmployeeInvoicesForPhase_(phaseId);
      let autoRevealed = false;
      const pid = Util.str(phase.Phase_ID);
      if (this.isPriceHidden_(pid) && DB_Engine.getAllRecords(S.EMP_INVOICES).some(v => Util.str(v.Phase_ID) === pid)) {
        const map = this.hiddenPricePhases_(), nowRev = Util.now();
        map[pid] = Object.assign({ hidden: true }, map[pid] || {}, { revealedAt: nowRev, revealedBy: Util.actor(session) });
        this.upsertSettingRow_(session, "HIDE_PRICES_PHASES", JSON.stringify(map), "JSON", "مراحل أسعارها مخفية عن العضو حتى إصدار الفاتورة النهائية");
        try {
          const list = this.announcements_().filter(a => a.id !== "REV-" + pid);
          const d14 = new Date(Date.now() + 14 * 86400000);
          const until = d14.getFullYear() + "-" + String(d14.getMonth() + 1).padStart(2, "0") + "-" + String(d14.getDate()).padStart(2, "0");
          list.unshift({ id: "REV-" + pid, title: "🧾 صدرت الفاتورة النهائية لمرحلة «" + phase.Phase_Name + "»", body: "انتهى التوزيع وأصبحت أسعار كتبك وتفاصيل فاتورتك النهائية ظاهرة الآن في «حجوزاتي» و«مدفوعاتي».", tone: "green", phaseId: pid, until: until, pinned: true, at: nowRev, by: Util.actor(session) });
          this.upsertSettingRow_(session, "ANNOUNCEMENTS", JSON.stringify(list.slice(0, 30)), "JSON", "إعلانات المنظومة للموظفين");
        } catch (e) {}
        DB_Engine.logAudit(session.userId, session.role, "Pricing", "AUTO_REVEAL_ON_INVOICE", pid, null, stats);
        autoRevealed = true;
      }
      if (["Ordered", "Receiving", "Closed"].indexOf(phase.Phase_Status) !== -1) {
        DB_Engine.updateRecordByPK(S.PHASES, "Phase_ID", phase.Phase_ID, { Phase_Status: "Delivering", Delivery_Start_Date: phase.Delivery_Start_Date || Util.today(), Manual_Override: false });
      }
      DB_Engine.logAudit(session.userId, session.role, "Allocation", "RUN_FIFO", phaseId, null, stats);
      return { success: true, autoRevealed: autoRevealed, message: "تم التوزيع حسب وقت الحجز: مكتمل " + stats.full + " | جزئي " + stats.partial + " | انتظار " + stats.waiting + ". وتم إصدار فواتير الموظفين" + (autoRevealed ? " وإظهار الأسعار للأعضاء تلقائياً." : ".") };
    });
  },

  /**
   * إلغاء الموظف لطلبه بعد إرساله — حسب مرحلة الطلب بما لا يمس الحسابات:
   *  - الحجز مفتوح أو مغلق ولم يُجمَّد طلب التوريد: إلغاء فوري (لا أثر مالي ولا توريد).
   *  - بعد طلب التوريد/أثناء التسليم: «طلب إلغاء» يعتمده المسؤول؛ يُلغى غير المُسلَّم فقط، والمُسلَّم يُعالَج كمرتجع.
   */
  empCancelRequest: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), empId = Util.str(session.empId), phase = this.getPhase_(payload.phaseId), pid = Util.str(phase.Phase_ID);
      Util.require(phase.Phase_Status !== "Completed", "المرحلة دي اتقفلت خلاص — كلّم المسؤول لو محتاج مرتجع.");
      const items = DB_Engine.getAllRecords(S.RES_ITEMS), mine = items.filter(i => Util.str(i.Emp_ID) === empId && Util.str(i.Phase_ID) === pid && !this.isCancelledItem_(i));
      const undelivered = mine.reduce((s, i) => s + Math.max(0, Util.num(i.Requested_Qty) - Util.num(i.Delivered_Qty)), 0);
      Util.require(undelivered > 0, "مفيش كتب لسه ما استلمتهاش عشان تتلغي — المُستلَم يتعامل كمرتجع.");
      const headers = DB_Engine.getAllRecords(S.RES_HEADER), h = headers.find(x => Util.str(x.Emp_ID) === empId && Util.str(x.Phase_ID) === pid);
      Util.require(h, "مفيش حجز في المرحلة دي.");
      const frozen = DB_Engine.getAllRecords(S.PO_SNAPSHOT).some(p => Util.str(p.Phase_ID) === pid);
      const reason = Util.str(payload.reason).slice(0, 200) || "بدون سبب";
      if (this.isBookingOpen_(phase) || (!frozen && ["Ordered", "Receiving", "Delivering"].indexOf(phase.Phase_Status) === -1)) {
        this.applyEmpCancel_(empId, pid, "ألغى الموظف طلبه: " + reason);
        DB_Engine.updateRecordByPK(S.RES_HEADER, "Res_ID", h.Res_ID, { Cancel_Request: JSON.stringify({ at: Util.now(), reason: reason, status: "Done", by: "employee" }), Last_Modified_At: Util.nowPrecise() });
        DB_Engine.logAudit(empId, "Employee", "Reservations", "EMP_CANCEL", h.Res_ID, null, { reason: reason, immediate: true });
        return { success: true, immediate: true, message: "اتلغى طلبك في «" + phase.Phase_Name + "» 👌" };
      }
      const cur = (() => { try { return JSON.parse(h.Cancel_Request || "null"); } catch (e) { return null; } })();
      Util.require(!(cur && cur.status === "Pending"), "طلب الإلغاء متسجّل قبل كده ومستني المسؤول.");
      DB_Engine.updateRecordByPK(S.RES_HEADER, "Res_ID", h.Res_ID, { Cancel_Request: JSON.stringify({ at: Util.now(), reason: reason, status: "Pending", by: "employee" }) });
      DB_Engine.logAudit(empId, "Employee", "Reservations", "EMP_CANCEL_REQUEST", h.Res_ID, null, { reason: reason });
      return { success: true, immediate: false, message: "طلب الإلغاء وصل للمسؤول ✅ — هيراجعه ويبلغك." };
    });
  },
  /**
   * طلب مرتجع من الموظف بعد الاستلام خلال مدة EMP_RETURN_WINDOW_DAYS: يُسجَّل معلّقاً على البند،
   * ولا يمس المخزون أو الفاتورة إلا بعد اعتماد الإدارة (RESOLVE_RETURN_REQUEST ← نفس مسار المرتجع الرسمي).
   */
  /** تقييم الموظف بعد الاستلام: نجوم 1–5 + اقتراح (يُحفظ في رأس الحجز) */
  /** مسودة السلة على الخادم (قبل التأكيد) — تُستعاد من أي جهاز مع الحفاظ على قائمة الرغبات */
  saveCartDraft: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), empId = Util.str(session.empId);
      const emp = DB_Engine.getAllRecords(S.EMPLOYEES).find(e => Util.str(e.Emp_ID) === empId);
      let prev = null; try { prev = JSON.parse((emp && emp.Cart_Draft) || "null"); } catch (e) { prev = null; }
      if (Object.prototype.hasOwnProperty.call(payload,"budget")) {
        Util.require(emp,"الحساب غير موجود.");
        const draft = prev || {};
        if(payload.budget === null) delete draft.budget;
        else {
          const {fam,rel}=payload.budget;
          Util.require([fam,rel].every(x=>Number.isFinite(x) && x>=0 && x<=10000000),"راجع قيم الميزانية.");
          draft.budget={fam,rel};
        }
        const val=Object.keys(draft).length ? JSON.stringify(draft) : "";
        Util.require(val.length<=25000,"المسودة كبيرة جداً.");
        DB_Engine.updateRecordByPK(S.EMPLOYEES,"Emp_ID",empId,{Cart_Draft:val});
        return {success:true,budget:draft.budget||null};
      }
      const wl = prev && prev.wishlist && typeof prev.wishlist === "object" && Object.keys(prev.wishlist).length ? prev.wishlist : null;
      const cart = payload.cart && typeof payload.cart === "object" ? payload.cart : null;
      const clean = {}; let n = 0;
      if (cart) Object.keys(cart).slice(0, 200).forEach(k => { const q = parseInt(cart[k], 10) || 0; if (q > 0 && q <= 20 && String(k).length <= 120) { clean[k] = q; n++; } });
      const obj = prev && prev.budget ? {budget:prev.budget} : {};
      if (cart) { obj.phaseId = Util.str(payload.phaseId); obj.cart = clean; obj.at = Util.now(); }
      if (wl) { obj.wishlist = wl; obj.wishlistAt = prev.wishlistAt || Util.now(); }
      const val = Object.keys(obj).length ? JSON.stringify(obj) : "";
      Util.require(val.length <= 25000, "السلة كبيرة جداً.");
      DB_Engine.updateRecordByPK(S.EMPLOYEES, "Emp_ID", empId, { Cart_Draft: val });
      return { success: true, saved: n };
    });
  },
  /** حفظ قائمة الرغبات المسبقة (Pre-Booking Wishlist) للمرحلة القادمة على الخادم */
  saveWishlist: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), empId = Util.str(session.empId);
      const emp = DB_Engine.getAllRecords(S.EMPLOYEES).find(e => Util.str(e.Emp_ID) === empId);
      Util.require(emp, "الحساب غير موجود.");
      let prev = null; try { prev = JSON.parse(emp.Cart_Draft || "null"); } catch (e) { prev = null; }
      const raw = payload && payload.wishlist && typeof payload.wishlist === "object" ? payload.wishlist : {};
      const clean = {}; let cnt = 0;
      Object.keys(raw).slice(0, 150).forEach(k => {
        const q = parseInt(raw[k], 10) || 0;
        if (q > 0 && q <= 10 && String(k).length <= 120) { clean[k] = q; cnt += q; }
      });
      const obj = prev && prev.budget ? {budget:prev.budget} : {};
      if (prev && prev.cart && Object.keys(prev.cart).length) { obj.phaseId = prev.phaseId || ""; obj.cart = prev.cart; obj.at = prev.at || Util.now(); }
      if (Object.keys(clean).length) { obj.wishlist = clean; obj.wishlistAt = Util.now(); }
      const val = Object.keys(obj).length ? JSON.stringify(obj) : "";
      Util.require(val.length <= 25000, "قائمة الرغبات كبيرة جداً.");
      DB_Engine.updateRecordByPK(S.EMPLOYEES, "Emp_ID", empId, { Cart_Draft: val });
      return { success: true, count: cnt, wishlist: clean };
    });
  },
  // الجدول مشترك بين مسؤولي المواعيد والمخزن، ولكل مرحلة سجل مستقل.
  schedules_: function() {
    const raw = getSettings_().PICKUP_SCHEDULE;
    const doc = raw ? JSON.parse(raw) : {};
    if (doc.version === 2) return doc;
    const phases = DB_Engine.getAllRecords(this.S().PHASES);
    const data = {version:2, phases:{}};
    // لا ننسب موعداً قديماً لمرحلة عشوائية إذا تعذر تحديد مصدره.
    if (Array.isArray(doc.slots)) {
      if (phases.length === 1) data.phases[phases[0].Phase_ID] = doc;
      else data.legacy = doc;
    }
    return data;
  },

  pickup_: function(id) {
    const phase = this.getPhase_(Util.str(id));
    const doc = this.schedules_(), key = phase.Phase_ID;
    const sc = Object.assign({revision:0, slots:[], bookings:{}, packed:{}, packedBy:{}, depts:{}},
      Object.prototype.hasOwnProperty.call(doc.phases,key) ? doc.phases[key] : {});
    const save = session => {
      Util.require(!["Archived","Completed"].includes(phase.Phase_Status),"هذه المرحلة منتهية.");
      doc.phases[key] = sc;
      this.upsertSettingRow_(session,"PICKUP_SCHEDULE",JSON.stringify(doc),"STRING","جدول الاستلام حسب المرحلة");
    };
    return {sc,save};
  },

  myPickup_: function(phase,empId,items) {
    if (!phase) return "";
    const {sc} = this.pickup_(phase.Phase_ID);
    const ready = items.some(i=>i.Emp_ID===empId && i.Phase_ID===phase.Phase_ID && !this.isCancelledItem_(i) && +i.Allocated_Qty>+i.Delivered_Qty);
    const own = map => map[empId]===undefined ? {} : {[empId]:map[empId]};
    const taken = sc.slots.map((s,i)=>Object.values(sc.bookings).filter(k=>Number(k)===i).length);
    return JSON.stringify({place:sc.place,note:sc.note,slots:sc.slots,depts:sc.depts,revision:sc.revision,
      taken,bookings:own(sc.bookings),packed:ready ? own(sc.packed) : {}});
  },

  publishPickup_: function(session,payload) {
    const {sc,save} = this.pickup_(payload.phaseId);
    const edit = JSON.parse(payload.value);
    Util.require(edit.revision===sc.revision,"عدّل مسؤول آخر الجدول. حدّث الصفحة وراجع المواعيد.");
    const slotKey = x=>[x.date,x.from,x.to].join("|");
    const slots = edit.slots.map(x=>{
      Util.require(x.date && x.from && x.to && x.from<x.to && Number.isInteger(+x.cap) && +x.cap>=0,"راجع التاريخ والسعة ووقت نهاية الفترة.");
      return {date:x.date,from:x.from,to:x.to,cap:+x.cap};
    });
    const keys = slots.map(slotKey);
    Util.require(new Set(keys).size===slots.length,"يوجد موعد مكرر.");
    const load = slots.map(()=>0);
    for (const [id,index] of Object.entries(sc.bookings)) {
      const k = sc.slots[index] ? keys.indexOf(slotKey(sc.slots[index])) : -1;
      Util.require(k>=0,"لا يمكن حذف موعد محجوز أو تغيير توقيته. احتفظ بالفترة وأضف موعدًا جديدًا.");
      load[k]++;
      Util.require(!slots[k].cap || load[k]<=slots[k].cap,"السعة أقل من الحجوزات المؤكدة.");
      sc.bookings[id] = k;
    }
    Object.assign(sc,{place:Util.str(edit.place),note:Util.str(edit.note),depts:edit.depts||{},slots,revision:sc.revision+1});
    save(session);
    DB_Engine.logAudit(session.userId,session.role,"Delivery","PUBLISH_SCHEDULE",payload.phaseId,null,{revision:sc.revision});
    return {success:true,message:"تم نشر مواعيد المرحلة مع الاحتفاظ بالحجوزات والتجهيزات."};
  },

  readyParcel_: function(phaseId,empId) {
    const line = DB_Engine.getAllRecords(this.S().RES_ITEMS).find(i=>i.Phase_ID===phaseId && i.Emp_ID===empId &&
      !this.isCancelledItem_(i) && +i.Allocated_Qty>+i.Delivered_Qty);
    Util.require(line,"لا توجد كتب متبقية للتسليم في هذه المرحلة.");
    return line;
  },

  bookPickupSlot: function(session,payload) {
    return DB_Engine.executeWithLock(()=>{
      const empId = Util.str(session.empId), {sc,save} = this.pickup_(payload.phaseId);
      this.readyParcel_(payload.phaseId,empId);
      const idx = payload.slotIdx, slot = sc.slots[idx];
      Util.require(slot && Number.isInteger(idx) && payload.revision===sc.revision,"تغيّر الجدول، حدّث مواعيد الاستلام.");
      Util.require(slot.date>=Util.today(),"انتهى تاريخ الموعد المختار.");
      const taken = Object.keys(sc.bookings).filter(k=>k!==empId && Number(sc.bookings[k])===idx).length;
      Util.require(!+slot.cap || taken<+slot.cap,"اكتمل هذا الموعد. اختر فترة أخرى.");
      sc.bookings[empId] = idx;
      save(session);
      return {success:true,slotIdx:idx,message:"تم تأكيد موعد الاستلام"};
    });
  },

  toggleParcelPacked: function(session,payload) {
    return DB_Engine.executeWithLock(()=>{
      const id=Util.str(payload.empId), {sc,save}=this.pickup_(payload.phaseId);
      const line=this.readyParcel_(payload.phaseId,id);
      Util.require(typeof payload.packed==="boolean","حدّد حالة التجهيز.");
      if(payload.packed) {
        sc.packed[id]=Util.nowPrecise();
        sc.packedBy[id]=Util.actor(session);
      } else { delete sc.packed[id]; delete sc.packedBy[id]; }
      save(session);
      DB_Engine.logAudit(session.userId,session.role,"Delivery","PACK",line.Res_ID,null,{packed:payload.packed});
      return {success:true,packed:payload.packed,empId:id,message:payload.packed?"تم تجهيز الطرد":"تم إلغاء التجهيز"};
    });
  },

  // --------------------------------------------------------------------------
  // طابور اعتماد تحويلات إنستاباي والمحفظة + أرشفة المراحل + النسخ الاحتياطي + بوابة المكتبة
  // --------------------------------------------------------------------------
  paymentClaimsRead_: function() {
    const S = this.S();
    const row = DB_Engine.getAllRecords(S.SETTINGS).find(r => r.Setting_Key === "PAYMENT_CLAIMS_QUEUE");
    try { const a = JSON.parse((row && row.Setting_Value) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  },
  paymentClaimsWrite_: function(list) {
    const S = this.S(), val = JSON.stringify((list || []).slice(-300));
    const row = DB_Engine.getAllRecords(S.SETTINGS).find(r => r.Setting_Key === "PAYMENT_CLAIMS_QUEUE");
    if (row) DB_Engine.updateRecordByPK(S.SETTINGS, "Setting_Key", "PAYMENT_CLAIMS_QUEUE", { Setting_Value: val, Updated_At: Util.now() });
    else DB_Engine.insertRecordsBatch(S.SETTINGS, [{ Setting_Key: "PAYMENT_CLAIMS_QUEUE", Setting_Value: val, Data_Type: "JSON", Description: "طابور اعتماد تحويلات الموظفين", Updated_At: Util.now() }]);
  },
  submitPaymentClaim: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), empId = Util.str(session.empId);
      const amount = FinancialEngine.roundCurrency(payload && payload.amount);
      const method = Util.str(payload && payload.paymentMethod) || "INSTAPAY";
      const ref = Util.str(payload && payload.transactionRef).slice(0, 80);
      const note = Util.str(payload && payload.note).slice(0, 200);
      const imgData = Util.str(payload && payload.imgData);
      Util.require(amount > 0, "قيمة التحويل يجب أن تكون أكبر من صفر.");
      Util.require(["INSTAPAY", "WALLET"].indexOf(method) !== -1, "وسيلة التحويل يجب أن تكون إنستاباي أو محفظة إلكترونية.");
      Util.require(ref.length >= 4, "أدخل رقم مرجع التحويل (4 أحرف على الأقل).");
      Util.require(imgData.length <= 90000, "حجم صورة الإيصال كبير جداً — أعد المحاولة.");
      if (imgData) Util.require(/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(imgData), "صيغة صورة الإيصال غير صالحة — ارفع صورة بصيغة JPG أو PNG أو WebP.");
      const dupPay = DB_Engine.getAllRecords(S.EMP_PAYMENTS).find(p => !Util.bool(p.Is_Voided) && p.Payment_Method === method && Util.str(p.Transaction_Ref) === ref);
      Util.require(!dupPay, "رقم المرجع مسجَّل بالفعل في الإيصال " + (dupPay ? dupPay.Receipt_No : "") + ".");
      const list = this.paymentClaimsRead_();
      const dupClaim = list.find(c => c.status === "Pending" && c.method === method && Util.str(c.ref) === ref);
      Util.require(!dupClaim, "تم إرسال هذا المرجع من قبل وهو قيد المراجعة بالخزينة.");
      const invs = DB_Engine.getAllRecords(S.EMP_INVOICES).filter(i => Util.str(i.Emp_ID) === empId && Util.num(i.Remaining_Balance) > 0.004);
      const targetInv = (payload.empInvId && invs.find(i => i.Emp_Inv_ID === Util.str(payload.empInvId))) || invs[invs.length - 1];
      Util.require(targetInv, "لا توجد فاتورة عليها متبقي حالياً لتسجيل التحويل عليها.");
      const openTotal = FinancialEngine.roundCurrency(invs.reduce((s, i) => s + Util.num(i.Remaining_Balance), 0));
      Util.require(amount <= openTotal + 0.001, "المبلغ أكبر من المتبقي عليك في كل المراحل (" + openTotal + " ج.م) — راجع المبلغ.");
      const emp = DB_Engine.getAllRecords(S.EMPLOYEES).find(e => Util.str(e.Emp_ID) === empId) || {};
      const claim = {
        id: "CLM-" + new Date().getTime(), empId: empId, empName: emp.Full_Name || empId, invId: targetInv.Emp_Inv_ID,
        amount: amount, method: method, ref: ref, note: note, imgData: imgData,
        status: "Pending", createdAt: Util.now(), reviewedAt: "", reviewedBy: "", reviewNote: "", receiptNo: ""
      };
      list.push(claim);
      this.paymentClaimsWrite_(list);
      DB_Engine.logAudit(empId, "EMPLOYEE", "Payments", "SUBMIT_PAYMENT_CLAIM", claim.id, null, { invId: claim.invId, amount: amount, method: method, ref: ref });
      return { success: true, claim: claim, message: "تم إرسال بيانات التحويل للخزينة — سيصدر إيصالك تلقائياً فور الاعتماد ✅" };
    });
  },
  reviewPaymentClaim: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const id = Util.str(payload && payload.claimId), decision = Util.str(payload && payload.decision), note = Util.str(payload && payload.reviewNote).slice(0, 200);
      Util.require(decision === "Approved" || decision === "Rejected", "قرار غير صالح.");
      const list = this.paymentClaimsRead_();
      const claim = list.find(c => c.id === id);
      Util.require(claim, "طلب التحويل غير موجود.");
      Util.require(claim.status === "Pending", "تمت مراجعة هذا الطلب بالفعل.");
      let receiptNo = "";
      if (decision === "Approved") {
        const payRes = this.recordEmployeePayment(session, { empInvId: claim.invId, amount: claim.amount, paymentMethod: claim.method, transactionRef: claim.ref, autoSettleCredit: true, account: true });
        receiptNo = payRes.receiptNo || "";
      }
      claim.status = decision;
      claim.reviewedAt = Util.now();
      claim.reviewedBy = Util.actor(session);
      claim.reviewNote = note;
      claim.receiptNo = receiptNo;
      this.paymentClaimsWrite_(list);
      DB_Engine.logAudit(session.userId, session.role, "Payments", decision === "Approved" ? "APPROVE_PAYMENT_CLAIM" : "REJECT_PAYMENT_CLAIM", id, null, { decision: decision, receiptNo: receiptNo, note: note });
      return { success: true, receiptNo: receiptNo, claim: claim, message: decision === "Approved" ? "تم اعتماد التحويل وإصدار الإيصال " + receiptNo + " بنجاح ✅" : "تم رفض طلب التحويل." };
    });
  },
  archivePhase: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), pid = Util.str(payload && payload.phaseId);
      const ph = DB_Engine.getAllRecords(S.PHASES).find(p => Util.str(p.Phase_ID) === pid);
      Util.require(ph, "المرحلة غير موجودة.");
      Util.require(ph.Phase_Status === "Completed" || ph.Phase_Status === "Archived", "يمكن أرشفة المراحل المنتهية (Completed) فقط.");
      if (ph.Phase_Status === "Completed") this.guardCarry_(ph);
      const next = ph.Phase_Status === "Archived" ? "Completed" : "Archived";
      DB_Engine.updateRecordByPK(S.PHASES, "Phase_ID", pid, { Phase_Status: next });
      DB_Engine.logAudit(session.userId, session.role, "Phases", "ARCHIVE_PHASE", pid, { Phase_Status: ph.Phase_Status }, { Phase_Status: next });
      return { success: true, status: next, message: next === "Archived" ? "تم نقل المرحلة للأرشيف بنجاح 📦" : "تم استعادة المرحلة من الأرشيف." };
    });
  },
  exportFullBackup: function(session) {
    const S = this.S();
    const dump = {
      exportedAt: Util.now(), exportedBy: Util.actor(session),
      settings: DB_Engine.getAllRecords(S.SETTINGS),
      phases: DB_Engine.getAllRecords(S.PHASES),
      suppliers: DB_Engine.getAllRecords(S.SUPPLIERS),
      books: DB_Engine.getAllRecords(S.BOOKS),
      employees: DB_Engine.getAllRecords(S.EMPLOYEES),
      resHeaders: DB_Engine.getAllRecords(S.RES_HEADER),
      resItems: DB_Engine.getAllRecords(S.RES_ITEMS),
      empInvoices: DB_Engine.getAllRecords(S.EMP_INVOICES),
      empPayments: DB_Engine.getAllRecords(S.EMP_PAYMENTS),
      installments: DB_Engine.getAllRecords(S.INSTALLMENTS),
      expenses: DB_Engine.getAllRecords(S.EXPENSES)
    };
    DB_Engine.logAudit(session.userId, session.role, "Settings", "EXPORT_FULL_BACKUP", "FULL", null, { employees: dump.employees.length, phases: dump.phases.length });
    return { success: true, backup: dump };
  },
  createSupplierLink: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), supId = Util.str(payload && payload.supplierId), phaseId = Util.str(payload && payload.phaseId);
      const sup = DB_Engine.getAllRecords(S.SUPPLIERS).find(s => Util.str(s.Supplier_ID) === supId);
      Util.require(sup, "المكتبة غير موجودة.");
      Util.require(phaseId, "اختر المرحلة أولاً.");
      const row = DB_Engine.getAllRecords(S.SETTINGS).find(r => r.Setting_Key === "SUPPLIER_PORTAL_TOKENS");
      let map = {}; try { map = JSON.parse((row && row.Setting_Value) || "{}"); } catch (e) { map = {}; }
      const token = "SUP-" + supId + "-" + phaseId + "-" + Utilities.getUuid().replace(/-/g, "").slice(0, 16).toUpperCase();
      let previousUpdates = {};
      // رابط واحد فعّال لكل مكتبة/مرحلة: إلغاء الروابط السابقة، وصلاحية 30 يوماً
      Object.keys(map).forEach(k => { const m = map[k] || {}; if (m.supplierId === supId && m.phaseId === phaseId) { previousUpdates=m.updates||{}; delete map[k]; } });
      map[token] = { supplierId: supId, expiresAt: new Date(Date.now() + 30 * 864e5).toISOString(), supplierName: sup.Supplier_Name, phaseId: phaseId, createdAt: Util.now(), by: Util.actor(session), updates: previousUpdates };
      const val = JSON.stringify(map);
      if (row) DB_Engine.updateRecordByPK(S.SETTINGS, "Setting_Key", "SUPPLIER_PORTAL_TOKENS", { Setting_Value: val, Updated_At: Util.now() });
      else DB_Engine.insertRecordsBatch(S.SETTINGS, [{ Setting_Key: "SUPPLIER_PORTAL_TOKENS", Setting_Value: val, Data_Type: "JSON", Description: "رموز بوابة المكتبات", Updated_At: Util.now() }]);
      DB_Engine.logAudit(session.userId, session.role, "Suppliers", "CREATE_SUPPLIER_LINK", supId, null, { phaseId: phaseId });
      return { success: true, token: token, supplierName: sup.Supplier_Name, message: "تم إنشاء رابط بوابة المكتبة بنجاح 🔗" };
    });
  },
  // الروابط القديمة بلا expiresAt تُحسب من createdAt (30 يوماً)
  _supLinkExpired: function(meta) {
    const exp = Util.parseDate(meta.expiresAt), cr = Util.parseDate(meta.createdAt);
    const t = exp ? exp.getTime() : (cr ? cr.getTime() + 30 * 864e5 : 0);
    return !(t > Date.now());
  },
  getSupplierPortal: function(payload) {
    const S = this.S(), token = Util.str(payload && payload.supplierToken);
    Util.require(token, "رابط المكتبة غير صالح.");
    const row = DB_Engine.getAllRecords(S.SETTINGS).find(r => r.Setting_Key === "SUPPLIER_PORTAL_TOKENS");
    let map = {}; try { map = JSON.parse((row && row.Setting_Value) || "{}"); } catch (e) { map = {}; }
    const meta = map[token];
    Util.require(meta && !this._supLinkExpired(meta), "انتهت صلاحية رابط المكتبة أو أنه غير صحيح.");
    const ph = DB_Engine.getAllRecords(S.PHASES).find(p => Util.str(p.Phase_ID) === meta.phaseId) || {};
    const books = {}; DB_Engine.getAllRecords(S.BOOKS).forEach(b => { books[b.Book_ID] = b; });
    const snaps = DB_Engine.getAllRecords(S.PO_SNAPSHOT).filter(x => Util.str(x.Phase_ID) === meta.phaseId && Util.str(x.Supplier_ID) === meta.supplierId && Util.num(x.Net_Order_To_Supplier_Qty) > 0);
    const items = snaps.map(x => {
      const b = books[x.Book_ID] || {}, u = (meta.updates && meta.updates[x.Book_ID]) || {};
      return { bookId: x.Book_ID, name: b.Book_Name || x.Book_ID, publisher: b.Publisher || "", grade: b.Grade || "", subject: b.Subject || "", orderedQty: Util.num(x.Net_Order_To_Supplier_Qty), coverPrice: Util.num(b.Cover_Price), status: u.status || "Pending", availQty: u.availQty !== undefined ? u.availQty : Util.num(x.Net_Order_To_Supplier_Qty), shipDate: u.shipDate || "", note: u.note || "", updatedAt: u.updatedAt || "" };
    });
    return { success: true, supplierName: meta.supplierName, phaseName: ph.Phase_Name || meta.phaseId, items: items };
  },
  supplierUpdatePoItem: function(payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), token = Util.str(payload && payload.supplierToken), bookId = Util.str(payload && payload.bookId);
      const row = DB_Engine.getAllRecords(S.SETTINGS).find(r => r.Setting_Key === "SUPPLIER_PORTAL_TOKENS");
      let map = {}; try { map = JSON.parse((row && row.Setting_Value) || "{}"); } catch (e) { map = {}; }
      const meta = map[token];
      Util.require(meta && !this._supLinkExpired(meta), "انتهت صلاحية رابط المكتبة أو أنه غير صحيح.");
      Util.require(bookId, "حدد الكتاب.");
      Util.require(DB_Engine.getAllRecords(S.PO_SNAPSHOT).some(x => Util.str(x.Phase_ID) === meta.phaseId && Util.str(x.Supplier_ID) === meta.supplierId && Util.str(x.Book_ID) === bookId && Util.num(x.Net_Order_To_Supplier_Qty) > 0), "هذا الكتاب ليس ضمن طلبية مكتبتك.");
      const st = Util.str(payload.status) || "Available";
      Util.require(["Available", "Partial", "Out_Of_Stock"].indexOf(st) >= 0, "حالة غير معروفة.");
      meta.updates = meta.updates || {};
      meta.updates[bookId] = {
        status: st,
        availQty: Math.max(0, parseInt(payload.availQty, 10) || 0),
        shipDate: Util.str(payload.shipDate).slice(0, 20),
        note: Util.str(payload.note).slice(0, 150),
        updatedAt: Util.now()
      };
      DB_Engine.updateRecordByPK(S.SETTINGS, "Setting_Key", "SUPPLIER_PORTAL_TOKENS", { Setting_Value: JSON.stringify(map), Updated_At: Util.now() });
      return { success: true, message: "تم تحديث حالة التوفر للكتاب " + bookId + " بنجاح ✓" };
    });
  },
  empFeedback: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), empId = Util.str(session.empId), stars = parseInt(payload.stars, 10) || 0;
      Util.require(stars >= 1 && stars <= 5, "اختار من نجمة لخمس نجوم.");
      const h = DB_Engine.getAllRecords(S.RES_HEADER).find(x => Util.str(x.Res_ID) === Util.str(payload.resId) && Util.str(x.Emp_ID) === empId);
      Util.require(h, "الحجز غير موجود.");
      DB_Engine.updateRecordByPK(S.RES_HEADER, "Res_ID", h.Res_ID, { Feedback: JSON.stringify({ stars: stars, note: Util.str(payload.note).slice(0, 300), at: Util.now() }) });
      return { success: true, message: "شكراً على رأيك 💜" };
    });
  },
  empReturnRequest: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), st = getSettings_(), empId = Util.str(session.empId);
      const all = DB_Engine.getAllRecords(S.RES_ITEMS), it = all.find(i => Util.str(i.Res_Item_ID) === Util.str(payload.resItemId) && Util.str(i.Emp_ID) === empId);
      Util.require(it, "البند غير موجود في حجزك.");
      const can = Util.num(it.Delivered_Qty) - Util.num(it.Returned_Qty), q = parseInt(payload.qty, 10) || 0;
      Util.require(can > 0, "الكتاب ده لسه ما استلمتهوش أو رجّعته قبل كده.");
      Util.require(q > 0 && q <= can, "تقدر ترجّع لحد " + can + " نسخة.");
      const cur = (() => { try { return JSON.parse(it.Return_Request || "null"); } catch (e) { return null; } })();
      Util.require(!(cur && cur.status === "Pending"), "فيه طلب مرتجع للكتاب ده مستني المسؤول.");
      const last = DB_Engine.getAllRecords(S.DELIVERY_RETURNS).filter(d => d.Doc_Type === "EMP_DELIVERY" && Util.str(d.Res_Item_ID) === Util.str(it.Res_Item_ID)).map(d => Util.str(d.Trans_Date)).sort().pop();
      const win = Util.num(st.EMP_RETURN_WINDOW_DAYS) || 7;
      if (last) Util.require((new Date() - Util.parseDate(last)) / 86400000 <= win, "مدة المرتجع (" + win + " أيام من الاستلام) خلصت — كلّم المسؤول.");
      const reason = Util.str(payload.reason).slice(0, 200) || "بدون سبب";
      const kind = payload.kind === "EXCHANGE" ? "EXCHANGE" : "RETURN";
      if (kind === "EXCHANGE") Util.require(Util.str(payload.reason), "اكتب العيب اللي في الكتاب.");
      // سجل الطلبات السابقة على نفس البند لا يضيع
      const hist = cur ? [Object.assign({}, cur, { history: undefined })].concat(cur.history || []).slice(0, 10) : [];
      DB_Engine.updateRecordByPK(S.RES_ITEMS, "Res_Item_ID", it.Res_Item_ID, { Return_Request: JSON.stringify({ kind: kind, qty: q, reason: reason, condition: kind === "EXCHANGE" ? "DAMAGED" : (payload.condition === "DAMAGED" ? "DAMAGED" : "GOOD"), at: Util.now(), status: "Pending", history: hist }) });
      DB_Engine.logAudit(empId, "Employee", "Returns", kind === "EXCHANGE" ? "EMP_EXCHANGE_REQUEST" : "EMP_RETURN_REQUEST", it.Res_Item_ID, null, { qty: q, reason: reason });
      return { success: true, message: kind === "EXCHANGE" ? "طلب الاستبدال وصل للمسؤول ✅ — هات الكتاب اللي فيه العيب وتاخد نسخة سليمة." : "طلب المرتجع وصل للمسؤول ✅ — هات الكتاب سليم وقت المراجعة." };
    });
  },
  resolveReturnRequest: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), it = DB_Engine.getAllRecords(S.RES_ITEMS).find(i => Util.str(i.Res_Item_ID) === Util.str(payload.resItemId));
      Util.require(it, "البند غير موجود.");
      const cur = (() => { try { return JSON.parse(it.Return_Request || "null"); } catch (e) { return null; } })();
      Util.require(cur && cur.status === "Pending", "لا يوجد طلب مرتجع معلّق.");
      Util.require(payload.approve || Util.str(payload.note), "اكتب سبب الرفض عشان الموظف يفهم.");
      let res = { success: true, message: cur.kind === "EXCHANGE" ? "تم رفض طلب الاستبدال." : "تم رفض طلب المرتجع." };
      if (payload.approve && cur.kind === "EXCHANGE") {
        res = this.exchangeBook_(session, it, cur.qty, cur.reason, payload.claimSupplier !== false);
        if (!res.success) return res;
      } else if (payload.approve) {
        // نفس مسار المرتجع الرسمي: مخزون + مستند + تخفيض الفاتورة (الزيادة المدفوعة رصيد مستحق الرد)
        res = this.recordBookReturn(session, { returnType: "EMP_RETURN", resItemId: it.Res_Item_ID, qty: cur.qty, reason: "طلب الموظف: " + cur.reason, condition: payload.condition || cur.condition, forceReason: session.role === "Admin" ? Util.str(payload.forceReason) : "" });
        if (!res.success) return res;
      }
      DB_Engine.updateRecordByPK(S.RES_ITEMS, "Res_Item_ID", it.Res_Item_ID, { Return_Request: JSON.stringify(Object.assign(cur, { status: payload.approve ? "Approved" : "Rejected", by: Util.actor(session), resolvedAt: Util.now(), note: Util.str(payload.note).slice(0, 200) })) });
      DB_Engine.logAudit(session.userId, session.role, "Returns", (payload.approve ? "APPROVE_" : "REJECT_") + (cur.kind === "EXCHANGE" ? "EXCHANGE" : "RETURN"), it.Res_Item_ID, null, { qty: cur.qty, note: payload.note });
      return res;
    });
  },

  /** إلغاء غير المُسلَّم من بنود الموظف في مرحلة (المخصص يتحرر لغيره، والفاتورة تُعاد حسابها؛ الزيادة المدفوعة تصبح رصيداً مستحق الرد) */
  /** إلغاء غير المُسلَّم من حجز الموظف. sel (اختياري) = {Res_Item_ID: عدد النسخ المطلوب إلغاؤها} للاعتماد الجزئي؛ بدونه يُلغى كل غير المُسلَّم.
   *  يرجّع عدد النسخ الملغاة. */
  applyEmpCancel_: function(empId, pid, note, sel) {
    const S = this.S(), all = DB_Engine.getAllRecords(S.RES_ITEMS); let cut = 0;
    all.filter(i => Util.str(i.Emp_ID) === empId && Util.str(i.Phase_ID) === pid && !this.isCancelledItem_(i)).forEach(i => {
      const dl = Util.num(i.Delivered_Qty), before = Util.num(i.Requested_Qty);
      if (before <= dl) return;
      const want = sel ? Math.min(Math.max(0, Math.floor(Util.num(sel[Util.str(i.Res_Item_ID)]))), before - dl) : before - dl;
      if (!want) return;
      const after = before - want;
      i.Requested_Qty = after; i.Allocated_Qty = Math.min(Util.num(i.Allocated_Qty), after);
      i.Allocation_Status = after === 0 ? "Cancelled_By_Employee" : Util.num(i.Allocated_Qty) >= after || dl >= after ? "Fully_Allocated" : Util.num(i.Allocated_Qty) > 0 ? "Partially_Allocated" : i.Allocation_Status;
      i.Unallocated_Reason = note;
      i.Net_Billable_Qty = Math.max(Util.num(i.Allocated_Qty), dl) - Util.num(i.Returned_Qty);
      i.Total_Emp_Line_Amount = i.Net_Billable_Qty * Util.num(i.Unit_Emp_Price);
      cut += want;
      DB_Engine.insertRecordsBatch(S.RES_AUDIT, [{ Log_ID: "RLOG-" + new Date().getTime() + "-" + i.Book_ID + "-" + cut, Res_ID: i.Res_ID, Emp_ID: empId, Book_ID: i.Book_ID, Action_Type: "EMP_CANCEL", Old_Qty: before, New_Qty: after, Priority_Timestamp_Applied: i.Priority_Timestamp, Action_Timestamp: Util.nowPrecise(), Rule_Applied: note + (i.Beneficiary ? " — لـ " + i.Beneficiary : "") }]);
    });
    DB_Engine.overwriteTableData(S.RES_ITEMS, all);
    // تحديث رأس الحجز (الإجماليات وحالة الحجز) ليطابق البنود المتبقية بعد الإلغاء
    const remItems = all.filter(i => Util.str(i.Emp_ID) === empId && Util.str(i.Phase_ID) === pid && !this.isCancelledItem_(i) && Util.num(i.Requested_Qty) > 0);
    const hdr = DB_Engine.getAllRecords(S.RES_HEADER).find(x => Util.str(x.Emp_ID) === empId && Util.str(x.Phase_ID) === pid);
    if (hdr) {
      const bm = {}; DB_Engine.getAllRecords(S.BOOKS).forEach(b => { bm[b.Book_ID] = b; });
      const totEmp = FinancialEngine.roundCurrency(remItems.reduce((s, i) => s + Util.num(i.Requested_Qty) * Util.num(i.Unit_Emp_Price), 0));
      const totCov = FinancialEngine.roundCurrency(remItems.reduce((s, i) => s + Util.num(i.Requested_Qty) * (Util.num(i.Unit_Cover_Price) || Util.num((bm[i.Book_ID] || {}).Cover_Price)), 0));
      DB_Engine.updateRecordByPK(S.RES_HEADER, "Res_ID", hdr.Res_ID, {
        ...this.planTotals_(hdr, totEmp), Total_Cover_Value: totCov,
        Res_Status: remItems.length ? hdr.Res_Status : "Cancelled",
        Last_Modified_At: Util.nowPrecise()
      });
    }
    this.syncEmployeeInvoicesForPhase_(pid);
    return cut;
  },
  resolveCancelRequest: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), empId = Util.str(payload.empId), pid = Util.str(payload.phaseId);
      const h = DB_Engine.getAllRecords(S.RES_HEADER).find(x => Util.str(x.Emp_ID) === empId && Util.str(x.Phase_ID) === pid);
      Util.require(h, "الحجز غير موجود.");
      const cur = (() => { try { return JSON.parse(h.Cancel_Request || "null"); } catch (e) { return null; } })();
      Util.require(cur && cur.status === "Pending", "لا يوجد طلب إلغاء معلّق.");
      const ok = !!payload.approve;
      // اعتماد جزئي: items = {Res_Item_ID: عدد النسخ الملغاة} — الباقي يفضل في الحجز
      const sel = ok && payload.items && typeof payload.items === "object" ? payload.items : null;
      if (sel) Util.require(Object.keys(sel).some(k => Util.num(sel[k]) > 0), "اختر كتاباً واحداً على الأقل للإلغاء، أو ارفض الطلب.");
      let cut = 0;
      if (ok) cut = this.applyEmpCancel_(empId, pid, (sel ? "اعتمد المسؤول إلغاءً جزئياً: " : "اعتمد المسؤول إلغاء الموظف: ") + cur.reason, sel);
      const left = ok && sel ? DB_Engine.getAllRecords(S.RES_ITEMS).filter(i => Util.str(i.Emp_ID) === empId && Util.str(i.Phase_ID) === pid && !this.isCancelledItem_(i) && Util.num(i.Requested_Qty) > Util.num(i.Delivered_Qty)).length : 0;
      const status = !ok ? "Rejected" : left ? "Partial" : "Approved";
      DB_Engine.updateRecordByPK(S.RES_HEADER, "Res_ID", h.Res_ID, { Cancel_Request: JSON.stringify(Object.assign(cur, { status: status, by: Util.actor(session), resolvedAt: Util.now(), note: Util.str(payload.note).slice(0, 200), cancelledQty: cut })) });
      DB_Engine.logAudit(session.userId, session.role, "Reservations", !ok ? "REJECT_CANCEL" : sel ? "APPROVE_CANCEL_PARTIAL" : "APPROVE_CANCEL", h.Res_ID, null, { note: payload.note, items: sel || "ALL", cancelledQty: cut });
      return { success: true, cancelledQty: cut, message: !ok ? "تم رفض طلب الإلغاء." : status === "Partial"
        ? "تم الإلغاء الجزئي: أُلغيت " + cut + " نسخة وباقي الكتب فضلت في الحجز، وأُعيدت الفاتورة."
        : "تم اعتماد الإلغاء: أُلغي غير المُسلَّم وأُعيد حساب الفاتورة (أي زيادة مدفوعة أصبحت رصيداً مستحق الرد)." };
    });
  },

  /**
   * قرار الموظف في الكتب التي لم تصل بعد (بعد قفل الحجز): ترحيلها للمرحلة التالية أو إنهاء الحجز على المتاح.
   * لا يمس المخصص أو المسلَّم؛ الإلغاء يخفض المحجوز إلى ما خُصِّص له فعلاً.
   */
  waitlistDecision: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const isEmp = session.userType === "EMPLOYEE";
      const S = this.S(), empId = Util.str(isEmp ? session.empId : payload.empId), choice = Util.str(payload.choice);
      Util.require(empId, "حدد الموظف.");
      Util.require(choice === "carry" || choice === "cancel", "اختيار غير معروف.");
      const phase = this.getPhase_(payload.phaseId);
      Util.require(!this.isBookingOpen_(phase), "الحجز لسه مفتوح — عدّل حجزك عادي.");
      const all = DB_Engine.getAllRecords(S.RES_ITEMS);
      const mine = all.filter(i => Util.str(i.Emp_ID) === empId && Util.str(i.Phase_ID) === Util.str(phase.Phase_ID) && !this.isCancelledItem_(i)
        && Util.num(i.Requested_Qty) > Math.max(Util.num(i.Allocated_Qty), Util.num(i.Delivered_Qty)));
      Util.require(mine.length, "مفيش كتب منتظرة في حجزك.");
      mine.forEach(i => {
        i.Waitlist_Choice = choice;
        if (choice === "cancel") {
          const before = Util.num(i.Requested_Qty);
          i.Requested_Qty = Math.max(Util.num(i.Allocated_Qty), Util.num(i.Delivered_Qty));
          i.Allocation_Status = i.Requested_Qty === 0 ? "Cancelled_By_Employee" : (Util.num(i.Allocated_Qty) >= i.Requested_Qty ? "Fully_Allocated" : "Partially_Allocated");
          i.Unallocated_Reason = "أنهى الموظف الحجز على المتاح (ألغى " + (before - i.Requested_Qty) + " نسخة لم تصل)";
          DB_Engine.insertRecordsBatch(S.RES_AUDIT, [{ Log_ID: "RLOG-" + new Date().getTime() + "-" + i.Book_ID, Res_ID: i.Res_ID, Emp_ID: empId, Book_ID: i.Book_ID, Action_Type: "WAITLIST_CANCEL", Old_Qty: before, New_Qty: i.Requested_Qty, Priority_Timestamp_Applied: i.Priority_Timestamp, Action_Timestamp: Util.nowPrecise(), Rule_Applied: i.Unallocated_Reason }]);
        } else i.Unallocated_Reason = "وافق الموظف على الترحيل للمرحلة التالية بوقت حجزه";
      });
      DB_Engine.overwriteTableData(S.RES_ITEMS, all);
      if (choice === "cancel") this.refreshTotals_(new Set(mine.map(i=>i.Res_ID)), all);
      // ترحيل فوري لو فيه مرحلة حجز مفتوحة الآن: الكتب تدخل حجزه الجديد بوقت حجزها الأصلي (لكل ابن)
      let carriedTo = null;
      if (choice === "carry") {
        const open = DB_Engine.getAllRecords(S.PHASES).find(p => this.carryDue_(phase,p) && p.Phase_Status==="Open" && this.isBookingOpen_(p));
        if (open) {
          const transfer = this.carryWaitlistToPhase({ userId: isEmp ? empId : session.userId, role: isEmp ? "Employee" : session.role }, { fromPhaseId: phase.Phase_ID, toPhaseId: open.Phase_ID, empId: empId });
          if (transfer.blocked.length) return {success:true, count:transfer.moved, message:"تم نقل " + transfer.moved + " نسخة. ما زال طلب معلقًا • " + transfer.blocked[0].reason};
          carriedTo = { count:transfer.moved, id: Util.str(open.Phase_ID), name: open.Phase_Name, end: open.End_DateTime };
        }
      }
      DB_Engine.logAudit(isEmp ? empId : session.userId, isEmp ? "Employee" : session.role, "Allocation", "WAITLIST_DECISION", empId, null, { choice: choice, items: mine.length, by: isEmp ? "employee" : "admin" });
      if (!isEmp) return { success: true, carriedTo: carriedTo, message: choice === "carry" ? (carriedTo ? "رُحِّلت كتب الموظف المنتظرة إلى «" + carriedTo.name + "» بوقت حجزها." : "سُجّل ترحيل الكتب المنتظرة للدفعة الجديدة (تُرحَّل عند فتح المرحلة).") : "أُلغيت الكتب المنتظرة لهذا الموظف وانتهى حجزه على المتاح." };
      return { success: true, choice: choice, carriedTo: carriedTo, count: carriedTo ? carriedTo.count : mine.length, message: choice === "carry" ? (carriedTo ? "كتبك اترحّلت لـ «" + carriedTo.name + "» 🎉" : "سجّلنا طلب الترحيل. سنبلغك داخل المنصة عند انتقال الكتب فعليًا.") : "تمام — أنهينا حجزك على الكتب اللي وصلت." };
    });
  },

  manualAllocationOverride: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const all = DB_Engine.getAllRecords(S.RES_ITEMS);
      const t = all.find(i => Util.str(i.Res_Item_ID) === Util.str(payload.resItemId));
      Util.require(t, "بند الحجز غير موجود.");
      const reason = Util.str(payload.reason);
      Util.require(reason, "اكتب سبب الاستثناء للتوثيق الرقابي.");
      const newQ = Math.max(0, parseInt(payload.newAllocatedQty, 10) || 0);
      Util.require(newQ >= Util.num(t.Delivered_Qty), "لا يمكن أن يقل المخصص عن المسلَّم فعلاً (" + t.Delivered_Qty + ").");
      Util.require(newQ <= Util.num(t.Requested_Qty), "لا يمكن تخصيص أكثر من المحجوز (" + t.Requested_Qty + ").");
      const delta = newQ - Util.num(t.Allocated_Qty);
      if (delta > 0) {
        const snap = this.getStockSnapshot_(all);
        const free = snap[Util.str(t.Book_ID)] ? snap[Util.str(t.Book_ID)].free : 0;
        Util.require(free >= delta, "لا يوجد رصيد حر كافٍ (المتاح " + free + "). خفِّض تخصيص موظف آخر أولاً.");
      }
      const before = Object.assign({}, t);
      t.Allocated_Qty = newQ;
      t.Is_Manual_Exception = true;
      t.Exception_By = Util.actor(session);
      t.Exception_Reason = reason;
      t.Allocation_Status = newQ >= Util.num(t.Requested_Qty) ? "Fully_Allocated" : (newQ > 0 ? "Partially_Allocated" : "Waitlisted");
      t.Net_Billable_Qty = Math.max(newQ, Util.num(t.Delivered_Qty)) - Util.num(t.Returned_Qty);
      t.Total_Emp_Line_Amount = t.Net_Billable_Qty * Util.num(t.Unit_Emp_Price);
      DB_Engine.overwriteTableData(S.RES_ITEMS, all);
      this.syncEmployeeInvoicesForPhase_(t.Phase_ID);
      DB_Engine.logAudit(session.userId, session.role, "Allocation", "MANUAL_EXCEPTION", t.Res_Item_ID, before, t);
      return { success: true, message: "تم تطبيق الاستثناء وتوثيقه وتحديث فاتورة الموظف." };
    });
  },

  /**
   * ترحيل المنتظرين من مرحلة إلى مرحلة لاحقة مع الاحتفاظ بوقت حجزهم الأصلي.
   * الكمية غير المخصصة تُغلق في المرحلة القديمة وتُنشأ شريحة في الجديدة.
   */
  carryDue_: function(from, to) {
    return from && to && from.Phase_ID !== to.Phase_ID && from.Start_DateTime && to.Start_DateTime &&
      from.Start_DateTime < to.Start_DateTime && !this.isBookingOpen_(from) && from.Phase_Status !== "Draft";
  },

  // يقرأ الخادم الموافقات لكل مرحلة مصدر، دون الاعتماد على دخول الموظف.
  pendingSources_: function(to) {
    const S = this.S(), pending = new Set(DB_Engine.getAllRecords(S.RES_ITEMS)
      .filter(i => !this.isCancelledItem_(i) && i.Waitlist_Choice === "carry" &&
        +i.Requested_Qty > Math.max(+i.Allocated_Qty || 0, +i.Delivered_Qty || 0)).map(i => i.Phase_ID));
    return DB_Engine.getAllRecords(S.PHASES).filter(p => pending.has(p.Phase_ID) && this.carryDue_(p, to))
      .sort((a,b) => a.Start_DateTime.localeCompare(b.Start_DateTime));
  },

  processCarry_: function(session, to) {
    if (!this.isBookingOpen_(to) || to.Phase_Status !== "Open") return "";
    DB_Engine.updateRecordByPK(this.S().PHASES,"Phase_ID",to.Phase_ID,{Carry_Opened:to.Start_DateTime});
    let moved = 0, blocked = 0;
    this.pendingSources_(to).forEach(from => {
      const result = this.carryWaitlistToPhase(session, {fromPhaseId:from.Phase_ID, toPhaseId:to.Phase_ID}, true);
      moved += result.moved;
      blocked += result.blocked.length;
    });
    return (moved ? " تم ترحيل " + moved + " نسخة." : "") + (blocked ? " راجع مركز الترحيلات لوجود " + blocked + " تعارض." : "");
  },

  guardCarry_: function(to) {
    Util.require(!this.pendingSources_(to).length, "توجد طلبات ترحيل معلقة من مراحل سابقة. راجع مركز الترحيلات وافتح الحجز لاستكمال النقل قبل الإغلاق أو التجميد.");
  },

  /** إجمالي الحجز وملخص خطة السداد معاً: أي تغيير في السعر أو الكمية يحدّث قيمة القسط المحفوظة في رأس الحجز */
  planTotals_: function(h, total) {
    const F = FinancialEngine, emp = F.roundCurrency(total), inst = !!h && h.Payment_Method_Selected === "INSTALLMENT";
    const plan = inst ? F.installmentPlan(emp, h.Down_Payment_Type, h.Down_Payment_Input, F.monthlyDates(Util.today(), Util.num(h.Installment_Count) || F.PLAN_PARTS, 0)) : null;
    return { Total_Emp_Value: emp, Calculated_Down_Payment: plan ? plan.downPaymentAmount : emp, Installment_Value: plan ? plan.averageInstallmentValue : 0 };
  },

  refreshTotals_: function(ids, items) {
    const S = this.S(), totals = new Map();
    ids.forEach(id => totals.set(id, {emp:0, cover:0}));
    items.forEach(i => {
      const t = totals.get(i.Res_ID);
      if (!t || this.isCancelledItem_(i)) return;
      t.emp += Util.num(i.Requested_Qty) * Util.num(i.Unit_Emp_Price);
      t.cover += Util.num(i.Requested_Qty) * Util.num(i.Unit_Cover_Price);
    });
    DB_Engine.getAllRecords(S.RES_HEADER).forEach(h => {
      const t = totals.get(h.Res_ID);
      if (!t) return;
      DB_Engine.updateRecordByPK(S.RES_HEADER, "Res_ID", h.Res_ID, {
        ...this.planTotals_(h, t.emp), Total_Cover_Value: FinancialEngine.roundCurrency(t.cover),
        Last_Modified_At: Util.nowPrecise(), Last_Op_ID: ""
      });
    });
  },

  carryWaitlistToPhase: function(session, payload, automatic) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const fromId = Util.str(payload.fromPhaseId), toId = Util.str(payload.toPhaseId);
      Util.require(fromId && toId && fromId !== toId, "حدد مرحلة المصدر ومرحلة الوجهة.");
      const from = this.getPhase_(fromId), toPhase = this.getPhase_(toId);
      Util.require(this.carryDue_(from,toPhase) && toPhase.Phase_Status === "Open" && this.isBookingOpen_(toPhase),
        "اختر مرحلة لاحقة مفتوحة للحجز بعد إغلاق المصدر.");
      const settings = getSettings_(), books = new Map(DB_Engine.getAllRecords(S.BOOKS).map(b => [b.Book_ID,b]));
      const grades = Util.str(toPhase.Allowed_Grades).split(/[,،]/).map(g=>g.trim());
      const blocked = [], touched = new Set();
      const onlyApproved = payload.includeUndecided !== true || !!automatic;
      if (!onlyApproved) Util.require(Util.str(payload.reason), "اكتب سبب ضم الطلبات التي لم يُسجّل أصحابها قرارًا.");

      const all = DB_Engine.getAllRecords(S.RES_ITEMS);
      const headers = DB_Engine.getAllRecords(S.RES_HEADER);
      const headerById = new Map(headers.map(h=>[h.Res_ID,h]));
      const destByEmp = new Map(headers.filter(h=>h.Phase_ID===toId).map(h=>[Util.str(h.Emp_ID),h]));
      const qty = new Map(), tranche = new Map(), prices = new Map();
      const group = i => JSON.stringify([Util.str(i.Emp_ID),i.Book_ID,Util.str(i.Beneficiary)]);
      const series = i => JSON.stringify([Util.str(i.Emp_ID),i.Book_ID]);
      for (const line of all) {
        if (line.Phase_ID!==toId) continue;
        tranche.set(series(line),Math.max(tranche.get(series(line))||0,Util.num(line.Tranche_No)));
        if (!this.isCancelledItem_(line)) qty.set(group(line),(qty.get(group(line))||0)+Util.num(line.Requested_Qty));
      }
      const newHeaders = [];
      let moved = 0, people = {};
      const added = [];
      const onlyEmp = Util.str(payload.empId);
      all.filter(i => Util.str(i.Phase_ID) === fromId && !this.isCancelledItem_(i) && (!onlyEmp || Util.str(i.Emp_ID) === onlyEmp) &&
        (i.Waitlist_Choice === "carry" || (!onlyApproved && !i.Waitlist_Choice)))
        .sort((a,b) => String(a.Priority_Timestamp).localeCompare(String(b.Priority_Timestamp))).forEach(i => {
        const unmet = Util.num(i.Requested_Qty) - Math.max(Util.num(i.Allocated_Qty), Util.num(i.Delivered_Qty));
        if (unmet <= 0) return;
        const empId = Util.str(i.Emp_ID);
        let h = destByEmp.get(empId);
        const book = books.get(i.Book_ID);
        const count = qty.get(group(i)) || 0;
        const clash = ["Term","Academic_Year"].some(k=>toPhase[k] && (from[k] || i[k]) && toPhase[k] !== (from[k] || i[k]));
        const reason = !book || !(book.Book_Status==="Pricing" || SYSTEM_CONFIG.BOOKABLE_BOOK_STATUSES.includes(book.Book_Status)) ? "الكتاب غير متاح" :
          clash ? "اختلاف الترم أو العام الدراسي" :
          grades[0] && !grades.includes("ALL") && !grades.includes(Util.str(book.Grade)) ? "الصف غير مشمول" :
          h && (h.Res_Status==="Cancelled" || h.Cancel_Request) ? "راجع إلغاء حجز الوجهة" :
          count + unmet > (settings.MAX_QTY_PER_BOOK || 3) ? "تجاوز حد النسخ للمستفيد" : "";
        if (reason) {
          i.Unallocated_Reason = "تعذر الترحيل • " + reason;
          blocked.push({id:i.Res_Item_ID, reason:reason});
          return;
        }
        const key = JSON.stringify([i.Book_ID,i.Track]);
        if (!prices.has(key)) prices.set(key,this.resolveBookPrice_(i.Book_ID, book, toPhase.Academic_Year, toPhase.Term, i.Track));
        const price = prices.get(key);
        if (!h) {
          const src = headerById.get(i.Res_ID) || {};
          h = Object.assign({}, src, { Res_ID: "RES-" + toId + "-" + empId, Phase_ID: toId, Created_At: Util.nowPrecise(), Last_Modified_At: Util.nowPrecise(), Res_Status: "Active", Invoice_Adjustment: 0, Adjustment_Reason: "", Cancel_Request: "", Feedback: "", Total_Cover_Value: 0, Total_Emp_Value: 0 });
          delete h._rowIndex;
          newHeaders.push(h); destByEmp.set(empId,h);
        }
        touched.add(i.Res_ID); touched.add(h.Res_ID);
        const no = (tranche.get(series(i)) || 0) + 1;
        tranche.set(series(i),no);
        qty.set(group(i),count + unmet);
        added.push(Object.assign({}, i, {
          _rowIndex: undefined, Res_Item_ID: h.Res_ID + "-" + i.Book_ID + "-T" + no, Res_ID: h.Res_ID, Phase_ID: toId,
          Unit_Cover_Price: price.coverPrice, Unit_Emp_Price: price.empPrice, Price_ID:price.priceId,
          Academic_Year:price.academicYear, Term:price.term, Track:price.track, Delivered_At:"", Return_Request:"",
          Requested_Qty: unmet, Allocated_Qty: 0, Delivered_Qty: 0, Returned_Qty: 0, Net_Billable_Qty: 0, Total_Emp_Line_Amount: 0,
          Allocation_Status: "Pending", Unallocated_Reason: "مُرحَّل من " + fromId + " بوقت حجزه الأصلي", Is_Manual_Exception: false, Waitlist_Choice: "",
          Exception_By: "", Exception_Reason: "", Tranche_No: no, Carried_From_Item_ID: i.Res_Item_ID
        }));
        i.Requested_Qty = Math.max(Util.num(i.Allocated_Qty), Util.num(i.Delivered_Qty));
        i.Allocation_Status = i.Requested_Qty === 0 ? "Carried_Forward" : "Fully_Allocated";
        i.Unallocated_Reason = "رُحِّلت " + unmet + " نسخة إلى " + toId;
        moved += unmet; people[empId] = 1;
      });
      Util.require(moved || blocked.length || automatic, "لا توجد طلبات موافق عليها للترحيل.");
      DB_Engine.overwriteTableData(S.RES_ITEMS, all.concat(added));
      if (newHeaders.length) DB_Engine.insertRecordsBatch(S.RES_HEADER, newHeaders);
      this.refreshTotals_(touched, all.concat(added));
      // الترحيل يمس النواقص فقط، فلا يُعاد بناء الفواتير أو الأقساط المسددة.
      DB_Engine.logAudit(session.userId, session.role, "Allocation", "CARRY_WAITLIST", fromId + "->" + toId, null, { moved, blocked, reason:Util.str(payload.reason), items:added.map(x=>x.Res_Item_ID) });
      return { success: true, moved, blocked, warnings: [...new Set(blocked.map(x=>x.reason))], message: "تم ترحيل " + moved + " نسخة لعدد " + Object.keys(people).length + " موظف إلى " + toPhase.Phase_Name + " بوقت حجزهم الأصلي." };
    });
  },

  // --------------------------------------------------------------------------
  // فواتير الموظفين وجداول الأقساط
  // --------------------------------------------------------------------------

  planRows_: function(json) {
    try { const a = JSON.parse(Util.str(json) || "[]"); return Array.isArray(a) ? a.filter(r => r && r.d) : []; } catch (e) { return []; }
  },

  /**
   * ترحيل المرحلة الجديدة على القسط المتبقي: لو على العضو أقساط لم يحن موعدها من مراحل سابقة
   * تأخذ الفاتورة الجديدة نفس مواعيدها، فتُضاف قيمتها على القسط المتبقي بدل فتح مدة جديدة.
   * تنزل على أول قسطين باقيين بحد أقصى (PLAN_PARTS): استثناء المدير بمدة أطول لا يمتد للحجز الجديد.
   * الأقساط المتأخرة أو المستحقة قبل الاستلام لا يُضاف عليها (حتى لا يولد المبلغ الجديد متأخراً).
   */
  mergeTarget_: function(empId, base, invoices, installments) {
    const mine = {};
    invoices.forEach(i => { if (Util.str(i.Emp_ID) === empId && i.Payment_Plan_Type === "INSTALLMENT" && Util.num(i.Remaining_Balance) > 0.004) mine[Util.str(i.Emp_Inv_ID)] = 1; });
    if (!Object.keys(mine).length) return null;
    const dates = {};
    installments.forEach(x => {
      const id = Util.str(x.Emp_Inv_ID), due = Util.str(x.Due_Date).slice(0, 10);
      if (mine[id] && Util.num(x.Remaining_Inst_Amount) > 0.004 && due.slice(0, 7) >= base.slice(0, 7) && !x.Due_Label) (dates[due] = dates[due] || {})[id] = 1;
    });
    const list = Object.keys(dates).sort().slice(0, FinancialEngine.PLAN_PARTS), invIds = {};
    list.forEach(d => Object.assign(invIds, dates[d]));
    return list.length ? { dates: list, invIds: Object.keys(invIds) } : null;
  },

  /**
   * إيصال سابق لإعادة الجدولة أُلغي بعدها: سطر «المسدد» يُخفض لما بقي مسدداً فعلاً، والفرق يُوزَّع على الأقساط القادمة
   * (بدل أن يظهر متأخراً بتاريخ يوم الجدولة). يرجّع null لو لا تغيير.
   */
  releaseVoidedPaid_: function(rows, net, paidBefore, today) {
    const RC = x => FinancialEngine.roundCurrency(x);
    if (!rows.some(r => r.p)) return null;
    const list = FinancialEngine.fitSchedule(rows, net).schedule.map(s => ({ d: s.dueDate, a: s.amount, p: s.installmentNo ? 0 : 1 }));
    const pre = list.find(r => r.p), gap = pre ? RC(pre.a - Math.max(0, paidBefore)) : 0;
    if (!(gap > 0.004)) return null;
    pre.a = RC(pre.a - gap);
    let open = list.filter(r => !r.p && r.d.slice(0, 7) > today.slice(0, 7));
    if (!open.length) { open = [{ d: FinancialEngine.monthlyDates(today, 1)[0], a: 0 }]; list.push(open[0]); }
    const each = Math.floor(gap / open.length);
    open.forEach((r, i) => { r.a = RC(r.a + (i === open.length - 1 ? gap - each * i : each)); });
    return list.filter(r => r.a > 0).map(r => r.p ? r : { d: r.d, a: r.a });
  },

  /** يوم وصول مجموع المدفوع إلى مبلغ معيّن ("" لو لم يصل أو نزل عنه بإلغاء/رد) */
  paidReachDate_: function(list, paid, amount) {
    const min = FinancialEngine.roundCurrency(amount);
    if (!(paid > 0.004) || paid + 0.004 < min) return "";
    let sum = 0;
    const hit = list.map(p => ({ d: Util.str(p.Payment_Date).slice(0, 10), a: Util.num(p.Amount) })).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0)
      .find(p => (sum += p.a) + 0.004 >= min);
    return hit ? hit.d : "";
  },

  /**
   * مواعيد أقساط الفاتورة: half = يوم وصول المدفوع لنص القسط الأول، full = يوم سداده كاملاً، got = أول استلام فعلي.
   * القسط الأول شهر أول دفعة (وإلا الاستلام) والثاني الشهر اللي بعده. ولا يتأخر العضو قبل استلام كتبه:
   * سدد الأول كاملاً قبل الاستلام ⇒ الثاني = الأبعد من (الشهر اللي بعد الدفعة، شهر الاستلام)؛ سدد جزءاً منه ⇒ الأول شهر الاستلام والثاني بعده.
   */
  autoDates_: function(half, full, got, dsd, today, count) {
    const F = FinancialEngine, mon = d => d.slice(0, 7), labels = {};
    const name = i => i === 0 ? "مع الاستلام" : i === 1 ? "الشهر اللي بعده" : "بعد الاستلام بـ" + i + " شهور";
    const tag = list => { if (!got) list.forEach((d, i) => { labels[d] = name(i); }); };
    if (!half) { const all = F.monthlyDates(got || (dsd > today ? dsd : today), count, 0); tag(all); return { dates: all, labels: labels }; }
    const ref = got || today, early = mon(half) < mon(ref);
    if (!early) return { dates: F.monthlyDates(half, count, 0), labels: labels };
    if (!full || (got && full >= got)) { const all = F.monthlyDates(ref, count, 0); tag(all); return { dates: all, labels: labels }; }
    const first = F.monthlyDates(half, 1, 0), next = F.monthlyDates(half, count - 1);
    if (!next.length || mon(next[0]) >= mon(ref)) return { dates: first.concat(next), labels: labels };
    const rest = F.monthlyDates(ref, count - 1, 0); tag(rest);
    return { dates: first.concat(rest), labels: labels };
  },

  /** فاتورة تحركت مواعيدها (دفعة أولى/استلام): الفواتير المضافة على أقساطها تتحرك معها. moved = { invId: { قديم: جديد } } */
  followMerged_: function(moved) {
    const S = this.S(), phases = {}, done = {};
    let ids = Object.keys(moved);
    while (ids.length) {
      const next = [];
      DB_Engine.getAllRecords(S.EMP_INVOICES).forEach(v => {
        const id = Util.str(v.Emp_Inv_ID), src = Util.str(v.Plan_Merged_With).split(",").find(x => ids.indexOf(x) !== -1);
        if (!src || done[id] || Util.str(v.Plan_Schedule)) return;
        const was = Util.str(v.Plan_Due_Dates), now = was.split(",").map(d => moved[src][d] || d).join(",");
        done[id] = 1;
        if (now === was) return;
        DB_Engine.updateRecordByPK(S.EMP_INVOICES, "Emp_Inv_ID", id, { Plan_Due_Dates: now });
        moved[id] = moved[src]; next.push(id); phases[Util.str(v.Phase_ID)] = 1;
      });
      ids = next;
    }
    Object.keys(phases).forEach(p => this.syncEmployeeInvoicesForPhase_(p));
  },

  syncEmployeeInvoicesForPhase_: function(phaseId) {
    const S = this.S();
    const phase = this.getPhase_(phaseId);
    const items = DB_Engine.getAllRecords(S.RES_ITEMS).filter(i => Util.str(i.Phase_ID) === Util.str(phaseId));
    const headers = DB_Engine.getAllRecords(S.RES_HEADER).filter(h => Util.str(h.Phase_ID) === Util.str(phaseId));
    const allInv = DB_Engine.getAllRecords(S.EMP_INVOICES);
    const prefix = "EINV-" + phaseId + "-";
    const oldInvMap = {};
    allInv.filter(i => Util.str(i.Phase_ID) === Util.str(phaseId)).forEach(i => oldInvMap[i.Emp_Inv_ID] = i);
    const otherInv = allInv.filter(i => Util.str(i.Phase_ID) !== Util.str(phaseId));
    const otherInst = DB_Engine.getAllRecords(S.INSTALLMENTS).filter(i => String(i.Emp_Inv_ID).indexOf(prefix) !== 0);
    const payments = DB_Engine.getAllRecords(S.EMP_PAYMENTS).filter(p => !Util.bool(p.Is_Voided));
    const today = Util.today();
    const newInv = [], newInst = [], moved = {};

    headers.forEach(h => {
      const empId = Util.str(h.Emp_ID);
      const invId = prefix + empId;
      const mine = items.filter(i => Util.str(i.Res_ID) === Util.str(h.Res_ID));
      let alloc = 0, deliv = 0, ret = 0, net = 0, cover = 0;
      mine.forEach(i => {
        const p = Util.num(i.Unit_Emp_Price);
        const billable = Math.max(Util.num(i.Allocated_Qty), Util.num(i.Delivered_Qty)) - Util.num(i.Returned_Qty);
        alloc += Util.num(i.Allocated_Qty) * p;
        deliv += Util.num(i.Delivered_Qty) * p;
        ret += Util.num(i.Returned_Qty) * p;
        net += billable * p;
        cover += billable * Util.num(i.Unit_Cover_Price);
      });
      const RC = FinancialEngine.roundCurrency;
      alloc = RC(alloc); deliv = RC(deliv); ret = RC(ret); net = RC(net);
      const adj = RC(Util.num(h.Invoice_Adjustment));
      if (adj) net = Math.max(0, RC(net + adj));
      const old = oldInvMap[invId];
      const paid = FinancialEngine.roundCurrency(payments.filter(p => Util.str(p.Emp_Inv_ID) === invId).reduce((s, p) => s + Util.num(p.Amount), 0));
      if (net === 0 && paid === 0 && (!old || h.Res_Status === "Cancelled")) return; // فاتورة محذوفة أو بلا قيمة
      const dsd = Util.str(phase.Delivery_Start_Date).slice(0, 10), base = (old && old.Plan_Base_Date) || (dsd && dsd > today ? dsd : today);
      const isInst = h.Payment_Method_Selected === "INSTALLMENT";
      // القسط الأول في شهر أول دفعة (لما المدفوع يوصل نص القسط الأول — قاعدة داخلية لا تُعرض للعضو)، وإلا شهر الاستلام، والباقي شهراً بعد شهر. قبل الاستلام والدفع: موعد مبدئي بلا تاريخ معروض.
      // المواعيد ثابتة فقط في: المضافة على أقساط مرحلة سابقة، وجدولة المدير (FIXED)، والاستثناء (Plan_Schedule)
      const anchor = isInst && old ? Util.str(old.Plan_Anchor) : "", labels = {};
      let dates = isInst && old ? Util.str(old.Plan_Due_Dates).split(",").filter(Boolean) : [];
      let merged = isInst && old && dates.length ? Util.str(old.Plan_Merged_With) : "";
      let custom = isInst && old ? this.planRows_(old.Plan_Schedule) : [], released = null;
      if (custom.length && net > 0) {
        let at = ""; try { at = Util.str(JSON.parse(old.Plan_Exception || "{}").at); } catch (e) {}
        const before = RC(payments.filter(p => Util.str(p.Emp_Inv_ID) === invId && (!at || Util.str(p.Payment_Date) <= at)).reduce((s, p) => s + Util.num(p.Amount), 0));
        released = this.releaseVoidedPaid_(custom, net, before, today);
        if (released) { custom = released; dates = released.filter(r => !r.p).map(r => r.d); }
      }
      const count = Util.num(h.Installment_Count) || FinancialEngine.PLAN_PARTS;
      if (isInst && !dates.length && !anchor && count <= FinancialEngine.PLAN_PARTS) {
        const m = this.mergeTarget_(empId, dsd > today ? dsd : today, otherInv, otherInst);
        if (m) { dates = m.dates; merged = m.invIds.join(","); }
      }
      const auto = isInst && !merged && !custom.length && anchor !== "FIXED";
      if (auto) {
        const firstOf = list => list.map(x => Util.str(x).slice(0, 10)).filter(Boolean).sort()[0] || "";
        const mineP = payments.filter(p => Util.str(p.Emp_Inv_ID) === invId), F = FinancialEngine;
        const a1 = net > 0 ? F.installmentPlan(net, h.Down_Payment_Type, h.Down_Payment_Input, F.monthlyDates(today, count, 0)).schedule[0].amount : 0;
        const got = firstOf(mine.filter(i => Util.num(i.Delivered_Qty) > 0).map(i => i.Delivered_At));
        const plan = this.autoDates_(this.paidReachDate_(mineP, paid, a1 / 2), this.paidReachDate_(mineP, paid, a1), got, dsd, today, count);
        const was = dates;
        dates = plan.dates; Object.assign(labels, plan.labels);
        if (was.length === dates.length && was.join() !== dates.join()) { const mv = moved[invId] = {}; was.forEach((d, i) => { mv[d] = dates[i]; }); }
      }
      const plan = !isInst ? FinancialEngine.cashPlan(net, base)
        : custom.length ? FinancialEngine.fitSchedule(custom, net)
        : FinancialEngine.installmentPlan(net, h.Down_Payment_Type, h.Down_Payment_Input, dates);
      let remaining = FinancialEngine.roundCurrency(net - paid);
      const credit = remaining < 0 ? -remaining : 0;
      if (remaining < 0) remaining = 0;

      let pool = Math.max(0, paid);
      let anyOverdue = false;
      plan.schedule.forEach(sc => {
        const cov = Math.min(sc.amount, pool);
        pool = FinancialEngine.roundCurrency(pool - cov);
        const rem = FinancialEngine.roundCurrency(sc.amount - cov);
        const overdue = rem > 0 && sc.dueDate < today;
        if (overdue) anyOverdue = true;
        newInst.push({
          Inst_ID: invId + "-INST-" + sc.installmentNo, Emp_Inv_ID: invId, Emp_ID: empId, Installment_No: sc.installmentNo,
          Due_Date: sc.dueDate, Scheduled_Amount: sc.amount, Paid_Amount: cov, Remaining_Inst_Amount: rem,
          Status: rem === 0 ? "Paid" : (overdue ? "Overdue" : (cov > 0 ? "Partial" : "Scheduled")), Admin_Custom_Notes: sc.label, Due_Label: labels[sc.dueDate] || ""
        });
      });

      let status = "Unpaid";
      if (net === 0 && paid === 0) status = "Zero_Allocation";
      else if (credit > 0) status = "Refund_Due";
      else if (remaining === 0) status = "Paid_In_Full";
      else if (anyOverdue) status = "Overdue";
      else if (paid > 0) status = "Partially_Paid";

      newInv.push({
        Emp_Inv_ID: invId, Phase_ID: phaseId, Emp_ID: empId, Res_ID: h.Res_ID, Issue_Date: old ? old.Issue_Date : today,
        Total_Allocated_Amount: alloc, Total_Delivered_Amount: deliv, Total_Returns_Credit: ret, Net_Final_Invoice_Amount: net,
        Down_Payment_Required: plan.downPaymentAmount, Installments_Count: isInst ? plan.installmentCount : 0,
        Total_Paid_Amount: paid, Remaining_Balance: remaining, Payment_Plan_Type: h.Payment_Method_Selected, Invoice_Status: status,
        Total_Cover_Amount: FinancialEngine.roundCurrency(cover), Total_Savings: FinancialEngine.roundCurrency(cover - net),
        Plan_Base_Date: base, Credit_Balance: credit,
        Plan_Due_Dates: isInst && net > 0 ? dates.join(",") : "", Plan_Merged_With: isInst && net > 0 ? merged : "",
        Plan_Schedule: released ? JSON.stringify(released) : custom.length ? old.Plan_Schedule : "", Plan_Exception: custom.length ? (old.Plan_Exception || "") : "",
        Plan_Anchor: !isInst || !(net > 0) ? "" : anchor || (auto ? "AUTO" : "")
      });
    });

    DB_Engine.overwriteTableData(S.EMP_INVOICES, otherInv.concat(newInv));
    DB_Engine.overwriteTableData(S.INSTALLMENTS, otherInst.concat(newInst));
    if (Object.keys(moved).length) this.followMerged_(moved);
  },

  // --------------------------------------------------------------------------
  // التسليم والمرتجعات
  // --------------------------------------------------------------------------

  /**
   * تسليم بند واحد (resItemId) أو كل المتبقي لموظف في المرحلة (empId + phaseId) بإذن واحد.
   * شروط: رصيد فعلي كافٍ، سداد كامل القيمة للكاش (التقسيط بلا مقدم)، لا متأخرات سابقة — ويمكن للمدير التجاوز بسبب موثق.
   */
  executeEmployeeDelivery: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const st = getSettings_();
      const all = DB_Engine.getAllRecords(S.RES_ITEMS);
      let targets;
      if (payload.resItemId) {
        const it = all.find(i => Util.str(i.Res_Item_ID) === Util.str(payload.resItemId));
        Util.require(it, "بند التخصيص غير موجود.");
        const q = parseInt(payload.deliverQty, 10) || 0;
        Util.require(q > 0, "أدخل كمية تسليم صحيحة.");
        Util.require(Util.num(it.Delivered_Qty) + q <= Util.num(it.Allocated_Qty), "الكمية أكبر من المتبقي المخصص للموظف (" + (Util.num(it.Allocated_Qty) - Util.num(it.Delivered_Qty)) + ").");
        targets = [{ item: it, qty: q }];
      } else {
        const empId = Util.str(payload.empId), phaseId = Util.str(payload.phaseId);
        targets = all.filter(i => Util.str(i.Emp_ID) === empId && Util.str(i.Phase_ID) === phaseId && !this.isCancelledItem_(i))
          .map(i => ({ item: i, qty: Util.num(i.Allocated_Qty) - Util.num(i.Delivered_Qty) })).filter(t => t.qty > 0);
        Util.require(targets.length, "لا توجد كتب مخصصة متبقية للتسليم لهذا الموظف.");
      }
      const empId = Util.str(targets[0].item.Emp_ID);
      const phaseId = Util.str(targets[0].item.Phase_ID);
      const force = Util.str(payload.forceReason);
      if (force) Util.require(session.role === "Admin", "تجاوز شروط التسليم متاح للمدير فقط.");

      let inv = DB_Engine.getAllRecords(S.EMP_INVOICES).find(i => i.Emp_Inv_ID === "EINV-" + phaseId + "-" + empId);
      Util.require(inv, "لا توجد فاتورة للموظف في هذه المرحلة. شغّل التوزيع أولاً.");
      if (Util.num(inv.Remaining_Balance) > 0.004) {
        const settled = this.autoSettleEmployeeCredit_(session, inv);
        if (settled > 0) inv = DB_Engine.getAllRecords(S.EMP_INVOICES).find(i => i.Emp_Inv_ID === inv.Emp_Inv_ID) || inv;
      }
      if (st.REQUIRE_DOWN_PAYMENT_BEFORE_DELIVERY && !force) {
        Util.require(Util.num(inv.Total_Paid_Amount) + 0.001 >= Util.num(inv.Down_Payment_Required),
          "لم يُسدَّد كامل المبلغ (دفع كاش مرة واحدة)" + " قبل التسليم (" + inv.Down_Payment_Required + " ج.م، المسدد " + inv.Total_Paid_Amount + "). وجّه الموظف للخزينة أولاً.");
      }
      if (st.BLOCK_DELIVERY_IF_OVERDUE && !force) {
        const od = this.overdueForEmployee_(empId, inv.Emp_Inv_ID);
        Util.require(od === 0, "على الموظف أقساط متأخرة من مراحل سابقة بقيمة " + od + " ج.م. يُشترط سدادها قبل التسليم.");
      }

      const snap = this.getStockSnapshot_(all);
      const need = {};
      targets.forEach(t => need[Util.str(t.item.Book_ID)] = (need[Util.str(t.item.Book_ID)] || 0) + t.qty);
      Object.keys(need).forEach(b => Util.require((snap[b] ? snap[b].onHand : 0) >= need[b], "الرصيد الفعلي بالمخزن لا يكفي للكتاب " + b + "."));

      const receiptNo = Counter.next("DELIVERY", "DLV");
      const now = Util.now();
      const inv_rows = [], docs = [];
      targets.forEach(t => {
        const it = t.item;
        it.Delivered_Qty = Util.num(it.Delivered_Qty) + t.qty;
        it.Delivered_At = now;
        it.Net_Billable_Qty = Math.max(Util.num(it.Allocated_Qty), it.Delivered_Qty) - Util.num(it.Returned_Qty);
        it.Total_Emp_Line_Amount = it.Net_Billable_Qty * Util.num(it.Unit_Emp_Price);
        const cost = this.bookCost_(snap, Util.str(it.Book_ID));
        inv_rows.push(this.inventoryRow_(session, phaseId, Util.str(it.Book_ID), "OUT_EMP_DELIVERY", -t.qty, cost, receiptNo, "تسليم للموظف " + empId));
        docs.push({
          Doc_ID: "DOC-" + receiptNo + "-" + it.Res_Item_ID, Doc_Type: "EMP_DELIVERY", Phase_ID: phaseId, Party_ID: empId, Trans_Date: now,
          Book_ID: it.Book_ID, Qty: t.qty, Unit_Price_Applied: it.Unit_Emp_Price, Total_Amount_Impact: t.qty * Util.num(it.Unit_Emp_Price),
          Return_Reason: force ? "تجاوز شروط: " + force : "-", Handled_By: Util.actor(session), Printed_Receipt_No: receiptNo,
          Received_By: Util.str(payload.receivedBy) || "الموظف نفسه", Res_Item_ID: it.Res_Item_ID
        });
      });
      DB_Engine.overwriteTableData(S.RES_ITEMS, all);
      DB_Engine.insertRecordsBatch(S.INVENTORY, inv_rows);
      DB_Engine.insertRecordsBatch(S.DELIVERY_RETURNS, docs);
      this.syncEmployeeInvoicesForPhase_(phaseId);
      DB_Engine.logAudit(session.userId, session.role, "Delivery", force ? "DELIVER_FORCED" : "DELIVER", receiptNo, null, { empId: empId, lines: docs.length, force: force });
      const {sc,save} = this.pickup_(phaseId);
      if (sc.packed[empId]) {
        delete sc.packed[empId]; delete sc.packedBy[empId]; save(session);
      }
      const total = targets.reduce((s, t) => s + t.qty, 0);
      return { success: true, receiptNo: receiptNo, message: "تم تسليم " + total + " نسخة بإذن استلام رقم " + receiptNo + "." };
    });
  },

  /** الموظف رفض/تنازل عن كمية لم تُسلَّم بعد — تتحرر للمنتظرين في التوزيع التالي */
  cancelUndeliveredQty: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const all = DB_Engine.getAllRecords(S.RES_ITEMS);
      const it = all.find(i => Util.str(i.Res_Item_ID) === Util.str(payload.resItemId));
      Util.require(it, "البند غير موجود.");
      const q = parseInt(payload.qty, 10) || 0;
      const undelivered = Util.num(it.Requested_Qty) - Util.num(it.Delivered_Qty);
      Util.require(q > 0 && q <= undelivered, "الكمية القابلة للإلغاء " + undelivered + ".");
      const before = Object.assign({}, it);
      it.Requested_Qty = Util.num(it.Requested_Qty) - q;
      it.Allocated_Qty = Math.max(Util.num(it.Delivered_Qty), Math.min(Util.num(it.Allocated_Qty), it.Requested_Qty));
      if (it.Requested_Qty === 0) it.Allocation_Status = "Cancelled_By_Employee";
      else it.Allocation_Status = it.Allocated_Qty >= it.Requested_Qty ? "Fully_Allocated" : (it.Allocated_Qty > 0 ? "Partially_Allocated" : "Waitlisted");
      it.Unallocated_Reason = "تنازل الموظف عن " + q + " نسخة: " + (Util.str(payload.reason) || "رفض الاستلام");
      it.Net_Billable_Qty = Math.max(Util.num(it.Allocated_Qty), Util.num(it.Delivered_Qty)) - Util.num(it.Returned_Qty);
      it.Total_Emp_Line_Amount = it.Net_Billable_Qty * Util.num(it.Unit_Emp_Price);
      DB_Engine.overwriteTableData(S.RES_ITEMS, all);
      this.syncEmployeeInvoicesForPhase_(it.Phase_ID);
      DB_Engine.insertRecordsBatch(S.RES_AUDIT, [{ Log_ID: "RLOG-" + new Date().getTime(), Res_ID: it.Res_ID, Emp_ID: it.Emp_ID, Book_ID: it.Book_ID, Action_Type: "CANCEL_UNDELIVERED", Old_Qty: before.Requested_Qty, New_Qty: it.Requested_Qty, Priority_Timestamp_Applied: it.Priority_Timestamp, Action_Timestamp: Util.nowPrecise(), Rule_Applied: it.Unallocated_Reason }]);
      DB_Engine.logAudit(session.userId, session.role, "Delivery", "CANCEL_UNDELIVERED", it.Res_Item_ID, before, it);
      return { success: true, message: "تم إلغاء " + q + " نسخة وتعديل فاتورة الموظف. شغّل التوزيع لتذهب النسخة للمنتظر التالي." };
    });
  },

  /** استبدال نسخة معيبة بنسخة سليمة من نفس الكتاب: الفاتورة لا تتغير؛ المعيبة تُستبعد من المخزن وتُحمَّل على المكتبة (مطالبة) أو خسارة */
  exchangeBook_: function(session, it, qty, reason, claimSupplier) {
    const S = this.S(), q = parseInt(qty, 10) || 0, bId = Util.str(it.Book_ID);
    Util.require(q > 0 && q <= Util.num(it.Delivered_Qty) - Util.num(it.Returned_Qty), "الكمية أكبر من المستلم.");
    const snap = this.getStockSnapshot_();
    const free = snap[bId] ? snap[bId].free : 0;
    Util.require(free >= q, "مفيش نسخة سليمة حرة في المخزن للكتاب " + bId + " (المتاح " + free + "). سجّل طلب توريد أو انتظر الوارد.");
    const cost = this.bookCost_(snap, bId), docNo = Counter.next("EMP_EXCHANGE", "EXC"), now = Util.now();
    const book = DB_Engine.getAllRecords(S.BOOKS).find(b => Util.str(b.Book_ID) === bId) || {};
    DB_Engine.insertRecordsBatch(S.INVENTORY, [
      this.inventoryRow_(session, it.Phase_ID, bId, "IN_EMP_RETURN", q, cost, docNo, "استلام نسخة معيبة (استبدال) من " + it.Emp_ID),
      this.inventoryRow_(session, it.Phase_ID, bId, "ADJUST_LOSS", -q, cost, docNo, "استبعاد نسخة معيبة: " + reason),
      this.inventoryRow_(session, it.Phase_ID, bId, "OUT_EMP_DELIVERY", -q, cost, docNo, "تسليم نسخة بديلة للموظف " + it.Emp_ID)
    ]);
    if (claimSupplier && book.Supplier_ID) {
      const supObj = DB_Engine.getAllRecords(S.SUPPLIERS).find(x => Util.str(x.Supplier_ID) === Util.str(book.Supplier_ID)) || {};
      const volPct = Util.num(supObj.Volume_Discount_Pct);
      const claimAmt = FinancialEngine.roundCurrency(q * cost * (1 - volPct / 100));
      DB_Engine.insertRecordsBatch(S.SUP_LEDGER, [{
      Sup_Trans_ID: "SCLM-" + docNo, Supplier_ID: book.Supplier_ID, Phase_ID: it.Phase_ID, Trans_Date: Util.today(), Trans_Type: "DAMAGE_CLAIM",
      Reference_ID: docNo, Debit_Amount: claimAmt, Credit_Amount: 0, Payment_Channel: "مطالبة عيب صناعة", Document_Ref: docNo,
      Recorded_By: Util.actor(session), Notes: "استبدال " + q + " نسخة معيبة من " + (book.Book_Name || bId) + ": " + reason
    }]); }
    DB_Engine.insertRecordsBatch(S.DELIVERY_RETURNS, [{
      Doc_ID: "DOC-" + docNo, Doc_Type: "EMP_EXCHANGE", Phase_ID: it.Phase_ID, Party_ID: it.Emp_ID, Trans_Date: now, Book_ID: bId,
      Qty: q, Unit_Price_Applied: it.Unit_Emp_Price, Total_Amount_Impact: 0, Return_Reason: "استبدال: " + reason, Handled_By: Util.actor(session),
      Printed_Receipt_No: docNo, Received_By: "", Res_Item_ID: it.Res_Item_ID
    }]);
    DB_Engine.logAudit(session.userId, session.role, "Returns", "EMP_EXCHANGE", docNo, null, { item: it.Res_Item_ID, qty: q, claim: !!claimSupplier });
    return { success: true, receiptNo: docNo, message: "تم الاستبدال (" + q + " نسخة) بإذن " + docNo + " — الفاتورة كما هي" + (claimSupplier ? "، وسُجّلت مطالبة على المكتبة." : ".") };
  },

  recordBookReturn: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const st = getSettings_();
      const now = Util.now();
      const force = Util.str(payload.forceReason);
      if (force) Util.require(session.role === "Admin", "تجاوز مدة المرتجع متاح للمدير فقط.");

      if (payload.returnType === "EMP_RETURN") {
        const all = DB_Engine.getAllRecords(S.RES_ITEMS);
        const it = all.find(i => Util.str(i.Res_Item_ID) === Util.str(payload.resItemId));
        Util.require(it, "بند الحجز غير موجود.");
        const q = parseInt(payload.qty, 10) || 0;
        const maxRet = Util.num(it.Delivered_Qty) - Util.num(it.Returned_Qty);
        Util.require(q > 0 && q <= maxRet, "الكمية القابلة للإرجاع " + maxRet + ".");
        const lastDelivery = DB_Engine.getAllRecords(S.DELIVERY_RETURNS)
          .filter(d => d.Doc_Type === "EMP_DELIVERY" && Util.str(d.Res_Item_ID) === Util.str(it.Res_Item_ID))
          .map(d => Util.str(d.Trans_Date)).sort().pop();
        const windowDays = st.EMP_RETURN_WINDOW_DAYS || 0;
        if (windowDays > 0 && lastDelivery && !force) {
          const ld = Util.parseDate(lastDelivery);
          const days = (new Date() - ld) / 86400000;
          Util.require(days <= windowDays, "انتهت مدة المرتجع (" + windowDays + " أيام من الاستلام). يتطلب موافقة المدير.");
        }
        Util.require(payload.condition !== "DAMAGED" || force, "الكتاب التالف لا يُقبل مرتجعاً إلا بموافقة المدير.");
        it.Returned_Qty = Util.num(it.Returned_Qty) + q;
        it.Net_Billable_Qty = Math.max(Util.num(it.Allocated_Qty), Util.num(it.Delivered_Qty)) - it.Returned_Qty;
        it.Total_Emp_Line_Amount = it.Net_Billable_Qty * Util.num(it.Unit_Emp_Price);
        const docNo = Counter.next("EMP_RETURN", "RET");
        const snap = this.getStockSnapshot_(all);
        const cost = this.bookCost_(snap, Util.str(it.Book_ID));
        DB_Engine.overwriteTableData(S.RES_ITEMS, all);
        const moves = [this.inventoryRow_(session, it.Phase_ID, Util.str(it.Book_ID), "IN_EMP_RETURN", q, cost, docNo, "مرتجع من الموظف " + it.Emp_ID)];
        if (payload.condition === "DAMAGED") moves.push(this.inventoryRow_(session, it.Phase_ID, Util.str(it.Book_ID), "ADJUST_LOSS", -q, cost, docNo, "استبعاد مرتجع تالف"));
        DB_Engine.insertRecordsBatch(S.INVENTORY, moves);
        DB_Engine.insertRecordsBatch(S.DELIVERY_RETURNS, [{
          Doc_ID: "DOC-" + docNo, Doc_Type: "EMP_RETURN", Phase_ID: it.Phase_ID, Party_ID: it.Emp_ID, Trans_Date: now, Book_ID: it.Book_ID,
          Qty: q, Unit_Price_Applied: it.Unit_Emp_Price, Total_Amount_Impact: -(q * Util.num(it.Unit_Emp_Price)),
          Return_Reason: Util.str(payload.reason) || "مرتجع من الموظف", Handled_By: Util.actor(session), Printed_Receipt_No: docNo,
          Received_By: "", Res_Item_ID: it.Res_Item_ID
        }]);
        this.syncEmployeeInvoicesForPhase_(it.Phase_ID);
        DB_Engine.logAudit(session.userId, session.role, "Returns", "EMP_RETURN", docNo, null, { item: it.Res_Item_ID, qty: q, force: force });
        return { success: true, message: "تم قبول المرتجع (" + q + " نسخة) برقم " + docNo + " وتخفيض فاتورة الموظف." };
      }

      // مرتجع نهائي للمكتبة (تصفية الحساب) — بسعر الغلاف − خصم المكتبة للصنف، ثم خصم الكمية على إجمالي الإذن كله
      return this.supplierFinalReturn_(session, payload);
    });
  },

  // --------------------------------------------------------------------------
  // التحصيل والأقساط
  // --------------------------------------------------------------------------

  /** تسوية تلقائية داخلية لأي رصيد دائن سابق للموظف على فاتورة أخرى مقابل متبقي الفاتورة المستهدفة (قيود متقابلة بلا نقدية) */
  autoSettleEmployeeCredit_: function(session, targetInv) {
    if (!targetInv) return 0;
    const S = this.S(), empId = Util.str(targetInv.Emp_ID);
    let due = FinancialEngine.roundCurrency(Util.num(targetInv.Remaining_Balance));
    if (due <= 0.004) return 0;
    const sources = DB_Engine.getAllRecords(S.EMP_INVOICES)
      .filter(i => Util.str(i.Emp_ID) === empId && i.Emp_Inv_ID !== targetInv.Emp_Inv_ID && Util.num(i.Credit_Balance) > 0.004)
      .sort((a, b) => String(a.Issue_Date || "").localeCompare(String(b.Issue_Date || "")));
    if (!sources.length) return 0;
    const now = Util.now(), by = Util.actor(session), rows = [], phases = {};
    let totalSettled = 0, seq = 0;
    sources.forEach(from => {
      if (due <= 0.004) return;
      const cr = FinancialEngine.roundCurrency(Util.num(from.Credit_Balance));
      const amt = FinancialEngine.roundCurrency(Math.min(cr, due));
      if (amt <= 0.004) return;
      const no = Counter.next("CREDIT", "CRT"), t = new Date().getTime() + (++seq);
      rows.push({
        Payment_ID: "CREDIT_OUT-" + t, Receipt_No: no + "-OUT", Emp_ID: empId, Emp_Inv_ID: from.Emp_Inv_ID, Payment_Date: now,
        Amount: -amt, Payment_Method: "CREDIT", Transaction_Ref: "تسوية رصيد تلقائية إلى " + targetInv.Emp_Inv_ID,
        Collected_By: by, Is_Voided: false, Void_Reason: "", Voided_By: "", Payment_Type: "CREDIT_OUT"
      });
      rows.push({
        Payment_ID: "CREDIT_IN-" + t, Receipt_No: no + "-IN", Emp_ID: empId, Emp_Inv_ID: targetInv.Emp_Inv_ID, Payment_Date: now,
        Amount: amt, Payment_Method: "CREDIT", Transaction_Ref: "تسوية رصيد تلقائية من " + from.Emp_Inv_ID,
        Collected_By: by, Is_Voided: false, Void_Reason: "", Voided_By: "", Payment_Type: "CREDIT_IN"
      });
      phases[from.Phase_ID] = true;
      phases[targetInv.Phase_ID] = true;
      due = FinancialEngine.roundCurrency(due - amt);
      totalSettled = FinancialEngine.roundCurrency(totalSettled + amt);
      DB_Engine.logAudit(session.userId, session.role, "Payments", "CREDIT_TRANSFER", no, null, { from: from.Emp_Inv_ID, to: targetInv.Emp_Inv_ID, amount: amt, auto: true });
    });
    if (rows.length) {
      DB_Engine.insertRecordsBatch(S.EMP_PAYMENTS, rows);
      Object.keys(phases).forEach(pid => this.syncEmployeeInvoicesForPhase_(pid));
    }
    return totalSettled;
  },

  recordEmployeePayment: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const invId = Util.str(payload.empInvId);
      const amount = FinancialEngine.roundCurrency(payload.amount);
      const method = Util.str(payload.paymentMethod) || "CASH";
      const ref = Util.str(payload.transactionRef);
      const account = Util.bool(payload.account); // على حساب العضو كله: الأقدم استحقاقاً أولاً عبر كل المراحل
      // R03: معرّف ثابت لعملية التحصيل — إعادة الطلب نفسه (بعد انقطاع الرد) تعيد الإيصال الأول ولا تسجّل دفعة ثانية
      const idem = Util.str(payload.idemKey).slice(0, 80);
      if (idem) {
        const same = DB_Engine.getAllRecords(S.EMP_PAYMENTS).filter(p => Util.str(p.Idem_Key) === idem), prev = same[0];
        if (prev) {
          const all = FinancialEngine.roundCurrency(same.reduce((s, p) => s + Util.num(p.Amount), 0));
          Util.require((same.length > 1 || account || Util.str(prev.Emp_Inv_ID) === invId) && Math.abs(all - amount) < 0.005 && prev.Payment_Method === method,
            "معرّف التحصيل مستخدم في دفعة أخرى بمبلغ أو فاتورة مختلفة — افتح نافذة تحصيل جديدة.");
          return { success: true, duplicate: true, receiptNo: prev.Receipt_No, receipts: same.map(p => p.Receipt_No), payment: prev, settledCredit: 0,
            message: "التحصيل مسجّل بالفعل بإيصال رقم " + same.map(p => p.Receipt_No).join(" + ") + (Util.bool(prev.Is_Voided) ? " (ملغى)" : "") + " — لم تُسجَّل دفعة ثانية." };
        }
      }
      Util.require(amount > 0, "قيمة الدفعة يجب أن تكون أكبر من صفر.");
      Util.require(["CASH", "WALLET", "INSTAPAY", "PAYROLL"].indexOf(method) !== -1, "طريقة دفع غير معروفة.");
      const payToday = Util.today();
      const dayClosed = DB_Engine.getAllRecords(S.CASH_CLOSINGS).find(c => Util.str(c.Closing_Date) === payToday && c.Payment_Method === method);
      Util.require(!dayClosed, "يوم " + payToday + " مُقفَل للخزينة لوسيلة " + method + ".");
      if (method === "WALLET" || method === "INSTAPAY") {
        Util.require(ref.length >= 4, "أدخل رقم مرجع التحويل كما يظهر في إشعار المحفظة/إنستاباي.");
        const dup = DB_Engine.getAllRecords(S.EMP_PAYMENTS).find(p => !Util.bool(p.Is_Voided) && p.Payment_Method === method && Util.str(p.Transaction_Ref) === ref);
        Util.require(!dup, "رقم المرجع مسجَّل من قبل في الإيصال " + (dup ? dup.Receipt_No : "") + ".");
      }
      let inv = DB_Engine.getAllRecords(S.EMP_INVOICES).find(i => i.Emp_Inv_ID === invId);
      Util.require(inv, "فاتورة الموظف غير موجودة.");
      let settled = 0;
      const openOf = () => DB_Engine.getAllRecords(S.EMP_INVOICES).filter(i => Util.str(i.Emp_ID) === Util.str(inv.Emp_ID) && Util.num(i.Remaining_Balance) > 0.004);
      if (Util.bool(payload.autoSettleCredit)) {
        const targets = account ? openOf().sort((a, b) => String(a.Issue_Date || "").localeCompare(String(b.Issue_Date || ""))) : [inv];
        targets.forEach(t => { settled = FinancialEngine.roundCurrency(settled + this.autoSettleEmployeeCredit_(session, t)); });
        if (settled > 0) inv = DB_Engine.getAllRecords(S.EMP_INVOICES).find(i => i.Emp_Inv_ID === invId) || inv;
      }
      let parts = [{ inv: inv, amount: amount }];
      if (account) {
        const open = openOf(), total = FinancialEngine.roundCurrency(open.reduce((s, i) => s + Util.num(i.Remaining_Balance), 0));
        Util.require(amount <= total + 0.001, "المبلغ أكبر من المتبقي على حساب العضو (" + total + " ج.م).");
        parts = this.splitByDue_(open, amount);
      } else Util.require(amount <= Util.num(inv.Remaining_Balance) + 0.001, "المبلغ أكبر من المتبقي على الفاتورة (" + inv.Remaining_Balance + " ج.م).");
      const stamp = new Date().getTime(), recs = parts.map((p, k) => ({
        Payment_ID: "PAY-" + stamp + (k ? "-" + (k + 1) : ""), Receipt_No: Counter.next("RECEIPT", "RCP"), Emp_ID: inv.Emp_ID, Emp_Inv_ID: p.inv.Emp_Inv_ID, Payment_Date: Util.now(),
        Amount: p.amount, Payment_Method: method, Transaction_Ref: method === "CASH" ? "نقدي بالخزينة" : (ref || "-"),
        Collected_By: Util.actor(session), Is_Voided: false, Void_Reason: "", Voided_By: "", Payment_Type: "PAYMENT", Idem_Key: idem, Group_No: ""
      }));
      if (recs.length > 1) recs.forEach(r => { r.Group_No = recs[0].Receipt_No; });
      DB_Engine.insertRecordsBatch(S.EMP_PAYMENTS, recs);
      const touched = {}; parts.forEach(p => touched[Util.str(p.inv.Phase_ID)] = 1);
      Object.keys(touched).forEach(ph => this.syncEmployeeInvoicesForPhase_(ph));
      recs.forEach(r => DB_Engine.logAudit(session.userId, session.role, "Payments", "COLLECT", r.Receipt_No, null, r));
      const nos = recs.map(r => r.Receipt_No);
      return { success: true, receiptNo: nos[0], receipts: nos, payment: recs[0], settledCredit: settled, message: (settled > 0 ? "تمت تسوية " + settled + " ج.م من رصيد الموظف السابق + " : "") + "تم تحصيل " + amount + " ج.م بإيصال رقم " + nos.join(" + ") + "." };
    });
  },

  /** يوزّع مبلغاً على فواتير العضو المفتوحة حسب أقرب استحقاق (يرجّع جزءاً واحداً لكل فاتورة) */
  splitByDue_: function(open, amount) {
    const RC = x => FinancialEngine.roundCurrency(x), by = {}, order = [], got = {};
    open.forEach(i => by[Util.str(i.Emp_Inv_ID)] = i);
    let left = RC(amount);
    const take = (id, max) => {
      const a = RC(Math.min(left, max, RC(Util.num(by[id].Remaining_Balance) - (got[id] || 0)))); if (a <= 0.004) return;
      if (got[id] === undefined) order.push(id);
      got[id] = RC((got[id] || 0) + a); left = RC(left - a);
    };
    DB_Engine.getAllRecords(this.S().INSTALLMENTS).filter(x => by[Util.str(x.Emp_Inv_ID)] && Util.num(x.Remaining_Inst_Amount) > 0.004)
      .sort((a, b) => { const ka = Util.str(a.Due_Date) + "|" + by[a.Emp_Inv_ID].Issue_Date + "|" + a.Inst_ID, kb = Util.str(b.Due_Date) + "|" + by[b.Emp_Inv_ID].Issue_Date + "|" + b.Inst_ID; return ka < kb ? -1 : ka > kb ? 1 : 0; })
      .forEach(x => take(Util.str(x.Emp_Inv_ID), Util.num(x.Remaining_Inst_Amount)));
    Object.keys(by).forEach(id => take(id, left));
    return order.map(id => ({ inv: by[id], amount: got[id] }));
  },

  voidEmployeePayment: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const reason = Util.str(payload.reason);
      Util.require(reason, "اكتب سبب إلغاء الإيصال.");
      const p = DB_Engine.getAllRecords(S.EMP_PAYMENTS).find(x => x.Receipt_No === Util.str(payload.receiptNo));
      Util.require(p, "الإيصال غير موجود.");
      Util.require(!Util.bool(p.Is_Voided), "الإيصال ملغى من قبل.");
      const day = Util.str(p.Payment_Date).slice(0, 10);
      const closed = DB_Engine.getAllRecords(S.CASH_CLOSINGS).find(c => Util.str(c.Closing_Date) === day && c.Payment_Method === p.Payment_Method);
      Util.require(!closed, "يوم " + day + " مُقفَل للخزينة. لا يمكن إلغاء إيصال بعد الإقفال؛ سجّل تسوية بدلاً من ذلك.");
      DB_Engine.updateRecordByPK(S.EMP_PAYMENTS, "Payment_ID", p.Payment_ID, { Is_Voided: true, Void_Reason: reason, Voided_By: Util.actor(session) });
      const phasesToSync = {};
      const inv = DB_Engine.getAllRecords(S.EMP_INVOICES).find(i => i.Emp_Inv_ID === p.Emp_Inv_ID);
      if (inv) phasesToSync[inv.Phase_ID] = 1;
      // دفعة واحدة وُزّعت على أكثر من فاتورة: تُلغى كلها معاً
      const group = Util.str(p.Group_No), mates = group ? DB_Engine.getAllRecords(S.EMP_PAYMENTS).filter(x => Util.str(x.Group_No) === group && x.Payment_ID !== p.Payment_ID && !Util.bool(x.Is_Voided)) : [];
      mates.forEach(x => {
        DB_Engine.updateRecordByPK(S.EMP_PAYMENTS, "Payment_ID", x.Payment_ID, { Is_Voided: true, Void_Reason: "إلغاء مع " + p.Receipt_No + ": " + reason, Voided_By: Util.actor(session) });
        const iv = DB_Engine.getAllRecords(S.EMP_INVOICES).find(i => i.Emp_Inv_ID === x.Emp_Inv_ID); if (iv) phasesToSync[iv.Phase_ID] = 1;
        DB_Engine.logAudit(session.userId, session.role, "Payments", "VOID", x.Receipt_No, x, { reason: reason, group: group });
      });
      if (p.Payment_Method === "CREDIT" && (p.Payment_Type === "CREDIT_OUT" || p.Payment_Type === "CREDIT_IN")) {
        const pairNo = p.Payment_Type === "CREDIT_OUT" ? Util.str(p.Receipt_No).replace(/-OUT$/, "-IN") : Util.str(p.Receipt_No).replace(/-IN$/, "-OUT");
        const pair = pairNo !== p.Receipt_No ? DB_Engine.getAllRecords(S.EMP_PAYMENTS).find(x => x.Receipt_No === pairNo && !Util.bool(x.Is_Voided)) : null;
        if (pair) {
          DB_Engine.updateRecordByPK(S.EMP_PAYMENTS, "Payment_ID", pair.Payment_ID, { Is_Voided: true, Void_Reason: "إلغاء مقابل لـ " + p.Receipt_No + ": " + reason, Voided_By: Util.actor(session) });
          const inv2 = DB_Engine.getAllRecords(S.EMP_INVOICES).find(i => i.Emp_Inv_ID === pair.Emp_Inv_ID);
          if (inv2) phasesToSync[inv2.Phase_ID] = 1;
        }
      }
      Object.keys(phasesToSync).forEach(ph => this.syncEmployeeInvoicesForPhase_(ph));
      DB_Engine.logAudit(session.userId, session.role, "Payments", "VOID", p.Receipt_No, p, { reason: reason });
      return { success: true, message: "تم إلغاء الإيصال " + [p.Receipt_No].concat(mates.map(x => x.Receipt_No)).join(" + ") + " وإعادة حساب رصيد الموظف." };
    });
  },

  /** رد رصيد دائن للموظف (دفع أكثر من صافي فاتورته بعد مرتجع أو إلغاء) */
  refundEmployeeCredit: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const inv = DB_Engine.getAllRecords(S.EMP_INVOICES).find(i => i.Emp_Inv_ID === Util.str(payload.empInvId));
      Util.require(inv, "الفاتورة غير موجودة.");
      const credit = Util.num(inv.Credit_Balance);
      const amount = FinancialEngine.roundCurrency(payload.amount || credit);
      Util.require(credit > 0 && amount > 0 && amount <= credit + 0.001, "الرصيد الدائن المستحق للموظف " + credit + " ج.م.");
      const method = Util.str(payload.paymentMethod) || "CASH";
      Util.require(["CASH", "WALLET", "INSTAPAY", "PAYROLL"].indexOf(method) !== -1, "وسيلة رد غير صالحة.");
      const todayDay = Util.today();
      const closedDay = DB_Engine.getAllRecords(S.CASH_CLOSINGS).find(c => Util.str(c.Closing_Date) === todayDay && c.Payment_Method === method);
      Util.require(!closedDay, "يوم " + todayDay + " مُقفَل للخزينة لوسيلة " + method + ".");
      const receiptNo = Counter.next("REFUND", "RFD");
      DB_Engine.insertRecordsBatch(S.EMP_PAYMENTS, [{
        Payment_ID: "RFD-" + new Date().getTime(), Receipt_No: receiptNo, Emp_ID: inv.Emp_ID, Emp_Inv_ID: inv.Emp_Inv_ID, Payment_Date: Util.now(),
        Amount: -amount, Payment_Method: method, Transaction_Ref: Util.str(payload.transactionRef) || "رد نقدي", Collected_By: Util.actor(session),
        Is_Voided: false, Void_Reason: "", Voided_By: "", Payment_Type: "REFUND"
      }]);
      this.syncEmployeeInvoicesForPhase_(inv.Phase_ID);
      DB_Engine.logAudit(session.userId, session.role, "Payments", "REFUND", receiptNo, null, { amount: amount });
      return { success: true, message: "تم رد " + amount + " ج.م للموظف بإيصال " + receiptNo + "." };
    });
  },

  /** تسوية رصيد العضو: نقل رصيده الدائن (له) من فاتورة إلى فاتورة عليها متبقي (عليه) — قيدان متقابلان بلا نقدية */
  transferEmployeeCredit: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const invs = DB_Engine.getAllRecords(S.EMP_INVOICES);
      const from = invs.find(i => i.Emp_Inv_ID === Util.str(payload.fromInvId)), to = invs.find(i => i.Emp_Inv_ID === Util.str(payload.toInvId));
      Util.require(from && to, "الفاتورة غير موجودة.");
      Util.require(from.Emp_Inv_ID !== to.Emp_Inv_ID, "اختر فاتورتين مختلفتين.");
      Util.require(Util.str(from.Emp_ID) === Util.str(to.Emp_ID), "الفاتورتان ليستا لنفس العضو.");
      const credit = Util.num(from.Credit_Balance), due = Util.num(to.Remaining_Balance);
      const amount = FinancialEngine.roundCurrency(Math.min(Util.num(payload.amount) || Math.min(credit, due), credit, due));
      Util.require(credit > 0, "لا يوجد رصيد للعضو في الفاتورة " + from.Emp_Inv_ID + ".");
      Util.require(due > 0, "لا يوجد متبقي على الفاتورة " + to.Emp_Inv_ID + ".");
      Util.require(amount > 0, "المبلغ غير صالح.");
      const no = Counter.next("CREDIT", "CRT"), now = Util.now(), by = Util.actor(session), t = new Date().getTime();
      const row = (inv, amt, type, ref) => ({ Payment_ID: type + "-" + t, Receipt_No: no + (amt < 0 ? "-OUT" : "-IN"), Emp_ID: inv.Emp_ID, Emp_Inv_ID: inv.Emp_Inv_ID, Payment_Date: now,
        Amount: amt, Payment_Method: "CREDIT", Transaction_Ref: ref, Collected_By: by, Is_Voided: false, Void_Reason: "", Voided_By: "", Payment_Type: type });
      DB_Engine.insertRecordsBatch(S.EMP_PAYMENTS, [row(from, -amount, "CREDIT_OUT", "تسوية رصيد إلى " + to.Emp_Inv_ID), row(to, amount, "CREDIT_IN", "تسوية رصيد من " + from.Emp_Inv_ID)]);
      this.syncEmployeeInvoicesForPhase_(from.Phase_ID);
      if (to.Phase_ID !== from.Phase_ID) this.syncEmployeeInvoicesForPhase_(to.Phase_ID);
      DB_Engine.logAudit(session.userId, session.role, "Payments", "CREDIT_TRANSFER", no, null, { from: from.Emp_Inv_ID, to: to.Emp_Inv_ID, amount: amount });
      return { success: true, message: "تمت تسوية " + amount + " ج.م من رصيد العضو على الفاتورة " + to.Emp_Inv_ID + " (" + no + ")." };
    });
  },

  /** تعديل فاتورة موظف: خصم (قيمة سالبة) أو إضافة (موجبة) بسبب موثق؛ تُعاد جدولة الأقساط تلقائياً */
  adjustEmployeeInvoice: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const inv = DB_Engine.getAllRecords(S.EMP_INVOICES).find(i => Util.str(i.Emp_Inv_ID) === Util.str(payload.invId));
      Util.require(inv, "الفاتورة غير موجودة.");
      const h = DB_Engine.getAllRecords(S.RES_HEADER).find(r => Util.str(r.Res_ID) === Util.str(inv.Res_ID));
      Util.require(h, "ملف الحجز غير موجود.");
      const amount = FinancialEngine.roundCurrency(Util.num(payload.amount));
      const reason = Util.str(payload.reason);
      Util.require(amount === 0 || reason, "اكتب سبب التعديل.");
      const base = Util.num(inv.Net_Final_Invoice_Amount) - Util.num(h.Invoice_Adjustment);
      Util.require(base + amount >= 0, "لا يمكن أن يصبح صافي الفاتورة أقل من صفر.");
      const upd = { Invoice_Adjustment: amount, Adjustment_Reason: amount ? reason : "", Last_Modified_At: Util.nowPrecise() };
      DB_Engine.updateRecordByPK(S.RES_HEADER, "Res_ID", h.Res_ID, upd);
      this.syncEmployeeInvoicesForPhase_(h.Phase_ID);
      DB_Engine.logAudit(session.userId, session.role, "Invoices", "ADJUST_INVOICE", inv.Emp_Inv_ID, { Invoice_Adjustment: h.Invoice_Adjustment }, upd);
      return { success: true, message: amount ? "تم تعديل الفاتورة " + inv.Emp_Inv_ID + " بقيمة " + amount + " ج.م." : "تم إلغاء تعديل الفاتورة." };
    });
  },

  /** حذف فاتورة موظف: يلغي حجزه في المرحلة ويحرر النسخ المخصصة له. يشترط ألا توجد إيصالات سارية ولا كتب مُسلَّمة. */
  deleteEmployeeInvoice: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const inv = DB_Engine.getAllRecords(S.EMP_INVOICES).find(i => Util.str(i.Emp_Inv_ID) === Util.str(payload.invId));
      Util.require(inv, "الفاتورة غير موجودة.");
      Util.require(Util.str(payload.reason), "اكتب سبب الحذف.");
      const pays = DB_Engine.getAllRecords(S.EMP_PAYMENTS).filter(p => Util.str(p.Emp_Inv_ID) === inv.Emp_Inv_ID && !Util.bool(p.Is_Voided));
      Util.require(!pays.length, "على الفاتورة إيصالات سارية (" + pays.length + "). ألغِ الإيصالات أو رد المبلغ أولاً.");
      const items = DB_Engine.getAllRecords(S.RES_ITEMS);
      const mine = items.filter(i => Util.str(i.Res_ID) === Util.str(inv.Res_ID));
      Util.require(!mine.some(i => Util.num(i.Delivered_Qty) - Util.num(i.Returned_Qty) > 0), "بالفاتورة كتب مُسلَّمة لم تُرتجع. سجّل المرتجع أولاً.");
      mine.forEach(i => {
        if (this.isCancelledItem_(i) || Util.num(i.Requested_Qty) === 0) return;
        DB_Engine.updateRecordByPK(S.RES_ITEMS, "Res_Item_ID", i.Res_Item_ID, { Requested_Qty: 0, Allocated_Qty: 0, Net_Billable_Qty: 0, Total_Emp_Line_Amount: 0, Allocation_Status: "Cancelled_By_Admin", Unallocated_Reason: Util.str(payload.reason) });
      });
      DB_Engine.updateRecordByPK(S.RES_HEADER, "Res_ID", inv.Res_ID, { Res_Status: "Cancelled", Invoice_Adjustment: 0, Adjustment_Reason: "", Total_Emp_Value: 0, Total_Cover_Value: 0, Last_Modified_At: Util.nowPrecise() });
      this.syncEmployeeInvoicesForPhase_(inv.Phase_ID);
      DB_Engine.logAudit(session.userId, session.role, "Invoices", "DELETE_INVOICE", inv.Emp_Inv_ID, inv, { reason: Util.str(payload.reason) });
      return { success: true, message: "تم حذف الفاتورة " + inv.Emp_Inv_ID + " وإلغاء الحجز المرتبط بها، وتحررت نسخه للتوزيع." };
    });
  },

  customizeEmployeeInstallments: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const h = DB_Engine.getAllRecords(S.RES_HEADER).find(r => Util.str(r.Res_ID) === Util.str(payload.resId));
      Util.require(h, "ملف الحجز غير موجود.");
      const method = Util.str(payload.paymentMethod) || h.Payment_Method_Selected;
      Util.require(["INSTALLMENT", "CASH", "WALLET", "INSTAPAY", "PAYROLL"].indexOf(method) !== -1, "طريقة سداد غير معروفة.");
      const inst = method === "INSTALLMENT", F = FinancialEngine;
      const count = Math.max(1, parseInt(payload.installmentCount, 10) || F.PLAN_PARTS);
      Util.require(!inst || count <= F.PLAN_MAX_MONTHS, "أقصى مدة " + F.PLAN_MAX_MONTHS + " شهراً.");
      Util.require(!inst || count <= F.PLAN_PARTS || session.role === "Admin", "زيادة مدة السداد عن شهرين استثناء لمدير المنظومة فقط.");
      const type = F.planType(payload.downPaymentType), first = type === "FIRST_FIXED" ? F.roundCurrency(payload.downPaymentInput) : 0;
      const inv = DB_Engine.getAllRecords(S.EMP_INVOICES).find(i => Util.str(i.Res_ID) === Util.str(h.Res_ID));
      const total = inv ? Util.num(inv.Net_Final_Invoice_Amount) : Util.num(h.Total_Emp_Value);
      if (inst && type === "FIRST_FIXED") Util.require(first > 0 && (!total || first < total), "القسط الأول لازم يكون أكبر من صفر وأقل من قيمة الفاتورة (" + total + " ج.م).");
      // عليها قسط متأخر: خطة مدير المنظومة تبدأ من الشهر القادم (تأجيل). المالية تعدّل ما لم يتأخر، والمواعيد كما هي
      const today = Util.today(), late = !!inv && DB_Engine.getAllRecords(S.INSTALLMENTS).some(x => x.Emp_Inv_ID === inv.Emp_Inv_ID && Util.num(x.Remaining_Inst_Amount) > 0.004 && Util.str(x.Due_Date) < today);
      Util.require(!inst || !late || session.role === "Admin", "على الفاتورة قسط متأخر. إعادة الجدولة من الشهر القادم لمدير المنظومة فقط.");
      const fixed = inst && late && session.role === "Admin";
      const upd = {
        Payment_Method_Selected: method, Down_Payment_Type: inst ? type : "PERCENTAGE", Down_Payment_Input: inst ? first : 100,
        Calculated_Down_Payment: inst ? 0 : total, Installment_Count: inst ? count : 0, Installment_Value: inst ? Math.ceil(total / count) : 0, Last_Modified_At: Util.nowPrecise()
      };
      DB_Engine.updateRecordByPK(S.RES_HEADER, "Res_ID", h.Res_ID, upd);
      // خطة جديدة لهذه الفاتورة بمواعيدها هي: يُلغى أي دمج أو جدولة استثنائية سابقة عليها
      if (inv) DB_Engine.updateRecordByPK(S.EMP_INVOICES, "Emp_Inv_ID", inv.Emp_Inv_ID, {
        Plan_Due_Dates: fixed ? F.monthlyDates(today, count).join(",") : "", Plan_Anchor: fixed ? "FIXED" : inst ? "AUTO" : "", Plan_Merged_With: "", Plan_Schedule: "", Plan_Exception: "" });
      this.syncEmployeeInvoicesForPhase_(h.Phase_ID);
      DB_Engine.logAudit(session.userId, session.role, "Installments", "CUSTOMIZE_PLAN", h.Res_ID, h, upd);
      return { success: true, message: "تم تعديل خطة السداد: " + (!inst ? "دفع كامل." : type === "FIRST_FIXED" ? "القسط الأول " + first + " ج.م والباقي على " + (count - 1) + " شهر." : count + " أقساط متساوية.") };
    });
  },

  /**
   * استثناء المدير: زيادة مدة سداد كل المتبقي على العضو (كل المراحل) حسب الدفعة التي يقدر عليها.
   * payload: { empId, months } أو { empId, monthlyAmount } + startMonth (yyyy-MM، الافتراضي الشهر القادم) + reason. preview = عرض فقط.
   * الفواتير تبقى مستقلة؛ كل دفعة شهرية تُوزَّع على الأقدم استحقاقاً أولاً.
   */
  extendEmployeePlan: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S(), F = FinancialEngine, RC = x => F.roundCurrency(x), empId = Util.str(payload.empId), preview = Util.bool(payload.preview);
      const invs = DB_Engine.getAllRecords(S.EMP_INVOICES).filter(i => Util.str(i.Emp_ID) === empId && i.Payment_Plan_Type === "INSTALLMENT" && Util.num(i.Remaining_Balance) > 0.004);
      Util.require(invs.length, "لا يوجد متبقٍ بالتقسيط على هذا العضو.");
      const firstDue = {};
      DB_Engine.getAllRecords(S.INSTALLMENTS).forEach(x => { if (Util.num(x.Remaining_Inst_Amount) > 0.004) { const k = Util.str(x.Emp_Inv_ID), d = Util.str(x.Due_Date); if (!firstDue[k] || d < firstDue[k]) firstDue[k] = d; } });
      const keyOf = i => (firstDue[i.Emp_Inv_ID] || "9999") + "|" + Util.str(i.Issue_Date) + "|" + i.Emp_Inv_ID;
      invs.sort((a, b) => keyOf(a) < keyOf(b) ? -1 : 1);
      const total = RC(invs.reduce((s, i) => s + Util.num(i.Remaining_Balance), 0));

      const monthly = RC(payload.monthlyAmount);
      let months = parseInt(payload.months, 10) || 0;
      if (monthly > 0) {
        months = Math.ceil(RC(total / monthly) - 0.0001);
        Util.require(months <= F.PLAN_MAX_MONTHS, "بدفعة " + monthly + " ج.م شهرياً المدة تبقى " + months + " شهراً — الحد الأقصى " + F.PLAN_MAX_MONTHS + ". أقل دفعة مناسبة " + Math.ceil(total / F.PLAN_MAX_MONTHS) + " ج.م.");
      }
      Util.require(months >= 1 && months <= F.PLAN_MAX_MONTHS, "حدد عدد الشهور من 1 إلى " + F.PLAN_MAX_MONTHS + " أو قيمة الدفعة الشهرية.");
      const today = Util.today(), sm = Util.str(payload.startMonth).slice(0, 7);
      Util.require(!sm || /^\d{4}-(0[1-9]|1[0-2])$/.test(sm), "شهر البداية غير صالح.");
      const next = F.monthlyDates(today, 1)[0], start = sm ? F.monthlyDates(new Date(Number(sm.slice(0, 4)), Number(sm.slice(5, 7)) - 2, 1), 1)[0] : next;
      Util.require(start >= next, "أول قسط لازم يكون من الشهر القادم (" + next.slice(0, 7) + ") أو بعده.");
      Util.require(start <= F.monthlyDates(today, F.PLAN_MAX_MONTHS)[F.PLAN_MAX_MONTHS - 1], "شهر البداية بعيد — اختر شهراً خلال سنة.");
      const y = Number(start.slice(0, 4)), mo = Number(start.slice(5, 7));
      const dates = [start].concat(months > 1 ? F.monthlyDates(new Date(y, mo - 1, 1), months - 1) : []);
      const each = monthly > 0 ? monthly : Math.floor(total / months);
      let left = total;
      const rows = dates.map((d, i) => { const a = i === months - 1 ? left : Math.min(each, left); left = RC(left - a); return { due: d, amount: a }; });

      // توزيع الدفعات على الفواتير: الأقدم أولاً
      const parts = {}; invs.forEach(i => parts[i.Emp_Inv_ID] = []);
      let k = 0, need = RC(invs[0].Remaining_Balance);
      rows.forEach(r => {
        let a = r.amount;
        while (a > 0.004 && k < invs.length) {
          const t = Math.min(a, need); parts[invs[k].Emp_Inv_ID].push({ d: r.due, a: RC(t) });
          a = RC(a - t); need = RC(need - t);
          if (need <= 0.004 && ++k < invs.length) need = RC(invs[k].Remaining_Balance);
        }
      });
      const out = { success: true, total: total, months: months, schedule: rows, invoices: invs.map(i => i.Emp_Inv_ID) };
      if (preview) return Object.assign(out, { preview: true, message: "معاينة فقط" });

      const reason = Util.str(payload.reason).slice(0, 200);
      Util.require(reason, "اكتب سبب الاستثناء.");
      const note = JSON.stringify({ by: Util.actor(session), at: Util.now(), months: months, reason: reason }), phases = {};
      invs.forEach(i => {
        const paid = RC(Util.num(i.Total_Paid_Amount)), list = parts[i.Emp_Inv_ID];
        const sched = (paid > 0.004 ? [{ d: today, a: paid, p: 1 }] : []).concat(list);
        DB_Engine.updateRecordByPK(S.EMP_INVOICES, "Emp_Inv_ID", i.Emp_Inv_ID, { Plan_Schedule: JSON.stringify(sched), Plan_Due_Dates: list.map(x => x.d).join(","), Plan_Exception: note });
        phases[Util.str(i.Phase_ID)] = 1;
      });
      Object.keys(phases).forEach(p => this.syncEmployeeInvoicesForPhase_(p));
      DB_Engine.logAudit(session.userId, session.role, "Installments", "EXTEND_PLAN", empId, { invoices: out.invoices, firstDue: invs.map(i => firstDue[i.Emp_Inv_ID] || "") }, { months: months, total: total, schedule: rows, reason: reason });
      return Object.assign(out, { message: "تم مد السداد: " + total + " ج.م على " + months + " شهر بدءاً من شهر " + Number(rows[0].due.slice(5, 7)) + "/" + rows[0].due.slice(0, 4) + "." });
    });
  },

  // --------------------------------------------------------------------------
  // حساب المكتبة والمصروفات والخزينة
  // --------------------------------------------------------------------------

  supplierBalance_: function(supplierId) {
    return FinancialEngine.roundCurrency(DB_Engine.getAllRecords(this.S().SUP_LEDGER)
      .filter(l => Util.str(l.Supplier_ID) === supplierId)
      .reduce((s, l) => s + Util.num(l.Credit_Amount) - Util.num(l.Debit_Amount), 0));
  },

  recordSupplierPayment: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const supplierId = Util.str(payload.supplierId);
      const amount = FinancialEngine.roundCurrency(payload.amount);
      Util.require(amount > 0, "المبلغ يجب أن يكون أكبر من صفر.");
      Util.require(DB_Engine.getAllRecords(S.SUPPLIERS).find(s => Util.str(s.Supplier_ID) === supplierId), "المكتبة غير موجودة.");
      const bal = this.supplierBalance_(supplierId);
      Util.require(amount <= bal + 0.001 || Util.bool(payload.allowAdvance), "المبلغ أكبر من المستحق للمكتبة (" + bal + " ج.م). فعّل (دفعة مقدمة) إذا كان ذلك مقصوداً.");
      Util.require(Util.str(payload.docRef), "أدخل رقم إيصال استلام المكتبة أو رقم التحويل.");
      const no = Counter.next("SUP_PAYMENT", "SPY");
      DB_Engine.insertRecordsBatch(S.SUP_LEDGER, [{
        Sup_Trans_ID: no, Supplier_ID: supplierId, Phase_ID: Util.str(payload.phaseId), Trans_Date: (Util.str(payload.date) && Util.str(payload.date).slice(0, 10) <= Util.today() ? Util.str(payload.date) : Util.today()),
        Trans_Type: "PAYMENT_DEBIT", Reference_ID: Util.str(payload.docRef), Debit_Amount: amount, Credit_Amount: 0,
        Payment_Channel: Util.str(payload.channel) || "نقدي/تحويل", Document_Ref: Util.str(payload.docRef),
        Recorded_By: Util.actor(session), Notes: Util.str(payload.notes) || "دفعة للمكتبة"
      }]);
      DB_Engine.logAudit(session.userId, session.role, "Supplier", "PAYMENT", no, null, { amount: amount });
      return { success: true, message: "تم تسجيل دفعة " + amount + " ج.م برقم " + no + ". الرصيد المتبقي للمكتبة " + FinancialEngine.roundCurrency(bal - amount) + " ج.م." };
    });
  },

  recordInitiativeExpense: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const amount = FinancialEngine.roundCurrency(payload.amount);
      Util.require(amount > 0, "قيمة المصروف يجب أن تكون أكبر من صفر.");
      const cat = Util.str(payload.category);
      Util.require(SYSTEM_CONFIG.EXPENSE_CATEGORIES.indexOf(cat) !== -1, "بند مصروف غير معروف.");
      Util.require(Util.str(payload.beneficiary), "أدخل الجهة المستفيدة.");
      if (cat === "أخرى") Util.require(Util.str(payload.notes), "اكتب وصف المصروف في الملاحظات.");
      const no = Counter.next("EXPENSE", "EXP");
      const rec = {
        Expense_ID: no, Expense_Date: (Util.str(payload.date) && Util.str(payload.date).slice(0, 10) <= Util.today() ? Util.str(payload.date) : Util.today()), Phase_ID: Util.str(payload.phaseId), Expense_Category: cat,
        Amount: amount, Beneficiary_Name: Util.str(payload.beneficiary), Allocation_Method: "BY_VALUE",
        Receipt_Doc_No: Util.str(payload.docNo) || "-", Recorded_By: Util.actor(session), Notes: Util.str(payload.notes)
      };
      DB_Engine.insertRecordsBatch(S.EXPENSES, [rec]);
      DB_Engine.logAudit(session.userId, session.role, "Expenses", "RECORD", no, null, rec);
      return { success: true, message: "تم تسجيل المصروف " + no + " بقيمة " + amount + " ج.م." };
    });
  },

  /** إقفال يومي: مطابقة المحصّل في المنظومة مع الفعلي لكل وسيلة دفع */
  closeCashDay: function(session, payload) {
    return DB_Engine.executeWithLock(() => {
      const S = this.S();
      const day = Util.str(payload.date) || Util.today();
      const counted = payload.counted || {};
      const pays = DB_Engine.getAllRecords(S.EMP_PAYMENTS).filter(p => !Util.bool(p.Is_Voided) && Util.str(p.Payment_Date).slice(0, 10) === day);
      const existing = DB_Engine.getAllRecords(S.CASH_CLOSINGS).filter(c => Util.str(c.Closing_Date) === day);
      const rows = [];
      ["CASH", "WALLET", "INSTAPAY", "PAYROLL"].forEach(m => {
        const list = pays.filter(p => p.Payment_Method === m);
        if (!list.length && counted[m] === undefined) return;
        Util.require(!existing.find(c => c.Payment_Method === m), "تم إقفال " + m + " ليوم " + day + " من قبل.");
        const sys = FinancialEngine.roundCurrency(list.reduce((s, p) => s + Util.num(p.Amount), 0));
        const cnt = counted[m] === undefined || counted[m] === "" ? sys : FinancialEngine.roundCurrency(counted[m]);
        rows.push({
          Closing_ID: "CLS-" + day + "-" + m, Closing_Date: day, Payment_Method: m, System_Amount: sys, Counted_Amount: cnt,
          Difference: FinancialEngine.roundCurrency(cnt - sys), Receipts_Count: list.length, Closed_By: Util.actor(session),
          Closed_At: Util.now(), Notes: Util.str(payload.notes)
        });
      });
      Util.require(rows.length, "لا توجد تحصيلات لإقفالها في " + day + ".");
      DB_Engine.insertRecordsBatch(S.CASH_CLOSINGS, rows);
      DB_Engine.logAudit(session.userId, session.role, "Cash", "CLOSE_DAY", day, null, rows);
      const diffs = rows.filter(r => r.Difference !== 0).map(r => r.Payment_Method + ": " + r.Difference);
      return { success: true, message: "تم إقفال يوم " + day + "." + (diffs.length ? " فروق: " + diffs.join("، ") : " لا توجد فروق."), rows: rows };
    });
  },

  // --------------------------------------------------------------------------
  // التصفية النهائية
  // --------------------------------------------------------------------------

  getSettlementReport: function() {
    const S = this.S();
    const st = getSettings_();
    const items = DB_Engine.getAllRecords(S.RES_ITEMS);
    const snap = this.getStockSnapshot_(items);
    const ledger = DB_Engine.getAllRecords(S.INVENTORY);
    const invoices = DB_Engine.getAllRecords(S.EMP_INVOICES);
    const pays = DB_Engine.getAllRecords(S.EMP_PAYMENTS).filter(p => !Util.bool(p.Is_Voided));
    const supLed = DB_Engine.getAllRecords(S.SUP_LEDGER);
    const expenses = DB_Engine.getAllRecords(S.EXPENSES);
    const inst = DB_Engine.getAllRecords(S.INSTALLMENTS);
    const R = FinancialEngine.roundCurrency;

    const revenue = R(invoices.reduce((s, i) => s + Util.num(i.Net_Final_Invoice_Amount), 0));
    const savings = R(invoices.reduce((s, i) => s + Util.num(i.Total_Savings), 0));
    const sumMove = types => R(-ledger.filter(r => types.indexOf(String(r.Movement_Type)) !== -1).reduce((s, r) => s + Util.num(r.Qty_Change) * Util.num(r.Unit_Actual_Cost), 0));
    const cogs = sumMove(["OUT_EMP_DELIVERY", "IN_EMP_RETURN"]);
    const shrink = sumMove(["ADJUST_LOSS", "ADJUST_GAIN"]);
    const purchasesNet = R(supLed.filter(l => l.Trans_Type === "INVOICE_CREDIT").reduce((s, l) => s + Util.num(l.Credit_Amount), 0));
    const claims = R(supLed.filter(l => l.Trans_Type === "DAMAGE_CLAIM").reduce((s, l) => s + Util.num(l.Debit_Amount), 0) - supLed.filter(l => l.Trans_Type === "DAMAGE_CLAIM_VOID").reduce((s, l) => s + Util.num(l.Credit_Amount), 0));
    const supReturns = R(supLed.filter(l => l.Trans_Type === "RETURN_DEBIT_NOTE").reduce((s, l) => s + Util.num(l.Debit_Amount), 0));
    const supPaid = R(supLed.filter(l => l.Trans_Type === "PAYMENT_DEBIT").reduce((s, l) => s + Util.num(l.Debit_Amount), 0));
    const supVoids = R(supLed.filter(l => l.Trans_Type === "INVOICE_VOID").reduce((s, l) => s + Util.num(l.Debit_Amount) - Util.num(l.Credit_Amount), 0));
    // الرصيد من الدفتر نفسه (دائن − مدين) فيشمل كل الحركات (الإلغاءات وعكس المطالبات): موجب = للمكتبة، سالب = على المكتبة
    const supBalance = R(supLed.reduce((s, l) => s + Util.num(l.Credit_Amount) - Util.num(l.Debit_Amount), 0));
    const totalExp = R(expenses.reduce((s, e) => s + Util.num(e.Amount), 0));
    const cashPays = pays.filter(p => p.Payment_Method !== "CREDIT"); // تسويات الرصيد قيود داخلية لا نقدية
    const collected = R(cashPays.filter(p => Util.num(p.Amount) > 0).reduce((s, p) => s + Util.num(p.Amount), 0));
    const refunds = R(-cashPays.filter(p => Util.num(p.Amount) < 0).reduce((s, p) => s + Util.num(p.Amount), 0));
    const byMethod = {};
    cashPays.filter(p => Util.num(p.Amount) > 0).forEach(p => byMethod[p.Payment_Method] = R((byMethod[p.Payment_Method] || 0) + Util.num(p.Amount)));
    const receivables = R(invoices.reduce((s, i) => s + Math.max(0, Util.num(i.Remaining_Balance)), 0));
    const creditsDue = R(invoices.reduce((s, i) => s + Util.num(i.Credit_Balance), 0));

    let stockQty = 0, stockVal = 0;
    const stockLines = [];
    Object.keys(snap).forEach(b => {
      const x = snap[b];
      if (x.onHand !== 0) { stockQty += x.onHand; stockVal += x.onHand * x.avgCost; stockLines.push({ bookId: b, onHand: x.onHand, reserved: x.reserved, free: x.free, avgCost: x.avgCost, value: R(x.onHand * x.avgCost) }); }
    });
    stockVal = R(stockVal);

    const today = Util.today();
    const aging = { notDue: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90p: 0 };
    inst.forEach(i => {
      const rem = Util.num(i.Remaining_Inst_Amount);
      if (rem <= 0) return;
      const due = Util.str(i.Due_Date);
      if (due >= today) { aging.notDue += rem; return; }
      const days = (Util.parseDate(today) - Util.parseDate(due)) / 86400000;
      if (days <= 30) aging.d1_30 += rem; else if (days <= 60) aging.d31_60 += rem; else if (days <= 90) aging.d61_90 += rem; else aging.d90p += rem;
    });

    // الفائض المحاسبي = الإيراد − تكلفة المسلَّم − المصروفات − عجز الجرد
    // ملاحظة: الإيراد هنا يشمل المخصص غير المسلَّم؛ في نهاية الموسم يتساويان.
    const deliveredRevenue = R(items.reduce((s, i) => s + (Util.num(i.Delivered_Qty) - Util.num(i.Returned_Qty)) * Util.num(i.Unit_Emp_Price), 0));
    // تعديلات فواتير الموظفين (خصم/إضافة يدوي) — جزء من الإيراد الفعلي
    const adjustments = R(DB_Engine.getAllRecords(S.RES_HEADER).filter(h => h.Res_Status !== "Cancelled").reduce((s, h) => s + Util.num(h.Invoice_Adjustment), 0));
    // صافي تكلفة الشراء الفعلية من المكتبة = كل الدائن − كل المدين ما عدا الدفعات (يشمل خصم الكمية والإلغاء والتالف والمرتجع النهائي)
    const netPurchases = R(supLed.filter(l => l.Trans_Type !== "PAYMENT_DEBIT").reduce((s, l) => s + Util.num(l.Credit_Amount) - Util.num(l.Debit_Amount), 0));
    // المخزون المتبقي بالتكلفة بعد خصم الكمية (نسبة الصافي إلى ما قبل خصم الكمية في فواتير التوريد)
    const sih = DB_Engine.getAllRecords(S.SUP_INV_HEADER).filter(h => h.Status !== "Voided");
    const af = sih.reduce((s, h) => s + Util.num(h.Total_After_Item_Discount), 0), nf = sih.reduce((s, h) => s + Util.num(h.Net_Payable_Amount), 0);
    const volFactor = af > 0 ? nf / af : 1;
    const preStockVal = R(Object.keys(snap).reduce((s, b) => s + Math.max(0, snap[b].onHand) * snap[b].avgCost, 0));
    const closingStock = R(preStockVal * volFactor);
    // الفائض = إيراد المسلَّم + التعديلات − صافي الشراء + المخزون المتبقي − المصروفات
    // رصيد افتتاحي مُرحَّل من موسم سابق: تكلفته محسوبة قبل كده فتُطرح هنا
    const openingStock = R(ledger.filter(r => r.Movement_Type === "OPENING_CARRYOVER").reduce((s, r) => s + Util.num(r.Qty_Change) * Util.num(r.Unit_Actual_Cost), 0));
    const surplus = R(deliveredRevenue + adjustments - netPurchases - openingStock + closingStock - totalExp);
    const volumeDiscount = R(sih.reduce((s, h) => s + Util.num(h.Volume_Discount_Amount), 0));
    const cashExpected = R(collected - refunds - supPaid - totalExp);

    const waiting = items.filter(i => !this.isCancelledItem_(i)).reduce((s, i) => s + Math.max(0, Util.num(i.Requested_Qty) - Math.max(Util.num(i.Allocated_Qty), Util.num(i.Delivered_Qty))), 0);
    const undelivered = items.filter(i => !this.isCancelledItem_(i)).reduce((s, i) => s + Math.max(0, Util.num(i.Allocated_Qty) - Util.num(i.Delivered_Qty)), 0);
    const openPO = DB_Engine.getAllRecords(S.PO_SNAPSHOT).filter(p => p.Line_Status === "Open").reduce((s, p) => s + Util.num(p.Outstanding_Qty), 0);
    const checklist = [
      { item: "لا توجد حجوزات منتظرة بلا تخصيص", ok: waiting === 0, value: waiting + " نسخة" },
      { item: "تم تسليم كل المخصص", ok: undelivered === 0, value: undelivered + " نسخة" },
      { item: "لا نواقص مفتوحة على المكتبة", ok: openPO === 0, value: openPO + " نسخة" },
      { item: "المخزن صفر (أُرجع المتبقي للمكتبة)", ok: stockQty === 0, value: stockQty + " نسخة بقيمة " + stockVal },
      { item: "رصيد المكتبة مُسوّى", ok: Math.abs(supBalance) < 0.01, value: supBalance + " ج.م" },
      { item: "لا مديونيات على الموظفين", ok: receivables === 0, value: receivables + " ج.م" },
      { item: "لا أرصدة دائنة للموظفين لم تُرد", ok: creditsDue === 0, value: creditsDue + " ج.م" }
    ];

    return {
      success: true,
      generatedAt: Util.now(),
      deficitBearer: st.DEFICIT_BEARER, cashHolder: st.CASH_ACCOUNT_HOLDER,
      pnl: { billedRevenue: revenue, deliveredRevenue: deliveredRevenue, adjustments: adjustments, netPurchases: netPurchases, closingStock: closingStock, openingStock: openingStock, volumeDiscount: volumeDiscount, cogs: cogs, expenses: totalExp, inventoryShrink: shrink, surplus: surplus, employeeSavings: savings,
        formula: "الفائض = إيراد المسلَّم + تعديلات الفواتير − صافي الشراء من المكتبة − الرصيد الافتتاحي + المخزون المتبقي بالتكلفة − المصروفات" },
      supplier: { purchasesNet: purchasesNet, voids: supVoids, damageClaims: claims, returns: supReturns, paid: supPaid, balance: supBalance },
      cash: { collected: collected, refunds: refunds, byMethod: byMethod, supplierPaid: supPaid, expenses: totalExp, expectedCashOnHand: cashExpected },
      receivables: { total: receivables, creditsDue: creditsDue, aging: aging },
      stock: { qty: stockQty, value: stockVal, lines: stockLines },
      reconciliation: {
        note: "النقدية المتوقعة لدى " + st.CASH_ACCOUNT_HOLDER + " = المحصل − المردود للموظفين − المدفوع للمكتبة − المصروفات. قارنها بالرصيد الفعلي للخزينة والمحفظة وإنستاباي.",
        expectedCashOnHand: cashExpected
      },
      checklist: checklist
    };
  }
};

// ============================================================================
// القسم 3: المهمة اليومية
// ============================================================================

function processScheduledOpening_() {
  DB_Engine.getAllRecords(SYSTEM_CONFIG.SHEETS.PHASES).forEach(p => {
    if (p.Start_DateTime && p.Carry_Opened !== p.Start_DateTime)
      OperationsEngine.processCarry_({userId:"SYSTEM",role:"System"},p);
  });
  return {success:true};
}

function dailyMaintenanceJob() {
  DB_Engine.executeWithLock(() => {
    const S = SYSTEM_CONFIG.SHEETS;
    DB_Engine.getAllRecords(S.PHASES).forEach(p => {
      if (p.Phase_Status === "Open" && !Util.bool(p.Manual_Override)) {
        const en = Util.parseDate(p.End_DateTime);
        if (en && new Date() > en) DB_Engine.updateRecordByPK(S.PHASES, "Phase_ID", p.Phase_ID, { Phase_Status: "Closed" });
      }
    });
    DB_Engine.getAllRecords(S.PHASES).forEach(p => OperationsEngine.processCarry_({userId:"SYSTEM",role:"System"},p));
    OperationsEngine.healPrices_();
    const phasesWithInv = {};
    DB_Engine.getAllRecords(S.EMP_INVOICES).forEach(i => phasesWithInv[Util.str(i.Phase_ID)] = 1);
    Object.keys(phasesWithInv).forEach(ph => OperationsEngine.syncEmployeeInvoicesForPhase_(ph));
  });
}
