import { execFile } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface AdbDevice {
  serial: string;
  state: string;
  model?: string;
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Parses `adb devices -l` output into connected device descriptors.
 */
export function parseAdbDevices(stdout: string): AdbDevice[] {
  const devices: AdbDevice[] = [];
  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("List of devices attached")) {
      continue;
    }
    const parts = line.split(/\s+/);
    const serial = parts[0];
    const state = parts[1];
    if (!serial || !state) {
      continue;
    }
    const modelPart = parts.find((p) => p.startsWith("model:"));
    const model = modelPart ? modelPart.slice("model:".length) : undefined;
    devices.push({ serial, state, model });
  }
  return devices;
}

export async function listAdbDevices(adbPath = "adb"): Promise<AdbDevice[]> {
  try {
    const { stdout } = await execFileAsync(adbPath, ["devices", "-l"], {
      timeout: 5_000,
    });
    return parseAdbDevices(stdout).filter((d) => d.state === "device");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to run "${adbPath} devices -l": ${message}`);
  }
}

export function isValidPngBuffer(buf: Buffer): boolean {
  return buf.length >= PNG_MAGIC.length && buf.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC);
}

/**
 * Captures a PNG screenshot from a connected Android device/emulator via ADB
 * and writes it to `outputPath`.
 */
export async function captureAdbScreenshot(
  outputPath: string,
  serial?: string,
  adbPath = "adb",
): Promise<string> {
  const args = [
    ...(serial ? ["-s", serial] : []),
    "exec-out",
    "screencap",
    "-p",
  ];
  const { stdout } = await execFileAsync(adbPath, args, {
    encoding: "buffer",
    maxBuffer: 25 * 1024 * 1024,
    timeout: 15_000,
  });
  const buf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout);
  if (!isValidPngBuffer(buf)) {
    throw new Error("ADB screencap did not return a valid PNG image.");
  }
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, buf);
  return outputPath;
}
