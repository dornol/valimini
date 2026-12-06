# 변경 내역

형식은 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/)를 따르며, 버전은 `package.json`과 Git 태그(`vX.Y.Z`)를 기준으로 합니다.

## [Unreleased]

## [0.0.4] - 2026-12-06

### 추가

- **필드 단위 검증**: `validate(data, { fields })`와 `validateField(data, field)`로 지정한 필드만 검사합니다.
- **`when(predicate, rules)`**: 조건이 참일 때만 안쪽 규칙을 적용합니다.
- **메시지 바꾸기**: `createValidator(rules, { messages })`로 규칙 `code`별 기본 문구를 바꿉니다. 규칙에 직접 넘긴 메시지가 항상 우선하며, `{limit}`, `{min}`/`{max}`, `{prefix}`/`{suffix}` 자리표시자를 쓸 수 있습니다.
- **비동기 검증**: `asyncCustom`, `validateAsync`, `validateFieldAsync`. `AbortSignal`로 취소할 수 있고, 규칙에도 `signal`이 전달됩니다. `when`, `each`, `object`, `anyOf`, `not` 안에서도 동작합니다.
- **`skipAsync` 옵션**: `validate`/`validateField`가 비동기 규칙을 오류 없이 건너뜁니다(통과로 처리). 키 입력마다 동기 규칙만 즉시 검사할 때 씁니다.
- **일반 규칙**: `length`, `between`, `alpha`, `alphanumeric`, `uuid`, `ipv4`, `ipv6`, `startsWith`, `endsWith`, `not`.
- **날짜와 시간**: `datetime`, `beforeDatetime`, `afterDatetime`.
- **한국 규칙**: `koreanResidentRegistrationNumber`, `koreanForeignerRegistrationNumber`(`{ checksum: true }` 선택), `koreanVehiclePlate`, `koreanBankAccountNumber`.
- 데모에 blur 검증, 인라인 오류 표시, 배송 주소 `when` 예제를 추가했습니다.
- push와 pull request마다 테스트를 실행하는 CI 워크플로(`.github/workflows/ci.yml`).

### 변경

- 비동기 규칙을 만났을 때 `validate`의 오류 메시지가 `validateAsync`와 `asyncCustom`을 안내합니다.
- README를 규칙 분류별로 다시 구성하고 규칙 목록 표를 추가했습니다.
- 타입 선언(`index.d.ts`)에서 규칙 팩토리가 `export declare const required: typeof requiredRule`처럼 상수로 선언됩니다. 사용 방법과 제네릭 동작은 같습니다.

### 호환성 주의

- `Validator` 인터페이스에 `validateField`, `validateAsync`, `validateFieldAsync`가 추가되었습니다. 직접 `Validator` 객체를 구현해 `object()`나 `each()`에 넘기는 코드는 타입 오류가 날 수 있습니다. `createValidator`가 만든 검증기는 영향이 없습니다.
- `Rule`에 선택 속성(`params`, `testAsync`)이 추가되었습니다. 기존 규칙 객체는 그대로 동작합니다.
- 일부 규칙의 메시지가 `messages` 옵션으로 바뀔 수 있도록 내부 표시가 추가되었습니다. 옵션을 쓰지 않으면 동작이 같습니다.

### 테스트

- 계약 테스트 표에 모든 공개 규칙을 등록하고, ReDoS 점검, 무작위 입력, `node:net`과 `Date`를 기준으로 한 비교 테스트를 추가했습니다.
- 데모를 jsdom에서 실행해 blur, 입력, 교차 필드, `when`, 제출 동작을 검사합니다.

## [0.0.3]

### 추가

- 중첩 검증용 `object()` 규칙.
- 계약, 경계값, 타입 선언 테스트.

### 수정

- 값이 `undefined`인 필드의 규칙을 건너뜁니다.

## [0.0.2]

### 추가

- MIT 라이선스와 릴리즈 번들에 라이선스 포함.
- 기존 버전 태그를 수동으로 릴리즈하는 워크플로.

## [0.0.1]

- 첫 릴리즈. 객체의 속성별 규칙을 검증하는 코어와 브라우저 번들(`valimini.js`, `valimini.global.js`).
