// Keep CanvasKit out of Metro's native dependency graph.
export function prepareRenderer(ready: () => void) {
  ready()
}
