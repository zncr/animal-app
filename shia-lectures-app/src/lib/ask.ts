import { PLUGIN, request } from './site';

export type Pick = { lecture: number; video: string; reason: string };
export type Answer = { note: string; picks: Pick[] };

export async function ask(question: string): Promise<Answer> {
  const res = await request(
    `${PLUGIN}/ask`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }) },
    60_000,
  );
  if (res.status === 429) throw new Error('The finder has had a lot of questions today. Please try again tomorrow, or use search.');
  if (!res.ok) throw new Error('The finder is not available right now. Search still works.');
  return res.json();
}
