// InsureCore PolicyHub: Commercial Umbrella (CU) line of business: extra liability for a business above its underlying general liability,
// commercial auto and employers liability policies. Plugs into the line of business engine (contract in the header comment of ic-core.js).
// Every number below is documented in requirements.html, section 22 (CU-VAL, CU-RAT, CU-UWR, CU-CLM).
//
// CLAIM MODEL: same simple model as the Personal Umbrella. The claim form asks which underlying policy type responds; the exposure
// "deductible" is the highest underlying limit of that type, so the umbrella pays only the part of the loss above it.
;(function () {
  var BASE = { '1000000': 600, '2000000': 1000, '5000000': 2200, '10000000': 3450 } // base premium for 12 months by umbrella limit
  var INDUSTRY = { 'Office or professional': 0.80, Retail: 1.00, Restaurant: 1.20, Manufacturing: 1.40, Contractor: 1.80, Transportation: 2.00 }
  var TYPES = ['General Liability', 'Commercial Auto', 'Employers Liability']
  var MINIMUM = { 'General Liability': 1000000, 'Commercial Auto': 1000000, 'Employers Liability': 500000 }
  var MIN_PREMIUM = 500

  function whole(v, lo, hi) { return /^\d{1,12}$/.test(v) && +v >= lo && +v <= hi }
  function num(v) { return Number(v) || 0 }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function f2(n) { return (Math.round(n * 100) / 100).toFixed(2) }
  function revenueFactor(r) { return r <= 1000000 ? 0.90 : r <= 10000000 ? 1.00 : r <= 50000000 ? 1.20 : 1.50 }
  function retention(data, type) {
    return data.risk.underlying.reduce(function (m, u) { return u.policyType === type ? Math.max(m, num(u.liabilityLimit)) : m }, 0)
  }

  IC.registerLob({
    name: 'Commercial Umbrella',
    code: 'CU',
    blurb: 'Extra liability of 1, 2, 5 or 10 million for a business above its underlying general liability, auto and employers liability (1 to 5 underlying policies)',

    qual: [
      { key: 'cancelled', label: 'Has any underlying or umbrella policy of the business been cancelled or non-renewed in the last 3 years?', block: 'Block Bind', when: 'Yes', msg: 'A policy was cancelled or non-renewed in the last 3 years. Underwriter approval is required.' },
      { key: 'claims3', label: 'Has the business had a liability claim of more than $100,000 in the last 3 years?', block: 'Block Bind', when: 'Yes', msg: 'A liability claim of more than $100,000 in the last 3 years was disclosed. Underwriter approval is required.' },
    ],

    stepNames: ['Business', 'Underlying Policies', 'Coverages'],

    sections: [
      { key: 'business', title: 'Business', step: 3, fields: [
        { path: 'legalName', label: 'Legal Name', type: 'text', req: true },
        { path: 'industry', label: 'Industry', type: 'select', req: true, options: Object.keys(INDUSTRY) },
        { path: 'revenue', label: 'Annual Revenue ($)', type: 'text', req: true, validate: function (v) { return whole(v, 1, 1000000000) ? '' : 'Annual Revenue must be a whole dollar amount from 1 to 1,000,000,000.' } },
        { path: 'employees', label: 'Number of Employees', type: 'text', req: true, validate: function (v) { return whole(v, 1, 99999) ? '' : 'Number of Employees must be a whole number from 1 to 99,999.' } },
        { path: 'years', label: 'Years in Business', type: 'text', req: true, validate: function (v) { return whole(v, 0, 200) ? '' : 'Years in Business must be a whole number from 0 to 200.' } },
      ] },
      { key: 'underlying', title: 'Underlying Policies', item: 'Underlying Policy', step: 4, repeating: { min: 1, max: 5 }, columns: ['policyType', 'carrier', 'policyNumber', 'liabilityLimit'], fields: [
        { path: 'policyType', label: 'Policy Type', type: 'select', req: true, options: TYPES },
        { path: 'carrier', label: 'Carrier', type: 'text', req: true },
        { path: 'policyNumber', label: 'Policy Number', type: 'text', req: true, validate: function (v) { return /^[A-Za-z0-9-]{4,20}$/.test(v) ? '' : 'Policy Number must be 4 to 20 letters, digits or dashes.' } },
        { path: 'liabilityLimit', label: 'Each Occurrence Limit ($)', type: 'text', req: true, validate: function (v) { return whole(v, 1, 100000000) ? '' : 'Each Occurrence Limit must be a whole dollar amount greater than 0.' } },
      ] },
    ],

    coverages: [
      { key: 'limit', label: 'Umbrella Liability Limit', type: 'select', money: true, group: 'Limit', options: ['1000000', '2000000', '5000000', '10000000'], def: '1000000' },
    ],

    blank: function (acct) { return { risk: { business: { legalName: acct ? IC.acctName(acct) : '' } } } },

    rate: function (sub) {
      var d = sub.data, b = d.risk.business, cov = d.cov, termF = d.info.term === '6 Months' ? 0.5 : 1
      var base = BASE[cov.limit] || 0, iF = INDUSTRY[b.industry] || 1, rF = revenueFactor(num(b.revenue))
      var prem = Math.round(base * iF * rF * termF * 100) / 100
      var lines = [{ vehicle: 'Commercial umbrella $' + commas(num(cov.limit)), parts: [['Umbrella liability (base ' + IC.money(base) + ' x industry ' + f2(iF) + ' x revenue ' + f2(rF) + ')', prem]] }]
      var min = MIN_PREMIUM * termF
      if (prem < min) lines.push({ vehicle: 'Minimum premium', parts: [['Minimum premium adjustment (minimum ' + IC.money(min) + ')', min - prem]] })
      var basis = [['Base premium (' + commas(num(cov.limit)) + ' limit)', IC.money(base)], ['Industry factor (' + b.industry + ')', f2(iF)], ['Revenue factor ($' + commas(num(b.revenue)) + ')', f2(rF)], ['Term factor', termF.toFixed(2)], ['Minimum premium', IC.money(min)]]
      return IC.lobQuote(sub, lines, { basis: basis })
    },

    uw: function (sub) {
      var d = sub.data, b = d.risk.business, out = [], hasGl = false
      d.risk.underlying.forEach(function (u, i) {
        if (u.policyType === 'General Liability') hasGl = true
        var min = MINIMUM[u.policyType]
        if (min && u.liabilityLimit !== '' && num(u.liabilityLimit) < min) out.push({ key: 'U-CU1-u' + i, sev: 'Block Quote', msg: 'Underlying Policy ' + (i + 1) + ' (' + u.policyType + '): limit of ' + IC.money(num(u.liabilityLimit)) + ' is below the required minimum of ' + IC.money(min) + '.' })
      })
      if (!hasGl) out.push({ key: 'U-CU2', sev: 'Block Quote', msg: 'There is no underlying General Liability policy. The risk is not eligible.' })
      if (num(b.revenue) > 100000000) out.push({ key: 'U-CU3', sev: 'Block Bind', msg: 'Annual revenue of ' + IC.money(num(b.revenue)) + ' is above $100,000,000.00. Underwriter approval is required.' })
      if ((b.industry === 'Contractor' || b.industry === 'Transportation') && num(d.cov.limit) >= 5000000) out.push({ key: 'U-CU4', sev: 'Block Bind', msg: 'A ' + b.industry + ' business with an umbrella limit of 5,000,000 or more. Underwriter approval is required.' })
      if (b.years !== '' && +b.years < 1) out.push({ key: 'U-CU5', sev: 'Block Bind', msg: 'The business has been operating for less than 1 year. Underwriter approval is required.' })
      return out
    },

    summary: function (data) {
      var b = data.risk.business, u = data.risk.underlying
      return [['Insured business', b.legalName + ' (' + b.industry + ')'], ['Umbrella limit', IC.money(data.cov.limit)], ['Annual revenue', IC.money(b.revenue) + ', ' + b.employees + ' employees'],
        ['Underlying policies', u.map(function (p) { return p.policyType + ' ' + IC.money(p.liabilityLimit) }).join(', ')]]
    },

    cancelReasons: ['Insured request', 'Underlying policy lapsed', 'Business closed', 'Non-payment', 'Underwriting reason', 'Fraud'],

    claim: {
      lossTypes: ['Bodily Injury', 'Property Damage'],
      fields: [
        { path: 'underlyingType', label: 'Underlying Policy Involved', type: 'select', options: TYPES, req: true, api: 'underlyingPolicyType' },
        { path: 'thirdParty', label: 'Third Party Name', type: 'text', req: true, api: 'thirdPartyName' },
      ],
      location: function (data) { return data.risk.business.legalName },
      coverageFor: function (data, type) {
        return type === 'Bodily Injury' || type === 'Property Damage' ? { ok: true, cov: 'Umbrella Liability', ded: 0 } : { ok: false, msg: 'The policy has no coverage for the loss type ' + type + '.' }
      },
      // one exposure; its deductible is the limit of the underlying policy that responds (the umbrella pays above it)
      exposures: function (f, data) {
        return [{ type: f.lossType === 'Bodily Injury' ? 'Third-Party Bodily Injury' : 'Third-Party Property Damage', claimant: (f.thirdParty || '').trim(), cov: 'Umbrella Liability', ded: retention(data, f.underlyingType) }]
      },
      summary: function (f) { return [['Underlying policy involved', f.underlyingType || ''], ['Third party', (f.thirdParty || '').trim()]] },
      escalate: function () { return true },
      validate: function (f, pol) {
        var e = []
        if (f.underlyingType && retention(pol.data, f.underlyingType) === 0) e.push({ path: 'underlyingType', msg: 'The policy has no underlying ' + f.underlyingType + ' policy.' })
        return e
      },
      reserveLimit: function (e, data) { return num(data.cov.limit) },
    },
  })
})()
