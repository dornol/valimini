// Compile-only checks of the published type declarations.
import {
  asyncCustom,
  length, between, not, datetime, koreanResidentRegistrationNumber, koreanVehiclePlate,
  when,
  createValidator, required, email, object, each, custom, matchesField, requiredIf, anyOf,
  type ValidationResult, type Validator,
} from '../../dist/index.js'

interface Address { zip: string }
interface User { name: string; address: Address; history: Address[]; confirm: string }

const address: Validator<Address> = createValidator<Address>({
  zip: [required(), custom<Address>((_value, data) => data.zip !== '', 'm')],
})

const user = createValidator<User>({
  name: [required(), anyOf<User>([email()])],
  address: [required(), object(address)],
  history: [each(address)],
  confirm: [matchesField<User>('name'), requiredIf<User>(data => data.name === 'x')],
})

createValidator<User>({ name: Math.random() > 0.5 ? [required()] : undefined })

const result: ValidationResult = user.validate({ name: 'a' })
user.validate({ name: 'a' }, { fields: ['name'] })
user.validateField({ name: 'a' }, 'name')
// @ts-expect-error validateField only accepts known field names
user.validateField({ name: 'a' }, 'nope')
when<User>(data => data.name === 'x', [required(), email()])
if (!result.valid) {
  const name: string = result.firstError.name
  void name
} else {
  const none: null = result.firstError
  void none
}

// @ts-expect-error unknown rule key
createValidator<Address>({ unknown: [required()] })
// @ts-expect-error unknown comparison field
matchesField<User>('unknown')
// @ts-expect-error object() takes a validator, not a rule list
object([required()])
// @ts-expect-error custom() requires a message
custom(() => true)
// @ts-expect-error validate() checks known property types
address.validate({ zip: 1 })

createValidator<User>({ name: [required()] }, { messages: { required: 'R' } })
// @ts-expect-error messages values must be strings
createValidator<User>({ name: [required()] }, { messages: { required: 1 } })

createValidator<User>({
  name: [length(2), between(1, 3, { allowString: true }), not(required()), datetime({ seconds: true }),
    koreanResidentRegistrationNumber({ checksum: true }), koreanVehiclePlate()],
})
// @ts-expect-error checksum must be a boolean
koreanResidentRegistrationNumber({ checksum: 'yes' })

const asyncUser = createValidator<User>({
  name: [asyncCustom<User>(async (value, data, { signal }) => { void value; void data; void signal; return true }, 'm')],
})
const pending: Promise<ValidationResult> = asyncUser.validateAsync({ name: 'a' }, { fields: ['name'], signal: new AbortController().signal })
void pending
void asyncUser.validateFieldAsync({ name: 'a' }, 'name', { signal: undefined })
// @ts-expect-error validateFieldAsync only accepts known field names
asyncUser.validateFieldAsync({ name: 'a' }, 'nope')

void asyncUser.validate({ name: 'a' }, { skipAsync: true, fields: ['name'] })
void asyncUser.validateField({ name: 'a' }, 'name', { skipAsync: true })
