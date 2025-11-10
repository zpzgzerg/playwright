import { Command } from 'commander';
import readline from 'readline';
import { CodeGenerator } from './codeGenerator.js';
import { TestRunner } from './testRunner.js';
import { Reporter, ReportData } from './reporter.js';
import chalk from 'chalk';

const program = new Command();

program
  .name('playwright-nlp-tester')
  .description('Natural language to Playwright test generator and executor')
  .version('1.0.0');

program
  .command('test')
  .description('Generate and run Playwright tests from natural language')
  .option('-p, --prompt <prompt>', 'Natural language description of the test')
  .option('-k, --api-key <key>', 'OpenAI API key (or set OPENAI_API_KEY env var)')
  .option('-n, --no-run', 'Generate code only, do not run tests')
  .action(async (options) => {
    try {
      let prompt = options.prompt;

      // If no prompt provided, ask for it interactively
      if (!prompt) {
        prompt = await askForPrompt();
      }

      if (!prompt || prompt.trim().length === 0) {
        console.error(chalk.red('❌ Error: Prompt is required'));
        process.exit(1);
      }

      console.log(chalk.blue('\n🤖 Generating Playwright test code...'));
      console.log(chalk.gray(`Prompt: ${prompt}\n`));

      // Generate code
      const generator = new CodeGenerator(options.apiKey);
      const code = await generator.generatePlaywrightCode(prompt);
      
      console.log(chalk.green('✅ Code generated successfully!\n'));
      console.log(chalk.cyan('Generated Code:'));
      console.log(chalk.gray('─'.repeat(60)));
      console.log(code);
      console.log(chalk.gray('─'.repeat(60)) + '\n');

      // Save test file
      const testName = prompt.substring(0, 50).replace(/[^a-zA-Z0-9]/g, '');
      const testFilePath = await generator.saveTestCode(code, testName);
      console.log(chalk.green(`💾 Test file saved: ${testFilePath}\n`));

      if (options.noRun) {
        console.log(chalk.yellow('⏭️  Skipping test execution (--no-run flag set)'));
        return;
      }

      // Run tests
      console.log(chalk.blue('🚀 Running tests...\n'));
      const runner = new TestRunner();
      const result = await runner.runTest(testFilePath);

      // Generate report
      console.log(chalk.blue('\n📊 Generating report...'));
      const reporter = new Reporter();
      
      const reportData: ReportData = {
        timestamp: new Date().toISOString(),
        prompt,
        testFile: testFilePath,
        results: [result],
        summary: {
          total: 1,
          passed: result.success ? 1 : 0,
          failed: result.success ? 0 : 1,
          totalDuration: result.duration || 0,
        },
      };

      const reportPath = await reporter.generateReport(reportData);
      
      // Display results
      console.log('\n' + chalk.gray('═'.repeat(60)));
      if (result.success) {
        console.log(chalk.green('✅ Test PASSED!'));
      } else {
        console.log(chalk.red('❌ Test FAILED!'));
      }
      console.log(chalk.gray('═'.repeat(60)));
      console.log(chalk.cyan(`📄 Report: ${reportPath}`));
      console.log(chalk.gray(`⏱️  Duration: ${result.duration ? (result.duration / 1000).toFixed(2) + 's' : 'N/A'}\n`));

      if (result.output) {
        console.log(chalk.yellow('Test Output:'));
        console.log(result.output);
      }

      if (result.error) {
        console.log(chalk.red('\nError Output:'));
        console.log(result.error);
      }

    } catch (error) {
      console.error(chalk.red('\n❌ Error:'), error instanceof Error ? error.message : error);
      process.exit(1);
    }
  });

async function runTestCommand(
  prompt: string, 
  apiKey?: string, 
  apiUrl?: string, 
  model?: string, 
  noRun?: boolean
) {
  try {
    if (!prompt || prompt.trim().length === 0) {
      console.error(chalk.red('❌ Error: Prompt is required'));
      return;
    }

    console.log(chalk.blue('\n🤖 Generating Playwright test code...'));
    console.log(chalk.gray(`Prompt: ${prompt}\n`));

    // Generate code
    const generator = new CodeGenerator(apiKey, apiUrl, model);
    const code = await generator.generatePlaywrightCode(prompt);
    
    console.log(chalk.green('✅ Code generated successfully!\n'));
    console.log(chalk.cyan('Generated Code:'));
    console.log(chalk.gray('─'.repeat(60)));
    console.log(code);
    console.log(chalk.gray('─'.repeat(60)) + '\n');

    // Save test file
    const testName = prompt.substring(0, 50).replace(/[^a-zA-Z0-9]/g, '');
    const testFilePath = await generator.saveTestCode(code, testName);
    console.log(chalk.green(`💾 Test file saved: ${testFilePath}\n`));

    if (noRun) {
      console.log(chalk.yellow('⏭️  Skipping test execution (--no-run flag set)'));
      return;
    }

    // Run tests
    console.log(chalk.blue('🚀 Running tests...\n'));
    const runner = new TestRunner();
    const result = await runner.runTest(testFilePath);

    // Generate report
    console.log(chalk.blue('\n📊 Generating report...'));
    const reporter = new Reporter();
    
    const reportData: ReportData = {
      timestamp: new Date().toISOString(),
      prompt,
      testFile: testFilePath,
      results: [result],
      summary: {
        total: 1,
        passed: result.success ? 1 : 0,
        failed: result.success ? 0 : 1,
        totalDuration: result.duration || 0,
      },
    };

    const reportPath = await reporter.generateReport(reportData);
    
    // Display results
    console.log('\n' + chalk.gray('═'.repeat(60)));
    if (result.success) {
      console.log(chalk.green('✅ Test PASSED!'));
    } else {
      console.log(chalk.red('❌ Test FAILED!'));
    }
    console.log(chalk.gray('═'.repeat(60)));
    console.log(chalk.cyan(`📄 Report: ${reportPath}`));
    console.log(chalk.gray(`⏱️  Duration: ${result.duration ? (result.duration / 1000).toFixed(2) + 's' : 'N/A'}\n`));

    if (result.output) {
      console.log(chalk.yellow('Test Output:'));
      console.log(result.output);
    }

    if (result.error) {
      console.log(chalk.red('\nError Output:'));
      console.log(result.error);
    }

  } catch (error) {
    console.error(chalk.red('\n❌ Error:'), error instanceof Error ? error.message : error);
    throw error;
  }
}

program
  .command('test')
  .description('Generate and run Playwright tests from natural language')
  .option('-p, --prompt <prompt>', 'Natural language description of the test')
  .option('-k, --api-key <key>', 'API key (or set OPENAI_API_KEY env var)')
  .option('-u, --api-url <url>', 'API URL for local LLM (or set LLM_API_URL env var)')
  .option('-m, --model <model>', 'Model name (or set LLM_MODEL env var, default: gpt-4)')
  .option('-n, --no-run', 'Generate code only, do not run tests')
  .action(async (options) => {
    try {
      let prompt = options.prompt;

      // If no prompt provided, ask for it interactively
      if (!prompt) {
        prompt = await askForPrompt();
      }

      await runTestCommand(
        prompt, 
        options.apiKey, 
        options.apiUrl, 
        options.model, 
        options.noRun
      );
    } catch (error) {
      process.exit(1);
    }
  });

program
  .command('interactive')
  .alias('i')
  .description('Interactive mode - continuously generate and test')
  .option('-k, --api-key <key>', 'API key (or set OPENAI_API_KEY env var)')
  .option('-u, --api-url <url>', 'API URL for local LLM (or set LLM_API_URL env var)')
  .option('-m, --model <model>', 'Model name (or set LLM_MODEL env var, default: gpt-4)')
  .action(async (options) => {
    console.log(chalk.blue('🎭 Playwright NLP Tester - Interactive Mode'));
    console.log(chalk.gray('Type "exit" or "quit" to stop\n'));

    while (true) {
      try {
        const prompt = await askForPrompt();
        
        if (!prompt || prompt.trim().toLowerCase() === 'exit' || prompt.trim().toLowerCase() === 'quit') {
          console.log(chalk.yellow('\n👋 Goodbye!'));
          break;
        }

        await runTestCommand(
          prompt, 
          options.apiKey, 
          options.apiUrl, 
          options.model, 
          false
        );
        
        console.log(chalk.gray('\n' + '─'.repeat(60) + '\n'));
      } catch (error) {
        console.error(chalk.red('Error:'), error instanceof Error ? error.message : error);
      }
    }
  });

async function askForPrompt(): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(chalk.cyan('📝 Enter test description: '), (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

// Run CLI
program.parse();

