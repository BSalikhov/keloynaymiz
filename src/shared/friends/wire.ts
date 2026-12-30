/** An open line to one other phone. Messages are plain data. */
export type Wire = {
  send(message: object): void;
  close(): void;
  onMessage: (message: unknown) => void;
  /** False when the other phone goes quiet, true when it is heard again. */
  onOnline: (online: boolean) => void;
  /** Over the internet a lost phone returns by itself; nearby it needs a new scan. */
  comesBack?: boolean;
};
