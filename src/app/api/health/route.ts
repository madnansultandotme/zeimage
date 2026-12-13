export function GET() {
  return Response.json({
    status: 'ok',
    provider: 'google_drive',
    timestamp: new Date().toISOString(),
  });
}
