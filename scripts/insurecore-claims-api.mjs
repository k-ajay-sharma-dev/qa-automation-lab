// REST endpoints of requirements sections 30 to 33 (claims: reopen, subrogation, salvage, litigation, SIU, vendors, activities;
// billing: write-off, commission, disbursement, collections, payment plan change). The rules are IC.CX in ic-ext-claims.js.
// Registered by scripts/insurecore-api.mjs:  registerClaimsApi({ route, auth, err, readJson, IC, db, claimBy, policyBy, isoToUi, str, claimView, billingView, policyView })
//
// Claims (Adjuster or Claims Supervisor unless stated; all return the claim, see "netPaid", "netIncurred", "siu", "litigation", "subrogation", "salvage", "vendors", "activities")
//   GET  /claims?number=&status=Open|Closed&litigation=Yes|No&siu=None|Open|Cleared|Confirmed&subrogation=None|Open|In Recovery|Recovered|Closed
//   POST /claims/{n}/reopen                          Claims Supervisor · { reason, explanation, exposure? (default 1), additionalReserve } -> 200 · 409 NOT_CLOSED · 422
//   POST /claims/{n}/exposures/{x}/closure           -> 200 (closes the exposure, reserve = paid) · 409 · 422 CANNOT_CLOSE (a payment waits for approval)
//   POST /claims/{n}/siu-referral                    { reason, description } -> 201 · 409 CLAIM_CLOSED · 422        (payments are then blocked: 422 on a payment)
//   POST /claims/{n}/siu-referral/decision           Claims Supervisor or Administrator · { decision: "Cleared"|"Confirmed", note } -> 200 · 422
//   POST /claims/{n}/subrogation                     { responsibleParty, insurer?, basis, targetAmount } -> 201 · 422
//   POST /claims/{n}/subrogation/demand              -> 200 (Open becomes In Recovery) · 409
//   POST /claims/{n}/subrogation/recoveries          { amount, method, reference?, receivedDate? } -> 201 · 422
//   POST /claims/{n}/subrogation/closure             { reason } -> 200 · 422
//   POST /claims/{n}/salvage                         { exposure, description, estimatedValue } -> 201 · 422
//   POST /claims/{n}/salvage/{id}/sale               { amount, buyer, receivedDate? } -> 200 · 422
//   POST /claims/{n}/litigation                      { attorney, caseNumber, court?, legalReserve } -> 201 · 422
//   PUT  /claims/{n}/litigation/legal-reserve        { legalReserve } -> 200 · 422
//   POST /claims/{n}/litigation/settlements          { amount, basis } -> 201 (status Approved, or Pending Approval for an Adjuster above 10,000) · 422
//   POST /claims/{n}/litigation/settlements/decision Claims Supervisor · { decision: "Approve"|"Reject", note? } -> 200 · 422
//   POST /claims/{n}/litigation/dismissal            -> 200 · 422
//   GET  /vendors                                    200 { data: [{ id, name, type, status, w9OnFile }] }
//   POST /claims/{n}/vendors                         { vendorId, exposure?, note? } -> 201 · 422        (a payment can then use  vendorAssignmentId  as payee)
//   POST /claims/{n}/vendors/{id}/release            -> 200 · 422
//   POST /claims/{n}/activities                      { subject, dueDate, assignedTo: "Adjuster"|"Claims Supervisor", priority: "Normal"|"High" } -> 201 · 422
//   POST /claims/{n}/activities/{id}/completion      -> 200 · 422
//   GET  /activities                                 200 { data: [{ type, subject, claim, dueDate }] }  open activities of the role of the caller
// Billing (the billing view also shows writtenOff, writeOffs, collections, disbursements, planChanges and commission)
//   GET  /commission-rates                           200 { data: [{ product, rate }], directSalesRate }
//   GET  /policies/{n}/commission                    200 { rate, earned, chargeback, net, lines: [...] }
//   POST /policies/{n}/write-offs                    Billing Clerk (up to 50.00) or Administrator (up to 500.00) · { amount, reason } -> 201 · 422
//   GET  /policies/{n}/disbursements                 200 { data: [...], credit, available }
//   POST /policies/{n}/disbursements                 Billing Clerk · { amount, payee, method: "Check"|"ACH", reason } -> 201 (Issued, or Pending Approval above 500.00) · 422
//   POST /policies/{n}/disbursements/{id}/decision   Administrator · { approved: true|false, reason? } -> 200 · 422
//   POST /policies/{n}/disbursements/{id}/void       Billing Clerk (same day) or Administrator · { reason } -> 200 · 422
//   GET  /policies/{n}/collections                   200 { status, eligible, message, balance, daysPastDue }
//   POST /policies/{n}/collections                   Billing Clerk · { agency } -> 201 · 422
//   POST /policies/{n}/collections/recall            Billing Clerk or Administrator · { reason } -> 200 · 422
//   POST /policies/{n}/payment-plan-quotes           { plan } -> 200 new invoice schedule and fee · 422
//   POST /policies/{n}/payment-plan-changes          Billing Clerk · { plan } -> 201 · 422
export function registerClaimsApi(ctx) {
  const { route, auth, err, readJson, IC, db, claimBy, policyBy, isoToUi, str, claimView, billingView, policyView } = ctx
  const CX = IC.CX
  const CL = ['Adjuster', 'Claims Supervisor']
  const FIELD = { desc: 'description', reserve: 'additionalReserve', party: 'responsibleParty', target: 'targetAmount', date: 'receivedDate', ref: 'reference', est: 'estimatedValue', caseNo: 'caseNumber', legal: 'legalReserve', due: 'dueDate', owner: 'assignedTo' }
  const fail = (errs) => err(422, 'VALIDATION_FAILED', 'The request has validation errors', errs.map((x) => ({ field: x.path ? FIELD[x.path] || x.path : undefined, message: x.msg })))
  const failList = (list, code = 'VALIDATION_FAILED') => err(422, code, list[0], list.map((m) => ({ message: m })))
  const num = (v) => (v === undefined || v === null ? '' : String(v))
  const ok = (c, status = 200) => ({ status, body: claimView(c) })
  const billOk = (p, status = 200) => ({ status, body: { policy: p.number, ...billingView(p) } })

  // ---------------- claims
  route('GET', '/claims', ({ req, url }) => {
    auth(req)
    const q = (k) => url.searchParams.get(k) || ''
    let list = db().claims.filter((c) => (!q('number') || c.number.includes(q('number').toUpperCase())) && (!q('status') || c.status === q('status')))
    list = CX.claimSearch(list, { clit: q('litigation'), csiu: q('siu'), csubro: q('subrogation') })
    return { status: 200, body: { data: list.map((c) => ({ number: c.number, status: c.status, policyNumber: db().policies.find((p) => p.id === c.pol).number, lossDate: c.lossDate, lossType: c.lossType, litigation: c.lit ? c.lit.status : null, siu: c.siu ? c.siu.status : null, subrogation: c.subro ? c.subro.status : null })) } }
  })
  route('POST', '/claims/{n}/reopen', async ({ req, m }) => {
    const u = auth(req, ['Claims Supervisor']), c = claimBy(m[1]), b = await readJson(req)
    if (c.status !== 'Closed') throw err(409, 'NOT_CLOSED', 'Only a closed claim can be reopened')
    const f = { reason: str(b.reason), explanation: str(b.explanation), exposure: num(b.exposure || 1), reserve: num(b.additionalReserve) }, e = CX.reopenCheck(c, f, u.role)
    if (e.length) throw fail(e)
    CX.reopen(c, f, u.name); return ok(c)
  })
  route('POST', '/claims/{n}/exposures/{x}/closure', ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), x = c.exposures.find((e) => String(e.n) === m[2])
    if (!x) throw err(404, 'EXPOSURE_NOT_FOUND', `Exposure ${m[2]} not found`)
    if (c.status !== 'Open' || x.status !== 'Open') throw err(409, 'CLOSED', 'The claim or exposure is already closed')
    if (IC.exposureTotals(c, x).pending > 0) throw err(422, 'CANNOT_CLOSE', `Exposure ${x.n} has a payment waiting for approval and cannot be closed`)
    x.status = 'Closed'; x.reserve = x.paid; c.history.push({ t: new Date().toISOString(), what: `Exposure ${x.n} closed`, by: u.name }); IC.save()
    return ok(c)
  })
  route('POST', '/claims/{n}/siu-referral', async ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), b = await readJson(req)
    if (c.status !== 'Open') throw err(409, 'CLAIM_CLOSED', 'Only an open claim can be referred to SIU')
    const f = { reason: str(b.reason), desc: str(b.description) }, e = CX.siuReferCheck(c, f, u.role)
    if (e.length) throw fail(e)
    CX.siuRefer(c, f, u.name); return ok(c, 201)
  })
  route('POST', '/claims/{n}/siu-referral/decision', async ({ req, m }) => {
    const u = auth(req, ['Claims Supervisor', 'Administrator']), c = claimBy(m[1]), b = await readJson(req)
    if (!CX.siuOpen(c)) throw err(409, 'NO_OPEN_REFERRAL', 'The claim has no open SIU referral')
    const f = { decision: str(b.decision), note: str(b.note) }, e = CX.siuDecideCheck(c, f, u.role, u.name)
    if (e.length) throw fail(e)
    CX.siuDecide(c, f, u.name); return ok(c)
  })
  route('POST', '/claims/{n}/subrogation', async ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), b = await readJson(req)
    const f = { party: str(b.responsibleParty), insurer: str(b.insurer), basis: str(b.basis), target: num(b.targetAmount) }, e = CX.subroFlagCheck(c, f, u.role)
    if (e.length) throw fail(e)
    CX.subroFlag(c, f, u.name); return ok(c, 201)
  })
  route('POST', '/claims/{n}/subrogation/demand', ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), msg = CX.subroDemand(c, u.name)
    if (msg) throw err(409, 'NOT_OPEN', msg)
    return ok(c)
  })
  route('POST', '/claims/{n}/subrogation/recoveries', async ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), b = await readJson(req)
    const f = { amount: num(b.amount), method: str(b.method), ref: str(b.reference), date: isoToUi(b.receivedDate || IC.today()) }, e = CX.subroRecoverCheck(c, f, u.role)
    if (e.length) throw fail(e)
    CX.subroRecover(c, f, u.name); return ok(c, 201)
  })
  route('POST', '/claims/{n}/subrogation/closure', async ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), b = await readJson(req), f = { reason: str(b.reason) }, e = CX.subroCloseCheck(c, f, u.role)
    if (e.length) throw fail(e)
    CX.subroClose(c, f, u.name); return ok(c)
  })
  route('POST', '/claims/{n}/salvage', async ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), b = await readJson(req)
    const f = { exposure: num(b.exposure), desc: str(b.description), est: num(b.estimatedValue) }, e = CX.salvageAddCheck(c, f, u.role)
    if (e.length) throw fail(e)
    CX.salvageAdd(c, f, u.name); return ok(c, 201)
  })
  route('POST', '/claims/{n}/salvage/{id}/sale', async ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), b = await readJson(req), s = (c.salvage || []).find((x) => String(x.id) === m[2])
    if (!s) throw err(404, 'SALVAGE_NOT_FOUND', `Salvage item ${m[2]} not found`)
    const f = { amount: num(b.amount), buyer: str(b.buyer), date: isoToUi(b.receivedDate || IC.today()) }, e = CX.salvageSaleCheck(c, s, f, u.role)
    if (e.length) throw fail(e)
    CX.salvageSale(c, s, f, u.name); return ok(c)
  })
  route('POST', '/claims/{n}/litigation', async ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), b = await readJson(req)
    const f = { attorney: str(b.attorney), caseNo: str(b.caseNumber), court: str(b.court), legal: num(b.legalReserve) }, e = CX.litFlagCheck(c, f, u.role)
    if (e.length) throw fail(e)
    CX.litFlag(c, f, u.name); return ok(c, 201)
  })
  route('PUT', '/claims/{n}/litigation/legal-reserve', async ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), b = await readJson(req), f = { legal: num(b.legalReserve) }, e = CX.litReserveCheck(c, f, u.role)
    if (e.length) throw fail(e)
    CX.litReserve(c, f, u.name); return ok(c)
  })
  route('POST', '/claims/{n}/litigation/settlements', async ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), b = await readJson(req), f = { amount: num(b.amount), basis: str(b.basis) }, e = CX.litSettleCheck(c, f, u.role)
    if (e.length) throw fail(e)
    CX.litSettle(c, f, u.role, u.name); return ok(c, 201)
  })
  route('POST', '/claims/{n}/litigation/settlements/decision', async ({ req, m }) => {
    const u = auth(req, ['Claims Supervisor']), c = claimBy(m[1]), b = await readJson(req), f = { decision: str(b.decision), note: str(b.note) }, e = CX.litDecideCheck(c, f, u.role)
    if (e.length) throw fail(e)
    CX.litDecide(c, f, u.name); return ok(c)
  })
  route('POST', '/claims/{n}/litigation/dismissal', ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), e = CX.litDismissCheck(c, u.role)
    if (e.length) throw failList(e)
    CX.litDismiss(c, u.name); return ok(c)
  })
  route('GET', '/vendors', ({ req }) => { auth(req); return { status: 200, body: { data: CX.VENDORS.map((v) => ({ id: v.id, name: v.name, type: v.type, status: v.status, w9OnFile: v.w9 })) } } })
  route('POST', '/claims/{n}/vendors', async ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), b = await readJson(req), f = { vendorId: str(b.vendorId), exposure: num(b.exposure), note: str(b.note) }, e = CX.vendorCheck(c, f, u.role)
    if (e.length) throw fail(e)
    CX.vendorAdd(c, f, u.name); return ok(c, 201)
  })
  route('POST', '/claims/{n}/vendors/{id}/release', ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), a = CX.vendorAssign(c, m[2])
    if (!a) throw err(404, 'VENDOR_ASSIGNMENT_NOT_FOUND', `Vendor assignment ${m[2]} not found`)
    const e = CX.vendorReleaseCheck(c, a, u.role)
    if (e.length) throw failList(e)
    CX.vendorRelease(c, a, u.name); return ok(c)
  })
  route('POST', '/claims/{n}/activities', async ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), b = await readJson(req)
    const f = { subject: str(b.subject), due: isoToUi(b.dueDate || ''), owner: str(b.assignedTo), priority: str(b.priority) }, e = CX.activityCheck(c, f, u.role)
    if (e.length) throw fail(e)
    CX.activityAdd(c, f, u.name); return ok(c, 201)
  })
  route('POST', '/claims/{n}/activities/{id}/completion', ({ req, m }) => {
    const u = auth(req, CL), c = claimBy(m[1]), a = (c.activities || []).find((x) => String(x.id) === m[2])
    if (!a) throw err(404, 'ACTIVITY_NOT_FOUND', `Activity ${m[2]} not found`)
    const e = CX.activityDoneCheck(c, a, u.role)
    if (e.length) throw failList(e)
    CX.activityDone(c, a, u.name); return ok(c)
  })
  route('GET', '/activities', ({ req }) => {
    const u = auth(req)
    return { status: 200, body: { data: CX.activitiesFor(u.role).map((a) => ({ type: a.type, subject: a.subject, claim: a.claim.number, dueDate: a.due || undefined })) } }
  })

  // ---------------- billing
  const asOf = () => IC.billingDate()
  route('GET', '/commission-rates', ({ req }) => { auth(req); return { status: 200, body: { data: Object.keys(IC.LOBS).map((k) => ({ product: k, rate: CX.COMMISSION[k] == null ? CX.COMMISSION_DEFAULT : CX.COMMISSION[k] })), directSalesRate: 0, directSalesCode: CX.DIRECT_CODE } } })
  route('GET', '/policies/{n}/commission', ({ req, m }) => { auth(req); const c = CX.commission(policyBy(m[1]), asOf()); return { status: 200, body: { producer: c.producer, product: c.product, rate: c.rate, earned: c.earned, unearnedPremium: c.unearnedPremium, chargeback: c.chargeback, net: c.net, lines: c.lines.map((l) => ({ invoice: l.n, description: l.label, premium: l.premium, paidPercent: l.paidPct, commissionAtFull: l.full, earned: l.earned })) } } })
  route('POST', '/policies/{n}/write-offs', async ({ req, m }) => {
    const u = auth(req, ['Billing Clerk', 'Administrator']), p = policyBy(m[1]), b = await readJson(req), f = { amount: num(b.amount), reason: str(b.reason) }, e = CX.writeOffCheck(p, f, u.role, asOf())
    if (e.length) throw fail(e)
    CX.writeOff(p, f, u.name, asOf(), u.role); return billOk(p, 201)
  })
  route('GET', '/policies/{n}/disbursements', ({ req, m }) => {
    auth(req); const p = policyBy(m[1]), v = IC.billingView(p, asOf())
    return { status: 200, body: { data: billingView(p).disbursements, credit: v.credit, available: CX.disbAvailable(p, asOf()) } }
  })
  route('POST', '/policies/{n}/disbursements', async ({ req, m }) => {
    const u = auth(req, ['Billing Clerk']), p = policyBy(m[1]), b = await readJson(req), f = { amount: num(b.amount), payee: str(b.payee), method: str(b.method), reason: str(b.reason) }, e = CX.disbCheck(p, f, u.role, asOf())
    if (e.length) throw fail(e)
    const d = CX.disbCreate(p, f, u.name, asOf())
    return { status: 201, body: { id: d.id, amount: d.amount, status: d.status, reference: d.ref || undefined, billing: billingView(p).totals } }
  })
  const disbBy = (p, id) => (p.billing.disb || []).find((x) => String(x.id) === String(id)) || (() => { throw err(404, 'DISBURSEMENT_NOT_FOUND', `Disbursement ${id} not found`) })()
  route('POST', '/policies/{n}/disbursements/{id}/decision', async ({ req, m }) => {
    const u = auth(req, ['Administrator']), p = policyBy(m[1]), d = disbBy(p, m[2]), b = await readJson(req)
    if (typeof b.approved !== 'boolean') throw err(400, 'VALIDATION_FAILED', 'approved must be true or false', [{ field: 'approved', message: 'boolean required' }])
    const e = CX.disbDecideCheck(p, d, b.approved, b.reason, u.role, u.name, asOf())
    if (e.length) throw failList(e)
    CX.disbDecide(p, d, b.approved, b.reason, u.name, asOf()); return billOk(p)
  })
  route('POST', '/policies/{n}/disbursements/{id}/void', async ({ req, m }) => {
    const u = auth(req, ['Billing Clerk', 'Administrator']), p = policyBy(m[1]), d = disbBy(p, m[2]), b = await readJson(req), e = CX.disbVoidCheck(p, d, b.reason, u.role, asOf())
    if (e.length) throw failList(e)
    CX.disbVoid(p, d, b.reason, u.name, asOf()); return billOk(p)
  })
  route('GET', '/policies/{n}/collections', ({ req, m }) => {
    auth(req); const p = policyBy(m[1]), el = CX.collEligible(p, asOf()), co = p.billing.collections
    return { status: 200, body: { status: co ? co.status : 'None', agency: co ? co.agency : undefined, eligible: el.ok, message: el.msg || undefined, balance: el.balance, daysPastDue: el.days } }
  })
  route('POST', '/policies/{n}/collections', async ({ req, m }) => {
    const u = auth(req, ['Billing Clerk']), p = policyBy(m[1]), b = await readJson(req), f = { agency: str(b.agency) }, e = CX.collSendCheck(p, f, u.role, asOf())
    if (e.length) throw fail(e)
    CX.collSend(p, f, u.name, asOf()); return billOk(p, 201)
  })
  route('POST', '/policies/{n}/collections/recall', async ({ req, m }) => {
    const u = auth(req, ['Billing Clerk', 'Administrator']), p = policyBy(m[1]), b = await readJson(req), f = { reason: str(b.reason) }, e = CX.collRecallCheck(p, f, u.role, asOf())
    if (e.length) throw fail(e)
    CX.collRecall(p, f, u.name, asOf()); return billOk(p)
  })
  route('POST', '/policies/{n}/payment-plan-quotes', async ({ req, m }) => {
    auth(req); const p = policyBy(m[1]), b = await readJson(req), pv = CX.planPreview(p, str(b.plan), asOf())
    if (!pv) throw err(422, 'VALIDATION_FAILED', 'The request has validation errors', [{ field: 'plan', message: 'No unbilled installment is left to reschedule on that plan' }])
    return { status: 200, body: { plan: pv.plan, fee: pv.fee, rescheduledPremium: pv.total, replacedInvoices: pv.removed, newInvoices: pv.added.map((i) => ({ number: i.n, description: i.label, dueDate: i.due, billDate: i.billDate, premium: i.premium, fee: i.fee, amount: i.amount })) } }
  })
  route('POST', '/policies/{n}/payment-plan-changes', async ({ req, m }) => {
    const u = auth(req, ['Billing Clerk']), p = policyBy(m[1]), b = await readJson(req), f = { plan: str(b.plan) }, e = CX.planCheck(p, f, u.role, asOf())
    if (e.length) throw fail(e)
    const ch = CX.planChange(p, f, u.name, asOf())
    return { status: 201, body: { from: ch.from, to: ch.to, fee: ch.fee, rescheduledPremium: ch.rescheduled, newInvoices: ch.invoices, policy: policyView(p), billing: billingView(p) } }
  })
}
