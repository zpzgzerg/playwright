import fs from 'fs-extra';
import path from 'path';
import { TestResult } from './testRunner';

export interface ReportData {
  timestamp: string;
  prompt: string;
  testFile: string;
  results: TestResult[];
  summary: {
    total: number;
    passed: number;
    failed: number;
    totalDuration: number;
  };
}

export class Reporter {
  private reportDir: string;

  constructor() {
    this.reportDir = path.join(process.cwd(), 'reports');
  }

  async generateReport(data: ReportData): Promise<string> {
    await fs.ensureDir(this.reportDir);

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const reportPath = path.join(this.reportDir, `report-${timestamp}.html`);

    const html = this.generateHTMLReport(data);
    await fs.writeFile(reportPath, html, 'utf-8');

    // Also save JSON report
    const jsonPath = path.join(this.reportDir, `report-${timestamp}.json`);
    await fs.writeFile(jsonPath, JSON.stringify(data, null, 2), 'utf-8');

    return reportPath;
  }

  private generateHTMLReport(data: ReportData): string {
    const { summary, results } = data;
    const successRate = summary.total > 0 
      ? ((summary.passed / summary.total) * 100).toFixed(1) 
      : '0';

    return `<!DOCTYPE html>
<html lang="ko">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Playwright Test Report</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            background: #f5f5f5;
            padding: 20px;
            color: #333;
        }
        .container {
            max-width: 1200px;
            margin: 0 auto;
            background: white;
            border-radius: 8px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            overflow: hidden;
        }
        .header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 30px;
        }
        .header h1 { font-size: 28px; margin-bottom: 10px; }
        .header .meta { opacity: 0.9; font-size: 14px; }
        .summary {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
            padding: 30px;
            background: #f9f9f9;
        }
        .summary-card {
            background: white;
            padding: 20px;
            border-radius: 8px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .summary-card h3 {
            font-size: 12px;
            text-transform: uppercase;
            color: #666;
            margin-bottom: 10px;
            letter-spacing: 1px;
        }
        .summary-card .value {
            font-size: 32px;
            font-weight: bold;
            color: #333;
        }
        .summary-card.success .value { color: #10b981; }
        .summary-card.failed .value { color: #ef4444; }
        .content {
            padding: 30px;
        }
        .section {
            margin-bottom: 30px;
        }
        .section h2 {
            font-size: 20px;
            margin-bottom: 15px;
            color: #333;
            border-bottom: 2px solid #667eea;
            padding-bottom: 10px;
        }
        .test-result {
            background: #f9f9f9;
            border-left: 4px solid #667eea;
            padding: 20px;
            margin-bottom: 15px;
            border-radius: 4px;
        }
        .test-result.failed {
            border-left-color: #ef4444;
            background: #fef2f2;
        }
        .test-result.passed {
            border-left-color: #10b981;
            background: #f0fdf4;
        }
        .test-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 10px;
        }
        .test-name {
            font-weight: bold;
            font-size: 16px;
        }
        .test-status {
            padding: 4px 12px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: bold;
            text-transform: uppercase;
        }
        .status-passed {
            background: #10b981;
            color: white;
        }
        .status-failed {
            background: #ef4444;
            color: white;
        }
        .test-details {
            margin-top: 15px;
            font-size: 14px;
        }
        .test-output {
            background: #1e1e1e;
            color: #d4d4d4;
            padding: 15px;
            border-radius: 4px;
            font-family: 'Courier New', monospace;
            font-size: 12px;
            overflow-x: auto;
            white-space: pre-wrap;
            margin-top: 10px;
        }
        .prompt-box {
            background: #f0f9ff;
            border-left: 4px solid #0ea5e9;
            padding: 15px;
            margin-bottom: 20px;
            border-radius: 4px;
        }
        .prompt-box strong {
            color: #0ea5e9;
            display: block;
            margin-bottom: 8px;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🎭 Playwright Test Report</h1>
            <div class="meta">Generated at: ${data.timestamp}</div>
        </div>
        
        <div class="summary">
            <div class="summary-card">
                <h3>Total Tests</h3>
                <div class="value">${summary.total}</div>
            </div>
            <div class="summary-card success">
                <h3>Passed</h3>
                <div class="value">${summary.passed}</div>
            </div>
            <div class="summary-card failed">
                <h3>Failed</h3>
                <div class="value">${summary.failed}</div>
            </div>
            <div class="summary-card">
                <h3>Success Rate</h3>
                <div class="value">${successRate}%</div>
            </div>
            <div class="summary-card">
                <h3>Total Duration</h3>
                <div class="value">${(summary.totalDuration / 1000).toFixed(2)}s</div>
            </div>
        </div>

        <div class="content">
            <div class="section">
                <h2>📝 Original Prompt</h2>
                <div class="prompt-box">
                    <strong>Natural Language Description:</strong>
                    ${data.prompt}
                </div>
                <div class="prompt-box">
                    <strong>Generated Test File:</strong>
                    ${data.testFile}
                </div>
            </div>

            <div class="section">
                <h2>📊 Test Results</h2>
                ${results.map(result => this.generateTestResultHTML(result)).join('')}
            </div>
        </div>
    </div>
</body>
</html>`;
  }

  private generateTestResultHTML(result: TestResult): string {
    const statusClass = result.success ? 'passed' : 'failed';
    const statusText = result.success ? 'Passed' : 'Failed';
    const statusBadge = result.success ? 'status-passed' : 'status-failed';

    return `
    <div class="test-result ${statusClass}">
        <div class="test-header">
            <div class="test-name">${result.testFile}</div>
            <div class="test-status ${statusBadge}">${statusText}</div>
        </div>
        <div class="test-details">
            <div>Duration: ${result.duration ? (result.duration / 1000).toFixed(2) + 's' : 'N/A'}</div>
            ${result.output ? `
            <div class="test-output">${this.escapeHtml(result.output)}</div>
            ` : ''}
            ${result.error ? `
            <div class="test-output" style="background: #7f1d1d; color: #fca5a5;">
                ${this.escapeHtml(result.error)}
            </div>
            ` : ''}
        </div>
    </div>
    `;
  }

  private escapeHtml(text: string): string {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    };
    return text.replace(/[&<>"']/g, m => map[m]);
  }
}

