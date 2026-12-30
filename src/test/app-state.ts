import { AppState, type AppStateStatus } from 'react-native';

/** AppState giả: test quyết định lúc nào app xuống nền, quay lại. Gọi trước khi mã được kiểm đăng ký nghe. */
export function fakeAppState() {
  const listeners = new Set<(state: AppStateStatus) => void>();
  AppState.currentState = 'active';
  jest.mocked(AppState.addEventListener).mockImplementation((_type, listener) => {
    const add = listener as (state: AppStateStatus) => void;
    listeners.add(add);
    return { remove: () => listeners.delete(add) } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
  return {
    set(state: AppStateStatus) {
      AppState.currentState = state;
      [...listeners].forEach((listener) => listener(state));
    },
    listenerCount: () => listeners.size,
  };
}
