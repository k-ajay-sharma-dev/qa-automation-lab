// InsureCore PolicyHub: Professional Liability / Errors and Omissions (PL) line of business: claims made against a firm for an error in its
// professional services. Plugs into the line of business engine (contract in the header comment of ic-core.js). Every number below is
// documented in requirements.html, section 24 (PL-VAL, PL-RAT, PL-UWR, PL-CLM).
//
// CLAIMS MADE: the policy covers a claim reported during the policy period for an error made on or after the RETROACTIVE DATE. The claim
// form asks for the Date of the Alleged Error, which must be on or after the retroactive date and not after the loss (claim) date.
;(function () {
  // profession class: label, rate per $1,000 of revenue for the $1,000,000 limit and the $5,000 deductible; excluded = not eligible
  var CLASSES = { Accountant: 1.20, Consultant: 1.50, 'Real estate agent': 1.00, 'Architect or engineer': 2.20, 'IT services': 2.80, Attorney: 3.40, 'Medical practice': 6.00 }
  var EXCLUDED = { 'Medical practice': true }
  var LIMIT = { '500000': 0.80, '1000000': 1.00, '2000000': 1.45 }
  var DEDUCTIBLE = { '2500': 1.10, '5000': 1.00, '10000': 0.90 }
  var TAIL = 300 // Extended Reporting Period, flat for 12 months
  var MIN_PREMIUM = 750
  var TYPES = ['Error or Omission', 'Breach of Contract', 'Negligent Advice']

  function whole(v, lo, hi) { return /^\d{1,12}$/.test(v) && +v >= lo && +v <= hi }
  function num(v) { return Number(v) || 0 }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function f2(n) { return (Math.round(n * 100) / 100).toFixed(2) }
  function claimsFactor(n) { return n === 0 ? 1.00 : n === 1 ? 1.25 : n === 2 ? 1.60 : 2.00 }
  function retroYears(data) {
    var r = IC.parseDate(data.risk.firm.retroDate), e = IC.parseDate(data.info.eff) || IC.today()
    return r ? IC.ageOn(r, e) : 0
  }
  function retroFactor(y) { return y < 1 ? 0.90 : y <= 5 ? 1.00 : 1.10 }

  IC.registerLob({
    name: 'Professional Liability',
    code: 'PL',
    blurb: 'Errors and omissions of a professional firm, claims made with a retroactive date, rated on revenue by profession class',

    qual: [
      { key: 'known', label: 'Is the firm aware of any error or circumstance that could lead to a claim?', block: 'Block Quote', when: 'Yes', msg: 'The firm knows of a circumstance that could lead to a claim. Known circumstances are not insurable: the risk is not eligible.' },
      { key: 'cancelled', label: 'Has professional liability insurance been cancelled or non-renewed in the last 3 years?', block: 'Block Bind', when: 'Yes', msg: 'Professional liability insurance was cancelled or non-renewed in the last 3 years. Underwriter approval is required.' },
    ],

    stepNames: ['Firm', 'Claims History', 'Coverages'],

    sections: [
      { key: 'firm', title: 'Firm', step: 3, fields: [
        { path: 'legalName', label: 'Legal Name', type: 'text', req: true },
        { path: 'profession', label: 'Profession Class', type: 'select', req: true, options: Object.keys(CLASSES) },
        { path: 'revenue', label: 'Annual Revenue ($)', type: 'text', req: true, validate: function (v) { return whole(v, 1, 1000000000) ? '' : 'Annual Revenue must be a whole dollar amount from 1 to 1,000,000,000.' } },
        { path: 'professionals', label: 'Number of Professionals', type: 'text', req: true, validate: function (v) { return whole(v, 1, 9999) ? '' : 'Number of Professionals must be a whole number from 1 to 9,999.' } },
        { path: 'years', label: 'Years in Business', type: 'text', req: true, validate: function (v) { return whole(v, 0, 200) ? '' : 'Years in Business must be a whole number from 0 to 200.' } },
        { path: 'retroDate', label: 'Retroactive Date', type: 'text', req: true, ph: 'MM/DD/YYYY',
          validate: function (v, data) {
            var d = IC.parseDate(v)
            if (!d) return 'Retroactive Date must be in the format MM/DD/YYYY.'
            if (d > (IC.parseDate(data.info.eff) || IC.today())) return 'Retroactive Date cannot be after the policy effective date.'
            return ''
          } },
      ] },
      { key: 'history', title: 'Claims History', step: 4, fields: [
        { path: 'claims5', label: 'Claims in the Last 5 Years', type: 'text', req: true, def: '0', validate: function (v) { return whole(v, 0, 20) ? '' : 'Claims in the Last 5 Years must be a whole number from 0 to 20.' } },
        { path: 'largest', label: 'Largest Claim Paid ($)', type: 'text', req: true, def: '0',
          validate: function (v, data, it) {
            if (!whole(v, 0, 100000000)) return 'Largest Claim Paid must be a whole dollar amount from 0 to 100,000,000.'
            return +it.claims5 === 0 && +v > 0 ? 'Largest Claim Paid must be 0 when there are no claims.' : ''
          } },
        { path: 'priorCover', label: 'Prior Professional Liability Coverage', type: 'select', req: true, options: ['Yes', 'No'], def: 'Yes' },
      ] },
    ],

    coverages: [
      { key: 'limit', label: 'Limit per Claim and Aggregate', type: 'select', money: true, group: 'Limit and Deductible', options: ['500000', '1000000', '2000000'], def: '1000000' },
      { key: 'ded', label: 'Deductible per Claim', type: 'select', money: true, group: 'Limit and Deductible', options: ['2500', '5000', '10000'], def: '5000' },
      { key: 'tail', label: 'Extended Reporting Period', type: 'check', flat: TAIL, group: 'Optional Coverages' },
    ],

    blank: function (acct) { return { risk: { firm: { legalName: acct ? IC.acctName(acct) : '' } } } },

    rate: function (sub) {
      var d = sub.data, f = d.risk.firm, h = d.risk.history, cov = d.cov, termF = d.info.term === '6 Months' ? 0.5 : 1
      var rt = CLASSES[f.profession] || 0, lF = LIMIT[cov.limit] || 1, dF = DEDUCTIBLE[cov.ded] || 1, cF = claimsFactor(num(h.claims5)), yrs = retroYears(d), rF = retroFactor(yrs)
      var prem = Math.round(num(f.revenue) / 1000 * rt * lF * dF * cF * rF * termF * 100) / 100
      var lines = [{ vehicle: 'Professional liability - ' + f.profession + ' (revenue $' + commas(num(f.revenue)) + ')', parts: [['Professional liability (rate ' + f2(rt) + ' per $1,000 of revenue)', prem]] }]
      var sum = prem
      if (cov.tail) { lines.push({ vehicle: 'Policy options', parts: [['Extended Reporting Period', TAIL * termF]] }); sum += TAIL * termF }
      var min = MIN_PREMIUM * termF
      if (sum < min) lines.push({ vehicle: 'Minimum premium', parts: [['Minimum premium adjustment (minimum ' + IC.money(min) + ')', min - sum]] })
      var basis = [['Profession class rate per $1,000 (' + f.profession + ')', f2(rt)], ['Limit factor ($' + commas(cov.limit) + ')', f2(lF)], ['Deductible factor ($' + commas(cov.ded) + ')', f2(dF)], ['Claims history factor (' + h.claims5 + ' claims)', f2(cF)],
        ['Retroactive date factor (' + yrs + ' full years)', f2(rF)], ['Term factor', termF.toFixed(2)], ['Minimum premium', IC.money(min)]]
      return IC.lobQuote(sub, lines, { basis: basis })
    },

    uw: function (sub) {
      var d = sub.data, f = d.risk.firm, h = d.risk.history, out = [], yrs = retroYears(d)
      if (EXCLUDED[f.profession]) out.push({ key: 'U-PL1', sev: 'Block Quote', msg: 'Profession class ' + f.profession + ' is excluded and is not eligible.' })
      if (num(h.claims5) >= 3) out.push({ key: 'U-PL2', sev: 'Block Quote', msg: 'The firm has 3 or more claims in the last 5 years (' + h.claims5 + '). The risk is not eligible.' })
      if (num(h.largest) > 250000) out.push({ key: 'U-PL3', sev: 'Block Bind', msg: 'The largest claim paid of ' + IC.money(num(h.largest)) + ' is above $250,000.00. Underwriter approval is required.' })
      if (num(f.revenue) > 25000000) out.push({ key: 'U-PL4', sev: 'Block Bind', msg: 'Annual revenue of ' + IC.money(num(f.revenue)) + ' is above $25,000,000.00. Underwriter approval is required.' })
      if (IC.parseDate(f.retroDate) && yrs > 10) out.push({ key: 'U-PL5', sev: 'Block Bind', msg: 'The retroactive date is ' + yrs + ' years before the effective date (more than 10). Underwriter approval is required.' })
      return out
    },

    summary: function (data) {
      var f = data.risk.firm, h = data.risk.history, c = data.cov
      return [['Insured firm', f.legalName + ' (' + f.profession + ')'], ['Revenue', IC.money(f.revenue) + ', ' + f.professionals + ' professional' + (f.professionals === '1' ? '' : 's')], ['Retroactive date', f.retroDate],
        ['Claims in the last 5 years', h.claims5], ['Limit per claim and aggregate', IC.money(c.limit)], ['Deductible per claim', IC.money(c.ded)]]
    },

    cancelReasons: ['Insured request', 'Firm closed', 'Non-payment', 'Underwriting reason', 'Fraud'],

    claim: {
      lossTypes: TYPES,
      fields: [
        { path: 'actDate', label: 'Date of the Alleged Error', type: 'text', req: true, ph: 'MM/DD/YYYY', api: 'allegedErrorDate' },
        { path: 'thirdParty', label: 'Claimant Name', type: 'text', req: true, api: 'thirdPartyName' },
        { path: 'form', label: 'Form of the Claim', type: 'select', options: ['Demand letter', 'Lawsuit filed'], req: true, api: 'claimForm' },
      ],
      location: function (data) { return data.risk.firm.legalName },
      coverageFor: function (data, type) {
        return TYPES.indexOf(type) !== -1 ? { ok: true, cov: 'Professional Liability', ded: num(data.cov.ded) } : { ok: false, msg: 'The policy has no coverage for the loss type ' + type + '.' }
      },
      // Indemnity carries the deductible per claim (once, on the first exposure); a lawsuit adds Defense Costs, no deductible.
      exposures: function (f, data) {
        var out = [{ type: 'Indemnity', claimant: (f.thirdParty || '').trim(), cov: 'Professional Liability', ded: num(data.cov.ded) }]
        if (f.form === 'Lawsuit filed') out.push({ type: 'Defense Costs', claimant: (f.thirdParty || '').trim(), cov: 'Defense Costs', ded: 0 })
        return out
      },
      summary: function (f) { return [['Date of the alleged error', f.actDate || ''], ['Claimant', (f.thirdParty || '').trim()], ['Form of the claim', f.form || '']] },
      escalate: function (f) { return f.form === 'Lawsuit filed' },
      validate: function (f, pol) {
        var e = [], a = IC.parseDate(f.actDate), retro = IC.parseDate(pol.data.risk.firm.retroDate), loss = IC.parseDate(f.lossDate)
        if (f.actDate && !a) e.push({ path: 'actDate', msg: 'Date of the Alleged Error must be in the format MM/DD/YYYY.' })
        else if (a && retro && a < retro) e.push({ path: 'actDate', msg: 'The alleged error (' + f.actDate + ') is before the retroactive date (' + pol.data.risk.firm.retroDate + '). The claim is not covered.' })
        else if (a && loss && a > loss) e.push({ path: 'actDate', msg: 'Date of the Alleged Error cannot be after the Loss Date.' })
        return e
      },
      // a reserve cannot exceed the limit; defense costs are capped at 25% of the limit
      reserveLimit: function (e, data) { return e.cov === 'Defense Costs' ? num(data.cov.limit) * 0.25 : num(data.cov.limit) },
    },
  })
})()
