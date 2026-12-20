import { useSearchParams } from "react-router-dom";
import ClipsTheaterPlayer from "../components/clips/ClipsTheaterPlayer";

export default function ClipsPage() {
  const [searchParams] = useSearchParams();
  const focusClipId = searchParams.get("clip") || "";
  const audioFilter = searchParams.get("audio") || "";
  const hashtagFilter = searchParams.get("hashtag") || "";

  return (
    <ClipsTheaterPlayer
      mode="page"
      initialClipId={focusClipId}
      initialAudioFilter={audioFilter}
      initialHashtagFilter={hashtagFilter}
    />
  );
}
