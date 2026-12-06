// Robustness: no catastrophic backtracking, no exceptions on arbitrary strings, and
// agreement with independent oracles (node:net, Date) on seeded random input.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isIPv4, isIPv6 } from 'node:net'
import * as v from '../dist/valimini.js'

// Deterministic generator so a failure is reproducible.
function random(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pick = (next, alphabet) => alphabet[Math.floor(next() * alphabet.length)]
const randomString = (next, alphabet, max) =>
  Array.from({ length: Math.floor(next() * (max + 1)) }, () => pick(next, alphabet)).join('')

const ruleSet = () => ({
  email: v.email(), koreanTelephone: v.koreanTelephone(), koreanMobile: v.koreanMobile(), koreanPhone: v.koreanPhone(),
  koreanRepresentativeNumber: v.koreanRepresentativeNumber(), koreanTollFreeNumber: v.koreanTollFreeNumber(),
  koreanContactNumber: v.koreanContactNumber(), koreanFax: v.koreanFax(), koreanPostalCode: v.koreanPostalCode(),
  koreanBusinessRegistrationNumber: v.koreanBusinessRegistrationNumber(),
  koreanCorporateRegistrationNumber: v.koreanCorporateRegistrationNumber({ legacyChecksum: true }),
  number: v.number({ allowString: true, thousandsSeparator: ',' }), integer: v.integer({ allowString: true }),
  min: v.min(1, { allowString: true, exactDecimal: true }), between: v.between(-1, 1, { allowString: true, exactDecimal: true }),
  url: v.url(), date: v.date(), time: v.time({ seconds: true }), datetime: v.datetime({ seconds: true }),
  uuid: v.uuid(), ipv4: v.ipv4(), ipv6: v.ipv6(), alpha: v.alpha(), alphanumeric: v.alphanumeric(),
  koreanResidentRegistrationNumber: v.koreanResidentRegistrationNumber({ checksum: true }),
  koreanForeignerRegistrationNumber: v.koreanForeignerRegistrationNumber({ checksum: true }),
  koreanVehiclePlate: v.koreanVehiclePlate(), koreanBankAccountNumber: v.koreanBankAccountNumber(),
})

test('no string rule takes noticeable time on long adversarial input', () => {
  const size = 50_000
  const attacks = [
    'a'.repeat(size), '.'.repeat(size), '-'.repeat(size), '1'.repeat(size), ':'.repeat(size), 'f'.repeat(size),
    'a@'.repeat(size / 2), 'a.'.repeat(size / 2), `a@${'a-'.repeat(size / 2)}`, `a@${'a'.repeat(60)}.${'a'.repeat(60)}.`.repeat(size / 130) + '!',
    '1-'.repeat(size / 2), '1,'.repeat(size / 2), `http://${'a.'.repeat(size / 2)}!`, `2026-01-01T${'1'.repeat(size)}`,
    '1:'.repeat(size / 2) + 'g', ':'.repeat(size) + '1', '1.'.repeat(size / 2), '서울'.repeat(size / 2), ' '.repeat(size),
  ]
  for (const [name, rule] of Object.entries(ruleSet())) {
    const started = performance.now()
    for (const input of attacks) rule.test(input, {})
    const elapsed = performance.now() - started
    assert.ok(elapsed < 1000, `${name} took ${elapsed.toFixed(0)}ms for ${attacks.length} inputs`)
  }
})

test('rules never throw and always return a boolean for arbitrary values', () => {
  const next = random(20260101)
  const alphabet = [...'abcXYZ019 .,:-+/@%_T한글\n\t', '\u0000', '\uD83D', '\u{1F600}', 'e', '١']
  const odd = [undefined, null, 0, -0, 1.5, NaN, Infinity, true, false, {}, [], [''], Symbol.iterator, 10n, () => 1, new Date(0)]
  for (const [name, rule] of Object.entries(ruleSet())) {
    for (let index = 0; index < 400; index++) {
      const value = index < odd.length ? odd[index] : randomString(next, alphabet, 40)
      const result = rule.test(value, {})
      assert.equal(typeof result, 'boolean', `${name}(${String(value)})`)
    }
  }
})

test('ipv4 and ipv6 agree with node:net on random input', () => {
  const next = random(7)
  const ipv4 = v.ipv4(); const ipv6 = v.ipv6()
  let accepted4 = 0; let accepted6 = 0
  for (let index = 0; index < 20000; index++) {
    const four = Array.from({ length: 4 }, () => String(Math.floor(next() * 300))).join('.')
    const noisy4 = next() < 0.5 ? four : randomString(next, [...'0123456789.'], 16)
    assert.equal(ipv4.test(noisy4, {}), isIPv4(noisy4), noisy4)
    accepted4 += isIPv4(noisy4)

    const groups = Array.from({ length: Math.floor(next() * 10) }, () =>
      next() < 0.1 ? '' : Math.floor(next() * 0x20000).toString(16))
    let candidate = groups.join(':')
    if (next() < 0.4) candidate = candidate.replace(/:/, '::')
    if (next() < 0.1) candidate += `:${four}`
    if (next() < 0.2) candidate = randomString(next, [...'0123456789abcdefg:.'], 20)
    // node:net also accepts a zone id ("fe80::1%eth0"), which valimini deliberately rejects.
    assert.equal(ipv6.test(candidate, {}), isIPv6(candidate) && !candidate.includes('%'), candidate)
    accepted6 += isIPv6(candidate)
  }
  assert.ok(accepted4 > 500 && accepted6 > 200, `oracle sampled too few valid addresses: ${accepted4}/${accepted6}`)
})

test('date agrees with Date round-tripping on random calendar input', () => {
  const next = random(11)
  const date = v.date()
  let valid = 0
  for (let index = 0; index < 20000; index++) {
    const year = 1 + Math.floor(next() * 3000)
    const month = Math.floor(next() * 14)
    const day = Math.floor(next() * 34)
    const text = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const instant = new Date(Date.UTC(2000, 0, 1))
    instant.setUTCFullYear(year, month - 1, day)
    const exists = month >= 1 && month <= 12 && day >= 1 &&
      instant.getUTCFullYear() === year && instant.getUTCMonth() === month - 1 && instant.getUTCDate() === day
    assert.equal(date.test(text, {}), exists, text)
    valid += exists
  }
  assert.ok(valid > 5000)
})

// Independent check-digit implementations for the round-trip properties below.
const digitsOf = (text) => [...text].map(Number)
function registrationCheck(front12, foreigner) {
  const weights = [2, 3, 4, 5, 6, 7, 8, 9, 2, 3, 4, 5]
  const sum = digitsOf(front12).reduce((total, digit, index) => total + digit * weights[index], 0)
  const check = (11 - (sum % 11)) % 10
  return foreigner ? (check + 2) % 10 : check
}

test('generated registration numbers pass the checksum and any changed check digit fails', () => {
  const next = random(5)
  const resident = v.koreanResidentRegistrationNumber({ checksum: true })
  const foreigner = v.koreanForeignerRegistrationNumber({ checksum: true })
  for (let index = 0; index < 3000; index++) {
    const isForeigner = next() < 0.5
    const gender = isForeigner ? pick(next, '5678') : pick(next, '1234')
    const year = String(Math.floor(next() * 100)).padStart(2, '0')
    const month = String(1 + Math.floor(next() * 12)).padStart(2, '0')
    const day = String(1 + Math.floor(next() * 28)).padStart(2, '0')
    const serial = String(Math.floor(next() * 100000)).padStart(5, '0')
    const front = `${year}${month}${day}${gender}${serial}`
    const check = registrationCheck(front, isForeigner)
    const rule = isForeigner ? foreigner : resident
    assert.equal(rule.test(`${front.slice(0, 6)}-${front.slice(6)}${check}`, {}), true, front)
    assert.equal(rule.test(`${front}${check}`, {}), true, front)
    assert.equal(rule.test(`${front}${(check + 1 + Math.floor(next() * 9)) % 10}`, {}), false, front)
  }
})

test('generated business registration numbers pass and a changed check digit fails', () => {
  const next = random(9)
  const rule = v.koreanBusinessRegistrationNumber()
  const weights = [1, 3, 7, 1, 3, 7, 1, 3, 5]
  for (let index = 0; index < 3000; index++) {
    const front = Array.from({ length: 9 }, () => Math.floor(next() * 10))
    if (front.every(digit => digit === 0)) continue
    const sum = front.reduce((total, digit, position) => total + digit * weights[position], 0) +
      Math.floor((front[8] * 5) / 10)
    const check = (10 - (sum % 10)) % 10
    const text = front.join('') + check
    assert.equal(rule.test(text, {}), true, text)
    assert.equal(rule.test(`${text.slice(0, 3)}-${text.slice(3, 5)}-${text.slice(5)}`, {}), true, text)
    assert.equal(rule.test(front.join('') + ((check + 1 + Math.floor(next() * 9)) % 10), {}), false, text)
  }
})

test('phone rules stay consistent with each other on random input', () => {
  const next = random(13)
  const r = ruleSet()
  const alphabet = [...'0123456789-  +82']
  for (let index = 0; index < 20000; index++) {
    const value = randomString(next, alphabet, 15)
    const tel = r.koreanTelephone.test(value, {}); const mobile = r.koreanMobile.test(value, {})
    const phone = r.koreanPhone.test(value, {}); const contact = r.koreanContactNumber.test(value, {})
    assert.equal(phone, tel || mobile, value)
    if (phone) assert.equal(contact, true, value)
    assert.equal(tel && mobile, false, value)
  }
})
