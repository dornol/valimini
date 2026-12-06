import './style.css'
import { createValidator, required, when, email, minLength, matchesField, time, afterTime, beforeTime, each, minItems } from './index'

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <main>
    <h1>valimini</h1>
    <p>입력란을 벗어나면 해당 필드만 검증하고, 제출하면 전체를 검증한 뒤 첫 오류 입력으로 이동합니다.</p>
    <form id="signup" novalidate>
      <label>이메일<input name="email" autocomplete="email"></label>
      <label>비밀번호<input name="password" type="password" autocomplete="new-password"></label>
      <label>비밀번호 확인<input name="passwordConfirm" type="password" autocomplete="new-password"></label>
      <label>연락 시간<input name="contactTime" type="time"></label>
      <label>추가 이메일 1<input name="emails[0]" autocomplete="email"></label>
      <label>추가 이메일 2<input name="emails[1]" autocomplete="email"></label>
      <label class="check"><input name="delivery" type="checkbox">배송 받기</label>
      <label>배송 주소<input name="address" autocomplete="street-address"></label>
      <button type="submit">검증하기</button>
    </form>
    <p id="status" role="status"></p>
    <details><summary>검증 결과</summary><pre id="result">아직 검증하지 않았습니다.</pre></details>
  </main>
`

const validator = createValidator({
  email: [required('이메일을 입력해주세요.'), email()],
  password: [required('비밀번호를 입력해주세요.'), minLength(8)],
  contactTime: [time(), afterTime('09:00'), beforeTime('18:00')],
  emails: [minItems(1), each([required('추가 이메일을 입력해주세요.'), email()])],
  delivery: [],
  address: [when(data => data.delivery === true, [required('배송 주소를 입력해주세요.'), minLength(5)])],
  passwordConfirm: [
    required('비밀번호 확인을 입력해주세요.'),
    matchesField('password', '비밀번호가 일치하지 않습니다.'),
  ],
})

const form = document.querySelector<HTMLFormElement>('#signup')!

// Every text input gets an error slot keyed by its input name (e.g. "emails[0]").
form.querySelectorAll<HTMLInputElement>('input:not([type=checkbox])').forEach(input => {
  const slot = document.createElement('small')
  slot.className = 'error'
  slot.dataset.errorFor = input.name
  slot.setAttribute('role', 'alert')
  input.insertAdjacentElement('afterend', slot)
})

const fieldOf = (name: string) => name.replace(/\[\d+\]$/, '')

function readValues() {
  const formData = new FormData(form)
  return {
    ...Object.fromEntries(formData),
    delivery: formData.has('delivery'),
    emails: [formData.get('emails[0]'), formData.get('emails[1]')],
  }
}

type Result = ReturnType<typeof validator.validate>
type Field = Parameters<typeof validator.validateField>[1]

/** Show errors for the given fields only; other fields keep their current message. */
function render(result: Result, fields: readonly string[]) {
  form.querySelectorAll<HTMLElement>('[data-error-for]').forEach(slot => {
    const name = slot.dataset.errorFor!
    if (!fields.includes(fieldOf(name))) return
    const message = result.errors[fieldOf(name)]?.find(error => error.name === name)?.message ?? ''
    slot.textContent = message
    const input = form.elements.namedItem(name)
    if (input instanceof HTMLElement) input.setAttribute('aria-invalid', String(message !== ''))
  })
}

// Fields the user has already left. They are re-validated together, so a
// change to "password" also refreshes an already-touched "passwordConfirm".
const touched = new Set<Field>()
function validateTouched(changed: Field) {
  touched.add(changed)
  const fields = [...touched]
  render(validator.validate(readValues(), { fields }), fields)
}

form.addEventListener('focusout', event => {
  const target = event.target
  if (target instanceof HTMLInputElement && target.name) validateTouched(fieldOf(target.name) as Field)
})
form.addEventListener('input', event => {
  const target = event.target
  if (target instanceof HTMLInputElement && touched.has(fieldOf(target.name) as Field)) validateTouched(fieldOf(target.name) as Field)
})
form.addEventListener('change', event => {
  const target = event.target
  if (target instanceof HTMLInputElement && target.type === 'checkbox') validateTouched(target.name as Field)
})

form.addEventListener('submit', event => {
  event.preventDefault()
  const result = validator.validate(readValues())
  document.querySelectorAll('[data-error-for]').forEach(slot => {
    touched.add(fieldOf((slot as HTMLElement).dataset.errorFor!) as Field)
  })
  render(result, [...touched])
  document.querySelector('#result')!.textContent = JSON.stringify(result, null, 2)
  document.querySelector('#status')!.textContent = result.valid ? '검증을 통과했습니다.' : ''
  if (!result.valid) {
    alert(result.firstError.message)
    const input = form.elements.namedItem(result.firstError.name)
    if (input instanceof HTMLElement) input.focus()
  }
})
