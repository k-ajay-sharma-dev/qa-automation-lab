// InsureCore PolicyHub: Dwelling Fire / Landlord (DF) line of business: a rented house, the building only, with fair rental value and landlord liability.
// Plugs into the line of business engine (contract in the header comment of ic-core.js). Every number below is documented in
// requirements.html, section 21 (DF-VAL, DF-RAT, DF-UWR, DF-CLM).
;(function () {
  var RATE = { CA: 3.6, TX: 6.5, NY: 4.2, FL: 9.5, IL: 4.6, WA: 3.2 } // base rate per $1,000 of Coverage A for 12 months
  var OTHER_STATE_RATE = 5.0
  var CONSTRUCTION = { Frame: 1.20, Masonry: 1.00, Superior: 0.90 }
  var OCCUPANCY = { 'Tenant occupied': 1.25, 'Short-term rental': 1.60, Vacant: 1.80 }
  var DEDUCTIBLE = { '500': 1.10, '1000': 1.00, '2500': 0.90 }
  var LIABILITY = { None: 0, '100000': 85, '300000': 140 } // flat annual price of the landlord liability
  var MIN_PREMIUM = 250
  var PROPERTY = ['Fire', 'Vandalism', 'Wind/Hail']
  var NEXT_YEAR = new Date().getFullYear() + 1

  function roofFactor(age) { return age <= 10 ? 0.95 : age <= 20 ? 1.0 : 1.2 }
  function classFactor(pc) { return pc <= 3 ? 0.9 : pc <= 6 ? 1.0 : pc <= 8 ? 1.15 : 1.3 }
  function whole(v, lo, hi) { return /^\d{1,9}$/.test(v) && +v >= lo && +v <= hi }
  function num(v) { return Number(v) || 0 }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function suggestA(data) {
    var rc = data.risk.dwelling.replacementCost
    return /^\d+$/.test(rc) && +rc > 0 ? String(Math.round(+rc / 1000) * 1000) : ''
  }
  function pct(cov, p) { return Math.round(num(cov.A) * p * 100) / 100 }

  IC.registerLob({
    name: 'Dwelling Fire',
    code: 'DF',
    blurb: 'A rented house, the building only: fire, vandalism and wind, fair rental value and landlord liability (not owner-occupied)',

    qual: [
      { key: 'ownerOcc', label: 'Does the owner live in the dwelling as the primary residence?', block: 'Block Quote', when: 'Yes', msg: 'The owner lives in the dwelling. The risk is not eligible for Dwelling Fire (use Homeowners).' },
      { key: 'cancelled', label: 'Has property insurance on this dwelling been cancelled or non-renewed in the last 3 years?', block: 'Block Bind', when: 'Yes', msg: 'Property insurance on the dwelling was cancelled or non-renewed in the last 3 years. Underwriter approval is required.' },
    ],

    stepNames: ['Dwelling', 'Occupancy', 'Coverages'],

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
        { path: 'roofAge', label: 'Roof Age (years)', type: 'text', req: true, validate: function (v) { return whole(v, 0, 60) ? '' : 'Roof Age must be a whole number of years from 0 to 60.' } },
        { path: 'replacementCost', label: 'Replacement Cost Estimate ($)', type: 'text', req: true, validate: function (v) { return whole(v, 1, 10000000) ? '' : 'Replacement Cost must be a whole dollar amount from 1 to 10,000,000.' } },
        { path: 'protectionClass', label: 'Fire Protection Class (1 best, 10 worst)', type: 'select', req: true, options: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
      ] },
      { key: 'occupancy', title: 'Occupancy', step: 4, fields: [
        { path: 'type', label: 'Occupancy Type', type: 'select', req: true, options: ['Tenant occupied', 'Short-term rental', 'Vacant'] },
        { path: 'units', label: 'Number of Rented Units', type: 'text', req: true, def: '1', validate: function (v) { return whole(v, 1, 4) ? '' : 'Number of Rented Units must be a whole number from 1 to 4.' } },
        { path: 'rent', label: 'Monthly Rent ($)', type: 'text', req: true, def: '0',
          validate: function (v, data, it) {
            if (!whole(v, 0, 100000)) return 'Monthly Rent must be a whole dollar amount from 0 to 100,000.'
            return it.type === 'Tenant occupied' && +v === 0 ? 'Monthly Rent must be greater than 0 for a Tenant occupied dwelling.' : ''
          } },
        { path: 'vacantMonths', label: 'Months Vacant in the Last 12', type: 'text', req: true, def: '0',
          validate: function (v, data, it) {
            if (!whole(v, 0, 12)) return 'Months Vacant in the Last 12 must be a whole number from 0 to 12.'
            return it.type === 'Vacant' && +v < 1 ? 'Months Vacant in the Last 12 must be at least 1 for a Vacant dwelling.' : ''
          } },
      ] },
    ],

    coverages: [
      { key: 'A', label: 'Coverage A - Dwelling', type: 'text', money: true, group: 'Property Coverages', auto: suggestA },
      { key: 'rent', label: 'Fair Rental Value (20% of A)', type: 'ro', money: true, group: 'Property Coverages', calc: function (cov) { return pct(cov, 0.2) } },
      { key: 'liab', label: 'Landlord Liability', type: 'select', money: true, group: 'Liability and Deductible', options: ['None', '100000', '300000'], def: '100000' },
      { key: 'ded', label: 'All-Peril Deductible', type: 'select', money: true, group: 'Liability and Deductible', options: ['500', '1000', '2500'], def: '1000' },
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
      var d = sub.data, dw = d.risk.dwelling, oc = d.risk.occupancy, cov = d.cov, info = d.info
      var A = num(cov.A), termF = info.term === '6 Months' ? 0.5 : 1
      var base = RATE[info.state] || OTHER_STATE_RATE
      var cF = CONSTRUCTION[dw.construction] || 1, rF = roofFactor(num(dw.roofAge)), pF = classFactor(num(dw.protectionClass))
      var oF = OCCUPANCY[oc.type] || 1, uF = 1 + 0.10 * (Math.max(1, num(oc.units)) - 1), dF = DEDUCTIBLE[cov.ded] || 1
      var main = A / 1000 * base * cF * rF * pF * oF * uF * dF * termF
      var loc = d.risk.location
      var line = { vehicle: 'Dwelling - ' + loc.address + ', ' + loc.city + ' ' + info.state, parts: [['Dwelling fire coverages (A $' + commas(A) + ', ded. $' + cov.ded + ')', main]] }
      var liab = (LIABILITY[cov.liab] || 0) * termF
      if (liab > 0) line.parts.push(['Landlord liability ($' + commas(cov.liab) + ')', liab])
      var lines = [line], sum = Math.round(main * 100) / 100 + Math.round(liab * 100) / 100
      var min = MIN_PREMIUM * termF
      if (sum < min) lines.push({ vehicle: 'Minimum premium', parts: [['Minimum premium adjustment (minimum ' + IC.money(min) + ')', min - sum]] })
      var basis = [['Base state', info.state], ['Base rate per $1,000 of Coverage A', base.toFixed(2)], ['Construction factor (' + dw.construction + ')', cF.toFixed(2)], ['Roof age factor (' + dw.roofAge + ' years)', rF.toFixed(2)],
        ['Protection class factor (class ' + dw.protectionClass + ')', pF.toFixed(2)], ['Occupancy factor (' + oc.type + ')', oF.toFixed(2)], ['Units factor (' + oc.units + ')', uF.toFixed(2)], ['Deductible factor ($' + cov.ded + ')', dF.toFixed(2)],
        ['Term factor', termF.toFixed(2)], ['Minimum premium', IC.money(min)]]
      return IC.lobQuote(sub, lines, { basis: basis })
    },

    uw: function (sub) {
      var d = sub.data, dw = d.risk.dwelling, oc = d.risk.occupancy, out = [], A = num(d.cov.A)
      if (oc.type === 'Vacant' && num(oc.vacantMonths) > 6) out.push({ key: 'U-DF1', sev: 'Block Quote', msg: 'The dwelling was vacant for more than 6 of the last 12 months (' + oc.vacantMonths + '). The risk is not eligible.' })
      if (dw.protectionClass === '10') out.push({ key: 'U-DF2', sev: 'Block Quote', msg: 'Fire protection class 10 is not eligible for Dwelling Fire.' })
      if (dw.yearBuilt && (+dw.yearBuilt || 9999) < 1900) out.push({ key: 'U-DF3', sev: 'Block Quote', msg: 'A dwelling built before 1900 is not eligible.' })
      if (oc.type === 'Short-term rental') out.push({ key: 'U-DF4', sev: 'Block Bind', msg: 'The dwelling is a short-term rental. Underwriter approval is required.' })
      if (A > 750000) out.push({ key: 'U-DF5', sev: 'Block Bind', msg: 'Coverage A of ' + IC.money(A) + ' is above $750,000.00. Underwriter approval is required.' })
      return out
    },

    summary: function (data) {
      var l = data.risk.location, dw = data.risk.dwelling, oc = data.risk.occupancy, c = data.cov
      return [['Property', l.address + ', ' + l.city + ', ' + data.info.state + ' ' + l.zip],
        ['Dwelling', dw.yearBuilt + ', ' + dw.construction + ', ' + commas(dw.sqft) + ' sq ft, roof ' + dw.roofAge + ' years'],
        ['Occupancy', oc.type + ', ' + oc.units + ' unit' + (oc.units === '1' ? '' : 's') + ', rent ' + IC.money(oc.rent) + ' a month'],
        ['Coverage A - Dwelling', IC.money(c.A)], ['Landlord liability', c.liab === 'None' ? 'None' : IC.money(c.liab)], ['All-peril deductible', IC.money(c.ded)]]
    },

    cancelReasons: ['Insured request', 'Sold dwelling', 'Non-payment', 'Underwriting reason', 'Fraud'],

    claim: {
      lossTypes: ['Fire', 'Vandalism', 'Wind/Hail', 'Liability'],
      fields: [
        { path: 'incRent', label: 'Loss of rent also claimed (tenant moved out)', type: 'check', api: 'includeLossOfRent', when: function (f) { return PROPERTY.indexOf(f.lossType) !== -1 } },
        { path: 'injuries', label: 'Injuries', type: 'radio', options: ['Yes', 'No'], req: true, when: function (f) { return f.lossType === 'Liability' } },
        { path: 'thirdParty', label: 'Third Party Name', type: 'text', req: true, api: 'thirdPartyName', when: function (f) { return f.lossType === 'Liability' } },
      ],
      location: function (data) { var l = data.risk.location; return l.address + ', ' + l.city + ' ' + data.info.state },
      coverageFor: function (data, type) {
        if (PROPERTY.indexOf(type) !== -1) return { ok: true, cov: 'Coverage A - Dwelling', ded: num(data.cov.ded) }
        if (type === 'Liability') return data.cov.liab === 'None' ? { ok: false, msg: 'The policy has no Landlord Liability coverage.' } : { ok: true, cov: 'Landlord Liability', ded: 0 }
        return { ok: false, msg: 'The policy has no coverage for the loss type ' + type + '.' }
      },
      // The deductible applies once per loss, on the first exposure (Dwelling Damage). Loss of Rent and Liability have none.
      exposures: function (f, data, ctx) {
        var out = []
        if (PROPERTY.indexOf(f.lossType) !== -1) {
          out.push({ type: 'Dwelling Damage', claimant: ctx.insured, cov: 'Coverage A - Dwelling', ded: num(data.cov.ded) })
          if (f.incRent) out.push({ type: 'Loss of Rent', claimant: ctx.insured, cov: 'Fair Rental Value', ded: 0 })
        } else if (f.lossType === 'Liability') {
          out.push({ type: f.injuries === 'Yes' ? 'Third-Party Bodily Injury' : 'Third-Party Property Damage', claimant: (f.thirdParty || '').trim(), cov: 'Landlord Liability', ded: 0 })
        }
        return out
      },
      summary: function (f) {
        if (f.lossType === 'Liability') return [['Injuries', f.injuries || 'No'], ['Third party', (f.thirdParty || '').trim()]]
        return [['Loss of rent claimed', f.incRent ? 'Yes' : 'No']]
      },
      escalate: function (f) { return f.lossType === 'Liability' && f.injuries === 'Yes' },
      // a reserve cannot exceed the limit of the coverage of the exposure
      reserveLimit: function (e, data) {
        if (e.cov === 'Coverage A - Dwelling') return num(data.cov.A)
        if (e.cov === 'Fair Rental Value') return pct(data.cov, 0.2)
        if (e.cov === 'Landlord Liability') return num(data.cov.liab)
        return null
      },
    },
  })
})()
