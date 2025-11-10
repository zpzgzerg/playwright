# 🎭 Playwright NLP Testing Service

자연어 프롬프트를 입력받아 Playwright 테스트 코드를 자동 생성하고 실행하며 결과를 리포팅하는 서비스입니다.

## ✨ 주요 기능

- 🤖 **자연어 → 코드 변환**: OpenAI GPT를 사용하여 자연어 설명을 Playwright 테스트 코드로 변환
- 🚀 **자동 테스트 실행**: 생성된 코드를 자동으로 실행
- 📊 **결과 리포팅**: HTML 및 JSON 형식의 상세 리포트 생성
- 🌐 **웹 인터페이스**: 브라우저에서 프롬프트 입력 및 결과 확인
- 💬 **인터랙티브 모드**: 대화형 CLI 인터페이스

## 📋 요구사항

- Node.js 18 이상
- OpenAI API 키
- npm 또는 yarn

## 🚀 설치

```bash
npm install
npx playwright install
```

## ⚙️ 환경 설정

### OpenAI API 사용 (기본값)

프로젝트 루트에 `.env` 파일을 생성하고 OpenAI API 키를 설정하세요:

```bash
OPENAI_API_KEY=your_openai_api_key_here
```

또는 CLI 옵션으로 전달:

```bash
npm run dev -- test -p "your prompt" -k your_api_key
```

**중요**: OpenAI API 키는 환경 변수로 설정하는 것을 권장합니다.

### 로컬 LLM 사용 (선택사항)

로컬 LLM을 사용하려면 `.env` 파일에 다음을 추가하세요:

```bash
LLM_API_URL=http://127.0.0.1:1234
LLM_MODEL=mistral-7b
```

또는 CLI 옵션으로 전달:

```bash
npm run dev -- test -p "your prompt" -u http://127.0.0.1:1234 -m mistral-7b
```

**참고**: API URL이 설정되어 있으면 로컬 LLM이 우선 사용됩니다. OpenAI API를 사용하려면 API URL을 비워두세요.

## 📖 사용법

### 🌐 웹 인터페이스 (추천)

웹 서버를 시작하고 브라우저에서 사용하세요:

```bash
npm run server
```

브라우저에서 `http://localhost:3000`으로 접속하여 사용할 수 있습니다.

- 웹 페이지에서 프롬프트 입력
- 실시간 진행 상황 확인
- 생성된 코드 및 테스트 결과 확인
- HTML 리포트 다운로드

### CLI 사용법

#### 기본 사용 (프롬프트 직접 입력)

```bash
npm run dev -- test -p "구글 검색 페이지에서 'playwright'를 검색하고 결과가 표시되는지 확인"
```

#### 인터랙티브 모드

```bash
npm run dev -- interactive
```

#### 코드만 생성 (테스트 실행 안 함)

```bash
npm run dev -- test -p "your prompt" --no-run
```

## 📝 예제 프롬프트

```
"구글 홈페이지로 이동하고 'playwright'를 검색한 후 첫 번째 결과가 playwright.dev로 연결되는지 확인"
```

```
"GitHub 로그인 페이지로 이동하고 로그인 폼이 표시되는지 확인"
```

```"네이버 메인 페이지로 이동하고 검색창에 '테스트'를 입력한 후 검색 버튼을 클릭
"
```

## 📂 프로젝트 구조

```
playwright/
├── src/
│   ├── index.ts          # CLI 진입점
│   ├── server.ts         # 웹 서버
│   ├── codeGenerator.ts  # LLM을 사용한 코드 생성
│   ├── testRunner.ts     # 테스트 실행
│   └── reporter.ts       # 리포트 생성
├── public/
│   └── index.html        # 웹 인터페이스
├── generated-tests/      # 생성된 테스트 파일들
├── reports/              # 생성된 리포트들
├── playwright-report/    # Playwright 기본 리포트
└── package.json
```

## 📊 리포트

테스트 실행 후 `reports/` 디렉토리에 HTML 및 JSON 리포트가 생성됩니다:

- **HTML 리포트**: 브라우저에서 열어 볼 수 있는 시각적 리포트
- **JSON 리포트**: 프로그램적으로 처리 가능한 구조화된 데이터

## 🔧 개발

```bash
# 웹 서버 실행
npm run server

# CLI 개발 모드로 실행
npm run dev -- test -p "your prompt"

# 빌드
npm run build

# 빌드된 버전 실행
npm start
```

## 📝 라이센스

MIT

