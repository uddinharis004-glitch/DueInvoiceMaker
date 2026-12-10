import assert from "node:assert/strict";
import test from "node:test";

import { buildReceiptModel } from "../lib/receipt-model.ts";

test("maps invoice data into the Metro-style receipt structure", () => {
  const receipt = buildReceiptModel({
    invoice_number: "92443",
    invoice_date: "2026-12-04",
    company_snapshot: { name: "Metro by T-Mobile", phone: "708-265-5494" },
    address_snapshot: {
      name: "LINCOLN",
      street: "521 W Lincoln Hwy",
      city: "Chicago Heights",
      state: "IL",
      zip: "60411",
      phone: "708-265-5494",
    },
    customer_snapshot: {
      name: "LIAM NASH",
      street: "7745 TRIPP AVE",
      city: "SKOKIE",
      state: "IL",
      zip: "60076",
    },
    items: [
      {
        sku: "610214687005",
        name: "MOT XT25171 G STYLUS 5G 128G BLU KIT",
        description: "New Activation",
        qty: 1,
        rate: 259.99,
        discountAmount: 259.99,
        net: 0,
        taxAmount: 0,
        amount: 0,
      },
      {
        sku: "ACTFEE",
        name: "ACTIVATION PAYMENT",
        description: "",
        qty: 1,
        rate: 174,
        discountAmount: 0,
        net: 174,
        taxAmount: 0,
        amount: 174,
      },
    ],
    subtotal: 433.99,
    discount: 259.99,
    tax: 0,
    total: 174,
    cash_paid: 174,
    card_paid: 0,
    payment_made: 174,
    balance_due: 0,
    terms: "Return policy text",
  });

  assert.equal(receipt.store.name, "LINCOLN");
  assert.equal(receipt.store.cityLine, "Chicago Heights, IL 60411");
  assert.equal(receipt.invoice.date, "12/04/2026");
  assert.equal(receipt.invoice.number, "92443");
  assert.deepEqual(receipt.customer.addressLines, ["7745 TRIPP AVE", "SKOKIE, IL 60076"]);
  assert.equal(receipt.lines[0]?.itemNumber, "610214687005");
  assert.equal(receipt.lines[0]?.salesTax, 0);
  assert.equal(receipt.lines[0]?.purchasePriceTax, 0);
  assert.equal(receipt.lines[1]?.subTotal, 174);
  assert.equal(receipt.summary.total, 433.99);
  assert.equal(receipt.summary.discount, 259.99);
  assert.equal(receipt.summary.subTotal, 174);
  assert.equal(receipt.summary.invoiceTotal, 174);
  assert.equal(receipt.summary.amountPaid, 174);
  assert.equal(receipt.summary.change, 0);
  assert.equal(receipt.payments.cash, 174);
  assert.equal(receipt.payments.card, 0);
  assert.equal(receipt.terms, "Return policy text");
});

test("keeps a database date on its calendar day across time zones", () => {
  const receipt = buildReceiptModel({
    invoice_number: "92443",
    invoice_date: new Date("2026-12-04T00:00:00.000Z"),
    items: [],
  });

  assert.equal(receipt.invoice.date, "12/04/2026");
});

test("includes an optional employee ID in receipt metadata", () => {
  const receipt = buildReceiptModel({
    invoice_number: "92443",
    invoice_date: "2026-12-04",
    employee_id: "  EVV72443  ",
    items: [],
  });

  assert.equal(receipt.invoice.employeeId, "EVV72443");
});

test("uses a manually entered item number instead of the catalog SKU", () => {
  const receipt = buildReceiptModel({
    items: [{
      sku: "CATALOG-001",
      itemNumber: "MANUAL-92443",
      name: "Activation",
      qty: 1,
      rate: 50,
      amount: 50,
    }],
  });

  assert.equal(receipt.lines[0]?.itemNumber, "MANUAL-92443");
});

test("always uses the complete authorized-dealer brand on receipts", () => {
  const receipt = buildReceiptModel({
    company_snapshot: {
      name: "Metro by T-Mobile",
      logo_data: "data:image/png;base64,uploaded-logo-without-dealer-text",
    },
    items: [],
  });

  assert.equal(receipt.store.brandLogoPath, "/metro-authorized-dealer.jpg");
  assert.equal("logoData" in receipt.store, false);
});
