import { readFileSync } from 'node:fs';

// The page's security headers, held before any deploy: the Content-Security-Policy that
// template.yaml gives CloudFront (`PageHeaders`) is the one scripts/deploy.sh checks at the
// deployed page after the upload, and the three other headers keep their values. A weaker
// template fails here, in the unit tests, instead of after it is live
// (docs/FRONTEND_ARCHITECTURE.md section 13).

const read = (path: string) => readFileSync(`${import.meta.dirname}/../../../${path}`, 'utf8');
const TEMPLATE = read('template.yaml');
const DEPLOY = read('scripts/deploy.sh');
const REGION = 'eu-north-1';

// The block of `PageHeaders`, from its name to the next resource two spaces in.
function headersBlock(text: string): string {
  const start = text.indexOf('\n  PageHeaders:\n');
  expect(start).toBeGreaterThan(0);
  const rest = text.slice(start + 1);
  const end = rest.slice(1).search(/\n {2}[A-Za-z0-9]+:\n/);
  return end < 0 ? rest : rest.slice(0, end + 1);
}

// The policy as CloudFront sends it: the folded lines (`>-`) of the template joined by spaces,
// the stack's region and AWS's suffix put in.
function templatePolicy(text: string): string {
  const lines = headersBlock(text).split('\n');
  const at = lines.findIndex((line) => /ContentSecurityPolicy: !Sub >-\s*$/.test(line));
  expect(at).toBeGreaterThan(0);
  const indent = lines[at + 1]!.length - lines[at + 1]!.trimStart().length;
  const folded: string[] = [];
  for (const line of lines.slice(at + 1)) {
    if (line.length - line.trimStart().length < indent) break;
    folded.push(line.trim());
  }
  return folded.join(' ').replaceAll('${AWS::Region}', REGION).replaceAll('${AWS::URLSuffix}', 'amazonaws.com');
}

// The policy the deploy compares with what the page sends.
function deployPolicy(text: string): string {
  const value = /^POLICY="(.*)"$/m.exec(text)?.[1];
  expect(value).toBeDefined();
  return value!.replaceAll('$REGION', REGION);
}

describe('the page\'s security headers', () => {
  it('the Content-Security-Policy of the template is the one the deploy checks', () => {
    expect(templatePolicy(TEMPLATE)).toBe(deployPolicy(DEPLOY));
  });

  it('the policy loads and calls the page\'s own address and Cognito only, in no frame and with no <base>', () => {
    expect(templatePolicy(TEMPLATE)).toBe(
      `default-src 'self'; connect-src 'self' https://cognito-idp.${REGION}.amazonaws.com; frame-ancestors 'none'; base-uri 'none'`,
    );
  });

  it('HTTPS for a year, no guessing of a content type, no address told to another site, each overriding the origin', () => {
    const block = headersBlock(TEMPLATE);
    expect(block).toMatch(/StrictTransportSecurity:\n\s+AccessControlMaxAgeSec: 31536000\n/);
    expect(block).toMatch(/ContentTypeOptions:\n\s+Override: true\n/);
    expect(block).toMatch(/ReferrerPolicy:\n\s+ReferrerPolicy: no-referrer\n/);
    expect(block.match(/Override: true/g)).toHaveLength(4);
  });
});
