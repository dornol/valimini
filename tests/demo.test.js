// Runs the built demo (src/main.ts) in jsdom to check the blur/input validation wiring.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'

const root = new URL('..', import.meta.url).pathname
let outDir
let bundle

before(() => {
  outDir = mkdtempSync(join(tmpdir(), 'valimini-demo-'))
  execFileSync('npx', ['vite', 'build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'error'], { cwd: root })
  const file = readdirSync(join(outDir, 'assets')).find(name => name.endsWith('.js'))
  bundle = readFileSync(join(outDir, 'assets', file), 'utf8')
})

after(() => rmSync(outDir, { recursive: true, force: true }))

function openDemo() {
  const dom = new JSDOM('<!doctype html><html lang="ko"><body><div id="app"></div></body></html>', {
    runScripts: 'outside-only', pretendToBeVisual: true,
  })
  const { window } = dom
  const alerts = []
  window.alert = message => alerts.push(message)
  window.eval(bundle)
  const document = window.document
  const form = document.querySelector('#signup')
  const field = name => form.elements.namedItem(name)
  const error = name => document.querySelector(`[data-error-for="${name}"]`).textContent
  const fire = (target, type) => target.dispatchEvent(new window.Event(type, { bubbles: true }))
  const leave = name => fire(field(name), 'focusout')
  const type = (name, value) => { field(name).value = value; fire(field(name), 'input') }
  const toggle = (name, checked) => { field(name).checked = checked; fire(field(name), 'change') }
  return { window, document, form, field, error, leave, type, toggle, alerts }
}

const NAMES = ['email', 'password', 'passwordConfirm', 'contactTime', 'emails[0]', 'emails[1]', 'address']

test('renders an input and an empty error slot for every text field', () => {
  const { form, error } = openDemo()
  for (const name of NAMES) {
    assert.ok(form.elements.namedItem(name), name)
    assert.equal(error(name), '', name)
  }
  assert.ok(form.elements.namedItem('delivery'))
})

test('leaving a field validates only that field', () => {
  const { leave, error, field } = openDemo()
  leave('email')
  assert.equal(error('email'), '이메일을 입력해주세요.')
  assert.equal(field('email').getAttribute('aria-invalid'), 'true')
  for (const name of NAMES.filter(name => name !== 'email')) assert.equal(error(name), '', name)
})

test('typing does not report errors before the field has been left, then revalidates', () => {
  const { type, leave, error, field } = openDemo()
  type('email', 'not-an-email')
  assert.equal(error('email'), '')
  leave('email')
  assert.equal(error('email'), '이메일 형식이 올바르지 않습니다.')
  type('email', 'user@example.com')
  assert.equal(error('email'), '')
  assert.equal(field('email').getAttribute('aria-invalid'), 'false')
  type('email', 'user@')
  assert.equal(error('email'), '이메일 형식이 올바르지 않습니다.')
})

test('changing password refreshes an already touched confirmation', () => {
  const { type, leave, error } = openDemo()
  type('password', 'password1')
  type('passwordConfirm', 'password2')
  leave('passwordConfirm')
  assert.equal(error('passwordConfirm'), '비밀번호가 일치하지 않습니다.')
  type('password', 'password2')
  leave('password')
  assert.equal(error('passwordConfirm'), '')
})

test('list item errors appear under the matching input only', () => {
  const { type, leave, error } = openDemo()
  type('emails[0]', 'ok@example.com')
  type('emails[1]', 'bad')
  leave('emails[1]')
  assert.equal(error('emails[0]'), '')
  assert.equal(error('emails[1]'), '이메일 형식이 올바르지 않습니다.')
})

test('the address becomes required through when() once delivery is checked', () => {
  const { toggle, type, leave, error } = openDemo()
  leave('address')
  assert.equal(error('address'), '')
  toggle('delivery', true)
  assert.equal(error('address'), '배송 주소를 입력해주세요.')
  type('address', '서울')
  assert.equal(error('address'), '5자 이상 입력해주세요.')
  type('address', '서울시 강남구')
  assert.equal(error('address'), '')
  toggle('delivery', false)
  type('address', '')
  assert.equal(error('address'), '')
})

test('submitting an invalid form shows every error, alerts the first one, and focuses it', () => {
  const { form, error, alerts, document, field } = openDemo()
  form.requestSubmit()
  assert.deepEqual(alerts, ['이메일을 입력해주세요.'])
  assert.equal(document.activeElement, field('email'))
  assert.equal(error('email'), '이메일을 입력해주세요.')
  assert.equal(error('password'), '비밀번호를 입력해주세요.')
  assert.equal(error('passwordConfirm'), '비밀번호 확인을 입력해주세요.')
  assert.equal(error('emails[0]'), '추가 이메일을 입력해주세요.')
  assert.equal(document.querySelector('#status').textContent, '')
  assert.match(document.querySelector('#result').textContent, /"valid": false/)
})

test('submitting a valid form reports success without alerts', () => {
  const { form, type, alerts, document, error } = openDemo()
  type('email', 'user@example.com')
  type('password', 'password1')
  type('passwordConfirm', 'password1')
  type('emails[0]', 'a@example.com')
  type('emails[1]', 'b@example.com')
  form.requestSubmit()
  assert.deepEqual(alerts, [])
  assert.equal(document.querySelector('#status').textContent, '검증을 통과했습니다.')
  for (const name of NAMES) assert.equal(error(name), '', name)
})

test('a failed submit focuses the first invalid field in rule order', () => {
  const { form, type, document, field, alerts } = openDemo()
  type('email', 'user@example.com')
  type('password', 'short')
  form.requestSubmit()
  assert.deepEqual(alerts, ['8자 이상 입력해주세요.'])
  assert.equal(document.activeElement, field('password'))
})
