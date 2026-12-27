import { requirePageAuth } from "@/lib/auth";
import { getAddresses, getCompany, getCustomers, getInvoice, getItems, getTaxRates } from "@/lib/invoice";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import InvoiceForm from "@/components/InvoiceForm";
import { dateInputValue, DEFAULT_BUSINESS_TIME_ZONE, todayDateInputValue } from "@/lib/utils";

export default async function InvoicePage({searchParams}:{searchParams:Promise<{edit?:string}>}) {
  await requirePageAuth();
  const {edit}=await searchParams;
  const invoice=typeof edit==="string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(edit)
    ? await getInvoice(edit) : undefined;
  if(edit!==undefined && !invoice) {
    return <AppShell><div className="content"><div className="card">
      Invoice not found. <Link className="link" href="/invoices">Back to invoices</Link>
    </div></div></AppShell>;
  }
  const [company,addresses,customers,items,taxRates]=await Promise.all([
    invoice?.company_snapshot ?? getCompany(),getAddresses(),getCustomers(),getItems(),getTaxRates()
  ]);
  const initial = invoice && {
    ...invoice,
    invoice_date:dateInputValue(invoice.invoice_date),
    due_date:dateInputValue(invoice.due_date),
    payment_date:dateInputValue(invoice.payment_date),
  };
  if (invoice) {
    const store = invoice.address_snapshot;
    if (!addresses.some(a=>a.id===store.id)) addresses.unshift(store);
  }
  const businessTimeZone=process.env.BUSINESS_TIME_ZONE?.trim()||DEFAULT_BUSINESS_TIME_ZONE;
  const defaultDate=todayDateInputValue(new Date(),businessTimeZone);
  return <AppShell><div className="content"><InvoiceForm key={initial?.id ?? "new"} invoice={initial} company={company} addresses={addresses} customers={customers} items={items} taxRates={taxRates} defaultDate={defaultDate} businessTimeZone={businessTimeZone} /></div></AppShell>;
}
