import { afterEach, describe, expect, it, vi } from "vitest";
import { WeddingAudioEngine } from "@/lib/wedding-audio";

function mockAudio() {
  const parameter = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn() });
  const context = {
    state: "running", currentTime: 0, destination: {},
    resume: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
    createGain: vi.fn(() => ({ gain: parameter(), connect: vi.fn() })),
    createOscillator: vi.fn(() => ({ frequency: parameter(), type: "sine", connect: vi.fn(), start: vi.fn(), stop: vi.fn() })),
  };
  vi.stubGlobal("AudioContext", class { constructor() { return context; } });
  return context;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("wedding background music", () => {
  it("starts the default melody and drum rhythm without an uploaded song", async () => {
    vi.useFakeTimers();
    const context = mockAudio();
    const music = new WeddingAudioEngine();
    await music.unlock(null);
    expect(context.resume).toHaveBeenCalledOnce();
    expect(context.createOscillator).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(900);
    expect(context.createOscillator).toHaveBeenCalledTimes(9);
    music.dispose();
    vi.advanceTimersByTime(900);
    expect(context.createOscillator).toHaveBeenCalledTimes(9);
    expect(context.close).toHaveBeenCalledOnce();
  });

  it("fades and stops all music after the 15-second finale", async () => {
    vi.useFakeTimers();
    const context = mockAudio();
    const music = new WeddingAudioEngine();
    await music.unlock(null);
    music.fadeOut(15_000);
    vi.advanceTimersByTime(14_900);
    expect(context.close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(context.close).toHaveBeenCalledOnce();
    const count = context.createOscillator.mock.calls.length;
    vi.advanceTimersByTime(2_000);
    expect(context.createOscillator).toHaveBeenCalledTimes(count);
  });
});