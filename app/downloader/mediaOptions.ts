import type { MediaFormat } from "./types";

export interface MediaOption<T extends string = string> {
  value: T;
  labelKey: string;
}

export const FORMAT_OPTIONS: MediaOption<MediaFormat>[] = [
  { value: "audio", labelKey: "home.formatAudio" },
  { value: "video", labelKey: "home.formatVideo" },
];

export const QUALITY_OPTIONS: Record<MediaFormat, MediaOption[]> = {
  audio: [
    { value: "128", labelKey: "home.audioQuality128" },
    { value: "192", labelKey: "home.audioQuality192" },
    { value: "320", labelKey: "home.audioQuality320" },
    { value: "m4a", labelKey: "home.audioQualityM4a" },
    { value: "opus", labelKey: "home.audioQualityOpus" },
    { value: "flac", labelKey: "home.audioQualityFlac" },
  ],
  video: [
    { value: "360", labelKey: "home.videoQuality360" },
    { value: "480", labelKey: "home.videoQuality480" },
    { value: "720", labelKey: "home.videoQuality720" },
    { value: "1080", labelKey: "home.videoQuality1080" },
    { value: "1440", labelKey: "home.videoQuality1440" },
    { value: "2160", labelKey: "home.videoQuality2160" },
    { value: "best", labelKey: "home.videoQualityBest" },
  ],
};
