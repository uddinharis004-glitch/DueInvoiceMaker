"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { InvoiceRecord } from "@/lib/types";
import { useRouter } from "next/navigation";
import { calculateInvoice, type InvoiceLineInput } from "@/lib/calculations";
import { paymentValuesForMode, type PaymentEntryMode } from "@/lib/payment-entry";
import { todayDateInputValue } from "@/lib/utils";
import InvoicePreview from "@/components/InvoicePreview";
import PaymentEntry from "@/components/PaymentEntry";
import CustomerSelectDialog from "@/components/CustomerSelectDialog";
import ItemSelectDialog from "@/components/ItemSelectDialog";

function createLineId(){
  return typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `line-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function InvoiceForm({invoice,company,addresses,customers,items,taxRates,defaultDate,businessTimeZone}:{invoice?:InvoiceRecord,company:any,addresses:any[],customers:any[],items:any[],taxRates:any[],defaultDate:string,businessTimeZone:string}){
  const router=useRouter();
  const savedCustomer=invoice?.customer_snapshot;
  const savedAddress=invoice?.address_snapshot;
  const hasPayment=Number(invoice?.payment_made)>0;
  const [customerId,setCustomerId]=useState(savedCustomer?.id ?? "");
  const [customerDialogOpen,setCustomerDialogOpen]=useState(false);
  const [itemDialogOpen,setItemDialogOpen]=useState(false);
  const [addressId,setAddressId]=useState(savedAddress?.id ?? "");
  const [invoiceDate,setInvoiceDate]=useState(invoice?.invoice_date ?? defaultDate);
  const [dueDate,setDueDate]=useState(invoice?.due_date ?? "");
  const [employeeId,setEmployeeId]=useState(invoice?.employee_id ?? "");
  const [terms,setTerms]=useState(invoice?.terms ?? company.default_terms ?? "");
  const [taxEnabled,setTaxEnabled]=useState(invoice?.tax_enabled ?? !!company.default_tax_enabled);
  const [taxRate,setTaxRate]=useState(Number(invoice?.tax_rate ?? company.default_tax_rate ?? 0));
  const [paymentStatus,setPaymentStatus]=useState<"UNPAID"|"PAID">(hasPayment ? "PAID" : "UNPAID");
  const [cashPaid,setCashPaid]=useState(Number(invoice?.cash_paid ?? 0));
  const [cardPaid,setCardPaid]=useState(Number(invoice?.card_paid ?? 0));
  const [paymentMode,setPaymentMode]=useState<PaymentEntryMode>(hasPayment ? "custom" : "");
  const [paymentDate,setPaymentDate]=useState(invoice?.payment_date ?? "");
  const [notes,setNotes]=useState(invoice?.notes ?? "");
  const [lines,setLines]=useState<InvoiceLineInput[]>(()=>invoice?.items.map((line,index)=>({
    ...line, id:line.id || `saved-${index}`, discountValue:line.discountValue ?? line.discountAmount ?? 0,
  })) ?? []);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  const customer=customerId===savedCustomer?.id ? savedCustomer : customers.find(c=>c.id===customerId);
  const address=addressId===savedAddress?.id ? savedAddress : addresses.find(a=>a.id===addressId);
  const calc=useMemo(()=>calculateInvoice(lines,taxEnabled,taxRate),[lines,taxEnabled,taxRate]);
  const paymentMade=paymentStatus==="PAID" ? Math.round((cashPaid+cardPaid+Number.EPSILON)*100)/100 : 0;

  function applyZipRate(zip?:string) {
    if (!zip) return;
    const match = taxRates.find(t => String(t.zip).trim() === String(zip).trim());
    if (match) setTaxRate(Number(match.rate));
  }

  useEffect(() => {
    if (paymentMode !== "cash-full" && paymentMode !== "card-full") return;
    const payment = paymentValuesForMode(paymentMode, calc.total);
    setCashPaid(payment.cash);
    setCardPaid(payment.card);
  }, [calc.total, paymentMode]);

  function choosePaymentMode(mode: PaymentEntryMode) {
    setPaymentMode(mode);
    const payment = paymentValuesForMode(mode, calc.total);
    setCashPaid(payment.cash);
    setCardPaid(payment.card);
  }

  function addItem(itemId:string){
    const item=items.find(i=>i.id===itemId); if(!item)return;
    setLines(v=>[...v,{id:createLineId(),sku:item.sku,itemNumber:item.sku,name:item.name,description:item.description,qty:1,rate:Number(item.default_price),discountType:"fixed",discountValue:0,taxable:item.taxable}]);
  }
  function update(id:string,patch:Partial<InvoiceLineInput>){setLines(v=>v.map(l=>l.id===id?{...l,...patch}:l))}
  function remove(id:string){setLines(v=>v.filter(l=>l.id!==id))}
  async function save(){
    if (busy) return;
    if(!addressId){setError("Select a store before saving the invoice.");return;}
    if(!customerId){setError("Select a customer before saving the invoice.");return;}
    if(paymentStatus==="PAID"&&paymentMade<=0){setError("Enter the amount paid by cash, card, or both.");return;}
    if(paymentMade>calc.total){setError("Cash and card payments cannot be more than the invoice total.");return;}
    setBusy(true);setError("");
    try {
      const endpoint=invoice ? `/api/invoices?id=${invoice.id}` : "/api/invoices";
      const res=await fetch(endpoint,{method:invoice?"PUT":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        invoiceDate,dueDate,employeeId,terms,taxEnabled,taxRate,paymentStatus,cashPaid,cardPaid,paymentDate,notes,
        customerId,addressId,lines,editVersion:invoice?.updated_at
      })});
      if(!res.ok){const data=await res.json().catch(()=>({}));setError(data.error??"Could not save invoice.");return;}
      const data=await res.json();
      if (!invoice) {
        try {
          const driveRes = await fetch(`/api/invoices/${data.invoice.id}/drive`, { method: "POST" });
          if (!driveRes.ok) console.warn("Invoice saved, but Google Drive archive failed.");
        } catch (e) {
          console.warn("Invoice saved, but Google Drive archive failed.", e);
        }
      }
      router.push(`/invoices/view?id=${data.invoice.id}&${invoice?"updated":"created"}=1`);
      router.refresh();
    } catch {
      setError("Could not save invoice. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const paymentReady=paymentStatus==="UNPAID"||paymentMade>0;

  return <>
    <CustomerSelectDialog
      open={customerDialogOpen}
      customers={customers}
      selectedId={customerId}
      onClose={()=>setCustomerDialogOpen(false)}
      onSelect={(id)=>{
        if (taxEnabled && id!==customerId) applyZipRate(customers.find(c=>c.id===id)?.zip);
        setCustomerId(id);setCustomerDialogOpen(false);setError("");}}
    />
    <ItemSelectDialog
      open={itemDialogOpen}
      items={items}
      onClose={()=>setItemDialogOpen(false)}
      onSelect={(id)=>{addItem(id);setItemDialogOpen(false);}}
    />
    <div className="toolbar justify-between">
      <div>
        <h1 className="page-title">{invoice ? `Edit invoice ${invoice.invoice_number}` : "New invoice"}</h1>
        <p className="muted">{invoice ? "Save changes to this invoice under the same number." : "Build a Letter-size invoice from your saved records."}</p>
      </div>
      <div className="actions">
        {invoice && <Link className="btn" href="/invoices">Cancel</Link>}
        <button type="button" className="btn btn-primary" onClick={save} disabled={busy || !customer || !address || !lines.length || !paymentReady}>
          {busy&&<span className="loading loading-spinner loading-sm" aria-hidden="true"/>}
          {busy ? "Saving…" : invoice ? "Save changes" : "Save invoice"}
        </button>
      </div>
    </div>
    {error&&<div role="alert" className="alert alert-error alert-soft mb-4">{error}</div>}
    <div className="invoice-editor">
      <div className="grid">
        <div className="card">
          <h2 className="m-0 text-lg font-bold">Invoice details</h2>
          <div className="form-grid">
            <label>Store<select className="select" value={addressId} required onChange={e=>{setAddressId(e.target.value);if(!e.target.value)setCustomerId("");}}><option value="">Select a store</option>{addresses.map(a=><option key={a.id} value={a.id}>{a.name} — {a.city}, {a.state}</option>)}</select></label>
            <div className="grid gap-2 text-sm font-semibold"><span>Customer</span>
              <div className="flex min-h-11 items-center justify-between gap-3 rounded-field border border-base-300 bg-base-100 px-3 py-2">
                <span className="min-w-0">
                  <strong className="block truncate text-sm">{customer?.name ?? (addressId ? "No customer selected" : "Select a store first")}</strong>
                  {customer && <span className="block truncate text-xs font-normal text-base-content/60">{customer.company_name || customer.email || customer.phone || "Saved customer"}</span>}
                </span>
                <button type="button" className="btn btn-sm shrink-0" disabled={!addressId} onClick={()=>setCustomerDialogOpen(true)}>{customer ? "Change customer" : "Select customer"}</button>
              </div>
            </div>
            <label>Invoice date<input className="input" type="date" value={invoiceDate} onChange={e=>setInvoiceDate(e.target.value)}/></label>
            <label>Due date<input className="input" type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)}/></label>
            <label>Employee ID<input className="input" value={employeeId} maxLength={20} onChange={e=>setEmployeeId(e.target.value)} placeholder="EVV72443" /></label>
            <label className="full">Terms<textarea className="textarea" value={terms} onChange={e=>setTerms(e.target.value)}/></label>
          </div>
        </div>

        <div className="card">
          <h2 className="m-0 text-lg font-bold">Add saved item</h2>
          <p className="mt-1 text-sm text-base-content/60">Search your saved catalog or choose from 10 recent items.</p>
          <button type="button" className="btn mt-4 w-full" onClick={()=>setItemDialogOpen(true)}>Select item or service</button>
        </div>

        <div className="card">
          <h2 className="m-0 text-lg font-bold">Line items</h2>
          {!lines.length&&<div className="rounded-box border border-dashed border-base-300 bg-base-200/40 px-4 py-8 text-center text-sm text-base-content/55">No items yet. Choose a saved item above to begin.</div>}
          {lines.map((l)=><div className="line-editor" key={l.id}>
            <div className="line-grid">
              <label>Item<input className="input" value={l.name} onChange={e=>update(l.id,{name:e.target.value})}/></label>
              <label>Qty<input className="input" type="number" min="0" step="0.01" value={l.qty} onChange={e=>update(l.id,{qty:Number(e.target.value||0)})}/></label>
              <label>Rate<input className="input" type="number" min="0" step="0.01" value={l.rate} onChange={e=>update(l.id,{rate:Number(e.target.value||0)})}/></label>
              <label>Discount<input className="input" type="number" min="0" step="0.01" value={l.discountValue} onChange={e=>update(l.id,{discountValue:Number(e.target.value||0)})}/></label>
              <button className="btn btn-error btn-soft" type="button" onClick={()=>remove(l.id)}>Remove</button>
            </div>
            <div className="form-grid" style={{marginTop:8}}>
              <div className="grid">
                <label>Item number<input className="input" value={l.itemNumber??l.sku??""} maxLength={50} onChange={e=>update(l.id,{itemNumber:e.target.value})} placeholder="Enter item number" /></label>
                <label>Description<textarea className="textarea" value={l.description} onChange={e=>update(l.id,{description:e.target.value})}/></label>
              </div>
              <div className="grid">
                <label>Discount type<select className="select" value={l.discountType} onChange={e=>update(l.id,{discountType:e.target.value as any})}><option value="fixed">$ fixed</option><option value="percent">% percent</option></select></label>
                <label>Taxable<select className="select" value={String(l.taxable)} onChange={e=>update(l.id,{taxable:e.target.value==="true"})}><option value="true">Yes</option><option value="false">No</option></select></label>
              </div>
            </div>
          </div>)}
        </div>

        <div className="card">
          <h2 className="m-0 text-lg font-bold">Tax &amp; payment</h2>
          <div className="form-grid">
            <label>Tax<select className="select" value={String(taxEnabled)} onChange={e=>{
              const enabled=e.target.value==="true";
              setTaxEnabled(enabled);
              if(enabled) applyZipRate(customer?.zip);
            }}><option value="false">No tax</option><option value="true">Tax enabled</option></select></label>
            <label>Tax rate (%)<input className="input" type="number" min="0" step="0.0001" disabled={!taxEnabled} value={taxRate} onChange={e=>setTaxRate(Number(e.target.value||0))}/></label>
            <label>ZIP tax lookup<select className="select" disabled={!taxEnabled} value="" onChange={e=>{const t=taxRates.find(x=>x.zip===e.target.value);if(t)setTaxRate(Number(t.rate));}}><option value="">Select ZIP rate...</option>{taxRates.map(t=><option key={t.id} value={t.zip}>{t.zip} — {t.rate}% {t.label}</option>)}</select></label>
            <label>Payment status<select className="select" value={paymentStatus} onChange={e=>{const value=e.target.value as "UNPAID"|"PAID";setPaymentStatus(value);if(value==="UNPAID"){setPaymentMode("");setCashPaid(0);setCardPaid(0);setPaymentDate("");}else if(!paymentDate){setPaymentDate(todayDateInputValue(new Date(),businessTimeZone));}}}><option value="UNPAID">Not paid</option><option value="PAID">Paid / payment received</option></select></label>
            {paymentStatus==="PAID"&&<PaymentEntry mode={paymentMode} total={calc.total} cashPaid={cashPaid} cardPaid={cardPaid} paymentMade={paymentMade} paymentDate={paymentDate} onModeChange={choosePaymentMode} onCashChange={setCashPaid} onCardChange={setCardPaid} onDateChange={setPaymentDate}/>}
            <label className="full">Internal notes<textarea className="textarea" value={notes} onChange={e=>setNotes(e.target.value)}/></label>
          </div>
        </div>
      </div>

      <details className="invoice-preview-toggle" open>
        <summary>Show invoice preview</summary>
        <div className="preview-wrap">
          <InvoicePreview company={company} address={address} customer={customer} invoiceNumber={invoice?.invoice_number ?? "PREVIEW"} invoiceDate={invoiceDate} dueDate={dueDate} employeeId={employeeId} terms={terms} lines={calc.lines} subtotal={calc.subtotal} discount={calc.discount} tax={calc.tax} total={calc.total} cashPaid={cashPaid} cardPaid={cardPaid} paymentMade={paymentMade} balanceDue={Math.max(0,calc.total-paymentMade)} taxEnabled={taxEnabled} />
        </div>
      </details>
    </div>
  </>;
}
