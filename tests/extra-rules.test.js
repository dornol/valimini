import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as v from '../dist/valimini.js'

const accepts = (rule, ...values) => values.forEach(value => assert.equal(rule.test(value, {}), true, String(value)))
const rejects = (rule, ...values) => values.forEach(value => assert.equal(rule.test(value, {}), false, String(value)))

test('length requires an exact size for strings and arrays', () => {
  accepts(v.length(3), 'abc', [1, 2, 3])
  rejects(v.length(3), 'ab', 'abcd', [1], 3, { length: 3 })
  assert.throws(() => v.length(-1), RangeError)
})

test('between checks an inclusive numeric range', () => {
  accepts(v.between(1, 3), 1, 2, 3)
  rejects(v.between(1, 3), 0, 4, '2', NaN)
  accepts(v.between(1, 3, { allowString: true }), '2')
  accepts(v.between(0.1, 0.3, { exactDecimal: true, allowString: true }), '0.3')
  assert.throws(() => v.between(3, 1), RangeError)
  assert.throws(() => v.between(NaN, 1), RangeError)
  assert.equal(v.between(1, 3, '직접').message, '직접')
})

test('alpha and alphanumeric accept ASCII only', () => {
  accepts(v.alpha(), 'abcXYZ')
  rejects(v.alpha(), 'ab1', '가나', '', ['a'])
  accepts(v.alphanumeric(), 'abc123')
  rejects(v.alphanumeric(), 'ab-1', '가1', 'a b')
})

test('uuid accepts versions 1-8 with an RFC variant, case-insensitively', () => {
  accepts(v.uuid(), '123e4567-e89b-42d3-a456-426614174000', '123E4567-E89B-12D3-A456-426614174000')
  rejects(v.uuid(), '123e4567-e89b-92d3-a456-426614174000', '123e4567-e89b-42d3-c456-426614174000',
    '123e4567e89b42d3a456426614174000', '00000000-0000-0000-0000-000000000000', '123e4567-e89b-42d3-a456-42661417400')
})

test('ipv4 rejects leading zeros and out-of-range octets', () => {
  accepts(v.ipv4(), '0.0.0.0', '192.168.0.1', '255.255.255.255')
  rejects(v.ipv4(), '256.1.1.1', '01.1.1.1', '1.1.1', '1.1.1.1.1', '1.1.1.', ' 1.1.1.1', '1..1.1')
})

test('ipv6 handles compression and embedded IPv4', () => {
  accepts(v.ipv6(), '::', '::1', '1::', '2001:db8::8a2e:370:7334', '2001:0db8:85a3:0000:0000:8a2e:0370:7334',
    '::ffff:192.168.0.1', '1:2:3:4:5:6:7:8', '1:2:3:4:5:6:7::', 'FE80::1')
  rejects(v.ipv6(), ':::', '1::2::3', '1:2:3:4:5:6:7', '1:2:3:4:5:6:7:8:9', '12345::', 'g::1', ':1:2:3:4:5:6:7',
    '1:2:3:4:5:6:7:8::', '::1.2.3.4:5', '1.2.3.4::', '::256.1.1.1', '1:2:3:4:5:6:7:8.8.8.8', '', ':')
})

test('startsWith and endsWith compare literal text', () => {
  accepts(v.startsWith('ab'), 'abc')
  rejects(v.startsWith('ab'), 'cab', ['ab'])
  accepts(v.endsWith('bc'), 'abc')
  rejects(v.endsWith('bc'), 'bca')
  assert.equal(v.startsWith('x').message, '"x"(으)로 시작해야 합니다.')
})

test('not inverts a rule and skips empty values', () => {
  const rule = v.not(v.oneOf(['a', 'b']), '쓸 수 없음')
  accepts(rule, 'c')
  rejects(rule, 'a')
  const validator = v.createValidator({ x: [rule] })
  assert.equal(validator.validate({ x: '' }).valid, true)
  assert.equal(validator.validate({ x: 'a' }).firstError.message, '쓸 수 없음')
  accepts(v.not(v.object(v.createValidator({ n: [v.required()] }))), 'not an object')
})

test('datetime validates date and time together', () => {
  accepts(v.datetime(), '2026-02-28T23:59')
  rejects(v.datetime(), '2026-02-29T10:00', '2026-01-01 10:00', '2026-01-01T24:00', '2026-01-01', '2026-01-01T10:00:00', 'T10:00')
  accepts(v.datetime({ seconds: true }), '2026-01-01T10:00:59')
  rejects(v.datetime({ seconds: true }), '2026-01-01T10:00')
})

test('beforeDatetime and afterDatetime are exclusive bounds', () => {
  accepts(v.beforeDatetime('2026-01-02T09:00'), '2026-01-02T08:59', '2025-12-31T23:59')
  rejects(v.beforeDatetime('2026-01-02T09:00'), '2026-01-02T09:00', '2026-01-02T09:01', 'x')
  accepts(v.afterDatetime('2026-01-02T09:00'), '2026-01-02T09:01')
  rejects(v.afterDatetime('2026-01-02T09:00'), '2026-01-02T09:00')
  assert.throws(() => v.beforeDatetime('2026-01-02'), RangeError)
})

test('resident registration number checks format, birth date, and optional checksum', () => {
  const rule = v.koreanResidentRegistrationNumber()
  accepts(rule, '900101-1234567', '9001011234567', '010203-3234567', '000229-4234567')
  rejects(rule, '900101-5234567', '901301-1234567', '900230-1234567', '010229-3234567', '900101-12345', 'x', ['900101-1234567'])
  const strict = v.koreanResidentRegistrationNumber({ checksum: true })
  accepts(strict, '900101-1123459', '010203-3123451')
  rejects(strict, '900101-1123450', '900101-1234567')
  assert.equal(v.koreanResidentRegistrationNumber('직접').message, '직접')
})

test('foreigner registration number uses gender digits 5-8 and its own checksum', () => {
  const rule = v.koreanForeignerRegistrationNumber()
  accepts(rule, '900101-5234567', '010203-7234567')
  rejects(rule, '900101-1234567', '900101-9234567')
  const strict = v.koreanForeignerRegistrationNumber({ checksum: true })
  accepts(strict, '900101-5123452', '010203-7123453')
  rejects(strict, '900101-5123459', '900101-1123459')
})

test('vehicle plates accept regional and numeric formats', () => {
  const rule = v.koreanVehiclePlate()
  accepts(rule, '12가3456', '123가4567', '서울12가3456', '서울 12가3456', '123허1234')
  rejects(rule, '1가3456', '1234가5678', '123라없4567', '123기4567', '서울123가4567', '123가456', '123 가4567')
})

test('bank account numbers allow hyphen-separated digits of plausible length', () => {
  const rule = v.koreanBankAccountNumber()
  accepts(rule, '1101234567890', '110-123-456789', '3333-01-1234567', '1234567890')
  rejects(rule, '123456789', '12345678901234567', '110--123456789', '-110123456789', '110123456789-', '110 123 456789', 'abc')
})

const templates = {
  minLength: ['{limit}자 이상', 3, 'ab', '3자 이상'],
  maxLength: ['최대 {limit}', 1, 'ab', '최대 1'],
  length: ['정확히 {limit}', 2, 'a', '정확히 2'],
  min: ['{limit} 이상', 5, 1, '5 이상'],
  max: ['{limit} 이하', 5, 9, '5 이하'],
  minItems: ['{limit}개', 2, [1], '2개'],
  maxItems: ['{limit}개 이하', 1, [1, 2], '1개 이하'],
  before: ['{limit} 전', '2026-01-02', '2026-01-02', '2026-01-02 전'],
  after: ['{limit} 후', '2026-01-02', '2026-01-02', '2026-01-02 후'],
  beforeTime: ['{limit} 전', '09:00', '09:00', '09:00 전'],
  afterTime: ['{limit} 후', '09:00', '09:00', '09:00 후'],
  beforeDatetime: ['{limit} 전', '2026-01-02T09:00', '2026-01-02T09:00', '2026-01-02T09:00 전'],
  afterDatetime: ['{limit} 후', '2026-01-02T09:00', '2026-01-02T09:00', '2026-01-02T09:00 후'],
  startsWith: ['{prefix}로 시작', 'a', 'b', 'a로 시작'],
  endsWith: ['{suffix}로 끝', 'a', 'b', 'a로 끝'],
}

for (const [name, [template, limit, rejected, expected]] of Object.entries(templates)) {
  test(`messages templates substitute parameters for ${name}`, () => {
    const validator = v.createValidator({ x: [v[name](limit)] }, { messages: { [name]: template } })
    assert.equal(validator.validate({ x: rejected }).firstError.message, expected)
  })
}

test('between templates expose min and max; unknown placeholders stay literal', () => {
  const validator = v.createValidator({ x: [v.between(1, 3)] }, { messages: { between: '{min}~{max} {oops}' } })
  assert.equal(validator.validate({ x: 9 }).firstError.message, '1~3 {oops}')
})

test('templates do not replace explicit messages and rules without params leave placeholders', () => {
  const validator = v.createValidator({ a: [v.minLength(3, '직접 {limit}')], b: [v.required()] },
    { messages: { minLength: '{limit}', required: '{limit}' } })
  const { errors } = validator.validate({ a: 'x' })
  assert.equal(errors.a[0].message, '직접 {limit}')
  assert.equal(errors.b[0].message, '{limit}')
})

test('templates work through each, when and nested items', () => {
  const validator = v.createValidator({
    list: [v.each([v.minLength(2)])],
    w: [v.when(() => true, [v.maxLength(1)])],
  }, { messages: { minLength: '{limit}자 이상', maxLength: '{limit}자 이하' } })
  const { errors } = validator.validate({ list: ['a'], w: 'ab' })
  assert.equal(errors.list[0].message, '2자 이상')
  assert.equal(errors.w[0].message, '1자 이하')
})

test('registration numbers resolve the century from the gender digit, including 1800s', () => {
  const rule = v.koreanResidentRegistrationNumber()
  accepts(rule, '000229-4234567', '991231-2234567', '500101-9234567', '500101-0234567')
  // 1800 and 1900 were not leap years in the way 2000 was: 1900-02-29 does not exist.
  rejects(rule, '000229-1234567', '000229-9234567', '000230-4234567')
  accepts(v.koreanForeignerRegistrationNumber(), '000229-8234567')
  rejects(v.koreanForeignerRegistrationNumber(), '000229-5234567')
})
