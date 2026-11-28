import { describe, expect, it } from "vitest";

import { createSampleGameConfig, draftFromGameConfig } from "@/lib/game-config";
import { createTrack, seedFromRoomCode } from "@/lib/runner-engine";
import { WEDDING_OBSTACLES, obstacleHitLine } from "@/lib/wedding-obstacles";

describe("ten distinct wedding obstacles", () => {
  it("has 10 obstacle types with hit lines", () => {
    expect(WEDDING_OBSTACLES).toHaveLength(10);
    expect(new Set(WEDDING_OBSTACLES.map((o) => o.label)).size).toBe(10);
  });

  it("uses each of the 10 obstacles exactly once for 200 room codes, ignoring saved labels", () => {
    for (let room = 0; room < 200; room += 1) {
      const code = String(room * 37 % 10_000).padStart(4, "0");
      const track = createTrack(seedFromRoomCode(code), 4, ["Old saved label", "Another"]);
      const obstacles = track.filter((item) => item.kind === "obstacle");
      expect(obstacles).toHaveLength(10);
      const labels = new Set(obstacles.map((item) => item.label));
      expect(labels.size).toBe(10);
      expect(labels.has("Gossip Aunties")).toBe(true);
      for (const item of obstacles) {
        const entry = WEDDING_OBSTACLES[item.cartoon!];
        expect(entry?.label).toBe(item.label);
        expect(obstacleHitLine(item.cartoon!)).toBe(entry?.hitLine);
      }
    }
  });

  it("ignores obstacle labels stored in the saved config", () => {
    const sample = createSampleGameConfig();
    const record = {
      id: "x", updated_at: "", bride_name: "P", groom_name: "Y", wedding_date: "2026-12-02", finale_message: "Hi",
      bride_face_photo: "", groom_face_photo: "", background_music: "", milestones: sample.milestones,
      obstacle_labels: ["Old one", "Old two"],
    } as unknown as Parameters<typeof draftFromGameConfig>[0];
    expect(draftFromGameConfig(record).obstacleLabels).toEqual(WEDDING_OBSTACLES.map((o) => o.label));
  });
});
