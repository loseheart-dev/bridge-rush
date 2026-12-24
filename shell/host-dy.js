// 仅由已接入官方模板的入口使用，依赖真实 SDK 同步初始化。
export function createHost() {
  const ready = dy.deferFeedReady();
  return {
    ready,
    enterDetail() { return dy.enterDetail(); },
    watchSafeArea(listener) {
      const subscription = dy.watchSafeArea(listener);
      return () => subscription.unsubscribe();
    },
    refreshSafeArea() { dy.refreshSafeArea(); },
    watchLifecycle(listener) {
      dy.onLifecycleChange(listener);
      return () => dy.offLifecycleChange(listener);
    }
  };
}
