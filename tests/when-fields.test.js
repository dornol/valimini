import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createValidator, required, minLength, email, anyOf, when, matchesField } from '../dist/valimini.js'

const validator = createValidator({
  delivery: [],
  address: [when(data => data.delivery === true, [required('주소 필수'), minLength(5)])],
  email: [required(), email()],
  password: [required()],
  confirm: [matchesField('password')],
})

test('when applies rules only while the predicate is true', () => {
  assert.equal(validator.validateField({ delivery: false }, 'address').valid, true)
  const missing = validator.validateField({ delivery: true }, 'address')
  assert.deepEqual(missing.firstError, { field: 'address', code: 'required', message: '주소 필수', path: ['address'], name: 'address' })
  assert.equal(validator.validateField({ delivery: true, address: 'abc' }, 'address').firstError.code, 'minLength')
  assert.equal(validator.validateField({ delivery: true, address: 'abcdef' }, 'address').valid, true)
})

test('when skips empty values unless an inner rule requires them', () => {
  const v = createValidator({ name: [when(() => true, [minLength(3)])] })
  assert.equal(v.validate({ name: '' }).valid, true)
  assert.equal(v.validate({ name: 'a' }).valid, false)
})

test('when rejects non-boolean predicates and empty rule lists', () => {
  const v = createValidator({ name: [when(() => 1, [required()])] })
  assert.throws(() => v.validate({}), TypeError)
  assert.throws(() => when(() => true, []), RangeError)
})

test('when works inside anyOf', () => {
  const v = createValidator({ x: [anyOf([when(() => false, [required()]), email()])] })
  assert.equal(v.validate({ x: 'bad' }).valid, true)
})

test('validateField checks only the named field', () => {
  const data = { email: 'bad', password: '' }
  const result = validator.validateField(data, 'email')
  assert.deepEqual(Object.keys(result.errors), ['email'])
  assert.equal(validator.validate(data).valid, false)
  assert.deepEqual(Object.keys(validator.validate(data).errors), ['email', 'password'])
})

test('validate with fields keeps declaration order and cross-field context', () => {
  const result = validator.validate({ password: 'a', confirm: 'b', email: '' }, { fields: ['confirm', 'email'] })
  assert.deepEqual(Object.keys(result.errors), ['email', 'confirm'])
  assert.equal(result.firstError.field, 'email')
})

test('fields without rules or an empty fields list are valid', () => {
  assert.equal(validator.validateField({}, 'delivery').valid, true)
  assert.equal(validator.validate({ email: '' }, { fields: [] }).valid, true)
})

test('validateField works when the method is detached', () => {
  const { validateField } = validator
  assert.equal(validateField({}, 'email').valid, false)
})
