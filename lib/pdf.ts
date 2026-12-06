import PDFDocument from "pdfkit";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildReceiptModel } from "./receipt-model";

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const EDGE = 4;
const INK = "#111111";
const MID_GRAY = "#8d8d8d";
const LIGHT_GRAY = "#d4d4d4";

function text(value: unknown) {
  return String(value ?? "");
}

function receiptMoney(value: unknown) {
  const amount = Number(value);
  return `$${(Number.isFinite(amount) ? amount : 0).toLocaleString("en-US", {
    useGrouping: false,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function discountMoney(value: unknown) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return "$0.00";
  return `(${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`;
}

function addLogo(doc: PDFKit.PDFDocument, logoData: unknown, x: number, y: number, width: number, height: number) {
  if (typeof logoData === "string" && logoData.startsWith("data:image/")) {
    try {
      const encoded = logoData.split(",", 2)[1];
      if (encoded) {
        doc.image(Buffer.from(encoded, "base64"), x, y, { fit: [width, height], align: "center", valign: "center" });
        return true;
      }
    } catch (error) {
      console.warn("Uploaded receipt logo could not be rendered in the PDF", error);
    }
  }
  try {
    doc.image(readFileSync(path.join(process.cwd(), "public", "metro-authorized-dealer.jpg")), x, y, {
      fit: [width, height],
      align: "center",
      valign: "center",
    });
    return true;
  } catch (error) {
    console.warn("Default receipt logo could not be rendered in the PDF", error);
    return false;
  }
}

function drawTableHeader(doc: PDFKit.PDFDocument, y: number) {
  const columns = [
    { label: "Item Number", x: 4, width: 94, align: "left" as const },
    { label: "Item Description", x: 98, width: 238, align: "left" as const },
    { label: "Qty", x: 336, width: 31, align: "right" as const },
    { label: "Price", x: 367, width: 46, align: "right" as const },
    { label: "Discount", x: 413, width: 55, align: "right" as const },
    { label: "S. Tax", x: 468, width: 45, align: "right" as const },
    { label: "PP Tax", x: 513, width: 43, align: "right" as const },
    { label: "Sub-Total", x: 556, width: 52, align: "right" as const },
  ];
  doc.rect(EDGE, y, PAGE_WIDTH - EDGE * 2, 16).fill(MID_GRAY);
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(7.7);
  columns.forEach((column) => doc.text(column.label, column.x + 2, y + 4, {
    width: column.width - 4,
    align: column.align,
    lineBreak: false,
  }));
  return y + 16;
}

function drawSummaryRow(
  doc: PDFKit.PDFDocument,
  label: string,
  value: string,
  y: number,
  options: { bold?: boolean; rule?: boolean } = {},
) {
  if (options.rule) doc.moveTo(479, y - 2).lineTo(585, y - 2).lineWidth(0.7).strokeColor(INK).stroke();
  doc.fillColor(INK).font(options.bold ? "Helvetica-Bold" : "Helvetica").fontSize(8);
  doc.text(label, 389, y, { width: 132, align: "right", lineBreak: false });
  doc.text(value, 525, y, { width: 59, align: "right", lineBreak: false });
}

function drawPaymentBox(doc: PDFKit.PDFDocument, receipt: ReturnType<typeof buildReceiptModel>, y: number) {
  const x = 385;
  const width = 207;
  const headerHeight = 20;
  const rowHeight = 15;
  const paymentHeight = 34;
  const height = headerHeight + rowHeight * 8 + paymentHeight;

  doc.rect(x, y, width, height).lineWidth(0.9).strokeColor(INK).stroke();
  doc.rect(x, y, width, headerHeight).fill(MID_GRAY);
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(8).text("Payment", x + 7, y + 6, { lineBreak: false });

  let rowY = y + headerHeight + 5;
  drawSummaryRow(doc, "TOTAL", receiptMoney(receipt.summary.total), rowY, { bold: true }); rowY += rowHeight;
  drawSummaryRow(doc, "TAX", receiptMoney(receipt.summary.salesTax), rowY, { bold: true }); rowY += rowHeight;
  drawSummaryRow(doc, "PP. TAX", receiptMoney(receipt.summary.purchasePriceTax), rowY, { bold: true }); rowY += rowHeight;
  drawSummaryRow(doc, "DISCOUNT", discountMoney(receipt.summary.discount), rowY, { bold: true }); rowY += rowHeight;
  drawSummaryRow(doc, "SUBTOTAL", receiptMoney(receipt.summary.subTotal), rowY, { bold: true }); rowY += rowHeight;
  drawSummaryRow(doc, "INVOICE TOTAL", receiptMoney(receipt.summary.invoiceTotal), rowY + 2, { bold: true, rule: true }); rowY += rowHeight + 4;
  drawSummaryRow(doc, "Amount Paid:", receiptMoney(receipt.summary.amountPaid), rowY); rowY += rowHeight;
  drawSummaryRow(doc, "CHANGE:", receiptMoney(receipt.summary.change), rowY, { bold: true });

  const paymentY = y + height - paymentHeight;
  doc.rect(x, paymentY, width, paymentHeight).fill(LIGHT_GRAY);
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(6.8);
  doc.text("Cash:", x + 6, paymentY + 6, { width: 27, lineBreak: false });
  doc.font("Helvetica").text(receiptMoney(receipt.payments.cash), x + 34, paymentY + 6, { width: 31, align: "right", lineBreak: false });
  doc.font("Helvetica-Bold").text("C.Card:", x + 72, paymentY + 6, { width: 32, lineBreak: false });
  doc.font("Helvetica").text(receiptMoney(receipt.payments.card), x + 104, paymentY + 6, { width: 31, align: "right", lineBreak: false });
  doc.font("Helvetica-Bold").text("Debit:", x + 142, paymentY + 6, { width: 27, lineBreak: false });
  doc.font("Helvetica").text(receiptMoney(receipt.payments.debit), x + 169, paymentY + 6, { width: 31, align: "right", lineBreak: false });
  doc.font("Helvetica-Bold").text("Check:", x + 6, paymentY + 19, { width: 29, lineBreak: false });
  doc.font("Helvetica").text(receiptMoney(receipt.payments.check), x + 34, paymentY + 19, { width: 31, align: "right", lineBreak: false });
  doc.font("Helvetica-Bold").text("Finance:", x + 72, paymentY + 19, { width: 36, lineBreak: false });
  doc.font("Helvetica").text(receiptMoney(receipt.payments.finance), x + 104, paymentY + 19, { width: 31, align: "right", lineBreak: false });
  doc.font("Helvetica-Bold").text("Other:", x + 142, paymentY + 19, { width: 27, lineBreak: false });
  doc.font("Helvetica").text(receiptMoney(receipt.payments.other), x + 169, paymentY + 19, { width: 31, align: "right", lineBreak: false });

  return y + height;
}

function drawTerms(doc: PDFKit.PDFDocument, terms: string, y: number) {
  if (!terms) return;
  const width = 365;
  const maxHeight = PAGE_HEIGHT - y - 27;
  let fontSize = 7;
  let lineGap = 1.2;
  doc.font("Helvetica");
  while (fontSize > 5.2) {
    doc.fontSize(fontSize);
    if (doc.heightOfString(terms, { width, lineGap }) <= maxHeight) break;
    fontSize -= 0.2;
    lineGap = Math.max(0.5, lineGap - 0.08);
  }
  doc.fillColor(INK).fontSize(fontSize).text(terms, 5, y, { width, height: maxHeight, lineGap });
}

export async function renderInvoicePdf(invoice: any) {
  const receipt = buildReceiptModel(invoice);
  const doc = new PDFDocument({
    size: "LETTER",
    margin: 0,
    compress: true,
    info: { Title: text(invoice.invoice_number), Author: receipt.store.companyName },
  });
  const chunks: Buffer[] = [];
  const completed = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  doc.fillColor(INK).font("Helvetica-Bold").fontSize(10).text(receipt.store.name, 6, 7, { width: 185, lineBreak: false });
  doc.font("Helvetica").fontSize(8.8);
  [receipt.store.street, receipt.store.cityLine, receipt.store.phone].filter(Boolean).forEach((line, index) => {
    doc.text(line, 6, 24 + index * 14, { width: 190, lineBreak: false });
  });

  const hasLogo = addLogo(doc, receipt.store.logoData, 205, 4, 190, 55);
  if (!hasLogo) {
    doc.fillColor(INK).font("Helvetica-Bold").fontSize(20).text(receipt.store.companyName, 195, 18, { width: 210, align: "center" });
  }

  doc.fillColor(INK).font("Helvetica-Bold").fontSize(9).text("CUSTOMER INFORMATION", 6, 78, { width: 220, lineBreak: false });
  let customerY = 94;
  doc.font("Helvetica").fontSize(8.2);
  [receipt.customer.name, receipt.customer.companyName, ...receipt.customer.addressLines, receipt.customer.phone]
    .filter(Boolean)
    .forEach((line) => { doc.text(line, 6, customerY, { width: 225, lineBreak: false }); customerY += 11; });

  doc.font("Helvetica").fontSize(16).text(`*${receipt.invoice.number}*`, 383, 77, { width: 110, align: "center", lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(8).text("Date:", 205, 108, { width: 35, align: "right", lineBreak: false });
  doc.font("Helvetica").text(receipt.invoice.date, 244, 108, { width: 75, lineBreak: false });
  doc.font("Helvetica-Bold").text("Invoice:", 350, 108, { width: 48, align: "right", lineBreak: false });
  doc.font("Helvetica").text(receipt.invoice.number, 402, 108, { width: 70, lineBreak: false });

  let y = drawTableHeader(doc, 142);
  receipt.lines.forEach((line) => {
    const description = [line.name, line.description].filter(Boolean).join("\n");
    doc.font("Helvetica").fontSize(7.6);
    const rowHeight = Math.max(22, Math.min(38, doc.heightOfString(description, { width: 232, lineGap: 1 }) + 8));
    doc.fillColor(INK).font("Helvetica").fontSize(7.6);
    doc.text(line.itemNumber, 6, y + 5, { width: 89, lineBreak: false });
    doc.text(line.name, 100, y + 5, { width: 234, lineBreak: false });
    if (line.description) doc.fontSize(6.8).text(line.description, 100, y + 16, { width: 234, height: rowHeight - 17, lineGap: 0.5 });
    doc.fontSize(7.6);
    doc.text(String(line.qty), 338, y + 5, { width: 27, align: "right", lineBreak: false });
    doc.text(receiptMoney(line.price), 369, y + 5, { width: 42, align: "right", lineBreak: false });
    doc.text(line.discount > 0 ? `-${receiptMoney(line.discount)}` : "", 415, y + 5, { width: 51, align: "right", lineBreak: false });
    doc.text(receiptMoney(line.salesTax), 470, y + 5, { width: 41, align: "right", lineBreak: false });
    doc.text(receiptMoney(line.purchasePriceTax), 515, y + 5, { width: 39, align: "right", lineBreak: false });
    doc.text(receiptMoney(line.subTotal), 558, y + 5, { width: 48, align: "right", lineBreak: false });
    y += rowHeight;
  });

  const lowerY = Math.max(438, Math.min(490, y + 28));
  drawTerms(doc, receipt.terms, lowerY);
  const paymentBottom = drawPaymentBox(doc, receipt, lowerY + 16);

  try {
    doc.image(readFileSync(path.join(process.cwd(), "public", "metro-flex-qr.jpg")), 385, paymentBottom + 13, { fit: [84, 84] });
    doc.fillColor(INK).font("Helvetica-Bold").fontSize(8)
      .text("Learn more about Metro Flex.", 474, paymentBottom + 24, { width: 112 });
  } catch (error) {
    console.warn("Receipt QR code could not be rendered in the PDF", error);
  }
  if (invoice.company_snapshot?.website) {
    doc.fillColor(INK).font("Helvetica").fontSize(7)
      .text(text(invoice.company_snapshot.website), 474, paymentBottom + 42, { width: 112 });
  }

  const printed = new Date().toLocaleString("en-US", { hour12: true });
  doc.fillColor(INK).font("Helvetica-Oblique").fontSize(6.5).text(`Printed On: ${printed}`, 20, 776, { width: 220, lineBreak: false });
  doc.text("Page 1 of 1", 520, 776, { width: 70, align: "right", lineBreak: false });

  doc.end();
  return completed;
}
