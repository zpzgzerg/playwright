import OpenAI from 'openai';
import fs from 'fs-extra';
import path from 'path';
import { CredentialsLoader } from './config/credentials.js';

export class CodeGenerator {
  private openai?: OpenAI;
  private apiUrl?: string;
  private apiKey?: string;
  private model: string;
  private useLocalLLM: boolean;

  constructor(apiKey?: string, apiUrl?: string, model?: string) {
    this.apiKey = apiKey || process.env.OPENAI_API_KEY;
    this.apiUrl = apiUrl || process.env.LLM_API_URL;
    this.model = model || process.env.LLM_MODEL || 'gpt-4';
    
    // Determine if we should use local LLM
    // Only use local LLM if apiUrl is explicitly provided
    this.useLocalLLM = !!this.apiUrl;

    if (this.useLocalLLM) {
      // For local LLM, we'll use direct HTTP requests
      // Don't initialize OpenAI client
    } else {
      // For OpenAI API, use OpenAI SDK
      // Check if API key is provided
      if (!this.apiKey) {
        throw new Error('OpenAI API key is required. Please provide it via OPENAI_API_KEY environment variable or apiKey parameter.');
      }
      const config: any = {
        apiKey: this.apiKey,
      };
      this.openai = new OpenAI(config);
    }
  }

  async generatePlaywrightCode(naturalLanguagePrompt: string): Promise<string> {
    // Load credentials if available
    let credentialsInfo = '';
    try {
      const credentialsLoader = new CredentialsLoader();
      if (await credentialsLoader.credentialsExist()) {
        const credentials = await credentialsLoader.loadCredentials();
        
        // 실제 credentials.json의 구조를 파싱하여 사용 가능한 필드명을 명시적으로 알려줌
        const credentialsStructure: Record<string, string[]> = {};
        Object.keys(credentials).forEach(site => {
          credentialsStructure[site] = Object.keys(credentials[site]);
        });
        
        const structureExamples = Object.keys(credentialsStructure).map(site => {
          const fields = credentialsStructure[site];
          return `For ${site}: ${fields.map(field => `credentials['${site}'].${field}`).join(', ')}`;
        }).join('\n');
        
        credentialsInfo = `\n\nCRITICAL: Use credentials from credentials.json file. Import it like this:
import credentials from '../credentials.json';

The ACTUAL credentials.json structure with EXACT field names:
${JSON.stringify(credentialsStructure, null, 2)}

You MUST use the EXACT field names from the structure above. For example:
${structureExamples}

DO NOT hardcode usernames, passwords, ids, or any credentials in the test code. Always use credentials from the file with the EXACT field names shown above.`;
      }
    } catch (error) {
      // If credentials file doesn't exist, continue without it
      console.warn('Credentials file not found, continuing without credentials:', error instanceof Error ? error.message : 'Unknown error');
    }

    const systemPrompt = `You are an expert Playwright test automation engineer. 
Generate complete, runnable Playwright test code in TypeScript based on natural language descriptions.

Requirements:
1. Use @playwright/test imports
2. Write complete test functions
3. Include proper test descriptions
4. Add assertions where appropriate
5. Handle async/await properly
6. Use page.goto() for navigation
7. Include proper selectors and waits
8. Return ONLY the test code, no explanations or markdown formatting
9. DO NOT use page.waitForNavigation() - it is deprecated and causes timeout issues. Use page.waitForLoadState() or rely on Playwright's auto-waiting instead
10. If credentials.json file exists, import it and use credentials from the file instead of hardcoding usernames/passwords${credentialsInfo}
11. CRITICAL SELECTOR RULE: When finding input fields for credentials, you MUST use input[id="field-name"] selector. NEVER use input[name="field-name"]. The id attribute value MUST match the credential field name exactly (e.g., if credential field is 'loginId', use input[id="loginId"], NOT input[name="loginId"] or input[name="username"]). If credential field is 'password', use input[id="password"], NOT input[name="password"].

Example format:
import { test, expect } from '@playwright/test';
import credentials from '../credentials.json';

test('test description', async ({ page }) => {
  // Use the EXACT field names from credentials.json structure shown above
  // ALWAYS use input[id="field-name"] matching the credential field name exactly
  // Example: if credential field is 'loginId', use input[id="loginId"] and credentials['site-name'].loginId
  await page.fill('input[id="loginId"]', credentials['site-name'].loginId);
  await page.fill('input[id="password"]', credentials['site-name'].password);
});`;

    try {
      let responseContent: string;

      if (this.useLocalLLM) {
        // Use direct HTTP request for local LLM
        responseContent = await this.callLocalLLM(systemPrompt, naturalLanguagePrompt);
      } else {
        // Use OpenAI SDK for OpenAI API
        const completion = await this.openai!.chat.completions.create({
          model: this.model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: naturalLanguagePrompt },
          ],
          temperature: 0.3,
          max_tokens: 2000,
        });
        responseContent = completion.choices[0]?.message?.content || '';
      }

      let code = responseContent;
      
      // Remove markdown code blocks if present
      code = code.replace(/```typescript\n?/g, '').replace(/```ts\n?/g, '').replace(/```\n?/g, '').trim();
      
      // Post-process code to fix common issues
      code = await this.postProcessCode(code);
      
      return code;
    } catch (error) {
      throw new Error(`Failed to generate code: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * 생성된 코드를 후처리하여 규칙을 강제 적용합니다.
   */
  private async postProcessCode(code: string): Promise<string> {
    // 0. 먼저 잘못된 import 문 수정 (가장 먼저 처리)
    // import credentials from '../credentials['...'] 같은 패턴 수정
    // 가장 확실한 방법: 라인 전체를 잡아서 credentials.json이 없으면 무조건 수정
    // 라인 단위로 처리
    const lines = code.split('\n');
    const fixedLines = lines.map((line, index) => {
      // import credentials from 로 시작하는 라인 찾기
      const trimmed = line.trim();
      if (trimmed.startsWith('import credentials from')) {
        // credentials.json이 포함되어 있지 않으면 무조건 수정
        if (!line.includes('credentials.json')) {
          // 들여쓰기 유지
          const indent = line.match(/^(\s*)/)?.[1] || '';
          // 어떤 따옴표를 사용했는지 확인 (없으면 작은따옴표 사용)
          const hasSingleQuote = line.includes("'");
          const quote = hasSingleQuote ? "'" : '"';
          console.log(`[DEBUG postProcessCode] Fixing import line ${index + 1}: ${line.trim()} -> import credentials from ${quote}../credentials.json${quote};`);
          return `${indent}import credentials from ${quote}../credentials.json${quote};`;
        }
      }
      return line;
    });
    code = fixedLines.join('\n');
    
    // 1. waitForNavigation() 제거 또는 주석 처리
    code = code.replace(/await\s+page\.waitForNavigation\(\);/g, '// await page.waitForNavigation(); // Deprecated - removed');
    code = code.replace(/page\.waitForNavigation\(\)/g, '// page.waitForNavigation() // Deprecated - removed');
    
    // 2. input[name="..."]를 input[id="..."]로 변경
    code = code.replace(/input\[name=["']([^"']+)["']\]/g, 'input[id="$1"]');
    
    // 3. credentials.json을 올바르게 import하도록 수정
    // fs.readFile 방식의 import를 제거하고 직접 import로 변경
    const fsReadFilePattern = /import\s+\*\s+as\s+fs\s+from\s+['"]fs['"];?\s*\n?/g;
    const utilPattern = /import\s+\*\s+as\s+util\s+from\s+['"]util['"];?\s*\n?/g;
    const readFileUtilPattern = /const\s+readFile\s*=\s*util\.promisify\(fs\.readFile\);?\s*\n?/g;
    const readFilePattern = /const\s+.*=\s*await\s+readFile\([^)]+\)[^;]*;?\s*\n?/g;
    const parseCredentialsPattern = /const\s+credentials\s*=\s*JSON\.parse\([^)]+\)[^;]*;?\s*\n?/g;
    
    code = code.replace(fsReadFilePattern, '');
    code = code.replace(utilPattern, '');
    code = code.replace(readFileUtilPattern, '');
    code = code.replace(readFilePattern, '');
    code = code.replace(parseCredentialsPattern, '');
    
    // credentials.json이 있으면 올바른 import 추가
    try {
      const credentialsLoader = new CredentialsLoader();
      if (await credentialsLoader.credentialsExist()) {
        const credentials = await credentialsLoader.loadCredentials();
        
        // import 문 수정은 이미 postProcessCode 시작 부분에서 처리됨
        
        // credentials import가 없으면 추가
        if (!/import\s+.*credentials/i.test(code)) {
          const playwrightImport = code.match(/import\s+.*from\s+['"]@playwright\/test['"];?/);
          if (playwrightImport) {
            const importIndex = code.indexOf(playwrightImport[0]) + playwrightImport[0].length;
            code = code.slice(0, importIndex) + '\nimport credentials from \'../credentials.json\';' + code.slice(importIndex);
          }
        }
        
        // URL에서 사이트 추출
        const urlMatch = code.match(/https?:\/\/([^\/\s'"]+)/);
        let matchedSite: string | null = null;
        
        if (urlMatch) {
          const urlDomain = urlMatch[1].replace('www.', '');
          // URL과 일치하는 사이트 찾기
          matchedSite = Object.keys(credentials).find(site => {
            const siteDomain = site.replace('www.', '').replace('http://', '').replace('https://', '');
            return urlDomain.includes(siteDomain) || siteDomain.includes(urlDomain);
          }) || null;
        }
        
        // 매칭된 사이트가 없으면 첫 번째 사이트 사용
        const targetSite = matchedSite || Object.keys(credentials)[0];
        const targetFields = credentials[targetSite];
        
        // 잘못된 credentials 접근 방식 수정
        // credentials.xxx 패턴을 모두 찾아서 credentials['site'].actualField로 변경
        // 단, import 문은 제외
        const actualFieldNames = Object.keys(targetFields);
        
        // credentials.xxx 패턴을 모두 찾아서 수정 (import 문 제외)
        const generalCredPattern = /(?!import\s+credentials\s+from)(?<!import\s+credentials\s+from\s+['"][^'"]*['"])\bcredentials\.([a-zA-Z_][a-zA-Z0-9_]*)/g;
        code = code.replace(generalCredPattern, (match, fieldName) => {
          // 이미 올바른 형태인지 확인 (credentials['site'].field)
          if (code.includes(`credentials['${targetSite}'].${fieldName}`)) {
            return match;
          }
          
          // 실제 필드명 찾기
          // 1. 정확한 필드명이 있으면 사용
          if (targetFields[fieldName]) {
            return `credentials['${targetSite}'].${fieldName}`;
          }
          
          // 2. 대소문자 무시하고 찾기
          const caseInsensitiveMatch = actualFieldNames.find(f => f.toLowerCase() === fieldName.toLowerCase());
          if (caseInsensitiveMatch) {
            return `credentials['${targetSite}'].${caseInsensitiveMatch}`;
          }
          
          // 3. 일반적인 필드명 매핑 (username -> loginId 등)
          const fieldMappings: Record<string, string> = {
            'username': 'loginId',
            'user': 'loginId',
            'id': 'loginId',
          };
          
          if (fieldMappings[fieldName] && targetFields[fieldMappings[fieldName]]) {
            return `credentials['${targetSite}'].${fieldMappings[fieldName]}`;
          }
          
          // 4. 비슷한 필드명 찾기 (예: username -> loginId)
          const similarField = actualFieldNames.find(f => 
            f.toLowerCase().includes(fieldName.toLowerCase()) || 
            fieldName.toLowerCase().includes(f.toLowerCase())
          );
          if (similarField) {
            return `credentials['${targetSite}'].${similarField}`;
          }
          
          // 5. 첫 번째 필드명 사용 (fallback)
          if (actualFieldNames.length > 0) {
            // username이면 loginId 또는 첫 번째 필드, password면 password 또는 비밀번호 관련 필드
            if (fieldName.toLowerCase() === 'username' || fieldName.toLowerCase() === 'user' || fieldName.toLowerCase() === 'id') {
              const loginField = actualFieldNames.find(f => f.toLowerCase().includes('login') || f.toLowerCase().includes('id')) || actualFieldNames[0];
              return `credentials['${targetSite}'].${loginField}`;
            } else if (fieldName.toLowerCase() === 'password' || fieldName.toLowerCase().includes('pass')) {
              const passField = actualFieldNames.find(f => f.toLowerCase().includes('pass')) || actualFieldNames[actualFieldNames.length - 1];
              return `credentials['${targetSite}'].${passField}`;
            }
            return `credentials['${targetSite}'].${actualFieldNames[0]}`;
          }
          
          // 6. 매칭 실패 시 원래대로 (경고)
          console.warn(`Could not map credentials.${fieldName} to actual field name for site ${targetSite}`);
          return match;
        });
      }
    } catch (error) {
      // credentials 처리 실패 시 계속 진행
      console.warn('Could not post-process credentials:', error instanceof Error ? error.message : 'Unknown error');
    }
    
    return code;
  }

  private async callLocalLLM(systemPrompt: string, userPrompt: string): Promise<string> {
    if (!this.apiUrl) {
      throw new Error('API URL is required for local LLM');
    }

    // Ensure baseURL doesn't end with /v1 or /v1/
    const baseURL = this.apiUrl.replace(/\/v1\/?$/, '');
    const endpoint = `${baseURL}/v1/chat/completions`;

    // For local LLMs (like LM Studio), combine system prompt with user prompt
    // since many local models don't support 'system' role
    const combinedPrompt = `${systemPrompt}\n\n${userPrompt}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.apiKey ? { 'Authorization': `Bearer ${this.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          { role: 'user', content: combinedPrompt },
        ],
        temperature: 0.3,
        max_tokens: 2000,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Local LLM API error: ${response.status} ${response.statusText} - ${errorText}`);
    }

    const data = await response.json() as any;
    return data.choices?.[0]?.message?.content || '';
  }

  async saveTestCode(code: string, testName: string): Promise<string> {
    const testDir = path.join(process.cwd(), 'generated-tests');
    await fs.ensureDir(testDir);

    // Clean and sanitize test name
    let sanitizedName = testName
      .replace(/[^a-zA-Z0-9가-힣]/g, '-') // Replace special chars with dash
      .replace(/-+/g, '-') // Replace multiple dashes with single dash
      .replace(/^-|-$/g, '') // Remove leading/trailing dashes
      .toLowerCase();
    
    // If name is empty or too short, use a default
    if (!sanitizedName || sanitizedName.length < 3) {
      sanitizedName = 'test';
    }
    
    const timestamp = Date.now();
    const fileName = `${sanitizedName}-${timestamp}.spec.ts`;
    const filePath = path.join(testDir, fileName);

    // Ensure proper imports are present
    if (!code.includes("import { test, expect }")) {
      code = `import { test, expect } from '@playwright/test';\n\n${code}`;
    }

    // 마지막으로 import 문 다시 확인 및 수정 (이중 보안)
    // 모든 잘못된 credentials import를 찾아서 수정
    const lines = code.split('\n');
    const finalLines = lines.map((line, index) => {
      // import credentials from 로 시작하는 라인 찾기
      const trimmed = line.trim();
      if (trimmed.startsWith('import credentials from')) {
        // credentials.json이 포함되어 있지 않으면 무조건 수정
        if (!line.includes('credentials.json')) {
          // 들여쓰기 유지
          const indent = line.match(/^(\s*)/)?.[1] || '';
          // 어떤 따옴표를 사용했는지 확인 (없으면 작은따옴표 사용)
          const hasSingleQuote = line.includes("'");
          const quote = hasSingleQuote ? "'" : '"';
          console.log(`[DEBUG] Fixing import line ${index + 1}: ${line.trim()} -> import credentials from ${quote}../credentials.json${quote};`);
          return `${indent}import credentials from ${quote}../credentials.json${quote};`;
        }
      }
      return line;
    });
    code = finalLines.join('\n');

    // Add credentials import if credentials file exists and code uses credentials
    try {
      const credentialsLoader = new CredentialsLoader();
      if (await credentialsLoader.credentialsExist()) {
        // Check if code mentions username, password, or login but doesn't import credentials
        const hasCredentialsUsage = /(username|password|login|아이디|비밀번호|로그인)/i.test(code);
        const hasCredentialsImport = /import.*credentials/i.test(code);
        
        if (hasCredentialsUsage && !hasCredentialsImport) {
          // Add credentials import at the top after playwright import
          const playwrightImportMatch = code.match(/import\s+.*from\s+['"]@playwright\/test['"];?/);
          if (playwrightImportMatch) {
            const importLine = playwrightImportMatch[0];
            const importIndex = code.indexOf(importLine) + importLine.length;
            code = code.slice(0, importIndex) + '\nimport credentials from \'../credentials.json\' assert { type: \'json\' };' + code.slice(importIndex);
          }
        }
        
        // Fix existing credentials imports that don't have assert { type: 'json' }
        if (hasCredentialsImport) {
          // Replace import credentials from '../credentials.json' with assert
          code = code.replace(
            /import\s+credentials\s+from\s+['"]\.\.\/credentials\.json['"];?/g,
            'import credentials from \'../credentials.json\' assert { type: \'json\' };'
          );
          // Fix any malformed imports
          code = code.replace(
            /import\s+credentials\s+from\s+['"]\.\.\/credentials\[[^'"]+\]['"];?/g,
            'import credentials from \'../credentials.json\' assert { type: \'json\' };'
          );
        }
      }
    } catch (error) {
      // If credentials file doesn't exist, continue without it
      console.warn('Could not add credentials import:', error instanceof Error ? error.message : 'Unknown error');
    }

    await fs.writeFile(filePath, code, 'utf-8');
    return filePath;
  }
}

