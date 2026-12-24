// Browser-only adapter. A hash change switches controls without reloading the document.
export function createHost() {
  let enteredHere = false;
  return {
    ready() {},
    enterDetail() {
      enteredHere = true;
      location.hash = 'detail';
    },
    back() {
      if (enteredHere) history.back();
      else location.replace('#feed');
    },
    safeArea(width, height) {
      const inset = getComputedStyle(document.documentElement);
      const top = Math.max(height * .045, parseFloat(inset.paddingTop) || 0);
      const bottom = Math.max(height * .035, parseFloat(inset.paddingBottom) || 0);
      return { safeArea:{ x:width * .04, y:top, width:width * .92, height:height - top - bottom } };
    },
    watchSafeArea(listener) {
      listener(null);
      return () => {};
    },
    watchLifecycle(listener) {
      const emit = () => listener({
        visible:!document.hidden,
        scene:location.hash === '#detail' ? 'detail' : 'feed'
      });
      window.addEventListener('hashchange', emit);
      document.addEventListener('visibilitychange', emit);
      emit();
      return () => {
        window.removeEventListener('hashchange', emit);
        document.removeEventListener('visibilitychange', emit);
      };
    }
  };
}
