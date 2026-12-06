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
