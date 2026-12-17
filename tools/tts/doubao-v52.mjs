// Build-time only. Existing files are skipped so a retry won't rebill completed lines.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error('Missing build environment variable: ' + name);
  return value;
}
const root = new URL('../../games/pinyin-td/', import.meta.url);
const dir = new URL('public/audio/v52/', root);
const lines = JSON.parse(readFileSync(new URL('src/v5/audio/lines.json', root), 'utf8'));
execFileSync('ffmpeg', ['-version']);
mkdirSync(dir, { recursive: true });
for (const [event, { actor, text }] of Object.entries(lines)) {
  for (const [i, line] of text.entries()) {
    const id = event + '_' + i;
    if (process.argv[2] && process.argv[2] !== id) continue;
    const file = fileURLToPath(new URL(id + '.mp3', dir));
    if (existsSync(file)) continue;
    const key = required('DOUBAO_SPEECH_KEY');
    const resource = required('DOUBAO_SPEECH_RESOURCE_ID');
    const speaker = required('DOUBAO_VOICE_' + actor.toUpperCase());
    const response = await fetch('https://openspeech.bytedance.com/api/v3/tts/unidirectional', {
      method: 'POST', signal: AbortSignal.timeout(30000),
      headers: {
        'Content-Type': 'application/json', 'X-Api-Key': key,
        'X-Api-Resource-Id': resource, 'X-Api-Request-Id': randomUUID(),
      },
      body: JSON.stringify({ req_params: {
        text: line, speaker,
        audio_params: { format: 'mp3', sample_rate: 24000, speech_rate: actor === 'guide' ? -7 : 0 },
      } }),
    });
    const chunks = [];
    for (const row of (await response.text()).trim().split(/\r?\n/)) {
      if (!row.trim()) continue;
      if (!row.trim().startsWith('{')) throw new Error(id + ' HTTP ' + response.status);
      const part = JSON.parse(row);
      if (part.code === 20000000) continue;
      if (part.code !== 0 || !response.ok) {
        throw new Error([id, response.status, part.code ?? part.header?.code].join(' '));
      }
      if (part.data) chunks.push(Buffer.from(part.data, 'base64'));
    }
    if (!chunks.length) throw new Error('Empty audio: ' + id);
    const audio = execFileSync('ffmpeg', [
      '-v', 'error', '-i', 'pipe:0', '-af',
      'areverse,silenceremove=start_periods=1:start_duration=0.02:start_threshold=-48dB:start_silence=0.10,areverse,loudnorm=I=-18:TP=-2:LRA=7',
      '-ar', '24000', '-ac', '1', '-b:a', '96k', '-f', 'mp3', 'pipe:1',
    ], { input: Buffer.concat(chunks) });
    if (audio.length < 2600) throw new Error('Short audio: ' + id);
    writeFileSync(file, audio, { flag: 'wx' });
    console.log(id, actor, audio.length);
  }
}
