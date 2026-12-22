import { describe, expect, test } from "bun:test";
import * as core from "../src/core";

describe("ADB Screenshot Capture", () => {
  test("parseAdbDevices parses attached devices, models, and states", () => {
    const sample = [
      "List of devices attached",
      "emulator-5554          device product:sdk_gphone64_x86_64 model:sdk_gphone64_x86_64 device:emu64xa transport_id:1",
      "R58M12345AB            offline transport_id:2",
      "192.168.1.45:5555      device product:coral model:Pixel_4_XL transport_id:3",
      "",
    ].join("\n");

    const devices = core.parseAdbDevices(sample);
    expect(devices).toHaveLength(3);
    expect(devices[0]).toEqual({
      serial: "emulator-5554",
      state: "device",
      model: "sdk_gphone64_x86_64",
    });
    expect(devices[1]?.state).toBe("offline");
    expect(devices[2]?.model).toBe("Pixel_4_XL");
  });

  test("isValidPngBuffer validates PNG magic signature", () => {
    const valid = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const invalid = Buffer.from("not-a-png");
    expect(core.isValidPngBuffer(valid)).toBe(true);
    expect(core.isValidPngBuffer(invalid)).toBe(false);
  });
});
