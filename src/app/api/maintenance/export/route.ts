import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const sql = getDb();

  const rows = await sql`
    SELECT * FROM maintenance_logs
    ORDER BY created_at DESC
  `;

  // Label mappings: Japanese (DB) → English (CSV)
  const actionLabels: Record<string, string> = {
    '再起動': 'Restart',
    '設定変更': 'Config Change',
    'URL更新': 'URL Update',
    'エラー調査': 'Error Investigation',
    '新規作成': 'New Creation',
    '自動検知': 'Auto-detected',
    'その他': 'Other',
  };
  const resultLabels: Record<string, string> = {
    '復旧': 'Resolved',
    '未解決': 'Unresolved',
    '経過観察': 'Monitoring',
    'ローカル実行': 'Local Only',
    '廃止': 'Retired',
  };

  // Build CSV with UTF-8 BOM for Excel compatibility
  const BOM = '\uFEFF';
  const headers = [
    'id', 'crawler_id', 'crawler_name', 'country', 'date',
    'action', 'result', 'notes', 'auto_recovery',
    'created_at', 'created_by_name'
  ];

  const escapeCell = (val: unknown): string => {
    const s = val == null ? '' : String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  };

  const csvLines = [headers.join(',')];
  for (const r of rows) {
    csvLines.push([
      r.id,
      r.crawler_id,
      r.crawler_name,
      r.country,
      r.date ? String(r.date).slice(0, 10) : '',
      actionLabels[r.action] || r.action,
      resultLabels[r.result] || r.result,
      escapeCell(r.notes),
      r.auto_recovery,
      r.created_at ? String(r.created_at).slice(0, 19) : '',
      r.created_by_name
    ].map(escapeCell).join(','));
  }

  const csv = BOM + csvLines.join('\r\n');
  const today = new Date().toISOString().slice(0, 10);

  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="maintenance_logs_${today}.csv"`,
    },
  });
}
