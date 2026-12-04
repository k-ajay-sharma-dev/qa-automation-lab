// InsureCore PolicyHub: Workers' Compensation (WC) line of business: injuries of employees at work, rated on payroll by class code.
// Plugs into the line of business engine (contract in the header comment of ic-core.js). Every number below is documented in
// requirements.html, section 17 (WC-VAL, WC-RAT, WC-UWR, WC-CLM).
// A real WC policy ends with a PREMIUM AUDIT: the final premium follows the actual payroll of the term. InsureCore documents this
// and does not implement it: the premium is estimated on the payroll entered at quote time.
;(function () {
  var ROOFING = '5551 - Roofing'
  var CLASSES = [
    { label: '8810 - Clerical office', rate: 0.25 },
    { label: '8742 - Outside sales', rate: 0.55 },
    { label: '8017 - Retail store', rate: 2.10 },
    { label: '9014 - Janitorial services', rate: 5.60 },
    { label: '7219 - Trucking', rate: 7.40 },
    { label: '5183 - Plumbing', rate: 4.20 },
    { label: '5645 - Carpentry, residential', rate: 9.80 },
    { label: ROOFING, rate: 18.50 },
  ]
  var BY = {}, NAMES = CLASSES.map(function (c) { BY[c.label] = c; return c.label })
  var EXPENSE_CONSTANT = 160 // flat, not affected by the modifier or the term
  var MIN_PREMIUM = 750 // before the expense constant, 12 months (half for 6 months)
  var BODY = ['Head', 'Back', 'Shoulder or arm', 'Hand or wrist', 'Leg or knee', 'Foot', 'Multiple']

  function whole(v, lo, hi) { return /^\d{1,12}$/.test(v) && +v >= lo && +v <= hi }
  function num(v) { return Number(v) || 0 }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function payroll(data) { return data.risk.classes.reduce(function (t, c) { return t + num(c.payroll) }, 0) }
  function mod(data) { return Number(data.risk.employer.mod) || 1 }

  IC.registerLob({
    name: "Workers' Compensation",
    code: 'WC',
    blurb: 'Medical and wage replacement for employees injured at work, rated on payroll by class code (1 to 6 classes)',

    qual: [
      { key: 'cancelled', label: 'Has workers\' compensation insurance been cancelled or non-renewed in the last 3 years?', block: 'Block Bind', when: 'Yes', msg: 'Prior workers\' compensation insurance was cancelled or non-renewed. Underwriter approval is required.' },
      { key: 'otherStates', label: 'Does the employer have employees working in other states?', block: 'Block Bind', when: 'Yes', msg: 'The employer has employees in other states. Underwriter approval is required.' },
    ],

    stepNames: ['Employer', 'Class Codes', 'Coverages'],

    sections: [
      { key: 'employer', title: 'Employer', step: 3, fields: [
        { path: 'legalName', label: 'Legal Name', type: 'text', req: true },
        { path: 'fein', label: 'FEIN', type: 'text', req: true, ph: '12-3456789', max: 10, validate: function (v) { return /^\d{2}-\d{7}$/.test(v) ? '' : 'FEIN must be in the format 12-3456789.' } },
        { path: 'years', label: 'Years in Business', type: 'text', req: true, validate: function (v) { return whole(v, 0, 200) ? '' : 'Years in Business must be a whole number from 0 to 200.' } },
        { path: 'mod', label: 'Experience Modifier (0.70 to 2.00)', type: 'text', req: true, def: '1.00', validate: function (v) { return /^\d\.\d{2}$/.test(v) && +v >= 0.7 && +v <= 2 ? '' : 'Experience Modifier must be between 0.70 and 2.00 with two decimals.' } },
        { path: 'safety', label: 'Written Safety Program in Place', type: 'select', req: true, options: ['Yes', 'No'] },
      ] },
      { key: 'classes', title: 'Class Codes', item: 'Class Code', step: 4, repeating: { min: 1, max: 6 }, columns: ['classCode', 'employees', 'payroll'], fields: [
        { path: 'classCode', label: 'Class Code', type: 'select', req: true, options: NAMES },
        { path: 'employees', label: 'Number of Employees', type: 'text', req: true, validate: function (v) { return whole(v, 1, 9999) ? '' : 'Number of Employees must be a whole number from 1 to 9,999.' } },
        { path: 'payroll', label: 'Annual Payroll ($)', type: 'text', req: true, validate: function (v) { return whole(v, 1, 1000000000) ? '' : 'Annual Payroll must be a whole dollar amount greater than 0 (up to 1,000,000,000).' } },
      ] },
    ],

    coverages: [
      { key: 'employersLiability', label: "Employers' Liability Limit (each accident / disease)", type: 'select', money: false, group: 'Limits', options: ['100000/500000/100000', '500000/500000/500000'], def: '100000/500000/100000' },
    ],

    blank: function (acct) {
      return { risk: { employer: { legalName: acct ? IC.acctName(acct) : '' } } }
    },

    rate: function (sub) {
      var d = sub.data, info = d.info, m = mod(d), termF = info.term === '6 Months' ? 0.5 : 1
      var lines = [], prem = 0
      d.risk.classes.forEach(function (c, i) {
        var cl = BY[c.classCode], rt = cl ? cl.rate : 0
        var p = Math.round(num(c.payroll) / 100 * rt * m * termF * 100) / 100
        prem += p
        lines.push({ vehicle: 'Class ' + (i + 1) + ' - ' + c.classCode + ' (payroll $' + commas(num(c.payroll)) + ', ' + c.employees + ' employees)', parts: [['Workers compensation premium (rate ' + rt.toFixed(2) + ' per $100 of payroll)', p]] })
      })
      var min = MIN_PREMIUM * termF, extra = []
      if (prem < min) extra.push(['Minimum premium adjustment (minimum ' + IC.money(min) + ')', min - prem])
      extra.push(['Expense constant', EXPENSE_CONSTANT])
      lines.push({ vehicle: 'Policy charges', parts: extra })
      var basis = [['Experience modifier', m.toFixed(2)], ['Term factor', termF.toFixed(2)], ['Minimum premium', IC.money(min)], ['Expense constant', IC.money(EXPENSE_CONSTANT)], ['Total payroll', IC.money(payroll(d))]]
      return IC.lobQuote(sub, lines, { basis: basis })
    },

    uw: function (sub) {
      var d = sub.data, e = d.risk.employer, out = [], cl = d.risk.classes, p = payroll(d)
      if (cl.length && cl.every(function (c) { return c.classCode === ROOFING }) && e.safety === 'No') out.push({ key: 'U-WC1', sev: 'Block Quote', msg: 'A roofing-only risk without a written safety program is not eligible.' })
      if (mod(d) > 1.5) out.push({ key: 'U-WC2', sev: 'Block Bind', msg: 'The experience modifier of ' + mod(d).toFixed(2) + ' is above 1.50. Underwriter approval is required.' })
      if (p > 5000000) out.push({ key: 'U-WC3', sev: 'Block Bind', msg: 'Total payroll of ' + IC.money(p) + ' is above $5,000,000.00. Underwriter approval is required.' })
      return out
    },

    summary: function (data) {
      var e = data.risk.employer, c = data.risk.classes
      return [['Employer', e.legalName + ' (FEIN ' + e.fein + ')'], ['Experience modifier', mod(data).toFixed(2)], ['Classes', c.length + ' class code' + (c.length === 1 ? '' : 's') + ', total payroll ' + IC.money(payroll(data))], ["Employers' liability", data.cov.employersLiability]]
    },

    cancelReasons: ['Insured request', 'Business closed', 'Non-payment', 'Underwriting reason', 'Fraud'],

    claim: {
      lossTypes: ['Medical Only', 'Lost Time'],
      fields: [
        { path: 'employee', label: 'Injured Employee', type: 'text', req: true, api: 'employeeName' },
        { path: 'body', label: 'Part of the Body', type: 'select', options: BODY, req: true, api: 'bodyPart' },
        { path: 'days', label: 'Days Away from Work', type: 'text', req: true, api: 'daysAwayFromWork', when: function (f) { return f.lossType === 'Lost Time' } },
      ],
      location: function (data) { return data.risk.employer.legalName },
      coverageFor: function (data, type) {
        if (type === 'Medical Only' || type === 'Lost Time') return { ok: true, cov: 'Part One - Workers Compensation', ded: 0 }
        return { ok: false, msg: 'The policy has no coverage for the loss type ' + type + '.' }
      },
      // no deductible. Medical Only: one Medical exposure. Lost Time: Medical plus Indemnity (wage replacement).
      exposures: function (f, data, ctx) {
        var who = (f.employee || '').trim() || ctx.insured, out = [{ type: 'Medical', claimant: who, cov: 'Part One - Workers Compensation', ded: 0 }]
        if (f.lossType === 'Lost Time') out.push({ type: 'Indemnity (wage replacement)', claimant: who, cov: 'Part One - Workers Compensation', ded: 0 })
        return out
      },
      summary: function (f) {
        var s = [['Injured employee', (f.employee || '').trim()], ['Part of the body', f.body || '']]
        if (f.lossType === 'Lost Time') s.push(['Days away from work', f.days || ''])
        return s
      },
      escalate: function (f) { return f.lossType === 'Lost Time' && num(f.days) > 30 },
      validate: function (f) {
        var e = []
        if (f.lossType === 'Lost Time' && f.days && !whole(f.days, 1, 365)) e.push({ path: 'days', msg: 'Days Away from Work must be a whole number from 1 to 365.' })
        return e
      },
    },
  })
})()
