import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';

// Import file này TRƯỚC client.ts: axios.create chép adapter mặc định lúc client được tạo.

/** 'network': mất mạng; 'hang': server không trả lời, request lỗi khi hết timeout. */
export type FakeReply = { status: number; data?: unknown } | 'network' | 'hang';

type Handler = (config: InternalAxiosRequestConfig) => FakeReply | Promise<FakeReply>;

let handler: Handler = () => 'network';
let calls: InternalAxiosRequestConfig[] = [];

axios.defaults.adapter = async (config) => {
  calls.push(config);
  const reply = await handler(config);
  if (reply === 'hang') {
    await new Promise((resolve) => setTimeout(resolve, config.timeout));
  }
  if (reply === 'network' || reply === 'hang') {
    throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config);
  }
  const response: AxiosResponse = { data: reply.data, status: reply.status, statusText: '', headers: {}, config };
  if (reply.status >= 400) {
    throw new AxiosError(`HTTP ${reply.status}`, undefined, config, null, response);
  }
  return response;
};

export const fakeServer = {
  use(next: Handler) {
    handler = next;
    calls = [];
  },
  count: (url: string) => calls.filter((config) => config.url === url).length,
  last: (url: string) => calls.filter((config) => config.url === url).at(-1),
};

export const ok = (data: unknown): FakeReply => ({
  status: 200,
  data: { success: true, data, message: null, errors: [], traceId: null },
});

/** `fields`: server chỉ ra từng chỗ sai, ví dụ `answers[1].selectedOptions`. */
export const fail = (status: number, code: string, fields: (string | null)[] = [null]): FakeReply => ({
  status,
  data: {
    success: false,
    data: null,
    message: code,
    errors: fields.map((field) => ({ field, code, message: code })),
    traceId: null,
  },
});

/** Phản hồi do test quyết định lúc nào trả về. */
export function deferredReply() {
  let resolve: (reply: FakeReply) => void = () => {};
  const promise = new Promise<FakeReply>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
