// InsureCore PolicyHub: Homeowners (HO-3 style) line of business. The reference implementation of the LOB definition contract.
// The contract is documented in the header comment of the line of business engine in ic-core.js. Every number below is
// documented in requirements.html, section 14 (HO-RAT, HO-UWR, HO-VAL, HO-CLM).
;(function () {
  var HO_RATE = { CA: 3.2, TX: 6.0, NY: 3.8, FL: 8.5, IL: 4.1, WA: 2.9 } // base rate per $1,000 of Coverage A for 12 months
  var OTHER_STATE_RATE = 4.5
  var CONSTRUCTION = { Frame: 1.15, Masonry: 1.0, Superior: 0.9 }
  var DEDUCTIBLE = { '500': 1.1, '1000': 1.0, '2500': 0.9 }
  var LIABILITY = { '100000': 1.0, '300000': 1.1, '500000': 1.2 }
  var ALARM = 0.95, SPRINKLER = 0.92
  var AREAS = ['Kitchen', 'Bathroom', 'Living areas', 'Bedroom', 'Basement', 'Attic', 'Roof', 'Garage', 'Exterior or yard', 'Whole house']
  var PROPERTY = ['Fire', 'Water Damage', 'Wind/Hail']

  function roofFactor(age) { return age <= 10 ? 0.95 : age <= 20 ? 1.0 : 1.2 }
  function classFactor(pc) { return pc <= 3 ? 0.9 : pc <= 6 ? 1.0 : pc <= 8 ? 1.15 : 1.3 }
  function whole(v, lo, hi) { return /^\d{1,9}$/.test(v) && +v >= lo && +v <= hi }
  function num(v) { return Number(v) || 0 }
  function suggestA(data) {
    var rc = data.risk.dwelling.replacementCost
    return /^\d+$/.test(rc) && +rc > 0 ? String(Math.round(+rc / 1000) * 1000) : ''
  }
  function pct(cov, p) { return Math.round(num(cov.A) * p * 100) / 100 }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  var NEXT_YEAR = new Date().getFullYear() + 1

  IC.registerLob({
    name: 'Homeowners',
    code: 'HO',
    blurb: 'HO-3 owner-occupied house: dwelling, other structures, personal property, loss of use and personal liability',

    qual: [
      { key: 'primary', label: 'Is the home the applicant\'s primary residence?', block: 'Block Bind', when: 'No', msg: 'The home is not the applicant\'s primary residence. Underwriter approval is required.' },
      { key: 'business', label: 'Is a business operated from the home?', block: 'Block Quote', when: 'Yes', msg: 'A business is operated from the home. The risk is not eligible for Homeowners.' },
      { key: 'pool', label: 'Is there a swimming pool or a trampoline on the premises?', block: 'Block Bind', when: 'Yes', msg: 'A swimming pool or trampoline is on the premises. Underwriter approval is required.' },
    ],

    stepNames: ['Dwelling', 'Protection', 'Coverages'],

    sections: [
      { key: 'location', title: 'Location', step: 3, fields: [
        { path: 'address', label: 'Street Address', type: 'text', req: true },
        { path: 'city', label: 'City', type: 'text', req: true },
        { path: 'zip', label: 'ZIP Code', type: 'text', req: true, max: 5, validate: function (v) { return /^\d{5}$/.test(v) ? '' : 'ZIP Code must be 5 digits.' } },
      ] },
      { key: 'dwelling', title: 'Dwelling', step: 3, fields: [
        { path: 'yearBuilt', label: 'Year Built', type: 'text', req: true, ph: 'YYYY', validate: function (v) { return /^\d{4}$/.test(v) && +v >= 1850 && +v <= NEXT_YEAR ? '' : 'Year Built must be between 1850 and ' + NEXT_YEAR + '.' } },
        { path: 'construction', label: 'Construction', type: 'select', req: true, options: ['Frame', 'Masonry', 'Superior'] },
        { path: 'sqft', label: 'Square Feet', type: 'text', req: true, validate: function (v) { return whole(v, 300, 20000) ? '' : 'Square Feet must be a whole number from 300 to 20,000.' } },
        { path: 'stories', label: 'Stories', type: 'text', req: true, validate: function (v) { return whole(v, 1, 4) ? '' : 'Stories must be a whole number from 1 to 4.' } },
        { path: 'roofAge', label: 'Roof Age (years)', type: 'text', req: true, validate: function (v) { return whole(v, 0, 60) ? '' : 'Roof Age must be a whole number of years from 0 to 60.' } },
        { path: 'roofType', label: 'Roof Type', type: 'select', req: true, options: ['Asphalt', 'Tile', 'Metal'] },
        { path: 'replacementCost', label: 'Replacement Cost Estimate ($)', type: 'text', req: true, validate: function (v) { return whole(v, 1, 10000000) ? '' : 'Replacement Cost must be a whole dollar amount from 1 to 10,000,000.' } },
        { path: 'claims5', label: 'Claims in the Last 5 Years', type: 'text', req: true, def: '0', validate: function (v) { return /^\d{1,2}$/.test(v) ? '' : 'Claims in the Last 5 Years must be a whole number of 0 or more.' } },
      ] },
      { key: 'protection', title: 'Protection', step: 4, fields: [
        { path: 'protectionClass', label: 'Fire Protection Class (1 best, 10 worst)', type: 'select', req: true, options: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
        { path: 'fireDistance', label: 'Distance to Fire Station (miles)', type: 'text', req: true, validate: function (v) { return /^\d{1,2}(\.\d)?$/.test(v) && +v <= 20 ? '' : 'Distance to Fire Station must be a number of miles from 0 to 20.' } },
        { path: 'alarm', label: 'Central Alarm (fire and burglar)', type: 'select', req: true, options: ['Yes', 'No'] },
        { path: 'sprinkler', label: 'Sprinkler System', type: 'select', req: true, options: ['Yes', 'No'] },
      ] },
    ],

    coverages: [
      { key: 'A', label: 'Coverage A - Dwelling', type: 'text', money: true, group: 'Property Coverages', auto: suggestA },
      { key: 'B', label: 'Coverage B - Other Structures (10% of A)', type: 'ro', money: true, group: 'Property Coverages', calc: function (cov) { return pct(cov, 0.1) } },
      { key: 'C', label: 'Coverage C - Personal Property (50% of A)', type: 'ro', money: true, group: 'Property Coverages', calc: function (cov) { return pct(cov, 0.5) } },
      { key: 'D', label: 'Coverage D - Loss of Use (20% of A)', type: 'ro', money: true, group: 'Property Coverages', calc: function (cov) { return pct(cov, 0.2) } },
      { key: 'E', label: 'Coverage E - Personal Liability', type: 'select', money: true, group: 'Liability and Deductible', options: ['100000', '300000', '500000'], def: '100000' },
      { key: 'F', label: 'Coverage F - Medical Payments', type: 'select', money: true, group: 'Liability and Deductible', options: ['1000', '5000'], def: '1000' },
      { key: 'ded', label: 'All-Peril Deductible', type: 'select', money: true, group: 'Liability and Deductible', options: ['500', '1000', '2500'], def: '1000' },
      { key: 'waterBackup', label: 'Water Backup', type: 'check', flat: 75, group: 'Optional Coverages' },
      { key: 'jewelry', label: 'Scheduled Jewelry', type: 'check', flat: 120, group: 'Optional Coverages' },
      { key: 'ordinance', label: 'Ordinance or Law', type: 'check', flat: 60, group: 'Optional Coverages' },
    ],

    blank: function (acct) {
      return { risk: { location: { address: acct ? acct.addr : '', city: acct ? acct.city : '', zip: acct ? acct.zip : '' } } }
    },

    validate: function (sub, step) {
      var e = []
      if (step !== 5) return e
      var a = sub.data.cov.A, rc = sub.data.risk.dwelling.replacementCost
      if (!/^\d+$/.test(String(a)) || +a <= 0) e.push({ path: 'cov.A', msg: 'Coverages: Coverage A must be a whole dollar amount greater than 0.' })
      else if (/^\d+$/.test(rc) && +rc > 0) {
        var lo = Math.round(+rc * 0.8 * 100) / 100, hi = Math.round(+rc * 1.25 * 100) / 100
        if (+a < lo - 0.0001 || +a > hi + 0.0001) e.push({ path: 'cov.A', msg: 'Coverages: Coverage A must be between 80% and 125% of the replacement cost ($' + commas(lo) + ' to $' + commas(hi) + ').' })
      }
      return e
    },

    rate: function (sub) {
      var d = sub.data, dw = d.risk.dwelling, pr = d.risk.protection, cov = d.cov, info = d.info
      var A = num(cov.A), termF = info.term === '6 Months' ? 0.5 : 1
      var base = HO_RATE[info.state] || OTHER_STATE_RATE
      var cF = CONSTRUCTION[dw.construction] || 1, rF = roofFactor(num(dw.roofAge)), pF = classFactor(num(pr.protectionClass))
      var aF = pr.alarm === 'Yes' ? ALARM : 1, sF = pr.sprinkler === 'Yes' ? SPRINKLER : 1
      var dF = DEDUCTIBLE[cov.ded] || 1, lF = LIABILITY[cov.E] || 1
      var main = A / 1000 * base * cF * rF * pF * aF * sF * dF * lF * termF
      var parts = [['Homeowners coverages A-F (A $' + commas(A) + ', ded. $' + cov.ded + ', liability $' + commas(cov.E) + ')', main]]
      ;[['waterBackup', 'Water Backup', 75], ['jewelry', 'Scheduled Jewelry', 120], ['ordinance', 'Ordinance or Law', 60]].forEach(function (o) { if (cov[o[0]]) parts.push([o[1], o[2] * termF]) })
      var loc = d.risk.location
      var basis = [['Base state', info.state], ['Base rate per $1,000 of Coverage A', base.toFixed(2)], ['Construction factor (' + dw.construction + ')', cF.toFixed(2)], ['Roof age factor (' + dw.roofAge + ' years)', rF.toFixed(2)],
        ['Protection class factor (class ' + pr.protectionClass + ')', pF.toFixed(2)], ['Alarm factor', aF.toFixed(2)], ['Sprinkler factor', sF.toFixed(2)], ['Deductible factor ($' + cov.ded + ')', dF.toFixed(2)], ['Liability factor ($' + commas(cov.E) + ')', lF.toFixed(2)], ['Term factor', termF.toFixed(2)]]
      return IC.lobQuote(sub, [{ vehicle: 'Dwelling - ' + loc.address + ', ' + loc.city + ' ' + info.state, parts: parts }], { basis: basis })
    },

    uw: function (sub) {
      var d = sub.data, dw = d.risk.dwelling, pr = d.risk.protection, out = [], A = num(d.cov.A)
      if (pr.protectionClass === '10') out.push({ key: 'U-HO1', sev: 'Block Quote', msg: 'Fire protection class 10 is not eligible for Homeowners.' })
      if (dw.yearBuilt && (+dw.yearBuilt || 9999) < 1900) out.push({ key: 'U-HO2', sev: 'Block Quote', msg: 'A home built before 1900 is not eligible.' })
      if (num(dw.roofAge) > 30 && dw.roofType === 'Asphalt') out.push({ key: 'U-HO3', sev: 'Block Quote', msg: 'An Asphalt roof older than 30 years is not eligible.' })
      if (num(dw.claims5) >= 3) out.push({ key: 'U-HO4', sev: 'Block Bind', msg: 'The home has 3 or more claims in the last 5 years. Underwriter approval is required.' })
      if (A > 1000000 || (A > 0 && A < 100000)) out.push({ key: 'U-HO5', sev: 'Block Bind', msg: 'Coverage A of ' + IC.money(A) + ' is outside the range of $100,000.00 to $1,000,000.00. Underwriter approval is required.' })
      if (pr.fireDistance && num(pr.fireDistance) > 10) out.push({ key: 'U-HO6', sev: 'Block Bind', msg: 'The home is more than 10 miles from a fire station. Underwriter approval is required.' })
      return out
    },

    summary: function (data) {
      var l = data.risk.location, dw = data.risk.dwelling, c = data.cov
      return [['Property', l.address + ', ' + l.city + ', ' + data.info.state + ' ' + l.zip],
        ['Dwelling', dw.yearBuilt + ', ' + dw.construction + ', ' + commas(dw.sqft) + ' sq ft, ' + dw.stories + ' story, ' + dw.roofType + ' roof ' + dw.roofAge + ' years'],
        ['Coverage A - Dwelling', IC.money(c.A)], ['All-peril deductible', IC.money(c.ded)], ['Personal liability (E)', IC.money(c.E)]]
    },

    cancelReasons: ['Insured request', 'Sold home', 'Non-payment', 'Underwriting reason', 'Fraud'],

    claim: {
      lossTypes: ['Fire', 'Water Damage', 'Theft', 'Wind/Hail', 'Liability'],
      fields: [
        { path: 'area', label: 'Part of the Home Affected', type: 'select', options: AREAS, req: true, api: 'areaOfHome', when: function (f) { return f.lossType && f.lossType !== 'Liability' } },
        { path: 'incC', label: 'Personal property also damaged (C)', type: 'check', api: 'includePersonalProperty', when: function (f) { return PROPERTY.indexOf(f.lossType) !== -1 } },
        { path: 'incD', label: 'Home not livable (D, Loss of Use)', type: 'check', api: 'includeLossOfUse', when: function (f) { return PROPERTY.indexOf(f.lossType) !== -1 } },
        { path: 'injuries', label: 'Injuries', type: 'radio', options: ['Yes', 'No'], req: true, when: function (f) { return f.lossType === 'Liability' } },
        { path: 'thirdParty', label: 'Third Party Name', type: 'text', req: true, api: 'thirdPartyName', when: function (f) { return f.lossType === 'Liability' } },
      ],
      location: function (data) { var l = data.risk.location; return l.address + ', ' + l.city + ' ' + data.info.state },
      coverageFor: function (data, type) {
        var ded = num(data.cov.ded)
        if (PROPERTY.indexOf(type) !== -1) return { ok: true, cov: 'Coverage A - Dwelling', ded: ded }
        if (type === 'Theft') return { ok: true, cov: 'Coverage C - Personal Property', ded: ded }
        if (type === 'Liability') return { ok: true, cov: 'Coverage E - Personal Liability', ded: 0 }
        return { ok: false, msg: 'The policy has no coverage for the loss type ' + type + '.' }
      },
      // The all-peril deductible applies once per loss: on the first exposure (Dwelling, or Personal Property for theft).
      exposures: function (f, data, ctx) {
        var ded = num(data.cov.ded), out = []
        if (PROPERTY.indexOf(f.lossType) !== -1) {
          out.push({ type: 'Dwelling Damage', claimant: ctx.insured, cov: 'Coverage A - Dwelling', ded: ded })
          if (f.incC) out.push({ type: 'Personal Property Damage', claimant: ctx.insured, cov: 'Coverage C - Personal Property', ded: 0 })
          if (f.incD) out.push({ type: 'Loss of Use', claimant: ctx.insured, cov: 'Coverage D - Loss of Use', ded: 0 })
        } else if (f.lossType === 'Theft') {
          out.push({ type: 'Personal Property Damage', claimant: ctx.insured, cov: 'Coverage C - Personal Property', ded: ded })
        } else if (f.lossType === 'Liability') {
          out.push({ type: f.injuries === 'Yes' ? 'Third-Party Bodily Injury' : 'Third-Party Property Damage', claimant: (f.thirdParty || '').trim(), cov: 'Coverage E - Personal Liability', ded: 0 })
        }
        return out
      },
      summary: function (f) {
        var s = []
        if (f.lossType === 'Liability') { s.push(['Injuries', f.injuries || 'No']); s.push(['Third party', (f.thirdParty || '').trim()]) }
        else {
          s.push(['Part of the home', f.area || ''])
          if (PROPERTY.indexOf(f.lossType) !== -1) { s.push(['Personal property claimed', f.incC ? 'Yes' : 'No']); s.push(['Loss of use claimed', f.incD ? 'Yes' : 'No']) }
        }
        return s
      },
      escalate: function (f) { return f.lossType === 'Liability' && f.injuries === 'Yes' },
    },
  })
})()
