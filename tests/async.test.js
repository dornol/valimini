import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createValidator, required, email, minLength, asyncCustom, when, each, object, anyOf, not, custom,
} from '../dist/valimini.js'

const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
const taken = new Set(['a@example.com'])
const available = (calls = []) => asyncCustom(async value => {
  calls.push(value)
  await delay(1)
  return !taken.has(value)
}, '이미 사용 중입니다.', 'taken')

test('validateAsync runs asynchronous rules and reports the first failure', async () => {
  const validator = createValidator({ email: [required(), email(), available()] })
  const bad = await validator.validateAsync({ email: 'a@example.com' })
  assert.deepEqual(bad.firstError, { field: 'email', code: 'taken', message: '이미 사용 중입니다.', path: ['email'], name: 'email' })
  assert.equal((await validator.validateAsync({ email: 'b@example.com' })).valid, true)
})

test('a failing synchronous rule stops the field before any request is made', async () => {
  const calls = []
  const validator = createValidator({ email: [required(), email(), available(calls)] })
  const result = await validator.validateAsync({ email: 'not-an-email' })
  assert.equal(result.firstError.code, 'email')
  assert.deepEqual(calls, [])
  await validator.validateAsync({ email: '' })
  assert.deepEqual(calls, [])
})

test('empty values skip optional asynchronous rules', async () => {
  const calls = []
  const validator = createValidator({ email: [available(calls)] })
  assert.equal((await validator.validateAsync({})).valid, true)
  assert.deepEqual(calls, [])
})

test('validateAsync matches validate for synchronous rules and keeps field order', async () => {
  const validator = createValidator({ a: [required()], b: [minLength(3)], c: [required()] })
  const data = { b: 'x' }
  assert.deepEqual(await validator.validateAsync(data), validator.validate(data))
  assert.deepEqual(Object.keys((await validator.validateAsync(data)).errors), ['a', 'b', 'c'])
})

test('validate throws a TypeError when it reaches an asynchronous rule', () => {
  const validator = createValidator({ email: [available()] })
  assert.throws(() => validator.validate({ email: 'b@example.com' }), error =>
    error instanceof TypeError && /validateAsync/.test(error.message))
  assert.equal(validator.validate({}).valid, true)
  assert.equal(validator.validate({ email: 'x' }, { fields: [] }).valid, true)
})

test('rules that return a promise from a synchronous test are rejected with guidance', () => {
  const validator = createValidator({ a: [custom(async () => true, 'm')] })
  assert.throws(() => validator.validate({ a: 'x' }), error => /asyncCustom/.test(error.message))
})

test('asynchronous rules must resolve to a boolean', async () => {
  const validator = createValidator({ a: [asyncCustom(async () => 1, 'm')] })
  await assert.rejects(validator.validateAsync({ a: 'x' }), TypeError)
})

test('fields run concurrently while results keep declaration order', async () => {
  const order = []
  const slow = asyncCustom(async () => { await delay(20); order.push('slow'); return false }, 'slow')
  const fast = asyncCustom(async () => { await delay(1); order.push('fast'); return false }, 'fast')
  const result = await createValidator({ a: [slow], b: [fast] }).validateAsync({ a: 1, b: 1 })
  assert.deepEqual(order, ['fast', 'slow'])
  assert.deepEqual(Object.keys(result.errors), ['a', 'b'])
  assert.equal(result.firstError.field, 'a')
})

test('validateFieldAsync and fields only run the selected rules', async () => {
  const calls = []
  const validator = createValidator({ a: [available(calls)], b: [available(calls)] })
  await validator.validateFieldAsync({ a: 'x', b: 'y' }, 'b')
  assert.deepEqual(calls, ['y'])
  const { validateFieldAsync } = validator
  assert.equal((await validateFieldAsync({ a: 'a@example.com' }, 'a')).valid, false)
})

test('the signal reaches rules and aborting rejects with its reason', async () => {
  let seen
  const validator = createValidator({
    a: [asyncCustom(async (_value, _data, { signal }) => {
      seen = signal
      await delay(20)
      return true
    }, 'm')],
  })
  const controller = new AbortController()
  const pending = validator.validateAsync({ a: 'x' }, { signal: controller.signal })
  await delay(1)
  controller.abort(new Error('stale'))
  await assert.rejects(pending, error => error.message === 'stale')
  assert.equal(seen, controller.signal)
})

test('an already aborted signal rejects before any rule runs', async () => {
  const calls = []
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    createValidator({ a: [available(calls)] }).validateAsync({ a: 'x' }, { signal: controller.signal }),
    error => error.name === 'AbortError')
  assert.deepEqual(calls, [])
})

test('validateAsync rejects non-object data', async () => {
  await assert.rejects(createValidator({}).validateAsync(null), error => error instanceof TypeError && /객체/.test(error.message))
})

test('asynchronous rules work inside when, each, object, anyOf and not', async () => {
  const inner = createValidator({ email: [available()] })
  const validator = createValidator({
    w: [when(data => data.on === true, [available()])],
    list: [each([available()])],
    objs: [each(inner)],
    obj: [object(inner)],
    any: [anyOf([email(), available()])],
    neg: [not(available(), '사용 가능한 값은 안 됩니다.')],
  })
  const result = await validator.validateAsync({
    on: true, w: 'a@example.com',
    list: ['b@example.com', 'a@example.com'],
    objs: [{ email: 'b@example.com' }, { email: 'a@example.com' }],
    obj: { email: 'a@example.com' },
    any: 'a@example.com',
    neg: 'b@example.com',
  })
  assert.equal(result.errors.w[0].code, 'taken')
  assert.deepEqual(result.errors.list.map(e => e.name), ['list[1]'])
  assert.deepEqual(result.errors.objs.map(e => e.name), ['objs[1].email'])
  assert.deepEqual(result.errors.obj.map(e => e.name), ['obj.email'])
  assert.equal(result.errors.any, undefined)
  assert.equal(result.errors.neg[0].message, '사용 가능한 값은 안 됩니다.')
  const off = await validator.validateAsync({ on: false, w: 'a@example.com', neg: 'a@example.com' })
  assert.equal(off.valid, true)
})

test('asyncCustom defaults to its own code and is never replaced by messages', async () => {
  const rule = asyncCustom(async () => false, '내 메시지')
  assert.equal(rule.code, 'asyncCustom')
  const result = await createValidator({ a: [rule] }, { messages: { asyncCustom: 'X' } }).validateAsync({ a: 1 })
  assert.equal(result.firstError.message, '내 메시지')
})

test('skipAsync runs synchronous rules and skips asynchronous ones as passing', async () => {
  const calls = []
  const validator = createValidator({ email: [required(), email(), available(calls)], name: [required()] })
  assert.equal(validator.validate({ email: 'a@example.com', name: 'x' }, { skipAsync: true }).valid, true)
  const bad = validator.validate({ email: 'nope', name: '' }, { skipAsync: true })
  assert.deepEqual(Object.keys(bad.errors), ['email', 'name'])
  assert.equal(bad.errors.email[0].code, 'email')
  assert.deepEqual(calls, [])
  assert.throws(() => validator.validate({ email: 'a@example.com', name: 'x' }), TypeError)
})

test('validateField accepts skipAsync and still validates only that field', () => {
  const validator = createValidator({ email: [email(), available()], name: [required()] })
  assert.equal(validator.validateField({ email: 'a@example.com' }, 'email', { skipAsync: true }).valid, true)
  assert.equal(validator.validateField({ email: 'x' }, 'email', { skipAsync: true }).firstError.code, 'email')
  assert.throws(() => validator.validateField({ email: 'a@example.com' }, 'email'), TypeError)
})

test('skipAsync reaches asynchronous rules inside when, each, object and anyOf', () => {
  const inner = createValidator({ email: [email(), available()] })
  const validator = createValidator({
    w: [when(() => true, [minLength(2), available()])],
    list: [each([minLength(2), available()])],
    objs: [each(inner)],
    obj: [object(inner)],
    any: [anyOf([email(), available()])],
  })
  const ok = validator.validate({
    w: 'ab', list: ['ab'], objs: [{ email: 'a@example.com' }], obj: { email: 'a@example.com' }, any: 'whatever',
  }, { skipAsync: true })
  assert.equal(ok.valid, true)
  const bad = validator.validate({ w: 'a', list: ['a'], objs: [{ email: 'x' }], obj: { email: 'x' } }, { skipAsync: true })
  assert.deepEqual(Object.keys(bad.errors), ['w', 'list', 'objs', 'obj'])
  assert.deepEqual(bad.errors.objs.map(e => e.name), ['objs[0].email'])
})

test('not does not fail when its inner rule was skipped, but still uses synchronous results', () => {
  const validator = createValidator({
    asyncInner: [not(available())],
    syncInner: [not(minLength(3))],
    nestedValidator: [not(object(createValidator({ email: [available()] })))],
  })
  assert.equal(validator.validate({ asyncInner: 'a@example.com', nestedValidator: { email: 'x' } }, { skipAsync: true }).valid, true)
  assert.equal(validator.validate({ syncInner: 'abcd' }, { skipAsync: true }).valid, false)
  assert.equal(validator.validate({ syncInner: 'ab' }, { skipAsync: true }).valid, true)
})

test('keystroke pattern: skipAsync first, then the full asynchronous check', async () => {
  const validator = createValidator({ email: [required(), email(), available()] })
  const values = { email: 'a@example.com' }
  assert.equal(validator.validateField(values, 'email', { skipAsync: true }).valid, true)
  assert.equal((await validator.validateFieldAsync(values, 'email')).firstError.code, 'taken')
})

test('asynchronous object and each report structural errors and honor custom messages', async () => {
  const inner = createValidator({ email: [available()] })
  const validator = createValidator({
    o: [object(inner)], oc: [object(inner, '객체 아님')],
    e: [each([available()])], ec: [each([available()], '배열 아님')], ev: [each(inner)],
  })
  const { errors } = await validator.validateAsync({ o: 1, oc: 1, e: 1, ec: 1, ev: [1] })
  assert.deepEqual(errors.o.map(e => [e.code, e.message]), [['object', '객체를 입력해주세요.']])
  assert.equal(errors.oc[0].message, '객체 아님')
  assert.deepEqual(errors.e.map(e => [e.code, e.message]), [['each', '배열을 입력해주세요.']])
  assert.equal(errors.ec[0].message, '배열 아님')
  assert.deepEqual(errors.ev.map(e => [e.name, e.code]), [['ev[0]', 'object']])
})

test('structural messages of asynchronous containers follow the messages option', async () => {
  const inner = createValidator({ email: [available()] })
  const validator = createValidator({ o: [object(inner)], e: [each([available()])] },
    { messages: { object: 'O', each: 'E' } })
  const { errors } = await validator.validateAsync({ o: 1, e: 1 })
  assert.deepEqual([errors.o[0].message, errors.e[0].message], ['O', 'E'])
})

test('when and not expose a working synchronous test', () => {
  assert.equal(when(() => true, [required()]).test('', {}), false)
  assert.equal(when(() => false, [required()]).test('', {}), true)
  assert.equal(not(minLength(3)).test('ab', {}), true)
  assert.equal(not(minLength(3)).test('abc', {}), false)
})

test('sparse arrays and holes are validated asynchronously like synchronously', async () => {
  const validator = createValidator({ list: [each([required(), available()])] })
  // eslint-disable-next-line no-sparse-arrays
  const result = await validator.validateAsync({ list: ['b@example.com', , 'c@example.com'] })
  assert.deepEqual(result.errors.list.map(e => [e.name, e.code]), [['list[1]', 'required']])
})
