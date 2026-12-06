const inspectIssues = Symbol('inspectIssues')
const inspectIssuesAsync = Symbol('inspectIssuesAsync')
const defaultMessage = Symbol('defaultMessage')
const asyncOnly = Symbol('asyncOnly')
const testSkippingAsync = Symbol('testSkippingAsync')
const validateInternal = Symbol('validateInternal')

/** Tracks whether `skipAsync` validation skipped any asynchronous rule on the way. */
interface SkipState {
  skipped: boolean
}

export type ValidationPath = readonly (string | number)[]

interface RuleIssue {
  code: string
  message: string
  path: ValidationPath
  /** True when `message` is a library default that a validator's `messages` option may replace. */
  replaceable?: boolean
  params?: Rule['params']
}

export type ValidationData = Record<string, unknown>

/** Passed to asynchronous rules. `signal` is aborted when the caller cancels `validateAsync`. */
export interface AsyncRuleContext {
  readonly signal?: AbortSignal
}

export interface Rule<Data extends object = ValidationData> {
  readonly code: string
  readonly message: string
  readonly required?: boolean
  /** Values a `messages` template may reference as `{name}`, e.g. `{limit}` for `minLength`. */
  readonly params?: Readonly<Record<string, string | number>>
  readonly [defaultMessage]?: true
  readonly test: (value: unknown, data: Readonly<Partial<Data>>) => boolean
  /** Used instead of `test` by `validateAsync`. Rules that have one may be unusable with `validate`. */
  readonly testAsync?: (value: unknown, data: Readonly<Partial<Data>>, context: AsyncRuleContext) => Promise<boolean>
  readonly [inspectIssuesAsync]?: (
    value: unknown, data: Readonly<Partial<Data>>, context: AsyncRuleContext,
  ) => Promise<readonly RuleIssue[]>
  readonly [inspectIssues]?: (value: unknown, data: Readonly<Partial<Data>>, skip?: SkipState) => readonly RuleIssue[]
  /** Set on rules that can only run through `validateAsync`. */
  readonly [asyncOnly]?: true
  /** Like `test`, but asynchronous rules inside are skipped and count as passing. */
  readonly [testSkippingAsync]?: (value: unknown, data: Readonly<Partial<Data>>, skip: SkipState) => boolean
}

export interface FieldError {
  code: string
  message: string
  path: ValidationPath
  name: string
}

export interface FirstError extends FieldError {
  field: string
}

export type ValidationResult =
  | { valid: true; errors: Record<string, FieldError[]>; firstError: null }
  | { valid: false; errors: Record<string, FieldError[]>; firstError: FirstError }

export type Rules<Data extends object> = Partial<{
  [Key in keyof Data]: readonly Rule<Data>[]
}>

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null ||
    (typeof value === 'string' && value.trim() === '') ||
    (Array.isArray(value) && value.length === 0)
}

function requiredRule(message = '필수 입력 항목입니다.'): Rule {
  return { code: 'required', message, required: true, test: value => !isEmpty(value) }
}

const emailLocalPart = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i
const emailDomain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i

function emailRule(message = '이메일 형식이 올바르지 않습니다.'): Rule {
  return {
    code: 'email', message,
    test: value => {
      if (typeof value !== 'string' || value.length > 254) return false
      const at = value.indexOf('@')
      return at > 0 && at <= 64 &&
        emailLocalPart.test(value.slice(0, at)) && emailDomain.test(value.slice(at + 1))
    },
  }
}

const koreanMobileNumber = /^(?:0|\+82[- ]?)10([- ]?)[0-9]{4}\1[0-9]{4}$/
const koreanInternetPhone = /^(?:0|\+82[- ]?)70([- ]?)[0-9]{4}\1[0-9]{4}$/
const koreanLandline = /^(?:0|\+82[- ]?)(?:2|3[1-3]|4[1-4]|5[1-5]|6[1-4])([- ]?)[0-9]{3,4}\1[0-9]{4}$/
const koreanVirtualFax = /^(?:0|\+82[- ]?)50[0-9]([- ]?)[0-9]{3,4}\1[0-9]{4}$/
const koreanRepresentative = /^(?:14[0-9]{4}|1[568][0-9]{2}[- ]?[0-9]{4})$/

function isKoreanTelephone(value: string): boolean {
  return koreanLandline.test(value) || koreanInternetPhone.test(value)
}

function isKoreanPhone(value: string): boolean {
  return isKoreanTelephone(value) || koreanMobileNumber.test(value)
}

function koreanTelephoneRule(message = '한국 일반전화 번호 형식이 올바르지 않습니다.'): Rule {
  return {
    code: 'koreanTelephone', message,
    test: value => typeof value === 'string' && isKoreanTelephone(value),
  }
}

function koreanMobileRule(message = '한국 휴대전화 번호 형식이 올바르지 않습니다.'): Rule {
  return {
    code: 'koreanMobile', message,
    test: value => typeof value === 'string' && koreanMobileNumber.test(value),
  }
}

function koreanPhoneRule(message = '한국 전화번호 형식이 올바르지 않습니다.'): Rule {
  return {
    code: 'koreanPhone', message,
    test: value => typeof value === 'string' && isKoreanPhone(value),
  }
}

function koreanRepresentativeNumberRule(message = '전국대표번호 형식이 올바르지 않습니다.'): Rule {
  return {
    code: 'koreanRepresentativeNumber', message,
    test: value => typeof value === 'string' && koreanRepresentative.test(value),
  }
}

function koreanTollFreeNumberRule(message = '수신자부담 번호 형식이 올바르지 않습니다.'): Rule {
  return {
    code: 'koreanTollFreeNumber', message,
    test: value => typeof value === 'string' && /^080([- ]?)[0-9]{3,4}\1[0-9]{4}$/.test(value),
  }
}

function koreanContactNumberRule(message = '한국 연락처 번호 형식이 올바르지 않습니다.'): Rule {
  return {
    code: 'koreanContactNumber', message,
    test: value => typeof value === 'string' && (isKoreanPhone(value) || koreanRepresentative.test(value)),
  }
}

function koreanFaxRule(message = '한국 팩스 번호 형식이 올바르지 않습니다.'): Rule {
  return {
    code: 'koreanFax', message,
    test: value => typeof value === 'string' &&
      (isKoreanTelephone(value) || koreanVirtualFax.test(value)),
  }
}

function koreanPostalCodeRule(message = '한국 우편번호는 숫자 5자리여야 합니다.'): Rule {
  return {
    code: 'koreanPostalCode', message,
    test: value => typeof value === 'string' && /^[0-9]{5}$/.test(value),
  }
}

const businessRegistrationWeights = [1, 3, 7, 1, 3, 7, 1, 3]

function koreanBusinessRegistrationNumberRule(message = '사업자등록번호 형식이 올바르지 않습니다.'): Rule {
  return {
    code: 'koreanBusinessRegistrationNumber', message,
    test: value => {
      if (typeof value !== 'string' || !/^[0-9]{3}(-?)[0-9]{2}\1[0-9]{5}$/.test(value)) return false
      const digits = value.replaceAll('-', '')
      if (digits === '0000000000') return false
      const weightedSum = businessRegistrationWeights.reduce((sum, weight, index) => sum + Number(digits[index]) * weight, 0)
      const lastProduct = Number(digits[8]) * 5
      const checksumSum = weightedSum + Math.floor(lastProduct / 10) + lastProduct % 10
      return (checksumSum + Number(digits[9])) % 10 === 0
    },
  }
}

export interface KoreanCorporateRegistrationOptions {
  readonly legacyChecksum?: boolean
}

function koreanCorporateRegistrationNumberRule(
  options: KoreanCorporateRegistrationOptions | string = {},
  message = '법인등록번호 형식이 올바르지 않습니다.',
): Rule {
  const legacyChecksum = typeof options !== 'string' && options.legacyChecksum === true
  return {
    code: 'koreanCorporateRegistrationNumber',
    message: typeof options === 'string' ? options : message,
    test: value => {
      if (typeof value !== 'string' || !/^[0-9]{6}-?[0-9]{7}$/.test(value)) return false
      const digits = value.replace('-', '')
      if (digits === '0000000000000') return false
      if (!legacyChecksum) return true

      let weightedSum = 0
      for (let index = 0; index < 12; index++) {
        weightedSum += Number(digits[index]) * (index % 2 + 1)
      }
      return (weightedSum + Number(digits[12])) % 10 === 0
    },
  }
}

function lengthRule(code: string, limit: number, message: string, compare: (size: number) => boolean): Rule {
  if (!Number.isSafeInteger(limit) || limit < 0) {
    throw new RangeError('길이는 0 이상의 안전한 정수여야 합니다.')
  }
  return {
    code, message, params: { limit },
    test: value => (typeof value === 'string' || Array.isArray(value)) && compare(value.length),
  }
}

function minLengthRule(limit: number, message = `${limit}자 이상 입력해주세요.`): Rule {
  return lengthRule('minLength', limit, message, size => size >= limit)
}

function maxLengthRule(limit: number, message = `${limit}자 이하로 입력해주세요.`): Rule {
  return lengthRule('maxLength', limit, message, size => size <= limit)
}

function patternRule(expression: RegExp, message = '입력 형식이 올바르지 않습니다.'): Rule {
  // Keep lastIndex and subsequent mutations of the caller's RegExp isolated.
  const regex = new RegExp(expression.source, expression.flags)
  return {
    code: 'pattern', message,
    test: value => {
      regex.lastIndex = 0
      return typeof value === 'string' && regex.test(value)
    },
  }
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

export interface NumericOptions {
  readonly allowString?: boolean
  readonly thousandsSeparator?: ','
}

export interface IntegerOptions extends NumericOptions {
  readonly safe?: boolean
}

export interface RangeOptions extends NumericOptions {
  readonly exactDecimal?: boolean
}

type NumericArgument = NumericOptions | string

function numericRule(
  code: string,
  argument: NumericArgument,
  defaultMessage: string,
  compare: (value: number, decimalText?: string) => boolean,
  message?: string,
  params?: Rule['params'],
): Rule {
  const options = typeof argument === 'string' ? {} : { ...argument }
  if (options.thousandsSeparator !== undefined && options.thousandsSeparator !== ',') {
    throw new TypeError('현재 천 단위 구분자는 콤마만 지원합니다.')
  }
  const format = options.thousandsSeparator === ','
    ? /^[+-]?(?:[0-9]+|[1-9][0-9]{0,2}(?:,[0-9]{3})+)(?:\.[0-9]+)?$/
    : /^[+-]?[0-9]+(?:\.[0-9]+)?$/
  return {
    code,
    message: typeof argument === 'string' ? argument : message ?? defaultMessage,
    ...params && { params },
    test: value => {
      if (typeof value === 'string' && options.allowString) {
        const text = value.trim()
        if (!format.test(text)) return false
        const decimalText = text.replaceAll(',', '')
        const numeric = Number(decimalText)
        return isFiniteNumber(numeric) && compare(numeric, decimalText)
      }
      return isFiniteNumber(value) && compare(value)
    },
  }
}

function numberRule(options: NumericArgument = {}, message?: string): Rule {
  return numericRule('number', options, '숫자를 입력해주세요.', () => true, message)
}

function integerRule(options: IntegerOptions | string = {}, message?: string): Rule {
  const isInteger = typeof options !== 'string' && options.safe ? Number.isSafeInteger : Number.isInteger
  return numericRule('integer', options, '정수를 입력해주세요.', (value, decimalText) =>
    isInteger(value) && (decimalText === undefined || !/\.[0-9]*[1-9]/.test(decimalText)), message)
}

function decimalParts(text: string) {
  const [mantissa, exponent = '0'] = text.split('e')
  const [whole, fraction = ''] = mantissa.replace(/^[+-]/, '').split('.')
  const allDigits = whole + fraction
  const significant = allDigits.replace(/^0+/, '')
  if (significant === '') return { sign: 0, decimalPosition: 0, digits: '' }
  return {
    sign: mantissa.startsWith('-') ? -1 : 1,
    decimalPosition: whole.length - (allDigits.length - significant.length) + Number(exponent),
    digits: significant.replace(/([1-9])0+$/, '$1'),
  }
}

function compareDecimals(value: ReturnType<typeof decimalParts>, limit: ReturnType<typeof decimalParts>): number {
  if (value.sign !== limit.sign) return value.sign - limit.sign
  // Compare magnitude by the decimal point position, then by the significant digits.
  const positions = value.decimalPosition - limit.decimalPosition
  if (positions !== 0) return positions * value.sign
  if (value.digits === limit.digits) return 0
  return value.digits > limit.digits ? value.sign : -value.sign
}

function rangeRule(
  code: string, limit: number, options: RangeOptions | string, defaultMessage: string,
  withinRange: (comparison: number) => boolean, message?: string,
): Rule {
  if (!isFiniteNumber(limit)) throw new RangeError('범위는 유한한 숫자여야 합니다.')
  const decimalLimit = typeof options !== 'string' && options.exactDecimal ? decimalParts(String(limit)) : undefined
  return numericRule(code, options, defaultMessage, (value, decimalText) => {
    if (decimalLimit && decimalText !== undefined) {
      return withinRange(compareDecimals(decimalParts(decimalText), decimalLimit))
    }
    return withinRange(value - limit)
  }, message, { limit })
}

function minRule(limit: number, options: RangeOptions | string = {}, message?: string): Rule {
  return rangeRule('min', limit, options, `${limit} 이상 입력해주세요.`, comparison => comparison >= 0, message)
}

function maxRule(limit: number, options: RangeOptions | string = {}, message?: string): Rule {
  return rangeRule('max', limit, options, `${limit} 이하로 입력해주세요.`, comparison => comparison <= 0, message)
}

function urlRule(message = 'URL 형식이 올바르지 않습니다.'): Rule {
  return {
    code: 'url', message,
    test: value => {
      if (typeof value !== 'string' || /[\s\\\u0000-\u001f\u007f-\u009f]/.test(value) ||
        !/^https?:\/\/[^/?#]/i.test(value)) return false
      try {
        const parsed = new URL(value)
        return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname !== ''
      } catch {
        return false
      }
    },
  }
}

function oneOfRule(values: readonly unknown[], message = '허용된 값 중에서 선택해주세요.'): Rule {
  const allowed = new Set(values)
  return { code: 'oneOf', message, test: value => allowed.has(value) }
}

function matchesFieldRule<Data extends object = ValidationData>(
  field: keyof Data & string,
  message = '입력값이 일치하지 않습니다.',
): Rule<Data> {
  return {
    code: 'matchesField', message,
    test: (value, data) => Object.hasOwn(data, field) && value === data[field],
  }
}

function acceptedRule(message = '동의가 필요합니다.'): Rule {
  return { code: 'accepted', message, required: true, test: value => value === true }
}

function notOneOfRule(values: readonly unknown[], message = '사용할 수 없는 값입니다.'): Rule {
  const denied = new Set(values)
  return { code: 'notOneOf', message, test: value => !denied.has(value) }
}

function notMatchesFieldRule<Data extends object = ValidationData>(
  field: keyof Data & string,
  message = '다른 값을 입력해주세요.',
): Rule<Data> {
  return {
    code: 'notMatchesField', message,
    test: (value, data) => !Object.hasOwn(data, field) || value !== data[field],
  }
}

function requiredIfRule<Data extends object = ValidationData>(
  predicate: (data: Readonly<Partial<Data>>) => boolean,
  message = '필수 입력 항목입니다.',
): Rule<Data> {
  return {
    code: 'requiredIf', message, required: true,
    test: (value, data) => {
      const mandatory = predicate(data)
      if (typeof mandatory !== 'boolean') throw new TypeError('requiredIf 조건은 boolean을 반환해야 합니다.')
      return !mandatory || !isEmpty(value)
    },
  }
}

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  if (year < 1 || month < 1 || month > 12 || day < 1) return false
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return day <= days[month - 1]
}

function dateRule(message = '유효한 날짜를 YYYY-MM-DD 형식으로 입력해주세요.'): Rule {
  return { code: 'date', message, test: isDate }
}

function beforeRule(limit: string, message = `${limit} 이전 날짜를 입력해주세요.`): Rule {
  if (!isDate(limit)) throw new RangeError('기준 날짜는 유효한 YYYY-MM-DD 문자열이어야 합니다.')
  return { code: 'before', message, params: { limit }, test: value => isDate(value) && value < limit }
}

function afterRule(limit: string, message = `${limit} 이후 날짜를 입력해주세요.`): Rule {
  if (!isDate(limit)) throw new RangeError('기준 날짜는 유효한 YYYY-MM-DD 문자열이어야 합니다.')
  return { code: 'after', message, params: { limit }, test: value => isDate(value) && value > limit }
}

export interface TimeOptions {
  readonly seconds?: boolean
}

type TimeArgument = TimeOptions | string

function timeParts(argument: TimeArgument, message: string | undefined, fallback: string) {
  return {
    seconds: typeof argument === 'string' ? false : argument.seconds === true,
    message: typeof argument === 'string' ? argument : message ?? fallback,
  }
}

function isTime(value: unknown, seconds: boolean): value is string {
  return typeof value === 'string' && (seconds
    ? /^(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/
    : /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/).test(value)
}

function timeRule(options: TimeArgument = {}, message?: string): Rule {
  const settings = timeParts(options, message, '유효한 시간을 입력해주세요.')
  return { code: 'time', message: settings.message, test: value => isTime(value, settings.seconds) }
}

function timeRangeRule(
  code: string, limit: string, options: TimeArgument, message: string | undefined,
  fallback: string, compare: (value: string) => boolean,
): Rule {
  const settings = timeParts(options, message, fallback)
  if (!isTime(limit, settings.seconds)) throw new RangeError('기준 시간 형식이 올바르지 않습니다.')
  return {
    code, message: settings.message, params: { limit },
    test: value => isTime(value, settings.seconds) && compare(value),
  }
}

function beforeTimeRule(limit: string, options: TimeArgument = {}, message?: string): Rule {
  return timeRangeRule('beforeTime', limit, options, message, `${limit} 이전 시간을 입력해주세요.`, value => value < limit)
}

function afterTimeRule(limit: string, options: TimeArgument = {}, message?: string): Rule {
  return timeRangeRule('afterTime', limit, options, message, `${limit} 이후 시간을 입력해주세요.`, value => value > limit)
}

function itemsRule(code: string, limit: number, message: string, compare: (size: number) => boolean): Rule {
  if (!Number.isSafeInteger(limit) || limit < 0) throw new RangeError('항목 수는 0 이상의 안전한 정수여야 합니다.')
  return {
    code, message, required: true, params: { limit },
    // Missing optional values are skipped, but an existing empty array has a length to check.
    test: value => Array.isArray(value) ? compare(value.length) : isEmpty(value),
  }
}

function minItemsRule(limit: number, message = `${limit}개 이상 선택해주세요.`): Rule {
  return itemsRule('minItems', limit, message, size => size >= limit)
}

function maxItemsRule(limit: number, message = `${limit}개 이하로 선택해주세요.`): Rule {
  return itemsRule('maxItems', limit, message, size => size <= limit)
}

function uniqueItemsRule(message = '중복된 항목이 있습니다.'): Rule {
  return {
    code: 'uniqueItems', message,
    test: value => Array.isArray(value) && new Set(value).size === value.length,
  }
}

function lengthExactRule(limit: number, message = `${limit}자로 입력해주세요.`): Rule {
  return lengthRule('length', limit, message, size => size === limit)
}

function betweenRule(lower: number, upper: number, options: RangeOptions | string = {}, message?: string): Rule {
  if (!isFiniteNumber(lower) || !isFiniteNumber(upper)) throw new RangeError('범위는 유한한 숫자여야 합니다.')
  if (lower > upper) throw new RangeError('최솟값은 최댓값보다 클 수 없습니다.')
  const numeric = typeof options === 'string' ? {} : options
  const atLeast = minRule(lower, numeric)
  const atMost = maxRule(upper, numeric)
  return {
    code: 'between',
    message: typeof options === 'string' ? options : message ?? `${lower} 이상 ${upper} 이하로 입력해주세요.`,
    params: { min: lower, max: upper },
    test: (value, data) => atLeast.test(value, data) && atMost.test(value, data),
  }
}

function alphaRule(message = '영문자만 입력해주세요.'): Rule {
  return { code: 'alpha', message, test: value => typeof value === 'string' && /^[A-Za-z]+$/.test(value) }
}

function alphanumericRule(message = '영문자와 숫자만 입력해주세요.'): Rule {
  return { code: 'alphanumeric', message, test: value => typeof value === 'string' && /^[A-Za-z0-9]+$/.test(value) }
}

function uuidRule(message = 'UUID 형식이 올바르지 않습니다.'): Rule {
  return {
    code: 'uuid', message,
    test: value => typeof value === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value),
  }
}

function isIPv4(value: string): boolean {
  const parts = value.split('.')
  return parts.length === 4 && parts.every(part => /^(?:0|[1-9][0-9]{0,2})$/.test(part) && Number(part) <= 255)
}

function isIPv6(value: string): boolean {
  if (!/^[0-9A-Fa-f:.]+$/.test(value)) return false
  const halves = value.split('::')
  if (halves.length > 2) return false
  const split = (half: string) => half === '' ? [] : half.split(':')
  const head = split(halves[0])
  const tail = halves.length === 2 ? split(halves[1]) : []
  const groups = [...head, ...tail]
  // An embedded IPv4 address is only valid as the final group of the whole address.
  const lastCanBeIPv4 = halves.length === 1 || tail.length > 0
  let size = 0
  for (const [index, group] of groups.entries()) {
    if (group.includes('.')) {
      if (index !== groups.length - 1 || !lastCanBeIPv4 || !isIPv4(group)) return false
      size += 2
    } else if (/^[0-9A-Fa-f]{1,4}$/.test(group)) {
      size += 1
    } else {
      return false
    }
  }
  return halves.length === 1 ? size === 8 : size <= 7
}

function ipv4Rule(message = 'IPv4 주소 형식이 올바르지 않습니다.'): Rule {
  return { code: 'ipv4', message, test: value => typeof value === 'string' && isIPv4(value) }
}

function ipv6Rule(message = 'IPv6 주소 형식이 올바르지 않습니다.'): Rule {
  return { code: 'ipv6', message, test: value => typeof value === 'string' && isIPv6(value) }
}

function startsWithRule(prefix: string, message = `"${prefix}"(으)로 시작해야 합니다.`): Rule {
  return { code: 'startsWith', message, params: { prefix }, test: value => typeof value === 'string' && value.startsWith(prefix) }
}

function endsWithRule(suffix: string, message = `"${suffix}"(으)로 끝나야 합니다.`): Rule {
  return { code: 'endsWith', message, params: { suffix }, test: value => typeof value === 'string' && value.endsWith(suffix) }
}

/** Passes when the wrapped rule fails. Empty values are skipped like any other optional rule. */
function notRule<Data extends object = ValidationData>(
  rule: Rule<Data>, message = '허용되지 않는 값입니다.',
): Rule<Data> {
  const inner = { ...rule }
  return {
    code: 'not', message,
    test: (value, data) => runRules([{ ...inner, required: true }], value, data).length > 0,
    testAsync: async (value, data, context) =>
      (await runRulesAsync([{ ...inner, required: true }], value, data, context)).length > 0,
    [testSkippingAsync]: (value, data, skip) => {
      const nested: SkipState = { skipped: false }
      if (runRules([{ ...inner, required: true }], value, data, nested).length > 0) return true
      // The inner outcome is unknown without the skipped rule, so do not report a failure.
      if (nested.skipped) skip.skipped = true
      return nested.skipped
    },
  }
}

function isDateTime(value: unknown, seconds: boolean): value is string {
  if (typeof value !== 'string') return false
  const separator = value.indexOf('T')
  return separator > 0 && isDate(value.slice(0, separator)) && isTime(value.slice(separator + 1), seconds)
}

function datetimeRule(options: TimeArgument = {}, message?: string): Rule {
  const settings = timeParts(options, message, '유효한 날짜와 시간을 YYYY-MM-DDTHH:mm 형식으로 입력해주세요.')
  return { code: 'datetime', message: settings.message, test: value => isDateTime(value, settings.seconds) }
}

function datetimeRangeRule(
  code: string, limit: string, options: TimeArgument, message: string | undefined,
  fallback: string, compare: (value: string) => boolean,
): Rule {
  const settings = timeParts(options, message, fallback)
  if (!isDateTime(limit, settings.seconds)) throw new RangeError('기준 날짜와 시간 형식이 올바르지 않습니다.')
  return {
    code, message: settings.message, params: { limit },
    test: value => isDateTime(value, settings.seconds) && compare(value),
  }
}

function beforeDatetimeRule(limit: string, options: TimeArgument = {}, message?: string): Rule {
  return datetimeRangeRule('beforeDatetime', limit, options, message, `${limit} 이전 날짜와 시간을 입력해주세요.`, value => value < limit)
}

function afterDatetimeRule(limit: string, options: TimeArgument = {}, message?: string): Rule {
  return datetimeRangeRule('afterDatetime', limit, options, message, `${limit} 이후 날짜와 시간을 입력해주세요.`, value => value > limit)
}

export interface KoreanRegistrationNumberOptions {
  /** Also verify the check digit. Numbers issued since October 2020 may not satisfy it. */
  readonly checksum?: boolean
}

const registrationWeights = [2, 3, 4, 5, 6, 7, 8, 9, 2, 3, 4, 5]

function isRegistrationNumber(value: unknown, genders: string, foreigner: boolean, checksum: boolean): boolean {
  if (typeof value !== 'string' || !/^[0-9]{6}-?[0-9]{7}$/.test(value)) return false
  const digits = value.replace('-', '')
  const gender = digits[6]
  if (!genders.includes(gender)) return false
  const century = '90'.includes(gender) ? 1800 : '1256'.includes(gender) ? 1900 : 2000
  const year = century + Number(digits.slice(0, 2))
  if (!isDate(`${year}-${digits.slice(2, 4)}-${digits.slice(4, 6)}`)) return false
  if (!checksum) return true
  const sum = registrationWeights.reduce((total, weight, index) => total + Number(digits[index]) * weight, 0)
  const check = (11 - sum % 11) % 10
  return (foreigner ? (check + 2) % 10 : check) === Number(digits[12])
}

function koreanResidentRegistrationNumberRule(
  options: KoreanRegistrationNumberOptions | string = {},
  message = '주민등록번호 형식이 올바르지 않습니다.',
): Rule {
  const checksum = typeof options !== 'string' && options.checksum === true
  return {
    code: 'koreanResidentRegistrationNumber', message: typeof options === 'string' ? options : message,
    test: value => isRegistrationNumber(value, '123490', false, checksum),
  }
}

function koreanForeignerRegistrationNumberRule(
  options: KoreanRegistrationNumberOptions | string = {},
  message = '외국인등록번호 형식이 올바르지 않습니다.',
): Rule {
  const checksum = typeof options !== 'string' && options.checksum === true
  return {
    code: 'koreanForeignerRegistrationNumber', message: typeof options === 'string' ? options : message,
    test: value => isRegistrationNumber(value, '5678', true, checksum),
  }
}

const vehiclePlateRegions = '서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주'
// Private, rental, and commercial use letters (e.g. 가, 허, 하, 호, 배).
const vehiclePlateLetters = '가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주바사아자배하허호'
const vehiclePlate = new RegExp(`^(?:(?:${vehiclePlateRegions}) ?[0-9]{2}|[0-9]{2,3})[${vehiclePlateLetters}][0-9]{4}$`)

function koreanVehiclePlateRule(message = '차량번호 형식이 올바르지 않습니다.'): Rule {
  return { code: 'koreanVehiclePlate', message, test: value => typeof value === 'string' && vehiclePlate.test(value) }
}

function koreanBankAccountNumberRule(message = '계좌번호 형식이 올바르지 않습니다.'): Rule {
  return {
    code: 'koreanBankAccountNumber', message,
    test: value => {
      if (typeof value !== 'string' || !/^[0-9]+(?:-[0-9]+)*$/.test(value)) return false
      const digits = value.replaceAll('-', '').length
      return digits >= 10 && digits <= 16
    },
  }
}

export function custom<Data extends object = ValidationData>(
  test: (value: unknown, data: Readonly<Partial<Data>>) => boolean,
  message: string,
  code = 'custom',
): Rule<Data> {
  return { code, message, test }
}

/**
 * A rule whose check needs I/O, e.g. a duplicate lookup. It only works with `validateAsync`;
 * `validate` throws a TypeError when it reaches one. Pass `context.signal` to `fetch` so
 * a cancelled validation also cancels the request.
 */
export function asyncCustom<Data extends object = ValidationData>(
  test: (value: unknown, data: Readonly<Partial<Data>>, context: AsyncRuleContext) => Promise<boolean>,
  message: string,
  code = 'asyncCustom',
): Rule<Data> {
  return {
    code, message,
    test: () => { throw new TypeError(asyncRuleError) },
    testAsync: test,
    [asyncOnly]: true,
  }
}

const asyncRuleError = '비동기 규칙은 validate가 아니라 validateAsync로 검증해주세요.'

export interface ValidateOptions<Data extends object = ValidationData> {
  /** Validate only these fields. Fields without rules are treated as valid. */
  fields?: readonly (keyof Data & string)[]
}

export interface SyncValidateOptions<Data extends object = ValidationData> extends ValidateOptions<Data> {
  /**
   * Skip asynchronous rules instead of throwing; skipped rules count as passing.
   * Use it for instant checks (e.g. on every keystroke) and run `validateAsync` later.
   */
  skipAsync?: boolean
}

export interface ValidateAsyncOptions<Data extends object = ValidationData> extends ValidateOptions<Data> {
  /** Rejects with `signal.reason` once aborted and stops running further rules. */
  signal?: AbortSignal
}

export interface Validator<Data extends object = ValidationData> {
  validate(data: Partial<Data>, options?: SyncValidateOptions<Data>): ValidationResult
  /** Validate a single field, e.g. on blur or input. Equivalent to `validate(data, { ...options, fields: [field] })`. */
  validateField(
    data: Partial<Data>, field: keyof Data & string, options?: Pick<SyncValidateOptions<Data>, 'skipAsync'>,
  ): ValidationResult
  readonly [validateInternal]?: (data: Partial<Data>, skip: SkipState) => ValidationResult
  /**
   * Like `validate`, but also runs asynchronous rules. Fields run concurrently; the rules of
   * one field run in order and stop at the first failure, so a failing synchronous rule
   * never triggers a later request.
   */
  validateAsync(data: Partial<Data>, options?: ValidateAsyncOptions<Data>): Promise<ValidationResult>
  validateFieldAsync(
    data: Partial<Data>, field: keyof Data & string, options?: Pick<ValidateAsyncOptions<Data>, 'signal'>,
  ): Promise<ValidationResult>
}

/** Convert a path into the exact input name expected by the HTML integration. */
export function pathToName(path: ValidationPath): string {
  return path.map((segment, index) => {
    if (typeof segment === 'number') return `[${segment}]`
    if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(segment)) return `${index === 0 ? '' : '.'}${segment}`
    return `[${JSON.stringify(segment)}]`
  }).join('')
}

function runRules<Data extends object>(
  rules: readonly Rule<Data>[], value: unknown, data: Readonly<Partial<Data>>, skip?: SkipState,
): readonly RuleIssue[] {
  for (const rule of rules) {
    if (isEmpty(value) && !rule.required) continue
    if (skip && rule[asyncOnly]) {
      skip.skipped = true
      continue
    }
    if (rule[inspectIssues]) {
      const issues = rule[inspectIssues](value, data, skip)
      if (issues.length) return issues
      continue
    }
    const passed = skip && rule[testSkippingAsync] ? rule[testSkippingAsync](value, data, skip) : rule.test(value, data)
    if (typeof passed !== 'boolean') {
      throw new TypeError('검증 규칙은 boolean을 반환해야 합니다. 비동기 규칙은 asyncCustom과 validateAsync를 사용하세요.')
    }
    if (!passed) return [issueOf(rule)]
  }
  return []
}

function issueOf(rule: Rule<any>): RuleIssue {
  return { code: rule.code, message: rule.message, path: [], replaceable: rule[defaultMessage] === true, params: rule.params }
}

async function runRulesAsync<Data extends object>(
  rules: readonly Rule<Data>[], value: unknown, data: Readonly<Partial<Data>>, context: AsyncRuleContext,
): Promise<readonly RuleIssue[]> {
  for (const rule of rules) {
    context.signal?.throwIfAborted()
    if (isEmpty(value) && !rule.required) continue
    const inspect = rule[inspectIssuesAsync]
      ? (v: unknown, d: Readonly<Partial<Data>>) => rule[inspectIssuesAsync]!(v, d, context)
      : rule[inspectIssues] && ((v: unknown, d: Readonly<Partial<Data>>) => rule[inspectIssues]!(v, d))
    if (inspect) {
      const issues = await inspect(value, data)
      context.signal?.throwIfAborted()
      if (issues.length) return issues
      continue
    }
    const passed = await (rule.testAsync ? rule.testAsync(value, data, context) : rule.test(value, data))
    context.signal?.throwIfAborted()
    if (typeof passed !== 'boolean') throw new TypeError('검증 규칙은 boolean을 반환해야 합니다.')
    if (!passed) return [issueOf(rule)]
  }
  return []
}

/** Apply the given rules only while the predicate returns true. */
export function when<Data extends object = ValidationData>(
  predicate: (data: Readonly<Partial<Data>>) => boolean,
  rules: readonly Rule<Data>[],
): Rule<Data> {
  if (rules.length === 0) throw new RangeError('when에는 하나 이상의 검증 룰이 필요합니다.')
  const inner = rules.map(rule => ({ ...rule }))
  const isActive = (data: Readonly<Partial<Data>>) => {
    const active = predicate(data)
    if (typeof active !== 'boolean') throw new TypeError('when 조건은 boolean을 반환해야 합니다.')
    return active
  }
  const inspect = (value: unknown, data: Readonly<Partial<Data>>, skip?: SkipState): readonly RuleIssue[] =>
    isActive(data) ? runRules(inner, value, data, skip) : []
  return {
    code: 'when', message: '',
    // Always run so inner rules (e.g. required) see empty values; runRules skips the rest itself.
    required: true,
    test: (value, data) => inspect(value, data).length === 0,
    [inspectIssues]: inspect,
    [inspectIssuesAsync]: async (value, data, context) =>
      isActive(data) ? runRulesAsync(inner, value, data, context) : [],
  }
}

function anyOfRule<Data extends object = ValidationData>(
  rules: readonly Rule<Data>[],
  message = '허용된 형식 중 하나에 맞게 입력해주세요.',
): Rule<Data> {
  if (rules.length === 0) throw new RangeError('anyOf에는 하나 이상의 검증 룰이 필요합니다.')
  const alternatives = rules.map(rule => ({ ...rule }))
  return {
    code: 'anyOf', message,
    required: alternatives.every(rule => rule.required === true),
    test: (value, data) => alternatives.some(rule => runRules([rule], value, data).length === 0),
    [testSkippingAsync]: (value, data, skip) =>
      alternatives.some(rule => runRules([rule], value, data, skip).length === 0),
    testAsync: async (value, data, context) => {
      for (const rule of alternatives) {
        if ((await runRulesAsync([rule], value, data, context)).length === 0) return true
      }
      return false
    },
  }
}

function inspectObject<Data extends object>(
  validator: Validator<Data>, value: unknown, message: string, replaceable: boolean, skip?: SkipState,
): RuleIssue[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return [{ code: 'object', message, path: [], replaceable }]
  }
  // Inner errors already went through the inner validator's own messages.
  const inner = value as Partial<Data>
  return innerIssues(skip && validator[validateInternal]
    ? validator[validateInternal](inner, skip) : validator.validate(inner))
}

function innerIssues(result: ValidationResult): RuleIssue[] {
  return Object.values(result.errors).flatMap(errors =>
    errors.map(({ code, message, path }) => ({ code, message, path })))
}

async function inspectObjectAsync<Data extends object>(
  validator: Validator<Data>, value: unknown, message: string, replaceable: boolean, context: AsyncRuleContext,
): Promise<RuleIssue[]> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return [{ code: 'object', message, path: [], replaceable }]
  }
  return innerIssues(await validator.validateAsync(value as Partial<Data>, { signal: context.signal }))
}

export function object<Data extends object = ValidationData>(
  validator: Validator<Data>,
  customMessage?: string,
): Rule {
  const message = customMessage ?? '객체를 입력해주세요.'
  const inspect = (value: unknown, _data?: unknown, skip?: SkipState) =>
    inspectObject(validator, value, message, customMessage === undefined, skip)
  return {
    code: 'object', message,
    test: value => inspect(value).length === 0,
    [inspectIssues]: inspect,
    [inspectIssuesAsync]: (value, _data, context) =>
      inspectObjectAsync(validator, value, message, customMessage === undefined, context),
  }
}

export function each<Data extends object = ValidationData>(
  item: readonly Rule[] | Validator<Data>,
  customMessage?: string,
): Rule {
  const message = customMessage ?? '배열을 입력해주세요.'
  const rules = Array.isArray(item) ? (item as readonly Rule[]).map(rule => ({ ...rule })) : null
  const validator = rules ? null : item as Validator<Data>
  const inspect = (value: unknown, data: Readonly<Partial<ValidationData>>, skip?: SkipState): RuleIssue[] => {
    if (!Array.isArray(value)) return [{ code: 'each', message, path: [], replaceable: customMessage === undefined }]
    const issues: RuleIssue[] = []
    // Use an index loop so holes also receive required validation.
    for (let index = 0; index < value.length; index++) {
      const entry: unknown = Object.hasOwn(value, index) ? value[index] : undefined
      if (rules) {
        for (const issue of runRules(rules, entry, data, skip)) {
          issues.push({ ...issue, path: [index, ...issue.path] })
        }
      } else {
        for (const issue of inspectObject(validator!, entry, '객체를 입력해주세요.', true, skip)) {
          issues.push({ ...issue, path: [index, ...issue.path] })
        }
      }
    }
    return issues
  }
  const inspectAsync = async (
    value: unknown, data: Readonly<Partial<ValidationData>>, context: AsyncRuleContext,
  ): Promise<RuleIssue[]> => {
    if (!Array.isArray(value)) return [{ code: 'each', message, path: [], replaceable: customMessage === undefined }]
    // Items are independent, so their (possibly remote) checks run concurrently.
    const perItem = await Promise.all(Array.from({ length: value.length }, async (_, index) => {
      const entry: unknown = Object.hasOwn(value, index) ? value[index] : undefined
      const found = rules
        ? await runRulesAsync(rules, entry, data, context)
        : await inspectObjectAsync(validator!, entry, '객체를 입력해주세요.', true, context)
      return found.map(issue => ({ ...issue, path: [index, ...issue.path] }))
    }))
    return perItem.flat()
  }
  return {
    code: 'each', message,
    test: (value, data) => inspect(value, data).length === 0,
    [inspectIssues]: inspect,
    [inspectIssuesAsync]: inspectAsync,
  }
}

/** Replacement texts keyed by rule code, e.g. `{ required: 'Required.' }`. */
export type RuleMessages = Readonly<Record<string, string>>

export interface ValidatorOptions {
  /**
   * Replaces the default message of rules that were created without an explicit message.
   * A message passed to a rule always wins. Messages of `custom` rules are never replaced.
   * Templates may use `{limit}` (length, range, date, time and item rules), `{min}`/`{max}`
   * (`between`), `{prefix}` and `{suffix}`; unknown placeholders are left as written.
   */
  messages?: RuleMessages
}

function interpolate(template: string, params: Rule['params']): string {
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (placeholder, key: string) =>
    params && Object.hasOwn(params, key) ? String(params[key]) : placeholder)
}

export function createValidator<Data extends object = ValidationData>(
  rules: Rules<Data>, options: ValidatorOptions = {},
): Validator<Data> {
  const messages = new Map<string, string>()
  for (const [code, text] of Object.entries(options.messages ?? {})) {
    if (typeof text !== 'string') throw new TypeError('messages의 값은 문자열이어야 합니다.')
    messages.set(code, text)
  }
  const fields = Object.entries(rules)
    .filter(([, entries]) => entries !== undefined)
    .map(([field, entries]) => [
      field, (entries as readonly Rule<Data>[]).map(rule => ({ ...rule })),
    ] as const)

  const assertObject = (data: unknown, method: string) => {
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      throw new TypeError(`${method}에는 객체를 전달해주세요.`)
    }
  }
  const selected = (options: ValidateOptions<Data>) => {
    const only = options.fields ? new Set<string>(options.fields) : null
    return only ? fields.filter(([field]) => only.has(field)) : fields
  }
  const read = (data: Partial<Data>, field: string): unknown =>
    Object.hasOwn(data, field) ? (data as Record<string, unknown>)[field] : undefined

  const build = (results: readonly (readonly [string, readonly RuleIssue[]])[]): ValidationResult => {
    const errors: Record<string, FieldError[]> = {}
    let firstError: FirstError | null = null
    for (const [field, issues] of results) {
      if (!issues.length) continue
      const fieldErrors = issues.map(issue => {
        const path = [field, ...issue.path]
        const template = issue.replaceable ? messages.get(issue.code) : undefined
        const message = template === undefined ? issue.message : interpolate(template, issue.params)
        return { code: issue.code, message, path, name: pathToName(path) }
      })
      Object.defineProperty(errors, field, {
        value: fieldErrors, enumerable: true, configurable: true, writable: true,
      })
      firstError ??= { field, ...fieldErrors[0] }
    }
    return firstError
      ? { valid: false, errors, firstError }
      : { valid: true, errors, firstError: null }
  }

  const run = (data: Partial<Data>, options: ValidateOptions<Data>, skip?: SkipState): ValidationResult => {
    assertObject(data, 'validate')
    return build(selected(options).map(([field, entries]) =>
      [field, runRules(entries, read(data, field), data, skip)] as const))
  }

  const validate = (data: Partial<Data>, options: SyncValidateOptions<Data> = {}): ValidationResult =>
    run(data, options, options.skipAsync ? { skipped: false } : undefined)

  const validateAsync = async (
    data: Partial<Data>, options: ValidateAsyncOptions<Data> = {},
  ): Promise<ValidationResult> => {
    assertObject(data, 'validateAsync')
    const context: AsyncRuleContext = { signal: options.signal }
    context.signal?.throwIfAborted()
    const results = await Promise.all(selected(options).map(async ([field, entries]) =>
      [field, await runRulesAsync(entries, read(data, field), data, context)] as const))
    context.signal?.throwIfAborted()
    return build(results)
  }

  return {
    validate,
    validateField: (data, field, options = {}) => validate(data, { ...options, fields: [field] }),
    [validateInternal]: (data, skip) => run(data, {}, skip),
    validateAsync,
    validateFieldAsync: (data, field, options = {}) => validateAsync(data, { ...options, fields: [field] }),
  }
}

/**
 * Mark rules created without an explicit message so that a validator's `messages`
 * option can replace their default text. `messageStart` is the index of the first
 * argument that may be the message (or an options-or-message union).
 */
function track<F extends (...args: any[]) => Rule<any>>(factory: F, messageStart: number): F {
  return ((...args: unknown[]) => {
    const rule = factory(...args)
    return args.slice(messageStart).some(argument => typeof argument === 'string')
      ? rule : { ...rule, [defaultMessage]: true as const }
  }) as F
}

export const required = track(requiredRule, 0)
export const email = track(emailRule, 0)
export const koreanTelephone = track(koreanTelephoneRule, 0)
export const koreanMobile = track(koreanMobileRule, 0)
export const koreanPhone = track(koreanPhoneRule, 0)
export const koreanRepresentativeNumber = track(koreanRepresentativeNumberRule, 0)
export const koreanTollFreeNumber = track(koreanTollFreeNumberRule, 0)
export const koreanContactNumber = track(koreanContactNumberRule, 0)
export const koreanFax = track(koreanFaxRule, 0)
export const koreanPostalCode = track(koreanPostalCodeRule, 0)
export const koreanBusinessRegistrationNumber = track(koreanBusinessRegistrationNumberRule, 0)
export const koreanCorporateRegistrationNumber = track(koreanCorporateRegistrationNumberRule, 0)
export const minLength = track(minLengthRule, 1)
export const maxLength = track(maxLengthRule, 1)
export const pattern = track(patternRule, 1)
export const number = track(numberRule, 0)
export const integer = track(integerRule, 0)
export const min = track(minRule, 1)
export const max = track(maxRule, 1)
export const url = track(urlRule, 0)
export const oneOf = track(oneOfRule, 1)
export const matchesField = track(matchesFieldRule, 1)
export const accepted = track(acceptedRule, 0)
export const notOneOf = track(notOneOfRule, 1)
export const notMatchesField = track(notMatchesFieldRule, 1)
export const requiredIf = track(requiredIfRule, 1)
export const date = track(dateRule, 0)
export const before = track(beforeRule, 1)
export const after = track(afterRule, 1)
export const time = track(timeRule, 0)
export const beforeTime = track(beforeTimeRule, 1)
export const afterTime = track(afterTimeRule, 1)
export const minItems = track(minItemsRule, 1)
export const maxItems = track(maxItemsRule, 1)
export const uniqueItems = track(uniqueItemsRule, 0)
export const anyOf = track(anyOfRule, 1)
export const length = track(lengthExactRule, 1)
export const between = track(betweenRule, 2)
export const alpha = track(alphaRule, 0)
export const alphanumeric = track(alphanumericRule, 0)
export const uuid = track(uuidRule, 0)
export const ipv4 = track(ipv4Rule, 0)
export const ipv6 = track(ipv6Rule, 0)
export const startsWith = track(startsWithRule, 1)
export const endsWith = track(endsWithRule, 1)
export const not = track(notRule, 1)
export const datetime = track(datetimeRule, 0)
export const beforeDatetime = track(beforeDatetimeRule, 1)
export const afterDatetime = track(afterDatetimeRule, 1)
export const koreanResidentRegistrationNumber = track(koreanResidentRegistrationNumberRule, 0)
export const koreanForeignerRegistrationNumber = track(koreanForeignerRegistrationNumberRule, 0)
export const koreanVehiclePlate = track(koreanVehiclePlateRule, 0)
export const koreanBankAccountNumber = track(koreanBankAccountNumberRule, 0)
