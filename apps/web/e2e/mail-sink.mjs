/**
 * A tiny mail server for the browser tests. The API is pointed at it (SMTP_HOST=localhost,
 * SMTP_PORT=2525), so the app really sends its emails, but they stop here instead of reaching
 * anybody. The tests read them over HTTP:
 *
 *   GET    http://localhost:2526/messages   -> [{ from, to: [..], subject, text, receivedAt }]
 *   DELETE http://localhost:2526/messages   -> forget them all
 *
 * Only what the tests need is implemented: HELO/EHLO, MAIL, RCPT, DATA, RSET, NOOP, QUIT. No
 * encryption and no login, which is why it must never be used outside tests.
 */
import net from 'node:net';
import http from 'node:http';

const SMTP_PORT = Number(process.env.MAIL_SINK_SMTP_PORT ?? 2525);
const HTTP_PORT = Number(process.env.MAIL_SINK_HTTP_PORT ?? 2526);
const messages = [];

function decodeQuotedPrintable(text) {
  return text
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-F]{2})/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/** A long or non-ASCII subject arrives as several encoded words; adjacent ones are joined without the space between them (RFC 2047). */
function decodeSubject(raw) {
  return raw
    .replace(/\?=\s+=\?[^?]+\?[qQ]\?/g, '')
    .replace(/=\?[^?]+\?[qQ]\?(.*?)\?=/g, (_m, q) => decodeQuotedPrintable(q.replace(/_/g, ' ')));
}

function parseMessage(raw, envelope) {
  const split = raw.indexOf('\r\n\r\n');
  const head = split === -1 ? raw : raw.slice(0, split);
  const body = split === -1 ? '' : raw.slice(split + 4);
  const headers = {};
  for (const line of head.replace(/\r\n[ \t]+/g, ' ').split('\r\n')) {
    const at = line.indexOf(':');
    if (at > 0) headers[line.slice(0, at).toLowerCase()] = line.slice(at + 1).trim();
  }
  const type = headers['content-type'] ?? 'text/plain';
  const boundary = /boundary="?([^";]+)"?/i.exec(type)?.[1];
  let text = body;
  if (boundary) {
    const part = body.split(`--${boundary}`).find((p) => /content-type:\s*text\/plain/i.test(p));
    if (part) {
      const inner = part.slice(part.indexOf('\r\n\r\n') + 4);
      text = /quoted-printable/i.test(part) ? decodeQuotedPrintable(inner) : inner;
    }
  } else if (/quoted-printable/i.test(headers['content-transfer-encoding'] ?? '')) {
    text = decodeQuotedPrintable(body);
  }
  return {
    from: envelope.from,
    to: envelope.to,
    subject: decodeSubject(headers.subject ?? ''),
    text: text.trim(),
    receivedAt: new Date().toISOString(),
  };
}

const smtp = net.createServer((socket) => {
  socket.setEncoding('utf8');
  let envelope = { from: '', to: [] };
  let collecting = false;
  let buffer = '';
  let data = '';
  const reply = (line) => socket.write(`${line}\r\n`);
  reply('220 mail-sink ready');

  socket.on('data', (chunk) => {
    buffer += chunk;
    for (;;) {
      if (collecting) {
        const end = buffer.indexOf('\r\n.\r\n');
        if (end === -1) {
          return;
        }
        data = buffer.slice(0, end);
        buffer = buffer.slice(end + 5);
        collecting = false;
        messages.push(parseMessage(data.replace(/\r\n\.\./g, '\r\n.'), envelope));
        envelope = { from: '', to: [] };
        reply('250 queued');
        continue;
      }
      const newline = buffer.indexOf('\r\n');
      if (newline === -1) return;
      const line = buffer.slice(0, newline);
      buffer = buffer.slice(newline + 2);
      const command = line.slice(0, 4).toUpperCase();
      if (command === 'EHLO') reply('250 mail-sink');
      else if (command === 'HELO') reply('250 mail-sink');
      else if (command === 'MAIL') {
        envelope.from = /<([^>]*)>/.exec(line)?.[1] ?? '';
        reply('250 ok');
      } else if (command === 'RCPT') {
        envelope.to.push(/<([^>]*)>/.exec(line)?.[1] ?? '');
        reply('250 ok');
      } else if (command === 'DATA') {
        collecting = true;
        reply('354 end with <CRLF>.<CRLF>');
      } else if (command === 'RSET') {
        envelope = { from: '', to: [] };
        reply('250 ok');
      } else if (command === 'NOOP') reply('250 ok');
      else if (command === 'QUIT') {
        reply('221 bye');
        socket.end();
        return;
      } else reply('502 not implemented');
    }
  });
  socket.on('error', () => {});
});

const api = http.createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  if (req.method === 'DELETE') {
    messages.length = 0;
    res.end('[]');
  } else {
    res.end(JSON.stringify(messages));
  }
});

smtp.listen(SMTP_PORT, '127.0.0.1');
api.listen(HTTP_PORT, '127.0.0.1', () => console.log(`mail sink: smtp ${SMTP_PORT}, http ${HTTP_PORT}`));
