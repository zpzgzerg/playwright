import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { CodeGenerator } from './codeGenerator.js';
import { TestRunner } from './testRunner.js';
import { Reporter, ReportData } from './reporter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// API Routes
app.post('/api/generate', async (req, res) => {
  try {
    const { prompt, apiKey, apiUrl, model } = req.body;

    if (!prompt || prompt.trim().length === 0) {
      return res.status(400).json({ error: 'Prompt is required' });
    }

    const generator = new CodeGenerator(
      apiKey || process.env.OPENAI_API_KEY,
      apiUrl || process.env.LLM_API_URL,
      model || process.env.LLM_MODEL
    );
    const code = await generator.generatePlaywrightCode(prompt);
    
    const testName = prompt.substring(0, 50).replace(/[^a-zA-Z0-9]/g, '');
    const testFilePath = await generator.saveTestCode(code, testName);

    res.json({
      success: true,
      code,
      testFile: testFilePath,
      testName: path.basename(testFilePath),
    });
  } catch (error) {
    console.error('Generate error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to generate code',
    });
  }
});

app.post('/api/run', async (req, res) => {
  try {
    const { testFilePath, prompt } = req.body;

    if (!testFilePath) {
      return res.status(400).json({ error: 'Test file path is required' });
    }

    const runner = new TestRunner();
    const result = await runner.runTest(testFilePath);

    // Generate report
    const reporter = new Reporter();
    const reportData: ReportData = {
      timestamp: new Date().toISOString(),
      prompt: prompt || '',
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

    res.json({
      success: result.success,
      result: {
        ...result,
        reportPath,
      },
      summary: reportData.summary,
    });
  } catch (error) {
    console.error('Run error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to run test',
    });
  }
});

app.post('/api/generate-and-run', async (req, res) => {
  try {
    const { prompt, apiKey, apiUrl, model } = req.body;

    if (!prompt || prompt.trim().length === 0) {
      return res.status(400).json({ error: 'Prompt is required' });
    }

    // Stream progress updates
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const sendProgress = (stage: string, data?: any) => {
      res.write(`data: ${JSON.stringify({ stage, data })}\n\n`);
    };

    try {
      // Step 1: Generate code
      sendProgress('generating', { message: 'Generating Playwright test code...' });
      
      const generator = new CodeGenerator(
        apiKey || process.env.OPENAI_API_KEY,
        apiUrl || process.env.LLM_API_URL,
        model || process.env.LLM_MODEL
      );
      const code = await generator.generatePlaywrightCode(prompt);
      
      const testName = prompt.substring(0, 50).replace(/[^a-zA-Z0-9]/g, '');
      const testFilePath = await generator.saveTestCode(code, testName);

      sendProgress('generated', { code, testFile: testFilePath });

      // Step 2: Run test
      sendProgress('running', { message: 'Running tests...' });
      
      const runner = new TestRunner();
      const result = await runner.runTest(testFilePath);

      // Step 3: Generate report
      sendProgress('reporting', { message: 'Generating report...' });
      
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

      // Final result
      sendProgress('complete', {
        success: result.success,
        result: {
          ...result,
          reportPath,
        },
        summary: reportData.summary,
        code,
        testFile: testFilePath,
      });

      res.end();
    } catch (error) {
      sendProgress('error', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      res.end();
    }
  } catch (error) {
    console.error('Generate and run error:', error);
    if (!res.headersSent) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to generate and run test',
      });
    }
  }
});

app.get('/api/reports/:filename', (req, res) => {
  const { filename } = req.params;
  const reportPath = path.join(process.cwd(), 'reports', filename);
  
  // Security: prevent directory traversal
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    return res.status(400).json({ error: 'Invalid filename' });
  }
  
  res.sendFile(reportPath, { root: process.cwd() }, (err) => {
    if (err) {
      console.error('Error sending report:', err);
      res.status(404).json({ error: 'Report not found' });
    }
  });
});

// Serve index.html for all other routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
  console.log(`📝 Open your browser and navigate to http://localhost:${PORT}`);
});

