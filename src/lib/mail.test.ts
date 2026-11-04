import { createServer, type Server } from "node:net";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sendMail } from "./mail";

let server: Server | undefined;
afterEach(async () => {
  vi.unstubAllEnvs();
  if (server) await new Promise<void>((resolve, reject) => server!.close((err) => err ? reject(err) : resolve()));
  server = undefined;
});

describe("patched Nodemailer SMTP compatibility", () => {
  it("sends the app's plain text and HTML message through a loopback-only SMTP sink", async () => {
    let received = "";
    const commands: string[] = [];
    server = createServer((socket) => {
      socket.setEncoding("utf8");
      socket.write("220 localhost test sink\r\n");
      let buffer = "", data = false;
      socket.on("data", (chunk) => {
        buffer += chunk;
        let end: number;
        while ((end = buffer.indexOf("\r\n")) >= 0) {
          const line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
          if (data && line !== ".") { received += line + "\n"; continue; }
          if (data) { data = false; socket.write("250 queued-locally\r\n"); continue; }
          commands.push(line);
          if (/^EHLO/.test(line)) socket.write("250-localhost\r\n250 8BITMIME\r\n");
          else if (line === "DATA") { data = true; socket.write("354 End with dot\r\n"); }
          else if (line === "QUIT") socket.end("221 bye\r\n");
          else socket.write("250 OK\r\n");
        }
      });
    });
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    vi.stubEnv("MAIL_PROVIDER", "smtp");
    vi.stubEnv("SMTP_HOST", "127.0.0.1");
    vi.stubEnv("SMTP_PORT", String((server.address() as AddressInfo).port));
    vi.stubEnv("SMTP_FROM", "KeyAtlas <sender@example.invalid>");
    vi.stubEnv("SMTP_USER", ""); vi.stubEnv("SMTP_PASS", "");
    const result = await sendMail({ to: "recipient@example.invalid", subject: "Local verification",
      text: "Verify this local test", html: "<p>Verify this local test</p>" });
    expect(result.delivered).toBe(true);
    expect(commands).toContain("RCPT TO:<recipient@example.invalid>");
    expect(received).toContain("Subject: Local verification");
    expect(received).toContain("Content-Type: multipart/alternative");
    expect(received).toContain("Verify this local test");
  });
});
