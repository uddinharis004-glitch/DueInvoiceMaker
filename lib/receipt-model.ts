type ReceiptInvoice = Record<string, any>;

function number(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function money(value: unknown) {
  return Math.round((number(value) + Number.EPSILON) * 100) / 100;
}

function text(value: unknown) {
  return String(value ?? "").trim();
}

function cityLine(value: Record<string, any>) {
  const city = text(value.city);
  const stateAndZip = [text(value.state), text(value.zip)].filter(Boolean).join(" ");
  return [city, stateAndZip].filter(Boolean).join(", ");
}

function receiptDate(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${month}/${day}/${value.getUTCFullYear()}`;
  }
  const raw = text(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (match) return `${match[2]}/${match[3]}/${match[1]}`;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
  }).format(date);
}

function lineTax(line: Record<string, any>) {
  if (line.taxAmount != null) return money(line.taxAmount);
  if (line.net != null && line.amount != null) return money(Math.max(0, number(line.amount) - number(line.net)));
  return 0;
}

function lineAmount(line: Record<string, any>) {
  if (line.net != null) return money(number(line.net) + lineTax(line));
  return money(line.amount);
}

export function buildReceiptModel(invoice: ReceiptInvoice) {
  const company = invoice.company_snapshot ?? {};
  const address = invoice.address_snapshot ?? {};
  const customer = invoice.customer_snapshot ?? {};
  const amountPaid = money(invoice.payment_made);
  const invoiceTotal = money(invoice.total);

  return {
    store: {
      name: text(address.name) || text(company.name),
      companyName: text(company.name),
      street: text(address.street),
      cityLine: cityLine(address),
      phone: text(address.phone) || text(company.phone),
      brandLogoPath: "/metro-authorized-dealer.jpg",
    },
    invoice: {
      number: text(invoice.invoice_number),
      date: receiptDate(invoice.invoice_date),
      employeeId: text(invoice.employee_id),
    },
    customer: {
      name: text(customer.name),
      companyName: text(customer.company_name),
      phone: text(customer.phone),
      email: text(customer.email),
      addressLines: [text(customer.street), cityLine(customer)].filter(Boolean),
    },
    lines: (Array.isArray(invoice.items) ? invoice.items : []).map((line: Record<string, any>) => ({
      itemNumber: text(line.itemNumber ?? line.sku),
      name: text(line.name),
      description: text(line.description),
      qty: number(line.qty),
      price: money(line.rate),
      discount: money(line.discountAmount),
      salesTax: lineTax(line),
      purchasePriceTax: 0,
      subTotal: lineAmount(line),
    })),
    summary: {
      total: money(invoice.subtotal),
      salesTax: money(invoice.tax),
      purchasePriceTax: 0,
      discount: money(invoice.discount),
      subTotal: invoiceTotal,
      invoiceTotal,
      amountPaid,
      change: money(Math.max(0, amountPaid - invoiceTotal)),
      balanceDue: money(invoice.balance_due),
    },
    payments: {
      cash: money(invoice.cash_paid),
      card: money(invoice.card_paid),
      debit: 0,
      check: 0,
      finance: 0,
      other: 0,
    },
    terms: text(invoice.terms),
  };
}
