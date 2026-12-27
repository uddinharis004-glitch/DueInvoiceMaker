import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { query, transaction } from "@/lib/db";
import { getCompany, getInvoice, nextInvoiceNumber } from "@/lib/invoice";
import { calculateInvoice } from "@/lib/calculations";
import { DEFAULT_BUSINESS_TIME_ZONE, todayDateInputValue } from "@/lib/utils";

export const runtime = "nodejs";

export function POST(request:Request){
  return saveInvoice(request, null);
}

export function PUT(request:Request){
  return saveInvoice(request, new URL(request.url).searchParams.get("id") ?? "");
}

async function saveInvoice(request:Request, id:string|null){
  if(!(await requireApiAuth()))return NextResponse.json({error:"Unauthorized"},{status:401});
  const b=await request.json();
  if(!b.customerId||!b.addressId||!Array.isArray(b.lines)||!b.lines.length)return NextResponse.json({error:"Customer, address and at least one item are required."},{status:400});

  if (id!==null && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({error:"Invalid invoice ID."},{status:400});
  }
  const existing=id ? await getInvoice(id) : undefined;
  if (id && !existing) return NextResponse.json({error:"Invoice not found."},{status:404});
  const company=existing?.company_snapshot ?? await getCompany();
  const [customer,address]=await Promise.all([
    existing && existing.customer_snapshot.id===b.customerId ? existing.customer_snapshot :
      query("SELECT * FROM customers WHERE id=$1",[b.customerId]).then(result=>result.rows[0]),
    existing && existing.address_snapshot.id===b.addressId ? existing.address_snapshot :
      query("SELECT * FROM addresses WHERE id=$1",[b.addressId]).then(result=>result.rows[0])
  ]);
  if(!customer||!address)return NextResponse.json({error:"Customer or address not found."},{status:400});

  const taxEnabled=!!b.taxEnabled;
  const taxRate=Math.max(0,Number(b.taxRate??0));
  const employeeId=String(b.employeeId??"").trim();
  if(employeeId.length>20)return NextResponse.json({error:"Employee ID must be 20 characters or fewer."},{status:400});
  const calc=calculateInvoice(b.lines,taxEnabled,taxRate);
  const requestedCashPaid=b.paymentStatus==="PAID"?Number(b.cashPaid??0):0;
  const requestedCardPaid=b.paymentStatus==="PAID"?Number(b.cardPaid??0):0;
  if(!Number.isFinite(requestedCashPaid)||!Number.isFinite(requestedCardPaid)||requestedCashPaid<0||requestedCardPaid<0)return NextResponse.json({error:"Payment amounts must be valid positive numbers."},{status:400});
  const cashPaid=Math.round((requestedCashPaid+Number.EPSILON)*100)/100;
  const cardPaid=Math.round((requestedCardPaid+Number.EPSILON)*100)/100;
  const paymentMade=Math.round((cashPaid+cardPaid+Number.EPSILON)*100)/100;
  if(paymentMade>calc.total)return NextResponse.json({error:"Payment cannot be more than the invoice total."},{status:400});
  const balanceDue=Math.max(0,Math.round((calc.total-paymentMade+Number.EPSILON)*100)/100);
  const status=paymentMade>=calc.total && calc.total>0 ? "PAID" : paymentMade>0 ? "PARTIAL" : "UNPAID";
  const paymentMethod=cashPaid>0&&cardPaid>0?"Cash + Card":cashPaid>0?"Cash":cardPaid>0?"Card":"";
  const businessTimeZone=process.env.BUSINESS_TIME_ZONE?.trim()||DEFAULT_BUSINESS_TIME_ZONE;
  const today=todayDateInputValue(new Date(),businessTimeZone);

  const values = [
    b.invoiceDate||today,b.dueDate||null,employeeId,String(b.terms??""),
    JSON.stringify(customer),JSON.stringify(address),JSON.stringify(calc.lines),
    calc.subtotal,calc.discount,calc.tax,taxRate,taxEnabled,calc.total,
    cashPaid,cardPaid,paymentMade,balanceDue,status,paymentMethod,
    paymentMade>0?(b.paymentDate||today):null,String(b.notes??"")
  ];

  if (existing) {
    const updated=await transaction(async(client)=>{
      const {rows:current}=await client.query(
        "SELECT updated_at FROM invoices WHERE id=$1 FOR UPDATE", [existing.id]
      );
      if (current[0]?.updated_at.toISOString()!==b.editVersion) return null;
      const {rows}=await client.query(
        `UPDATE invoices SET
         invoice_date=$1, due_date=$2, employee_id=$3, terms=$4,
         customer_snapshot=$5, address_snapshot=$6, items=$7,
         subtotal=$8, discount=$9, tax=$10, tax_rate=$11, tax_enabled=$12, total=$13,
         cash_paid=$14, card_paid=$15, payment_made=$16, balance_due=$17,
         payment_status=$18, payment_method=$19, payment_date=$20, notes=$21, updated_at=NOW()
         WHERE id=$22 RETURNING *`,
        [...values, existing.id]
      );
      return rows[0];
    });
    if (!updated) return NextResponse.json({error:"Invoice changed or deleted. Reopen it before saving."},{status:409});
    return NextResponse.json({invoice:updated});
  }

  const invoice=await transaction(async(client)=>{
    const invoiceNumber=await nextInvoiceNumber(company.invoice_prefix,client);
    const {rows}=await client.query(
      `INSERT INTO invoices(invoice_date,due_date,employee_id,terms,customer_snapshot,address_snapshot,items,subtotal,discount,tax,tax_rate,tax_enabled,total,cash_paid,card_paid,payment_made,balance_due,payment_status,payment_method,payment_date,notes,invoice_number,company_snapshot)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
       RETURNING *`,
      [...values,invoiceNumber,JSON.stringify({...company,logo_data:company.logo_data ?? null})]
    );
    return rows[0];
  });

  return NextResponse.json({invoice});
}

export async function GET(request:Request){
  if(!(await requireApiAuth()))return NextResponse.json({error:"Unauthorized"},{status:401});
  const id=new URL(request.url).searchParams.get("id");
  if(id){
    const {rows}=await query("SELECT * FROM invoices WHERE id=$1",[id]);
    return rows[0]?NextResponse.json({invoice:rows[0]}):NextResponse.json({error:"Not found"},{status:404});
  }
  const {rows}=await query("SELECT * FROM invoices ORDER BY created_at DESC");
  return NextResponse.json({invoices:rows});
}

export async function DELETE(request:Request){
  if(!(await requireApiAuth()))return NextResponse.json({error:"Unauthorized"},{status:401});
  const id=new URL(request.url).searchParams.get("id");
  if(!id)return NextResponse.json({error:"Missing invoice id"},{status:400});
  const {rows}=await query("DELETE FROM invoices WHERE id=$1 RETURNING invoice_number",[id]);
  if(!rows[0])return NextResponse.json({error:"Invoice not found"},{status:404});
  return NextResponse.json({ok:true,invoiceNumber:rows[0].invoice_number});
}
