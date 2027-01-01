/**
 * The channel to hand on when something is downloaded once more. A live stream may be over by now: without the channel
 * the phone looks the link up again and finds out itself whether it is still live.
 */
export const reusableUploader = ({ uploader, isLive }: { uploader?: string | null; isLive?: boolean }) => (isLive ? undefined : uploader);
