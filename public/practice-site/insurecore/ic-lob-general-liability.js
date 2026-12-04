// InsureCore PolicyHub: General Liability (GL) line of business: the liability of a business to third parties, rated on sales or payroll by class code.
// Plugs into the line of business engine (contract in the header comment of ic-core.js). Every number below is documented in
// requirements.html, section 16 (GL-VAL, GL-RAT, GL-UWR, GL-CLM).
;(function () {
  // class code list: label, rate per $1,000 of the exposure base for the $1,000,000 / $2,000,000 limit and no deductible, excluded = not eligible
  var CLASSES = [
    { label: '10001 - Office, clerical', rate: 0.45 },
    { label: '10002 - Retail store', rate: 1.20 },
    { label: '10003 - Restaurant', rate: 2.40 },
    { label: '10004 - Contractor, carpentry', rate: 9.50 },
    { label: '10005 - Contractor, electrical', rate: 6.80 },
    { label: '10006 - Auto repair shop', rate: 4.10 },
    { label: '10007 - Fireworks sales', rate: 14.00, excluded: true },
    { label: '10008 - Asbestos removal', rate: 22.00, excluded: true },
  ]
  var BY = {}, NAMES = CLASSES.map(function (c) { BY[c.label] = c; return c.label })
  var LIMIT = { '1000000/2000000': 1.00, '2000000/4000000': 1.35 }
  var DEDUCTIBLE = { None: 1.00, '1000': 0.95, '5000': 0.90 }
  var MIN_PREMIUM = 500

  function whole(v, lo, hi) { return /^\d{1,12}$/.test(v) && +v >= lo && +v <= hi }
  function num(v) { return Number(v) || 0 }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function occurrence(limit) { return +String(limit).split('/')[0] }
  function total(data) { return data.risk.classes.reduce(function (t, c) { return t + num(c.amount) }, 0) }

  IC.registerLob({
    name: 'General Liability',
    code: 'GL',
    blurb: 'Business liability to third parties, rated on sales or payroll by class code (1 to 6 classes)',

    qual: [
      { key: 'claims3', label: 'Has the business had a liability claim of more than $50,000 in the last 3 years?', block: 'Block Bind', when: 'Yes', msg: 'A liability claim of more than $50,000 in the last 3 years was disclosed. Underwriter approval is required.' },
      { key: 'subs', label: 'Does the business use subcontractors without certificates of insurance?', block: 'Block Bind', when: 'Yes', msg: 'Subcontractors are used without certificates of insurance. Underwriter approval is required.' },
    ],

    stepNames: ['Business', 'Class Codes', 'Coverages'],

    sections: [
      { key: 'business', title: 'Business', step: 3, fields: [
        { path: 'legalName', label: 'Legal Name', type: 'text', req: true },
        { path: 'industry', label: 'Industry (description of operations)', type: 'text', req: true },
        { path: 'years', label: 'Years in Business', type: 'text', req: true, validate: function (v) { return whole(v, 0, 200) ? '' : 'Years in Business must be a whole number from 0 to 200.' } },
      ] },
      { key: 'classes', title: 'Class Codes', item: 'Class Code', step: 4, repeating: { min: 1, max: 6 }, columns: ['classCode', 'base', 'amount'], fields: [
        { path: 'classCode', label: 'Class Code', type: 'select', req: true, options: NAMES },
        { path: 'base', label: 'Exposure Base', type: 'select', req: true, options: ['Sales', 'Payroll'], def: 'Sales' },
        { path: 'amount', label: 'Annual Amount ($)', type: 'text', req: true, validate: function (v) { return whole(v, 1, 1000000000) ? '' : 'Annual Amount must be a whole dollar amount greater than 0 (up to 1,000,000,000).' } },
      ] },
    ],

    coverages: [
      { key: 'limit', label: 'Each Occurrence / General Aggregate Limit', type: 'select', money: false, group: 'Limits and Deductible', options: ['1000000/2000000', '2000000/4000000'], def: '1000000/2000000' },
      { key: 'ded', label: 'Deductible per Claim', type: 'select', group: 'Limits and Deductible', options: ['None', '1000', '5000'], def: 'None' },
    ],

    blank: function (acct) {
      return { risk: { business: { legalName: acct ? IC.acctName(acct) : '' } } }
    },

    rate: function (sub) {
      var d = sub.data, cov = d.cov, info = d.info
      var termF = info.term === '6 Months' ? 0.5 : 1, lF = LIMIT[cov.limit] || 1, dF = DEDUCTIBLE[cov.ded] || 1
      var lines = [], prem = 0
      d.risk.classes.forEach(function (c, i) {
        var cl = BY[c.classCode], rt = cl ? cl.rate : 0
        var p = Math.round(num(c.amount) / 1000 * rt * lF * dF * termF * 100) / 100
        prem += p
        lines.push({ vehicle: 'Class ' + (i + 1) + ' - ' + c.classCode + ' (' + c.base + ' $' + commas(num(c.amount)) + ')', parts: [['Premises / operations liability (rate ' + rt.toFixed(2) + ' per $1,000)', p]] })
      })
      var min = MIN_PREMIUM * termF
      if (prem < min) lines.push({ vehicle: 'Minimum premium', parts: [['Minimum premium adjustment (minimum ' + IC.money(min) + ')', min - prem]] })
      var basis = [['Limit (each occurrence / aggregate)', commas(cov.limit.split('/')[0]) + ' / ' + commas(cov.limit.split('/')[1])], ['Limit factor', lF.toFixed(2)], ['Deductible factor (' + cov.ded + ')', dF.toFixed(2)], ['Term factor', termF.toFixed(2)], ['Minimum premium', IC.money(min)]]
      return IC.lobQuote(sub, lines, { basis: basis })
    },

    uw: function (sub) {
      var d = sub.data, out = [], t = total(d)
      d.risk.classes.forEach(function (c, i) {
        var cl = BY[c.classCode]
        if (cl && cl.excluded) out.push({ key: 'U-GL1-c' + i, sev: 'Block Quote', msg: 'Class Code ' + (i + 1) + ' (' + c.classCode + ') is an excluded class and is not eligible.' })
      })
      if (t > 10000000) out.push({ key: 'U-GL2', sev: 'Block Bind', msg: 'Total sales and payroll of ' + IC.money(t) + ' is above $10,000,000.00. Underwriter approval is required.' })
      if (d.risk.business.years !== '' && +d.risk.business.years < 1) out.push({ key: 'U-GL3', sev: 'Block Bind', msg: 'The business has been operating for less than 1 year. Underwriter approval is required.' })
      return out
    },

    summary: function (data) {
      var b = data.risk.business, c = data.cov
      return [['Insured business', b.legalName + ' (' + b.industry + ')'], ['Years in business', b.years], ['Classes', data.risk.classes.length + ' class code' + (data.risk.classes.length === 1 ? '' : 's') + ', exposure ' + IC.money(total(data))],
        ['Each occurrence / aggregate', IC.money(c.limit.split('/')[0]) + ' / ' + IC.money(c.limit.split('/')[1])], ['Deductible per claim', c.ded === 'None' ? 'None' : IC.money(c.ded)]]
    },

    cancelReasons: ['Insured request', 'Business closed', 'Non-payment', 'Underwriting reason', 'Fraud'],

    claim: {
      lossTypes: ['Bodily Injury', 'Property Damage'],
      fields: [
        { path: 'where', label: 'Where It Happened', type: 'select', options: ['Insured premises', 'Customer site', 'Product or completed work'], req: true, api: 'whereItHappened' },
        { path: 'thirdParty', label: 'Third Party Name', type: 'text', req: true, api: 'thirdPartyName' },
      ],
      location: function (data) { return data.risk.business.legalName },
      coverageFor: function (data, type) {
        var ded = data.cov.ded === 'None' ? 0 : num(data.cov.ded)
        if (type === 'Bodily Injury' || type === 'Property Damage') return { ok: true, cov: 'General Liability - Each Occurrence', ded: ded }
        return { ok: false, msg: 'The policy has no coverage for the loss type ' + type + '.' }
      },
      // one third-party exposure; the deductible per claim is on it
      exposures: function (f, data) {
        var ded = data.cov.ded === 'None' ? 0 : num(data.cov.ded)
        return [{ type: f.lossType === 'Bodily Injury' ? 'Third-Party Bodily Injury' : 'Third-Party Property Damage', claimant: (f.thirdParty || '').trim(), cov: 'General Liability - Each Occurrence', ded: ded }]
      },
      summary: function (f) { return [['Where it happened', f.where || ''], ['Third party', (f.thirdParty || '').trim()]] },
      escalate: function (f) { return f.lossType === 'Bodily Injury' },
      // each occurrence limit: a reserve cannot exceed it (the aggregate is not tracked)
      reserveLimit: function (e, data) { return occurrence(data.cov.limit) },
    },
  })
})()
