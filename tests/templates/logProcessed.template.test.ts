import { ProcessingStatus } from '../../src/constants/log';
import { logProcessedEmailTemplate } from '../../src/templates/email/logProcessed.template';

describe('logProcessedEmailTemplate', () => {
  it('renders completed summary and escapes filename', () => {
    const html = logProcessedEmailTemplate({
      name: 'Alex',
      filename: '<prod>.log',
      status: ProcessingStatus.COMPLETED_WITH_ERRORS,
      parsedEntryCount: 42,
      malformedLineCount: 3,
    });

    expect(html).toContain('Log Processing Complete');
    expect(html).toContain('&lt;prod&gt;.log');
    expect(html).toContain('42');
    expect(html).toContain('3');
  });

  it('renders failed summary with fallback and custom error message', () => {
    const htmlCustom = logProcessedEmailTemplate({
      name: 'Alex',
      filename: 'app.log',
      status: ProcessingStatus.FAILED,
      parsedEntryCount: 0,
      malformedLineCount: 0,
      errorMessage: 'Corrupt stream',
    });
    expect(htmlCustom).toContain('Log Processing Failed');
    expect(htmlCustom).toContain('Corrupt stream');

    const htmlDefault = logProcessedEmailTemplate({
      name: 'Alex',
      filename: 'app.log',
      status: ProcessingStatus.FAILED,
      parsedEntryCount: 0,
      malformedLineCount: 0,
    });
    expect(htmlDefault).toContain('Unexpected processing error');
  });
});
