import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createValidator, required, email, minLength, number, min, custom, when, anyOf, object, each, matchesField, requiredIf,
} from '../dist/valimini.js'

const messages = { required: 'Required.', email: 'Bad email.', minLength: 'Too short.', object: 'Not an object.' }

test('messages replaces default messages by rule code', () => {
  const v = createValidator({ a: [required()], b: [email()], c: [minLength(3)] }, { messages })
  const { errors } = v.validate({ a: '', b: 'x', c: 'a' })
  assert.equal(errors.a[0].message, 'Required.')
  assert.equal(errors.b[0].message, 'Bad email.')
  assert.equal(errors.c[0].message, 'Too short.')
})

test('an explicit rule message always wins over the messages option', () => {
  const v = createValidator({ a: [required('이메일을 입력해주세요.')], b: [required()] }, { messages })
  const { errors } = v.validate({})
  assert.equal(errors.a[0].message, '이메일을 입력해주세요.')
  assert.equal(errors.b[0].message, 'Required.')
})

test('options-or-message overloads count as explicit messages', () => {
  const v = createValidator({ a: [number('숫자만')], b: [number({}, '숫자만 2')], c: [min(5, {}, '작음')], d: [number()] },
    { messages: { number: 'N', min: 'M' } })
  const { errors } = v.validate({ a: 'x', b: 'x', c: 1, d: 'x' })
  assert.deepEqual(['a', 'b', 'c', 'd'].map(f => errors[f][0].message), ['숫자만', '숫자만 2', '작음', 'N'])
})

test('custom rules and codes without a mapping keep their message', () => {
  const v = createValidator({ a: [custom(() => false, 'mine', 'required')], b: [email()] },
    { messages: { required: 'R' } })
  const { errors } = v.validate({ a: 'x', b: 'x' })
  assert.equal(errors.a[0].message, 'mine')
  assert.equal(errors.b[0].message, '이메일 형식이 올바르지 않습니다.')
})

test('messages apply through when, anyOf, each and object', () => {
  const inner = createValidator({ name: [required()] })
  const v = createValidator({
    w: [when(() => true, [required()])],
    any: [anyOf([email()])],
    list: [each([required()])],
    obj: [object(inner)],
    objs: [each(inner)],
  }, { messages: { required: 'R', anyOf: 'A', object: 'O' } })
  const { errors } = v.validate({ w: '', any: 'x', list: [''], obj: 1, objs: [1] })
  assert.equal(errors.w[0].message, 'R')
  assert.equal(errors.any[0].message, 'A')
  assert.equal(errors.list[0].message, 'R')
  assert.equal(errors.obj[0].message, 'O')
  assert.equal(errors.objs[0].message, 'O')
})

test('an inner validator keeps its own messages; the outer map does not re-resolve them', () => {
  const inner = createValidator({ name: [required()] }, { messages: { required: 'inner' } })
  const plain = createValidator({ name: [required()] })
  const v = createValidator({ a: [object(inner)], b: [object(plain)] }, { messages: { required: 'outer' } })
  const { errors } = v.validate({ a: {}, b: {} })
  assert.equal(errors.a[0].message, 'inner')
  assert.equal(errors.b[0].message, '필수 입력 항목입니다.')
})

test('messages also applies to field-level validation and preserves other rule behavior', () => {
  const v = createValidator({
    a: [matchesField('b')], c: [requiredIf(() => true)],
  }, { messages: { matchesField: 'MF', requiredIf: 'RI' } })
  assert.equal(v.validateField({ a: 'x', b: 'y' }, 'a').errors.a[0].message, 'MF')
  assert.equal(v.validateField({}, 'c').errors.c[0].message, 'RI')
})

test('messages values must be strings and the input is not mutated', () => {
  assert.throws(() => createValidator({}, { messages: { required: 1 } }), TypeError)
  const input = { required: 'R' }
  createValidator({ a: [required()] }, { messages: input })
  assert.deepEqual(input, { required: 'R' })
})

test('rule objects keep working after tracking (code, test, shape)', () => {
  const rule = required()
  assert.equal(rule.code, 'required')
  assert.equal(rule.test(''), false)
  assert.equal(Object.keys(rule).includes('replaceable'), false)
})
