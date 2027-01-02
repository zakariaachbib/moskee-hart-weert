import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SyntheticEvent } from "react";
import { useRenewingVideo } from "./useRenewingVideo";

const createSignedUrl = vi.fn().mockResolvedValue({ data: { signedUrl: "fresh-link" } });
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: () => ({ createSignedUrl: (...args: unknown[]) => createSignedUrl(...args) }) } },
}));

const eventFor = (video: Partial<HTMLVideoElement>) =>
  ({ currentTarget: video }) as unknown as SyntheticEvent<HTMLVideoElement>;

describe("private lesson video links", () => {
  it("last one minute and are renewed where the viewer was", async () => {
    const setUrl = vi.fn();
    const { result } = renderHook(() => useRenewingVideo("modules/a.mp4", setUrl));

    expect(await result.current.onError(eventFor({ currentTime: 90, paused: false }))).toBe(true);
    expect(createSignedUrl).toHaveBeenCalledWith("modules/a.mp4", 60);
    expect(setUrl).toHaveBeenCalledWith("fresh-link");

    const video = { currentTime: 0, play: vi.fn().mockResolvedValue(undefined) };
    result.current.onLoadedMetadata(eventFor(video));
    expect(video.currentTime).toBe(90);
    expect(video.play).toHaveBeenCalled();

    // Failing again straight away is a broken video, not an expired link.
    expect(await result.current.onError(eventFor({ currentTime: 90, paused: true }))).toBe(false);
  });
});
