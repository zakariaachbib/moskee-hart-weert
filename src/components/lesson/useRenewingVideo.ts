import { useCallback, useRef, type SyntheticEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PRIVATE_LINK_SECONDS } from "@/lib/privateFiles";

/**
 * Keeps a private lesson video playing although its link is short-lived: when the player
 * can no longer load more of it, fetch a fresh link and continue where the viewer was.
 * Spread the returned handlers on the <video>.
 */
export function useRenewingVideo(path: string | null | undefined, setUrl: (url: string) => void) {
  const resume = useRef<{ time: number; play: boolean } | null>(null);
  const lastRenewal = useRef(0);

  const onError = useCallback(
    async (event: SyntheticEvent<HTMLVideoElement>) => {
      // A second failure right after renewing is a real playback problem, not an expired link.
      if (!path || Date.now() - lastRenewal.current < 10_000) return false;
      lastRenewal.current = Date.now();
      const video = event.currentTarget;
      resume.current = { time: video.currentTime, play: !video.paused };
      const { data } = await supabase.storage.from("lesson-videos").createSignedUrl(path, PRIVATE_LINK_SECONDS);
      if (!data?.signedUrl) return false;
      setUrl(data.signedUrl);
      return true;
    },
    [path, setUrl],
  );

  const onLoadedMetadata = useCallback((event: SyntheticEvent<HTMLVideoElement>) => {
    const pending = resume.current;
    if (!pending) return;
    resume.current = null;
    const video = event.currentTarget;
    video.currentTime = pending.time;
    if (pending.play) void video.play().catch(() => undefined);
  }, []);

  return { onError, onLoadedMetadata };
}
