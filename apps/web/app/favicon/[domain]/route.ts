import { faviconResponse } from '../../../lib/favicon.ts';

export const runtime = 'nodejs';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ domain: string }> },
) {
  const { domain } = await params;
  return faviconResponse(domain);
}
