const videoSource = /^https:\/\/www\.bilibili\.com\/video\/BV[A-Za-z0-9]{10}\/\?p=[1-9][0-9]{0,3}(?:&t=(\d{1,5}))?$/;

export function videoTimeLabel(second: number) {
  return `${String(Math.floor(second / 60)).padStart(2, "0")}:${String(second % 60).padStart(2, "0")}`;
}

/** 已持久化的时间链接直接打开历史来源；当前转录变更不会重算它。 */
export function videoCitationTime(url?: string | null) {
  const match = videoSource.exec(url ?? "");
  return match?.[1] === undefined ? null : videoTimeLabel(Number(match[1]));
}

export function videoTranscriptSource(url: string) {
  const match = videoSource.exec(url);
  return match !== null && match[1] === undefined;
}
