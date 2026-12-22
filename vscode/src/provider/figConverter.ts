import { execFile } from "node:child_process";
import * as path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export function defaultFigcraftOutputPath(inputPath: string): string {
  const dir = path.dirname(inputPath);
  const base = path.basename(inputPath, path.extname(inputPath));
  return path.join(dir, `${base}.figcraft`);
}

export function buildConvertArgs(inputPath: string, outputPath: string): string[] {
  return ["convert", inputPath, outputPath];
}

/**
 * Converts a `.fig`, `.penpot`, `.sketch`, `.xd`, or `.svg` file into `.figcraft`
 * using `figcraft-cli convert`.
 */
export async function convertToFigcraft(
  cliPath: string,
  inputPath: string,
  outputPath = defaultFigcraftOutputPath(inputPath),
): Promise<string> {
  await execFileAsync(cliPath, buildConvertArgs(inputPath, outputPath), {
    timeout: 60_000,
  });
  return outputPath;
}
