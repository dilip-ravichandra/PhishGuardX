import { parsePastedText } from '../../src/services/email-parser.service';

describe('parsePastedText', () => {
  it('extracts subject and body separated by a blank line', () => {
    const text = 'Subject: Test Email\nFrom: sender@example.com\n\nThis is the body.';
    const result = parsePastedText(text);
    expect(result.subject).toBe('Test Email');
    expect(result.sender).toBe('sender@example.com');
    expect(result.body).toBe('This is the body.');
  });

  it('treats the entire text as body when no RFC 5322 headers are found', () => {
    const text = 'Hello, click this link to win a prize!';
    const result = parsePastedText(text);
    expect(result.body).toBe(text);
    expect(result.subject).toBe('');
  });

  it('counts URLs in the email text', () => {
    const text = 'Subject: Test\n\nVisit https://example.com or https://another.com';
    const result = parsePastedText(text);
    expect(result.urlCount).toBe(2);
  });

  it('returns zero URL count for text with no URLs', () => {
    const text = 'Subject: Meeting\n\nSee you tomorrow at 10am.';
    const result = parsePastedText(text);
    expect(result.urlCount).toBe(0);
  });
});
