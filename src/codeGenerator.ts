import OpenAI from 'openai';
import fs from 'fs-extra';
import path from 'path';

export class CodeGenerator {
  private openai: OpenAI;

  constructor(apiKey?: string, apiUrl?: string, model?: string) {
    const config: any = {
      apiKey: apiKey || process.env.OPENAI_API_KEY || 'not-needed',
    };

    // If apiUrl is provided, use it (for local LLM)
    if (apiUrl || process.env.LLM_API_URL) {
      config.baseURL = apiUrl || process.env.LLM_API_URL;
    }

    this.openai = new OpenAI(config);
    this.model = model || process.env.LLM_MODEL || 'gpt-4';
  }

  private model: string;

  async generatePlaywrightCode(naturalLanguagePrompt: string): Promise<string> {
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

Example format:
import { test, expect } from '@playwright/test';

test('test description', async ({ page }) => {
  // test code here
});`;

    try {
      const completion = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: naturalLanguagePrompt },
        ],
        temperature: 0.3,
        max_tokens: 2000,
      });

      let code = completion.choices[0]?.message?.content || '';
      
      // Remove markdown code blocks if present
      code = code.replace(/```typescript\n?/g, '').replace(/```ts\n?/g, '').replace(/```\n?/g, '').trim();
      
      return code;
    } catch (error) {
      throw new Error(`Failed to generate code: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async saveTestCode(code: string, testName: string): Promise<string> {
    const testDir = path.join(process.cwd(), 'generated-tests');
    await fs.ensureDir(testDir);

    const timestamp = Date.now();
    const fileName = `${testName.replace(/\s+/g, '-').toLowerCase()}-${timestamp}.spec.ts`;
    const filePath = path.join(testDir, fileName);

    // Ensure proper imports are present
    if (!code.includes("import { test, expect }")) {
      code = `import { test, expect } from '@playwright/test';\n\n${code}`;
    }

    await fs.writeFile(filePath, code, 'utf-8');
    return filePath;
  }
}

