import { buildReceiptModel } from "@/lib/receipt-model";
import { money } from "@/lib/utils";

function discountMoney(value: number) {
  return value > 0 ? `(${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})` : "$0.00";
}

export default function InvoicePreview(props:any){
  const {
    company,
    address,
    customer,
    invoiceNumber,
    invoiceDate,
    employeeId,
    terms,
    lines,
    subtotal,
    discount,
    tax,
    total,
    cashPaid=0,
    cardPaid=0,
    paymentMade,
    balanceDue,
  }=props;
  const receipt=buildReceiptModel({
    invoice_number:invoiceNumber,
    invoice_date:invoiceDate,
    employee_id:employeeId,
    company_snapshot:company??{},
    address_snapshot:address??{},
    customer_snapshot:customer??{},
    items:lines,
    subtotal,
    discount,
    tax,
    total,
    cash_paid:cashPaid,
    card_paid:cardPaid,
    payment_made:paymentMade,
    balance_due:balanceDue,
    terms,
  });

  return <div className="invoice-page receipt-page">
    <h1 className="sr-only">Receipt {receipt.invoice.number}</h1>
    <header className="receipt-header">
      <div className="receipt-store">
        <strong>{receipt.store.name}</strong>
        {receipt.store.street&&<span>{receipt.store.street}</span>}
        {receipt.store.cityLine&&<span>{receipt.store.cityLine}</span>}
        {receipt.store.phone&&<span>{receipt.store.phone}</span>}
      </div>
      <div className="receipt-brand">
        <img className="receipt-logo" src={receipt.store.brandLogoPath} alt="Metro by T-Mobile Authorized Dealer"/>
      </div>
    </header>

    <section className="receipt-customer-meta">
      <div className="receipt-customer">
        <h2>CUSTOMER INFORMATION</h2>
        {receipt.customer.name&&<span>{receipt.customer.name}</span>}
        {receipt.customer.companyName&&<span>{receipt.customer.companyName}</span>}
        {receipt.customer.addressLines.map((line)=><span key={line}>{line}</span>)}
        {receipt.customer.phone&&<span>{receipt.customer.phone}</span>}
      </div>
      <div className="receipt-meta">
        <div className="receipt-number">*{receipt.invoice.number}*</div>
        <div className="receipt-meta-details">
          <div className="receipt-meta-stack">
            <div><strong>Date:</strong><span>{receipt.invoice.date}</span></div>
            {receipt.invoice.employeeId&&<div><strong>Emp ID:</strong><span>{receipt.invoice.employeeId}</span></div>}
          </div>
          <div className="receipt-meta-line"><strong>Invoice:</strong><span>{receipt.invoice.number}</span></div>
        </div>
      </div>
    </section>

    <table className="receipt-table">
      <thead><tr>
        <th>Item Number</th>
        <th>Item Description</th>
        <th className="num">Qty</th>
        <th className="num">Price</th>
        <th className="num">Discount</th>
        <th className="num">S. Tax</th>
        <th className="num">PP Tax</th>
        <th className="num">Sub-Total</th>
      </tr></thead>
      <tbody>{receipt.lines.map((line,index)=><tr key={`${line.itemNumber}-${index}`}>
        <td>{line.itemNumber}</td>
        <td><div>{line.name}</div>{line.description&&<div className="receipt-item-detail">{line.description}</div>}</td>
        <td className="num">{line.qty}</td>
        <td className="num">{money(line.price)}</td>
        <td className="num">{line.discount>0?`-${money(line.discount)}`:""}</td>
        <td className="num">{money(line.salesTax)}</td>
        <td className="num">{money(line.purchasePriceTax)}</td>
        <td className="num">{money(line.subTotal)}</td>
      </tr>)}</tbody>
    </table>

    <section className="receipt-lower">
      <div className="receipt-terms">{receipt.terms}</div>
      <div>
        <div className="receipt-payment-box">
          <h2>Payment</h2>
          <div className="receipt-summary">
            <strong>TOTAL</strong><span>{money(receipt.summary.total)}</span>
            <strong>TAX</strong><span>{money(receipt.summary.salesTax)}</span>
            <strong>PP. TAX</strong><span>{money(receipt.summary.purchasePriceTax)}</span>
            <strong>DISCOUNT</strong><span>{discountMoney(receipt.summary.discount)}</span>
            <strong>SUBTOTAL</strong><span>{money(receipt.summary.subTotal)}</span>
            <strong className="receipt-invoice-total">INVOICE TOTAL</strong><span className="receipt-invoice-total">{money(receipt.summary.invoiceTotal)}</span>
            <span>Amount Paid:</span><span>{money(receipt.summary.amountPaid)}</span>
            <strong>CHANGE:</strong><span>{money(receipt.summary.change)}</span>
          </div>
          <div className="receipt-payment-methods">
            <strong>Cash:</strong><span>{money(receipt.payments.cash)}</span>
            <strong>C.Card:</strong><span>{money(receipt.payments.card)}</span>
            <strong>Debit:</strong><span>{money(receipt.payments.debit)}</span>
            <strong>Check:</strong><span>{money(receipt.payments.check)}</span>
            <strong>Finance:</strong><span>{money(receipt.payments.finance)}</span>
            <strong>Other:</strong><span>{money(receipt.payments.other)}</span>
          </div>
        </div>
        <div className="receipt-flex">
          <img src="/metro-flex-qr.jpg" alt="Metro Flex QR code"/>
          <div><strong>Learn more about Metro Flex.</strong>{company?.website&&<span>{company.website}</span>}</div>
        </div>
      </div>
    </section>

    <footer className="receipt-footer"><span>Printed receipt</span><span>Page 1 of 1</span></footer>
  </div>
}
