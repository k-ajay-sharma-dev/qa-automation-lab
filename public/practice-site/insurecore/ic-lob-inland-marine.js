// InsureCore PolicyHub: Inland Marine (IM) line of business: movable property (equipment, cameras, instruments, jewelry, electronics)
// insured item by item on a schedule, with a value, a class and the location of use. Plugs into the line of business engine (contract in the
// header comment of ic-core.js). Every number below is documented in requirements.html, section 23 (IM-VAL, IM-RAT, IM-UWR, IM-CLM).
//
// CLAIM MODEL: the claim names the scheduled item (1 to 20). The reserve of the exposure cannot exceed the scheduled value of that item.
// The item number is kept in the summary of the claim (c.extra, row "Item affected (number)"), which the reserve limit hook reads.
;(function () {
  var CLASSES = { 'Contractors equipment': 1.80, 'Cameras and media': 1.10, 'Musical instruments': 0.90, 'Jewelry and watches': 2.50, 'Computers and electronics': 1.40 } // rate per $100 of value
  var LOCATION = { 'Fixed location': 0.80, 'Job sites': 1.00, 'In transit': 1.30, 'Away from premises': 1.50 }
  var STORAGE = { 'Locked building': 1.00, 'Locked vehicle': 1.20, 'Open or unsecured': 1.50 }
  var VALUATION = { 'Actual Cash Value': 1.00, 'Replacement Cost': 1.15 }
  var DEDUCTIBLE = { '100': 1.15, '250': 1.00, '500': 0.92, '1000': 0.85 }
  var RENTED = 150
  var MIN_PREMIUM = 150
  var LOSSES = ['Theft', 'Accidental Damage', 'Damage in Transit']
  var ITEM_NO = []; for (var n = 1; n <= 20; n++) ITEM_NO.push(String(n))

  function whole(v, lo, hi) { return /^\d{1,12}$/.test(v) && +v >= lo && +v <= hi }
  function num(v) { return Number(v) || 0 }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function total(data) { return data.risk.items.reduce(function (t, i) { return t + num(i.value) }, 0) }
  function itemNo(claim) {
    var r = (claim.extra || []).filter(function (x) { return x[0] === 'Item affected (number)' })[0]
    return r ? +r[1] : 0
  }

  IC.registerLob({
    name: 'Inland Marine',
    code: 'IM',
    blurb: 'Movable property insured item by item on a schedule: equipment, cameras, instruments, jewelry and electronics (1 to 20 items)',

    qual: [
      { key: 'loss3', label: 'Has the business had a theft or damage loss of more than $10,000 to this kind of property in the last 3 years?', block: 'Block Bind', when: 'Yes', msg: 'A loss of more than $10,000 to movable property in the last 3 years was disclosed. Underwriter approval is required.' },
      { key: 'water', label: 'Is any item used on or in the water or in an aircraft?', block: 'Block Quote', when: 'Yes', msg: 'Items used on the water or in an aircraft are not eligible for Inland Marine.' },
    ],

    stepNames: ['Insured', 'Scheduled Items', 'Coverages'],

    sections: [
      { key: 'insured', title: 'Insured', step: 3, fields: [
        { path: 'legalName', label: 'Legal Name', type: 'text', req: true },
        { path: 'businessType', label: 'Type of Business', type: 'select', req: true, options: ['Contractor', 'Photographer or media', 'Jeweler', 'Farm or landscaping', 'Other'] },
        { path: 'years', label: 'Years in Business', type: 'text', req: true, validate: function (v) { return whole(v, 0, 200) ? '' : 'Years in Business must be a whole number from 0 to 200.' } },
        { path: 'storage', label: 'Where the Property Is Stored When Not in Use', type: 'select', req: true, options: Object.keys(STORAGE), def: 'Locked building' },
      ] },
      { key: 'items', title: 'Scheduled Items', item: 'Item', step: 4, repeating: { min: 1, max: 20 }, columns: ['description', 'itemClass', 'value', 'location'], fields: [
        { path: 'description', label: 'Description', type: 'text', req: true },
        { path: 'serial', label: 'Serial Number', type: 'text', req: true,
          validate: function (v, data, it) {
            if (!/^[A-Za-z0-9-]{3,30}$/.test(v)) return 'Serial Number must be 3 to 30 letters, digits or dashes.'
            var list = data.risk.items || [], me = list.indexOf(it)
            for (var j = 0; j < me; j++) if (String(list[j].serial).toUpperCase() === v.toUpperCase()) return 'Serial Number is the same as Item ' + (j + 1) + '.'
            return ''
          } },
        { path: 'itemClass', label: 'Item Class', type: 'select', req: true, options: Object.keys(CLASSES) },
        { path: 'value', label: 'Scheduled Value ($)', type: 'text', req: true, validate: function (v) { return whole(v, 100, 500000) ? '' : 'Scheduled Value must be a whole dollar amount from 100 to 500,000.' } },
        { path: 'location', label: 'Location of Use', type: 'select', req: true, options: Object.keys(LOCATION), def: 'Fixed location' },
      ] },
    ],

    coverages: [
      { key: 'valuation', label: 'Valuation', type: 'select', group: 'Valuation and Deductible', options: Object.keys(VALUATION), def: 'Actual Cash Value' },
      { key: 'ded', label: 'Deductible per Loss', type: 'select', money: true, group: 'Valuation and Deductible', options: ['100', '250', '500', '1000'], def: '250' },
      { key: 'rented', label: 'Rented or Borrowed Equipment', type: 'check', flat: RENTED, group: 'Optional Coverages' },
    ],

    blank: function (acct) { return { risk: { insured: { legalName: acct ? IC.acctName(acct) : '' } } } },

    rate: function (sub) {
      var d = sub.data, ins = d.risk.insured, cov = d.cov, termF = d.info.term === '6 Months' ? 0.5 : 1
      var sF = STORAGE[ins.storage] || 1, vF = VALUATION[cov.valuation] || 1, dF = DEDUCTIBLE[cov.ded] || 1
      var lines = [], sum = 0
      d.risk.items.forEach(function (it, i) {
        var rt = CLASSES[it.itemClass] || 0, lF = LOCATION[it.location] || 1
        var p = Math.round(num(it.value) / 100 * rt * lF * sF * vF * dF * termF * 100) / 100
        sum += p
        lines.push({ vehicle: 'Item ' + (i + 1) + ' - ' + it.description + ' (' + it.itemClass + ', $' + commas(num(it.value)) + ', ' + it.location + ')', parts: [['Scheduled item (rate ' + rt.toFixed(2) + ' per $100, location ' + lF.toFixed(2) + ')', p]] })
      })
      if (cov.rented) { lines.push({ vehicle: 'Policy options', parts: [['Rented or borrowed equipment', RENTED * termF]] }); sum += RENTED * termF }
      var min = MIN_PREMIUM * termF
      if (sum < min) lines.push({ vehicle: 'Minimum premium', parts: [['Minimum premium adjustment (minimum ' + IC.money(min) + ')', min - sum]] })
      var basis = [['Storage factor (' + ins.storage + ')', sF.toFixed(2)], ['Valuation factor (' + cov.valuation + ')', vF.toFixed(2)], ['Deductible factor ($' + cov.ded + ')', dF.toFixed(2)], ['Term factor', termF.toFixed(2)],
        ['Minimum premium', IC.money(min)], ['Total scheduled value', IC.money(total(d))]]
      return IC.lobQuote(sub, lines, { basis: basis })
    },

    uw: function (sub) {
      var d = sub.data, out = [], t = total(d)
      d.risk.items.forEach(function (it, i) {
        if (num(it.value) > 250000) out.push({ key: 'U-IM1-i' + i, sev: 'Block Quote', msg: 'Item ' + (i + 1) + ' (' + it.description + ') has a value of ' + IC.money(num(it.value)) + ', above $250,000.00. A single item above that value is not eligible.' })
        if (it.itemClass === 'Jewelry and watches' && num(it.value) > 25000 && (it.location === 'In transit' || it.location === 'Away from premises')) out.push({ key: 'U-IM4-i' + i, sev: 'Block Bind', msg: 'Item ' + (i + 1) + ' is jewelry or a watch above $25,000.00 used ' + it.location.toLowerCase() + '. Underwriter approval is required.' })
      })
      if (t > 1000000) out.push({ key: 'U-IM2', sev: 'Block Bind', msg: 'Total scheduled value of ' + IC.money(t) + ' is above $1,000,000.00. Underwriter approval is required.' })
      if (d.risk.insured.storage === 'Open or unsecured') out.push({ key: 'U-IM3', sev: 'Block Bind', msg: 'The property is stored in an open or unsecured place. Underwriter approval is required.' })
      return out
    },

    summary: function (data) {
      var i = data.risk.insured, c = data.cov, n = data.risk.items.length
      return [['Insured business', i.legalName + ' (' + i.businessType + ')'], ['Storage', i.storage], ['Scheduled items', n + ' item' + (n === 1 ? '' : 's') + ', total value ' + IC.money(total(data))],
        ['Valuation', c.valuation], ['Deductible per loss', IC.money(c.ded)]]
    },

    cancelReasons: ['Insured request', 'Sold the equipment', 'Non-payment', 'Underwriting reason', 'Fraud'],

    claim: {
      lossTypes: LOSSES,
      fields: [
        { path: 'itemNo', label: 'Scheduled Item Affected (number)', type: 'select', options: ITEM_NO, req: true, api: 'itemNumber' },
        { path: 'policeNo', label: 'Police Report Number', type: 'text', req: true, api: 'policeReportNumber', when: function (f) { return f.lossType === 'Theft' } },
      ],
      location: function (data) { return data.risk.insured.legalName },
      coverageFor: function (data, type) {
        return LOSSES.indexOf(type) !== -1 ? { ok: true, cov: 'Scheduled Property', ded: num(data.cov.ded) } : { ok: false, msg: 'The policy has no coverage for the loss type ' + type + '.' }
      },
      // one exposure for the scheduled item, with the deductible per loss
      exposures: function (f, data, ctx) {
        var t = f.lossType === 'Theft' ? 'Theft of Item' : f.lossType === 'Damage in Transit' ? 'Item Damage in Transit' : 'Item Damage'
        return [{ type: t, claimant: ctx.insured, cov: 'Scheduled Property', ded: num(data.cov.ded) }]
      },
      summary: function (f) {
        var s = [['Item affected (number)', f.itemNo || '']]
        if (f.lossType === 'Theft') s.push(['Police report', (f.policeNo || '').trim()])
        return s
      },
      escalate: function (f) { return f.lossType === 'Theft' },
      validate: function (f, pol) {
        var e = [], n = pol.data.risk.items.length
        if (f.itemNo && +f.itemNo > n) e.push({ path: 'itemNo', msg: 'Scheduled Item Affected must be between 1 and ' + n + ' (the policy has ' + n + ' item' + (n === 1 ? '' : 's') + ').' })
        if (f.lossType === 'Theft' && f.policeNo && !/^[A-Za-z0-9-]{4,20}$/.test(f.policeNo.trim())) e.push({ path: 'policeNo', msg: 'Police Report Number must be 4 to 20 letters, digits or dashes.' })
        return e
      },
      // a reserve cannot exceed the scheduled value of the item of the claim
      reserveLimit: function (e, data, claim) {
        var it = data.risk.items[itemNo(claim) - 1]
        return it ? num(it.value) : null
      },
    },
  })
})()
