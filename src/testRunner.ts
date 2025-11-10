import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs-extra';

const execAsync = promisify(exec);

export interface TestResult {
  success: boolean;
  output: string;
  error?: string;
  duration?: number;
  testFile: string;
}

export class TestRunner {
  private testDir: string;

  constructor() {
    this.testDir = path.join(process.cwd(), 'generated-tests');
  }

  async runTest(testFilePath: string): Promise<TestResult> {
    const startTime = Date.now();
    const testFileName = path.basename(testFilePath);

    try {
      // Use relative path from testDir to avoid path issues
      const relativePath = path.relative(this.testDir, testFilePath);
      
      // Run the specific test file from the test directory
      const { stdout, stderr } = await execAsync(
        `npx playwright test "${relativePath}" --reporter=list`,
        {
          cwd: this.testDir,
          maxBuffer: 10 * 1024 * 1024, // 10MB
        }
      );

      const duration = Date.now() - startTime;
      const success = !stderr || stderr.length === 0;

      return {
        success,
        output: stdout || stderr,
        testFile: testFileName,
        duration,
      };
    } catch (error: any) {
      const duration = Date.now() - startTime;
      return {
        success: false,
        output: error.stdout || '',
        error: error.stderr || error.message,
        testFile: testFileName,
        duration,
      };
    }
  }

  async runAllTests(): Promise<TestResult[]> {
    const testFiles = await this.getTestFiles();
    const results: TestResult[] = [];

    for (const testFile of testFiles) {
      const result = await this.runTest(testFile);
      results.push(result);
    }

    return results;
  }

  private async getTestFiles(): Promise<string[]> {
    if (!(await fs.pathExists(this.testDir))) {
      return [];
    }

    const files = await fs.readdir(this.testDir);
    return files
      .filter(file => file.endsWith('.spec.ts'))
      .map(file => path.join(this.testDir, file));
  }
}

