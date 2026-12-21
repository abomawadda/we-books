/* ============================================================================
   تصدير كتالوج الكتب إلى ملف Microsoft Excel أصلي (.xlsx) احترافي — بدون مكتبات خارجية
   - شيت 1: كتالوج الكتب (RTL + ترويسة تنفيذية + تجميد صف العناوين + فلترة تلقائية + معادلات حية)
   - شيت 2: ملخص حسب الناشر (نسبة الخصم + إجمالي الكتب + المسعّر + المتبقي + نسبة الإنجاز)
   ============================================================================ */
(function (root) {
  "use strict";

  const PUBS_18 = ["الامتحان", "المعاصر", "الأضواء", "سلاح التلميذ", "بيت باي بيت"];

  function xmlEsc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function colLetter(n) {
    let s = "";
    while (n > 0) {
      const m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  // ---------- Pure JS ZIP (STORE + CRC32) for native .xlsx ----------
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function buildZip(entries) {
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;
    const now = new Date();
    const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

    for (const e of entries) {
      const nameBytes = enc.encode(e.name);
      const dataBytes = typeof e.data === "string" ? enc.encode(e.data) : e.data;
      const crc = crc32(dataBytes);
      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8
      lv.setUint16(8, 0, true); // STORE
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);
      parts.push(lh, dataBytes);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      central.push(ch);

      offset += lh.length + dataBytes.length;
    }

    const cSize = central.reduce((s, b) => s + b.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const total = offset + cSize + eocd.length;
    const out = new Uint8Array(total);
    let pos = 0;
    for (const p of parts) { out.set(p, pos); pos += p.length; }
    for (const c of central) { out.set(c, pos); pos += c.length; }
    out.set(eocd, pos);
    return out;
  }

  // ---------- Cell builders ----------
  function cStr(ref, val, style) {
    return `<c r="${ref}" t="inlineStr" s="${style}"><is><t>${xmlEsc(val)}</t></is></c>`;
  }
  function cNum(ref, val, style) {
    if (val === "" || val === null || val === undefined || isNaN(Number(val))) return `<c r="${ref}" s="${style}"/>`;
    return `<c r="${ref}" s="${style}"><v>${Number(val)}</v></c>`;
  }
  function cFormula(ref, formula, cachedVal, style, isStr) {
    const tAttr = isStr ? ' t="str"' : "";
    const vTag = (cachedVal !== "" && cachedVal !== null && cachedVal !== undefined)
      ? `<v>${isStr ? xmlEsc(cachedVal) : cachedVal}</v>` : "";
    return `<c r="${ref}"${tAttr} s="${style}"><f>${xmlEsc(formula)}</f>${vTag}</c>`;
  }

  // ---------- Styles XML ----------
  /* Style index map:
     0: Default
     1: Title Banner (Navy #1E293B, White Bold 14pt, center)
     2: Subtitle Bar (Soft Gold #FEF3C7, Navy Bold 10pt, right)
     3: Table Header (Royal Purple #4C1D95, White Bold 11pt, center)
     4: Text Cell White (right)
     5: Text Cell Zebra #F8FAFC (right)
     6: Center Cell White (code / index / grade)
     7: Center Cell Zebra
     8: Status Available (Soft Green #DCFCE7, Dark Green Bold, center)
     9: Status Pricing (Soft Amber #FEF3C7, Dark Amber Bold, center)
    10: Status Other (Soft Slate #E2E8F0, Slate Bold, center)
    11: Editable Input Cover_Price (Soft Blue #EFF6FF, Navy Bold, #,##0.00, center)
    12: Discount Pct (0"%", center, White)
    13: Discount Pct Zebra (0"%", center, Zebra)
    14: Cost Currency (#,##0.00, center, White)
    15: Cost Currency Zebra (#,##0.00, center, Zebra)
    16: Emp Selling Price (#,##0, Royal Purple Bold, Soft Purple #F5F3FF, center)
    17: Margin Currency (#,##0.00, Emerald Bold, White, center)
    18: Margin Currency Zebra (#,##0.00, Emerald Bold, Zebra, center)
    19: Total Row Label (Navy #1E293B, White Bold 11pt, center)
    20: Total Row Currency (Navy #1E293B, Gold Bold 11pt, #,##0.00, center)
    21: Total Row Integer (Navy #1E293B, Gold Bold 11pt, #,##0, center)
    22: Completion Pct (0.0%, Bold, center, White)
    23: Completion Pct Zebra (0.0%, Bold, center, Zebra)
    24: Total Row Pct (Navy #1E293B, Gold Bold 11pt, 0.0%, center)
  */
  function stylesXml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="4">
    <numFmt numFmtId="164" formatCode="#,##0.00"/>
    <numFmt numFmtId="165" formatCode="#,##0"/>
    <numFmt numFmtId="166" formatCode="0&quot;%&quot;"/>
    <numFmt numFmtId="167" formatCode="0.0%"/>
  </numFmts>
  <fonts count="10">
    <font><sz val="10.5"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF1E293B"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF166534"/><name val="Calibri"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF92400E"/><name val="Calibri"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF475569"/><name val="Calibri"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF1D4ED8"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF4C1D95"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFDE68A"/><name val="Calibri"/></font>
  </fonts>
  <fills count="10">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF4C1D95"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF5F3FF"/></patternFill></fill>
  </fills>
  <borders count="4">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FF93C5FD"/></left>
      <right style="thin"><color rgb="FF93C5FD"/></right>
      <top style="thin"><color rgb="FF93C5FD"/></top>
      <bottom style="thin"><color rgb="FF93C5FD"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FF334155"/></left>
      <right style="thin"><color rgb="FF334155"/></right>
      <top style="medium"><color rgb="FF4C1D95"/></top>
      <bottom style="medium"><color rgb="FF1E293B"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="25">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="4" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="5" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
    <xf numFmtId="0" fontId="6" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
    <xf numFmtId="164" fontId="7" fillId="8" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="165" fontId="8" fillId="9" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>
    <xf numFmtId="164" fontId="9" fillId="2" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="165" fontId="9" fillId="2" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="167" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="167" fontId="4" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="167" fontId="9" fillId="2" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
  }

  function statusLabel(st) {
    if (st === "Available") return "متاح";
    if (st === "Pricing") return "جاري التسعير";
    if (st === "Not_Yet_Printed") return "لم يُطبع بعد";
    if (st === "Unavailable" || st === "Discontinued") return "غير متاح";
    return st || "جاري التسعير";
  }

  function pubRuleDisc(pub) {
    const p = String(pub || "").trim();
    return PUBS_18.indexOf(p) !== -1 ? 18 : 20;
  }

  /** بناء بايتات ملف .xlsx حقيقي لكتالوج الكتب */
  function buildBooksXlsxBytes(books, opts) {
    opts = opts || {};
    const _u = Number(opts.empDiscountPct);
    const empDiscPct = opts.empDiscountPct !== undefined && opts.empDiscountPct !== null && opts.empDiscountPct !== "" && Number.isFinite(_u) ? _u : 16; // R04: صفر قيمة صحيحة
    const phaseName = opts.phaseName || "";
    const today = new Date().toISOString().slice(0, 10);
    const total = books.length;
    const availCnt = books.filter(b => b.Book_Status === "Available" && Number(b.Cover_Price) > 0).length;
    const pricingCnt = books.filter(b => b.Book_Status === "Pricing" || !(Number(b.Cover_Price) > 0)).length;

    // ---------- Sheet 1: كتالوج الكتب ----------
    const cols1 = [6, 12, 30, 18, 13, 16, 16, 18, 13, 14, 14, 14, 14, 14, 14, 14, 11];
    const headers1 = [
      "م", "الكود", "اسم الكتاب", "المرحلة", "الصف", "المادة", "الناشر", "نوع المدرسة",
      "الجزء", "الحالة", "سعر الغلاف", "خصم المكتبة %", "تكلفة المكتبة", "خصم الموظف %",
      "سعر الموظف", "هامش النقابة", "كود المورّد"
    ];

    const rows1 = [];
    rows1.push(`<row r="1" ht="30" customHeight="1">${cStr("A1", "منصة حجز الكتب المخفضة — النقابة العامة بالدقهلية | كتالوج الكتب والأسعار", 1)}</row>`);
    const subTxt = `تاريخ التصدير: ${today}${phaseName ? "  ·  " + phaseName : ""}  ·  إجمالي: ${total} كتاب (مسعّر: ${availCnt} · جاري التسعير: ${pricingCnt})  ·  قاعدة الخصم: 18% (الامتحان / المعاصر / الأضواء / سلاح التلميذ / بيت باي بيت) و 20% للباقي  ·  خصم الموظف: ${empDiscPct}%`;
    rows1.push(`<row r="2" ht="22" customHeight="1">${cStr("A2", subTxt, 2)}</row>`);
    rows1.push(`<row r="3" ht="8" customHeight="1"/>`);
    rows1.push(`<row r="4" ht="28" customHeight="1">${headers1.map((h, i) => cStr(colLetter(i + 1) + "4", h, 3)).join("")}</row>`);

    books.forEach((b, idx) => {
      const r = idx + 5;
      const z = idx % 2 === 1;
      const sTxt = z ? 5 : 4;
      const sCtr = z ? 7 : 6;
      const sPct = z ? 13 : 12;
      const sCost = z ? 15 : 14;
      const sMrg = z ? 18 : 17;
      const st = b.Book_Status || "Pricing";
      const sSt = st === "Available" ? 8 : st === "Pricing" ? 9 : 10;

      const cover = Number(b.Cover_Price) > 0 ? Number(b.Cover_Price) : "";
      const ruleDisc = pubRuleDisc(b.Publisher);
      const discVal = Number(b.Supplier_Discount_Pct) > 0 ? Number(b.Supplier_Discount_Pct) : ruleDisc;
      const costCached = cover ? Math.round(cover * (1 - discVal / 100) * 100) / 100 : "";
      // R04: خصم الموظف للكتاب نفسه إن وُجد (حتى لو صفر)، والسعر المحفوظ المعتمد أولى من الحساب
      const bDisc = b.Emp_Discount_Pct !== undefined && b.Emp_Discount_Pct !== null && b.Emp_Discount_Pct !== "" && Number.isFinite(Number(b.Emp_Discount_Pct)) ? Number(b.Emp_Discount_Pct) : empDiscPct;
      const storedEmp = Number(b.Emp_Selling_Price) > 0 ? Number(b.Emp_Selling_Price) : 0;
      const storedDisc = Number(b.Supplier_Discount_Pct) > 0;
      const empCached = storedEmp || (cover ? Math.ceil(cover * (1 - bDisc / 100)) : "");
      const mrgCached = cover ? Math.round((empCached - costCached) * 100) / 100 : "";

      const discFormula = `IF(OR(G${r}="الامتحان",G${r}="المعاصر",G${r}="الأضواء",G${r}="سلاح التلميذ",G${r}="بيت باي بيت"),18,20)`;
      const costFormula = `IF(ISNUMBER(K${r}),ROUND(K${r}*(1-L${r}/100),2),"")`;
      const empFormula = `IF(ISNUMBER(K${r}),ROUNDUP(K${r}*(1-N${r}/100),0),"")`;
      const mrgFormula = `IF(ISNUMBER(K${r}),ROUND(O${r}-M${r},2),"")`;

      rows1.push(`<row r="${r}" ht="21" customHeight="1">` +
        cNum("A" + r, idx + 1, sCtr) +
        cStr("B" + r, b.Book_ID || "", sCtr) +
        cStr("C" + r, b.Book_Name || "", sTxt) +
        cStr("D" + r, b.Stage || "", sCtr) +
        cStr("E" + r, b.Grade || "", sCtr) +
        cStr("F" + r, b.Subject || "", sCtr) +
        cStr("G" + r, b.Publisher || "", sCtr) +
        cStr("H" + r, b.School_Types || "", sCtr) +
        cStr("I" + r, b.Book_Part || "", sCtr) +
        cStr("J" + r, statusLabel(st), sSt) +
        cNum("K" + r, cover, 11) +
        (storedDisc ? cNum("L" + r, discVal, sPct) : cFormula("L" + r, discFormula, discVal, sPct, false)) +
        cFormula("M" + r, costFormula, costCached, sCost, false) +
        cNum("N" + r, bDisc, sPct) +
        (storedEmp ? cNum("O" + r, storedEmp, 16) : cFormula("O" + r, empFormula, empCached, 16, false)) +
        cFormula("P" + r, mrgFormula, mrgCached, sMrg, false) +
        cStr("Q" + r, b.Supplier_ID || "", sCtr) +
        `</row>`);
    });

    const lastRow1 = Math.max(5, books.length + 4);
    const totRow1 = lastRow1 + 1;
    const avgCover = availCnt ? Math.round(books.filter(b => Number(b.Cover_Price) > 0).reduce((s, b) => s + Number(b.Cover_Price), 0) / availCnt * 100) / 100 : "";
    rows1.push(`<row r="${totRow1}" ht="26" customHeight="1">` +
      cStr("A" + totRow1, "", 19) +
      cStr("B" + totRow1, "الإجمالي / المتوسط", 19) +
      cFormula("C" + totRow1, `SUBTOTAL(3,B5:B${lastRow1})&" كتاب"`, `${total} كتاب`, 19, true) +
      cStr("D" + totRow1, "", 19) + cStr("E" + totRow1, "", 19) + cStr("F" + totRow1, "", 19) +
      cStr("G" + totRow1, "", 19) + cStr("H" + totRow1, "", 19) + cStr("I" + totRow1, "", 19) +
      cStr("J" + totRow1, `متاح: ${availCnt}`, 19) +
      cFormula("K" + totRow1, `IFERROR(ROUND(SUBTOTAL(101,K5:K${lastRow1}),2),"")`, avgCover, 20, false) +
      cStr("L" + totRow1, "", 19) +
      cFormula("M" + totRow1, `IFERROR(ROUND(SUBTOTAL(101,M5:M${lastRow1}),2),"")`, "", 20, false) +
      cStr("N" + totRow1, "", 19) +
      cFormula("O" + totRow1, `IFERROR(ROUND(SUBTOTAL(101,O5:O${lastRow1}),2),"")`, "", 20, false) +
      cFormula("P" + totRow1, `IFERROR(ROUND(SUBTOTAL(101,P5:P${lastRow1}),2),"")`, "", 20, false) +
      cStr("Q" + totRow1, "", 19) +
      `</row>`);

    const sheet1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <sheetViews><sheetView rightToLeft="1" tabSelected="1" workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${cols1.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>
  <sheetData>${rows1.join("")}</sheetData>
  <autoFilter ref="A4:Q${lastRow1}"/>
  <mergeCells count="2"><mergeCell ref="A1:Q1"/><mergeCell ref="A2:Q2"/></mergeCells>
  <pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
  <pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;

    // ---------- Sheet 2: ملخص حسب الناشر ----------
    const pubMap = {};
    books.forEach(b => {
      const p = String(b.Publisher || "غير محدد").trim() || "غير محدد";
      if (!pubMap[p]) pubMap[p] = { pub: p, disc: pubRuleDisc(p), total: 0, avail: 0, pricing: 0 };
      pubMap[p].total++;
      if (b.Book_Status === "Available" && Number(b.Cover_Price) > 0) pubMap[p].avail++;
      else pubMap[p].pricing++;
    });
    const pubs = Object.values(pubMap).sort((a, b) => b.total - a.total);
    const cols2 = [6, 24, 16, 15, 16, 16, 16];
    const headers2 = ["م", "الناشر", "خصم المكتبة %", "إجمالي الكتب", "المسعّر (متاح)", "جاري التسعير", "نسبة الإنجاز"];
    const rows2 = [];
    rows2.push(`<row r="1" ht="28" customHeight="1">${cStr("A1", "ملخص تسعير الكتالوج حسب دار النشر", 1)}</row>`);
    rows2.push(`<row r="2" ht="22" customHeight="1">${cStr("A2", `تاريخ التقرير: ${today}  ·  عدد دور النشر: ${pubs.length}  ·  إجمالي الكتب: ${total}`, 2)}</row>`);
    rows2.push(`<row r="3" ht="8" customHeight="1"/>`);
    rows2.push(`<row r="4" ht="26" customHeight="1">${headers2.map((h, i) => cStr(colLetter(i + 1) + "4", h, 3)).join("")}</row>`);

    pubs.forEach((p, idx) => {
      const r = idx + 5;
      const z = idx % 2 === 1;
      const sCtr = z ? 7 : 6;
      const sTxt = z ? 5 : 4;
      const sPct = z ? 13 : 12;
      const sComp = z ? 23 : 22;
      const ratio = p.total ? p.avail / p.total : 0;
      rows2.push(`<row r="${r}" ht="21" customHeight="1">` +
        cNum("A" + r, idx + 1, sCtr) +
        cStr("B" + r, p.pub, sTxt) +
        cNum("C" + r, p.disc, sPct) +
        cNum("D" + r, p.total, sCtr) +
        cNum("E" + r, p.avail, p.avail ? 8 : sCtr) +
        cNum("F" + r, p.pricing, p.pricing ? 9 : sCtr) +
        cFormula("G" + r, `IF(D${r}>0,E${r}/D${r},0)`, ratio, sComp, false) +
        `</row>`);
    });

    const lastRow2 = Math.max(5, pubs.length + 4);
    const totRow2 = lastRow2 + 1;
    rows2.push(`<row r="${totRow2}" ht="26" customHeight="1">` +
      cStr("A" + totRow2, "", 19) +
      cStr("B" + totRow2, "الإجمالي العام", 19) +
      cStr("C" + totRow2, "18% / 20%", 19) +
      cFormula("D" + totRow2, `SUM(D5:D${lastRow2})`, total, 21, false) +
      cFormula("E" + totRow2, `SUM(E5:E${lastRow2})`, availCnt, 21, false) +
      cFormula("F" + totRow2, `SUM(F5:F${lastRow2})`, pricingCnt, 21, false) +
      cFormula("G" + totRow2, `IF(D${totRow2}>0,E${totRow2}/D${totRow2},0)`, total ? availCnt / total : 0, 24, false) +
      `</row>`);

    const sheet2Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${cols2.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>
  <sheetData>${rows2.join("")}</sheetData>
  <autoFilter ref="A4:G${lastRow2}"/>
  <mergeCells count="2"><mergeCell ref="A1:G1"/><mergeCell ref="A2:G2"/></mergeCells>
  <pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
  <pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

    const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <workbookPr defaultThemeVersion="166925"/>
  <sheets>
    <sheet name="كتالوج الكتب" sheetId="1" r:id="rId1"/>
    <sheet name="ملخص حسب الناشر" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;

    const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    return buildZip([
      { name: "[Content_Types].xml", data: contentTypes },
      { name: "_rels/.rels", data: rootRels },
      { name: "xl/workbook.xml", data: workbook },
      { name: "xl/_rels/workbook.xml.rels", data: wbRels },
      { name: "xl/styles.xml", data: stylesXml() },
      { name: "xl/worksheets/sheet1.xml", data: sheet1Xml },
      { name: "xl/worksheets/sheet2.xml", data: sheet2Xml }
    ]);
  }

  function exportBooksXlsx(filename, books, opts) {
    if (!books || !books.length) {
      if (typeof root.toast === "function") root.toast("لا توجد كتب للتصدير", "warning");
      return;
    }
    const bytes = buildBooksXlsxBytes(books, opts);
    const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${filename}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    if (typeof root.toast === "function") root.toast(`تم تصدير شيت الكتب الاحترافي (${books.length} كتاب · ورقتان) بنجاح 📊`, "success");
  }

  root.buildBooksXlsxBytes = buildBooksXlsxBytes;
  root.exportBooksXlsx = exportBooksXlsx;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { buildBooksXlsxBytes, exportBooksXlsx };
  }
})(typeof window !== "undefined" ? window : globalThis);
