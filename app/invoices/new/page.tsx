import { requirePageAuth } from "@/lib/auth";
import { getAddresses, getCompany, getCustomers, getItems, getTaxRates } from "@/lib/invoice";
import AppShell from "@/components/AppShell";
import InvoiceForm from "@/components/InvoiceForm";
import { DEFAULT_BUSINESS_TIME_ZONE, todayDateInputValue } from "@/lib/utils";

export default async function NewInvoicePage() {
  await requirePageAuth();
  const [company,addresses,customers,items,taxRates]=await Promise.all([getCompany(),getAddresses(),getCustomers(),getItems(),getTaxRates()]);
  const businessTimeZone=process.env.BUSINESS_TIME_ZONE?.trim()||DEFAULT_BUSINESS_TIME_ZONE;
  const defaultDate=todayDateInputValue(new Date(),businessTimeZone);
  return <AppShell><div className="content"><InvoiceForm company={company} addresses={addresses} customers={customers} items={items} taxRates={taxRates} defaultDate={defaultDate} businessTimeZone={businessTimeZone} /></div></AppShell>;
}
